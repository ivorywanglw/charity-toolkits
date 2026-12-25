"""Check the register loader on small made-up files, in the layout that each regulator uses.

    python3 -m unittest discover -s scripts/data -v
"""
from __future__ import annotations

import csv
import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import load_register as l  # noqa: E402

ENGLAND = {
    'organisation_number': '901', 'registered_charity_number': '1000001', 'linked_charity_number': '0', 'charity_name': 'ELM  STREET CENTRE',
    'charity_registration_status': 'Registered', 'date_of_registration': '1990-05-01 00:00:00.0000000',
    'date_of_removal': '', 'charity_insolvent': 'False', 'charity_in_administration': 'False', 'latest_income': '0',
    'latest_acc_fin_period_end_date': '2026-03-31 00:00:00.0000000', 'charity_activities': 'Advice and food for families. Call 01234 567890 or jo@elm.example',
    'charity_contact_web': 'www.elm.example', 'charity_contact_postcode': 'e2 7dg',
    'charity_contact_email': 'jo@elm.example', 'charity_contact_phone': '01234 567890', 'charity_contact_address1': '1 Elm Street',
}
SCOTLAND = {
    'Charity Number': 'SC012345', 'Charity Name': 'Glen Trust', 'Registered Date': '01/04/2010', 'Known As': 'The Glen',
    'Charity Status': 'Active', 'Postcode': 'EH1 1AA', 'Main Operating Location': 'Edinburgh, City of',
    'Purposes': "'the prevention or relief of poverty','the advancement of the arts, heritage, culture or science'",
    'Beneficiaries': "'Older people'", 'Activities': "'It makes grants'", 'Objectives': 'To help older people.',
    'Principal Office/Trustees Address': '2 Glen Road', 'Website': 'https://glen.example/', 'Most recent year income': '12000',
    'Year End': '31/03/2026',
}
NORTH = {
    'Reg charity number': '100123', 'Charity name': 'Lough Café', 'Date registered': '02/05/2014', 'Status': 'Received',
    'Date for financial year ending': '31/12/2025', 'Total income': '0', 'Public address': '3 Lough Lane, Belfast, Co. Antrim, bt11aa, Northern Ireland',
    'Website': 'info@lough.example', 'Email': 'info@lough.example', 'Telephone': '028 0000 0000',
    'What the charity does': 'The relief of poverty,The advancement of the arts, culture, heritage or science',
    'Who the charity helps': 'Older people,Other (please specify)',
    'How the charity works': 'Advice/advocacy', 'Charitable purposes': 'Relief of poverty in Belfast.',
}


# Invented charities for the app's own tests, which run on tables that this loader wrote.
FIXTURE = l.TOOLKIT / 'tests' / 'fixtures' / 'register.sql'


def invented(number: int, name: str, income: int | None, postcode: str, lat: float, lng: float, area: str, **values) -> dict:
    return dict.fromkeys(l.COLUMNS) | {
        'id': number, 'name': name, 'status': 'registered', 'registered_on': '2009-03-01', 'warning': None, 'income': income,
        'accounts_to': '2026-03-31', 'purpose': 'Youth football and evening sessions for young people in east London.',
        'who': 'Children/young People', 'what': 'Amateur Sport', 'how': 'Provides Services',
        'website': f'https://{number}.example.org', 'postcode': postcode, 'lat': lat, 'lng': lng, 'area': area, 'page': number + 1,
    } | values


def fixture() -> str:
    rows = [
        invented(1000001, 'Marsh Lane Youth Club', 82_000, 'E8 1DY', 51.545, -0.055, 'Hackney'),
        invented(1000002, 'Riverside Football for All', 140_000, 'E2 7DG', 51.529, -0.069, 'Tower Hamlets'),
        invented(1000003, 'Canal Street Young People', 61_000, 'E1 6AN', 51.517, -0.074, 'Tower Hamlets'),
        invented(1000004, 'Bow Youth Sports Project', 230_000, 'E3 5TU', 51.532, -0.032, 'Tower Hamlets'),
        invented(1000005, 'Shared Office Football Trust', 75_000, 'E8 1DY', 51.545, -0.055, 'Hackney'),
        invented(1000006, 'Quiet Garden Trust', None, 'E2 7DG', 51.529, -0.069, 'Tower Hamlets', accounts_to=None, website=None,
                 purpose='A garden for older people.', who='Elderly/old People', what=None, warning='insolvent', registered_on='2026-01-15'),
        dict.fromkeys(l.COLUMNS) | {'id': 1000007, 'name': 'Old Mill Boxing Club', 'status': 'removed',
                                    'registered_on': '1980-01-01', 'removed_on': '2024-02-29', 'page': 1000008},
        invented(1_000_012_345, 'Glen Football Trust', 12_000, 'EH1 1AA', 55.95, -3.19, 'City of Edinburgh', page=None),
    ]
    meta = l.describe(rows, {'ew': '2026-12-25', 'sc': '2026-12-24'})
    meta['table'] = 'register_0123456789abcdef'
    return '\n'.join(l.statements(rows, meta)) + '\n'


