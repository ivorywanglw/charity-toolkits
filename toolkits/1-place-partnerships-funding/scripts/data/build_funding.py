"""Build static/funding/ from the files that fetch_sources.py downloaded.

    uv run --with duckdb scripts/data/build_funding.py --raw ~/.cache/toolkit-1

What each step does, and why, is in scripts/data/README.md. Three rules matter most:

* Awards to individual people are dropped as the files are read, and are only ever counted.
* A missing value stays null. Zero is written only when something was counted and came to zero.
* An award shows what a funder did. It never shows that a funder is open, or that it would refuse.
"""
from __future__ import annotations

import argparse
import collections
import datetime as dt
import json
import re
import sys
from pathlib import Path

import duckdb

TOOLKIT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(TOOLKIT.parents[1] / 'packages' / 'identifiers'))
from identifiers import parse_area_code, parse_org_id, primary_org_id  # noqa: E402

CHARITY_SCHEMES = ('GB-CHC', 'GB-SC', 'GB-NIC')
BANDS = [
    ('under_10k', 0), ('10k_100k', 10_000), ('100k_500k', 100_000),
    ('500k_1m', 500_000), ('1m_5m', 1_000_000), ('5m_plus', 5_000_000),
]
# UK-CAT codes behind each cause. A charity can have several causes, or none.
CAUSES = {
    'children_young_people': ['BE102', 'BE104', 'BE114', 'BE115', 'CC', 'AS3', 'FA108'],
    'older_people': ['BE108'],
    'disabled_people': ['BE2', 'BE110'],
    'health': ['HE'],
    'mental_health': ['HE210'],
    'arts_culture': ['AR'],
    'heritage': ['HR'],
    'environment': ['EN'],
    'animals': ['AN'],
    'sport_activity': ['LE106', 'LE101'],
    'faith': ['RL'],
    'housing_homelessness': ['HO'],
    'poverty_food': ['SW105', 'SW3', 'SW101'],
    'rights_justice': ['SO104', 'SO105', 'SO106', 'CJ', 'CA101'],
    'refugees_migrants': ['BE101', 'BE107'],
    'community_places': ['FA', 'AS101', 'EC101'],
    'education_training': ['ED'],
    'overseas': ['EC103'],
}
# The programme matcher's focus list, so that a cause can stand in for a focus.
FOCUS = {
    'sport': ['sport_activity'], 'youth': ['children_young_people'],
    'environment': ['environment', 'animals'], 'heritage': ['heritage', 'arts_culture'],
    'justice': ['rights_justice', 'refugees_migrants'],
    'community': ['community_places', 'older_people', 'disabled_people', 'mental_health', 'poverty_food'],
}
MIN_AWARDS_FOR_TYPICAL = 5
MIN_AWARDS_FOR_PROGRAMME = 5

EXTRA = ' (additional data)'
GRANT_COLUMNS = {
    'award_id': 'Identifier', 'title': 'Title', 'about': 'Description', 'currency': 'Currency',
    'amount': 'Amount Awarded', 'award_date': 'Award Date',
    'individual': 'Recipient Individual Id', 'recipient_type': '360Giving Recipient Type' + EXTRA,
    'recipient_given': 'Recipient Org:Identifier', 'recipient': 'Recipient Org Canonical Org ID' + EXTRA,
    'recipient_income': 'Recipient Organisation Information: Latest Income' + EXTRA,
    'funder_given': 'Funding Org:Identifier', 'funder': 'Funding Org Canonical Org ID' + EXTRA,
    'funder_name': 'Funding Org Canonical Name' + EXTRA,
    'funder_type': '360Giving Funding Organisation Type' + EXTRA,
    'programme': 'Grant Programme:Title', 'grant_type': 'Grant Type', 'open_call': 'From An Open Call?',
    'months': 'Planned Dates:Duration (months)', 'starts': 'Planned Dates:Start Date',
    'ends': 'Planned Dates:End Date', 'publisher': 'Publisher Name', 'licence': 'License',
    'council_stated': 'Beneficiary District Geographic code' + EXTRA,
    'council_registered': 'Recipient District Geographic code' + EXTRA,
    'region_stated': 'Beneficiary Region' + EXTRA, 'region': 'Recipient Region Name' + EXTRA,
}


def sql_list(values) -> str:
    return '[' + ', '.join("'" + str(v).replace("'", "''") + "'" for v in values) + ']'


# ------------------------------------------------------------------ read and clean

