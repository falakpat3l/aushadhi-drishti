"""Country shapes for the World trade map.

Writes public/basemap/world-trade.json: every country, its three-letter code,
its name and a point for its label and trade lines. Run once, after
basemap.py: python3 pipeline/trademap.py

India is the Survey of India outline, and it is cut out of its neighbours, so
the map always shows India's official borders. Everything else is Natural
Earth's India point of view (public domain).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from shapely.geometry import MultiPolygon, shape  # noqa: E402

from fetch import download  # noqa: E402
from hops import NE, PUBLIC, rounded  # noqa: E402

# Where trade lines start and end, when the middle of the shape would mislead.
POINTS = {"USA": [-92.0, 39.5], "FRA": [2.5, 46.6], "NOR": [9.5, 61.0], "RUS": [44.0, 55.0], "CAN": [-85.0, 50.0], "CHN": [112.0, 32.5], "NLD": [5.4, 52.2], "CHL": [-71.0, -33.5], "AUS": [146.0, -33.0], "ESP": [-3.7, 40.2], "PRT": [-8.2, 39.6], "IND": [78.5, 21.5], "BRA": [-48.0, -17.0], "NZL": [174.5, -39.5]}
NAMES = {"USA": "United States", "GBR": "United Kingdom", "ARE": "United Arab Emirates", "CHN": "China", "KOR": "South Korea", "PRK": "North Korea", "RUS": "Russia", "TUR": "Turkey", "CZE": "Czechia"}


def parts(g):
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]


def main():
    ne = json.loads(download(f"{NE}/ne_10m_admin_0_countries_ind.geojson", name="ne_10m_countries_ind.geojson").read_text())
    india = shape(json.loads((PUBLIC / "basemap" / "india-basemap.json").read_text())["india"]).buffer(0)
    found = {}
    for f in ne["features"]:
        p = f["properties"]
        iso = p["ISO_A3_EH"] if p["ISO_A3_EH"] != "-99" else p["ADM0_A3"]
        if p["TYPE"] in ("Indeterminate", "Lease") or iso == "ATA":
            continue
        g = shape(f["geometry"]).buffer(0)
        old = found.get(iso)
        if old and old[1].area > g.area:
            found[iso] = (old[0], old[1].union(g))
        else:
            found[iso] = (p["NAME_EN"] or p["NAME"], g.union(old[1]) if old else g)
    found["IND"] = ("India", india)
    feats = []
    for iso, (name, g) in sorted(found.items(), key=lambda t: (t[0] == "IND", t[0])):  # India last, drawn on top
        if iso != "IND" and g.intersects(india):
            g = g.difference(india)
        big = max(parts(g), key=lambda p: p.area)
        at = POINTS.get(iso) or [round(v, 2) for v in big.representative_point().coords[0]]
        s = g.simplify(0.12, preserve_topology=True)
        kept = [p for p in parts(s) if p.area > 0.02] or [max(parts(g.simplify(0.01)), key=lambda p: p.area)]
        shape_ = MultiPolygon(kept) if len(kept) > 1 else kept[0]
        feats.append({"type": "Feature", "id": len(feats) + 1, "properties": {"id": iso, "name": NAMES.get(iso, name), "at": at}, "geometry": rounded(shape_, 2)})
    out = PUBLIC / "basemap" / "world-trade.json"
    out.write_text(json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":"), ensure_ascii=False))
    print(f"{out.name}: {len(feats)} countries, {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
