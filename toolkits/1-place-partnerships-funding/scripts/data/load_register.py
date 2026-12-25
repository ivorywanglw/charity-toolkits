"""Load every UK charity into the app's own database, from the three official registers.

    python3 scripts/data/load_register.py --local

It downloads the daily files of the Charity Commission for England and Wales, the Scottish Charity
Regulator and the Charity Commission for Northern Ireland, all under the Open Government Licence.
It keeps what helps someone find and compare charities. It drops addresses, emails, phone numbers
and named contacts, and never downloads the file that names trustees.

Three rules matter most:

* A missing income stays missing. Zero is stored only when the register says zero.
* A new copy is loaded beside the old one, and the app switches to it only when it is complete.
* A register that cannot be read stops the load, so that it never silently disappears from the app.
"""
from __future__ import annotations

import argparse
import collections
import concurrent.futures
import csv
import datetime as dt
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

from fetch_sources import USER_AGENT, download, fetch_register

TOOLKIT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(TOOLKIT.parents[1] / 'packages' / 'identifiers'))
from identifiers import parse_postcode  # noqa: E402

# One whole number identifies a charity in the database: the register's own number plus its offset.
# The offsets are far apart because one number in England and Wales has eight digits.
OFFSET = {'ew': 0, 'sc': 1_000_000_000, 'ni': 2_000_000_000}
SCOTLAND = {'registered': 'https://www.oscr.org.uk/download/charity-register',
            'removed': 'https://www.oscr.org.uk/download/charity-former-register'}
NORTHERN_IRELAND = 'https://www.charitycommissionni.org.uk'
POSTCODES = 'https://api.postcodes.io/postcodes'
COLUMNS = ['id', 'name', 'status', 'registered_on', 'removed_on', 'warning', 'income', 'accounts_to',
           'purpose', 'who', 'what', 'how', 'website', 'postcode', 'area', 'lat', 'lng', 'page']
LONGEST_PURPOSE = 700
WARNINGS = {'insolvent': 'charity_insolvent', 'in administration': 'charity_in_administration'}
LONGEST_STATEMENT = 90_000  # Cloudflare D1 refuses a statement over 100 KB
NOTHING = {'', '-', '.', 'n/a', 'na', 'none', 'nil', 'null', 'not applicable', 'tbc'}
# Some charities typed an email address or a phone number into their description.
CONTACT = re.compile(r'\S+@\S+|[\w.+-]+\s?@\s?(?!www\.)[\w.-]+\.[A-Za-z]{2,}'
                     r'|(?<!\d)(?:\+44[\s-]?(?:\(0\))?|\(?0)(?:[\s()-]{0,2}\d){9,10}(?!\d)')


# ------------------------------------------------------------------ tidy one value

def text(value: str | None, longest: int | None = None) -> str | None:
    words = ' '.join((value or '').replace('\x00', '').split())
    if words.lower() in NOTHING:
        return None
    if longest and len(words) > longest:
        words = words[:longest].rsplit(' ', 1)[0].rstrip(' ,;:') + '…'
    return words


def description(value: str | None) -> str | None:
    return text(CONTACT.sub('', value or ''), LONGEST_PURPOSE)


def pounds(value: str | None) -> int | None:
    digits = re.sub(r'[£,\s]', '', value or '')
    return round(float(digits)) if re.fullmatch(r'\d+(\.\d+)?', digits) else None


def day(value: str | None) -> str | None:
    value = (value or '').strip()
    if re.match(r'\d{4}-\d{2}-\d{2}', value):
        return value[:10]
    for pattern in ('%d/%m/%Y', '%d %b %Y', '%d %B %Y', '%d-%b-%Y'):
        try:
            return dt.datetime.strptime(value.split(' 00:00')[0], pattern).date().isoformat()
        except ValueError:
            continue
    return None


def web_address(value: str | None) -> str | None:
    """A usable link, or nothing. Some charities typed an email address here, which is not kept."""
    found = re.fullmatch(r'(?:(https?)[:/]+)?((?:[a-z0-9-]+\.)+[a-z0-9-]{2,}(?:[:/?#]\S*)?)', (value or '').strip().rstrip('.,'), re.I)
    return f"{(found[1] or 'https').lower()}://{found[2]}" if found else None


