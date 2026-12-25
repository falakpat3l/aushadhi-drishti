"""Offline checks for the World trade data step, on small real samples."""
import sys
import unittest
from datetime import date, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import trade  # noqa: E402


def facts(text):
    """'start end value(million) form filed; ...' as printed from SEC data."""
    rows = []
    for r in text.split(";"):
        s, e, v, form, filed = r.split()
        rows.append({"start": s, "end": e, "val": float(v) * 1e6, "form": form, "filed": filed})
    return rows


FEDEX = """2024-06-01 2025-05-31 87926 10-K 2025-07-21; 2025-06-01 2025-06-30 6462 10-Q 2026-10-28; 2025-06-01 2025-08-31 22244 10-Q 2025-09-18;
2025-06-01 2025-09-30 26894 10-Q 2026-10-28; 2025-07-01 2025-09-30 20432 10-Q 2026-10-28; 2025-06-01 2025-11-30 45713 10-Q 2025-12-18;
2025-09-01 2025-11-30 23469 10-Q 2025-12-18; 2025-06-01 2026-02-28 69713 10-Q 2026-03-19; 2025-12-01 2026-02-28 24000 10-Q 2026-03-19;
2025-06-01 2026-05-31 94720 10-K 2026-07-20; 2026-06-01 2026-06-30 7787 10-Q 2026-10-28; 2026-06-01 2026-09-30 30642 10-Q 2026-10-28; 2026-07-01 2026-09-30 22855 10-Q 2026-10-28"""
MERCK = """2025-01-01 2025-06-30 31335 10-Q 2025-08-05; 2025-04-01 2025-06-30 15806 10-Q 2025-08-05; 2025-01-01 2025-09-30 48611 10-Q 2025-11-05;
2025-07-01 2025-09-30 17276 10-Q 2025-11-05; 2025-01-01 2025-12-31 65011 10-K 2026-02-24; 2026-01-01 2026-03-31 16286 10-Q 2026-05-04;
2026-04-01 2026-06-30 16607 10-Q 2026-08-07; 2026-07-01 2026-09-30 18085 10-Q 2026-11-04"""


class Companies(unittest.TestCase):
    def test_last_quarter_is_year_minus_nine_months(self):
        got = trade.company({"Revenues": {"units": {"USD": facts(MERCK)}}})
        self.assertEqual((got["sales"], got["ago"], got["change"]), (18085.0, 17276.0, 4.7))
        self.assertEqual([v for _, v in got["run"]], [15806.0, 17276.0, 16400.0, 16286.0, 16607.0, 18085.0])

    def test_company_that_moved_its_financial_year(self):
        got = trade.company({"Revenues": {"units": {"USD": facts(FEDEX)}}})
        self.assertEqual((got["start"], got["sales"], got["ago"], got["change"]), ("2026-07-01", 22855.0, 20432.0, 11.9))
        ends = [e for e, _ in got["run"]]
        self.assertEqual(ends, ["2025-08-31", "2025-11-30", "2026-02-28", "2026-05-31", "2026-09-30"])
        self.assertEqual(dict(got["run"])["2026-05-31"], 25007.0)

    def test_total_sales_win_over_one_part_of_them(self):
        part = facts("2026-07-01 2026-09-30 3734 10-Q 2026-11-05; 2025-07-01 2025-09-30 3740 10-Q 2025-11-05")
        whole = facts("2026-07-01 2026-09-30 3750 10-Q 2026-11-05; 2025-07-01 2025-09-30 3760 10-Q 2025-11-05")
        got = trade.company({"RevenueFromContractWithCustomerExcludingAssessedTax": {"units": {"USD": part}}, "Revenues": {"units": {"USD": whole}}})
        self.assertEqual((got["sales"], got["ago"]), (3750.0, 3760.0))

    def test_seed_files_are_complete(self):
        firms = trade.read_seed("companies.csv")
        results = {r["id"]: r for r in trade.read_seed("results.csv")}
        for c in firms:
            self.assertIn(c["group"], ("maker", "seller", "mover"))
            self.assertTrue(c["cik"] or c["id"] in results, f"{c['name']} has no source of results")
        for r in results.values():
            self.assertTrue(r["link"].startswith("https://"), r["id"])
            self.assertLess(abs(float(r["sales"]) / float(r["ago"]) - 1), 0.5, r["id"])
        rows = trade.companies({}, {"INR": {"2026-09-30": 90.0}})
        sun = next(r for r in rows if r["id"] == "sun")
        self.assertEqual((sun["usd"], sun["change"]), (1799.9, 11.9))
        self.assertIsNone(next(r for r in rows if r["id"] == "roche")["usd"], "no rate: say nothing rather than guess")


