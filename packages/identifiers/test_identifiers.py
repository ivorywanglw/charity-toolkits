import json
import unittest
from pathlib import Path

from identifiers import parse_area_code, parse_org_id, parse_postcode, primary_org_id

CASES = json.loads((Path(__file__).parent / 'cases.json').read_text())
READERS = {'org_id': parse_org_id, 'primary_org_id': primary_org_id, 'postcode': parse_postcode,
           'area_code': parse_area_code}


class SharedCases(unittest.TestCase):
    def test_every_case(self):
        for name, read in READERS.items():
            for case in CASES[name]:
                with self.subTest(name=name, raw=case['raw']):
                    self.assertEqual(read(case['raw']), case['expect'])


if __name__ == '__main__':
    unittest.main()
