"""Intraday sessions for the Finance page's 1D / 1W chart views.

Built by fetch_chart_data.py at the end of its run (the workflow
already runs that script; this module is imported lazily there so
a failure here can never touch the chart files). Writes
finance-intraday.json beside the chart files:

  For each of the chart's primary series — Johnny's 19 stocks,
  the four benchmarks (SPX, IXIC, GOLD, BTC) and the band's 12
  instruments — the last five trading sessions of 1-minute bars
  inside the US trading session as the exchanges now run it
  (23/5, from 2026-12-06): a session opens at 21:00 ET the prior
  evening (the overnight session), runs through pre-market, the
  regular session and after-hours, and ends at 20:00 ET, with
  the week running Sunday 21:00 to Friday 20:00 (Yahoo v8 with
  includePrePost). Bars are bucketed by TRADE DATE: a print at
  21:00-24:00 ET belongs to the next calendar day's session,
  exactly as the exchanges date it. The chart's Daily 1D view
  draws the most recent session in this file; 1W draws all
  five — each session one continuous history across the night,
  never a separate series and never a gap.

Why 1-minute bars: at 5 minutes Yahoo's extended-hours bars stop
at 19:00 (proven on NVDA, 2026-11-23: the 5m series ends at the
18:55 bar while the 1m series runs to 19:59). Only the 1m series
covers the session to 20:00.

What the source does and does not carry, proven the same day:
  - Prices: real pre/post trades, every liquid name checked.
  - Volume: Yahoo reports 0 for extended-hours bars at both 1m
    and 5m — the volume in this file is the regular session's
    (09:30-16:00) only, and the chart says so.
  - The cash indexes (^GSPC, ^IXIC) print no extended-hours bars
    at all: their sessions here are the regular session only.
  - Futures, FX and Bitcoin trade around the clock; this file
    keeps only each US session's span (21:00 ET the prior
    evening to 20:00 ET), so every series in the file is the
    same "US session day" the chart draws. Bars in the daily
    20:00-21:00 ET pause, and bars carrying a non-session
    trade date (weekends, NYSE full closures), are not kept —
    with one exception the calendar forces: a session's
    overnight segment opens at 21:00 on the evening before it,
    even when that evening is itself a closure date (the
    night of Thanksgiving opens Friday's session).

Yahoo serves only the last ~7 days of 1-minute bars, so each run
merges its pull into the previous file (new bars win) before
trimming back to the last five sessions — the same keep-what-
you-have discipline as the daily file: a series whose fetch
fails keeps its previous sessions, and a run that builds
nothing leaves the previous file untouched.

The file is a snapshot of completed (or, on a weekday evening,
still-forming) sessions — never a live feed. The chart labels
every intraday view with its session date.
"""

import json
import os
import time
from datetime import datetime, time as dtime, timedelta, timezone

import requests

try:
    from zoneinfo import ZoneInfo
    ET = ZoneInfo("America/New_York")
except Exception:  # no tzdata on the runner: fixed EST, and say so
    from datetime import timezone as _tz
    ET = _tz(timedelta(hours=-5))

INTRA_OUT_FILE = "finance-intraday.json"
SCHEMA = "finance-intraday/v1"
HEADERS = {"User-Agent": "Mozilla/5.0 (onealjb93.github.io chart updater)"}
HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]

# The chart's primary set: Johnny's 19, the four benchmarks the
# indicator also runs on, and the band's 12 instruments. The
# Nasdaq-100 long tail and the VIX stay on the daily views —
# their 1D / 1W buttons fall back to daily bars, as designed.
PRIMARY_KEYS = {
    "SPX", "IXIC", "GOLD", "BTC",
    "GOOGL", "ASST", "CIFR", "SPCX", "NBIS", "IREN", "AAOI",
    "NVDA", "AMD", "PLTR", "MU", "TSLA", "MSTR", "TSM", "LLY",
    "WM", "COST", "JPM", "WMT",
    "DOW", "RUT", "TNX", "DOLLAR", "EURO", "SILVER", "COPPER",
    "OIL", "BRENT", "NATGAS", "CORN", "WHEAT",
}
SESSIONS_KEPT = 5
FETCH_DAYS_BACK = 7.2        # Yahoo serves ~7 days of 1m bars.
# Window shape matters (proven 2026-12-31): a period1/period2
# window SHORTER than 7 days returns ZERO bars for the futures
# symbols (GC=F, SI=F, CL=F, ...) while equities answer normally
# — every commodity intraday fetch failed "no bars inside the
# session window" for three straight runs and the verify gate
# held the whole publish on GOLD. A 7.2-day window answers for
# both, and windows past ~7.5 days return zero for everything
# (Yahoo's 1m retention wall), so 7.2 sits inside the one
# window shape that serves every symbol.
FETCH_SLEEP = 0.5            # be polite to the endpoint