class Shipping(unittest.TestCase):
    def test_passages(self):
        place = {"portid": "chokepoint6", "portname": "Strait of Hormuz", "lat": 26.29, "lon": 56.86, "industry_top1": "Mineral Products"}
        now = {"portid": "chokepoint6", "s_n_total": 3.0, "s_capacity": 77000, **{f"s_{f}": 0.5 for f in trade.SHIP_KINDS}}
        ago = {"portid": "chokepoint6", "s_n_total": 53.3}
        months = [{"portid": "chokepoint6", "year": 2026, "month": m, "s_n_total": v} for m, v in ((11, 3.1), (12, 2.9))]
        got = trade.passages([place], [now], [ago], months, date(2026, 12, 20))
        self.assertEqual((got[0]["ships"], got[0]["change"]), (3.0, -94.4))
        self.assertEqual(got[0]["months"], {"2026-11": 3.1}, "a month still running is left out")

    def test_four_weeks(self):
        self.assertEqual(trade.between(date(2026, 12, 18)), "date BETWEEN DATE '2026-11-21' AND DATE '2026-12-18'")
        self.assertEqual(trade.between(date(2026, 12, 18), back=364), "date BETWEEN DATE '2025-11-22' AND DATE '2025-12-19'")

    def test_pressure_sheet(self):
        rows = [["Date", "GSCPI"], [datetime(2026, 10, 31), 0.52], ["30-Nov-2026", -0.1], ["", ""], ["note", 5]]
        self.assertEqual(trade.pressure_rows(rows), {"2026-10": 0.52, "2026-11": -0.1})


class Medicines(unittest.TestCase):
    def test_trade_table(self):
        sold = {2024: {"IND": 23.0e9, "DEU": 124.9e9, "XXX": 1e9}, 2025: {"IND": 25.8e9, "DEU": 134.1e9}}
        bought = {2024: {"USA": 212.7e9}, 2025: {"USA": 230e9, "IND": 3e9}}
        got = trade.medicine_trade(sold, bought, {"IND": {"USA": 9e9, "W00": 25.8e9}}, {"USA": {"IND": 9.5e9}}, {"IND", "DEU", "USA"})
        self.assertEqual(got["world"], [148900, 159900])
        self.assertEqual(got["growth"], 8.1, "only countries that reported in both years are compared")
        self.assertEqual(got["countries"]["IND"], {"x": [23000.0, 25800.0], "m": [0.0, 3000.0], "to": [["USA", 9000.0]], "from": []})
        self.assertEqual(got["flows"], [["IND", "USA", 9000]])

    def test_newest_year_must_be_nearly_complete(self):
        full = {f"C{i}": 100 - i for i in range(30)}
        part = {k: v for k, v in full.items() if int(k[1:]) > 3}
        self.assertEqual(trade.latest_full_year({2023: full, 2024: full, 2025: part}), 2024)
        self.assertEqual(trade.latest_full_year({2023: full, 2024: full, 2025: full}), 2025)


class Copies(unittest.TestCase):
    def test_checked_copies_have_the_right_shape(self):
        import json
        d = trade.SEEDS / "trade"
        meds = json.loads((d / "medicines.json").read_text())
        self.assertGreater(len(meds["countries"]), 100)
        self.assertGreaterEqual(len(meds["flows"]), 50)
        filed = json.loads((d / "filings.json").read_text())["companies"]
        self.assertEqual({c["cik"] for c in trade.read_seed("companies.csv") if c["cik"]}, set(filed))


if __name__ == "__main__":
    unittest.main()