def read_grants(con, raw: Path, manifest: list[dict]) -> dict:
    """Read organisation awards only, and check that every region arrived whole."""
    files = [str(raw / 'grantnav' / entry['file']) for entry in manifest]
    columns = ', '.join(f'"{source}" AS {name}' for name, source in GRANT_COLUMNS.items() if name != 'about')
    columns += f', md5("{GRANT_COLUMNS["about"]}") AS about'  # only ever compared, so keep a fingerprint
    source = (f"read_csv({sql_list(files)}, header = true, all_varchar = true, filename = true, "
              "quote = '\"', escape = '\"', max_line_size = 20000000)")
    is_person = ("(coalesce(\"Recipient Individual Id\", '') <> '' OR "
                 f"coalesce(\"360Giving Recipient Type{EXTRA}\", '') = 'Individual')")
    con.execute(f'CREATE TABLE raw AS SELECT {columns} FROM {source} WHERE NOT {is_person}')
    counted = dict(con.execute(
        f"SELECT parse_filename(filename), count(*) FROM {source} GROUP BY 1").fetchall())
    for entry in manifest:
        if counted.get(entry['file']) != entry['expected_rows']:
            raise ValueError(f"{entry['region']}: expected {entry['expected_rows']} awards, "
                             f"read {counted.get(entry['file'])}. Download it again.")
    return {'awards_read': sum(counted.values()),
            'awards_to_individuals_dropped': sum(counted.values()) - count(con, 'raw')}


def count(con, table: str) -> int:
    return con.execute(f'SELECT count(*) FROM {table}').fetchone()[0]


def main_charity(org_id: str | None) -> str | None:
    """The identifier to group by: a linked charity counts as part of its main charity."""
    if org_id is None:
        return None
    return parse_org_id(org_id).get('part_of') or org_id


def tidy_id(matched: str | None, given: str | None) -> str | None:
    """GrantNav's own match first, then the funder's; a funder's private number is the last resort."""
    public = primary_org_id([matched]) or primary_org_id([given])
    if public:
        return main_charity(public)
    parsed = (parse_org_id(raw) for raw in (matched, given))
    return next((p['id'] for p in parsed if p['status'] == 'local'), None)


def move_northern_irish_charities(con) -> int:
    """Put Northern Irish charity numbers that were published as English ones on the right register.

    No charity in England and Wales has a six-digit number that starts with 1. Elsewhere in the UK such
    a number is more often a mistyped English one, so only awards in Northern Ireland are changed.
    """
    wrong = r"region = 'Northern Ireland' AND regexp_full_match({0}, 'GB-CHC-1[0-9]{{5}}')"
    moved = con.execute(f'SELECT count(*) FROM raw WHERE {wrong.format("recipient")}').fetchone()[0]
    for column in ('recipient', 'recipient_given'):
        con.execute(f"UPDATE raw SET {column} = replace({column}, 'GB-CHC-', 'GB-NIC-') WHERE {wrong.format(column)}")
    return moved


def tidy_ids(con) -> None:
    """Map every pair of identifiers seen in the awards to one tidy identifier and its scheme."""
    pairs = con.execute('''SELECT DISTINCT recipient, recipient_given FROM raw
                           UNION SELECT DISTINCT funder, funder_given FROM raw''').fetchall()
    rows = []
    for matched, given in pairs:
        tidy = tidy_id(matched, given)
        rows.append((matched, given, tidy, parse_org_id(tidy)['scheme'] if tidy else None))
    con.execute('CREATE TABLE ids (matched VARCHAR, given VARCHAR, id VARCHAR, scheme VARCHAR)')
    insert(con, 'ids', rows)


def insert(con, table: str, rows: list[tuple]) -> None:
    """Bulk insert through a JSON-free path that needs no extra package."""
    if not rows:
        return
    width = len(rows[0])
    columns = [[row[i] for row in rows] for i in range(width)]
    picks = ', '.join(f'unnest(${i + 1}::VARCHAR[])' for i in range(width))
    con.execute(f'INSERT INTO {table} SELECT {picks}', columns)


