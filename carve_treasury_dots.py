#!/usr/bin/env python3
"""Treasury carve (2026-12-10) — write the treasury class's dots
into the stored market files, so the stored record carries
exactly what the Finance page computes.

MSTR and ASST are Bitcoin-treasury companies; their real
indicator is the treasury formula (build_treasury_dots.py:
Bitcoin's combined score in its buy/sell zone, gated on the
company's mNAV), not the general indicator. Since 2026-12-05
the Finance page has applied that formula at load, replacing
the two names' stored buy/sell lists with treasury-dots.json's
and suppressing their score dots (finance.html's
jboCarveTreasury, at the page's single ingestion point) — so
the page showed the class's true dots while the stored file
kept the general indicator's arrays: for ASST, whose history
is shorter than the general indicator's 1,000-close average,
empty arrays across all history. Every downstream consumer of
the stored file — the Wire's finance alerts (finance_alert.py
reads the stored buy/sell lists), the Guided Stock Review
builder, the backtest data — therefore disagreed with the
page: ASST's buy alert, live on the page from 2026-12-09,
appeared in no Wire.

This step runs in the nightly build after
build_treasury_dots.py and before the verify gate, and applies
the page's own carve to the stored files themselves:

  finance-chart-daily.json   series.MSTR / series.ASST:
                             buy/sell <- treasury-dots.json,
                             score_buys <- [] (the class's
                             score dots stay suppressed, as on
                             the page);
  finance-chart-first.json   latest.MSTR / latest.ASST:
                             buy/sell <- the same lists' last
                             24 entries (the first-paint file's
                             own derivation, unchanged);
  daily/ + manifest          rebuilt from the carved monolith
                             by split_daily, as in the chart
                             builder.

The page's load-time carve is unchanged and stays idempotent
over the carved file — the page and the stored record now
apply the same lists, so they cannot disagree. Fail-closed
mirror of the page: a treasury-dots.json that cannot be read
carves the class to empty lists, exactly what the page shows
when the dots file cannot be fetched. This step is NOT
continue-on-error in the workflow: a carve that cannot
complete fails the run here, and the verify gate behind it
compares the stored arrays against treasury-dots.json and
refuses the publish on any mismatch — an uncarved or
half-carved file publishes nothing.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TREASURY_KEYS = ("MSTR", "ASST")


def load(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return json.load(f)


def write(name, doc):
    path = os.path.join(HERE, name)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(doc, f, separators=(",", ":"))
    os.replace(tmp, path)


def main():
    try:
        dots = load("treasury-dots.json")
        names = dots.get("names") or {}
    except Exception as exc:
        print("carve: treasury-dots.json unreadable (%s) — "
              "carving the class to empty lists, the page's "
              "fail-closed mirror" % exc, file=sys.stderr)
        names = {}

    def lists_for(key):
        entry = names.get(key) or {}
        return list(entry.get("buy") or []), \
            list(entry.get("sell") or [])

    daily = load("finance-chart-daily.json")
    series = daily.get("series") or {}
    for key in TREASURY_KEYS:
        entry = series.get(key)
        if not entry:
            continue
        buy, sell = lists_for(key)
        entry["buy"] = buy
        entry["sell"] = sell
        entry["score_buys"] = []
        print("carve: %s daily buy %d days (last %s), sell %d "
              "days (last %s), score_buys []"
              % (key, len(buy), buy[-1] if buy else "—",
                 len(sell), sell[-1] if sell else "—"))
    write("finance-chart-daily.json", daily)

    try:
        first = load("finance-chart-first.json")
    except Exception as exc:
        print("carve: finance-chart-first.json unreadable (%s) "
              "— skipping it; the verify gate's split/first "
              "checks judge the result" % exc, file=sys.stderr)
        first = None
    if first is not None:
        latest = first.get("latest") or {}
        fseries = first.get("series") or {}
        for key in TREASURY_KEYS:
            buy, sell = lists_for(key)
            if key in latest:
                latest[key]["buy"] = buy[-24:]
                latest[key]["sell"] = sell[-24:]
            if key in fseries:
                fseries[key]["buy"] = buy
                fseries[key]["sell"] = sell
                fseries[key]["score_buys"] = []
        write("finance-chart-first.json", first)
        print("carve: finance-chart-first.json latest lists "
              "carved (last 24 per side)")

    import split_daily
    split_daily.build_split_files(daily, HERE, log=print)
    print("carve: daily split rebuilt from the carved monolith")


if __name__ == "__main__":
    main()
