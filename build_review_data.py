#!/usr/bin/env python3
"""Build the Guided Stock Review data files (review-data/) from the
site's own published data files.

WHAT IT DOES
------------
Emits, for every covered ticker, review-data/<TICKER>.json holding the
per-stock block the Guided Stock Review renders (the exact shape of the
settled mock's gsrData stocks entry), plus review-data/shared.json with
the shared market block, Bitcoin price and the covered-ticker list.
The Finance page loads these files only when a visitor opens the
review — never at page load.

SOURCES — published files only; nothing is fetched, nothing invented.
A value with no published source is null / can't-determine, never a
guess:
  finance-chart-daily.json  prices, indicator buy/sell days, sector
                            funds, SPX/VIX/BTC series
  finance-data.json         fundamentals + scoreboard block (the 22
                            names it covers; every other name's
                            valuation/checklist fundamentals are
                            can't-determine)
  committee-holdings.json   Investor Committee holders + cost bases
  grades-history.json       committee grades (the names it covers)
  politicians-trades.json   members' disclosed trades
  insiders.json             Form 4 open-market trades
  finance.html              the per-stock About sheet's Sector line
                            (the page's own published sector label)

CONSTRUCTION — the mock's own build (guided-review-rev build_data.py),
generalised from its Dec 4, 2026 cutoff to the current data-through
date, plus the market block from the vix-market build:
  * indicator hist: every 10th daily bar, capped at the last 503
    points, the final bar appended when sampling skips it.
  * insiders window: the 365 days ending at the data-through date.
  * sector stats: Wilder RSI(14), 200-day mean, rank across the 11
    sector funds, computed on the funds' published closes.
  * checklist rows: the live checklist's own formulas and bars
    (price / filings EPS for P/E, EBIT / invested capital for ROIC,
    and so on), row for row as in the mock.

FAILURE BEHAVIOUR — a ticker that fails to build keeps its previous
published file (nothing is written for it) and the run exits non-zero
so the failure is loud; the workflow step is continue-on-error, so a
review-data failure never blocks the market-data pipeline and
yesterday's verified review data stays live.
"""
import bisect
import json
import os
import re
import statistics
import sys
from datetime import date, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
DAY0 = date(1970, 1, 1)


def daynum(d):
    return (d - DAY0).days


def iso_of_day(n):
    return (DAY0 + timedelta(days=n)).isoformat()


# The futures strip's sixteen instruments plus Bitcoin: the picker's
# "All stocks" catalogue minus these is the covered universe
# (finance.html BAND_DD + the BTC exclusion in allStockKeys()).
BAND_KEYS = {"SPX", "IXIC", "DOW", "RUT", "VIX", "TNX", "DOLLAR",
             "EURO", "GOLD", "SILVER", "COPPER", "OIL", "BRENT",
             "NATGAS", "CORN", "WHEAT", "BTC"}

# Sector label (finance.html About sheets) -> sector fund, as in the
# original Guided Stock Review extraction (guided-stock-review
# gate/extract.py FUND_FOR_SECTOR; "Healthcare" is the About sheets'
# spelling of the Health Care sector).
FUND_FOR_SECTOR = {"Technology": "XLK", "Financials": "XLF",
                   "Health Care": "XLV", "Healthcare": "XLV",
                   "Energy": "XLE", "Consumer Discretionary": "XLY",
                   "Consumer Staples": "XLP", "Industrials": "XLI",
                   "Materials": "XLB", "Utilities": "XLU",
                   "Real Estate": "XLRE",
                   "Communication Services": "XLC"}

# Display names come from grades-history.json's own investors map
# (the published record); the lists only fix the order and split.
FORMULA_KEYS = ["druckenmiller", "buffett", "tepper", "alden",
                "oshaughnessy", "baker", "lynch", "graham"]
JUDGE_KEYS = ["andreessen", "aschenbrenner", "dalio", "ives",
              "klarman", "lavish", "marks", "sacks", "simons",
              "thiel", "visser"]