def clean_awards(con, as_of: str) -> dict:
    """Apply the row rules, then remove repeats. Returns how many rows each rule removed."""
    con.execute(f'''
        CREATE TABLE valid AS
        SELECT r.*, f.id AS funder_id, o.id AS recipient_id, o.scheme AS recipient_scheme,
               try_cast(left(award_date, 10) AS DATE) AS day, try_cast(amount AS DECIMAL(18, 2)) AS gbp
        FROM raw r
        LEFT JOIN ids f ON f.matched IS NOT DISTINCT FROM r.funder AND f.given IS NOT DISTINCT FROM r.funder_given
        LEFT JOIN ids o ON o.matched IS NOT DISTINCT FROM r.recipient AND o.given IS NOT DISTINCT FROM r.recipient_given
    ''')
    removed = {}

    def drop(name: str, condition: str) -> None:
        removed[name] = con.execute(f'SELECT count(*) FROM valid WHERE {condition}').fetchone()[0]
        con.execute(f'DELETE FROM valid WHERE {condition}')

    drop('no_usable_date_or_future_date', f"day IS NULL OR day > DATE '{as_of}'")
    drop('amount_missing_zero_or_negative', 'gbp IS NULL OR gbp <= 0')
    drop('not_in_pounds', "currency IS DISTINCT FROM 'GBP'")
    drop('no_usable_identifier', 'funder_id IS NULL OR recipient_id IS NULL')
    drop('funder_paying_itself', 'funder_id = recipient_id')

    # One award number should mean one award. If its key facts differ, none can be trusted.
    con.execute('''
        CREATE TABLE numbers AS
        SELECT award_id, count(DISTINCT (funder_id, recipient_id, day, gbp)) AS versions, count(*) AS n
        FROM valid GROUP BY award_id HAVING n > 1''')
    drop('award_number_used_for_different_awards',
         'award_id IN (SELECT award_id FROM numbers WHERE versions > 1)')
    before = count(con, 'valid')
    others = ', '.join(name for (name, *_) in con.execute('DESCRIBE valid').fetchall() if name != 'award_id')
    con.execute(f'''CREATE TABLE single AS
        SELECT * FROM valid WHERE award_id NOT IN (SELECT award_id FROM numbers)
        UNION ALL (SELECT DISTINCT ON (award_id) * FROM valid WHERE award_id IN (SELECT award_id FROM numbers)
                   ORDER BY award_id, {others})''')  # every column, so the same row is kept each time
    removed['award_number_repeated'] = before - count(con, 'single')

    # The same award is sometimes published again under a new number (see README, "Repeats").
    con.execute('''
        CREATE TABLE award AS
        SELECT DISTINCT ON (funder_id, recipient_id, day, gbp, title, programme, about) *
        FROM single
        ORDER BY funder_id, recipient_id, day, gbp, title, programme, about, award_id''')
    removed['same_award_under_another_number'] = count(con, 'single') - count(con, 'award')
    con.execute('''
        CREATE TABLE repeats AS
        SELECT s.funder_id, s.n - a.n AS n FROM
          (SELECT funder_id, count(*) n FROM single GROUP BY 1) s
          JOIN (SELECT funder_id, count(*) n FROM award GROUP BY 1) a USING (funder_id)
        WHERE s.n > a.n''')
    schemes = sql_list(CHARITY_SCHEMES)
    con.execute(f'''ALTER TABLE award ADD COLUMN charity BOOLEAN''')
    con.execute(f'''UPDATE award SET charity = list_contains({schemes}, recipient_scheme)''')
    for table in ('valid', 'single', 'numbers'):
        con.execute(f'DROP TABLE {table}')
    return removed


# ------------------------------------------------------------------ register and tags

def read_register(con, raw: Path) -> None:
    def table(name: str, columns: str, where: str = '') -> None:
        path = str(raw / 'register' / f'{name}.txt').replace("'", "''")
        con.execute(f'''CREATE TABLE {name} AS SELECT {columns} FROM read_csv('{path}', delim = '\t',
            header = true, all_varchar = true, quote = '', escape = '', max_line_size = 5000000) {where}''')

    # Contact address, phone and email are never read.
    table('charity', '''
        'GB-CHC-' || registered_charity_number AS id, charity_name AS name,
        charity_registration_status AS status, left(date_of_removal, 10) AS removed_on,
        try_cast(latest_income AS DOUBLE) AS income, charity_contact_web AS web,
        charity_insolvent = 'True' AS insolvent, charity_in_administration = 'True' AS in_administration,
        charity_activities AS activities''', "WHERE linked_charity_number = '0'")
    period = "'GB-CHC-' || registered_charity_number AS id, try_cast(left(fin_period_end_date, 10) AS DATE) AS year_end"
    table('charity_annual_return_parta', f'''{period}, try_cast(total_gross_income AS DOUBLE) AS income,
        grant_making_is_main_activity = 'True' AS mainly_grants, latest_fin_period_submitted_ind = 'True' AS latest''')
    table('charity_annual_return_partb', f'''{period},
        try_cast(expenditure_grants_institution AS DOUBLE) AS grants_to_organisations,
        latest_fin_period_submitted_ind = 'True' AS latest''')
    table('charity_classification', '''
        'GB-CHC-' || registered_charity_number AS id, classification_type AS kind,
        classification_description AS label''', "WHERE linked_charity_number = '0'")
    table('charity_area_of_operation', '''
        'GB-CHC-' || registered_charity_number AS id, geographic_area_type AS kind,
        geographic_area_description AS place,
        geographic_area_type <> 'Country'
          OR geographic_area_description IN ('Scotland', 'Northern Ireland') AS in_uk''',
        "WHERE linked_charity_number = '0'")
    con.execute('CREATE VIEW uk_place AS SELECT * FROM charity_area_of_operation WHERE in_uk')


def read_causes(con, raw: Path) -> None:
    files = sorted(str(p) for p in (raw / 'ukcat').glob('charities_*-ukcat.csv'))
    con.execute(f'''CREATE TABLE tag AS SELECT DISTINCT org_id AS id, ukcat_code AS code
                    FROM read_csv({sql_list(files)}, header = true, all_varchar = true)''')
    con.execute('CREATE TABLE cause (id VARCHAR, cause VARCHAR)')
    for cause, codes in CAUSES.items():
        test = ' OR '.join(f"starts_with(code, '{c}')" if len(c) < 5 else f"code = '{c}'" for c in codes)
        con.execute(f"INSERT INTO cause SELECT DISTINCT id, '{cause}' FROM tag WHERE {test}")


