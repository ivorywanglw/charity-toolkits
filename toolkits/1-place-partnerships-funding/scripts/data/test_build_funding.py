"""Check the funding build on a small made-up cache, then check the published files.

    uv run --with duckdb python -m unittest discover -s scripts/data -v
"""
from __future__ import annotations

import csv
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_funding as b  # noqa: E402
import fetch_sources  # noqa: E402

PUBLISHED = b.TOOLKIT / 'static' / 'funding'
OPPORTUNITIES = b.TOOLKIT / 'src' / 'lib' / 'data' / 'opportunities.json'
HEADER = list(b.GRANT_COLUMNS.values())
SOURCE = b.GRANT_COLUMNS


def award(number: str, **values) -> dict:
    row = {
        'award_id': number, 'title': 'Grant', 'about': f'About {number}', 'currency': 'GBP', 'amount': '1000',
        'award_date': '2026-01-10', 'recipient_type': 'Organisation', 'recipient': 'GB-CHC-200001',
        'recipient_given': 'GB-CHC-200001', 'funder': 'GB-CHC-300001', 'funder_given': 'GB-CHC-300001',
        'funder_name': 'THE EXAMPLE TRUST OF YORK', 'funder_type': 'Grantmaking Organisation',
        'publisher': 'Example Trust', 'licence': 'https://creativecommons.org/licenses/by/4.0/',
        'region': 'London', 'council_registered': 'E09000007',
    } | values
    return {SOURCE[k]: v for k, v in row.items()}


AWARDS = [
    award('A1', amount='1000', programme='Small grants', open_call='Yes', months='12'),
    award('A2', amount='2000', programme='Small grants', award_date='2025-03-01'),
    award('A3', amount='3000', programme='Small grants', award_date='2022-02-01', recipient='GB-CHC-200002'),
    award('A4', amount='4000', programme='Small grants', award_date='2022-03-01', recipient='GB-SC-SC012345'),
    # A Northern Irish charity published under the English register. The build corrects it.
    award('A5', amount='5000', programme='Small grants', award_date='2022-04-01', recipient='GB-CHC-100123',
          recipient_given='GB-CHC-100123', region='Northern Ireland', council_stated='N09000003', region_stated='Northern Ireland'),
    # Older than five years: used only to see who is new to the funder.
    award('OLD1', award_date='2017-01-01'), award('OLD2', award_date='2018-01-01', recipient='GB-CHC-200002'),
    award('OLD3', award_date='2019-01-01', recipient='GB-CHC-200002'),
    # Removed, each by one rule.
    award('PERSON', individual='P-1', recipient=''),
    award('PERSON2', recipient_type='Individual'),
    award('FUTURE', award_date='2030-01-01'), award('NODATE', award_date=''),
    award('ZERO', amount='0'), award('MINUS', amount='-5'), award('EURO', currency='EUR'),
    award('SELF', recipient='GB-CHC-300001'),
    award('NOID', recipient='', recipient_given=''),
    award('NOTENGLISH', recipient='GB-CHC-100124', recipient_given='GB-CHC-100124'),  # in London, so unclear
    award('CLASH', amount='10'), award('CLASH', amount='20'),
    award('TWICE', amount='70', recipient='GB-CHC-200002'), award('TWICE', amount='70', recipient='GB-CHC-200002'),
    award('REPUBLISHED-1', about='Same words', amount='80'),
    award('REPUBLISHED-2', about='Same words', amount='80'),
    # Same day and amount, but described differently: two real awards.
    award('PAIR-1', about='Roof', amount='90'), award('PAIR-2', about='Van', amount='90'),
    # A linked charity counts as its main charity, and an old council code moves to today's.
    award('LINKED', recipient='GB-CHC-200001-3', council_registered='E07000031'),
    # Five awards, but one is money to be granted on again, so four are too few to call any size usual.
    *(award(f'FOUR-{i}', funder='GB-CHC-300004', funder_given='GB-CHC-300004', funder_name='Four Gifts',
            amount=str(1000 * i), about=f'Gift {i}', grant_type='For regrant' if i == 5 else '') for i in range(1, 6)),
    # Five awards count, and the sixth, for regranting, would change what is usual.
    *(award(f'SIX-{i}', funder='GB-CHC-300005', funder_given='GB-CHC-300005', funder_name='Broke Trust',
            amount=str(1000 * i), about=f'Gift {i}', grant_type='For regrant' if i == 6 else '') for i in range(1, 7)),
    # The first and the last day outside five years.
    award('EDGE-IN', funder='GB-CHC-300005', funder_given='GB-CHC-300005', funder_name='Broke Trust', amount='3000',
          award_date='2021-12-26'),
    award('EDGE-OUT', funder='GB-CHC-300005', funder_given='GB-CHC-300005', funder_name='Broke Trust', amount='3000',
          award_date='2021-12-25'),
    # A funder with only a private number, paying a group with only a private number.
    award('LOCAL', funder='360G-LocalFund', funder_given='360G-LocalFund', funder_name='Local Fund',
          recipient='360G-LocalFund-org-9', recipient_given='360G-LocalFund-org-9'),
]
CHARITY = ['registered_charity_number', 'linked_charity_number', 'charity_name', 'charity_registration_status',
           'date_of_removal', 'latest_income', 'charity_contact_web', 'charity_insolvent',
           'charity_in_administration', 'charity_activities']
