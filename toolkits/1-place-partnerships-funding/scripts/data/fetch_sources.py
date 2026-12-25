"""Download the open data behind static/funding/ into a cache folder.

    uv run scripts/data/fetch_sources.py --raw ~/.cache/toolkit-1

Three sources, all open and none needing a key:

* GrantNav (360Giving) regional exports: every published award with a known UK region.
* The Charity Commission for England and Wales daily register extract (five of its tables).
* UK Charity Activity Tags (UK-CAT): what each registered charity does, at a fixed version.

The trustee table is never downloaded. Each file is written to a `.part` file first, and
`manifest.json` records the address, time, size and SHA-256 of what was used.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import hashlib
import io
import json
import re
import urllib.parse
import urllib.request
import zipfile
from html.parser import HTMLParser
from pathlib import Path

GRANTNAV = 'https://grantnav.threesixtygiving.org/region/'
REGIONS = [
    'East Midlands', 'East of England', 'London', 'North East', 'North West', 'Northern Ireland',
    'Scotland', 'South East', 'South West', 'Wales', 'West Midlands', 'Yorkshire and The Humber',
]
REGISTER = 'https://ccewuksprdoneregsadata1.blob.core.windows.net/data/txt/publicextract.{}.zip'
REGISTER_TABLES = [
    'charity', 'charity_classification', 'charity_area_of_operation',
    'charity_annual_return_parta', 'charity_annual_return_partb',
]
UKCAT_VERSION = 'ab48ff3a'
UKCAT = 'https://raw.githubusercontent.com/charity-classification/ukcat/{}/data/{}'
UKCAT_FILES = ['charities_active-ukcat.csv', 'charities_inactive-ukcat.csv']
USER_AGENT = 'open-data-export/1.0'


class _Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts: list[str] = []

    def handle_data(self, data):
        self.parts.append(data.strip())


def summary_count(html: str) -> int:
    """The "Total grants" figure on a GrantNav region page."""
    parser = _Text()
    parser.feed(html)
    found = re.findall(r'\bTotal grants\s+([0-9][0-9,]*)\b', ' '.join(parser.parts))
    if len(found) != 1:
        raise ValueError('Could not read the number of grants on the GrantNav region page.')
    return int(found[0].replace(',', ''))


def slug(region: str) -> str:
    return region.lower().replace(' ', '-')


def download(url: str, target: Path) -> dict:
    request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    part = target.with_name(target.name + '.part')
    digest, size = hashlib.sha256(), 0
    with urllib.request.urlopen(request, timeout=300) as response, part.open('wb') as out:
        while chunk := response.read(1 << 20):
            out.write(chunk)
            digest.update(chunk)
            size += len(chunk)
        length = response.headers.get('Content-Length')
        if length is not None and int(length) != size:
            raise ValueError(f'{url} was cut short.')
    part.replace(target)
    return {
        'url': url, 'file': target.name, 'bytes': size, 'sha256': digest.hexdigest(),
        'retrieved_at': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
    }


def fetch_region(region: str, folder: Path) -> dict:
    page = GRANTNAV + urllib.parse.quote(region)
    request = urllib.request.Request(page, headers={'User-Agent': USER_AGENT})
    with urllib.request.urlopen(request, timeout=300) as response:
        expected = summary_count(response.read().decode())
    entry = download(page + '.csv', folder / f'{slug(region)}.csv')
    return {**entry, 'region': region, 'expected_rows': expected}


def fetch_register(table: str, folder: Path) -> dict:
    archive = folder / f'{table}.zip'
    entry = download(REGISTER.format(table), archive)
    with zipfile.ZipFile(archive) as z:
        name = f'publicextract.{table}.txt'
        if z.namelist() != [name]:
            raise ValueError(f'{archive.name} does not hold exactly {name}.')
        with z.open(name) as source, (folder / f'{table}.txt').open('wb') as out:
            for chunk in iter(lambda: source.read(1 << 20), b''):
                out.write(chunk)
    archive.unlink()
    with (folder / f'{table}.txt').open(encoding='utf-8-sig') as stream:
        extract_date = first_extract_date(stream)
    return {**entry, 'file': f'{table}.txt', 'table': table, 'extract_date': extract_date}


def first_extract_date(stream: io.TextIOBase) -> str | None:
    header = stream.readline().rstrip('\n').split('\t')
    if 'date_of_extract' not in header:
        return None
    return stream.readline().split('\t')[header.index('date_of_extract')][:10]


def fetch_tags(name: str, folder: Path) -> dict:
    return {**download(UKCAT.format(UKCAT_VERSION, name), folder / name), 'version': UKCAT_VERSION}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--raw', type=Path, required=True, help='cache folder, outside the repository')
    raw = parser.parse_args().raw.expanduser()
    grants, register, tags = raw / 'grantnav', raw / 'register', raw / 'ukcat'
    for folder in (grants, register, tags):
        folder.mkdir(parents=True, exist_ok=True)
    # Three at a time: quick enough, and gentle on free public services.
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        regions = [pool.submit(fetch_region, r, grants) for r in REGIONS]
        tables = [pool.submit(fetch_register, t, register) for t in REGISTER_TABLES]
        labels = [pool.submit(fetch_tags, n, tags) for n in UKCAT_FILES]
        manifest = {
            'grantnav': [f.result() for f in regions],
            'register': [f.result() for f in tables],
            'ukcat': [f.result() for f in labels],
        }
    (raw / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f"{len(manifest['grantnav'])} regions and {len(manifest['register'])} register tables in {raw}")


if __name__ == '__main__':
    main()