REFUSES = re.compile(
    r'\b(not?|nor|never|cannot|rather than|without)\b[^.;]{0,80}\bunsolicited\b'
    r'|\bunsolicited\b[^.;]{0,80}\b(not|no|never|cannot)\b', re.I)


def refusal_sentence(text: str | None) -> str | None:
    """The charity's own words in the register, when they say it takes no unsolicited requests."""
    if not text or 'unsolicited' not in text.lower():
        return None
    for sentence in re.split(r'(?<=[.!?;])\s+', ' '.join(text.split())):
        if REFUSES.search(sentence):
            at = sentence.lower().index('unsolicited')
            start = 0 if len(sentence) <= 240 else max(0, sentence.rfind(' ', 0, max(0, at - 120)) + 1)
            part = sentence[start:start + 240].rstrip()
            return ('…' if start else '') + part + ('…' if start + 240 < len(sentence) else '')
    return None


# ------------------------------------------------------------------ describe funders

def tidy_name(name: str) -> str:
    """Published names, with ones typed entirely in capitals made readable."""
    name = ' '.join(name.replace('\x00', '').split())
    if not name.isupper() or len(name) < 9:
        return name
    small = {'and', 'of', 'the', 'for', 'in', 'to', 'on', 'at', 'by', 'with'}
    words = [w.lower() if i and w.lower() in small else w.capitalize() for i, w in enumerate(name.split())]
    return re.sub(r"\((\w)", lambda m: '(' + m[1].upper(), ' '.join(words))


def rounded(value):
    return None if value is None else int(round(value))


def day_after(end: dt.date, years: int) -> dt.date:
    """The first day of the period of so many years that finishes on `end`."""
    try:
        same_day = end.replace(year=end.year - years)
    except ValueError:  # 29 February
        same_day = end.replace(year=end.year - years, day=28)
    return same_day + dt.timedelta(days=1)


def prepare_recent(con, as_of: str) -> dict:
    """Awards in the last five years, with the recipient's income when each award was made."""
    end = dt.date.fromisoformat(as_of)
    start, new_since = day_after(end, 5), day_after(end, 2)
    con.execute(f'''
        CREATE TABLE recent AS
        WITH a AS (SELECT * FROM award WHERE day >= DATE '{start}'),
        before AS (  -- the last accounts closed on or before the award
          SELECT a.award_id, p.income FROM a ASOF JOIN
            (SELECT * FROM charity_annual_return_parta WHERE income IS NOT NULL AND year_end IS NOT NULL) p
            ON a.recipient_id = p.id AND a.day >= p.year_end)
        SELECT a.*, coalesce(b.income, c.income, try_cast(a.recipient_income AS DOUBLE)) AS income,
               b.income IS NOT NULL AS income_at_award,
               CASE WHEN try_cast(months AS DOUBLE) > 0 THEN try_cast(months AS DOUBLE)
                    ELSE nullif(date_diff('month', try_cast(left(starts, 10) AS DATE),
                                          try_cast(left(ends, 10) AS DATE)), 0) END AS length
        FROM a LEFT JOIN before b USING (award_id) LEFT JOIN charity c ON c.id = a.recipient_id''')
    return {'start': start.isoformat(), 'end': as_of, 'new_since': new_since.isoformat()}


def group(con, sql: str) -> dict:
    """Rows of (funder, key, value) as {funder: {key: value}}."""
    out: dict = collections.defaultdict(dict)
    for funder, key, value in con.execute(sql).fetchall():
        out[funder][key] = value
    return out


def band_case(column: str) -> str:
    tests = ' '.join(f"WHEN {column} >= {low} THEN '{name}'" for name, low in reversed(BANDS))
    return f"CASE WHEN {column} IS NULL OR {column} < 0 THEN 'unknown' {tests} END"