# --- the 23/5 session rule (2026-12-06) -------------------------
# A session day is a weekday that is not an NYSE full closure
# (the same table verify_market_data.py carries — keep the two
# in sync; early closes still trade, so only full closures are
# listed). A session's span is [21:00 ET the prior evening,
# 20:00 ET on the day); a timestamp's trade date is its ET
# calendar date, plus one day at/after 21:00 ET.
NYSE_HOLIDAYS = {
    2025: ["01-01", "01-20", "02-17", "04-18", "05-26", "06-19",
           "07-04", "09-01", "11-27", "12-25"],
    2026: ["01-01", "01-19", "02-16", "04-03", "05-25", "06-19",
           "07-03", "09-07", "11-26", "12-25"],
    2027: ["01-01", "01-18", "02-15", "03-26", "05-31", "06-18",
           "07-05", "09-06", "11-25", "12-24"],
    2028: ["01-17", "02-21", "04-14", "05-29", "06-19", "07-04",
           "09-04", "11-23", "12-25"],
}
_HOLIDAY_SET = {("%d-%s" % (y, md)) for y, mds in NYSE_HOLIDAYS.items()
                for md in mds}
OVERNIGHT_START_MIN = 21 * 60   # 21:00 ET: the next trade date opens
SESSION_END_MIN = 20 * 60       # 20:00 ET: the session ends


def is_session_day(day):
    return day.weekday() < 5 and day.isoformat() not in _HOLIDAY_SET


def is_closure_day(day):
    """A weekday the exchanges are fully closed (a holiday)."""
    return day.weekday() < 5 and day.isoformat() in _HOLIDAY_SET


def next_session_day(day):
    """The first session day strictly after a calendar day."""
    nxt = day + timedelta(days=1)
    while not is_session_day(nxt):
        nxt += timedelta(days=1)
    return nxt


def trade_date_for(dt_et):
    """The trade date a moment belongs to, or None when no
    session owns the moment (the daily pause, the weekend gap).

    The exchanges' dating, case by case:
      - 20:00-21:00 ET is the daily pause: no session owns it.
      - At/after 21:00 an evening opens the next session when
        the next calendar day is a session day (the normal
        night, Sunday's week open included) — or when the
        evening itself is a closure date, the exchanges
        reopening at 21:00 on the closure date for the session
        that follows it (a Friday closure opens Monday's
        session on Friday night). Any other evening — the
        night before a closure, a plain Friday or Saturday
        night — opens nothing.
      - 00:00-04:00 is the tail of the session the prior
        evening opened: its trade date is today's when today
        is a session day, else the session a closure-date
        evening opened (the Saturday-morning tail of a Friday
        closure's reopening belongs to Monday).
      - 04:00-20:00 belongs to the calendar day itself, when
        it is a session day.
    """
    day = dt_et.date()
    mins = dt_et.hour * 60 + dt_et.minute
    if SESSION_END_MIN <= mins < OVERNIGHT_START_MIN:
        return None
    if mins >= OVERNIGHT_START_MIN:
        nxt = day + timedelta(days=1)
        if is_session_day(nxt):
            return nxt
        if is_closure_day(day):
            return next_session_day(day)
        return None
    if mins < 4 * 60:
        if is_session_day(day):
            return day
        prev = day - timedelta(days=1)
        if is_closure_day(prev):
            return next_session_day(prev)
        return None
    return day if is_session_day(day) else None


def session_span(day):
    """(start, end) aware ET datetimes of a session day's
    NORMAL span: 21:00 the prior evening to 20:00 on the day
    (exclusive). After a closure the evening piece can start
    earlier (21:00 on the closure date); trade_date_for is
    the authority — this span is the common case, used for
    proof windows."""
    start = datetime.combine(day - timedelta(days=1),
                             dtime(21, 0), tzinfo=ET)
    end = datetime.combine(day, dtime(20, 0), tzinfo=ET)
    return start, end


def in_session_span(dt_et):
    """True when a moment sits inside a live session — the
    refresher's gate and the bar filter share this rule."""
    return trade_date_for(dt_et) is not None


def _noop(msg):
    pass


