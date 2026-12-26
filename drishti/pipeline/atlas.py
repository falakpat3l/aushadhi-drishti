"""Every country in the world, from open worldwide sources.

    python3 pipeline/atlas.py --collect   # the big job (its own workflow, drishti-atlas.yml)
    python3 pipeline/atlas.py             # put the last collected copy on the site (every site build)

The countries in src/catalog.json have their own builds with official figures
(pipeline/world.py). This adds all the others, built one way:

- regions: Natural Earth states and provinces (public domain), cut to each
  country's outline as the Government of India draws it
- pharmacies, hospitals and clinics: Overture Maps places (CDLA Permissive 2.0
  and Apache 2.0), those marked as open and likely to exist
- people and people aged 65 and over, by region: WorldPop 2025 (CC BY 4.0), a
  model that spreads each country's census over a 1 km grid, scaled to the UN's
  national total. These are estimates, and the map says so.
- national health figures: World Health Organization, Global Health Observatory

It also fills in hospitals, clinics and missing ages for the countries that
have their own builds, and writes public/data/atlas.json: one row per country.
"""
import argparse
import json
import math
import shutil
import sys
import time
import unicodedata
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import shapely  # noqa: E402
from shapely.geometry import MultiPolygon, box, shape  # noqa: E402
from shapely.ops import unary_union  # noqa: E402

import world  # noqa: E402
from config import CACHE, OUT, PIPELINE, ROOT  # noqa: E402
from fetch import download  # noqa: E402

KEEP = CACHE / "atlas"   # what the big job leaves for the site build
STAC = "https://stac.overturemaps.org/catalog.json"
PLACES = "s3://overturemaps-us-west-2/release/{}/theme=places/type=place/*"
WORLDPOP = "https://data.worldpop.org/GIS/{}/Global_2015_2030/R2025A/2025/0_Mosaicked/v1/1km_ua/constrained/{}"
PEOPLE = WORLDPOP.format("Population", "global_pop_2025_CN_1km_R2025A_UA_v1.tif")
OLD = [WORLDPOP.format("AgeSex_structures", f"global_t_{a}_2025_CN_1km_R2025A_UA_v1.tif") for a in (65, 70, 75, 80, 85, 90)]
UN_TOTAL = "https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&mrnev=1&per_page=400"
WHO = "https://ghoapi.azureedge.net/api/{}?$filter=SpatialDimType%20eq%20%27COUNTRY%27%20and%20TimeDim%20ge%202010"
HEALTH = {"pharmacists": "HWF_0014", "doctors": "HWF_0001", "nurses": "HWF_0006", "beds": "WHS6_102", "life": "WHOSIS_000001", "spend": "GHED_CHE_pc_US_SHA2011", "own_pocket": "GHED_OOPSCHE_SHA2011", "cover": "UHC_INDEX_REPORTED"}
KINDS = {
    "pharmacy": ["pharmacy", "drugstore", "pharmacy_and_drug_store"],
    "hospital": ["hospital", "general_hospital", "specialty_hospital", "childrens_hospital", "long_term_care_hospital", "psychiatric_hospital", "rehabilitation_hospital", "veterans_hospital"],
    "clinic": ["primary_care_or_general_clinic", "urgent_care_clinic", "walk_in_clinic", "community_health_center", "public_health_clinic", "pediatric_clinic", "mobile_clinic"],
}
CLOSE = 0.00136   # degrees, about 150 m: how near two listings of one place can be
SURE = 0.6        # Overture's score for "this place exists", 0 to 1. At 0.6 the counts come closest to official ones
NEAR_COAST = 0.05  # degrees: a dot just off a simplified coast belongs to the nearest region
CATALOG = {c["iso3"]: c["code"] for c in world.CATALOG if c.get("iso3") and c["code"] not in ("", "eu")}
CATALOG.update({"SGP": "sg", "NZL": "nz", "AUS": "au"})
GROUPS = {"Southern Asia": "South Asia", "Western Asia": "Middle East", "South-Eastern Asia": "South East Asia", "Eastern Asia": "East Asia", "Northern America": "North America",
          "Central America": "Central America and Caribbean", "Caribbean": "Central America and Caribbean", "Polynesia": "Pacific", "Micronesia": "Pacific", "Melanesia": "Pacific", "Australia and New Zealand": "Pacific",
          "Northern Africa": "North Africa", "Middle Africa": "Central Africa", "Eastern Africa": "East Africa", "Western Africa": "West Africa", "Seven seas (open ocean)": "Islands"}