CHARITIES = [
    ['300001', '0', 'THE EXAMPLE TRUST OF YORK', 'Registered', '', '900000', 'www.example.org/', 'False', 'False',
     'We help York. We do not accept unsolicited applications.'],
    ['300002', '0', 'QUIET GIVERS', 'Registered', '', '900000', 'HTTPS://quiet.example', 'False', 'False',
     'Distributes unsolicited gifts abroad.'],
    ['300004', '0', 'FOUR GIFTS', 'Removed', '2026-02-01', '', '', 'False', 'True', ''],
    ['300005', '0', 'BROKE TRUST', 'Registered', '', '900000', '', 'True', 'False', ''],
    ['300003', '0', 'OVERSEAS GIVERS', 'Registered', '', '900000', '', 'False', 'False', ''],
    ['200001', '0', 'YORK YOUTH', 'Registered', '', '600000', '', 'False', 'False', ''],
    ['200001', '3', 'YORK YOUTH FUND', 'Registered', '', '', '', 'False', 'False', ''],
    ['200002', '0', 'YORK ELDERS', 'Registered', '', '', '', 'False', 'False', ''],
]


class Sample(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        root = Path(cls.folder.name)
        raw, cls.out = root / 'raw', root / 'out'
        for name in ('grantnav', 'register', 'ukcat'):
            (raw / name).mkdir(parents=True)
        with (raw / 'grantnav' / 'london.csv').open('w', newline='') as stream:
            writer = csv.DictWriter(stream, HEADER, restval='')
            writer.writeheader()
            writer.writerows(AWARDS)

        def table(name, columns, rows):
            text = '\n'.join('\t'.join(row) for row in [columns, *rows]) + '\n'
            (raw / 'register' / f'{name}.txt').write_text(text)

        table('charity', CHARITY, CHARITIES)
        period = ['registered_charity_number', 'latest_fin_period_submitted_ind', 'fin_period_end_date']
        table('charity_annual_return_parta', [*period, 'total_gross_income', 'grant_making_is_main_activity'], [
            ['200001', 'True', '2025-12-31', '600000', 'False'],
            ['200001', 'False', '2024-12-31', '50000', 'False'],
            *([n, 'True', '2025-12-31', '900000', 'True'] for n in ('300001', '300002', '300003'))])
        table('charity_annual_return_partb', [*period, 'expenditure_grants_institution'], [
            ['300001', 'True', '2025-12-31', '4000'],
            ['300002', 'True', '2025-12-31', '70000'], ['300003', 'True', '2025-12-31', '70000']])
        table('charity_classification', ['registered_charity_number', 'linked_charity_number',
                                         'classification_type', 'classification_description'], [
            [n, '0', 'How', 'Makes Grants To Organisations'] for n in ('300001', '300002', '300003')])
        table('charity_area_of_operation', ['registered_charity_number', 'linked_charity_number',
                                            'geographic_area_type', 'geographic_area_description'], [
            ['300002', '0', 'Country', 'Scotland'], ['300002', '0', 'Country', 'France'],
            ['300003', '0', 'Country', 'France']])
        (raw / 'ukcat' / 'charities_active-ukcat.csv').write_text(
            'org_id,ukcat_code\nGB-CHC-200001,BE115\nGB-CHC-200001,ED\nGB-CHC-200002,BE108\n')
        manifest = {'grantnav': [{'file': 'london.csv', 'region': 'London', 'expected_rows': len(AWARDS),
                                  'retrieved_at': '2026-12-25T05:00:00+00:00', 'url': 'x', 'sha256': 'x'}],
                    'register': [{'retrieved_at': '2026-12-25T05:00:00+00:00', 'extract_date': '2026-12-25', 'url': 'x'}],
                    'ukcat': [{'retrieved_at': '2026-12-24T05:00:00+00:00', 'version': 'x', 'url': 'x'}]}
        (raw / 'manifest.json').write_text(json.dumps(manifest))
        cls.raw, cls.manifest = raw, manifest
        cls.counts = b.build(raw, cls.out)['counts']
        cls.funders = {f['id']: f for f in json.loads((cls.out / 'funders.json').read_text())}
        cls.trust = cls.funders['GB-CHC-300001']

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    def test_each_rule_removes_what_it_should(self):
        self.assertEqual(self.counts['awards_to_individuals_dropped'], 2)
        self.assertEqual(self.counts['northern_irish_numbers_corrected'], 1)
        self.assertEqual(self.counts['removed'], {
            'no_usable_date_or_future_date': 2, 'amount_missing_zero_or_negative': 2, 'not_in_pounds': 1,
            'no_usable_identifier': 2, 'funder_paying_itself': 1, 'award_number_used_for_different_awards': 2,
            'award_number_repeated': 1, 'same_award_under_another_number': 1})

    def test_people_never_reach_the_files(self):
        for path in self.out.rglob('*.json'):
            self.assertNotIn('PERSON', path.read_text())
            self.assertNotIn('P-1', path.read_text())

    def test_funder_summary(self):
        t = self.trust
        self.assertEqual(t['name'], 'The Example Trust of York')
        self.assertEqual((t['charity_awards_5y'], t['charities_5y'], t['repeats_removed']), (10, 4, 1))
        self.assertEqual(t['open_call'], {'yes': 1, 'no': 0, 'not_stated': 9})
        self.assertEqual(t['causes'], {'children_young_people': 1, 'education_training': 1, 'older_people': 1})
        self.assertEqual(t['regions'], {'London': 3, 'Northern Ireland': 1})
        self.assertIsNone(t['typical_months'], 'one stated length out of ten is not typical')

    def test_income_is_the_latest_known_before_the_award(self):
        # York Youth's latest award (January 2026) follows its 2025 accounts; the others have no income.
        self.assertEqual(self.trust['charity_income']['500k_1m'], 1)
        self.assertEqual(self.trust['charity_income']['unknown'], 3)
        self.assertEqual(self.trust['charity_income']['under_10k'], 0)

    def test_newcomers_need_three_earlier_years(self):
        self.assertEqual(self.trust['new_charities_2y'], {'new': 0, 'of': 2})
        self.assertNotIn('360G-LocalFund', self.funders, 'it funded no registered charity')

    def test_register_facts(self):
        r = self.trust['register']
        self.assertEqual(r['says_no_unsolicited_requests'], 'We do not accept unsolicited applications.')
        self.assertEqual(r['website'], 'https://www.example.org')
        # Only A2 falls in the 2025 accounts year.
        self.assertEqual(self.trust['accounts_check'],
                         {'year_to': '2025-12-31', 'accounts_gbp': 4000, 'published_gbp': 2000, 'share': 0.5,
                          'coverage': 'partial'})

    def test_the_usual_award_is_the_middle_half_of_five_or_more(self):
        self.assertEqual(self.funders['GB-CHC-300005']['typical_award'], {'low': 2250, 'middle': 3000, 'high': 3750})
        four = self.funders['GB-CHC-300004']
        self.assertEqual((four['charity_awards_5y'], four['awards_for_regranting'], four['typical_award']), (5, 1, None))

    def test_five_years_start_the_day_after(self):
        self.assertEqual(self.funders['GB-CHC-300005']['awards_5y'], 7)
        for end, start in (('2026-12-25', '2021-12-26'), ('2026-12-31', '2022-01-01'), ('2028-02-28', '2023-03-01'),
                           ('2028-02-29', '2023-03-01')):
            self.assertEqual(b.day_after(b.dt.date.fromisoformat(end), 5).isoformat(), start)

    def test_trouble_on_the_register_is_kept(self):
        def trouble(funder):
            r = self.funders[funder]['register']
            return r['status'], r['removed_on'], r['insolvent'], r['in_administration']
        self.assertEqual(trouble('GB-CHC-300001'), ('registered', None, False, False))
        self.assertEqual(trouble('GB-CHC-300004'), ('removed', '2026-02-01', False, True))
        self.assertEqual(trouble('GB-CHC-300005'), ('registered', None, True, False))

    def test_other_grant_makers_work_in_the_uk(self):
        others = json.loads((self.out / 'other-grant-makers.json').read_text())
        self.assertEqual([q['id'] for q in others], ['GB-CHC-300002'])
        self.assertEqual((others[0]['uk_places'], others[0]['also_overseas']), (['Scotland'], True))
        self.assertIsNone(others[0]['says_no_unsolicited_requests'])

    def test_every_source_states_its_licence_and_date(self):
        sources = json.loads((self.out / 'provenance.json').read_text())
        self.assertEqual([s['as_of'] for s in sources], ['2026-12-25', '2026-12-25', '2026-12-24'])
        for source in sources:
            self.assertTrue(source['licence'] and source['attribution'] and source['licence_url'], source['source_id'])

    def test_links_and_councils(self):
        links = json.loads((self.out / 'links' / '45.json').read_text())['recipients']
        self.assertEqual(links, {'GB-SC-SC012345': [['GB-CHC-300001', 1, 4000, 2022]]})
        self.assertEqual(b.shard('GB-NIC-100123'), '23')
        self.assertEqual(b.shard('GB-CHC-230260'), '60')
        councils = json.loads((self.out / 'councils.json').read_text())['councils']
        self.assertEqual(councils['N09000003'], [['GB-CHC-300001', 1, 1, 1, 5000, 2022]])
        self.assertIn('E06000064', councils, 'South Lakeland is now Westmorland and Furness')

    def test_an_incomplete_download_stops_the_build(self):
        broken = json.loads(json.dumps(self.manifest))
        broken['grantnav'][0]['expected_rows'] += 1
        with self.assertRaisesRegex(ValueError, 'Download it again'):
            b.read_grants(b.duckdb.connect(), self.raw, broken['grantnav'])


class Wording(unittest.TestCase):
    def test_refusals_are_read_in_context(self):
        self.assertIsNone(b.refusal_sentence('We send unsolicited gifts to missions.'))
        self.assertIsNone(b.refusal_sentence('ONLY MAKES GRANTS ON AN UNSOLICITED BASIS'))
        self.assertTrue(b.refusal_sentence('Unsolicited applications will not be considered.'))
        long = b.refusal_sentence('For general purposes ' * 20 + 'and we do not accept unsolicited appeals.')
        self.assertIn('unsolicited', long)
        self.assertLess(len(long), 245)

    def test_region_page_count(self):
        self.assertEqual(fetch_sources.summary_count('<p>Total grants</p><b>1,234</b>'), 1234)


@unittest.skipUnless((PUBLISHED / 'index.json').exists(), 'static/funding has not been built')
class Published(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = json.loads((PUBLISHED / 'index.json').read_text())
        cls.funders = json.loads((PUBLISHED / 'funders.json').read_text())
        cls.links = {}
        for path in sorted((PUBLISHED / 'links').glob('*.json')):
            for recipient, rows in json.loads(path.read_text())['recipients'].items():
                assert b.shard(recipient) == path.stem, recipient
                cls.links[recipient] = rows

    def test_links_add_up_to_the_funder_totals(self):
        awards, charities = {}, {}
        for rows in self.links.values():
            for funder, n, _, _ in rows:
                awards[funder] = awards.get(funder, 0) + n
                charities[funder] = charities.get(funder, 0) + 1
        self.assertEqual(awards, {f['id']: f['charity_awards_5y'] for f in self.funders})
        self.assertEqual(charities, {f['id']: f['charities_5y'] for f in self.funders})

    def test_only_registered_charity_numbers_are_linked(self):
        for recipient in self.links:
            self.assertRegex(recipient, r'^GB-(CHC-[1-9]\d{4,6}|SC-SC\d{6}|NIC-1\d{5})$')

    def test_every_region_arrived_whole(self):
        regions = [s for s in self.index['sources'] if 'expected_rows' in s]
        self.assertEqual(len(regions), len(fetch_sources.REGIONS))
        self.assertEqual(sum(s['expected_rows'] for s in regions), self.index['counts']['awards_read'])

    def test_files_are_small_enough_to_load(self):
        for path in PUBLISHED.rglob('*.json'):
            self.assertLess(path.stat().st_size, 1_000_000, path.name)


class Programmes(unittest.TestCase):
    """The reviewed programme list, which people maintain by reading each funder's page."""

    @classmethod
    def setUpClass(cls):
        cls.rows = json.loads(OPPORTUNITIES.read_text())

    def test_funder_identifiers_are_real(self):
        for row in self.rows:
            self.assertIn(b.parse_org_id(row['funderId'])['status'], ('ok', 'unchecked'), row['id'])

    def test_reviewed_rows_carry_the_funders_own_words(self):
        for row in self.rows:
            if row['reviewedAt'] >= '2026-12-20':
                self.assertTrue(row['quotes'], row['id'])
                for quote in row['quotes']:
                    self.assertTrue(re.match(r'\S.*\S$', quote['text']), row['id'])
                    self.assertTrue(quote.get('url', row['sourceUrl']).startswith('https://'), row['id'])

    def test_a_closed_programme_has_no_future_deadline(self):
        for row in self.rows:
            if row['deadlineAt']:
                self.assertEqual(row['status'], 'open', row['id'])


if __name__ == '__main__':
    unittest.main()