GENERATED_FROM = ("johnny-oneal.com published files "
                  "(finance-chart-daily.json, finance-data.json, "
                  "committee-holdings.json, grades-history.json, "
                  "politicians-trades.json, insiders.json), "
                  "recomputed for this mock")


def money(v):
    if v >= 1e12:
        return f"${v/1e12:.2f}T"
    if v >= 1e9:
        return f"${v/1e9:.2f}B"
    if v >= 1e6:
        return f"${v/1e6:.1f}M"
    return f"${v:,.0f}"


def rsi14(cs):
    g = l = 0.0
    for i in range(1, 15):
        d = cs[i] - cs[i - 1]
        g += max(d, 0)
        l += max(-d, 0)
    ag, al = g / 14, l / 14
    for i in range(15, len(cs)):
        d = cs[i] - cs[i - 1]
        ag = (ag * 13 + max(d, 0)) / 14
        al = (al * 13 + max(-d, 0)) / 14
    return 100.0 if al == 0 else 100 - 100 / (1 + ag / al)


def load_about_sectors(repo):
    """Ticker -> 'Sector · Industry' label, parsed from the published
    finance.html About sheets (the page's own sector record)."""
    with open(os.path.join(repo, "finance.html")) as fh:
        html = fh.read()
    i = html.index("var ABOUT = {")
    j = html.index("\n        };", i)
    block = html[i:j]
    out = {}
    for m in re.finditer(
            r'\n            ([A-Z0-9.]+): \{.*?\[\"Sector\", \"([^\"]+)\"\]',
            block, re.S):
        out[m.group(1)] = m.group(2)
    return out


NULL_SCOREBOARD = {"eps_ttm": None, "enterprise_value": None,
                   "book_value_per_share": None,
                   "net_working_capital_gb": None, "net_fixed_assets": None,
                   "ebit_ttm": None, "total_debt": None, "cash": None,
                   "ebitda_ttm": None, "fcf_ttm": None,
                   "net_income_ttm": None, "gross_profit_ttm": None,
                   "revenue_ttm": None, "piotroski_score": None,
                   "net_income_history": [], "shares_outstanding": None,
                   "diluted_shares_ttm": None}


