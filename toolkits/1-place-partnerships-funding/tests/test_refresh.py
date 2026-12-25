import csv
import datetime as dt
import json
from pathlib import Path
import sqlite3
import tarfile
import tempfile
import unittest

from scripts.refresh_funder_data import snapshot, summary_count, verify_change
from scripts.import_funder_snapshot import verify_snapshot, obsolete_tables
from scripts.check_funding_sources import check_failed, check_programmes, page_text, summary


class RefreshTest(unittest.TestCase):
    def test_counts_and_regression_protection(self):
        self.assertEqual(summary_count('<dt>Total grants</dt><dd>214,859</dd>'), 214859)
        for text in ['Service unavailable', 'Total grants 123 Total grants 234', 'Total grants 0']:
            with self.assertRaises(ValueError): summary_count(text)
        previous = {'observedThrough': '2026-12-04', 'statistics': {'awards': 100, 'funders': 10, 'recipients': 30}}
        current = {**previous, 'statistics': {**previous['statistics'], 'awards': 79}}
        with self.assertRaisesRegex(ValueError, '20%'): verify_change(previous, current)
        verify_change(previous, current, True)
        with self.assertRaisesRegex(ValueError, 'predate'): verify_change(previous, {**previous, 'observedThrough': '2020-01-01'})

    def test_snapshot_is_complete_immutable_importable_and_detects_tampering(self):
        row = {'Identifier': 'g1', 'Award Date': '2025-01-01', 'Amount Awarded': '1000', 'Currency': 'GBP',
               'Recipient Org:Identifier': 'outside-cohort', 'Recipient Org:Name': 'Youth club',
               'Funding Org:Identifier': 'fund', 'Funding Org:Name': 'Foundation', 'Title': 'Boxing',
               'Description': 'Youth sport', 'Grant Programme:Title': 'Movement', 'License': 'CC-BY',
               'Publisher Name': 'Foundation', 'Data Source': 'https://example.org/grants.csv', 'Recipient Individual Id': ''}
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            raw, out, catalogue = root/'raw.csv', root/'snapshot', root/'opportunities.json'
            catalogue.write_text('[]')
            with raw.open('w', newline='') as stream:
                writer = csv.DictWriter(stream, fieldnames=list(row)); writer.writeheader()
                writer.writerows([row, row, {**row, 'Identifier': 'individual', 'Recipient Individual Id': 'person'},
                                  {**row, 'Identifier': 'conflict'}, {**row, 'Identifier': 'conflict', 'Amount Awarded': '2000'}])
            with self.assertRaisesRegex(ValueError, 'Incomplete'): snapshot(raw, out, '2026-12-04', 6, catalogue)
            self.assertFalse(out.exists())
            meta = snapshot(raw, out, '2026-12-04', 5, catalogue)
            self.assertEqual(meta['statistics']['awards'], 1)
            self.assertEqual(verify_snapshot(out)['table'], meta['table'])
            with self.assertRaisesRegex(ValueError, 'already exists'): snapshot(raw, out, '2026-12-04', 5, catalogue)
            with tarfile.open(out/'funding-snapshot.tar.gz') as archive:
                self.assertEqual(set(archive.getnames()), {'grant-library.sqlite', 'grant-library.sql', 'grant-library-manifest.json', 'opportunities.json', 'snapshot.json'})
            db = sqlite3.connect(':memory:')
            sql = (out/'grant-library.sql').read_text()
            db.executescript(sql); db.executescript(sql)
            self.assertEqual(db.execute(f'SELECT count(*) FROM {meta["table"]}').fetchone()[0], 1)
            db.close()
            (out/'grant-library.sql').write_text(sql + '--tampered')
            with self.assertRaisesRegex(ValueError, 'checksum'): verify_snapshot(out)

    def test_cleanup_only_owns_versioned_funder_tables(self):
        a, b, c = ['grant_library_' + char * 16 for char in 'abc']
        self.assertEqual(obsolete_tables([a,b,c,c+'_fts','users','grant_library_meta'], a,b), [c])

    def test_page_check_finds_missing_words_and_never_renews_a_review(self):
        p = {'id': 'p1', 'title': 'Grants', 'funderId': 'f', 'sourceUrl': 'https://example.org', 'reviewedAt': '2026-12-04',
             'reviewWithinDays': 14, 'deadlineAt': None, 'status': 'open',
             'quotes': [{'text': "We’re open … apply at any  time"}, {'text': 'Up to £10,000', 'url': 'https://example.org/b'}]}
        page = lambda words: page_text(f'<html><p>{words}</p>{"<p>About the fund.</p>" * 30}</html>'.encode(), 'text/html')
        pages = {'https://example.org': page("We're <b>open</b> to all. Apply at any time."), 'https://example.org/b': page('Up to &pound;10,000')}
        def reasons(now, **changes):
            report = check_programmes([{**p, **changes}], dt.datetime.fromisoformat(now + 'T09:00:00+00:00'), pages.__getitem__)
            return report['programmes'][0]['reasons'], report
        self.assertEqual(reasons('2026-12-05')[0], [])
        self.assertEqual(reasons('2026-12-11')[0], ['review_due'])
        self.assertEqual(p['reviewedAt'], '2026-12-04')
        self.assertEqual(reasons('2026-12-05', deadlineAt='2026-12-05T08:00:00Z')[0], ['deadline_passed'])
        self.assertEqual(reasons('2026-12-05', quotes=[])[0], ['no_quotation'])
        self.assertEqual(reasons('2026-12-05', quotes=[{'text': 'Open', 'url': 'https://example.org/gone'}])[0], ['page_not_read'])
        found, report = reasons('2026-12-05', quotes=[{'text': 'We are closed'}])
        self.assertEqual(found, ['words_gone'])
        self.assertIn('“We are closed” Nothing similar', summary(report))
        pages['https://example.org/wait'] = page('Checking your browser. Please wait a moment.')
        self.assertEqual(reasons('2026-12-05', quotes=[{'text': 'Open', 'url': 'https://example.org/wait'}])[0], ['page_not_read'])
        for ended in ('This programme has ended.', 'The programme has been withdrawn.', 'The fund is fully committed.',
                      'We have discontinued this fund.', 'This fund has finished.', 'We no longer run this fund.'):
            pages['https://example.org/ended'] = page(ended)
            self.assertEqual(reasons('2026-12-05', quotes=[{'text': 'Open', 'url': 'https://example.org/ended'}])[0], ['words_gone'], ended)
        _, report = reasons('2026-12-05', quotes=[{'text': 'Apply at almost any time.'}])
        self.assertIn('The closest words there now: “Apply at any time.”', summary(report))
        with self.assertRaisesRegex(ValueError, 'too little'): page_text(b'<p>Please turn on JavaScript</p>', 'text/html')


    def test_a_check_that_read_too_little_fails(self):
        def failed(unread, of, on_a_change=False, **row):
            rows = [{'status': 'open', 'reasons': ['page_not_read'] if i < unread else []} for i in range(of)]
            return check_failed({'programmes': [{**rows[0], **row}, *rows[1:]]}, on_a_change)
        self.assertFalse(failed(8, 65))
        self.assertTrue(failed(9, 65))
        self.assertTrue(failed(65, 65))
        self.assertTrue(failed(0, 65, reasons=['words_gone']))
        self.assertTrue(failed(0, 65, reasons=['review_due']))
        self.assertFalse(failed(0, 65, reasons=['review_due'], status='closed'))
        # A pull request cannot mend a funder's site, but it can bring in words that are not there.
        self.assertFalse(failed(65, 65, on_a_change=True))
        self.assertTrue(failed(9, 65, on_a_change=True, reasons=['words_gone']))


if __name__ == '__main__': unittest.main()