def fetch_intraday_bars(symbol, session, log=_noop):
    """1-minute bars for one symbol: {trade_date_iso: [[ts, o, h, l, c, v]]}.

    Only bars inside a session's span (21:00 ET the prior
    evening to 20:00 ET on a session day, bucketed by trade
    date) are kept. Bars with no close are skipped; a missing
    open/high/low falls back to the close and a missing volume
    is 0 — the daily fetch's conventions.
    """
    now = datetime.now(timezone.utc)
    p2 = int(now.timestamp()) + 300
    p1 = int((now - timedelta(days=FETCH_DAYS_BACK)).timestamp())
    last_exc = None
    data = None
    for host in HOSTS:
        url = "https://%s/v8/finance/chart/%s" % (host, symbol)
        try:
            resp = session.get(
                url,
                params={"period1": p1, "period2": p2,
                        "interval": "1m", "includePrePost": "true",
                        "events": "div,split"},
                headers=HEADERS, timeout=30)
            resp.raise_for_status()
            data = resp.json()
        except Exception as exc:  # try the mirror host before giving up
            last_exc = exc
            continue
        break
    if data is None:
        raise last_exc if last_exc else ValueError("no host answered")
    result = (data.get("chart") or {}).get("result") or []
    if not result:
        err = (data.get("chart") or {}).get("error") or {}
        raise ValueError("no chart result: %s" % err)
    quote = result[0].get("indicators", {}).get("quote", [{}])[0]
    stamps = result[0].get("timestamp") or []
    opens = quote.get("open") or []
    highs = quote.get("high") or []
    lows = quote.get("low") or []
    closes = quote.get("close") or []
    vols = quote.get("volume") or []

    def num(arr, i, fallback):
        v = arr[i] if i < len(arr) else None
        return float(v) if v is not None else fallback

    by_date = {}
    for i, ts in enumerate(stamps):
        close = closes[i] if i < len(closes) else None
        if close is None or close <= 0:
            continue  # no close, no bar
        dt = datetime.fromtimestamp(ts, tz=timezone.utc).astimezone(ET)
        td = trade_date_for(dt)
        if td is None:
            continue  # no session owns this print (pause, weekend,
            # closure) — it belongs to no session in this file
        vol = vols[i] if i < len(vols) and vols[i] is not None else 0
        bar = [int(ts), round(num(opens, i, float(close)), 4),
               round(num(highs, i, float(close)), 4),
               round(num(lows, i, float(close)), 4),
               round(float(close), 4), int(vol)]
        by_date.setdefault(td.isoformat(), []).append(bar)
    for bars in by_date.values():
        bars.sort(key=lambda b: b[0])
    return by_date


def _merge_sessions(previous_entry, fresh_by_date):
    """Merge a fresh pull into a series' stored sessions.

    Bars are keyed by timestamp (new wins); the result is the
    last SESSIONS_KEPT session dates, oldest first, each with its
    coverage line: [first "HH:MM", last "HH:MM", bar count] in ET.
    """
    by_date = {}
    if previous_entry:
        for sess in previous_entry.get("sessions") or []:
            # A stored session dated on a non-session day can
            # only be a legacy calendar-bucketed artefact (the
            # pre-23/5 file dated always-on instruments'
            # weekend bars by calendar day); it belongs to no
            # session under the trade-date rule and is dropped
            # at merge rather than carried until it ages out.
            try:
                sess_day = datetime.strptime(
                    sess["date"], "%Y-%m-%d").date()
            except Exception:
                continue
            if not is_session_day(sess_day):
                continue
            by_date[sess["date"]] = {b[0]: b for b in sess["bars"]}
    for d, bars in (fresh_by_date or {}).items():
        slot = by_date.setdefault(d, {})
        for b in bars:
            slot[b[0]] = b
    dates = sorted(d for d, slot in by_date.items() if slot)
    dates = dates[-SESSIONS_KEPT:]
    sessions, coverage = [], {}
    for d in dates:
        bars = [by_date[d][ts] for ts in sorted(by_date[d])]
        sessions.append({"date": d, "bars": bars})

        def hhmm(ts):
            dt = datetime.fromtimestamp(ts, tz=timezone.utc).astimezone(ET)
            return "%02d:%02d" % (dt.hour, dt.minute)

        coverage[d] = [hhmm(bars[0][0]), hhmm(bars[-1][0]), len(bars)]
    return sessions, coverage