POSTCODE_LAST = re.compile(r'\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b(?=\W*(?:northern ireland)?\W*$)', re.I)


def postcode_and_town(address: str | None) -> tuple[str | None, str | None]:
    """Northern Ireland publishes one address line. Only one charity in 17 gives a postcode there."""
    found = POSTCODE_LAST.search(address or '')
    parts = [text(p.strip(' .')) for p in (address or '')[:found.start() if found else None].split(',')]
    towns = [p for p in parts[1:] if p and re.fullmatch(r"[^\W\d_][^\d_]{2,29}", p)
             and not re.match(r'(co\b|county\b|northern ireland|n\.? ?ireland)', p, re.I)]
    return parse_postcode(found[0]) if found else None, towns[-1] if towns else None


def both_names(legal: str | None, known_as: str | None) -> str | None:
    """Scotland also lists the name that people use. Both must be found by a search."""
    legal, known_as = text(legal), text(known_as)
    return f'{legal} (known as {known_as})' if legal and known_as and known_as.lower() != legal.lower() else legal or known_as


def choices(value: str | None) -> list[str]:
    """Ticked options in one cell. Some hold commas, so Scotland puts quotes round each option. In
    Northern Ireland a new option starts with a capital letter."""
    quoted = re.findall(r"'([^']+)'(?=,|$)", (value or '').strip())
    options = map(text, quoted or re.split(r',\s*(?=[A-Z])', value or ''))
    return [option for option in options if option and 'please specify' not in option]


def joined(options) -> str | None:
    return '|'.join(sorted(set(options))) or None


# ------------------------------------------------------------------ read each register

def england_wales(folder: Path):
    # One charity in 22 wrote no description. The formal objects in its governing document say what it is for.
    silent = {row['registered_charity_number'] for row in tab_file(folder / 'charity.txt')
              if row['linked_charity_number'] == '0' and not text(row['charity_activities'])}
    objects = {row['registered_charity_number']: row['charitable_objects']
               for row in tab_file(folder / 'charity_governing_document.txt')
               if row['linked_charity_number'] == '0' and row['registered_charity_number'] in silent}
    options = collections.defaultdict(lambda: collections.defaultdict(set))
    for row in tab_file(folder / 'charity_classification.txt'):
        if row['linked_charity_number'] == '0':
            options[row['registered_charity_number']][row['classification_type']].add(row['classification_description'])
    for row in tab_file(folder / 'charity.txt'):
        if row['linked_charity_number'] != '0':
            continue
        number, removed = row['registered_charity_number'], row['charity_registration_status'] == 'Removed'
        chosen = options.get(number, {})
        yield {
            'id': OFFSET['ew'] + int(number), 'name': text(row['charity_name']),
            'status': 'removed' if removed else 'registered',
            'registered_on': day(row['date_of_registration']), 'removed_on': day(row['date_of_removal']),
            'page': int(row['organisation_number']),  # the register's own page uses this number
            **({} if removed else {
                'warning': ' and '.join(words for words, flag in WARNINGS.items() if row[flag] == 'True') or None,
                'income': pounds(row['latest_income']),
                'accounts_to': day(row['latest_acc_fin_period_end_date']),
                'purpose': description(row['charity_activities']) or description(objects.get(number)),
                'who': joined(chosen.get('Who', ())), 'what': joined(chosen.get('What', ())),
                'how': joined(chosen.get('How', ())),
                'website': web_address(row['charity_contact_web']), 'postcode': parse_postcode(row['charity_contact_postcode']),
            }),
        }


def scotland(folder: Path):
    for name, status in (('registered.csv', 'registered'), ('removed.csv', 'removed')):
        for row in comma_file(folder / name):
            yield {
                'id': OFFSET['sc'] + int(row['Charity Number'].upper().removeprefix('SC')),
                'name': both_names(row['Charity Name'], row['Known As']), 'status': status,
                'registered_on': day(row['Registered Date']), 'removed_on': day(row.get('Ceased Date')),
                **({} if status == 'removed' else {
                    'income': pounds(row['Most recent year income']), 'accounts_to': day(row['Year End']),
                    'purpose': description(row['Objectives']),
                    'who': joined(choices(row['Beneficiaries'])), 'what': joined(choices(row['Purposes'])),
                    'how': joined(choices(row['Activities'])), 'website': web_address(row['Website']),
                    'postcode': parse_postcode(row['Postcode']), 'area': text(row['Main Operating Location']),
                }),
            }


