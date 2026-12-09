#!/usr/bin/env python3
"""Build quotes-snapshot.json — the site's second quote source.

Johnny's ruling (2026-12-08): the futures Worker (Cloudflare) stays
the primary quote source, but the site must also be able to pull
from elsewhere, so one provider's exhausted quota can never take
the live layer down. This builder runs on GitHub Actions on a
~5-minute market-hours cadence and publishes one small JSON
document to GitHub Pages; the pages fall back to it only when the
Worker does not answer.

The derivation is copied line for line from the futures Worker's
own fetchQuote (live-quote-worker/src/index.js): Yahoo v8 chart,
range=1d, interval=1m, includePrePost=true, query2 then query1.
The freshest price wins — the last non-null 1-minute close (the
1m bars include pre/post trades) when it is newer than
meta.regularMarketTime, else the meta price; prev_close =
chartPreviousClose else previousClose; day high/low from the 1m
bars, the meta's regular-session range as fallback. A symbol that
fails is omitted (the Worker's rule).

FAIL CLOSED: if fewer than half the universe answers, or either
board set has fewer than 12 entries, the script exits non-zero
and writes nothing — yesterday's good snapshot stays live.

Usage: python3 build_quotes_snapshot.py [output-path]
Reads finance-chart-daily.json from beside this script, else the
current directory (its series map is the universe: site key ->
Yahoo symbol). No secrets, no API keys.
"""

import json
import os
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

UA = "Mozilla/5.0 (compatible; futures-board/2.0)"
UPSTREAM_HOSTS = ["query2", "query1"]

# The Worker's exact SETS table (live-quote-worker/src/index.js):
# 16 instruments per set, same keys, names, symbols, decimals, unit.
SETS = {
    "market": [
        {"key": "spx", "name": "S&P 500", "symbol": "^GSPC", "decimals": 1},
        {"key": "ndx", "name": "Nasdaq", "symbol": "^NDX", "decimals": 1},
        {"key": "dow", "name": "Dow", "symbol": "^DJI", "decimals": 0},
        {"key": "rut", "name": "Russell", "symbol": "^RUT", "decimals": 1},
        {"key": "vix", "name": "VIX", "symbol": "^VIX", "decimals": 1},
        {"key": "tnx", "name": "10-Yr Yield", "symbol": "^TNX", "decimals": 2, "unit": "pct"},
        {"key": "dollar", "name": "Dollar", "symbol": "DX-Y.NYB", "decimals": 1},
        {"key": "euro", "name": "Euro", "symbol": "EURUSD=X", "decimals": 3},
        {"key": "gold", "name": "Gold", "symbol": "GC=F", "decimals": 1},
        {"key": "silver", "name": "Silver", "symbol": "SI=F", "decimals": 1},
        {"key": "copper", "name": "Copper", "symbol": "HG=F", "decimals": 1},
        {"key": "oil", "name": "Oil", "symbol": "CL=F", "decimals": 1},
        {"key": "brent", "name": "Brent", "symbol": "BZ=F", "decimals": 1},
        {"key": "natgas", "name": "Nat Gas", "symbol": "NG=F", "decimals": 1},
        {"key": "corn", "name": "Corn", "symbol": "ZC=F", "decimals": 1},
        {"key": "wheat", "name": "Wheat", "symbol": "ZW=F", "decimals": 1},
    ],
    "futures": [
        {"key": "spx", "name": "S&P 500", "symbol": "ES=F", "decimals": 1},
        {"key": "ndx", "name": "Nasdaq", "symbol": "NQ=F", "decimals": 1},
        {"key": "dow", "name": "Dow", "symbol": "YM=F", "decimals": 0},
        {"key": "rut", "name": "Russell", "symbol": "RTY=F", "decimals": 1},
        {"key": "vix", "name": "VIX", "symbol": "^VIX", "decimals": 1},
        {"key": "tnx", "name": "10-Yr Yield", "symbol": "^TNX", "decimals": 2, "unit": "pct"},
        {"key": "dollar", "name": "Dollar", "symbol": "DX-Y.NYB", "decimals": 1},
        {"key": "euro", "name": "Euro", "symbol": "EURUSD=X", "decimals": 3},
        {"key": "gold", "name": "Gold", "symbol": "GC=F", "decimals": 1},
        {"key": "silver", "name": "Silver", "symbol": "SI=F", "decimals": 1},
        {"key": "copper", "name": "Copper", "symbol": "HG=F", "decimals": 1},
        {"key": "oil", "name": "Oil", "symbol": "CL=F", "decimals": 1},
        {"key": "brent", "name": "Brent", "symbol": "BZ=F", "decimals": 1},
        {"key": "natgas", "name": "Nat Gas", "symbol": "NG=F", "decimals": 1},
        {"key": "corn", "name": "Corn", "symbol": "ZC=F", "decimals": 1},
        {"key": "wheat", "name": "Wheat", "symbol": "ZW=F", "decimals": 1},
    ],
}