def describe_funders(con, window: dict) -> list[dict]:
    facts = con.execute(f'''
        SELECT funder_id, any_value(n.name), any_value(n.kind), count(*), sum(gbp),
               count(*) FILTER (charity), sum(gbp) FILTER (charity),
               count(DISTINCT recipient_id), count(DISTINCT recipient_id) FILTER (charity),
               quantile_cont(gbp, [0.25, 0.5, 0.75]) FILTER (charity AND grant_type IS DISTINCT FROM 'For regrant'),
               max(day), max(day) FILTER (charity),
               count(*) FILTER (open_call = 'Yes'), count(*) FILTER (open_call = 'No'),
               median(length) FILTER (charity AND length BETWEEN 1 AND 120),
               count(length) FILTER (charity AND length BETWEEN 1 AND 120),
               count(*) FILTER (grant_type = 'For regrant'),
               count(*) FILTER (charity AND grant_type IS DISTINCT FROM 'For regrant')
        FROM recent JOIN (  -- the name used most often
          SELECT funder_id, funder_name AS name, funder_type AS kind FROM recent GROUP BY 1, 2, 3
          QUALIFY row_number() OVER (PARTITION BY funder_id ORDER BY count(*) DESC, name, kind) = 1) n USING (funder_id)
        GROUP BY funder_id HAVING count(*) FILTER (charity) > 0''').fetchall()
    bands = group(con, f'''
        SELECT funder_id, {band_case('income')}, count(*) FROM
          (SELECT DISTINCT ON (funder_id, recipient_id) * FROM recent WHERE charity
           ORDER BY funder_id, recipient_id, day DESC, award_id) GROUP BY ALL''')
    regions = group(con, '''
        SELECT funder_id, place, count(DISTINCT recipient_id) FROM (
          SELECT funder_id, recipient_id,
                 CASE WHEN region_stated NOT IN ('', 'Undetermined') THEN region_stated ELSE region END AS place
          FROM recent WHERE charity) GROUP BY ALL''')
    causes = group(con, '''
        SELECT funder_id, cause, count(DISTINCT recipient_id) FROM recent JOIN cause ON id = recipient_id
        WHERE charity GROUP BY ALL''')
    tagged = dict(con.execute('''
        SELECT funder_id, count(DISTINCT recipient_id) FROM recent
        WHERE charity AND recipient_id IN (SELECT id FROM tag) GROUP BY 1''').fetchall())
    newcomers = {f: (new, total) for f, new, total in con.execute(f'''
        WITH first AS (SELECT funder_id, recipient_id, min(day) AS first_day, max(day) AS last_day
                       FROM award WHERE charity GROUP BY ALL),
        long AS (SELECT funder_id FROM award WHERE day < DATE '{window['new_since']}'
                 GROUP BY 1 HAVING count(DISTINCT year(day)) >= 3)
        SELECT funder_id, count(*) FILTER (first_day >= DATE '{window['new_since']}'), count(*)
        FROM first JOIN long USING (funder_id)
        WHERE last_day >= DATE '{window['new_since']}' GROUP BY 1''').fetchall()}
    repeats = dict(con.execute('SELECT funder_id, n FROM repeats').fetchall())
    register = register_facts(con)
    checks = compare_with_accounts(con)
    band_names = [name for name, _ in BANDS] + ['unknown']

    funders = []
    for (fid, name, kind, awards, gbp, c_awards, c_gbp, recipients, charities, spread, last, c_last,
         yes, no, months, with_months, regrant, in_spread) in facts:
        new = newcomers.get(fid)
        enough = in_spread >= MIN_AWARDS_FOR_TYPICAL
        funders.append({
            'id': fid, 'name': tidy_name(name), 'type': kind,
            'awards_5y': awards, 'gbp_5y': rounded(gbp), 'recipients_5y': recipients,
            'charity_awards_5y': c_awards, 'charity_gbp_5y': rounded(c_gbp), 'charities_5y': charities,
            'last_award': last.isoformat(), 'last_charity_award': c_last.isoformat(),
            'typical_award': dict(zip(('low', 'middle', 'high'), map(rounded, spread))) if enough else None,
            'typical_months': rounded(months) if with_months >= max(5, c_awards / 2) else None,
            'open_call': {'yes': yes, 'no': no, 'not_stated': awards - yes - no},
            'new_charities_2y': {'new': new[0], 'of': new[1]} if new and new[1] else None,
            'charity_income': {b: bands[fid].get(b, 0) for b in band_names},
            'regions': dict(sorted(regions[fid].items(), key=lambda kv: (-kv[1], kv[0]))),
            'causes': dict(sorted(causes[fid].items(), key=lambda kv: (-kv[1], kv[0]))),
            'charities_with_causes': tagged.get(fid, 0),
            'awards_for_regranting': regrant, 'repeats_removed': repeats.get(fid, 0),
            'register': register.get(fid), 'accounts_check': checks.get(fid),
        })
    return sorted(funders, key=lambda f: (-f['charities_5y'], f['id']))


def register_facts(con) -> dict:
    """What the Charity Commission holds about each funder that is a charity in England and Wales."""
    rows = con.execute('''
        SELECT c.id, c.status, c.removed_on, c.insolvent, c.in_administration, c.web, c.activities,
               a.mainly_grants, b.grants_to_organisations, b.year_end
        FROM charity c
        LEFT JOIN charity_annual_return_parta a ON a.id = c.id AND a.latest
        LEFT JOIN charity_annual_return_partb b ON b.id = c.id AND b.latest''').fetchall()
    successors = dict(con.execute("""
        SELECT old.id, any_value(new.id) FROM charity old JOIN charity new
          ON upper(new.name) = upper(old.name) AND new.status = 'Registered'
        WHERE old.status <> 'Registered' AND old.id IN (SELECT funder_id FROM recent)
        GROUP BY old.id HAVING count(*) = 1""").fetchall())
    return {r[0]: {
        'status': 'registered' if r[1] == 'Registered' else 'removed', 'removed_on': r[2] or None,
        'same_name_now_registered': successors.get(r[0]),
        'insolvent': r[3], 'in_administration': r[4], 'website': tidy_web(r[5]),
        'says_no_unsolicited_requests': refusal_sentence(r[6]),
        'mainly_grant_making': r[7],
        'grants_to_organisations_gbp': rounded(r[8]), 'accounts_to': r[9].isoformat() if r[9] else None,
    } for r in rows}


