#!/usr/bin/env python3
"""Treasury-formula dots builder (2026-12-05) — the buy/sell
indicator for the two Bitcoin-treasury names, MicroStrategy (MSTR)
and Strive (ASST), ordered by Johnny on 2026-12-05 and ruled the
real indicator for the class the same day (no preliminary marking
anywhere it appears).

THE FORMULA (plain words, fixed by the order — thresholds are not
tuned by this builder):

  BUY  — Bitcoin's combined score is in its buy zone (7.79 or lower)
         AND the company is priced at or below the Bitcoin it holds:
         enterprise mNAV at or below 1.0 for MSTR (the whole
         structure — shares plus debt plus preferred, minus cash —
         against the reserve); basic mNAV at or below 1.0 for ASST
         (shares alone against the reserve — the only series that
         exists for ASST, whose debt and preferred totals are known
         from a single balance sheet only). This is candidate C1 of
         the 2026-12-05 treasury signal study.

  SELL — Bitcoin's combined score is in its sell zone (92.91 or
         higher) OR the company's mNAV stands in the top tenth of
         its own history (at or above its 90th percentile — MSTR
         enterprise, ASST basic), held five straight days, mirroring
         the production sell machinery's persistence rule.
         MSTR only (G3, adopted by Johnny's ruling 2026-12-05): the
         percentile leg fires only on days when the Bitcoin held
         behind each share stands below the previous filing's
         reading — accretion failing, one step, read from the filed
         Bitcoin-per-share step series the lens builder publishes
         in treasury-lens.json (bps_steps). The score leg stays
         unconditional, and ASST's sell rule is unchanged: the same
         conditioning deleted both of ASST's well-timed sell
         episodes in the 2026-12-05 formula study, so it does not
         apply there.

Inputs, all from this same nightly run:
  treasury-lens.json      — the lens builder's current mNAV values
                            (point-in-time, from the SEC filings),
                            and, for MSTR, its filed bps_steps;
  btc-state.json          — the published combined score series;
  treasury-dots.json      — this builder's own previous output,
                            whose _history carries the daily mNAV
                            series (seeded from the 2026-12-05
                            treasury standing study's point-in-time
                            series: MSTR enterprise + basic over
                            1,588 treasury-era days from 2020-08-11;
                            ASST basic over its coherent 181-day
                            window from 2026-03-19 — before that
                            window ASST's share and price series sit
                            on inconsistent scales across its merger
                            and reverse split, so no mNAV exists and
                            no dot can print).

Each run appends (or refreshes) the lens's as-of day in _history,
recomputes the 90th percentile over the full history in the file,
and republishes the buy/sell date lists. Fail-closed per name: a
name whose lens entry is missing or unusable keeps its previous
entry in the output, exactly as the lens builder treats its own
failures. The stored finance-chart-daily.json is never touched —
the page applies these dots at its single ingestion point, the
same place the 2026-11-29 carve-out lived, so the nightly verify
gate's recomputation contract for the stored file is unchanged.
"""
import json
import os
import sys
from bisect import bisect_right
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
BUY_ZONE = 7.79
SELL_ZONE = 92.91
PERSIST = 5


