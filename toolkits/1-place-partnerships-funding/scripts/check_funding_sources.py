"""Check that each funder's page still says what we quoted, and list the programmes to read again.

It reads the pages quoted in src/lib/data/opportunities.json and looks for each quotation, word for
word. It never changes the list: words that are still there do not prove that a programme is open.

Exit code 0: nothing to read now. 1: at least one programme needs reading.
Reading PDF pages needs the pypdf package.
"""
import argparse
import concurrent.futures
import datetime as dt
import html
from html.parser import HTMLParser
import io
import json
import os
from pathlib import Path
import re
import unicodedata
import urllib.request

MAX_BYTES = 8 * 1024 * 1024
DUE_SOON_DAYS = 7  # the check runs weekly, so this is the last warning before a review runs out

REASONS = {
    'words_gone': 'The quoted words are no longer on the page.',
    'deadline_passed': 'The deadline has passed.',
    'review_due': 'The review has run out, or will within a week.',
    'page_not_read': 'The page could not be read by this check. Open it by hand.',
    'no_quotation': 'Nothing from the funder is quoted, so nobody has confirmed this programme.',
}
CHANGED = ('words_gone', 'deadline_passed')


class PageText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def plain(text):
    """Letters and digits only, so that spacing, quote marks and dashes do not count as changes."""
    return ''.join(c for c in unicodedata.normalize('NFKC', html.unescape(text)).casefold() if c.isalnum())


def page_text(body, content_type):
    if 'pdf' in content_type or body.startswith(b'%PDF-'):
        from pypdf import PdfReader
        return plain(' '.join(page.extract_text() for page in PdfReader(io.BytesIO(body)).pages))
    if 'html' not in content_type:
        raise ValueError('Expected a web page or PDF, received ' + content_type)
    source = body.decode('utf-8', errors='replace')
    parser = PageText()
    parser.feed(source)
    text = ''.join(parser.parts)  # includes data in scripts, where some sites keep their wording
    if len(plain(text)) < 200:
        raise ValueError('The page has too little text to check.')
    return plain(re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m[1], 16)), text))


def fetch_text(url):
    if not url.startswith('https://'):
        raise ValueError('Only secure pages are read.')
    request = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0 (compatible; funding-page-check/1.0)', 'Accept': 'text/html,application/pdf;q=0.9'})
    with urllib.request.urlopen(request, timeout=30) as response:
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError('The page is larger than 8 MB.')
        return page_text(body, response.headers.get_content_type())


def missing_parts(quote, text):
    """Parts of a quotation that the page no longer has. An ellipsis joins separate parts."""
    parts = [p for p in re.split(r'…|\.\.\.|\[[^\]]*\]', quote) if plain(p)]
    return [p.strip() for p in parts if plain(p) not in text]


def check_programmes(programmes, now, fetch=fetch_text):
    quoted = {p['id']: [(q['text'], q.get('url') or p['sourceUrl']) for q in p.get('quotes', [])] for p in programmes}
    urls = sorted({url for quotes in quoted.values() for _, url in quotes})

    def read(url):
        try:
            return fetch(url), None
        except Exception as error:  # any failure means that a person must look
            return None, f'{type(error).__name__}: {error}'

    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        pages = dict(zip(urls, pool.map(read, urls)))
    rows = []
    for p in programmes:
        gone, errors = [], {}
        for quote, url in quoted[p['id']]:
            text, error = pages[url]
            if error:
                errors[url] = error
            else:
                gone += [{'text': part, 'url': url} for part in missing_parts(quote, text)]
        runs_out = dt.date.fromisoformat(p['reviewedAt']) + dt.timedelta(days=p['reviewWithinDays'])
        deadline = p.get('deadlineAt')
        reasons = [
            'words_gone' if gone else None,
            'deadline_passed' if deadline and p['status'] != 'closed'
            and now >= dt.datetime.fromisoformat(deadline.replace('Z', '+00:00')) else None,
            'review_due' if now.date() + dt.timedelta(days=DUE_SOON_DAYS) >= runs_out else None,
            'page_not_read' if errors else None,
            'no_quotation' if not quoted[p['id']] else None,
        ]
        rows.append({'id': p['id'], 'title': p['title'], 'funder': p.get('funderName', p['funderId']),
                     'status': p['status'], 'sourceUrl': p['sourceUrl'], 'reviewedAt': p['reviewedAt'],
                     'runsOut': runs_out.isoformat(), 'reasons': [r for r in reasons if r],
                     'wordsGone': gone, 'errors': errors})
    return {'checkedAt': now.isoformat(timespec='seconds'), 'programmes': rows}


def summary(report):
    rows = report['programmes']
    pending = [r for r in rows if r['reasons']]
    lines = ['# Funding programmes to read again', '',
             f"Checked {report['checkedAt'][:10]}. {len(pending)} of {len(rows)} programmes need a look.", '']
    for reason, meaning in REASONS.items():  # each programme is listed once, under its most urgent reason
        found = [r for r in pending if r['reasons'][0] == reason]
        if not found:
            continue
        lines += [f'## {meaning}', '']
        for r in found:
            also = [REASONS[x] for x in r['reasons'][1:]]
            lines.append(f"- **{r['funder']}: {r['title']}** (`{r['id']}`, {r['status']}, read {r['reviewedAt']}). "
                         f"<{r['sourceUrl']}>" + (' Also: ' + ' '.join(also) if also else ''))
            lines += [f"  - Not found on <{g['url']}>: “{g['text']}”" for g in r['wordsGone']]
            lines += [f'  - <{url}>: {error}' for url, error in r['errors'].items()]
        lines.append('')
    return '\n'.join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--catalogue', type=Path, default=Path('src/lib/data/opportunities.json'))
    parser.add_argument('--out', type=Path, default=Path('reports'))
    parser.add_argument('--only-changes', action='store_true',
                        help='fail only when quoted words are gone or a deadline has passed')
    args = parser.parse_args()
    report = check_programmes(json.loads(args.catalogue.read_text()), dt.datetime.now(dt.timezone.utc))
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / 'funding-review.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
    text = summary(report)
    (args.out / 'funding-review.md').write_text(text)
    print(text)
    if os.environ.get('GITHUB_ACTIONS'):  # also show each group on the pull request and in the run's notes
        for group in text.split('\n## ')[1:]:
            meaning, _, body = group.partition('\n')
            print(f"::warning title={meaning}::" + body.strip().replace('%', '%25').replace('\n', '%0A'))
    reasons = {reason for row in report['programmes'] for reason in row['reasons']}
    raise SystemExit(1 if reasons & set(CHANGED if args.only_changes else REASONS) else 0)


if __name__ == '__main__':
    main()