def tidy_web(raw: str | None) -> str | None:
    text = (raw or '').strip().rstrip('/')
    if not text or ' ' in text or '@' in text or '.' not in text:
        return None
    text = re.sub(r'^(https?:)/*', r'\1//', text, flags=re.I)
    return text if re.match(r'https?://', text, re.I) else f'https://{text}'


def compare_with_accounts(con) -> dict:
    """Published awards against the grants total in the funder's own accounts, for its latest full year.

    `coverage` says how to read the share. "unclear" means the two cannot be compared: the accounts may
    count a grant when it is promised, or the figure in the register may be wrong.
    """
    def coverage(share: float) -> str:
        return ('mostly missing' if share < 0.3 else 'partial' if share < 0.7
                else 'close' if share <= 1.3 else 'unclear')

    rows = con.execute('''
        WITH seen AS (SELECT funder_id, min(day) AS first_day, max(day) AS last_day FROM award GROUP BY 1)
        SELECT b.id, b.year_end, b.grants_to_organisations, sum(a.gbp)::DOUBLE
        FROM charity_annual_return_partb b
        JOIN seen s ON s.funder_id = b.id AND s.last_day >= b.year_end AND s.first_day <= b.year_end - INTERVAL 1 YEAR
        LEFT JOIN award a ON a.funder_id = b.id AND a.day <= b.year_end AND a.day > b.year_end - INTERVAL 1 YEAR
        WHERE b.grants_to_organisations >= 1000  -- smaller figures are placeholders
        GROUP BY ALL ORDER BY b.id, b.year_end''').fetchall()
    return {fid: {'year_to': end.isoformat(), 'accounts_gbp': rounded(total),
                  'published_gbp': rounded(published or 0), 'share': round((published or 0) / total, 2),
                  'coverage': coverage((published or 0) / total)}
            for fid, end, total, published in rows}


def describe_programmes(con) -> list[list]:
    rows = con.execute(f'''
        SELECT funder_id, trim(programme) AS title, count(DISTINCT recipient_id), count(*),
               quantile_cont(gbp, [0.25, 0.5, 0.75]), max(day),
               count(*) FILTER (open_call = 'Yes'), count(*) FILTER (open_call = 'No')
        FROM recent WHERE charity AND trim(coalesce(programme, '')) <> ''
        GROUP BY 1, 2 HAVING count(*) >= {MIN_AWARDS_FOR_PROGRAMME}
        ORDER BY 1, 3 DESC, 2''').fetchall()
    return [[f, ' '.join(t.split()), n, a, *map(rounded, spread), last.isoformat(), yes, no]
            for f, t, n, a, spread, last, yes, no in rows]


def describe_councils(con) -> dict:
    """Charities funded in each council area, moving replaced council codes to today's."""
    rows = con.execute('''
        SELECT coalesce(nullif(council_stated, ''), nullif(council_registered, '')) AS code,
               nullif(council_stated, '') IS NOT NULL AS stated, funder_id, recipient_id, count(*), sum(gbp), max(year(day))
        FROM recent WHERE charity GROUP BY ALL''').fetchall()
    areas: dict = collections.defaultdict(lambda: collections.defaultdict(lambda: [set(), 0, 0, 0, 0]))
    unplaced = 0
    for code, stated, funder, recipient, awards, gbp, year in rows:
        area = parse_area_code(code)
        today = (area['replaced_by'] or area['code']) if area else None
        if not isinstance(today, str):  # missing, or an old council split between several new ones
            unplaced += awards
            continue
        cell = areas[today][funder]
        cell[0].add(recipient)
        cell[1] += awards
        cell[2] += gbp
        cell[3] += awards if stated else 0
        cell[4] = max(cell[4], year)
    return {'awards_without_a_current_council': unplaced, 'councils': {
        code: sorted(([f, len(c[0]), c[1], c[3], rounded(c[2]), c[4]] for f, c in funders.items()),
                     key=lambda r: (-r[1], -r[2], r[0]))
        for code, funders in sorted(areas.items())}}


def shard(org_id: str) -> str:
    """The last two digits of the number inside an identifier: GB-SC-SC012345 is in 45."""
    digits = re.sub(r'\D', '', org_id.split('-', 2)[2])
    return digits[-2:].zfill(2)


