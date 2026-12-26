"""World trade: shipping, medicine trade, company results and logistics.

    python3 pipeline/trade.py            # reuse this week's copies
    python3 pipeline/trade.py --refresh  # fetch again (weekly job)
    python3 pipeline/trade.py --offline  # never touch the network

Writes public/data/trade/: shipping.json, medicines.json, companies.json,
logistics.json and meta.json (which sources worked, and when).

Every section is built on its own. If a source is down, the last good copy is
used and its date stays on the page; with no copy, that section is left out
and the page says so. Nothing is guessed.

Sources (details and terms in DATA_SOURCES.md):
- ships through key passages and at ports: IMF PortWatch
- pressure on supply chains: New York Fed, GSCPI
- medicine trade between countries: UN Comtrade, product group HS 30
- company results: SEC EDGAR filings; for companies that do not file quarterly
  numbers there, pipeline/seeds/trade/results.csv, read from their own reports
- exchange rates: US Treasury, Reporting Rates of Exchange
- logistics by country: World Bank
- routes.json: the likely way of every big medicine flow, see routes.py
"""
import argparse
import csv
import gzip
import json
import re
import sys
import tempfile
import time
import urllib.parse
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from config import CACHE, OUT, ROOT, SEEDS  # noqa: E402
from fetch import download  # noqa: E402

PORTWATCH = "https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/{}/FeatureServer/0/query?"
GSCPI = "https://www.newyorkfed.org/medialibrary/research/interactives/gscpi/downloads/gscpi_data.xlsx"
COMTRADE = "https://comtradeapi.un.org/"  # public service, product group HS 30
SEC_FACTS = "https://data.sec.gov/api/xbrl/companyfacts/CIK{:010d}.json"
# The SEC asks automated tools to say who they are, with a contact address.
SEC_AGENT = {"User-Agent": "aushadhi-drishti 77822063+falakpat3l@users.noreply.github.com", "Accept-Encoding": "gzip, deflate"}
TREASURY = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/rates_of_exchange?"
WORLD_BANK = "https://api.worldbank.org/v2/country/all/indicator/{}?format=json&mrnev=1&per_page=400"

SHIP_KINDS = {"n_container": "container", "n_dry_bulk": "bulk", "n_tanker": "tanker", "n_general_cargo": "general", "n_roro": "roro"}
WINDOW = 28  # days: four full weeks, so weekdays do not matter
PORTS_KEPT = 500
REVENUE = ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueNet"]
PROFIT = ["NetIncomeLoss", "ProfitLoss"]
RESEARCH = ["ResearchAndDevelopmentExpense", "ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost"]
CURRENCY = {"INR": "India-Rupee", "CHF": "Switzerland-Franc", "GBP": "United Kingdom-Pound", "EUR": "Euro Zone-Euro", "DKK": "Denmark-Krone", "JPY": "Japan-Yen"}
MEASURES = {"lpi": "LP.LPI.OVRL.XQ", "boxes": "IS.SHP.GOOD.TU", "air": "IS.AIR.GOOD.MT.K1"}

status = {}


def note(key, ok, detail=""):
    status[key] = {"ok": ok, "detail": detail}
    print(f"[{'ok' if ok else 'GAP'}] {key}: {detail}")


def day(text):
    return date.fromisoformat(str(text)[:10])


def keep(name, args, make, max_age=6):
    """Run make() and remember its answer. A recent answer is reused, and an
    old one is better than none when the source is down."""
    path = CACHE / f"trade_{name}.json"
    seed = SEEDS / "trade" / f"{name}.json"  # a checked copy in the repo, for sources that may refuse GitHub's machines
    held = [json.loads(p.read_text()) for p in (path, seed) if p.exists()]
    old = max(held, key=lambda d: d["fetched"]) if held else None
    fresh = path.exists() and old and (date.today() - day(old["fetched"])).days <= max_age
    if old and (args.offline or (fresh and (not args.refresh or max_age > 6))):
        note(name, True, f"copy from {old['fetched']}")
        return old
    if args.offline:
        note(name, False, "offline and no copy")
        return None
    try:
        got = {"fetched": time.strftime("%Y-%m-%d"), **make(old)}
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(got))
        note(name, True, "fetched")
        return got
    except Exception as exc:
        why = f"{type(exc).__name__}: {exc}"[:200]
        note(name, bool(old), f"{why}; " + (f"using the copy from {old['fetched']}" if old else "nothing to show"))
        return old