def write(path: Path, rows: list[dict], encoding='utf-8', **dialect) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('w', encoding=encoding, newline='') as out:
        writer = csv.DictWriter(out, list(rows[0]), **dialect)
        writer.writeheader()
        writer.writerows(rows)


class Loader(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory()
        cls.raw = Path(cls.temporary.name)
        tabs = {'delimiter': '\t', 'quoting': csv.QUOTE_NONE, 'quotechar': None}
        write(cls.raw / 'ew/charity.txt', [
            ENGLAND,
            ENGLAND | {'linked_charity_number': '1', 'charity_name': 'A LINKED FUND'},
            ENGLAND | {'registered_charity_number': '1000002', 'charity_name': "O'HARA FUND", 'charity_insolvent': 'True',
                       'latest_income': '', 'charity_activities': 'TBC', 'charity_contact_postcode': 'E2 7ZZ'},
            ENGLAND | {'registered_charity_number': '1000003', 'charity_registration_status': 'Removed',
                       'charity_name': 'GONE', 'date_of_removal': '2020-01-02 00:00:00.0000000'},
            ENGLAND | {'registered_charity_number': '19262026', 'charity_name': 'EIGHT DIGITS'},
        ], **tabs)
        write(cls.raw / 'ew/charity_classification.txt', [
            {'registered_charity_number': '1000001', 'linked_charity_number': '0', 'classification_type': kind,
             'classification_description': name}
            for kind, name in (('Who', 'Elderly/old People'), ('Who', 'Children/young People'), ('What', 'General Charitable Purposes'))
        ], **tabs)
        write(cls.raw / 'ew/charity_governing_document.txt', [
            {'registered_charity_number': number, 'linked_charity_number': linked, 'charitable_objects': objects}
            for number, linked, objects in (('1000001', '0', 'OBJECTS THAT NOBODY NEEDS'), ('1000002', '1', 'A LINKED FUND'),
                                            ('1000002', '0', 'TO RELIEVE BEREAVED FAMILIES. WRITE TO JO@ELM.EXAMPLE'))
        ], **tabs)
        write(cls.raw / 'sc/registered.csv', [SCOTLAND], encoding='utf-8-sig')
        write(cls.raw / 'sc/removed.csv', [SCOTLAND | {'Charity Number': 'SC054321', 'Known As': '', 'Ceased Date': '05/06/2019'}])
        write(cls.raw / 'ni/register.csv', [NORTH, NORTH | {'Reg charity number': '100124', 'Status': 'Removed'},
                                             NORTH | {'Reg charity number': '100125', 'Date for financial year ending': ''}], encoding='cp1252')
        cls.rows = [r for name in l.OFFSET for r in l.read_register(name, cls.raw / name, fewest=1)]
        cls.asked = []

        def ask(batch):
            cls.asked.append(batch)
            return {p: [51.5291, -0.0742, 'Tower Hamlets'] if p == 'E2 7DG' else None for p in batch}
        l.locate(cls.rows, cls.raw / 'postcodes.json', ask)
        cls.by_id = {r['id']: r for r in cls.rows}
        cls.meta = l.describe(cls.rows, dict.fromkeys(l.OFFSET, '2026-12-25'))
        cls.sql = list(l.statements(cls.rows, cls.meta))
        cls.db = sqlite3.connect(':memory:')
        for statement in cls.sql:
            cls.db.execute(statement)

    @classmethod
    def tearDownClass(cls):
        cls.db.close()
        cls.temporary.cleanup()

    def test_each_register_is_read(self):
        elm, glen, lough = (self.by_id[i] for i in (1_000_001, 1_000_012_345, 2_000_100_123))
        self.assertEqual((elm['name'], elm['postcode'], elm['website'], elm['who']),
                         ('ELM STREET CENTRE', 'E2 7DG', 'https://www.elm.example', 'Children/young People|Elderly/old People'))
        self.assertEqual((glen['name'], glen['income'], glen['accounts_to'], glen['registered_on']),
                         ('Glen Trust (known as The Glen)', 12000, '2026-03-31', '2010-04-01'))
        self.assertEqual(glen['what'], 'the advancement of the arts, heritage, culture or science|the prevention or relief of poverty')
        self.assertEqual((lough['name'], lough['postcode'], lough['what']),
                         ('Lough Café', 'BT1 1AA', 'The advancement of the arts, culture, heritage or science|The relief of poverty'))
        self.assertEqual((lough['who'], lough['income'], lough['area']), ('Older people', 0, 'Belfast'))

    def test_missing_income_is_not_zero(self):
        self.assertEqual(self.by_id[1_000_001]['income'], 0)
        self.assertIsNone(self.by_id[1_000_002]['income'])
        # Northern Ireland publishes 0 for a charity that has filed no accounts.
        self.assertIsNone(self.by_id[2_000_100_125]['income'])

    def test_formal_objects_stand_in_for_a_missing_description(self):
        self.assertEqual(self.by_id[1_000_001]['purpose'], 'Advice and food for families. Call or')
        self.assertEqual(self.by_id[1_000_002]['purpose'], 'TO RELIEVE BEREAVED FAMILIES. WRITE TO')
        self.assertIsNone(self.by_id[1_000_003]['purpose'], 'a removed charity keeps only its name and dates')

    def test_removed_and_insolvent_charities_are_marked(self):
        gone = self.by_id[1_000_003]
        self.assertEqual((gone['status'], gone['removed_on'], gone['postcode']), ('removed', '2020-01-02', None))
        self.assertEqual(self.by_id[1_000_054_321]['removed_on'], '2019-06-05')
        self.assertEqual(self.by_id[2_000_100_124]['status'], 'removed')
        self.assertEqual(self.by_id[1_000_002]['warning'], 'insolvent')

    def test_nothing_personal_is_kept(self):
        written = '\n'.join(self.sql)
        for private in ('@', '567890', '028 0000', '1 Elm Street', '2 Glen Road', 'Lough Lane'):
            self.assertNotIn(private, written)
        self.assertNotIn('trustee', ' '.join(l.fetch_register.__globals__['REGISTER_TABLES']))

    def test_linked_charities_and_odd_numbers(self):
        self.assertNotIn('A LINKED FUND', [r['name'] for r in self.rows])
        self.assertEqual({l.register_of(i) for i in (1_000_001, 19_262_026)}, {'ew'})
        self.assertEqual(self.meta['registers']['ew'], {'as_of': '2026-12-25', 'registered': 3, 'removed': 1})

    def test_places(self):
        self.assertEqual((self.by_id[1_000_001]['lat'], self.by_id[1_000_001]['area']), (51.5291, 'Tower Hamlets'))
        near = self.by_id[1_000_002]  # not a current postcode, so it takes the middle of E2 7
        self.assertEqual((near['lat'], near['lng'], near['area']), (51.529, -0.074, None))
        self.assertEqual((self.by_id[1_000_012_345]['lat'], self.by_id[1_000_012_345]['area']), (None, 'Edinburgh, City of'))
        l.locate(self.rows, self.raw / 'postcodes.json', lambda batch: self.fail('asked again'))
        self.assertEqual(sum(self.asked, []), ['BT1 1AA', 'E2 7DG', 'E2 7ZZ', 'EH1 1AA'])

    def test_the_database_finds_registered_charities_only(self):
        table = self.meta['table']
        found = [i for (i,) in self.db.execute(f"SELECT rowid FROM {table}_text WHERE {table}_text MATCH 'elm OR gone OR ohara OR hara'")]
        self.assertEqual(sorted(found), [1_000_001, 1_000_002])
        active = json.loads(self.db.execute("SELECT value FROM register_meta WHERE key = 'active'").fetchone()[0])
        self.assertEqual(active, self.meta)
        self.assertLess(max(len(s.encode()) for s in self.sql), 100_000)

    def test_a_short_file_stops_the_load(self):
        with self.assertRaisesRegex(ValueError, 'not complete'):
            l.read_register('sc', self.raw / 'sc')

    def test_the_app_is_tested_on_what_this_writes(self):
        self.assertEqual(FIXTURE.read_text(), fixture(), 'Run: python3 scripts/data/test_load_register.py fixture')

    def test_addresses_in_northern_ireland(self):
        for given, kept in (('5 High Street, Newry', (None, 'Newry')), ('Unit 2, 5 High St, Omagh, Co Tyrone.', (None, 'Omagh')),
                            ('5 High Street, Bangor, BT20 5AB', ('BT20 5AB', 'Bangor')), ('Newry', (None, None)), ('', (None, None))):
            self.assertEqual(l.postcode_and_town(given), kept, given)

    def test_contact_details_are_cut_out_of_a_description(self):
        for contact in ('020 7946 0958', '(020) 7946 0958', '+44 20 7946 0958', '+44 (0)20 7946 0958', '01234-567890',
                        'jo@elm.example', 'jo@ elm.example', 'jo @ elm.example'):
            self.assertEqual(l.description(f'Advice {contact} for families'), 'Advice for families')
        for kept in ('Art @ The Hub', 'Bible study @ 7.30pm', 'Set up on 01/02/2003', 'Grants of £10,000 to 2,000 people', '2019-2020 and 2020-2021'):
            self.assertEqual(l.description(kept), kept)

    def test_web_addresses(self):
        for given, kept in (('HTTP//x.org.uk', 'http://x.org.uk'), ('http:/x.org/p?q=1', 'http://x.org/p?q=1'),
                            ('x.org.', 'https://x.org'), ('a@b.org', None), ('http://[x', None), ('none', None),
                            ('javascript:alert(1)', None), ('see our page', None)):
            self.assertEqual(l.web_address(given), kept, given)


if __name__ == '__main__':
    if sys.argv[1:] == ['fixture']:
        FIXTURE.write_text(fixture())
    else:
        unittest.main()