# ---------- regions ----------

def parts(g):
    out = []
    for p in getattr(g, "geoms", [g]):
        out += parts(p) if hasattr(p, "geoms") else [p] if p.geom_type == "Polygon" and not p.is_empty else []
    return out


def areas_only(g):
    """Cutting shapes can leave stray lines and points behind; keep the areas."""
    ps = parts(g)
    return ps[0] if len(ps) == 1 else MultiPolygon(ps)


def main_part(g):
    """The box to show: the biggest piece and what lies around it, without far-off islands."""
    ps = parts(g)
    near = [max(ps, key=lambda p: p.area)]
    rest = [p for p in ps if p is not near[0]]
    grew = True
    while grew:  # island by island, as long as the next one is not far off
        frame = unary_union([box(*p.bounds) for p in near])
        add = [p for p in rest if p.distance(frame) <= 4]
        rest = [p for p in rest if p.distance(frame) > 4]
        near += add
        grew = bool(add)
    w, s, e, n = frame.bounds
    pad = max(0.02, 0.03 * max(e - w, n - s))
    return [round(max(-180, w - pad), 3), round(s - pad, 3), round(min(180, e + pad), 3), round(n + pad, 3)]


def countries(args):
    """[{iso3, code, name, group, geom}] for every country and territory with a two-letter code."""
    out = {}
    for p, g in world.outlines(args):
        a2, a3 = p["ISO_A2_EH"], p["ISO_A3_EH"]
        if len(a2) != 2 or a2 in ("AQ", "HM", "TF", "GS", "IO", "UM"):
            continue  # Antarctica and islands with no resident population
        if a3 in out:
            out[a3]["geom"] = out[a3]["geom"].union(g)
            continue
        out[a3] = {"iso3": a3, "code": a2.lower(), "name": p["NAME_EN"] or p["NAME"], "adm": p["ADM0_A3"], "geom": g,
                   "group": GROUPS.get(p["SUBREGION"], p["SUBREGION"])}
    india = shape(json.loads((ROOT / "public" / "basemap" / "india-basemap.json").read_text())["india"]).buffer(0)
    for c in out.values():
        if c["iso3"] == "IND":
            c["geom"] = india
        elif c["geom"].intersects(india):
            c["geom"] = c["geom"].difference(india).buffer(0)
    return out


def regions_of(all_countries, args):
    """States and provinces, given to the country they lie in on this map."""
    admin1 = json.loads(download(f"{world.NE}/ne_10m_admin_1_states_provinces.geojson", name="ne_10m_admin_1.geojson", offline=args.offline).read_text())
    rows = list(all_countries.values())
    tree = shapely.STRtree([c["geom"] for c in rows])
    found = {c["iso3"]: {} for c in rows}
    by_adm = {c["adm"]: c for c in rows}
    for f in admin1["features"]:
        p, g = f["properties"], shape(f["geometry"]).buffer(0)
        if g.is_empty:
            continue
        at = g.representative_point()
        hit = [rows[i] for i in tree.query(at, predicate="within")]
        c = hit[0] if hit else by_adm.get(p["adm0_a3"])
        if not c or c["iso3"] == "IND":
            continue
        code = (p.get("iso_3166_2") or "").upper()
        if c["iso3"] == "GBR":
            code = world.GB_AREAS.get(p.get("region") if p.get("geonunit") == "England" else p.get("geonunit"))
        rid = code if code and "~" not in code else p["adm1_code"]
        found[c["iso3"]].setdefault(rid, []).append((g, p.get("name_en") or p.get("name")))
    out = []
    for c in rows:
        own = []
        for rid, bits in found[c["iso3"]].items():
            g = areas_only(unary_union([b[0] for b in bits]).intersection(c["geom"]))
            if g.is_empty or g.area < 1e-7:
                continue
            name = max(bits, key=lambda b: b[0].area)[1] or c["name"]
            own.append({"iso3": c["iso3"], "id": rid.lower(), "name": name, "geom": g})
        seeds = world.SEEDS / "world" / f"{c['code']}_regions.geojson"
        if c["iso3"] in CATALOG and seeds.exists():  # current regions, where Natural Earth is out of date
            own = [{"iso3": c["iso3"], "id": f["properties"]["id"].lower(), "name": f["properties"].get("name") or f["properties"]["id"], "geom": shape(f["geometry"]).buffer(0).intersection(c["geom"])} for f in json.loads(seeds.read_text())["features"]]
        out += own or [{"iso3": c["iso3"], "id": c["code"], "name": c["name"], "geom": c["geom"]}]
    return out