def get_json(url, name, **kw):
    return json.loads(download(url, name=f"trade_raw_{name}", refresh=True, **kw).read_text())


# ---------- shipping ----------

def portwatch(service, name, where="1=1", stats=None, group="", order="", fields="", limit=None):
    """Ask PortWatch's public service for sums or averages, a page at a time.
    Asking for totals keeps this to a handful of small requests a week."""
    rows, start = [], 0
    while True:
        q = {"f": "json", "where": where, "returnGeometry": "false", "resultRecordCount": min(1000, limit or 1000), "resultOffset": start}
        if stats and not group:
            q.pop("resultRecordCount"), q.pop("resultOffset")  # one answer: the service refuses pages of it
        if stats:
            # The name of an answer must differ from its field, or the service refuses to sort by it.
            q["outStatistics"] = json.dumps([{"statisticType": how, "onStatisticField": f, "outStatisticFieldName": f"s_{f}"} for f, how in stats.items()])
            if group:
                q["groupByFieldsForStatistics"] = group
        else:
            q["outFields"] = fields
        if order:
            q["orderByFields"] = order
        got = get_json(PORTWATCH.format(service) + urllib.parse.urlencode(q), name, timeout=180)
        if "error" in got:
            raise RuntimeError(f"PortWatch {service}: {got['error']}")
        page = [f["attributes"] for f in got["features"]]
        rows += page
        start += len(page)
        if not page or not got.get("exceededTransferLimit") or (limit and len(rows) >= limit):
            return rows


def between(last, days=WINDOW, back=0):
    end = last - timedelta(days=back)
    return f"date BETWEEN DATE '{end - timedelta(days=days - 1)}' AND DATE '{end}'"


def change(now, ago):
    return None if not ago or now is None else round(100 * (now - ago) / ago, 1)


def passages(places, now, ago, months, last):
    """One row per passage: ships a day now and a year ago, by kind of ship,
    and the average for every full month since 2019."""
    ago = {r["portid"]: r for r in ago}
    now = {r["portid"]: r for r in now}
    series = {}
    for r in months:
        full = (r["year"], r["month"]) < (last.year, last.month) or (last + timedelta(days=1)).day == 1
        if full and r["s_n_total"] is not None:
            series.setdefault(r["portid"], {})[f"{r['year']}-{r['month']:02d}"] = round(r["s_n_total"], 1)
    out = []
    for p in places:
        n, a = now.get(p["portid"]), ago.get(p["portid"])
        if not n:
            continue
        ships, before = round(n["s_n_total"], 1), round(a["s_n_total"], 1) if a else None
        out.append({
            "id": p["portid"], "name": p["portname"], "at": [round(p["lon"], 2), round(p["lat"], 2)],
            "ships": ships, "ago": before, "change": change(n["s_n_total"], a and a["s_n_total"]),
            "kinds": {k: round(n[f"s_{f}"] or 0, 1) for f, k in SHIP_KINDS.items()},
            "tonnes": round(n["s_capacity"] or 0),
            "goods": [p[g] for g in ("industry_top1", "industry_top2", "industry_top3") if p.get(g)],
            "months": series.get(p["portid"], {}),
        })
    return sorted(out, key=lambda r: -r["ships"])


def ports(places, now, ago, keep_top=PORTS_KEPT):
    where = {p["portid"]: p for p in places}
    ago = {r["portid"]: r["s_portcalls"] for r in ago}
    out = []
    for r in sorted(now, key=lambda r: -(r["s_portcalls"] or 0)):
        p = where.get(r["portid"])
        if not p or not r["s_portcalls"]:
            continue
        t = [round(((r.get(f"s_{d}_cargo") or 0) + (r.get(f"s_{d}_tanker") or 0)) / 1000) for d in ("import", "export")]
        out.append([p["portname"], p["ISO3"], round(p["lon"], 2), round(p["lat"], 2), r["s_portcalls"], ago.get(r["portid"]), r["s_portcalls_container"], r["s_portcalls_tanker"], *t])
        if len(out) == keep_top:
            break
    return out


