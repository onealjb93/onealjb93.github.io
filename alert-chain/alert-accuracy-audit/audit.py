#!/usr/bin/env python3
"""Pre-send ACCURACY AUDIT for the Bitcoin and Finance alert emails.

Johnny's ruling (2026-11-26 12:42): the alert emails must be perfectly
accurate every time — every figure and dot machine-verified against a
recomputation from source data, never trusted because the pipeline
produced it. This script is that verification. It is READ-ONLY: it
fetches the two served files the emails render from, recomputes the
indicators independently from the bars inside those files, and diffs.

    python3 ~/workspace/alert-accuracy-audit/audit.py [--out DIR]

Exit code 0 = PASS, 1 = FAIL (mismatches listed), 2 = the audit itself
could not run (fetch/parse failure — NOT a pass). A verdict JSON is
written next to this script (verdict-latest.json, plus a timestamped
copy in verdicts/) and a human summary goes to stdout.

WHAT IS CHECKED
---------------
Bitcoin side (btc-state.json):
  * Each score part (powerlaw / cost / mayer / mvrv) recomputed from
    the file's own published readings via the fixed-anchor scalings in
    update_btc_state.py's score_parts() — power law by corridor
    position (clip 0-100), production cost by 100*log10(price/cost),
    Mayer linearly (0.5 -> 0, 2.4 -> 100), MVRV Z linearly (0 -> 0,
    7 -> 100) — and diffed against the served parts (tolerance 0.01:
    the parts are published rounded to 2 decimals).
  * The served score value against the mean of the parts (tolerance
    0.011: the builder averages unrounded parts, then rounds).
  * The band from the value (buy <= 7.79, sell >= 92.91) against the
    served band, and the golden/top flags against the band.
  * Price consistency (bounded — see the note in check_btc_price):
    the state price is a build-time Coinbase spot, so it is verified
    as consistent with the finance file's last BTC bar and with a
    live spot fetch, never demanded equal to a daily close.
  * score_series hygiene (strictly increasing dates; last date equal
    to the finance file's through date) and the recomputed buy/sell
    zone day-count, recorded in the verdict.

Finance side (finance-chart-daily.json) — for EVERY series:
  * The buy / sell / score_buys date lists recomputed from the bars
    (+ the P/E array where the series carries one) with the settled
    indicator, transcribed function-for-function from the builder
    (~/workspace/update-market-failure/repo-fetch_chart_data.py —
    the copy taken from the live repo 2026-11-25): Wilder RSI(14),
    trailing-504-bar drawdown, 1,000-bar 200-week average, Lynch PEG
    (growth capped at 25), the main buy door (RSI<=30, VIX>=25,
    drawdown<=-30%, PEG<=1 with the -40% stand-in where PEG is
    undefined; SPX/IXIC at the wider -25% line), the quality door
    (drawdown<=-20%, close below the 200-week average, PEG<=2),
    the 5-day-persistence sell (RSI>70, VIX<15, PEG>=2, close >=
    200-week average x1.50), the 100-point Buy Opportunity Score
    (strong tier >= 85, emitted only where not already a gate buy),
    and the STRC/SATS preferred zone formula (Shallow $99 / Deep
    $95 / Distress $85 entries with their re-arm closes). The VIX
    is aligned point-in-time (last VIX close on or before the
    series' own date) from the file's own VIX series.
    Adopted package (2026-12-11): for every series outside the
    builder's earnings universe (PACKAGE_HOLD_KEYS below), the
    buy doors' VIX leg is >= 30 (not 25) and the sell is the
    triggered X2 rule — arm on the first day of a run of closes
    at or above 2.0x the 200-week average, fire on the first
    close below the prior 10 bars' lowest low, the arm lapsing
    after 63 bars or on a close back under 1.3x. The
    transcription in compute_gate carries both forms exactly as
    the builder does; the earnings universe keeps the settled
    forms described above.
  * Both directions: a listed date that does not satisfy the rules
    and a rule-satisfying date that is not listed are both failures.

THE ONE LABELLED PARTIAL — the 19 earnings-universe stocks
(EARNINGS_KEYS below) carry two adopted rules whose inputs are NOT
in the served file: the B1 good-print buy door and the S4 clean-
print sell veto read point-in-time SEC EDGAR earnings events, and
the R2 rotation veto reads sector-ETF relative-strength regimes
from Yahoo adjusted closes. Those three can only add buys (B1) or
remove whole sell episodes (S4/R2), so for the 19 the audit checks
the directions that remain decidable from the file, exactly:
  * every base-gate buy day MUST be listed (a missing one fails);
  * every listed sell day MUST be a base-gate sell day (an extra
    one fails);
  * listed buys beyond the base gate are reported as B1-attributed
    (dates listed in the verdict, NOT recomputed, NOT failed);
  * base-gate sell episodes absent from the list are reported as
    veto-attributed (episodes listed, NOT recomputed, NOT failed);
  * score_buys are still checked exactly (score days minus the
    final, served buy set).
Every other series — benchmarks, band instruments, preferreds and
all Nasdaq-100 chart-only names — is checked exactly, both
directions, all three dot classes.

Also checked: bar-date hygiene per series, P/E alignment, the
file's through date, and — for every series whose last bar carries
a dot (the names an email can name today) — the email-bound
figures (close, RSI, aligned VIX, drawdown) recomputed and
recorded in the verdict.

A series that carries no P/E array is recomputed on the formula's
own stand-in leg. If such a series' dots ever mismatch, the one
legitimate alternative explanation is the builder's one-run
transient-P/E carry (attach_indicator_signals: previous dots
carried for a single run when a P/E vanishes transiently); the
verdict flags those mismatches with class "no-pe" so diagnosis
checks the builder log / previous file before concluding error.
"""