def load(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return json.load(f)


def percentile(vals, q):
    s = sorted(vals)
    if not s:
        return None
    if len(s) == 1:
        return s[0]
    pos = (len(s) - 1) * q
    lo = int(pos)
    hi = min(lo + 1, len(s) - 1)
    return s[lo] + (s[hi] - s[lo]) * (pos - lo)


def persist(mask, p=PERSIST):
    out, run = [], 0
    for m in mask:
        run = run + 1 if m else 0
        out.append(run >= p)
    return out


def build_name(key, hist, score_by_date, measure_idx, measure_words,
               gate_words, sell_tail="", fail_mask=None):
    """hist: list of [date, mnav_e, mnav_b] sorted by date.
    measure_idx: 1 = enterprise (MSTR), 2 = basic (ASST).
    fail_mask (MSTR's G3 leg): per-day booleans aligned with hist —
    True when filed Bitcoin-per-share accretion is failing that day;
    the percentile sell leg fires only on failing days."""
    dates = [r[0] for r in hist]
    mnav = [r[measure_idx] for r in hist]
    # Bitcoin score carried forward over the history's own days
    # (the score as it stood that day), as the studies aligned it.
    score, last = [], None
    ords = sorted(score_by_date)
    j = 0
    for d in dates:
        while j < len(ords) and ords[j] <= d:
            last = score_by_date[ords[j]]
            j += 1
        score.append(last)
    p90 = percentile([v for v in mnav if v is not None], 0.90)
    buy = [d for d, s, v in zip(dates, score, mnav)
           if s is not None and v is not None
           and s <= BUY_ZONE and v <= 1.0]
    if fail_mask is None:
        fail_mask = [True] * len(dates)
    raw_sell = [(s is not None and s >= SELL_ZONE)
                or (v is not None and p90 is not None and v >= p90
                    and f)
                for s, v, f in zip(score, mnav, fail_mask)]
    sell = [d for d, on in zip(dates, persist(raw_sell)) if on]
    i = len(dates) - 1
    label = (
        "Buy and sell signals for this Bitcoin-treasury company, "
        "from the treasury formula. Buy signal: Bitcoin's score is "
        "in its buy zone (7.79 or lower) and " + gate_words +
        " Sell signal: Bitcoin's score is in its sell zone (92.91 "
        "or higher), or " + measure_words + " reaches the top tenth "
        "of its own history (" + ("%.2f" % p90) + " or higher), "
        "held five straight days" + sell_tail + ".")
    return {
        "buy": buy,
        "sell": sell,
        "as_of": dates[-1],
        "score": score[-1],
        "mnav": mnav[-1],
        "p90": p90,
        "buy_on": dates[-1] in set(buy),
        "sell_on": dates[-1] in set(sell),
        "label": label,
    }


def main():
    lens = load("treasury-lens.json")
    btc = load("btc-state.json")
    score_by_date = {d: v for d, v in btc.get("score_series", [])}
    prev = {}
    if os.path.exists(os.path.join(HERE, "treasury-dots.json")):
        prev = load("treasury-dots.json")
    history = prev.get("_history", {})

    names = {}
    for key in ("MSTR", "ASST"):
        try:
            entry = (lens.get("names") or {}).get(key)
            if not entry or entry.get("close") is None:
                raise ValueError("lens entry missing")
            asof = entry["as_of"]
            hist = history.setdefault(key, [])
            row = [asof, entry.get("mnav_enterprise"),
                   entry.get("mnav_basic")]
            dates = [r[0] for r in hist]
            if asof in dates:
                hist[dates.index(asof)] = row
            elif not dates or asof > dates[-1]:
                hist.append(row)
            else:
                raise ValueError("lens as_of older than history tail")
            hist.sort(key=lambda r: r[0])
            if key == "MSTR":
                steps = entry.get("bps_steps")
                if not steps:
                    raise ValueError("lens bps_steps missing")
                sdates = [s[0] for s in steps]
                fail_mask = []
                for r in hist:
                    k = bisect_right(sdates, r[0]) - 1
                    fail_mask.append(bool(
                        k >= 1 and steps[k][1] < steps[k - 1][1]))
                names[key] = build_name(
                    key, hist, score_by_date, 1,
                    "the whole structure's price against its Bitcoin "
                    "(enterprise mNAV)",
                    "the whole company — shares plus debt and "
                    "preferred stock, minus cash — is priced at or "
                    "below the Bitcoin it holds (enterprise mNAV of "
                    "1.00 or lower).",
                    sell_tail=(", while the Bitcoin held behind each "
                               "share stands below the previous "
                               "filing's reading"),
                    fail_mask=fail_mask)
            else:
                names[key] = build_name(
                    key, hist, score_by_date, 2,
                    "the shares' price against its Bitcoin (basic "
                    "mNAV)",
                    "the shares are priced at or below the Bitcoin "
                    "they hold (basic mNAV of 1.00 or lower — the only "
                    "measure that exists for Strive, whose debt and "
                    "preferred totals are known from one balance "
                    "sheet only).")
        except Exception as exc:  # fail-closed: keep previous entry
            print(f"treasury-dots: {key} failed ({exc}); "
                  "keeping previous entry", file=sys.stderr)
            if key in (prev.get("names") or {}):
                names[key] = prev["names"][key]

    out = {
        "generated_for": max(n["as_of"] for n in names.values()),
        "source": ("Treasury formula (2026-12-05): Bitcoin "
                   "combined score zones + point-in-time mNAV from "
                   "the SEC filings stack; MSTR's percentile sell "
                   "leg also requires filed Bitcoin-per-share "
                   "accretion to be failing (G3, adopted 2026-12-05); "
                   "see build_treasury_dots.py."),
        "names": names,
        "_history": history,
    }
    with open(os.path.join(HERE, "treasury-dots.json"), "w",
              encoding="utf-8") as f:
        json.dump(out, f, indent=1, sort_keys=True)
    for k, n in names.items():
        print(f"{k}: as_of {n['as_of']} score {n['score']} "
              f"mnav {n['mnav']} p90 {n['p90']:.4f} "
              f"buy_on {n['buy_on']} sell_on {n['sell_on']} "
              f"({len(n['buy'])} buy days, {len(n['sell'])} sell days)")


if __name__ == "__main__":
    main()
