"""How the charity toolkits identify an organisation and a place. The rules are in README.md.

The Python twin of index.js, for data scripts. cases.json holds the examples both must pass.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

_CHANGES = {c['old']: c for c in json.loads((Path(__file__).parent / 'area-changes.json').read_text())['changes']}
# Six or seven digits, and one exception: the Queen Elizabeth Trust was given the number 19262026.
_CHARITY_EW = re.compile(r'0*([2-9][0-9]{5}|1[0-9]{6}|19262026)(?:-([0-9]{1,3}))?')
_SCOTTISH = re.compile(r'SC[0-9]{6}')
# Zero-width characters that spreadsheets and web pages leave inside numbers.
_INVISIBLE = re.compile('[\u200b-\u200f\u2060\ufeff]')
# Eight characters: digits, or two letters (SC, CE, IP...) then digits, sometimes with letters at the end.
_COMPANY = re.compile(r'[0-9]{8}|R[0-9]{7}|(?=.{8}$)[A-Z]{2}[0-9]{3,6}[A-Z]{0,3}')


def parse_org_id(raw: str | None) -> dict:
    """Tidy an organisation ID. Never guesses which register a bare number belongs to."""
    result = {'id': None, 'scheme': None, 'status': 'missing', 'part_of': None, 'notes': []}
    text = _INVISIBLE.sub('', raw or '').strip()
    if not text:
        return result

    def invalid(note):
        return {**result, 'status': 'invalid', 'notes': [note]}

    if re.match(r'360G-', text, re.I):
        return {**result, 'id': text, 'scheme': '360G', 'status': 'local'}

    match = re.fullmatch(r'([A-Z]{2}-[A-Z]+)-(.+)', text, re.I)
    if not match:
        # For example tnlcomfund-org-ReadEasyLambeth: one funder's own label for a recipient.
        if re.fullmatch(r'[a-z0-9]{3,}-[a-z]+-\S+', text, re.I):
            return {**result, 'id': text, 'scheme': 'publisher', 'status': 'local'}
        return invalid('register_not_stated' if re.fullmatch(r'(SC)?[0-9]+', text, re.I) else 'not_an_org_id')
    scheme, given = match[1].upper(), match[2].strip()
    code = re.sub(r'[.,;]+$', '', re.sub(r'\s+', '', given.upper()))
    code = re.sub(r'^SCO(?=[0-9]{5}$)', 'SC0', code)  # the letter O typed for a zero

    def ok(id_, status='ok', **extra):
        return {**result, 'id': id_, 'scheme': re.match(r'[A-Z]{2}-[A-Z]+', id_)[0], 'status': status,
                'notes': [] if id_ == raw else ['tidied'], **extra}

    if scheme == 'GB-CHC':
        if _SCOTTISH.fullmatch(code):
            return ok(f'GB-SC-{code}', notes=['wrong_register_corrected'])
        if re.fullmatch(r'NIC1[0-9]{5}', code):
            return ok(f'GB-NIC-{code[3:]}', notes=['wrong_register_corrected'])
        charity = _CHARITY_EW.fullmatch(code)
        if not charity:
            return invalid('not_a_charity_number')
        main, linked = f'GB-CHC-{charity[1]}', int(charity[2] or 0)
        return ok(f'{main}-{linked}', part_of=main) if linked else ok(main)
    if scheme == 'GB-SC':
        number = code if code.startswith('SC') else f'SC{code}'
        return ok(f'GB-SC-{number}') if _SCOTTISH.fullmatch(number) else invalid('not_a_charity_number')
    if scheme == 'GB-NIC':
        number = re.sub(r'^NIC?', '', code)
        return ok(f'GB-NIC-{number}') if re.fullmatch(r'1[0-9]{5}', number) else invalid('not_a_charity_number')
    if scheme == 'GB-COH':
        number = code.zfill(8) if re.fullmatch(r'[0-9]{5,8}', code) else code
        valid = _COMPANY.fullmatch(number) and number.strip('0')
        return ok(f'GB-COH-{number}') if valid else invalid('not_a_company_number')
    if re.fullmatch(r'N/?A|NONE|NULL|UNKNOWN|TBC|0+', code):
        return invalid('placeholder')
    # Other registers: tidy only. Their formats are not checked here.
    return ok(f'{scheme}-' + re.sub(r'^\((.*)\)$', r'\1', given), 'unchecked')


_PRIORITY = ['GB-CHC', 'GB-SC', 'GB-NIC', 'GB-EDU', 'GB-HESA', 'GB-UKPRN', 'GB-MPR', 'GB-COH']


def primary_org_id(ids) -> str | None:
    """The one ID to group by when a register confirms that several IDs are the same organisation."""
    usable = [p for p in map(parse_org_id, ids) if p['status'] in ('ok', 'unchecked')]
    rank = {s: i for i, s in enumerate(_PRIORITY)}
    return min(usable, key=lambda p: (rank.get(p['scheme'], len(rank)), p['id']), default={'id': None})['id']


def parse_postcode(raw: str | None) -> str | None:
    """'e27dg' -> 'E2 7DG'. Checks the shape only, not that the postcode exists."""
    text = re.sub(r'[^A-Z0-9]', '', (raw or '').upper())
    match = re.fullmatch(r'([A-Z]{1,2}[0-9][A-Z0-9]?)([0-9][ABD-HJLNP-UW-Z]{2})', text)
    return f'{match[1]} {match[2]}' if match else None


_AREA_TYPES = {
    'E01': 'lsoa', 'W01': 'lsoa', 'E02': 'msoa', 'W02': 'msoa',
    'E05': 'ward', 'W05': 'ward', 'S13': 'ward', 'N08': 'ward',
    'E06': 'local_authority', 'E07': 'local_authority', 'E08': 'local_authority', 'E09': 'local_authority',
    'W06': 'local_authority', 'S12': 'local_authority', 'N09': 'local_authority',
    'S01': 'data_zone', 'S02': 'intermediate_zone', 'N20': 'data_zone', 'N21': 'super_data_zone',
    'E10': 'county', 'E12': 'region',
    'E92': 'country', 'W92': 'country', 'S92': 'country', 'N92': 'country',
}


def parse_area_code(raw: str | None) -> dict | None:
    """Read an ONS area code. replaced_by is set when the authority has since been recoded or merged."""
    code = (raw or '').strip().upper()
    kind = _AREA_TYPES.get(code[:3]) if re.fullmatch(r'[EWSN][0-9]{8}', code) else None
    if not kind:
        return None
    current, change = code, None
    while current in _CHANGES:
        step = _CHANGES[current]
        change = 'merged' if change == 'merged' else step['change']
        current = step['new']
    return {'code': code, 'type': kind, 'replaced_by': None if current == code else current, 'change': change}