import bisect
import json
import math
import os
import sys
import time
from collections import deque
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
BTC_URL = "https://johnny-oneal.com/btc-state.json"
FIN_URL = "https://johnny-oneal.com/finance-chart-daily.json"
SPOT_URL = "https://api.coinbase.com/v2/prices/BTC-USD/spot"

# --- the builder's key classes (repo-fetch_chart_data.py, verbatim) ---
BAND_KEYS = {"DOW", "RUT", "TNX", "DOLLAR", "EURO", "SILVER", "COPPER",
             "OIL", "BRENT", "NATGAS", "CORN", "WHEAT"}
PREFERRED_KEYS = {"STRC", "SATS"}
NO_PEG_KEYS = {"SPX", "IXIC", "GOLD", "BTC"} | BAND_KEYS | PREFERRED_KEYS
INDEX_KEYS = {"SPX", "IXIC"}
EARNINGS_KEYS = ["GOOGL", "ASST", "CIFR", "SPCX", "NBIS", "IREN",
                 "AAOI", "NVDA", "AMD", "PLTR", "MU", "TSLA", "MSTR",
                 "TSM", "LLY", "WM", "COST", "JPM", "WMT"]
# The builder's own EARNINGS_KEYS carries three more names than
# the studied 19 above (CNSWF, CRWV, BRK.B). The adopted package
# of 2026-12-11 holds the builder's whole earnings universe at
# the settled gate and sell rule, so compute_gate's rule split
# follows the builder's list; the partial-check treatment in
# check_finance stays with the studied 19, exactly as before.
PACKAGE_HOLD_KEYS = set(EARNINGS_KEYS) | {"CNSWF", "CRWV", "BRK.B"}
PERSIST = 5
SCORE_STRONG = 85

SCORE_BUY, SCORE_SELL = 7.79, 92.91


def fetch_json(url):
    """Fresh, cache-busted fetch with retries (the finance file is
    ~36 MB and a torn read must never be mistaken for data)."""
    import requests
    last = None
    for attempt in range(3):
        try:
            resp = requests.get(
                url, params={"cb": int(time.time()) + attempt},
                headers={"User-Agent": "alert-accuracy-audit (read-only)"},
                timeout=180)
            resp.raise_for_status()
            return resp.json()
        except Exception as exc:
            last = exc
            time.sleep(2)
    raise last


# ------------------------------------------- indicator (transcribed)
# The five helpers and two computations below are transcribed from
# repo-fetch_chart_data.py (the builder copy taken from the live
# repo on 2026-11-25) with identical operation order, so identical
# float inputs give identical outputs. The builder's earn/sector
# branches are the labelled partial described in the docstring.

def _sig_ma200w(closes):
    out = [None] * len(closes)
    total = 0.0
    for i, v in enumerate(closes):
        total += v
        if i >= 1000:
            total -= closes[i - 1000]
        if i >= 999:
            out[i] = total / 1000.0
    return out


