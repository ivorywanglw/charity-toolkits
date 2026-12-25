#!/usr/bin/env python3
"""Cut the area measures that the app downloads to the chosen ones.

    python3 scripts/data/choose_measures.py

`area-indicators.json` names the measures and says why each is there. This script drops every other
measure, data file, source and theme from `static/place/data/indicators/`, and copies the reasons into
its registry. `scripts/place/export_indicators.py` runs it last. Running it twice changes nothing.

To bring a measure back, name it in `area-indicators.json` and run the export again.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CHOSEN = HERE / 'area-indicators.json'
OUT = HERE.parents[1] / 'static' / 'place' / 'data' / 'indicators'


def read(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def write(path: Path, obj) -> None:
    text = json.dumps(obj, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False)
    path.write_text(text + '\n', encoding='utf-8')


def choose(out: Path, chosen: list[dict]) -> list[str]:
    """Keep only `chosen` in `out`. Returns the names of the files removed."""
    registry = read(out / 'registry.json')
    by_id = {r['id']: r for r in registry['indicators']}
    missing = [c['id'] for c in chosen if c['id'] not in by_id]
    if missing:
        raise SystemExit(f'choose_measures: not in the registry: {", ".join(missing)}')

    kept = []
    for c in chosen:
        measure = by_id[c['id']]
        measure.update(counts=c['counts'], why=c['why'])
        for field in ('label', 'unit'):  # one plain name for every level
            if field in c:
                measure[field] = c[field]
                for level in measure['levels']:
                    level.pop(field, None)
        if c.get('neutral'):
            measure['higher_is_worse'] = None
        kept.append(measure)
    kept.sort(key=lambda r: r['id'])

    levels = [level for r in kept for level in r['levels']]
    themes = {r['theme'] for r in kept}
    sources = {r['source_id'] for r in kept} | {level['source_id'] for level in levels}
    registry['indicators'] = kept
    registry['themes'] = [t for t in registry['themes'] if t['id'] in themes]
    write(out / 'registry.json', registry)
    write(out / 'provenance.json', [p for p in read(out / 'provenance.json') if p['source_id'] in sources])

    wanted = {'registry.json', 'provenance.json'} | {level['file'] for level in levels}
    wanted |= {f'areas.{level["level"]}.json' for level in levels}
    removed = sorted(p.name for p in out.glob('*.json') if p.name not in wanted)
    for name in removed:
        (out / name).unlink()
    return removed


def main() -> None:
    chosen = read(CHOSEN)
    removed = choose(OUT, chosen)
    size = sum(p.stat().st_size for p in OUT.glob('*.json'))
    print(f'choose_measures: kept {len(chosen)} measures, removed {len(removed)} files, {size:,} bytes left')


if __name__ == '__main__':
    sys.exit(main())
