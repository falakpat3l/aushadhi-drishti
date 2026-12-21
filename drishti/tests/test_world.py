"""Offline tests for the standard countries in pipeline/world.py (no network)."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

import world  # noqa: E402


class StandardCountries(unittest.TestCase):
    def test_catalog(self):
        codes = [c["code"] for c in world.CATALOG]
        self.assertEqual(len(codes), len(set(codes)), "country codes must be unique")
        for c in world.STANDARD:
            for key in ("iso2", "iso3", "bbox", "unit", "osm", "center"):
                self.assertIn(key, c, f"{c['name']} needs {key}")

    def test_official_tables(self):
        """Every standard country with a population table names its source and
        has a number for each row; the UK table covers its 12 areas."""
        for c in world.STANDARD:
            pops, source = world.official_population(c["code"])
            if pops is None:
                continue
            self.assertTrue(source, f"{c['name']}: the table's first line must name its source")
            self.assertTrue(all(v["people"] > 0 for v in pops.values()), c["name"])
        cn, _ = world.official_population("cn")
        self.assertEqual(sum(v["pharmacies_official"] for v in cn.values()), 683666)
        self.assertEqual(sum(v["people"] for v in cn.values()), 1409778724)
        gb, _ = world.official_population("gb")
        self.assertEqual(set(gb), set(world.GB_AREAS.values()))

    def test_table_reading(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "world").mkdir()
            (Path(d) / "world" / "xx.csv").write_text("# Office of Numbers, census 2020\nid,name,people,year\nXX-1,One,100,2020\n")
            real = world.SEEDS
            world.SEEDS = Path(d)
            try:
                got, source = world.official_population("xx")
            finally:
                world.SEEDS = real
        self.assertEqual(source, "Office of Numbers, census 2020")
        self.assertEqual(got["XX-1"], {"name": "One", "people": 100, "people_year": "2020"})


if __name__ == "__main__":
    unittest.main()