# ---------- people ----------

def spread(ids, wanted, steps=2):
    """Give people on the shoreline, just outside a simplified outline, to the region next door."""
    import numpy as np
    for _ in range(steps):
        todo = wanted & (ids == 0)
        if not todo.any():
            break
        filled = ids.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            moved = np.roll(ids, (dy, dx), (0, 1))
            if dy == 1:
                moved[0] = 0
            elif dy == -1:
                moved[-1] = 0
            take = todo & (filled == 0) & (moved > 0)
            filled[take] = moved[take]
        ids = filled
    return ids


def count_people(regions, people_tif, old_tifs, rows=720):
    """Adds people and aged_65_plus to every region, a band of latitude at a time."""
    import numpy as np
    import rasterio
    from rasterio.features import rasterize
    from rasterio.windows import Window
    total, old = np.zeros(len(regions) + 1), np.zeros(len(regions) + 1)
    tree = shapely.STRtree([r["geom"] for r in regions])
    with rasterio.open(people_tif) as src:
        olds = [rasterio.open(t) for t in old_tifs]
        cell = abs(src.transform.a)
        for top in range(0, src.height, rows):
            win = Window(0, top, src.width, min(rows, src.height - top))
            t = src.window_transform(win)
            band = box(*rasterio.windows.bounds(win, src.transform))
            hit = sorted(tree.query(band, predicate="intersects"))
            if not hit:
                continue
            people = src.read(1, window=win, masked=True).filled(0).astype("float32")
            people[~(people > 0)] = 0
            shape_ = people.shape
            small = [i for i in hit if regions[i]["geom"].area < 60 * cell * cell]
            ids = rasterize([(regions[i]["geom"], i + 1) for i in hit], out_shape=shape_, transform=t, fill=0, dtype="int32")
            if small:
                extra = rasterize([(regions[i]["geom"], i + 1) for i in small], out_shape=shape_, transform=t, fill=0, dtype="int32", all_touched=True)
                ids = np.where(ids == 0, extra, ids)
            ids = spread(ids, people > 0)
            total += np.bincount(ids.ravel(), people.ravel(), len(total))
            for o in olds:
                w2 = Window(0, round((src.transform.f - o.transform.f) / o.transform.e) + top, o.width, win.height) if o.transform != src.transform else win
                a = o.read(1, window=w2, masked=True, boundless=w2 is not win, fill_value=0).filled(0).astype("float32") if w2 is not win else o.read(1, window=win, masked=True).filled(0).astype("float32")
                a[~(a > 0)] = 0
                if a.shape == shape_:
                    old += np.bincount(ids.ravel(), a.ravel(), len(old))
        for o in olds:
            o.close()
    for i, r in enumerate(regions, 1):
        r["people"], r["aged_65_plus"] = float(total[i]), float(min(old[i], total[i]))


def fit_to_un(regions, un):
    """Scale each country's regions so they add up to the UN's national total."""
    sums = {}
    for r in regions:
        sums[r["iso3"]] = sums.get(r["iso3"], 0) + r["people"]
    off = {}
    for r in regions:
        k = un.get(r["iso3"], 0) / sums[r["iso3"]] if sums[r["iso3"]] and un.get(r["iso3"]) else 1
        if not 0.7 < k < 1.4:  # too far apart to be the same thing: leave the model alone
            off[r["iso3"]] = round(k, 2)
            k = 1
        r["people"], r["aged_65_plus"] = round(r["people"] * k), round(r["aged_65_plus"] * k)
    return off