def describe_links(con) -> dict[str, dict]:
    shards: dict[str, dict] = {f'{i:02d}': {} for i in range(100)}
    for recipient, *row in con.execute('''
            SELECT recipient_id, funder_id, count(*), sum(gbp), max(year(day)) FROM recent
            WHERE charity GROUP BY 1, 2 ORDER BY recipient_id, 3 DESC, 4 DESC, funder_id''').fetchall():
        shards[shard(recipient)].setdefault(recipient, []).append([row[0], row[1], rounded(row[2]), row[3]])
    return shards


def describe_other_grant_makers(con, seen: set[str]) -> list[dict]:
    """Registered charities whose main work is grants to organisations, with no award in this data.

    That does not mean that they publish nothing. Wellcome Trust does, for example, but without a
    place, and the regional files only hold awards that have one.
    """
    rows = con.execute('''
        SELECT c.id, c.name, c.web, c.activities, b.grants_to_organisations, b.year_end,
               (SELECT list(DISTINCT label ORDER BY label) FROM charity_classification k
                 WHERE k.id = c.id AND k.kind = 'What'),
               (SELECT list(DISTINCT label ORDER BY label) FROM charity_classification k
                 WHERE k.id = c.id AND k.kind = 'Who'),
               (SELECT list(DISTINCT place ORDER BY place) FROM uk_place o WHERE o.id = c.id),
               EXISTS (SELECT 1 FROM charity_area_of_operation o WHERE o.id = c.id AND NOT in_uk)
        FROM charity c
        JOIN charity_annual_return_parta a ON a.id = c.id AND a.latest AND a.mainly_grants
        JOIN charity_annual_return_partb b ON b.id = c.id AND b.latest AND b.grants_to_organisations > 0
        WHERE c.status = 'Registered' AND NOT c.insolvent AND NOT c.in_administration
          AND c.id IN (SELECT id FROM charity_classification WHERE label = 'Makes Grants To Organisations')
          AND c.id IN (SELECT id FROM uk_place)
        ORDER BY b.grants_to_organisations DESC, c.id''').fetchall()
    return [{
        'id': fid, 'name': tidy_name(name), 'website': tidy_web(web),
        'grants_to_organisations_gbp': rounded(gbp), 'accounts_to': end.isoformat(),
        'says_no_unsolicited_requests': refusal_sentence(activities),
        'what': what or [], 'who': who or [],
        'uk_places': places[:12], 'uk_places_total': len(places), 'also_overseas': overseas,
    } for fid, name, web, activities, gbp, end, what, who, places, overseas in rows if fid not in seen]


# ------------------------------------------------------------------ write

def write(path: Path, value) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n'
    path.write_text(text, encoding='utf-8')
    return len(text.encode())


def write_rows(path: Path, rows: list[dict]) -> int:
    """One record on each line, so that a refresh gives a readable diff."""
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows)
    path.write_text(f'[\n{lines}\n]\n', encoding='utf-8')
    return path.stat().st_size


def provenance(manifest: dict, as_of: str, window: dict) -> list[dict]:
    """One entry for each source, in the shape that the app's list of sources reads."""
    def latest(part: str) -> str:
        return max(e['retrieved_at'] for e in manifest[part])
    return [{
        'source_id': 'grantnav-uk', 'title': 'Awards published to the 360Giving standard, all 12 UK regions',
        'publisher': '360Giving (GrantNav); each funder publishes its own awards',
        'source_url': 'https://grantnav.threesixtygiving.org/', 'licence': 'CC BY 4.0',
        'licence_url': 'https://creativecommons.org/licenses/by/4.0/',
        'attribution': 'Contains data from GrantNav, a 360Giving application, under CC BY 4.0. '
                       'Each funder\'s own licence is in licences.json.',
        'retrieved_at': latest('grantnav'), 'as_of': as_of, 'period': f"{window['start']} to {window['end']}",
        'resolution': 'organisation', 'evidence_type': 'administrative_count',
        'method': 'Awards in pounds to organisations. Awards to individual people are dropped, and an award '
                  'published twice is counted once. Awards without a place are not in the regional files, '
                  'so having no award here does not mean that a charity has no funders.',
    }, {
        'source_id': 'ccew-register', 'title': 'Register of charities, full extract',
        'publisher': 'Charity Commission for England and Wales',
        'source_url': 'https://register-of-charities.charitycommission.gov.uk/en/register/full-register-download',
        'licence': 'OGL v3.0',
        'licence_url': 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
        'attribution': 'Contains public sector information licensed under the Open Government Licence v3.0.',
        'retrieved_at': latest('register'),
        'as_of': max(e['extract_date'] for e in manifest['register'] if e.get('extract_date')),
        'resolution': 'organisation', 'evidence_type': 'administrative_count',
        'method': 'Income, status and grants paid, for charities in England and Wales. '
                  'The table of trustees and the contact details are not used.',
    }, {
        'source_id': 'uk-cat', 'title': 'UK Charity Activity Tags', 'publisher': 'Charity Classification project',
        'source_url': 'https://charityclassification.org.uk/', 'licence': 'CC BY 4.0',
        'licence_url': 'https://creativecommons.org/licenses/by/4.0/',
        'attribution': 'UK Charity Activity Tags from charityclassification.org.uk, under CC BY 4.0.',
        'retrieved_at': latest('ukcat'), 'as_of': latest('ukcat')[:10],
        'resolution': 'organisation', 'evidence_type': 'modelled_estimate',
        'method': 'Tags found by matching words in each charity\'s description. They can be wrong or missing, '
                  'so they order results and never remove one.',
    }]