def shipping(_old):
    newest = {}
    for s in ("Daily_Chokepoints_Data", "Daily_Ports_Data"):
        newest[s] = day(portwatch(s, "latest.json", stats={"date": "max"})[0]["s_date"])
    c, p = newest["Daily_Chokepoints_Data"], newest["Daily_Ports_Data"]
    kinds = {f: "avg" for f in ["n_total", *SHIP_KINDS, "capacity"]}
    calls = {f: "sum" for f in ["portcalls", "portcalls_container", "portcalls_tanker", "import_cargo", "import_tanker", "export_cargo", "export_tanker"]}
    rows = passages(
        portwatch("PortWatch_chokepoints_database", "places.json", fields="portid,portname,lat,lon,industry_top1,industry_top2,industry_top3", order="portid"),
        portwatch("Daily_Chokepoints_Data", "now.json", between(c), kinds, "portid", "portid"),
        portwatch("Daily_Chokepoints_Data", "ago.json", between(c, back=364), {"n_total": "avg"}, "portid", "portid"),
        portwatch("Daily_Chokepoints_Data", "months.json", "1=1", {"n_total": "avg"}, "portid,year,month", "portid,year,month"),
        c)
    if len(rows) < 20:
        raise RuntimeError(f"only {len(rows)} passages came back")
    by_country = lambda back: {r["ISO3"]: r["s_portcalls"] for r in portwatch("Daily_Ports_Data", "bycountry.json", between(p, back=back), {"portcalls": "sum"}, "ISO3", "ISO3")}  # noqa: E731
    now, before = by_country(0), by_country(364)
    return {
        "days": WINDOW, "to": str(c), "ports_to": str(p), "passages": rows,
        "ports": ports(
            portwatch("PortWatch_ports_database", "portplaces.json", fields="portid,portname,ISO3,lat,lon", order="portid"),
            portwatch("Daily_Ports_Data", "portsnow.json", between(p), calls, "portid", "s_portcalls DESC", limit=1000),
            portwatch("Daily_Ports_Data", "portsago.json", between(p, back=364), {"portcalls": "sum"}, "portid", "portid")),
        "by_country": {k: [v, before.get(k)] for k, v in now.items() if k and v},
    }


def pressure_rows(table):
    """The index is published as a sheet of dates and values, newest last."""
    out = {}
    for row in table:
        when, value = None, None
        for cell in row:
            if when is None and hasattr(cell, "year"):
                when = f"{cell.year}-{cell.month:02d}"
            elif when is None and isinstance(cell, str) and re.match(r"\d{1,2}-[A-Za-z]{3}-\d{4}$", cell.strip()):
                t = time.strptime(cell.strip(), "%d-%b-%Y")
                when = f"{t.tm_year}-{t.tm_mon:02d}"
            elif when and isinstance(cell, (int, float)) and not isinstance(cell, bool) and abs(cell) < 10:
                value = round(float(cell), 2)
                break
        if when and value is not None:
            out[when] = value
    return out


def pressure(_old):
    import xlrd  # the file is named .xlsx but is in the older .xls format
    path = download(GSCPI, name="trade_raw_gscpi.xls", refresh=True)
    best = {}
    if path.read_bytes()[:2] == b"PK":  # in case they switch to the new format
        import openpyxl
        for sh in openpyxl.load_workbook(path, data_only=True).worksheets:
            best = max(best, pressure_rows(sh.iter_rows(values_only=True)), key=len)
    else:
        book = xlrd.open_workbook(str(path))
        for sh in book.sheets():
            rows = [[xlrd.xldate_as_datetime(c.value, book.datemode) if c.ctype == xlrd.XL_CELL_DATE else c.value for c in sh.row(i)] for i in range(sh.nrows)]
            best = max(best, pressure_rows(rows), key=len)
    if len(best) < 100:
        raise RuntimeError(f"only {len(best)} months found in the index file")
    return {"months": {k: v for k, v in sorted(best.items()) if k >= "2019-01"}}


# ---------- medicine trade ----------