def _sig_drawdown(closes):
    out = [None] * len(closes)
    window = deque()
    for i, v in enumerate(closes):
        while window and closes[window[-1]] <= v:
            window.pop()
        window.append(i)
        if window[0] <= i - 504:
            window.popleft()
        out[i] = v / closes[window[0]] - 1.0
    return out


def _sig_rsi(closes, period=14):
    n = len(closes)
    out = [None] * n
    if n <= period:
        return out
    gain = []
    loss = []
    for i in range(1, n):
        d = closes[i] - closes[i - 1]
        gain.append(d if d > 0 else 0.0)
        loss.append(-d if d < 0 else 0.0)
    ag = sum(gain[:period]) / period
    al = sum(loss[:period]) / period

    def r(ag, al):
        if al == 0:
            return 100.0
        return 100.0 - 100.0 / (1.0 + ag / al)

    out[period] = r(ag, al)
    for i in range(period, len(gain)):
        ag = (ag * (period - 1) + gain[i]) / period
        al = (al * (period - 1) + loss[i]) / period
        out[i + 1] = r(ag, al)
    return out


def _sig_peg(bars, pe):
    n = len(bars)
    out = [None] * n
    if not pe or len(pe) != n:
        return out
    eps = [None] * n
    for i in range(n):
        p = pe[i]
        if p is not None and p > 0:
            eps[i] = bars[i][4] / p
    Y = 252
    for i in range(3 * Y, n):
        e0, e1, e2, e3 = eps[i], eps[i - Y], eps[i - 2 * Y], eps[i - 3 * Y]
        if any(e is None or e <= 0 for e in (e0, e1, e2, e3)):
            continue
        g = ((e0 / e1 - 1) + (e1 / e2 - 1) + (e2 / e3 - 1)) / 3.0 * 100.0
        if g <= 0:
            continue
        if g > 25.0:
            g = 25.0
        p = pe[i]
        if p is None or p <= 0:
            continue
        out[i] = p / g
    return out


_PREFERRED_ZONE_RULES = (
    (99.0, lambda c: c >= 100.0),
    (95.0, lambda c: c > 99.0),
    (85.0, lambda c: c > 95.0),
)


def _preferred_zone_buys(dates, closes):
    out = []
    for entry, rearm in _PREFERRED_ZONE_RULES:
        armed = True
        for i, c in enumerate(closes):
            if armed:
                if c <= entry:
                    out.append(dates[i])
                    armed = False
            elif rearm(c):
                armed = True
    return sorted(out)


def _x2_sell_indices(closes, lows, ma):
    """The builder's _x2_sell_indices, verbatim: the triggered
    sell rule (X2) adopted 2026-12-11 for every series outside
    the earnings universe — arm on the first day of a run of
    closes at or above 2.0x the 200-week average; while armed,
    the arm lapses after 63 bars or on a close back under 1.3x
    the average, and the dot fires on the first close below
    the lowest low of the prior 10 bars."""
    n = len(closes)
    dots = []
    armed_from = None
    prev_arm = False
    for i in range(n):
        ext = None if ma[i] is None else closes[i] / ma[i]
        arm = ext is not None and ext >= 2.0
        if armed_from is not None:
            if i - armed_from > 63 or (ext is not None
                                       and ext < 1.3):
                armed_from = None
            elif i >= 10 and closes[i] < min(lows[i - 10:i]):
                dots.append(i)
                armed_from = None
                continue
        if armed_from is None and arm and not prev_arm:
            armed_from = i
        prev_arm = arm
    return dots