# ---------- places ----------

def fetch_places(release, path):
    """All pharmacies, hospitals and clinics in Overture's latest release: a small file from a very large one."""
    import duckdb
    db = duckdb.connect()
    db.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SET enable_progress_bar=false;")
    names = ", ".join(f"'{n}'" for k in KINDS.values() for n in k)
    src = f"read_parquet('{PLACES.format(release)}', hive_partitioning=1)"
    cols = {r[0] for r in db.execute(f"DESCRIBE SELECT * FROM {src}").fetchall()}
    print("columns:", ", ".join(sorted(cols)), flush=True)
    status = "AND coalesce(operating_status, 'open') NOT IN ('permanently_closed', 'temporarily_closed', 'closed')" if "operating_status" in cols else ""
    db.execute(f"""COPY (SELECT taxonomy.primary AS cat, round(bbox.xmin, 5) AS lon, round(bbox.ymin, 5) AS lat, names.primary AS name, coalesce(confidence, 0.5) AS sure
                   FROM {src} WHERE taxonomy.primary IN ({names}) AND coalesce(confidence, 0.5) >= {SURE} {status}) TO '{path}' (FORMAT parquet)""")
    for row in db.execute(f"SELECT cat, count(*) FROM '{path}' GROUP BY 1 ORDER BY 2 DESC").fetchall():
        print("  places", *row, flush=True)


def words(name):
    """The words of a name, without accents, capitals, dots or single letters."""
    t = unicodedata.normalize("NFKD", name or "").casefold()
    t = "".join(c if c.isalnum() else " " for c in t if not unicodedata.combining(c))
    return frozenset(w for w in t.split() if len(w) > 1)


def common_words(names):
    """Words many places share (apotheke, pharmacy, a big chain): they do not tell two places apart."""
    n = Counter(w for ws in names for w in ws)
    return {w for w, k in n.items() if k > max(5, 0.01 * len(names))}


def same_place(a, b, common, metres):
    """Is this listing the same shop as one already counted nearby? Open maps join several lists, so many are there twice."""
    if metres < 12:
        return True
    if not a or not b:
        return metres < 40
    if a - common and b - common:
        return bool((a & b) - common)
    return a <= b or b <= a


def sort_places(path, regions, no_drugstores=()):
    """Which region every place is in. Returns {iso3: {kind: [[lon, lat, name]]}} and counts on the regions."""
    import numpy as np
    import pyarrow.parquet as pq
    kind_of = {n: k for k, names in KINDS.items() for n in names}
    t = pq.read_table(path).to_pydict()
    lon, lat = np.array(t["lon"], dtype=float), np.array(t["lat"], dtype=float)
    pts = shapely.points(lon, lat)
    tree = shapely.STRtree([r["geom"] for r in regions])
    where = np.full(len(pts), -1)
    i, j = tree.query(pts, predicate="within")
    where[i] = j
    lost = np.where(where < 0)[0]
    if len(lost):
        a, b = tree.query_nearest(pts[lost], max_distance=NEAR_COAST, all_matches=False)
        where[lost[a]] = b
    named = [words(n) for n in t["name"]]
    groups = {}
    for n in range(len(pts)):
        if where[n] >= 0:
            groups.setdefault((regions[where[n]]["iso3"], kind_of[t["cat"][n]]), []).append(named[n])
    common = {k: common_words(v) for k, v in groups.items()}
    out, kept, check, left_out = {}, {}, {}, Counter()
    for r in regions:
        r.update(pharmacies=0, hospitals=0, clinics=0)
    for n in np.argsort(-np.array(t["sure"], dtype=float), kind="stable"):  # the surest copy of a place comes first
        if where[n] < 0:
            continue
        r, kind = regions[where[n]], kind_of[t["cat"][n]]
        if t["cat"][n] == "drugstore" and r["iso3"] in no_drugstores:
            left_out[r["iso3"]] += 1
            continue
        narrow = max(0.05, math.cos(math.radians(lat[n])))
        x, y = int(lon[n] * narrow / CLOSE), int(lat[n] / CLOSE)
        near = (p for dx in (-1, 0, 1) for dy in (-1, 0, 1) for p in kept.get((kind, x + dx, y + dy), ()))
        if any((m := 111320 * math.hypot((lon[n] - lon[p]) * narrow, lat[n] - lat[p])) < 150 and same_place(named[n], named[p], common.get((r["iso3"], kind), ()), m) for p in near):
            continue
        kept.setdefault((kind, x, y), []).append(n)
        if kind == "pharmacy" and r["iso3"] in ("DEU", "FRA", "ESP", "ITA", "GBR", "JPN", "USA"):
            for least in (0.6, 0.7, 0.8, 0.9, 0.95):
                if t["sure"][n] >= least:
                    check.setdefault(r["iso3"], Counter())[least] += 1
        r[{"pharmacy": "pharmacies", "hospital": "hospitals", "clinic": "clinics"}[kind]] += 1
        name = (t["name"][n] or "").strip()[:60]
        out.setdefault(r["iso3"], {"pharmacy": [], "hospital": [], "clinic": []})[kind].append([round(lon[n], 4), round(lat[n], 4), name])
    for iso, k in check.items():  # to compare with the official numbers
        print(f"  {iso} pharmacies by how sure Overture is:", dict(k), flush=True)
    if left_out:
        print("  drugstores left out:", dict(left_out.most_common(8)), flush=True)
    return out