def comtrade(name, **q):
    """One request to UN Comtrade's free public service (no key, up to 500 rows)."""
    base = {"cmdCode": 30, "partner2Code": 0, "customsCode": "C00", "motCode": 0, "maxRecords": 500}
    got = get_json(COMTRADE + "public/v1/preview/C/A/HS?" + urllib.parse.urlencode({**base, **q}), name, min_gap=5)
    if got.get("error"):
        raise RuntimeError(f"UN Comtrade: {got['error']}")
    return got["data"]


def latest_full_year(totals):
    """The newest year for which nearly all the big sellers have reported."""
    years = sorted(totals)
    for y, before in zip(reversed(years), reversed(years[:-1])):
        big = sorted(totals[before], key=totals[before].get, reverse=True)[:25]
        if sum(c in totals[y] for c in big) >= 24:
            return y
    return years[0]


def medicine_trade(sold, bought, to, came, codes):
    """sold and bought: {year: {country: dollars}} as each country reported them.
    to and came: {country: {partner: dollars}} for the last year. Out: million dollars."""
    years = sorted(sold)
    m = lambda v: round(v / 1e6, 1)  # noqa: E731
    out = {}
    for iso in sorted({k for y in years for k in (*sold[y], *bought[y])}):
        if iso in codes:
            out[iso] = {"x": [m(sold[y].get(iso, 0)) for y in years], "m": [m(bought[y].get(iso, 0)) for y in years], "to": [], "from": []}
    flows = []
    for side, table in (("to", to), ("from", came)):
        for iso, partners in table.items():
            rows = sorted(((p, m(v)) for p, v in partners.items() if p in codes and p != iso), key=lambda t: -t[1])
            if iso in out:
                out[iso][side] = [[p, v] for p, v in rows[:8] if v > 0]
            if side == "to":
                flows += [[iso, p, round(v)] for p, v in rows]
    # Growth compares only the countries that reported in both years.
    both = set(sold[years[0]]) & set(sold[years[-1]])
    then, now = (sum(sold[y][c] for c in both) for y in (years[0], years[-1]))
    return {"years": years, "world": [round(sum(sold[y].values()) / 1e6) for y in years], "growth": change(now, then),
            "countries": out, "flows": sorted(flows, key=lambda f: -f[2])[:70]}


def medicines(codes):
    def make(_old):
        names = {}
        for file, code, iso in (("Reporters", "reporterCode", "reporterCodeIsoAlpha3"), ("partnerAreas", "PartnerCode", "PartnerCodeIsoAlpha3")):
            for r in get_json(f"{COMTRADE}files/v1/app/reference/{file}.json", f"{file}.json")["results"]:
                names.setdefault(r[code], r[iso])
        names[490] = "TWN"  # listed by the UN as "Other Asia, not elsewhere specified"
        this = date.today().year
        got = {f: {y: {names[r["reporterCode"]]: r["primaryValue"] for r in comtrade("medicines.json", period=y, flowCode=f, partnerCode=0) if r["reporterCode"] in names} for y in range(this - 4, this)} for f in "XM"}
        last = latest_full_year(got["X"])
        years = range(last - 2, last + 1)
        sold, bought = ({y: got[f][y] for y in years if y in got[f]} for f in "XM")
        back = {v: k for k, v in names.items()}
        back.update({names[r["reporterCode"]]: r["reporterCode"] for r in comtrade("medicines.json", period=last, flowCode="X", partnerCode=0) if r["reporterCode"] in names})
        partners = {}
        for f, table in (("X", sold), ("M", bought)):
            top = sorted(table[last], key=table[last].get, reverse=True)[:40]
            partners[f] = {c: {names[r["partnerCode"]]: r["primaryValue"] for r in comtrade("medicines.json", period=last, flowCode=f, reporterCode=back[c]) if r["partnerCode"] in names and r["partnerCode"] != 0} for c in top}
        return medicine_trade(sold, bought, partners["X"], partners["M"], codes)
    return make


# ---------- companies ----------