def northern_ireland(folder: Path):
    for row in comma_file(folder / 'register.csv'):
        removed = row['Status'].strip().lower() == 'removed'
        code, town = postcode_and_town(row['Public address'])
        yield {
            'id': OFFSET['ni'] + int(row['Reg charity number']), 'name': text(row['Charity name']),
            'status': 'removed' if removed else 'registered', 'registered_on': day(row['Date registered']),
            **({} if removed else {
                # A charity that has not filed accounts is published with an income of 0. That is not known.
                'income': pounds(row['Total income']) if day(row['Date for financial year ending']) else None,
                'accounts_to': day(row['Date for financial year ending']),
                'purpose': description(row['Charitable purposes']),
                'who': joined(choices(row['Who the charity helps'])), 'what': joined(choices(row['What the charity does'])),
                'how': joined(choices(row['How the charity works'])), 'website': web_address(row['Website']),
                'postcode': code, 'area': town,
            }),
        }


READERS = {'ew': england_wales, 'sc': scotland, 'ni': northern_ireland}
# Fewer charities than this means a broken file, not a smaller sector.
FEWEST = {'ew': 160_000, 'sc': 20_000, 'ni': 5_000}


def tab_file(path: Path):
    with path.open(encoding='utf-8-sig', newline='') as stream:
        yield from csv.DictReader(stream, delimiter='\t', quoting=csv.QUOTE_NONE)


def comma_file(path: Path):
    raw = path.read_bytes()
    try:
        content = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        content = raw.decode('cp1252', errors='replace')
    yield from csv.DictReader(io.StringIO(content, newline=''))


def read_register(register: str, folder: Path, fewest: int | None = None) -> list[dict]:
    rows, seen = [], set()
    for row in READERS[register](folder):
        if row['name'] and row['id'] not in seen:
            seen.add(row['id'])
            rows.append({**dict.fromkeys(COLUMNS), **row})
    live = sum(r['status'] == 'registered' for r in rows)
    if live < (FEWEST[register] if fewest is None else fewest):
        raise ValueError(f'Only {live:,} charities in the {register} register, so its file is not complete.')
    return rows


# ------------------------------------------------------------------ download

def fetch(register: str, folder: Path) -> str:
    """Download one register and return the date of its data."""
    folder.mkdir(parents=True, exist_ok=True)
    today = dt.date.today().isoformat()
    if register == 'ew':
        return min(fetch_register(table, folder)['extract_date'] or today
                   for table in ('charity', 'charity_classification', 'charity_governing_document'))
    if register == 'sc':
        for name, url in SCOTLAND.items():
            download(url, folder / f'{name}.zip')
            with zipfile.ZipFile(folder / f'{name}.zip') as z:
                (member,) = [n for n in z.namelist() if n.lower().endswith('.csv')]
                (folder / f'{name}.csv').write_bytes(z.read(member))
        return today
    page = urllib.request.Request(NORTHERN_IRELAND + '/charity-search/', headers={'User-Agent': USER_AGENT})
    with urllib.request.urlopen(page, timeout=60) as response:
        found = re.search(r'homePageId\W+([0-9a-f-]{36})', response.read().decode().replace('&amp;', '&').replace('&quot;', '"'))
    if not found:
        raise ValueError('The Northern Ireland register has changed how its download works.')
    query = urllib.parse.urlencode({'homePageId': found[1], 'pageNumber': 1, 'sortOption': 'Rank;asc',
                                    'searchText': '', 'include': 'Removed'})
    download(f'{NORTHERN_IRELAND}/api/charity-search/exportSearchResultsToCsv/?{query}', folder / 'register.csv')
    return today


