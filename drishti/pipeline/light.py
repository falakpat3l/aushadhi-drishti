"""Light copies of the two big India files, so the map opens faster.

districts.geojson holds every number and every border point (about 3.4 MB).
The map needs the numbers first and the borders only for drawing, so each
file is also written in two parts:

  districts.json          the numbers, one row per district, plus its bbox
  districts-map.geojson   the borders with only the ids (drawn off the main thread)
  states.json, states-map.geojson   the same for states

The full files stay as they are for the tools, the MCP server and anyone
downloading the data. Run after build.py, which calls it.

    python3 pipeline/light.py
"""
import json

from config import OUT


def bbox(coords, box=None):
    box = box or [180, 90, -180, -90]
    if isinstance(coords[0], (int, float)):
        return [min(box[0], coords[0]), min(box[1], coords[1]), max(box[2], coords[0]), max(box[3], coords[1])]
    for c in coords:
        box = bbox(c, box)
    return box


def split(name, keep):
    feats = json.loads((OUT / f"{name}.geojson").read_text())["features"]
    rows = [{**f["properties"], "bbox": [round(x, 3) for x in bbox(f["geometry"]["coordinates"])]} for f in feats]
    shapes = [{"type": "Feature", "properties": {k: f["properties"][k] for k in keep}, "geometry": f["geometry"]} for f in feats]
    (OUT / f"{name}.json").write_text(json.dumps({"rows": rows}, separators=(",", ":")))
    (OUT / f"{name}-map.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": shapes}, separators=(",", ":")))
    return len(rows)


def write_light():
    return {"districts": split("districts", ("lgd",)), "states": split("states", ("slug",))}


if __name__ == "__main__":
    print(write_light())
