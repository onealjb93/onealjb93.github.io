#!/usr/bin/env python3
"""Treasury-formula dots builder (2026-12-05) — PRELIMINARY buy/sell
signals for the two Bitcoin-treasury names, MicroStrategy (MSTR) and
Strive (ASST), ordered by Johnny on 2026-12-05 as a preliminary
formula built from the evidence that exists today.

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
         the 2026-12-05 treasury signal study: on MSTR it passed
         every leg of the house bar that can be scored today
         (4 episodes, 20% validation capture, 25% false share against
         62% for the Bitcoin key alone); its one-year leg cannot be
         scored until its 2026 episodes season in 2027.

  SELL — Bitcoin's combined score is in its sell zone (92.91 or
         higher) OR the company's mNAV stands in the top tenth of
         its own history (at or above its 90th percentile — MSTR
         enterprise, ASST basic), held five straight days, mirroring
         the production sell machinery's persistence rule.

Inputs, all from this same nightly run:
  treasury-lens.json      — the lens builder's current mNAV values
                            (point-in-time, from the SEC filings);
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
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
BUY_ZONE = 7.79
SELL_ZONE = 92.91
PERSIST = 5

LABEL_TAIL = ("This formula is preliminary: it is graded on the "
              "history that exists, and its one-year evidence "
              "completes in 2027, when the formula is re-graded "
              "(September 15, 2027).")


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
               gate_words):
    """hist: list of [date, mnav_e, mnav_b] sorted by date.
    measure_idx: 1 = enterprise (MSTR), 2 = basic (ASST)."""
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
    raw_sell = [(s is not None and s >= SELL_ZONE)
                or (v is not None and p90 is not None and v >= p90)
                for s, v in zip(score, mnav)]
    sell = [d for d, on in zip(dates, persist(raw_sell)) if on]
    i = len(dates) - 1
    label = (
        "Preliminary buy and sell signals for this Bitcoin-treasury "
        "company. Buy signal: Bitcoin's score is in its buy zone "
        "(7.79 or lower) and " + gate_words + " Sell signal: "
        "Bitcoin's score is in its sell zone (92.91 or higher), or "
        + measure_words + " reaches the top tenth of its own history "
        "(" + ("%.2f" % p90) + " or higher), held five straight days. "
        + LABEL_TAIL)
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
                names[key] = build_name(
                    key, hist, score_by_date, 1,
                    "the whole structure's price against its Bitcoin "
                    "(enterprise mNAV)",
                    "the whole company — shares plus debt and "
                    "preferred stock, minus cash — is priced at or "
                    "below the Bitcoin it holds (enterprise mNAV of "
                    "1.00 or lower).")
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
        "source": ("Preliminary treasury formula (2026-12-05): "
                   "Bitcoin combined score zones + point-in-time "
                   "mNAV from the SEC filings stack; see "
                   "build_treasury_dots.py."),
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
