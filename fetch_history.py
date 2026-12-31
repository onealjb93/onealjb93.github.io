"""Fetch weekly adjusted closes from Yahoo Finance v8 chart API.

One file, one purpose: build finance-history.json for the portfolio backtest.
Yahoo's adjusted close folds dividends and splits back into the price, so
returns computed from it are TOTAL return (dividends reinvested). That is the
honest basis for a backtest that includes income securities (STRC ~12% and
SATS 15% dividend rates) — a price-only series would show them near 0%.

Sources: https://query1.finance.yahoo.com/v8/finance/chart/<SYMBOL>
  ?range=10y&interval=1wk&events=div,split  (no key, no auth from most hosts)
Stooq is kept as a documented alternative for price-only closes, but it is
NOT used here: it serves a JS challenge to non-browser clients, and its
closes are unadjusted, which would misstate total return for the preferreds.

Honesty rules (same as update_finance.py):
- A missing series is null, never a guess. A failed fetch leaves the ticker
  out of the JSON with a null entry and a logged reason — when the ticker
  has no previous entry to hold (see the next rule).
- Declared holds (2026-11-29, freshness Phase 3): a symbol whose fetch
  fails, returns nothing usable, or returns the previous series unchanged,
  while its previous entry is intact, no longer fails the whole run: the
  previous entry publishes verbatim and the file gains a "held" map
  naming the symbol, the date its data is verified through, the reason,
  and the first night it was held. A fetch that returns CHANGED but
  shorter or staler data still fails the run, as does a symbol with no
  previous entry to hold and a universe that shrinks. One named
  exception: ANT is exempt from the universe guard by Johnny's
  ruling of 2026-12-07 (see UNIVERSE_GUARD_EXEMPT below) — its
  removal from the set was intentional, and it alone is exempt.
- SATS: the ticker belonged to EchoStar until 2026-06-24, when EchoStar
  changed to ECHO. Yahoo's SATS series is cut to dates >= 2026-06-24 so no
  EchoStar price ever enters the Strive series.
- Nothing is written until every symbol has been attempted.
"""

import json
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone

import requests

# (symbol for Yahoo, kind, display name, stated annual dividend rate % or None)
SERIES = [
    ("GOOGL", "stock", "Alphabet / Google", None),
    ("ASST", "stock", "Strive (Asset Series)", None),
    ("CIFR", "stock", "Cipher Mining", None),
    ("SPCX", "stock", "SpaceX", None),
    ("NBIS", "stock", "Nebius Group", None),
    ("IREN", "stock", "Iris Energy", None),
    ("AAOI", "stock", "Applied Optoelectronics", None),
    ("NVDA", "stock", "NVIDIA", None),
    ("AMD", "stock", "AMD", None),
    ("PLTR", "stock", "Palantir", None),
    ("MU", "stock", "Micron Technology", None),
    ("TSLA", "stock", "Tesla", None),
    ("MSTR", "stock", "MicroStrategy / Strategy", None),
    ("TSM", "stock", "Taiwan Semiconductor", None),
    ("LLY", "stock", "Eli Lilly", None),
    ("WM", "stock", "Waste Management", None),
    ("COST", "stock", "Costco", None),
    ("JPM", "stock", "JPMorgan Chase", None),
    ("WMT", "stock", "Walmart", None),
    # Membership added 2026-12-02 (Johnny's rulings): CNSWF,
    # CRWV and BRK.B join Johnny's stocks, so the backtest set
    # gains them. BRK-B is the Yahoo symbol form — this list is
    # keyed by Yahoo symbol (as BTC-USD is), so the backtest
    # carries Berkshire under "BRK-B".
    ("CNSWF", "stock", "Constellation Software", None),
    ("CRWV", "stock", "CoreWeave", None),
    ("BRK-B", "stock", "Berkshire Hathaway", None),
    # ANT (Anthropic) is NOT in this set: it was carried here
    # from 2026-12-02 on a comment claiming Johnny's membership,
    # and Johnny's ruling of 2026-12-06 settles that ANT is not
    # one of his stocks — the backtest basket is Johnny's 22.
    # ANT stays covered on the Finance page (All Stocks).
    ("STRC", "preferred", "Strategy Stretch Preferred", 12.0),
    ("SATS", "preferred", "Strive 15% Series A Preferred", 15.0),
    ("BTC-USD", "crypto", "Bitcoin", None),
    ("QQQ", "etf", "Invesco QQQ Trust", None),
    ("VOO", "etf", "Vanguard S&P 500 ETF", None),
    ("SPY", "etf", "SPDR S&P 500 ETF", None),
]