def quarters(facts):
    """Sales or profit for each quarter from a company's filings.
    facts: rows with start, end, val, form, filed. The last quarter of a
    financial year is not filed on its own, so it is the year minus nine months.
    Returns {end: (start, value)}."""
    best = {}
    for f in sorted(facts, key=lambda f: f["filed"]):  # a later filing corrects an earlier one
        if f.get("start") and f["form"].startswith(("10-Q", "10-K")):
            best[(f["start"], f["end"])] = f["val"]
    days = lambda s, e: (day(e) - day(s)).days + 1  # noqa: E731
    out = {}
    for (s, e), v in best.items():
        if 80 <= days(s, e) <= 100:
            out[e] = (s, v)
    for (s, e), v in best.items():
        if 350 <= days(s, e) <= 380 and e not in out:
            nine = [(e2, v2) for (s2, e2), v2 in best.items() if s2 == s and 255 <= days(s2, e2) <= 290]
            if nine:
                e2, v2 = max(nine)
                out[e] = (str(day(e2) + timedelta(days=1)), v - v2)
    return out


def chain(q, n=9):
    """The latest quarters, newest first, without overlaps (a company that moves
    its financial year files the same months twice)."""
    ends = sorted(q, reverse=True)
    out = ends[:1]
    for e in ends[1:]:
        gap = (day(out[-1]) - day(e)).days
        if gap < 80:
            continue
        if gap > 125 or len(out) == n:
            break
        out.append(e)
    return out


def year_before(q, end):
    return next((e for e in q if 357 <= (day(end) - day(e)).days <= 373), None)


def pick(facts, tags):
    rows = {t: facts[t]["units"]["USD"] for t in tags if t in facts and "USD" in facts[t]["units"]}
    return {t: q for t, r in rows.items() if (q := quarters(r))}


def company(facts):
    """Latest quarter, the same quarter a year before, and the run-up."""
    rev = pick(facts, REVENUE)
    if not rev:
        raise RuntimeError("no quarterly sales found")
    end = max(max(q) for q in rev.values())
    main = max((q for q in rev.values() if end in q), key=lambda q: q[end][1])  # total sales, not one part of them
    merged = {**{e: v for q in sorted(rev.values(), key=lambda q: end in q) for e, v in q.items()}, **main}
    ago = year_before(main, end) or year_before(merged, end)
    m = lambda v: None if v is None else round(v / 1e6, 1)  # noqa: E731

    def also(tags):
        q = next((q for q in pick(facts, tags).values() if end in q), None)
        return m(q[end][1]) if q else None

    sales, before = merged[end][1], merged[ago][1] if ago else None
    return {
        "start": merged[end][0], "end": end, "sales": m(sales), "ago": m(before), "change": change(sales, before),
        "profit": also(PROFIT), "research": also(RESEARCH),
        "run": [[e, m(merged[e][1])] for e in reversed(chain(merged))],
    }


def unpacked(path):
    raw = path.read_bytes()
    return gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw


def filings(rows):
    def make(old):
        out = dict((old or {}).get("companies", {}))
        failed, in_a_row = [], 0
        with tempfile.TemporaryDirectory() as tmp:
            for r in rows:
                try:
                    path = download(SEC_FACTS.format(int(r["cik"])), name=f"{r['cik']}.json", folder=tmp, headers=SEC_AGENT, min_gap=0.5)
                    out[r["cik"]] = company(json.loads(unpacked(path))["facts"]["us-gaap"])
                    path.unlink()
                    in_a_row = 0
                except Exception as exc:
                    failed.append(f"{r['name']} ({type(exc).__name__}: {str(exc)[:60]})")
                    in_a_row += 1
                    if in_a_row == 3:  # the site is down or refusing: do not keep asking
                        break
        if failed:
            print("  not read:", "; ".join(failed))
        if len(failed) == len(rows) or not out or in_a_row == 3:
            raise RuntimeError(f"no filings could be read: {failed[0]}")
        return {"companies": out}
    return make


def rates(_old):
    since = date.today() - timedelta(days=500)
    q = {"fields": "country_currency_desc,exchange_rate,record_date", "sort": "-record_date", "page[size]": 200,
         "filter": f"country_currency_desc:in:({','.join(CURRENCY.values())}),record_date:gte:{since}"}
    got = get_json(TREASURY + urllib.parse.urlencode(q, safe=":(),"), "rates.json")["data"]
    back = {v: k for k, v in CURRENCY.items()}
    out = {}
    for r in got:
        out.setdefault(back[r["country_currency_desc"]], {})[r["record_date"]] = float(r["exchange_rate"])
    missing = set(CURRENCY) - set(out)
    if missing:
        raise RuntimeError(f"no rate for {', '.join(sorted(missing))}")
    return {"rates": out}


