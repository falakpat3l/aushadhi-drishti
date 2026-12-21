"""Offline tests for the standard countries in pipeline/world.py (no network)."""
import json
import sys
import tempfile
import types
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

    def test_wikidata_latest_or_preferred(self):
        rank = "http://wikiba.se/ontology#{}Rank"
        rows = [
            {"item": {"value": "http://www.wikidata.org/entity/Q1"}, "pop": {"value": "100"}, "rank": {"value": rank.format("Normal")}, "date": {"value": "2011-01-01T00:00:00Z"}},
            {"item": {"value": "http://www.wikidata.org/entity/Q1"}, "pop": {"value": "150"}, "rank": {"value": rank.format("Normal")}, "date": {"value": "2021-01-01T00:00:00Z"}},
            {"item": {"value": "http://www.wikidata.org/entity/Q2"}, "pop": {"value": "500"}, "rank": {"value": rank.format("Preferred")}},
            {"item": {"value": "http://www.wikidata.org/entity/Q2"}, "pop": {"value": "900"}, "rank": {"value": rank.format("Normal")}, "date": {"value": "2024-01-01T00:00:00Z"}},
        ]
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "wd.json"
            f.write_text(json.dumps({"results": {"bindings": rows}}))
            real = world.download
            world.download = lambda *a, **k: f
            try:
                got = world.wikidata_population(["Q1", "Q2"], "xx", types.SimpleNamespace(refresh=False, offline=False))
            finally:
                world.download = real
        self.assertEqual(got["Q1"], {"people": 150, "people_year": "2021"})
        self.assertEqual(got["Q2"]["people"], 500)


if __name__ == "__main__":
    unittest.main()