def compute_gate(key, bars, pe, vix_dates, vix_closes):
    """The builder's compute_indicator_signals WITHOUT the earn
    (B1/S4) and sector (R2) inputs — the base gate every series is
    held to, and the exact gate for every non-earnings series.
    Outside the earnings universe the adopted 2026-12-11 package
    applies (panic leg VIX >= 30, triggered X2 sells); inside it,
    the settled forms."""
    dates = [b[0] for b in bars]
    closes = [float(b[4]) for b in bars]
    lows = [float(b[3]) for b in bars]
    n = len(closes)
    pkg = key not in PACKAGE_HOLD_KEYS
    vix_buy_min = 30 if pkg else 25
    zone_buy = _preferred_zone_buys(dates, closes) \
        if key in PREFERRED_KEYS else None
    ma = _sig_ma200w(closes)
    rsi = _sig_rsi(closes)
    dd = _sig_drawdown(closes)
    peg = None if key in NO_PEG_KEYS else _sig_peg(bars, pe)
    buy = []
    sell_idx = []
    run = 0
    for i in range(n):
        if ma[i] is None or rsi[i] is None:
            run = 0
            continue
        j = bisect.bisect_right(vix_dates, dates[i]) - 1
        if j < 0:
            run = 0
            continue
        vix = vix_closes[j]
        if key in NO_PEG_KEYS:
            dd_line = -0.25 if key in INDEX_KEYS else -0.30
            is_buy = rsi[i] <= 30 and vix >= vix_buy_min \
                and dd[i] <= dd_line
            is_sell = rsi[i] > 70 and vix < 15 and closes[i] >= ma[i] * 1.50
        else:
            if peg[i] is not None:
                peg_ok = peg[i] <= 1
                is_sell = (rsi[i] > 70 and vix < 15
                           and closes[i] >= ma[i] * 1.50
                           and peg[i] >= 2)
            else:
                peg_ok = dd[i] <= -0.40
                is_sell = False
            is_buy = (rsi[i] <= 30 and vix >= vix_buy_min
                      and dd[i] <= -0.30 and peg_ok)
            if not is_buy and peg[i] is not None and peg[i] <= 2.0:
                is_buy = (rsi[i] <= 30 and vix >= vix_buy_min
                          and dd[i] <= -0.20 and closes[i] < ma[i])
        if is_buy:
            buy.append(dates[i])
        run = run + 1 if is_sell else 0
        if run >= PERSIST:
            sell_idx.append(i)
    if pkg:
        sell_idx = _x2_sell_indices(closes, lows, ma)
    if zone_buy is not None:
        buy = zone_buy
    return buy, [dates[i] for i in sell_idx], \
        {"ma": ma, "rsi": rsi, "dd": dd, "closes": closes, "dates": dates}


def compute_score_days(key, bars, pe, vix_dates, vix_closes):
    """The builder's compute_score_buy_days, verbatim point table."""
    if key in PREFERRED_KEYS:
        return []
    dates = [b[0] for b in bars]
    closes = [float(b[4]) for b in bars]
    n = len(closes)
    ma = _sig_ma200w(closes)
    rsi = _sig_rsi(closes)
    dd = _sig_drawdown(closes)
    peg = None if key in NO_PEG_KEYS else _sig_peg(bars, pe)
    out = []
    for i in range(n):
        if ma[i] is None or rsi[i] is None:
            continue
        depth = -dd[i]
        if depth >= 0.40:
            p_dd = 30
        elif depth >= 0.35:
            p_dd = 25
        elif depth >= 0.30:
            p_dd = 20
        elif depth >= 0.25:
            p_dd = 15
        elif depth >= 0.20:
            p_dd = 10
        elif depth >= 0.15:
            p_dd = 5
        else:
            p_dd = 0
        r = rsi[i]
        if r <= 25:
            p_rsi = 20
        elif r <= 30:
            p_rsi = 17
        elif r <= 35:
            p_rsi = 13
        elif r <= 40:
            p_rsi = 8
        elif r <= 50:
            p_rsi = 4
        else:
            p_rsi = 0
        if key in NO_PEG_KEYS or peg[i] is None:
            p_val = 22 if depth >= 0.40 else 0
        elif peg[i] <= 0.75:
            p_val = 25
        elif peg[i] <= 1.00:
            p_val = 22
        elif peg[i] <= 1.25:
            p_val = 18
        elif peg[i] <= 1.50:
            p_val = 14
        elif peg[i] <= 2.00:
            p_val = 8
        else:
            p_val = 3
        dev = closes[i] / ma[i] - 1.0
        if dev <= -0.30:
            p_dev = 15
        elif dev <= -0.20:
            p_dev = 13
        elif dev <= -0.10:
            p_dev = 10
        elif dev <= 0.10:
            p_dev = 5
        elif dev <= 0.25:
            p_dev = 2
        else:
            p_dev = 0
        j = bisect.bisect_right(vix_dates, dates[i]) - 1
        if j < 0:
            p_vix = 0
        else:
            v = vix_closes[j]
            if v >= 30:
                p_vix = 10
            elif v >= 25:
                p_vix = 8
            elif v >= 20:
                p_vix = 5
            elif v >= 15:
                p_vix = 2
            else:
                p_vix = 0
        if p_dd + p_rsi + p_val + p_dev + p_vix >= SCORE_STRONG:
            out.append(dates[i])
    return out