# SATS belonged to EchoStar before this date (EchoStar -> ECHO 2026-06-24).
# Any SATS price before it is EchoStar's, never Strive's.
SATS_CUTOFF = "2026-06-24"

# Standing exemption from the universe guard below (Johnny's
# ruling, 2026-12-07): ANT was ruled out of Johnny's stocks on
# 2026-12-06 and removed from SERIES, so its absence from the
# new output is an intentional removal, not data loss. ANT
# stays in the previous file's baseline; this exemption names
# ANT only — any other symbol that carried prices in the
# previous file and vanishes still fails the run.
UNIVERSE_GUARD_EXEMPT = {"ANT"}

OUT_FILE = "finance-history.json"
HEADERS = {"User-Agent": "Mozilla/5.0 (onealjb93.github.io backtest updater)"}


def log(msg):
    print(msg, flush=True)


def fetch_yahoo(symbol):
    """Weekly adjusted closes: list of (date, adjclose), oldest first."""
    url = "https://query1.finance.yahoo.com/v8/finance/chart/%s" % symbol
    resp = requests.get(
        url,
        params={"range": "10y", "interval": "1wk", "events": "div,split"},
        headers=HEADERS,
        timeout=30,
    )
    resp.raise_for_status()
    data = resp.json()
    result = (data.get("chart") or {}).get("result") or []
    if not result:
        err = (data.get("chart") or {}).get("error") or {}
        raise ValueError("no chart result: %s" % err)
    quote = result[0].get("indicators", {}).get("quote", [{}])[0]
    adj = result[0].get("indicators", {}).get("adjclose", [{}])[0]
    stamps = result[0].get("timestamp") or []
    closes = quote.get("close") or []
    adjcloses = (adj or {}).get("adjclose") or []
    if stamps and not adjcloses:
        # This file's whole basis is total return. A response with
        # no adjusted closes at all must fail the symbol (the run
        # then writes nothing) rather than silently restate raw
        # closes as adjusted ones (2026-11-23 rule).
        raise ValueError("no adjusted closes in the response — "
                         "refusing the raw-close fallback for a "
                         "total-return file")
    rows = []
    fallbacks = 0
    for i, ts in enumerate(stamps):
        # Prefer adjusted close (total return); fall back to raw
        # close only for a single gapped row, and count it — the
        # caller logs the count, so a gapped span is never silent.
        price = None
        if i < len(adjcloses) and adjcloses[i] is not None:
            price = adjcloses[i]
        elif i < len(closes) and closes[i] is not None:
            price = closes[i]
            fallbacks += 1
        if price is None or price <= 0:
            continue
        d = datetime.fromtimestamp(ts, tz=timezone.utc).date().isoformat()
        rows.append((d, round(float(price), 4)))
    rows.sort()
    return rows, fallbacks