def build(raw: Path, out: Path) -> dict:
    manifest = json.loads((raw / 'manifest.json').read_text())
    as_of = min(e['retrieved_at'] for e in manifest['grantnav'])[:10]
    con = duckdb.connect()
    con.execute('SET preserve_insertion_order = false')
    counts = read_grants(con, raw, manifest['grantnav'])
    counts['northern_irish_numbers_corrected'] = move_northern_irish_charities(con)
    tidy_ids(con)
    counts['removed'] = clean_awards(con, as_of)
    read_register(con, raw)
    read_causes(con, raw)
    window = prepare_recent(con, as_of)

    funders = describe_funders(con, window)
    listed = {f['id'] for f in funders}
    programmes = [p for p in describe_programmes(con) if p[0] in listed]
    councils = describe_councils(con)
    links = describe_links(con)
    seen = {r[0] for r in con.execute('SELECT DISTINCT funder_id FROM award').fetchall()}
    seen |= {f['register']['same_name_now_registered'] for f in funders if f['register']}
    others = describe_other_grant_makers(con, seen)
    licences = [list(r) for r in con.execute('''
        SELECT publisher, licence, count(*) FROM recent GROUP BY ALL ORDER BY 1, 2''').fetchall()]

    for old in out.rglob('*.json'):
        old.unlink()
    sizes = {
        'funders.json': write_rows(out / 'funders.json', funders),
        'other-grant-makers.json': write_rows(out / 'other-grant-makers.json', others),
        'programmes.json': write(out / 'programmes.json', {'columns': [
            'funder_id', 'programme', 'charities', 'awards', 'low_gbp', 'middle_gbp', 'high_gbp',
            'last_award', 'open_call_yes', 'open_call_no'], 'rows': programmes}),
        'councils.json': write(out / 'councils.json', {'columns': [
            'funder_id', 'charities', 'awards', 'awards_where_funder_named_the_area', 'gbp', 'last_year'], **councils}),
        'provenance.json': write_rows(out / 'provenance.json', provenance(manifest, as_of, window)),
        'licences.json': write(out / 'licences.json', {'columns': ['publisher', 'licence_url', 'awards'], 'rows': licences}),
    }
    for key, recipients in links.items():
        sizes[f'links/{key}.json'] = write(out / 'links' / f'{key}.json', {
            'columns': ['funder_id', 'awards_5y', 'gbp_5y', 'last_year'], 'recipients': recipients})

    known, at_award, total = con.execute(
        'SELECT count(income), count(*) FILTER (income_at_award), count(*) FROM recent WHERE charity').fetchone()
    counts.update({
        'awards_kept_all_years': count(con, 'award'), 'awards_kept_5y': count(con, 'recent'),
        'charity_awards_5y': total, 'charity_awards_with_income': known,
        'charity_awards_with_income_at_the_time': at_award,
        'charities_funded_5y': sum(len(s) for s in links.values()),
        'funders': len(funders), 'programmes': len(programmes),
        'other_grant_makers': len(others),
    })
    index = {
        'as_of': as_of, 'window': window,
        'income_bands_from_gbp': dict(BANDS), 'causes': CAUSES, 'focus': FOCUS,
        'links': {'path': 'links/{key}.json',
                  'key': 'Keep only the digits of the number inside the identifier, then take the last two. '
                         'GB-CHC-230260 is in 60, GB-SC-SC012345 in 45, GB-NIC-100123 in 23.'},
        'counts': counts,
        'sources': [{k: e[k] for k in ('url', 'retrieved_at', 'sha256') if k in e} | {
            k: e[k] for k in ('expected_rows', 'extract_date', 'version') if e.get(k)}
            for part in manifest.values() for e in part],
    }
    write_path = out / 'index.json'
    write_path.write_text(json.dumps(index, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    return {'counts': counts, 'bytes': sum(sizes.values()),
            'largest': sorted(sizes.items(), key=lambda kv: -kv[1])[:6]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--raw', type=Path, required=True)
    parser.add_argument('--out', type=Path, default=TOOLKIT / 'static' / 'funding')
    args = parser.parse_args()
    print(json.dumps(build(args.raw.expanduser(), args.out), indent=2))


if __name__ == '__main__':
    main()