# ------------------------------------------------------------- ₿ side

def _clip100(v):
    return max(0.0, min(100.0, v))


def check_btc(state, fin, fails, info):
    rd = state.get("readings") or {}
    parts_served = (state.get("score") or {}).get("parts") or {}
    # Recompute the four parts from the published readings, using
    # update_btc_state.py's score_parts scalings. The cost reading
    # publishes pct (price vs cost, %) — the ratio is 1 + pct/100.
    try:
        rec = {
            "powerlaw": _clip100(float(rd["powerlaw"]["pos"])),
            "cost": _clip100(100.0 * math.log10(1.0 + float(rd["cost"]["pct"]) / 100.0))
                    if 1.0 + float(rd["cost"]["pct"]) / 100.0 > 0 else 0.0,
            "mayer": _clip100(100.0 * (float(rd["mayer"]["ratio"]) - 0.5) / (2.4 - 0.5)),
            "mvrv": _clip100(100.0 * float(rd["mvrv"]["z"]) / 7.0),
        }
    except Exception as exc:
        fails.append("BTC readings missing/unparseable: %s" % exc)
        return
    for k, v in rec.items():
        sv = parts_served.get(k)
        if sv is None:
            fails.append("BTC score part %s absent from served state" % k)
        elif abs(sv - v) > 0.01:
            fails.append("BTC score part %s: served %.4f vs recomputed %.4f"
                         % (k, sv, v))
    value = (state.get("score") or {}).get("value")
    if value is None:
        fails.append("BTC score value absent")
        return
    mean_served = sum(parts_served.values()) / 4.0
    mean_rec = sum(rec.values()) / 4.0
    if abs(value - mean_served) > 0.011:
        fails.append("BTC score value %.4f vs mean of served parts %.4f"
                     % (value, mean_served))
    if abs(value - mean_rec) > 0.011:
        fails.append("BTC score value %.4f vs mean of recomputed parts %.4f"
                     % (value, mean_rec))
    band = "buy" if value <= SCORE_BUY else \
        "sell" if value >= SCORE_SELL else "between"
    served_band = (state.get("score") or {}).get("band")
    if served_band != band:
        fails.append("BTC band: served %r vs derived %r from value %.2f"
                     % (served_band, band, value))
    if state.get("golden") != (band == "buy"):
        fails.append("BTC golden flag %r inconsistent with band %r"
                     % (state.get("golden"), band))
    if state.get("top") != (band == "sell"):
        fails.append("BTC top flag %r inconsistent with band %r"
                     % (state.get("top"), band))
    info["btc_score"] = {"value": value, "band": band,
                         "parts_recomputed": {k: round(v, 4) for k, v in rec.items()}}
    # Price: the state price is round(spot) at build time (Coinbase,
    # Kraken fallback) — a live spot, NOT the finance file's last
    # daily close, so equality is never the system's own truth. The
    # decidable check is bounded consistency: a correct build-time
    # spot sits near the last completed close (and near a fresh
    # spot); a stale or corrupt one does not. Fail only when it is
    # >10% from BOTH references — far outside any honest intraday
    # move between the last close, the build, and this audit.
    price = state.get("price")
    btc_bars = (fin.get("series") or {}).get("BTC", {}).get("bars") or []
    if price is None or not btc_bars:
        fails.append("BTC price or finance BTC bars missing")
    else:
        last_close = float(btc_bars[-1][4])
        dev_close = price / last_close - 1.0
        info["btc_price"] = {"state": price, "fin_last_close": last_close,
                             "fin_last_date": btc_bars[-1][0],
                             "dev_vs_close_pct": round(dev_close * 100, 3)}
        dev_spot = None
        try:
            spot = float(fetch_json(SPOT_URL)["data"]["amount"])
            dev_spot = price / spot - 1.0
            info["btc_price"]["live_spot"] = spot
            info["btc_price"]["dev_vs_spot_pct"] = round(dev_spot * 100, 3)
        except Exception as exc:
            info["btc_price"]["live_spot_error"] = str(exc)
        if abs(dev_close) > 0.10 and (dev_spot is None or abs(dev_spot) > 0.10):
            fails.append("BTC price %s is >10%% from both the finance "
                         "last close %.2f and live spot — stale or corrupt"
                         % (price, last_close))
    # score_series hygiene + the email's zone day-count, recomputed.
    ss = state.get("score_series") or []
    if len(ss) < 2:
        fails.append("BTC score_series missing/implausibly short")
    else:
        dates = [r[0] for r in ss]
        if dates != sorted(dates) or len(set(dates)) != len(dates):
            fails.append("BTC score_series dates not strictly increasing")
        through = fin.get("through")
        if through and dates[-1] != through:
            fails.append("BTC score_series last date %s != finance through %s"
                         % (dates[-1], through))
        cnt = 0
        for _d, v in reversed(ss):
            if (v <= SCORE_BUY) if band != "sell" else (v >= SCORE_SELL):
                cnt += 1
            else:
                break
        if band in ("buy", "sell"):
            cnt += 1  # today, from the live value
        info["btc_zone_day_count"] = cnt
        info["btc_score_series_last"] = ss[-1]
    mvrv_day = (state.get("data") or {}).get("mvrv_day")
    info["btc_mvrv_day"] = mvrv_day


