"""Ask the running app about real charities on each register it holds, and say what it answers.

The browser tests use invented charities. This uses the copy that load_register.py made on this computer:
    pnpm build && pnpm exec wrangler dev --port 4190
    python3 scripts/data/check_lookup.py http://localhost:4190
"""

import html
import json
import sys
import time
import urllib.error
import urllib.request

from load_register import OFFSET, query

REGULATORS = {'ew': 'https://register-of-charities.charitycommission.gov.uk/', 'sc': 'https://www.oscr.org.uk/',
              'ni': 'https://www.charitycommissionni.org.uk/'}


class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


def look_up(app: str, register: str, number: str) -> dict:
    with urllib.request.urlopen(f'{app}/partners/__data.json?country={register}&number={number}', timeout=60) as answer:
        parts = [json.loads(line) for line in answer.read().decode().splitlines()]
    values = next(part['data'] for part in parts if part['type'] == 'chunk')

    def read(at: int):
        """SvelteKit sends one flat list, in which each value names the places of the values inside it."""
        value = values[at] if at >= 0 else None
        if isinstance(value, dict):
            return {key: read(place) for key, place in value.items()}
        return [read(place) for place in value] if isinstance(value, list) else value

    return read(0)


def regulator_page(app: str, charity: str) -> str:
    try:
        urllib.request.build_opener(Stay).open(f'{app}/charity/{charity}', timeout=60)
    except urllib.error.HTTPError as answer:
        return answer.headers.get('Location') or f'no page ({answer.code})'
    return 'no redirect'


def names_it(page: str, name: str) -> str:
    """A regulator may turn away scripts, so this is only said, and never counts as a fault."""
    try:
        with urllib.request.urlopen(page, timeout=30) as answer:
            words = html.unescape(answer.read().decode(errors='replace')).lower()
    except OSError as error:
        return f'could not be read ({error})'
    return 'names this charity' if name.lower() in words else 'DOES NOT NAME this charity'


def main(app: str) -> list[str]:
    active = json.loads(query('--local', "SELECT value FROM register_meta WHERE key = 'active'")[0]['value'])
    wrong = []
    for register, facts in active['registers'].items():
        others = 0
        inside = f'id BETWEEN {OFFSET[register]} AND {OFFSET[register] + 99_999_999}'
        some = query('--local', f"SELECT * FROM (SELECT id, name, status FROM {active['table']} WHERE {inside} AND "
                     "status = 'registered' ORDER BY income DESC LIMIT 4) UNION ALL SELECT * FROM (SELECT id, name, status "
                     f"FROM {active['table']} WHERE {inside} AND status = 'removed' ORDER BY removed_on DESC LIMIT 1)")
        for at, charity in enumerate(some):
            number = str(charity['id'] - OFFSET[register])
            number = f'SC{number:0>6}' if register == 'sc' else number
            start = time.monotonic()
            answer = look_up(app, register, number)
            took = time.monotonic() - start
            focus, peers = answer['focus'], answer['peers']
            page = regulator_page(app, f'{register}/{number}')
            checks = {
                'name': focus and focus['name'] == charity['name'],
                'status': focus and focus['status'] == charity['status'],
                'date': answer['source'] and answer['source']['asOf'] == facts['as_of'],
                'register of the others': all(p['id'].startswith(f'{register}/') for p in peers),
                'regulator page': page.startswith(REGULATORS[register]),
            }
            wrong += [f'{register}/{number}: {check}' for check, right in checks.items() if not right]
            others += len(peers)
            if at == 0:
                page += f": {names_it(page, charity['name'])}"
            print(f"{register}/{number} {charity['name']} ({charity['status']}), {took:.1f}s, {page}")
            print(f"  {answer['totalCount']} others. Notice: {answer['searchError']}")
            for peer in peers[:3]:
                print(f"  {peer['name']} | {peer['area']} | {peer['distanceMiles']} miles | {peer['income']} | {peer['warning']}")
        if not others:
            wrong.append(f'{register}: no other charities found')
    return wrong


if __name__ == '__main__':
    faults = main(sys.argv[1].rstrip('/'))
    sys.exit('Wrong: ' + '; '.join(faults) if faults else 0)