# ---------- the big job ----------

def write_country(c, regions, places, folder, args):
    cfg = {"name": c["name"], "iso3": c["adm"], "bbox": c["bbox"], "unit": "region", "_credit": "WorldPop 2025 estimates, scaled to the UN national total"}
    size = max(c["bbox"][2] - c["bbox"][0], c["bbox"][3] - c["bbox"][1])
    dots = places.get("pharmacy", [])
    world.add_measures(regions, dots)
    world.status.clear()
    world.write(c["code"], cfg, regions, dots, "Pharmacies in Overture Maps", world.basemap(cfg, args), folder=folder, detail=min(0.05, max(0.0008, size / 1600)))
    add_places(folder / c["code"], places)


def add_places(path, places):
    """Hospitals and clinics next to the pharmacies, and how many there are of each."""
    pts = json.loads((path / "points.json").read_text())
    pts["hospitals"], pts["clinics"] = places.get("hospital", []), places.get("clinic", [])
    (path / "points.json").write_text(json.dumps(pts, separators=(",", ":"), ensure_ascii=False))
    meta = json.loads((path / "meta.json").read_text())
    meta["hospitals"], meta["clinics"], meta["dots"] = len(pts["hospitals"]), len(pts["clinics"]), pts["label"]
    (path / "meta.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False))


def collect(args):
    t0 = time.time()
    say = lambda *a: print(f"[{time.time() - t0:5.0f} s]", *a, flush=True)  # noqa: E731
    work = PIPELINE / ".atlas-work"
    work.mkdir(exist_ok=True)
    everyone = countries(args)
    regions = regions_of(everyone, args)
    for c in everyone.values():
        c["bbox"] = main_part(c["geom"])
    say(len(everyone), "countries,", len(regions), "regions")
    tifs = [download(u, name=u.rsplit("/", 1)[1], folder=work, timeout=1800) for u in [PEOPLE, *OLD]]
    say("population files ready")
    count_people(regions, tifs[0], tifs[1:])
    un = {r["countryiso3code"]: r["value"] for r in json.loads(download(UN_TOTAL, name="atlas_un.json", refresh=True).read_text())[1] if r["value"]}
    off = fit_to_un(regions, un)
    lived_in = {r["iso3"] for r in regions if r["people"]}
    regions = [r for r in regions if r["people"] or r["iso3"] not in lived_in]  # islets where nobody lives
    say("people counted:", f"{sum(r['people'] for r in regions):,}", "| not scaled:", off)
    release = json.loads(download(STAC, name="atlas_stac.json", refresh=True).read_text())["latest"]
    fetch_places(release, work / "places.parquet")
    # In Europe a drugstore sells toiletries; medicines come from pharmacies.
    europe = {iso for iso, c in everyone.items() if "Europe" in c["group"]}
    places = sort_places(work / "places.parquet", regions, europe)
    say("places sorted from Overture", release)

    fresh = CACHE / "atlas-new"
    shutil.rmtree(fresh, ignore_errors=True)
    (fresh / "world").mkdir(parents=True)
    (fresh / "points").mkdir()
    index = []
    for c in sorted(everyone.values(), key=lambda c: c["name"]):
        mine = [r for r in regions if r["iso3"] == c["iso3"]]
        got = places.get(c["iso3"], {"pharmacy": [], "hospital": [], "clinic": []})
        row = {"iso3": c["iso3"], "code": c["code"], "name": c["name"], "group": c["group"], "bbox": c["bbox"], "regions": len(mine),
               "people": sum(r["people"] for r in mine), "aged_65_plus": sum(r["aged_65_plus"] for r in mine), **{f"{k}s" if k != "pharmacy" else "pharmacies": len(v) for k, v in got.items()}}
        big = max(parts(c["geom"]), key=lambda p: p.area)
        row["center"] = [round(v, 2) for v in big.representative_point().coords[0]]
        if c["iso3"] == "IND" or not row["people"]:
            row["own"] = c["iso3"] == "IND"
        elif c["iso3"] in CATALOG and c["code"] != "ae":  # has its own build: leave what that build can use
            row["own"] = True
            stats = {r["id"]: [r["people"], r["aged_65_plus"]] for r in mine}
            (fresh / "points" / f"{CATALOG[c['iso3']]}.json").write_text(json.dumps({"places": got, "regions": stats}, separators=(",", ":"), ensure_ascii=False))
        else:
            try:
                write_country(c, mine, got, fresh / "world", args)
                row["built"] = True
            except Exception as exc:
                print(f"[warn] {c['name']}: {type(exc).__name__}: {exc}"[:200])
        index.append(row)
    (fresh / "index.json").write_text(json.dumps({"built": time.strftime("%Y-%m-%d"), "release": release, "countries": index}, ensure_ascii=False))
    built = sum(1 for r in index if r.get("built"))
    if built < 150:
        raise SystemExit(f"only {built} countries could be built: the last good copy stays")
    shutil.rmtree(KEEP, ignore_errors=True)
    fresh.rename(KEEP)
    shutil.rmtree(work, ignore_errors=True)
    size = sum(f.stat().st_size for f in KEEP.rglob("*") if f.is_file())
    say(built, "countries built,", size // 2**20, "MB")


# ---------- the site build ----------

def improve(code, extra):
    """Add hospitals, clinics and missing ages to a country that has its own
    build, and use Overture's pharmacies where they cover the country better
    than OpenStreetMap does. Official lists and counts are never replaced."""
    path = OUT / "world" / code
    fc, pts, meta = (json.loads((path / n).read_text()) for n in ("regions.geojson", "points.json", "meta.json"))
    regions = [{**f["properties"], "geom": shape(f["geometry"]).buffer(0)} for f in fc["features"]]
    places, stats = extra["places"], extra["regions"]
    if meta.get("ages") is False and sum(1 for r in regions if r["id"] in stats) == len(regions):
        for r in regions:  # the share from WorldPop, on the official number of people
            people, old = stats[r["id"]]
            if people and r.get("people"):
                r["aged_65_plus"] = round(r["people"] * old / people)
        meta["ages"], meta["ages_from"], meta["weights"] = True, "WorldPop 2025 estimates", world.WEIGHTS
    better = "OpenStreetMap" in pts["label"] and len(places["pharmacy"]) > len(pts["rows"])
    if better:
        pts["rows"], pts["label"] = places["pharmacy"], "Pharmacies in Overture Maps"
    if pts["rows"]:
        world.add_measures(regions, pts["rows"])
        meta["pharmacies"] = len(pts["rows"])
    loc = world.geo.Locator(regions)
    for r in regions:
        r["hospitals"] = r["clinics"] = 0
    for kind, key in (("hospital", "hospitals"), ("clinic", "clinics")):
        for p in places[kind]:
            if r := loc.find(p[0], p[1]):
                r[key] += 1
    for f, r in zip(fc["features"], regions):
        f["properties"] = {k: v for k, v in r.items() if k != "geom"}
    (path / "regions.geojson").write_text(json.dumps(fc, separators=(",", ":"), ensure_ascii=False))
    (path / "points.json").write_text(json.dumps(pts, separators=(",", ":"), ensure_ascii=False))
    (path / "meta.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    add_places(path, places)
    return better


def health(args):
    """National figures from the WHO: the latest year each country has."""
    import trade

    def make(_old):
        out = {}
        for name, code in HEALTH.items():
            try:
                rows = json.loads(download(WHO.format(code), name=f"atlas_who_{name}.json", refresh=True).read_text())["value"]
            except Exception as exc:
                print(f"[warn] WHO {name}: {type(exc).__name__}: {exc}"[:160])
                continue
            for r in rows:
                if r.get("NumericValue") is None or (r.get("Dim1") or "SEX_BTSX") not in ("SEX_BTSX", "BTSX", "TOTL"):
                    continue
                now = out.setdefault(r["SpatialDim"], {}).get(name)
                if not now or r["TimeDim"] > now[1]:
                    out[r["SpatialDim"]][name] = [round(r["NumericValue"], 2), r["TimeDim"]]
        if len(out) < 150:
            raise RuntimeError(f"only {len(out)} countries came back")
        return {"countries": out}
    got = trade.keep("who", args, make, max_age=30)
    return got["countries"] if got else {}


def publish(args):
    built = json.loads((OUT / "world" / "countries.json").read_text())
    have = {c["code"] for c in built["countries"]}
    if not (KEEP / "index.json").exists():
        print("No worldwide copy yet (drishti atlas has not run): only the countries with their own builds are on the map")
        (OUT / "atlas.json").unlink(missing_ok=True)
        return
    index = json.loads((KEEP / "index.json").read_text())
    for f in sorted((KEEP / "points").glob("*.json")):
        if f.stem in have:
            try:
                better = improve(f.stem, json.loads(f.read_text()))
                print(f"{f.stem}: hospitals and clinics added" + (", more pharmacies from Overture" if better else ""))
            except Exception as exc:
                print(f"[warn] {f.stem}: {type(exc).__name__}: {exc}"[:200])
    who = health(args)
    table = []
    for c in index["countries"]:
        code = "" if c["iso3"] == "IND" else CATALOG.get(c["iso3"], c["code"])
        if c.get("built") and code not in have:
            to = OUT / "world" / code
            shutil.rmtree(to, ignore_errors=True)
            shutil.copytree(KEEP / "world" / c["code"], to)
            built["countries"].append({"code": code, "name": c["name"], "group": c["group"], "iso3": c["iso3"], "center": c["center"], "bbox": c["bbox"], "people": c["people"], "atlas": True})
            have.add(code)
        row = {k: c.get(k) for k in ("iso3", "name", "people", "aged_65_plus", "pharmacies", "hospitals", "clinics", "regions")}
        row["code"] = code if code in have or c["iso3"] == "IND" else None
        meta = OUT / "world" / code / "meta.json"
        if code and c.get("own") and meta.exists():  # official people and the better count of pharmacies
            m = json.loads(meta.read_text())
            row["people"] = m["people"] or row["people"]
            row["pharmacies"] = max(row["pharmacies"], m.get("pharmacies") or 0)
        row["per_10k"] = round(row["pharmacies"] / row["people"] * 1e4, 2) if row["people"] else None
        row["share_65"] = round(100 * c["aged_65_plus"] / c["people"], 1) if c["people"] else None
        row.update(who.get(c["iso3"], {}))
        table.append(row)
    (OUT / "world" / "countries.json").write_text(json.dumps(built, indent=1, ensure_ascii=False))
    (OUT / "atlas.json").write_text(json.dumps({"built": index["built"], "release": index["release"], "countries": table}, separators=(",", ":"), ensure_ascii=False))
    print(f"On the map: {len(built['countries']) + 1} places; atlas.json has {len(table)} countries, {sum(1 for r in table if r.get('pharmacists'))} with WHO figures")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--collect", action="store_true", help="download the worldwide sources and build every country (about an hour)")
    ap.add_argument("--refresh", action="store_true")
    ap.add_argument("--offline", action="store_true")
    args = ap.parse_args()
    collect(args) if args.collect else publish(args)


if __name__ == "__main__":
    main()