# --------------------------------------------------------- finance side

def check_finance(fin, fails, info):
    series = fin.get("series") or {}
    vix_entry = series.get("VIX") or {}
    vix_bars = vix_entry.get("bars") or []
    if not vix_bars:
        fails.append("FINANCE: VIX series missing — indicator cannot be "
                     "recomputed")
        return
    vix_dates = [b[0] for b in vix_bars]
    vix_closes = [float(b[4]) for b in vix_bars]

    counts = {"buy": 0, "sell": 0, "score_buys": 0}
    exact_series = 0
    latest_figures = {}
    b1_extra = {}
    veto_supp = {}
    last_dates = []

    for key in sorted(series):
        if key == "VIX":
            continue
        entry = series[key]
        bars = entry.get("bars") or []
        if not bars:
            fails.append("FINANCE %s: no bars" % key)
            continue
        dates = [b[0] for b in bars]
        if dates != sorted(dates) or len(set(dates)) != len(dates):
            fails.append("FINANCE %s: bar dates not strictly increasing/unique"
                         % key)
        pe = entry.get("pe")
        if pe is not None and len(pe) != len(bars):
            fails.append("FINANCE %s: pe length %d != bars length %d"
                         % (key, len(pe), len(bars)))
        last_dates.append(dates[-1])

        base_buy, base_sell, aux = compute_gate(key, bars, pe,
                                                vix_dates, vix_closes)
        score_days = compute_score_days(key, bars, pe, vix_dates, vix_closes)
        served_buy = entry.get("buy") or []
        served_sell = entry.get("sell") or []
        served_score = entry.get("score_buys") or []
        no_pe_flag = key not in NO_PEG_KEYS and not pe
        cls = " [class: no-pe — check builder carry before concluding error]" \
            if no_pe_flag else ""

        if key in EARNINGS_KEYS:
            missing_buy = sorted(set(base_buy) - set(served_buy))
            extra_sell = sorted(set(served_sell) - set(base_sell))
            for d in missing_buy:
                fails.append("FINANCE %s buy: base-gate day %s NOT listed%s"
                             % (key, d, cls))
            for d in extra_sell:
                fails.append("FINANCE %s sell: listed day %s is NOT a "
                             "base-gate sell day%s" % (key, d, cls))
            extra_buy = sorted(set(served_buy) - set(base_buy))
            if extra_buy:
                b1_extra[key] = extra_buy
            supp = sorted(set(base_sell) - set(served_sell))
            if supp:
                veto_supp[key] = supp
            counts["buy"] += len(set(base_buy) & set(served_buy))
            counts["sell"] += len(served_sell)
        else:
            for label, served, mine in (("buy", served_buy, base_buy),
                                        ("sell", served_sell, base_sell)):
                for d in sorted(set(mine) - set(served)):
                    fails.append("FINANCE %s %s: rule day %s NOT listed%s"
                                 % (key, label, d, cls))
                for d in sorted(set(served) - set(mine)):
                    fails.append("FINANCE %s %s: listed day %s does NOT "
                                 "satisfy the rules%s" % (key, label, d, cls))
                counts[label] += len(set(mine) & set(served))
        # score_buys: exact for every series — the score days minus
        # the FINAL (served) buy set, the builder's own construction.
        expected_score = [d for d in score_days if d not in set(served_buy)]
        for d in sorted(set(expected_score) - set(served_score)):
            fails.append("FINANCE %s score_buys: score day %s NOT listed%s"
                         % (key, d, cls))
        for d in sorted(set(served_score) - set(expected_score)):
            fails.append("FINANCE %s score_buys: listed day %s is NOT a "
                         "score day outside the buy set%s" % (key, d, cls))
        counts["score_buys"] += len(set(expected_score) & set(served_score))

        # Email-bound figures when the last bar carries any dot.
        if dates[-1] in set(served_buy) | set(served_sell) | set(served_score):
            i = len(bars) - 1
            j = bisect.bisect_right(vix_dates, dates[i]) - 1
            latest_figures[key] = {
                "date": dates[i],
                "close": aux["closes"][i],
                "rsi": round(aux["rsi"][i], 4) if aux["rsi"][i] is not None else None,
                "vix": vix_closes[j] if j >= 0 else None,
                "drawdown_pct": round(aux["dd"][i] * 100, 4),
                "dots": [c for c, lst in (("buy", served_buy),
                                          ("sell", served_sell),
                                          ("score_buys", served_score))
                         if dates[-1] in lst],
            }
        exact_series += 1

    through = fin.get("through")
    if last_dates and through != max(last_dates):
        fails.append("FINANCE through %s != max series last date %s"
                     % (through, max(last_dates)))
    info["finance"] = {
        "series_checked": exact_series,
        "dots_verified": counts,
        "b1_attributed_extra_buys": b1_extra,
        "veto_attributed_suppressed_sells": veto_supp,
        "latest_bar_figures": latest_figures,
        "through": through,
    }