def _num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def fetch_quote(host, symbol):
    """One Yahoo v8 chart fetch + the Worker's fetchQuote derivation."""
    url = (
        "https://" + host + ".finance.yahoo.com/v8/finance/chart/"
        + urllib.parse.quote(symbol, safe="")
        + "?range=1d&interval=1m&includePrePost=true"
    )
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as res:
        data = json.loads(res.read().decode("utf-8"))
    result = None
    try:
        result = data["chart"]["result"][0]
    except (KeyError, IndexError, TypeError):
        result = None
    meta = result.get("meta") if result else None
    if not meta or not _num(meta.get("regularMarketPrice")):
        raise ValueError("no meta")
    prev = meta.get("chartPreviousClose")
    if not _num(prev):
        prev = meta.get("previousClose")
    if not _num(prev) or prev == 0:
        raise ValueError("no prev close")

    # The freshest price wins: the last non-null 1-minute close
    # when it is newer than the regular-market timestamp, else
    # the meta price itself.
    price = meta["regularMarketPrice"]
    quote_time = meta.get("regularMarketTime") if _num(meta.get("regularMarketTime")) else None
    ind = None
    try:
        ind = result["indicators"]["quote"][0]
    except (KeyError, IndexError, TypeError):
        ind = None
    ts = result.get("timestamp") if result else None
    if ind and isinstance(ind.get("close"), list) and isinstance(ts, list):
        closes = ind["close"]
        for i in range(len(closes) - 1, -1, -1):
            if _num(closes[i]):
                if quote_time is None or ts[i] > quote_time:
                    price = closes[i]
                    quote_time = ts[i]
                break

    # The day's range from its own 1-minute bars; the meta's
    # regular-session range is the fallback when no bars came back.
    day_high = None
    day_low = None
    if ind and isinstance(ind.get("high"), list) and isinstance(ind.get("low"), list):
        for v in ind["high"]:
            if _num(v) and (day_high is None or v > day_high):
                day_high = v
        for v in ind["low"]:
            if _num(v) and (day_low is None or v < day_low):
                day_low = v
    if day_high is None and _num(meta.get("regularMarketDayHigh")):
        day_high = meta["regularMarketDayHigh"]
    if day_low is None and _num(meta.get("regularMarketDayLow")):
        day_low = meta["regularMarketDayLow"]

    return {
        "price": price,
        "prev_close": prev,
        "change_pct": (price - prev) / prev * 100,
        "quote_time": quote_time,
        "day_high": day_high,
        "day_low": day_low,
    }


def fetch_quote_any_host(symbol):
    last_err = None
    for host in UPSTREAM_HOSTS:
        try:
            return fetch_quote(host, symbol)
        except Exception as e:  # noqa: BLE001 — the Worker's rule: try the next host
            last_err = e
    raise last_err if last_err else ValueError("no upstream")


def load_universe():
    here = os.path.dirname(os.path.abspath(__file__))
    for path in (os.path.join(here, "finance-chart-daily.json"),
                 os.path.join(os.getcwd(), "finance-chart-daily.json")):
        if os.path.exists(path):
            with open(path) as fh:
                daily = json.load(fh)
            series = daily.get("series") or {}
            keys = {}
            for key, entry in series.items():
                sym = entry.get("symbol") if isinstance(entry, dict) else None
                if sym:
                    keys[key] = sym
            if keys:
                return keys
    raise SystemExit("finance-chart-daily.json not found beside the script or in the cwd")


def main(argv):
    out_path = argv[1] if len(argv) > 1 else "quotes-snapshot.json"
    keys = load_universe()
    symbols = sorted(set(keys.values()))
    # Board symbols ride the same fetch even if the daily file's
    # universe ever drops one of them.
    for set_entries in SETS.values():
        for inst in set_entries:
            if inst["symbol"] not in symbols:
                symbols.append(inst["symbol"])
    total = len(symbols)

    quotes = {}
    with ThreadPoolExecutor(max_workers=16) as pool:
        for sym, quote in zip(symbols, pool.map(
                lambda s: _try(s), symbols)):
            if quote is not None:
                quotes[sym] = quote

    failed = [s for s in symbols if s not in quotes]
    if failed:
        print("omitted (fetch failed): %s" % ", ".join(failed), file=sys.stderr)

    # FAIL CLOSED — write nothing on a thin answer. The threshold
    # is the daily file's universe itself (the board-only extras
    # fetched alongside do not count toward it).
    universe_symbols = set(keys.values())
    answered_universe = len([s for s in universe_symbols if s in quotes])
    if answered_universe < len(universe_symbols) / 2.0:
        print("FAIL CLOSED: only %d of %d universe symbols answered" % (
            answered_universe, len(universe_symbols)), file=sys.stderr)
        return 1

    board = {}
    for set_name, set_entries in SETS.items():
        entries = []
        for inst in set_entries:
            q = quotes.get(inst["symbol"])
            if not q:
                continue
            entry = {
                "key": inst["key"],
                "name": inst["name"],
                "symbol": inst["symbol"],
                "price": q["price"],
                "prev_close": q["prev_close"],
                "change": q["price"] - q["prev_close"],
                "change_pct": q["change_pct"],
                "quote_time": q["quote_time"],
                "decimals": inst["decimals"],
            }
            if "unit" in inst:
                entry["unit"] = inst["unit"]
            entries.append(entry)
        board[set_name] = entries
        if len(entries) < 12:
            print("FAIL CLOSED: board set %s has only %d entries" % (set_name, len(entries)),
                  file=sys.stderr)
            return 1

    doc = {
        "schema": "quotes-snapshot/v1",
        "generated_at": int(time.time()),
        "source": "Yahoo Finance v8 chart API — the futures Worker's own feed",
        "board": board,
        "quotes": quotes,
        "keys": keys,
    }
    tmp_path = out_path + ".tmp"
    with open(tmp_path, "w") as fh:
        json.dump(doc, fh, separators=(",", ":"))
    os.replace(tmp_path, out_path)
    print("wrote %s: %d quotes, board market=%d futures=%d" % (
        out_path, len(quotes), len(board["market"]), len(board["futures"])))
    return 0


def _try(symbol):
    try:
        return fetch_quote_any_host(symbol)
    except Exception:  # noqa: BLE001 — a failed symbol is omitted, the Worker's rule
        return None


if __name__ == "__main__":
    sys.exit(main(sys.argv))