def main():
    args = sys.argv[1:]
    repo = HERE
    out_dir = os.path.join(HERE, "review-data")
    through = None
    extra = []
    i = 0
    while i < len(args):
        a = args[i]
        if a == "--source-dir":
            repo = args[i + 1]; i += 2
        elif a == "--out-dir":
            out_dir = args[i + 1]; i += 2
        elif a == "--through":
            through = args[i + 1]; i += 2
        elif a == "--extra":
            extra.append(args[i + 1]); i += 2
        else:
            raise SystemExit("unknown arg: %s" % a)

    def load(f):
        with open(os.path.join(repo, f)) as fh:
            return json.load(fh)

    cd = load("finance-chart-daily.json")
    fd = load("finance-data.json")
    ch = load("committee-holdings.json")
    pt = load("politicians-trades.json")
    ins = load("insiders.json")
    gh = load("grades-history.json")
    about_sector = load_about_sectors(repo)

    series = cd["series"]
    if through is None:
        through = cd["through"]
    CUT = date.fromisoformat(through)
    CUT_S = through
    CUT_INT = int(through.replace("-", ""))
    fd_by_ticker = {s["ticker"]: s for s in fd["stocks"]}

    def bars_of(t):
        return sorted((b[0], b[4]) for b in series[t]["bars"]
                      if b[0] <= CUT_S)

    def close_on(t, iso):
        if t not in series:
            return None
        arr = bars_of(t)
        dates = [d for d, _ in arr]
        k = bisect.bisect_right(dates, iso) - 1
        return arr[k][1] if k >= 0 else None

    # ---------- sectors (computed at the data-through date) ----------
    sec = cd["sectors"]
    sec_stats = {}
    for f, arr in sec["funds"].items():
        rows = [r for r in arr if r[0] <= CUT_INT]
        cs = [r[1] for r in rows]
        sma = sum(cs[-200:]) / 200
        sec_stats[f] = {"close": cs[-1], "sma200": sma,
                        "vs200": (cs[-1] / sma - 1) * 100,
                        "rsi": rsi14(cs), "last_date": str(rows[-1][0])}
    rsi_rank = {f: 1 + sum(1 for o in sec_stats.values()
                           if o["rsi"] > v["rsi"])
                for f, v in sec_stats.items()}
    pe_median = statistics.median(sec["pe"].values())
    n_sectors = len(sec["funds"])

    # ---------- market block (SPX trend/RSI + VIX) ----------
    spx = bars_of("SPX")
    spx_cs = [c for _, c in spx]
    spx_sma = sum(spx_cs[-200:]) / 200
    vix_bars = bars_of("VIX")
    market = {"label": "S&P 500", "symbol": "SPX",
              "last_close": round(spx_cs[-1], 2),
              "sma200": round(spx_sma, 2),
              "last_date": spx[-1][0].replace("-", ""),
              "vs200_pct": round((spx_cs[-1] / spx_sma - 1) * 100, 2),
              "above200": spx_cs[-1] > spx_sma,
              "rsi": round(rsi14(spx_cs), 1),
              "asof": spx[-1][0],
              "vix": vix_bars[-1][1],
              "vix_asof": vix_bars[-1][0],
              "vix_avg": 20, "vix_soften": 25,
              "vix_hist": [[d, c] for d, c in vix_bars[-60:]]}
    btc_bars = bars_of("BTC")

    # ---------- windows ----------
    WIN_HI = daynum(CUT)               # insiders: the year to the
    WIN_LO = WIN_HI - 364              # data-through date
    CHART_LO = date(CUT.year - 1, CUT.month, CUT.day).isoformat()

    inv_names = {v["id"]: v["name"] for v in ch["investors"]}
    inv_names.update({"tepper": "David Tepper", "dalio": "Ray Dalio",
                      "simons": "Jim Simons", "baker": "Gavin Baker"})
    n_investors = len(gh["investors"])
    gh_names = {k: v["name"] for k, v in gh["investors"].items()}
    FORMULA_NAMES = [(k, gh_names.get(k, k)) for k in FORMULA_KEYS]
    JUDGE_NAMES = [(k, gh_names.get(k, k)) for k in JUDGE_KEYS]

    covered = sorted(t for t in series if t not in BAND_KEYS)
    tickers = covered + [t for t in extra if t not in covered]

    def build_stock(t):
        x = fd_by_ticker.get(t)
        sb = (x or {}).get("scoreboard") or NULL_SCOREBOARD
        if t in series:
            bars = bars_of(t)
            price, price_date = bars[-1][1], bars[-1][0]
            day_pct = round((price / bars[-2][1] - 1) * 100, 2) \
                if len(bars) > 1 else None
            name = series[t].get("name") or (x or {}).get("name")
            closes_d = dict(bars)
        else:
            bars, closes_d = [], {}
            price = price_date = day_pct = None
            name = (x or {}).get("name")

        # ---------- indicator ----------
        buys = [d for d in series.get(t, {}).get("buy", [])
                if d <= CUT_S]
        sells = [d for d in series.get(t, {}).get("sell", [])
                 if d <= CUT_S]
        signals = sorted(
            [{"d": d, "side": "buy", "px": closes_d.get(d)} for d in buys]
            + [{"d": d, "side": "sell", "px": closes_d.get(d)}
               for d in sells],
            key=lambda s: s["d"], reverse=True)
        hist = [[d, c] for d, c in bars[::10]]
        if bars and (not hist or hist[-1][0] != bars[-1][0]):
            hist.append([bars[-1][0], bars[-1][1]])
        hist = hist[-503:]
        indicator = {
            "last_buy": buys[-1] if buys else None,
            "last_buy_px": closes_d.get(buys[-1]) if buys else None,
            "n_buys": len(buys),
            "last_sell": sells[-1] if sells else None,
            "last_sell_px": closes_d.get(sells[-1]) if sells else None,
            "n_sells": len(sells),
            "signals": signals, "hist": hist}

        # ---------- valuation (live-checklist basis) ----------
        eps = sb["eps_ttm"]
        pe = price / eps if (eps and eps > 0 and price is not None) \
            else None
        # FCF per share (display-only: it enters no verdict, tally
        # or stance). Null unless both legs are present and the
        # share count is positive; the multiple and the yield are
        # null unless the cash flow itself is positive - a negative
        # cash flow has no meaningful multiple.
        fcf_ttm_v = sb.get("fcf_ttm")
        dil_sh = sb.get("diluted_shares_ttm")
        fcf_ps = None
        if fcf_ttm_v is not None and dil_sh and dil_sh > 0:
            fcf_ps = round(fcf_ttm_v / dil_sh, 4)
        fcf_ratio = None
        fcf_yield = None
        if fcf_ps is not None and fcf_ps > 0 and price is not None:
            fcf_ratio = round(price / fcf_ps, 2)
            fcf_yield = round(fcf_ps / price * 100.0, 2)
        if x:
            valuation = {"pe": round(pe, 2) if pe else None,
                         "peg": x["peg"], "growth": x["growth"],
                         "roe": x["roe"], "debt": x["debt"],
                         "eps_ttm": eps,
                         "fcf_ps": fcf_ps, "fcf_price_ratio": fcf_ratio,
                         "fcf_yield_pct": fcf_yield,
                         "fundamentals_as_of": x["fundamentals_as_of"]}
        else:
            valuation = {"pe": None, "peg": None, "growth": None,
                         "roe": None, "debt": None, "eps_ttm": None,
                         "fcf_ps": None, "fcf_price_ratio": None,
                         "fcf_yield_pct": None,
                         "fundamentals_as_of": None}

        # ---------- checklist (the live runner's own formulas) ----------
        def row(key, label, rule, value, display, state):
            return {"key": key, "label": label, "rule": rule,
                    "value": value, "display": display, "state": state}

        def cd_row(key, label, rule):
            return row(key, label, rule, None, "Can’t determine", "cd")

        shares = sb["shares_outstanding"]
        mcap = price * shares if (shares and price is not None) else None
        ck = []
        if mcap is None:
            ck.append(cd_row("mcap", "Market cap", "$1B or more"))
        else:
            ck.append(row("mcap", "Market cap", "$1B or more", mcap,
                          money(mcap),
                          "pass" if mcap >= 1e9 else "fail"))
        if price is None:
            ck.append(cd_row("price", "Price", "$10 or more"))
        else:
            ck.append(row("price", "Price", "$10 or more", price,
                          f"${price:.2f}",
                          "pass" if price >= 10 else "fail"))
        avg_vol = x["avg_volume"] if x else None
        if avg_vol is None:
            ck.append(cd_row("volume", "Average volume",
                             "500,000 shares or more"))
        else:
            ck.append(row("volume", "Average volume",
                          "500,000 shares or more", avg_vol,
                          f"{avg_vol:,}",
                          "pass" if avg_vol >= 500000 else "fail"))
        ey = sb["ebit_ttm"] / sb["enterprise_value"] * 100 \
            if sb["enterprise_value"] \
            and sb["ebit_ttm"] is not None else None
        if ey is None:
            ck.append(cd_row("ey", "Earnings yield (EBIT ÷ EV)",
                             "8% or more"))
        else:
            ck.append(row("ey", "Earnings yield (EBIT ÷ EV)",
                          "8% or more", ey, f"{ey:.1f}%",
                          "pass" if ey >= 8 else "fail"))
        if eps is None:
            ck.append(cd_row("pe", "P/E", "20 or less"))
        elif eps <= 0:
            ck.append(row("pe", "P/E", "20 or less", None,
                          f"No P/E — lost ${abs(eps):.2f} a share",
                          "fail"))
        else:
            ck.append(row("pe", "P/E", "20 or less", pe, f"{pe:.2f}",
                          "pass" if pe <= 20 else "fail"))
        bvps = sb["book_value_per_share"]
        if bvps is None:
            ck.append(cd_row("pb", "Price / book", "3 or less"))
        elif bvps <= 0:
            ck.append(row("pb", "Price / book", "3 or less", None,
                          "Book value below zero", "fail"))
        else:
            pb = price / bvps
            ck.append(row("pb", "Price / book", "3 or less", pb,
                          f"{pb:.2f}", "pass" if pb <= 3 else "fail"))
        peg = x["peg"] if x else None
        ck.append(row("peg", "PEG (Lynch)", "1 or less", peg,
                      f"{peg:.2f}" if peg is not None
                      else "Can’t determine",
                      "cd" if peg is None
                      else ("pass" if peg <= 1 else "fail")))
        icap = None
        if sb["net_working_capital_gb"] is not None \
                or sb["net_fixed_assets"] is not None:
            icap = (sb["net_working_capital_gb"] or 0) \
                + (sb["net_fixed_assets"] or 0)
        roic = sb["ebit_ttm"] / icap * 100 \
            if icap and sb["ebit_ttm"] is not None else None
        ck.append(row("roic", "Return on invested capital",
                      "15% or more", roic,
                      f"{roic:.1f}%" if roic is not None
                      else "Can’t determine",
                      "cd" if roic is None
                      else ("pass" if roic >= 15 else "fail")))
        roe = x["roe"] if x else None
        ck.append(row("roe", "Return on equity", "15% or more", roe,
                      f"{roe:.1f}%" if roe is not None
                      else "Can’t determine",
                      "cd" if roe is None
                      else ("pass" if roe >= 15 else "fail")))
        debt = x["debt"] if x else None
        ck.append(row("de", "Debt / equity", "0.5 or less", debt,
                      f"{debt:.2f}" if debt is not None
                      else "Can’t determine",
                      "cd" if debt is None
                      else ("pass" if debt <= 0.5 else "fail")))
        if sb["total_debt"] is None or sb["cash"] is None \
                or sb["ebitda_ttm"] is None:
            ck.append(cd_row("nde", "Net debt ÷ EBITDA", "2 or less"))
        else:
            nd = sb["total_debt"] - sb["cash"]
            if sb["ebitda_ttm"] <= 0:
                if nd <= 0:
                    ck.append(row("nde", "Net debt ÷ EBITDA",
                                  "2 or less", 0.0,
                                  "No net debt — cash covers it",
                                  "pass"))
                else:
                    ck.append(row(
                        "nde", "Net debt ÷ EBITDA", "2 or less", None,
                        "Debt, but no cash earnings to measure it "
                        "against", "fail"))
            else:
                v = nd / sb["ebitda_ttm"]
                ck.append(row("nde", "Net debt ÷ EBITDA", "2 or less",
                              v, f"{v:.2f}",
                              "pass" if v <= 2 else "fail"))
        if sb["fcf_ttm"] is None or sb["net_income_ttm"] is None:
            ck.append(cd_row("fcfni", "Free cash flow ÷ net income",
                             "90% or more"))
        elif sb["net_income_ttm"] <= 0:
            ck.append(row("fcfni", "Free cash flow ÷ net income",
                          "90% or more", None,
                          "Can’t determine — the company lost money",
                          "cd"))
        else:
            v = sb["fcf_ttm"] / sb["net_income_ttm"] * 100
            ck.append(row("fcfni", "Free cash flow ÷ net income",
                          "90% or more", v, f"{v:.0f}%",
                          "pass" if v >= 90 else "fail"))
        if sb["gross_profit_ttm"] is None or not sb["revenue_ttm"]:
            ck.append(cd_row("gm", "Gross margin", "40% or more"))
        else:
            v = sb["gross_profit_ttm"] / sb["revenue_ttm"] * 100
            ck.append(row("gm", "Gross margin", "40% or more", v,
                          f"{v:.1f}%", "pass" if v >= 40 else "fail"))
        if sb["fcf_ttm"] is None or mcap is None:
            ck.append(cd_row("fcfy", "Free cash flow yield",
                             "4% or more"))
        else:
            v = sb["fcf_ttm"] / mcap * 100
            ck.append(row("fcfy", "Free cash flow yield", "4% or more",
                          v, f"{v:.1f}%", "pass" if v >= 4 else "fail"))
        fs = sb["piotroski_score"]
        ck.append(row("fscore", "Piotroski F-score", "7 or more", fs,
                      f"{fs} of 9" if fs is not None
                      else "Can’t determine",
                      "cd" if fs is None
                      else ("pass" if fs >= 7 else "fail")))
        nih = sb["net_income_history"] or []
        if len(nih) < 5:
            ck.append(cd_row("earn5", "Earnings positive, last 5 years",
                             "Every year"))
        else:
            last5 = nih[-5:]
            loss = [e for e in last5 if not e[1] > 0]
            ck.append(row("earn5", "Earnings positive, last 5 years",
                          "Every year", 5 - len(loss),
                          "Yes — every year" if not loss
                          else f"No — lost money in {str(loss[0][0])[:4]}",
                          "fail" if loss else "pass"))
        checklist = {"step0": ck[:3], "step1": ck[3:],
                     "peg_reason": (
                         "The company lost money over the last year — "
                         "earnings per share were "
                         f"−${abs(eps):.2f} — so there is no earnings "
                         "growth rate for PEG to divide by."
                         if (peg is None and eps is not None
                             and eps <= 0) else None)}

        # ---------- committee ----------
        grows = [r for r in ch["rows"] if r.get("ticker") == t]
        holders = []
        for r in sorted(grows,
                        key=lambda r: -((price / r["basis"] - 1)
                                        if r.get("basis") and price
                                        else 0)):
            holders.append({
                "name": inv_names.get(r["inv"], r["inv"]),
                "entry_q": r["entry_q"], "basis": r["basis"],
                "basis_kind": r.get("basis_kind"),
                "shares": r["shares"],
                "gain_pct": round((price / r["basis"] - 1) * 100, 1)
                if r.get("basis") and price else None})
        buy_scale = None
        if holders and all(h["basis"] for h in holders):
            bs = sorted(h["basis"] for h in holders)
            buy_scale = {"lo": bs[0], "hi": bs[-1],
                         "avg": round(sum(bs) / len(bs), 2),
                         "median": round(statistics.median(bs), 2),
                         "today": price, "n": len(bs)}
        gs = gh["series"].get(t)
        formula, judgment, pass_n, graded_n = [], [], 0, 0
        score_pct, comm_asof = None, None
        if gs:
            wk = gs["weeks"]
            past = [k for k, w in enumerate(wk) if w <= CUT_S]
            if past:
                wi = past[-1]
                score_pct = gs["combined"][wi]
                comm_asof = wk[wi]
                for kid, nm in FORMULA_NAMES:
                    v = (gs["formula"].get(kid) or [None] * (wi + 1))[wi]
                    if v is None:
                        formula.append({"name": nm, "passed": None,
                                        "tested": None})
                    else:
                        formula.append({"name": nm, "passed": v[0],
                                        "tested": v[1]})
                        graded_n += 1
                        if v[0] == v[1] and v[1] > 0:
                            pass_n += 1
                for kid, nm in JUDGE_NAMES:
                    ent = [e for e in gs["judgment"].get(kid, [])
                           if e[0] <= CUT_S]
                    if not ent:
                        judgment.append({"name": nm, "passed": None,
                                         "tested": None, "date": None})
                        continue
                    e = ent[-1]
                    judgment.append({"name": nm, "passed": e[1],
                                     "tested": e[2], "date": e[0]})
                    graded_n += 1
                    if e[3] == 1:
                        pass_n += 1
        if not gs or comm_asof is None:
            formula = [{"name": nm, "passed": None, "tested": None}
                       for _, nm in FORMULA_NAMES]
            judgment = [{"name": nm, "passed": None, "tested": None,
                         "date": None} for _, nm in JUDGE_NAMES]
        committee = {"score_pct": score_pct, "as_of": comm_asof,
                     "holders": holders, "buy_scale": buy_scale,
                     "formula": formula, "judgment": judgment,
                     "pass_n": pass_n, "graded_n": graded_n,
                     "n_investors": n_investors}

        # ---------- politicians ----------
        prows = [r for r in pt["rows"]
                 if r[1] == t and r[7] <= WIN_HI]

        def pol_agg(rs):
            if not rs:
                return None
            ps = [close_on(t, iso_of_day(r[7])) for r in rs]
            vols = [(r[5] + r[6]) / 2 if r[6] else r[5] for r in rs]
            priced = [p for p in ps if p is not None]
            if not priced:
                # Trades on record but no published price series to
                # price them against: counts and disclosed volumes
                # stand; every price-derived figure is null.
                return {"n": len(rs), "lo": None, "hi": None,
                        "avg": None, "median": None,
                        "vol": sum(vols), "shares_est": None}
            sh_est = sum(v / p for v, p in zip(vols, ps) if p)
            return {"n": len(rs),
                    "lo": round(min(priced), 2),
                    "hi": round(max(priced), 2),
                    "avg": round(sum(priced) / len(priced), 2),
                    "median": round(statistics.median(priced), 2),
                    "vol": sum(vols), "shares_est": round(sh_est)}

        pbuys = [r for r in prows if r[2] == 0]
        psells = [r for r in prows if r[2] == 1]
        latest = [{"member": pt["members"][r[0]][0],
                   "side": "Buy" if r[2] == 0 else "Sell",
                   "low": r[5], "high": r[6],
                   "traded": iso_of_day(r[7]),
                   "filed": iso_of_day(r[8]),
                   "px": close_on(t, iso_of_day(r[7]))}
                  for r in sorted(prows, key=lambda r: -r[7])[:3]]
        top3_same = latest[0]["member"] \
            if len(latest) == 3 \
            and len({l["member"] for l in latest}) == 1 else None
        politicians = {"n_buys": len(pbuys), "n_sells": len(psells),
                       "n_members": len({r[0] for r in prows}),
                       "window_from": pt["windowFrom"],
                       "as_of": pt["asOf"], "latest": latest,
                       "buys": pol_agg(pbuys), "sells": pol_agg(psells),
                       "top3_same_member": top3_same, "today": price}

        # ---------- insiders ----------
        irows = [r for r in ins["tickers"].get(t, [])
                 if WIN_LO <= r[0] <= WIN_HI]

        def ins_agg(rs):
            if not rs:
                return None
            sh = sum(r[2] for r in rs)
            return {"n": len(rs), "shares": sh,
                    "lo": round(min(r[3] for r in rs), 2),
                    "hi": round(max(r[3] for r in rs), 2),
                    "avg": round(sum(r[2] * r[3] for r in rs) / sh, 2),
                    "median": round(statistics.median(
                        [r[3] for r in rs]), 2)}

        ibuys = [r for r in irows if r[1] == 0]
        isells = [r for r in irows if r[1] == 1]
        by_day = {}
        for r in irows:
            by_day.setdefault(r[0], []).append(r)
        recent_days = []
        for d in sorted(by_day, reverse=True)[:3]:
            rs = by_day[d]
            people = sorted({r[4] for r in rs})
            names = [{"name": r[4], "role": r[5],
                      "side": "Buy" if r[1] == 0 else "Sell",
                      "shares": r[2], "price": r[3]}
                     for r in sorted(rs, key=lambda r: -r[2])[:3]]
            recent_days.append({
                "date": iso_of_day(d), "trades": len(rs),
                "people": people,
                "buy_shares": sum(r[2] for r in rs if r[1] == 0),
                "sell_shares": sum(r[2] for r in rs if r[1] == 1),
                "names": names})
        insiders = {"n_buys": len(ibuys), "n_sells": len(isells),
                    "buy_shares": sum(r[2] for r in ibuys),
                    "sell_shares": sum(r[2] for r in isells),
                    "window_from": iso_of_day(WIN_LO), "as_of": CUT_S,
                    "recent_days": recent_days,
                    "buys": ins_agg(ibuys), "sells": ins_agg(isells),
                    "today": price}

        # ---------- sector ----------
        label = about_sector.get(t)
        fund = FUND_FOR_SECTOR.get(label.split(" ·")[0]) if label \
            else None
        if fund and fund in sec_stats:
            ss = sec_stats[fund]
            sector = {"label": label, "fund": fund,
                      "last_close": round(ss["close"], 2),
                      "sma200": round(ss["sma200"], 2),
                      "last_date": ss["last_date"],
                      "vs200_pct": round(ss["vs200"], 1),
                      "above200": ss["vs200"] > 0,
                      "rsi": round(ss["rsi"], 1),
                      "rsi_rank": rsi_rank[fund],
                      "n_sectors": n_sectors,
                      "pe": sec["pe"].get(fund),
                      "pe_median": pe_median,
                      "pe_asof": sec.get("pe_asof")}
        else:
            sector = {"label": label, "fund": fund,
                      "last_close": None, "sma200": None,
                      "last_date": None, "vs200_pct": None,
                      "above200": None, "rsi": None, "rsi_rank": None,
                      "n_sectors": n_sectors, "pe": None,
                      "pe_median": pe_median,
                      "pe_asof": sec.get("pe_asof")}

        # ---------- page chart ----------
        chart = {"closes": [[d, c] for d, c in bars if d >= CHART_LO],
                 "buys": [d for d in buys if d >= CHART_LO],
                 "sells": [d for d in sells if d >= CHART_LO],
                 "pol": [{"d": iso_of_day(r[7]), "sell": r[2] == 1}
                         for r in prows
                         if iso_of_day(r[7]) >= CHART_LO],
                 "ins": [{"d": iso_of_day(r[0]), "sell": r[1] == 1}
                         for r in irows
                         if iso_of_day(r[0]) >= CHART_LO]}

        return {"ticker": t, "name": name, "price": price,
                "price_date": price_date, "day_pct": day_pct,
                "indicator": indicator, "valuation": valuation,
                "checklist": checklist, "committee": committee,
                "politicians": politicians, "insiders": insiders,
                "sector": sector, "chart": chart}

    os.makedirs(out_dir, exist_ok=True)
    shared = {"generated_from": GENERATED_FROM,
              "data_through": CUT_S, "sectors_asof": CUT_S,
              "market": market,
              "btc_price": btc_bars[-1][1], "btc_date": btc_bars[-1][0],
              "tickers": covered}
    with open(os.path.join(out_dir, "shared.json"), "w") as fh:
        json.dump(shared, fh, separators=(",", ":"))

    failures = []
    for t in tickers:
        try:
            stock = build_stock(t)
        except Exception as e:  # keep the previous file; fail loud
            failures.append((t, repr(e)))
            print("FAILED %s: %r" % (t, e), file=sys.stderr)
            continue
        with open(os.path.join(out_dir, "%s.json" % t), "w") as fh:
            json.dump(stock, fh, separators=(",", ":"))
    print("review-data: %d tickers written (%d covered), through %s; "
          "%d failures" % (len(tickers) - len(failures), len(covered),
                           CUT_S, len(failures)))
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