def in_dollars(value, currency, end, table):
    """At the US Treasury's rate for the end of that quarter."""
    if value is None or currency == "USD":
        return value
    r = (table or {}).get(currency, {}).get(end)
    return None if not r else round(value / r, 1)


def read_seed(name):
    lines = (SEEDS / "trade" / name).read_text().splitlines()
    return list(csv.DictReader(line for line in lines if not line.startswith("#")))


def companies(filed, table):
    """All companies in one list, in million US dollars."""
    results = {r["id"]: r for r in read_seed("results.csv")}
    num = lambda t: float(t) if t else None  # noqa: E731
    out = []
    for c in read_seed("companies.csv"):
        row = {k: c[k] for k in ("id", "name", "group", "city", "country")}
        row["at"] = [float(c["lon"]), float(c["lat"])]
        if c["cik"]:
            got = (filed or {}).get(c["cik"])
            if not got:
                continue
            row.update(got, currency="USD", usd=got["sales"], link=f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={int(c['cik']):010d}&type=10-Q", source="SEC filing")
        else:
            r = results[c["id"]]
            sales, ago = num(r["sales"]), num(r["ago"])
            row.update(start=r["start"], end=r["end"], sales=sales, ago=ago, change=change(sales, ago), profit=num(r["profit"]), research=None, run=[],
                       currency=r["currency"], usd=in_dollars(sales, r["currency"], r["end"], table), link=r["link"], source=r["source"])
        out.append(row)
    return sorted(out, key=lambda r: -(r["usd"] or 0))


# ---------- logistics ----------

def bank_rows(rows, codes, oldest=2014):
    return {r["countryiso3code"]: [round(r["value"], 2), int(r["date"])] for r in rows if r["countryiso3code"] in codes and r["value"] is not None and int(r["date"]) >= oldest}


def logistics(codes):
    def make(_old):
        return {"measures": {k: bank_rows(get_json(WORLD_BANK.format(i), f"{k}.json")[1], codes) for k, i in MEASURES.items()}}
    return make


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true")
    ap.add_argument("--offline", action="store_true")
    args = ap.parse_args()
    out = OUT / "trade"
    out.mkdir(parents=True, exist_ok=True)
    codes = {f["properties"]["id"] for f in json.loads((ROOT / "public" / "basemap" / "world-trade.json").read_text())["features"]}

    ships = keep("shipping", args, shipping)
    gauge = keep("pressure", args, pressure)
    meds = keep("medicines", args, medicines(codes), max_age=30)
    filed = keep("filings", args, filings([c for c in read_seed("companies.csv") if c["cik"]]))
    table = keep("rates", args, rates)
    bank = keep("logistics", args, logistics(codes))
    firms = companies((filed or {}).get("companies"), (table or {}).get("rates"))

    ways = None
    if meds and ships:
        try:
            import routes
            ways = routes.build(meds, ships, json.loads((ROOT / "public" / "basemap" / "world-trade.json").read_text())["features"])
            note("routes", True, f"{len(ways['routes'])} flows, {ways['known'] / ways['world']:.0%} of the trade")
        except Exception as exc:  # the site then draws straight lines
            note("routes", False, f"{type(exc).__name__}: {exc}")

    made = {
        "shipping": ships and {**ships, "pressure": gauge and gauge["months"]},
        "medicines": meds,
        "companies": firms and {"fetched": (filed or {}).get("fetched") or time.strftime("%Y-%m-%d"), "companies": firms},
        "logistics": bank,
        "routes": ways,
    }
    for name, data in made.items():
        path = out / f"{name}.json"
        path.unlink(missing_ok=True)
        if data:
            path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
            print(f"{path.name}: {path.stat().st_size // 1024} KB")
    ready = [k for k, v in made.items() if v]
    (out / "meta.json").write_text(json.dumps({"built": time.strftime("%Y-%m-%d"), "ready": ready, "sources": status}, indent=1))
    print("World trade sections:", ", ".join(ready) or "none")


if __name__ == "__main__":
    main()
