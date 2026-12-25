import json
import tempfile
import unittest
from pathlib import Path

from choose_measures import choose


def measure(name: str, source: str, theme: str, *levels: str) -> dict:
    return {
        'id': name, 'label': name, 'source_id': source, 'theme': theme, 'higher_is_worse': True,
        'levels': [{'level': l, 'file': f'{name}.{l}.json', 'source_id': source} for l in levels],
    }


class ChooseTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.out = Path(folder.name)
        self.registry = {
            'themes': [{'id': 'people'}, {'id': 'homes'}],
            'indicators': [measure('old', 'census', 'people', 'lsoa', 'borough'), measure('rent', 'survey', 'homes', 'ward')],
        }
        self.save('provenance.json', [{'source_id': 'census'}, {'source_id': 'survey'}])
        for level in self.registry['indicators'][0]['levels']:
            level['label'] = 'Official name'
        self.save('registry.json', self.registry)
        for name in ('old.lsoa', 'old.borough', 'rent.ward', 'areas.lsoa', 'areas.borough', 'areas.ward'):
            self.save(f'{name}.json', {})

    def save(self, name, obj):
        (self.out / name).write_text(json.dumps(obj), encoding='utf-8')

    def load(self, name):
        return json.loads((self.out / name).read_text(encoding='utf-8'))

    CHOSEN = [{'id': 'old', 'label': 'Older people', 'counts': 'People over 65.', 'why': 'For their clubs.', 'neutral': True}]

    def test_keeps_the_chosen_measure_and_only_what_it_uses(self):
        self.assertEqual(choose(self.out, self.CHOSEN), ['areas.ward.json', 'rent.ward.json'])
        registry = self.load('registry.json')
        kept = registry['indicators'][0]
        self.assertEqual([r['id'] for r in registry['indicators']], ['old'])
        self.assertEqual((kept['label'], kept['counts'], kept['why']), ('Older people', 'People over 65.', 'For their clubs.'))
        self.assertTrue(all('label' not in level for level in kept['levels']))
        self.assertIsNone(kept['higher_is_worse'])
        self.assertEqual(registry['themes'], [{'id': 'people'}])
        self.assertEqual(self.load('provenance.json'), [{'source_id': 'census'}])

    def test_a_second_run_changes_nothing(self):
        choose(self.out, self.CHOSEN)
        before = {p.name: p.read_bytes() for p in self.out.iterdir()}
        self.assertEqual(choose(self.out, self.CHOSEN), [])
        self.assertEqual({p.name: p.read_bytes() for p in self.out.iterdir()}, before)

    def test_an_unknown_measure_stops_it_before_anything_is_removed(self):
        with self.assertRaises(SystemExit):
            choose(self.out, [{'id': 'missing', 'counts': '', 'why': ''}])
        self.assertTrue((self.out / 'rent.ward.json').exists())


if __name__ == '__main__':
    unittest.main()