def build_intraday_file(d_series, out_dir, log=_noop, session=None):
    """Write finance-intraday.json into out_dir. Returns True if written.

    d_series is fetch_chart_data's daily series dict (page key ->
    {"name", "symbol", ...}); only PRIMARY_KEYS are pulled.
    Failure-isolated per series: a failed fetch keeps the series'
    previous sessions; if nothing at all could be built and no
    previous file exists, nothing is written.
    """
    if session is None:
        session = requests.Session()
    out_path = os.path.join(out_dir, INTRA_OUT_FILE)
    previous = None
    if os.path.exists(out_path):
        try:
            with open(out_path) as fh:
                previous = json.load(fh)
        except Exception as exc:
            log("  intraday: previous %s unreadable (%s) — rebuilding "
                "from the fresh pull alone." % (INTRA_OUT_FILE, exc))
            previous = None
    prev_series = (previous or {}).get("series") or {}

    keys = [k for k in d_series if k in PRIMARY_KEYS]
    missing = sorted(PRIMARY_KEYS - set(d_series))
    if missing:
        log("  intraday: %d primary keys absent from the daily series "
            "(%s) — skipped." % (len(missing), ", ".join(missing)))
    series, failed, kept = {}, [], 0
    for key in keys:
        entry_meta = d_series[key]
        symbol = entry_meta.get("symbol") or key
        try:
            fresh = fetch_intraday_bars(symbol, session, log)
            if not fresh:
                raise ValueError("no bars inside the session window")
        except Exception as exc:
            failed.append(key)
            if key in prev_series:
                kept += 1
                series[key] = prev_series[key]
                log("  intraday FAILED for %s (%s) — keeping its "
                    "previous sessions." % (key, exc))
            else:
                log("  intraday FAILED for %s (%s) — no previous "
                    "sessions to keep; the chart falls back to daily "
                    "bars for it." % (key, exc))
            continue
        sessions, coverage = _merge_sessions(prev_series.get(key), fresh)
        series[key] = {"name": entry_meta.get("name") or key,
                       "symbol": symbol,
                       "sessions": sessions, "coverage": coverage}
        last = sessions[-1]
        log("  intraday %s: %d sessions, latest %s (%d bars, %s-%s ET)"
            % (key, len(sessions), last["date"],
               len(last["bars"]), coverage[last["date"]][0],
               coverage[last["date"]][1]))
        time.sleep(FETCH_SLEEP)

    if not series:
        log("  intraday: nothing built and no previous file — "
            "writing nothing; the chart's 1D / 1W stay on daily bars.")
        return False
    # Honesty guard (2026-11-23): if every series' latest session
    # is byte-for-byte the previous file's (same date, same bar
    # count) — every fetch failed, or the market was closed and
    # the pull returned the same sessions — do not rewrite the
    # file with a fresh generated_at over old data. The previous
    # file stands, timestamp and all, so staleness stays visible.
    def _sig(srs):
        out = {}
        for k, v in srs.items():
            sess = v.get("sessions") or []
            if sess:
                out[k] = (sess[-1]["date"], len(sess[-1]["bars"]))
        return out
    if previous is not None and _sig(series) == _sig(prev_series):
        log("  intraday: no series advanced past the previous "
            "file — leaving it untouched rather than restamp "
            "old sessions as fresh.")
        return False
    through = max(s["sessions"][-1]["date"] for s in series.values())
    doc = {
        "schema": SCHEMA,
        "generated_at": datetime.now(timezone.utc).strftime(
            "%Y-%m-%dT%H:%M:%SZ"),
        "source": "Yahoo Finance v8 chart API, 1-minute bars with "
                  "includePrePost (extended hours)",
        "interval": "1m",
        "window": "Sessions 21:00 ET (prior evening) - 20:00 ET, "
                  "Sun 21:00 - Fri 20:00 America/New_York",
        "note": "The last five sessions in this file when it was "
                "built — a snapshot, refreshed weekday evenings, "
                "never a live feed. Extended-hours volume is not "
                "carried by the source (it reports 0 outside "
                "09:30-16:00), so volume here is the regular "
                "session's. The cash indexes print no extended-"
                "hours bars: their sessions are 09:30-16:00 only.",
        "through": through,
        "series": series,
    }
    tmp = out_path + ".tmp"
    with open(tmp, "w") as fh:
        json.dump(doc, fh, separators=(",", ":"))
    os.replace(tmp, out_path)
    log("Wrote %s (%d instruments, through %s%s)."
        % (out_path, len(series), through,
           ", failed: " + ", ".join(failed) if failed else ""))
    return True


if __name__ == "__main__":
    # Standalone test run: build from a finance-chart-daily.json
    # (path as argv[1], or ./finance-chart-daily.json) into argv[2]
    # (or the same directory). Production never runs this — the
    # hook in fetch_chart_data.py imports build_intraday_file.
    import sys
    daily_path = sys.argv[1] if len(sys.argv) > 1 else "finance-chart-daily.json"
    out_dir = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(
        os.path.abspath(daily_path))
    with open(daily_path) as fh:
        daily = json.load(fh)
    ok = build_intraday_file(daily["series"], out_dir,
                             log=lambda m: print(m, flush=True))
    sys.exit(0 if ok else 1)
