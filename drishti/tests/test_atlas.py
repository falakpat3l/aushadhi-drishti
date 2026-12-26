"""Offline checks for the worldwide data step (needs no big downloads)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import atlas  # noqa: E402
from shapely.geometry import MultiPolygon, box  # noqa: E402


class Atlas(unittest.TestCase):
    def test_the_box_follows_nearby_islands_only(self):
        land = MultiPolygon([box(0, 0, 10, 10), box(12, 0, 13, 1), box(15, 0, 16, 1), box(60, 0, 61, 1)])
        w, s, e, n = atlas.main_part(land)
        self.assertLess(e, 17)
        self.assertGreater(e, 16)

    def test_people_go_to_the_region_they_live_in_and_add_up(self):
        import numpy as np
        import rasterio
        import tempfile
        from rasterio.transform import from_origin
        with tempfile.TemporaryDirectory() as d:
            for name, v in (("p", 100), ("o", 10)):
                with rasterio.open(f"{d}/{name}.tif", "w", driver="GTiff", width=40, height=20, count=1, dtype="float32", crs="EPSG:4326", transform=from_origin(0, 20, 1, 1), nodata=-99999) as f:
                    f.write(np.full((20, 40), v, "float32"), 1)
            rows = [{"iso3": "AAA", "geom": box(0, 0, 10, 20)}, {"iso3": "AAA", "geom": box(10, 0, 20, 20)}]
            atlas.count_people(rows, f"{d}/p.tif", [f"{d}/o.tif"], rows=7)
        shore = 2 * 20 * 100  # two columns of shoreline cells next door; for the first region they are across the date line
        self.assertEqual([r["people"] for r in rows], [20000 + shore, 20000 + shore])
        self.assertEqual(rows[0]["aged_65_plus"], 2400)
        self.assertEqual(atlas.fit_to_un(rows, {"AAA": 48400}), {})
        self.assertEqual(sum(r["people"] for r in rows), 48400)
        self.assertIn("AAA", atlas.fit_to_un(rows, {"AAA": 5}), "a total that far off is not used")

    def test_stray_lines_from_cutting_shapes_are_dropped(self):
        from shapely.geometry import GeometryCollection, LineString
        mixed = GeometryCollection([box(0, 0, 1, 1), LineString([(0, 0), (5, 5)]), MultiPolygon([box(2, 0, 3, 1), box(4, 0, 5, 1)])])
        self.assertEqual(atlas.areas_only(mixed).geom_type, "MultiPolygon")
        self.assertEqual(atlas.areas_only(mixed).area, 3)
        self.assertEqual(atlas.areas_only(GeometryCollection([box(0, 0, 1, 1), LineString([(0, 0), (5, 5)])])).geom_type, "Polygon")

    def test_one_shop_under_two_names_is_one_shop(self):
        w, common = atlas.words, {"apotheke", "pharmacy"}
        self.assertTrue(atlas.same_place(w("Adler-Apotheke"), w("Adler Apotheke Inh. Müller"), common, 90))
        self.assertFalse(atlas.same_place(w("Adler-Apotheke"), w("Rosen Apotheke"), common, 90), "neighbours stay two shops")
        self.assertTrue(atlas.same_place(w("Pharmacy"), w("City Pharmacy"), common, 90))
        self.assertTrue(atlas.same_place(w("Adler-Apotheke"), w("Rosen Apotheke"), common, 5))
        self.assertFalse(atlas.same_place(w(None), w("Rosen Apotheke"), common, 90))

    def test_places_listed_twice_count_once(self):
        import pyarrow as pa
        import pyarrow.parquet as pq
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            pq.write_table(pa.table({"cat": ["pharmacy", "drugstore", "hospital", "pharmacy"], "lon": [1.00001, 1.00002, 1.0, 10.02], "lat": [1.0, 1.0, 1.0, 5.0], "name": ["A", "A again", None, "By the sea"], "sure": [0.9, 0.6, 0.8, 0.7]}), f"{d}/p.parquet")
            rows = [{"iso3": "AAA", "geom": box(0, 0, 10, 10)}]
            got = atlas.sort_places(f"{d}/p.parquet", rows)
        self.assertEqual((rows[0]["pharmacies"], rows[0]["hospitals"]), (2, 1))
        self.assertEqual(got["AAA"]["pharmacy"][0][2], "A")

    def test_european_drugstores_are_not_pharmacies(self):
        import pyarrow as pa
        import pyarrow.parquet as pq
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            pq.write_table(pa.table({"cat": ["pharmacy", "drugstore"], "lon": [1.0, 2.0], "lat": [1.0, 2.0], "name": ["Rosen Apotheke", "Drogerie"], "sure": [0.9, 0.9]}), f"{d}/p.parquet")
            rows = [{"iso3": "DEU", "geom": box(0, 0, 10, 10)}]
            atlas.sort_places(f"{d}/p.parquet", rows, {"DEU"})
        self.assertEqual(rows[0]["pharmacies"], 1)


if __name__ == "__main__":
    unittest.main()