def _global_redate(prev_dates, new_dates):
    """True when new_dates is exactly prev_dates under one
    uniform day shift (1-6 days, either direction), clipped to
    the new series' own span, with the final bar allowed to
    re-date a further 0-6 days inside its week. See the shrink
    guard's global re-date note (2026-12-31)."""
    if not prev_dates or not new_dates:
        return False
    first, last = new_dates[0], new_dates[-1]
    for shift in (-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6):
        exp = sorted({(date.fromisoformat(d)
                       + timedelta(days=shift)).isoformat()
                      for d in prev_dates})
        exp = [d for d in exp if first <= d <= last]
        if exp == new_dates:
            return True
        if exp and exp[:-1] == new_dates[:-1]:
            gap = (date.fromisoformat(last)
                   - date.fromisoformat(exp[-1])).days
            if 0 <= gap < 7:
                return True
    return False


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else OUT_FILE
    today = date.today().isoformat()
    previous = {}
    prev_held = {}
    if os.path.exists(out_path):
        try:
            with open(out_path) as fh:
                prev_doc = json.load(fh) or {}
                previous = prev_doc.get("series") or {}
                prev_held = prev_doc.get("held") or {}
        except Exception as exc:
            log("WARNING: could not read previous %s (%s); the "
                "shrink guard below has nothing to compare against"
                % (out_path, exc))
            previous = {}
    series = {}
    failures = []
    held = {}

    def hold(symbol, reason):
        """Declare a hold on `symbol`: publish its previous entry
        verbatim and record the hold. Returns False when there is
        no intact previous entry to hold — the caller then treats
        the symbol as a failure exactly as before."""
        prev_entry = previous.get(symbol) or {}
        prev_prices = prev_entry.get("prices") or []
        if not prev_prices:
            return False
        series[symbol] = prev_entry
        first_held = (prev_held.get(symbol) or {}).get("first_held") \
            or today
        held[symbol] = {"through": prev_prices[-1][0],
                        "reason": reason,
                        "first_held": first_held}
        log("  HOLD: %s publishes its last verified state through "
            "%s (first held %s) — %s"
            % (symbol, prev_prices[-1][0], first_held, reason))
        return True
    for symbol, kind, name, div_rate in SERIES:
        log("=== %s ===" % symbol)
        try:
            rows, fallbacks = fetch_yahoo(symbol)
        except Exception as exc:
            log("  FAILED: %s" % exc)
            if not hold(symbol, "fetch failed: %s" % exc):
                series[symbol] = {
                    "name": name, "kind": kind,
                    "dividend_rate": div_rate,
                    "first_date": None, "prices": None,
                    "error": "fetch failed: %s" % exc,
                }
                failures.append(symbol)
            time.sleep(1)
            continue
        if symbol == "SATS":
            before = len(rows)
            rows = [r for r in rows if r[0] >= SATS_CUTOFF]
            log("  SATS: cut %d pre-reassignment rows (EchoStar); %d Strive rows kept"
                % (before - len(rows), len(rows)))
        if not rows:
            log("  no usable rows for %s" % symbol)
            if not hold(symbol, "no usable weekly closes returned"):
                series[symbol] = {
                    "name": name, "kind": kind,
                    "dividend_rate": div_rate,
                    "first_date": None, "prices": None,
                    "error": "no usable weekly closes returned",
                }
                failures.append(symbol)
            time.sleep(1)
            continue
        log("  %d weekly points, %s .. %s, last adj close $%.2f"
            % (len(rows), rows[0][0], rows[-1][0], rows[-1][1]))
        if fallbacks:
            log("  WARNING: %d rows fell back to raw close "
                "(adjusted-close gaps) for %s" % (fallbacks, symbol))
        # Completeness guard (2026-11-23 rule): a "successful"
        # fetch that returns a shorter history than the previous
        # file, or one ending weeks ago, is a truncated record —
        # count it as a failure, so the run writes nothing.
        # One legitimate exception (2026-11-28): the 10y window
        # ROLLS. When its start crosses a weekly bar, the oldest
        # week drops off before the current week adds a new one,
        # so the count can fall by a point or two with the end
        # date ADVANCING (Thanksgiving 2026: 524 -> 523 points,
        # first week 2016-11-21 dropped, last date 2026-11-25
        # -> 2026-11-27, and the strict count check failed the
        # whole run). Yahoo also RE-DATES the in-progress week:
        # the previous file's final bar carries the day it was
        # built on (Wed 2026-11-25) and the new pull carries
        # the same week's bar under its latest trading day
        # (Fri 2026-11-27), so the old final date "drops" too.
        # A roll is accepted only when every dropped date is
        # either a leading prefix of the old series or that
        # re-dated final bar (same week, new end no earlier) —
        # interior or end loss still fails exactly as before.
        prev_prices = (previous.get(symbol) or {}).get("prices") or []
        if prev_prices and len(rows) < len(prev_prices):
            new_dates = {r[0] for r in rows}
            prev_dates = [r[0] for r in prev_prices]
            dropped = [x for x in prev_dates if x not in new_dates]
            prev_last = max(prev_dates)
            new_last = rows[-1][0]
            roll_gap = (date.fromisoformat(new_last)
                        - date.fromisoformat(prev_last)).days
            window_roll = (bool(dropped)
                           and new_last >= prev_last
                           and all(x < rows[0][0]
                                   or (x == prev_last
                                       and 0 <= roll_gap < 7)
                                   for x in dropped))
            if window_roll:
                log("  GUARD NOTE: %s shrank %d -> %d points by "
                    "window roll only (dropped %d old date(s), "
                    "all leading or the re-dated final week, "
                    "end advanced to %s) — accepted"
                    % (symbol, len(prev_prices), len(rows),
                       len(dropped), rows[-1][0]))
            elif _global_redate(prev_dates,
                                [r[0] for r in rows]):
                # Global re-date (2026-12-31): Yahoo dates each
                # weekly bar by the week containing the 10y
                # range's start, so when that anchor's weekday
                # crosses a boundary the ENTIRE series re-dates
                # by a uniform shift (2026-12-31: every Monday
                # date became the Sunday before it, 524 -> 523
                # with the leading week rolling off). Accepted
                # only on an exact date-set match under one
                # uniform shift of 1-6 days (the final bar may
                # additionally re-date inside its own week, as
                # in the window-roll case) — a truncated pull
                # cannot produce that shape.
                log("  GUARD NOTE: %s shrank %d -> %d points by "
                    "a global weekly re-date (every bar shifted "
                    "by a uniform day count, date sets match "
                    "exactly, end %s) — accepted"
                    % (symbol, len(prev_prices), len(rows),
                       rows[-1][0]))
            else:
                log("  GUARD: %s shrank %d -> %d points — treating "
                    "as a failure" % (symbol, len(prev_prices),
                                      len(rows)))
                if symbol not in failures:
                    failures.append(symbol)
        if (date.fromisoformat(today)
                - date.fromisoformat(rows[-1][0])).days > 14:
            if prev_prices and [list(r) for r in rows] == \
                    [list(r) for r in prev_prices]:
                # The source returned the previous series
                # unchanged — nothing new to verify, nothing
                # changed to distrust: a declared hold, not a
                # failure. Changed-but-stale data (below) still
                # fails exactly as before.
                hold(symbol, "no new data — the source returned "
                     "the previous series unchanged, ending %s"
                     % rows[-1][0])
                time.sleep(1)  # be polite to the endpoint
                continue
            log("  GUARD: %s ends %s, more than 14 days before "
                "today — treating as a failure"
                % (symbol, rows[-1][0]))
            if symbol not in failures:
                failures.append(symbol)
        series[symbol] = {
            "name": name,
            "kind": kind,
            "dividend_rate": div_rate,
            "first_date": rows[0][0],
            "prices": rows,
        }
        time.sleep(1)  # be polite to the endpoint

    # Universe guard: a symbol that carried prices in the
    # previous file must still be present — fresh, held, or
    # failed. Its absence means the universe itself shrank,
    # which is structural and fails the run.
    for symbol in sorted(previous):
        prev_prices = (previous.get(symbol) or {}).get("prices") or []
        if prev_prices and symbol not in series:
            if symbol in UNIVERSE_GUARD_EXEMPT:
                log("GUARD NOTE: %s carried prices in the previous "
                    "file but is absent from the new output — "
                    "accepted under the standing exemption "
                    "(Johnny's ruling, 2026-12-07)" % symbol)
                continue
            log("GUARD: %s carried prices in the previous file "
                "but is absent from the new output — treating "
                "as a failure" % symbol)
            failures.append(symbol)

    output = {
        "last_updated": today,
        "source": "Yahoo Finance v8 chart API (query1.finance.yahoo.com), weekly adjusted closes",
        "return_basis": "total return — adjusted closes fold dividends and splits back in, so returns include reinvested dividends. QQQ/VOO/SPY likewise include their dividends.",
        "series": series,
    }
    if held:
        # Declared holds ride in the file itself, dated and
        # reasoned; a clean run writes no "held" key at all.
        output["held"] = {s: held[s] for s in sorted(held)}
    if failures:
        # A failed fetch must never overwrite a good file with nulls: keep
        # the previous finance-history.json in place and fail the run so the
        # workflow does not commit a degraded file.
        log("FAILURES for %s — leaving the previous %s untouched."
            % (", ".join(failures), out_path))
        return 1
    tmp_path = out_path + ".tmp"
    with open(tmp_path, "w") as fh:
        json.dump(output, fh, separators=(",", ":"))
    os.replace(tmp_path, out_path)
    log("Wrote %s (%d series, 0 failures%s)."
        % (out_path, len(series),
           ", held: " + ", ".join(sorted(held)) if held else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