def main():
    out_dir = HERE
    args = sys.argv[1:]
    if "--out" in args:
        out_dir = args[args.index("--out") + 1]
    run_at = datetime.now(timezone.utc).isoformat()
    try:
        state = fetch_json(BTC_URL)
        fin = fetch_json(FIN_URL)
    except Exception as exc:
        print("AUDIT ERROR (fetch): %s" % exc)
        verdict = {"run_at": run_at, "verdict": "ERROR",
                   "error": "fetch: %s" % exc}
        _write_verdict(out_dir, verdict)
        return 2
    fails = []
    info = {}
    try:
        check_btc(state, fin, fails, info)
        check_finance(fin, fails, info)
    except Exception as exc:
        print("AUDIT ERROR (compute): %r" % exc)
        verdict = {"run_at": run_at, "verdict": "ERROR",
                   "error": "compute: %r" % exc}
        _write_verdict(out_dir, verdict)
        return 2
    verdict = {"run_at": run_at,
               "verdict": "FAIL" if fails else "PASS",
               "mismatches": fails,
               "info": info}
    _write_verdict(out_dir, verdict)
    fin_info = info.get("finance", {})
    print("ALERT ACCURACY AUDIT — %s" % verdict["verdict"])
    print("  ₿ score: %s" % (info.get("btc_score"),))
    print("  ₿ price: %s" % (info.get("btc_price"),))
    print("  ₿ zone day count (recomputed): %s" % info.get("btc_zone_day_count"))
    print("  Finance: %s series checked; dots verified — buy %d, sell %d, "
          "score_buys %d"
          % (fin_info.get("series_checked"), *(
              fin_info.get("dots_verified", {}).get(k, 0)
              for k in ("buy", "sell", "score_buys"))))
    b1 = fin_info.get("b1_attributed_extra_buys", {})
    vs = fin_info.get("veto_attributed_suppressed_sells", {})
    if b1:
        print("  B1-attributed extra buys (not recomputed — EDGAR inputs): "
              "%s" % {k: len(v) for k, v in b1.items()})
    if vs:
        print("  Veto-attributed suppressed sells (not recomputed — "
              "EDGAR/sector inputs): %s" % {k: len(v) for k, v in vs.items()})
    if fails:
        print("  MISMATCHES (%d):" % len(fails))
        for f_ in fails:
            print("   - %s" % f_)
    return 1 if fails else 0


def _write_verdict(out_dir, verdict):
    os.makedirs(out_dir, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    with open(os.path.join(out_dir, "verdict-latest.json"), "w") as fh:
        json.dump(verdict, fh, indent=1)
    vdir = os.path.join(out_dir, "verdicts")
    os.makedirs(vdir, exist_ok=True)
    with open(os.path.join(vdir, "verdict-%s.json" % stamp), "w") as fh:
        json.dump(verdict, fh, indent=1)


if __name__ == "__main__":
    sys.exit(main())