def ask_postcodes(batch: list[str]) -> dict:
    request = urllib.request.Request(POSTCODES + '?filter=postcode,latitude,longitude,admin_district',
                                     json.dumps({'postcodes': batch}).encode(),
                                     {'Content-Type': 'application/json', 'User-Agent': USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        answers = json.load(response)['result']
    return {a['query']: a['result'] and [a['result']['latitude'], a['result']['longitude'], a['result']['admin_district']]
            for a in answers}


def locate(rows: list[dict], cache: Path, ask=ask_postcodes) -> None:
    """Put each registered address on the map. An unknown postcode takes the middle of its neighbours."""
    known = json.loads(cache.read_text()) if cache.exists() else {}
    new = sorted({r['postcode'] for r in rows if r['postcode']} - known.keys())
    batches = [new[start:start + 100] for start in range(0, len(new), 100)]

    def patiently(batch: list[str]) -> dict:
        for wait in (2, 10, 30):
            try:
                return ask(batch)
            except OSError:
                time.sleep(wait)
        return ask(batch)

    with concurrent.futures.ThreadPoolExecutor(4) as pool:  # a free public service, so ask it gently
        for i, answers in enumerate(pool.map(patiently, batches), 1):
            known.update(answers)
            if i % 100 == 0 or i == len(batches):
                cache.write_text(json.dumps(known))  # a load that stops halfway carries on from here
                print(f'{i * 100:,} of about {len(new):,} postcodes')
    sectors = collections.defaultdict(list)
    for code, place in known.items():
        if place and place[0] is not None:
            sectors[code[:-2]].append(place)
    for row in rows:
        place = known.get(row['postcode'] or '')
        near = sectors.get((row['postcode'] or '')[:-2])
        if place and place[0] is not None:
            row['lat'], row['lng'], row['area'] = round(place[0], 5), round(place[1], 5), place[2] or row['area']
        elif near:
            row['lat'] = round(sum(p[0] for p in near) / len(near), 3)
            row['lng'] = round(sum(p[1] for p in near) / len(near), 3)


# ------------------------------------------------------------------ write and load

def literal(value) -> str:
    if value is None:
        return 'NULL'
    return str(value) if isinstance(value, (int, float)) else "'" + value.replace("'", "''") + "'"


def statements(rows: list[dict], meta: dict):
    table = meta['table']
    yield 'CREATE TABLE IF NOT EXISTS register_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);'
    yield f'DROP TABLE IF EXISTS {table}_text;'
    yield f'DROP TABLE IF EXISTS {table};'
    yield (f'CREATE TABLE {table}(id INTEGER PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL, registered_on TEXT, '
           'removed_on TEXT, warning TEXT, income INTEGER, accounts_to TEXT, purpose TEXT, who TEXT, what TEXT, '
           'how TEXT, website TEXT, postcode TEXT, area TEXT, lat REAL, lng REAL, page INTEGER);')
    batch, size = [], 0
    for row in rows:
        values = '(' + ','.join(literal(row[c]) for c in COLUMNS) + ')'
        length = len(values.encode()) + 2
        if batch and size + length > LONGEST_STATEMENT:
            yield f'INSERT INTO {table} VALUES\n' + ',\n'.join(batch) + ';'
            batch, size = [], 0
        batch.append(values)
        size += length
    if batch:
        yield f'INSERT INTO {table} VALUES\n' + ',\n'.join(batch) + ';'
    yield f"CREATE INDEX {table}_lat ON {table}(lat) WHERE status = 'registered';"
    yield (f"CREATE VIRTUAL TABLE {table}_text USING fts5(name, purpose, who, what, content='{table}', "
           "content_rowid='id', tokenize='porter unicode61 remove_diacritics 2');")
    yield (f'INSERT INTO {table}_text(rowid, name, purpose, who, what) '
           f"SELECT id, name, purpose, who, what FROM {table} WHERE status = 'registered';")
    yield f"INSERT INTO {table}_text({table}_text) VALUES('optimize');"
    yield f"INSERT OR REPLACE INTO register_meta VALUES('active', {literal(json.dumps(meta))});"


def describe(rows: list[dict], dates: dict[str, str]) -> dict:
    version = hashlib.sha256(json.dumps([dates, [list(r.values()) for r in rows]]).encode()).hexdigest()[:16]
    counts = collections.Counter((register_of(r['id']), r['status']) for r in rows)
    return {'table': f'register_{version}', 'registers': {
        name: {'as_of': dates[name], 'registered': counts[name, 'registered'], 'removed': counts[name, 'removed']}
        for name in dates}}


def summary(rows: list[dict]) -> str:
    """How full each field is, and the options charities ticked. Enough to see that a file has changed."""
    live = [r for r in rows if r['status'] == 'registered']
    dated = sum(r['removed_on'] is not None for r in rows if r['status'] == 'removed')
    lines = [f'{len(live):,} registered, {len(rows) - len(live):,} removed ({dated:,} with a date)']
    for field in ('registered_on', 'income', 'accounts_to', 'purpose', 'website', 'postcode', 'area'):
        lines.append(f'{field}: {sum(r[field] is not None for r in live) / len(live):.1%}')
    lines.append(f"income of zero: {sum(r['income'] == 0 for r in live) / len(live):.1%}")
    for field in ('who', 'what', 'how'):
        ticked = collections.Counter(o for r in live for o in (r[field] or '').split('|') if o)
        lines.append(f'{field}: {len(ticked)} options: ' + '; '.join(f'{o} {n:,}' for o, n in ticked.most_common(20)))
    return '\n'.join(lines)


def register_of(identifier: int) -> str:
    return max((r for r in OFFSET if identifier >= OFFSET[r]), key=OFFSET.get)


def wrangler(where: str, *command: str) -> str:
    run = subprocess.run([str(TOOLKIT / 'node_modules/.bin/wrangler'), 'd1', 'execute', 'DB', where, *command],
                         check=True, stdout=subprocess.PIPE, text=True, cwd=TOOLKIT,
                         env={**os.environ, 'WRANGLER_SEND_METRICS': 'false'})
    return run.stdout


def query(where: str, sql: str) -> list[dict]:
    return json.loads(wrangler(where, '--json', '--command', sql))[0]['results']


def load(sql: Path, meta: dict, where: str) -> None:
    wrangler(where, '--file', str(sql), '--yes')
    active = json.loads(query(where, "SELECT value FROM register_meta WHERE key = 'active'")[0]['value'])
    if active != meta:
        raise RuntimeError('The app did not switch to the new copy.')
    names = [r['name'] for r in query(where, "SELECT name FROM sqlite_master WHERE type = 'table'")]
    for old in names:
        if re.fullmatch(r'register_[0-9a-f]{16}', old) and old != meta['table']:
            query(where, f'DROP TABLE IF EXISTS {old}_text')
            query(where, f'DROP TABLE IF EXISTS {old}')


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    where = parser.add_mutually_exclusive_group(required=True)
    where.add_argument('--local', action='store_const', const='--local', dest='where', help='the database on this computer')
    where.add_argument('--remote', action='store_const', const='--remote', dest='where', help='your Cloudflare database')
    where.add_argument('--check', action='store_true', help='only read the registers and say what is in them')
    parser.add_argument('--raw', type=Path, default=Path('~/.cache/toolkit-1/register'), help='folder for the downloads')
    parser.add_argument('--registers', nargs='+', choices=list(OFFSET), default=list(OFFSET))
    parser.add_argument('--keep-downloads', action='store_true', help='use the files that are already there')
    options = parser.parse_args()
    raw = options.raw.expanduser()
    rows, dates = [], {}
    for register in options.registers:
        stamp = raw / register / 'as_of.txt'
        if not options.keep_downloads:
            print(f'Downloading the {register} register')
            as_of = fetch(register, raw / register)
            stamp.write_text(as_of)
        dates[register] = stamp.read_text().strip()
        found = read_register(register, raw / register)
        rows += found
        if options.check:
            some = sorted({r['postcode'] for r in found if r['postcode']})[:100]
            placed = sum(place is not None for place in ask_postcodes(some).values())
            print(f'{register}, {dates[register]}: {summary(found)}\n{placed} of {len(some)} postcodes placed\n')
    if options.check:
        return
    print(f'Placing {len(rows):,} charities on the map')
    locate(rows, raw / 'postcodes.json')
    rows.sort(key=lambda r: r['id'])
    meta = describe(rows, dates)
    sql = raw / 'register.sql'
    with sql.open('w', encoding='utf-8') as out:
        for statement in statements(rows, meta):
            out.write(statement + '\n')
    load(sql, meta, options.where)
    for name, facts in meta['registers'].items():
        print(f"{name}: {facts['registered']:,} registered and {facts['removed']:,} removed, as of {facts['as_of']}")


if __name__ == '__main__':
    main()
