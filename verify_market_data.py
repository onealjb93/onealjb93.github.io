#!/usr/bin/env python3
"""Step 2 of the market-data automation: verify correctness
BEFORE anything publishes (Johnny's rule, 2026-11-24).

Step 1 (the builders) produces the files; this step runs in the
same workflow run, after every builder and before the commit
step, and the commit is gated on it: exit 1 here means no
commit, yesterday's good data stays live, and the run fails
loudly. Internal consistency alone cannot catch a wrong feed,
so alongside recomputation this suite cross-checks a sample of
prices against independent sources.

Checks (each failure prints one plain line and fails the run):
  CALENDAR   finance-chart-daily.json's `through` is the last
             completed US session (weekend/holiday aware), and
             every headline series ends there — with one
             exception: BTC trades every calendar day, so
             `through` (the max over all series) may sit past
             the session when every day inside the lead is a
             non-session day; then session-bound series are
             judged against the session date and BTC against
             `through` itself. A lead spanning a session day
             still fails — that is a missing session, not a
             holiday.
             STAMP (Johnny's ruling, 2026-12-08): the builder
             now stamps the session itself (the SPX series' last
             bar), so the lead acceptance above is retired —
             `through` must equal the last completed session
             exactly, and BTC is judged against the calendar:
             it must reach the session, may lead it only over
             non-session days, and may not pass the last
             completed calendar day.
  BARS       per series: dates strictly increasing, OHLC
             ordered, closes positive, no unexplained jump in
             the last bar, last close in line with its own
             trailing history.
  DOTS       buy/sell/score_buys are sorted, unique, disjoint,
             and every dot date is a bar date.
  RECOMPUTE  the indicator is recomputed from the built bars +
             P/E arrays + VIX with the builder's own functions
             (imported from fetch_chart_data.py beside this
             file): exact equality for ordinary series; the
             earnings universe's documented subset relations
             (B1 unions buys in, S4/R2 veto sells out); the
             one-run P/E carry reproduced from the previous
             committed file when git can supply it.
  BTC        btc-state.json: headline score = the mean of its
             four parts; band agrees with the 7.79 / 92.91
             thresholds; score_series and spiral closes are
             date-aligned (the page maps dots by date — a
             one-day shift here is dots on wrong days).
  RUNGS      every fine file (fine5/15/30/60) agrees with the
             daily file: same through date, fresh stamp,
             increasing timestamps.
  CROSSCHECK latest closes against independent sources,
             date-matched: SPX vs FRED SP500 (0.35%), IXIC vs
             FRED NASDAQCOM (0.35%), VIX vs FRED VIXCLS (1.0%),
             BTC vs Coinbase daily candles (1.0%), GOLD vs the
             next COMEX contract month's daily returns via
             Yahoo plus a Nasdaq GLD range witness (1.5
             percentage points — rebuilt 2026-12-10: a futures
             close is the 13:30 ET settlement and an ETF close
             is the 16:00 ET equity close, so close-to-close
             returns across the two are not like-for-like;
             see the GOLD leg in check_crosscheck),
             and a rotating sample of 8 tickers vs Nasdaq
             official history (0.5%). FRED and Nasdaq matched
             Yahoo to the penny on the calibration day
             (2026-11-24); the tolerances sit far above vendor
             noise and far below any wrong-symbol or
             wrong-feed error.
             FALLBACK (Johnny, 2026-11-26): if — and only if —
             a FRED index leg cannot be reached after its
             retries, that leg falls back to the index's own
             publisher: SPX and VIX to CBOE's published daily
             index prices, IXIC to Nasdaq's official index
             history (COMP). Same tolerances, same comparison;
             the fallback sources are independent of Yahoo
             (the builders' feed) and matched the FRED-verified
             closes to the penny on the calibration day. A leg
             verified by fallback says so loudly in the log
             and in verification-report.json; if the fallback
             also fails or disagrees, the leg still fails.
             Any other source that cannot be reached after
             retries fails its leg loudly — an unchecked
             night is not a silent night.
             CBOE FALLBACK (2026-12-18): the Nasdaq-backed
             equity legs (the GLD witness, the rotating ticker
             sample, and the IXIC leg's ONEQ returns) gained
             CBOE's delayed-quotes daily history as the named
             fallback ahead of Alpha Vantage, after Nasdaq's
             edge proved unreachable from the runner's egress
             in every transport while answering elsewhere.
             CBOE is keyless, so the gate no longer stands or
             falls on the updater's shared Alpha Vantage
             quota; the comparisons, tolerances and freshness
             demands it feeds are unchanged, and every use is
             noted loudly like every other fallback.
  HOLIDAY    (Johnny, 2026-11-26): when the run date is not
             an NYSE session day, the intraday file and the
             BTC/VIX fine rungs may sit ahead of the daily
             through — BTC trades through the holiday and the
             VIX rung stamps follow the intraday build, while
             the daily file correctly ends at the last
             session. The lead may span several calendar days
             when every day inside it is a non-session day
             (a Sunday run: Saturday + Sunday past Friday's
             session — amended 2026-12-06, see _holiday_lead);
             a lead spanning a session day fails, a lag
             fails, and any other series ahead of the daily
             through fails. Every other bound is unchanged:
             on session days the equality is exact.
             DAILY LEAD (2026-11-28): the same shape inside the
             daily file itself — on the Thanksgiving 2026 run
             the daily `through` itself was the holiday (BTC's
             bar), and the strict session equality failed a
             correct build 95 ways and blocked the publish.
             The daily through may now lead the last session
             only over non-session days (see CALENDAR), and
             the intraday/rungs/cross-check anchors follow the
             session date on such a run.
             IN-PROGRESS (Johnny, 2026-12-04): the mirror shape
             on a session day — a run that verifies before the
             run day's 16:00 ET close (a delayed schedule, a
             morning re-dispatch) finds the intraday file and
             the fine rungs carrying the run day itself, the
             session still in progress, while the daily file
             correctly ends at the last completed session. The
             siblings may carry that one in-progress session —
             exactly the next session after the daily through,
             never any other date — while the daily file is
             still judged against the last completed session
             itself. A lag still fails, a lead past the run
             day still fails, and a daily file behind the last
             completed session still fails its calendar check.
  EVENING    (2026-12-14): the weekday-evening form of the
  OVERNIGHT  23/5 overnight shape. The intraday builder's
             trade-date rule dates any bar at/after 21:00 ET
             to the NEXT session, every day — so a run that
             verifies on a session day at/after 21:00 ET finds
             the intraday file carrying exactly the next
             session past the daily through. Accepted only in
             that exact shape (next session after both the run
             day and the daily through, run verifiably at/after
             21:00 ET); the Sunday form above and this one are
             the same rule on different run days.
  HELD       (2026-11-29, freshness Phase 3): a non-headline
             series that ends before the session is publishable
             only as a DECLARED hold — named in the daily file's
             "held" map with a through equal to its own last
             bar, a reason, and its first-held date. An
             undeclared lag now fails at any size (before
             decoupling, a lag of up to 3 sessions passed
             silently — that hole is closed); a held entry for
             a headline series, for a series that is not
             lagging, or whose through does not match its last
             bar, also fails. Held series still pass every
             other check here, RECOMPUTE included: their dots
             must recompute from their own closes. The map is
             copied verbatim into verification-report.json as
             "held_series".
  RUNG HOLD  (Johnny's ruling, 2026-12-05): the mirror of
             HELD one layer down. A non-headline, non-Johnny
             series whose DAILY series is current through the
             session but whose fine rungs lag — its intraday
             source served no bars past an earlier date, so
             the fine builder's anti-regression guard kept the
             previously published rung files untouched — is
             publishable as a DECLARED RUNG HOLD. The gate
             proves the keep: the rung file on disk must be
             byte-identical to the previously committed file
             (a fresh write ending early is a wrong rung, not
             a hold, and still fails). The hold is named
             loudly in the log and copied into
             verification-report.json as "held_rungs" (series,
             rungs, the rungs' through date, the daily
             through, the reason). Only the lag itself and the
             kept file's generated_at age are excused; every
             other rung check (schema, key mapping, bar order,
             internal through agreement) still runs on the
             held file and still fails it. A series held at
             the DAILY layer composes with this shape since
             2026-12-14: its rungs lag for the same cause as
             its daily series (the source served no newer
             data at either layer), so its kept rungs are
             judged by the same byte-identity proof (see
             check_rungs); a differing rung file for a daily-
             held series is a fresh write ending early and
             still fails.

Usage (workflow):  python verify_market_data.py
Local/tests:       --dir DIR (artifact directory; default cwd)
                   --prev PATH (previous daily file for the
                     P/E carry; default: git show HEAD:)
                   --allow-partial-rungs (test fixtures only)
                   --skip-crosscheck (fixture runs only)
Exit 0 = verified. Exit 1 = failures printed, one per line.
"""

import csv
import hashlib
import io
import json
import os
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
    ET = ZoneInfo("America/New_York")
except Exception:  # no tzdata: fixed EST, the builders' own fallback
    from datetime import timezone as _tz
    ET = _tz(timedelta(hours=-5))

# ------------------------------------------------------------- calendar
# NYSE full-day closures. Early closes still trade, so only
# full closures belong here.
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


def is_session(day):
    return day.weekday() < 5 and day.isoformat() not in _HOLIDAY_SET


def last_completed_session(now_et):
    """The last US session whose 16:00 ET close is complete."""
    day = now_et.date()
    if is_session(day) and now_et.time() >= datetime.min.time().replace(hour=16):
        return day
    day -= timedelta(days=1)
    while not is_session(day):
        day -= timedelta(days=1)
    return day


def prev_session(day):
    day -= timedelta(days=1)
    while not is_session(day):
        day -= timedelta(days=1)
    return day


def sessions_between(a, b):
    """Session days in (a, b]; negative if b < a."""
    if a == b:
        return 0
    if b < a:
        return -sessions_between(b, a)
    n, day = 0, a
    while day < b:
        day += timedelta(days=1)
        if is_session(day):
            n += 1
    return n


# ------------------------------------------------------------- helpers
def d(iso):
    return date.fromisoformat(str(iso)[:10])


class Suite:
    def __init__(self):
        self.failures = []
        self.notes = []

    def fail(self, line):
        self.failures.append(line)

    def note(self, line):
        self.notes.append(line)


def load_json(path):
    with open(path, "rb") as fh:
        return json.load(fh)


def _prev_committed_bytes(base_dir, relpath):
    """The previously committed bytes of a file (git show
    HEAD:<path> in the artifact dir), or None when git cannot
    supply them — not a checkout, or the path is untracked.
    The declared rung hold (2026-12-05) uses this to prove a
    lagging rung file is the previous publish kept untouched,
    not a fresh write."""
    try:
        raw = subprocess.run(["git", "show", "HEAD:" + relpath],
                             cwd=base_dir, capture_output=True,
                             timeout=60)
        if raw.returncode == 0:
            return raw.stdout
    except Exception:
        pass
    return None


def fetch_text(url, tries=3, timeout=90):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(
                url, headers={"User-Agent":
                              "Mozilla/5.0 (Macintosh; Intel Mac OS X "
                              "10_15_7) AppleWebKit/537.36 "
                              "(KHTML, like Gecko) Chrome/120.0 "
                              "Safari/537.36",
                              "Accept": "application/json, text/plain, */*"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read().decode("utf-8", "replace")
        except Exception as exc:
            last = exc
            time.sleep(2 * (i + 1))
    raise RuntimeError("unreachable after %d tries (%s)" % (tries, last))


# ------------------------------------------------------------- daily file
HEADLINE_KEYS = ["SPX", "IXIC", "GOLD", "BTC", "VIX"]
PREFERRED_KEYS = ["STRC", "SATS"]  # price-only zone series
JUMP_LIMITS = {"index": 0.15, "btc": 0.35, "commodity": 0.20,
               "preferred": 0.20, "stock": 0.40}


def jump_class(key, fcd):
    if key in ("SPX", "IXIC"):
        return "index"
    if key == "BTC":
        return "btc"
    if key in getattr(fcd, "PREFERRED_KEYS", set()):
        return "preferred"
    if key in getattr(fcd, "BAND_KEYS", set()):
        return "commodity"
    return "stock"


def check_daily(suite, doc, expected_through, fcd):
    f = "finance-chart-daily.json"
    through_raw = doc.get("through")
    if not through_raw:
        suite.fail("%s: no through date" % f)
        return None
    through = d(through_raw)
    # The stamp's meaning (Johnny's ruling, 2026-12-08): the last
    # completed NYSE session present in the file, taken from the
    # equity series (the builder stamps the SPX series' last
    # bar). Before the ruling the builder stamped the max over
    # ALL series, so BTC's weekend bars (BTC trades every
    # calendar day) carried the stamp past the session, and the
    # lead over non-session days was accepted here (the
    # 2026-11-27/28 DAILY LEAD shape). That acceptance is
    # retired: a stamp past the session is the old defect, a
    # stamp behind it is a stale file — both fail. BTC itself
    # is judged in the series loop below against the calendar,
    # never against the stamp.
    if through != expected_through:
        suite.fail("%s: through is %s, but the last completed US "
                   "session is %s (calendar check)"
                   % (f, through, expected_through))
    session_through = expected_through
    series = doc.get("series") or {}
    held = doc.get("held") or {}
    if not isinstance(held, dict):
        suite.fail("%s: \"held\" is not a map of series keys" % f)
        held = {}
    if len(series) < 100:
        suite.fail("%s: only %d series (expected the full "
                   "universe)" % (f, len(series)))
    for key, entry in sorted(series.items()):
        bars = entry.get("bars") or []
        if not bars:
            suite.fail("%s: series %s has no bars" % (f, key))
            continue
        dates = [b[0] for b in bars]
        if dates != sorted(dates) or len(set(dates)) != len(dates):
            suite.fail("%s: series %s bar dates are not strictly "
                       "increasing" % (f, key))
        last_day = d(dates[-1])
        if key != "BTC" and last_day > through:
            suite.fail("%s: series %s ends %s, AFTER the through "
                       "date %s — a future bar" % (f, key, last_day,
                                                   through))
        if key != "BTC" and last_day > session_through:
            suite.fail("%s: series %s ends %s, AFTER the last "
                       "completed session %s — a future bar for a "
                       "session-bound series"
                       % (f, key, last_day, session_through))
        if key == "BTC":
            # BTC trades every calendar day, so it is judged
            # against the calendar (the 2026-12-08 stamp
            # ruling), not the session stamp: it must reach the
            # session, may lead it only over non-session days
            # (its weekend/holiday bars), and may not pass the
            # last completed calendar day — the same day the
            # builder clips its bars to.
            btc_cap = None
            if fcd is not None and hasattr(fcd,
                                           "last_completed_day"):
                _now_utc = datetime.now(timezone.utc)
                btc_cap = fcd.last_completed_day(_now_utc.date(),
                                                 _now_utc)
            if last_day < session_through:
                suite.fail("%s: headline series BTC ends %s, "
                           "before the last completed session "
                           "%s — BTC trades every day, so a lag "
                           "is staleness" % (f, last_day,
                                             session_through))
            elif last_day > session_through and \
                    sessions_between(session_through,
                                     last_day) != 0:
                suite.fail("%s: series BTC ends %s, past the "
                           "last completed session %s across a "
                           "session day — a future bar"
                           % (f, last_day, session_through))
            elif btc_cap is not None and last_day > btc_cap:
                suite.fail("%s: series BTC ends %s, past the "
                           "last completed calendar day %s — a "
                           "future bar" % (f, last_day, btc_cap))
        elif key in HEADLINE_KEYS and last_day != session_through:
            suite.fail("%s: headline series %s ends %s, not the "
                       "through date %s" % (f, key, last_day,
                                            session_through))
        elif key not in HEADLINE_KEYS and last_day < session_through:
            # A lagging series is publishable ONLY as a declared
            # hold (2026-11-29): named in the file's "held" map
            # with a through equal to its own last bar and a
            # reason. An undeclared lag fails at ANY size —
            # before decoupling, a lag of up to 3 sessions
            # passed silently; that hole is closed.
            h = held.get(key)
            if h is None:
                suite.fail("%s: series %s ends %s, %d session(s) "
                           "before through %s, with no declared "
                           "hold in the file's \"held\" map"
                           % (f, key, last_day,
                              sessions_between(last_day,
                                               session_through),
                              session_through))
            elif not isinstance(h, dict) \
                    or h.get("through") != dates[-1] \
                    or not h.get("reason"):
                suite.fail("%s: series %s is declared held, but "
                           "its held entry does not carry its own "
                           "last bar date (%s) and a reason"
                           % (f, key, dates[-1]))
            else:
                suite.note("%s: series %s is a declared hold "
                           "through %s (first held %s) — %s"
                           % (f, key, h["through"],
                              h.get("first_held"), h["reason"]))
        # OHLC sanity + jump on the recent tail.
        for b in bars[-30:]:
            o, h, l, c = (float(b[1]), float(b[2]), float(b[3]),
                          float(b[4]))
            if c <= 0 or l <= 0:
                suite.fail("%s: series %s bar %s has a non-positive "
                           "price (close %s)" % (f, key, b[0], c))
                break
            if not (l <= min(o, c) * 1.0015 and max(o, c) <= h * 1.0015
                    and l <= h):
                suite.fail("%s: series %s bar %s has disordered "
                           "OHLC (o %s h %s l %s c %s)"
                           % (f, key, b[0], o, h, l, c))
                break
        if len(bars) >= 2 and key != "VIX":  # VIX is a volatility
            # index — 40%+ days are its nature, not garbage. Its
            # level is cross-checked against FRED VIXCLS instead.
            prev_c, last_c = float(bars[-2][4]), float(bars[-1][4])
            if prev_c > 0:
                jump = abs(last_c / prev_c - 1)
                limit = JUMP_LIMITS[jump_class(key, fcd)]
                if jump > limit:
                    suite.fail("%s: series %s last close moved "
                               "%+.1f%% in one day (limit %.0f%%) "
                               "with no split explanation in the data"
                               % (f, key, 100 * (last_c / prev_c - 1),
                                  100 * limit))
        if len(bars) >= 61 and key != "VIX":
            import statistics
            med = statistics.median(float(b[4]) for b in bars[-61:-1])
            if med > 0 and not (0.3 * med <= float(bars[-1][4]) <= 3.33 * med):
                suite.fail("%s: series %s last close %s is far "
                           "outside its own trailing 60-day range "
                           "(median %s)" % (f, key, bars[-1][4], med))
        # Dot integrity.
        bar_dates = set(dates)
        seen = {}
        for field in ("buy", "sell", "score_buys"):
            dots = entry.get(field) or []
            if key in PREFERRED_KEYS and field == "buy":
                # Zone-entry semantics: one day can enter up to
                # three zones (Shallow/Deep/Distress) and earns
                # one dot per zone — duplicates are the builder's
                # standing behaviour (STRC 2025-07-30 x2 and SATS
                # 2026-10-20 x2 in the live file, reproduced
                # exactly by the recompute below). Sortedness and
                # the 3-per-date cap still hold.
                counts = {}
                for v in dots:
                    counts[v] = counts.get(v, 0) + 1
                if dots != sorted(dots) or max(
                        counts.values(), default=0) > 3:
                    suite.fail("%s: series %s buy dots are not "
                               "sorted, or one date carries more "
                               "than the three zone entries"
                               % (f, key))
                continue
            if dots != sorted(dots) or len(set(dots)) != len(dots):
                suite.fail("%s: series %s %s dots are not sorted "
                           "and unique" % (f, key, field))
            for dt in dots:
                if dt not in bar_dates:
                    suite.fail("%s: series %s %s dot %s is not a "
                               "bar date" % (f, key, field, dt))
                    break
            seen[field] = set(dots)
        if seen.get("buy", set()) & seen.get("score_buys", set()):
            suite.fail("%s: series %s has a day in both buy and "
                       "score_buys" % (f, key))
        if seen.get("buy", set()) & seen.get("sell", set()):
            suite.fail("%s: series %s has a day in both buy and "
                       "sell" % (f, key))
    # The held map itself is audited: it may only name real,
    # lagging, non-headline series, and each entry's through
    # must be that series' own last bar — the map can never be
    # used to smuggle staleness past the checks above.
    for key in sorted(held):
        h = held[key]
        if key in HEADLINE_KEYS:
            suite.fail("%s: headline series %s appears in the "
                       "\"held\" map — headline series may never "
                       "be held" % (f, key))
        elif key not in series:
            suite.fail("%s: \"held\" names %s, which is not a "
                       "series in the file" % (f, key))
        else:
            bars = (series.get(key) or {}).get("bars") or []
            if not bars:
                continue  # already failed above as bar-less
            if not isinstance(h, dict) \
                    or h.get("through") != bars[-1][0]:
                suite.fail("%s: held entry for %s does not "
                           "carry its last bar date %s as its "
                           "through" % (f, key, bars[-1][0]))
            elif d(bars[-1][0]) >= session_through:
                suite.fail("%s: %s is declared held, but its "
                           "data ends %s — it is not lagging, so "
                           "the hold is false"
                           % (f, key, bars[-1][0]))
    return series


# The treasury class (2026-12-10): MSTR and ASST are judged on
# Bitcoin by the treasury formula, not by the general indicator.
# Their stored buy/sell lists are the formula's, carved into the
# file by carve_treasury_dots.py from treasury-dots.json — the
# same lists the Finance page applies at load — and their
# score_buys are empty (the class's score dots are suppressed).
# The recompute below therefore verifies the class against
# treasury-dots.json itself, not against the general functions:
# the stored record and the page carry the same dots or the
# publish is refused. A missing or unusable dots file means
# empty expected lists — the page's fail-closed mirror.
_TREASURY_CLASS_KEYS = {"MSTR", "ASST"}


def _treasury_dots_expected(key):
    try:
        with open("treasury-dots.json", encoding="utf-8") as fh:
            dots = json.load(fh)
        entry = (dots.get("names") or {}).get(key) or {}
        return (list(entry.get("buy") or []),
                list(entry.get("sell") or []))
    except Exception:
        return [], []


def check_recompute(suite, doc, series, fcd, prev_series):
    f = "finance-chart-daily.json"
    vix = (series.get("VIX") or {}).get("bars") or []
    if not vix:
        suite.fail("%s: no VIX series — indicator cannot be "
                   "recomputed" % f)
        return
    vix_dates = [b[0] for b in vix]
    vix_closes = [float(b[4]) for b in vix]
    earnings = set(getattr(fcd, "EARNINGS_KEYS", []))
    # Valuation sentences recompute from the published bars and
    # the published buy/sell arrays, against the SPX benchmark —
    # the same inputs the builder used. A declared-hold series
    # publishes its last verified entry verbatim, sentence
    # included, so it is exempt from recomputation here exactly
    # as its dots are carried by the hold.
    # THE COMPLETENESS LAW (Johnny, 2026-12-05): every series in
    # the census carries a sentence — every ticker, index,
    # everything, the VIX included (its sentence recomputes
    # against the SPX benchmark like any other). No silent
    # exceptions: a non-held series whose engine form produces
    # nothing, or whose published entry carries no sentence,
    # fails the publish loudly; a held series must still carry
    # the sentence its last verified entry carried.
    held_keys = set((doc.get("held") or {}).keys())
    spx_bars = (series.get("SPX") or {}).get("bars") or []
    bench = fcd._sent_features(spx_bars) if spx_bars else None
    sent_checked = sent_exact = 0

    def check_sentence(key, entry):
        nonlocal sent_checked, sent_exact
        sent_checked += 1
        expected_sentence = fcd.compute_valuation_sentence(
            key, entry, bench)
        published = entry.get("sentence")
        if expected_sentence is None:
            suite.fail("%s: series %s — the engine produced no "
                       "valuation sentence; every series must "
                       "carry one" % (f, key))
        elif not published:
            suite.fail("%s: series %s — no valuation sentence "
                       "published; every series must carry one"
                       % (f, key))
        elif expected_sentence != published:
            suite.fail("%s: series %s — valuation sentence "
                       "does not match recomputation "
                       "(published %r, recomputed %r)"
                       % (f, key, published, expected_sentence))
        else:
            sent_exact += 1

    checked = exact = 0
    for key, entry in sorted(series.items()):
        if key == "VIX":
            # No signals to recompute — the VIX is the
            # indicator's input — but its sentence recomputes
            # and verifies like every other series'.
            if key not in held_keys:
                check_sentence(key, entry)
            continue
        bars = entry.get("bars") or []
        if not bars:
            continue
        checked += 1
        buy, sell = fcd.compute_indicator_signals(
            key, bars, entry.get("pe"), vix_dates, vix_closes)
        pub_buy = entry.get("buy") or []
        pub_sell = entry.get("sell") or []
        score = [x for x in fcd.compute_score_buy_days(
            key, bars, entry.get("pe"), vix_dates, vix_closes)
            if x not in set(pub_buy)]
        pub_score = entry.get("score_buys") or []
        if key not in held_keys:
            check_sentence(key, entry)
        if key in _TREASURY_CLASS_KEYS:
            # Treasury class: verified against treasury-dots.json
            # (see _TREASURY_CLASS_KEYS above), never against the
            # general recomputation — the general indicator does
            # not govern these names, and for ASST it cannot fire
            # at all (its history is shorter than the 1,000 closes
            # the 200-week average needs), which is how its stored
            # arrays stood empty while the page showed its buys.
            exp_buy, exp_sell = _treasury_dots_expected(key)
            if pub_buy == exp_buy and pub_sell == exp_sell \
                    and pub_score == []:
                exact += 1
            else:
                suite.fail("%s: series %s — treasury-class dots "
                           "do not match treasury-dots.json "
                           "(published %d buy / %d sell / %d "
                           "score_buys, expected %d / %d / 0); "
                           "the stored file must carry exactly "
                           "what the Finance page computes"
                           % (f, key, len(pub_buy), len(pub_sell),
                              len(pub_score), len(exp_buy),
                              len(exp_sell)))
            continue
        # The one legitimate exception to fresh recomputation,
        # for ANY series (earnings universe included): the
        # builder's one-run P/E carry — the series had a P/E
        # last run and has none now, so its published dots are
        # last run's, filtered to dates the current bars still
        # carry. score_buys may be carried the same way or
        # recomputed fresh; either fully-determined value is
        # accepted, nothing else is.
        if not entry.get("pe") and prev_series:
            prev = prev_series.get(key) or {}
            if prev.get("pe"):
                have = {b[0] for b in bars}
                exp_buy = [x for x in (prev.get("buy") or [])
                           if x in have]
                exp_sell = [x for x in (prev.get("sell") or [])
                            if x in have]
                exp_score = [x for x in (prev.get("score_buys")
                                         or []) if x in have]
                if exp_buy == pub_buy and exp_sell == pub_sell \
                        and pub_score in (exp_score, score):
                    suite.note("%s: series %s signals are the "
                               "documented one-run P/E carry "
                               "(reproduced from the previous "
                               "file)" % (f, key))
                    exact += 1
                    continue
        problems = []
        if key in earnings:
            if not set(buy) <= set(pub_buy):
                problems.append("recomputed buy days are not a "
                                "subset of published buys (B1 may "
                                "only add)")
            if not set(pub_sell) <= set(sell):
                problems.append("published sell days are not a "
                                "subset of recomputed sells (vetoes "
                                "may only remove)")
        elif buy != pub_buy or sell != pub_sell:
            problems.append("buy/sell dots do not match "
                            "recomputation (recomputed %d buy / "
                            "%d sell, published %d / %d)"
                            % (len(buy), len(sell),
                               len(pub_buy), len(pub_sell)))
        if score != pub_score:
            problems.append("score_buys do not match recomputation "
                            "(recomputed %d, published %d)"
                            % (len(score), len(pub_score)))
        if problems:
            suite.fail("%s: series %s — %s"
                       % (f, key, "; ".join(problems)))
        else:
            exact += 1
    # The completeness law reaches held series too: exempt from
    # recomputation, never exempt from carrying a sentence.
    for key in sorted(held_keys):
        if not (series.get(key) or {}).get("sentence"):
            suite.fail("%s: held series %s carries no valuation "
                       "sentence; every series must carry one"
                       % (f, key))
    suite.note("recompute: %d/%d series verified against the "
               "builder's own functions" % (exact, checked))
    suite.note("sentences: %d/%d series' valuation sentences "
               "verified against recomputation"
               % (sent_exact, sent_checked))


# ------------------------------------------------------------- btc state
def check_btc(suite, doc, now_utc):
    f = "btc-state.json"
    score = doc.get("score") or {}
    parts = score.get("parts") or {}
    value = score.get("value")
    if value is None or len(parts) != 4:
        suite.fail("%s: headline score or its four parts are "
                   "missing" % f)
    else:
        mean = sum(float(v) for v in parts.values()) / 4.0
        if abs(mean - float(value)) > 0.02:
            suite.fail("%s: headline score %s is not the mean of "
                       "its parts %s (mean %.2f)"
                       % (f, value, parts, mean))
        band = ("buy" if value <= 7.79 else
                "sell" if value >= 92.91 else "between")
        if score.get("band") != band:
            suite.fail("%s: score band is %s but score %s falls "
                       "in the %s band" % (f, score.get("band"),
                                           value, band))
    readings = doc.get("readings") or {}
    all_four = doc.get("all_four") or {}
    if readings and all_four:
        bands = {k: (v or {}).get("band") for k, v in readings.items()}
        if len(bands) == 4:
            if bool(all_four.get("buy")) != all(
                    b == "green" for b in bands.values()):
                suite.fail("%s: all_four.buy is %s but the four "
                           "reading bands are %s"
                           % (f, all_four.get("buy"), bands))
            if bool(all_four.get("sell")) != all(
                    b == "red" for b in bands.values()):
                suite.fail("%s: all_four.sell is %s but the four "
                           "reading bands are %s"
                           % (f, all_four.get("sell"), bands))
    series = doc.get("score_series") or []
    spiral = doc.get("spiral_series") or {}
    closes = spiral.get("closes") or []
    if not series or not closes:
        suite.fail("%s: score_series or spiral closes are empty" % f)
        return
    s_dates = [row[0] for row in series]
    c_dates = [row[0] for row in closes]
    if s_dates != sorted(s_dates) or len(set(s_dates)) != len(s_dates):
        suite.fail("%s: score_series dates are not strictly "
                   "increasing" % f)
    if c_dates != sorted(c_dates) or len(set(c_dates)) != len(c_dates):
        suite.fail("%s: spiral close dates are not strictly "
                   "increasing" % f)
    for row in series:
        if not (0 <= float(row[1]) <= 100):
            suite.fail("%s: score %s on %s is outside 0-100"
                       % (f, row[1], row[0]))
            break
    for i in range(1, len(s_dates)):
        gap = (d(s_dates[i]) - d(s_dates[i - 1])).days
        if gap > 3:
            suite.fail("%s: score_series has a %d-day hole ending "
                       "%s — a shifted or dropped day moves every "
                       "later dot" % (f, gap, s_dates[i]))
            break
    if s_dates[-1] != c_dates[-1]:
        suite.fail("%s: score_series ends %s but spiral closes "
                   "end %s — the page maps dots by date, so the "
                   "two must end together"
                   % (f, s_dates[-1], c_dates[-1]))
    missing = [x for x in s_dates if x not in set(c_dates)]
    if missing:
        suite.fail("%s: %d score days (e.g. %s) have no matching "
                   "spiral close date — dots would land on wrong "
                   "days" % (f, len(missing), missing[0]))
    as_of = doc.get("as_of")
    if as_of:
        stamp = datetime.strptime(as_of, "%Y-%m-%dT%H:%M:%SZ").replace(
            tzinfo=timezone.utc)
        age_h = (now_utc - stamp).total_seconds() / 3600.0
        if age_h > 26:
            suite.fail("%s: as_of %s is %.0f hours old at verify "
                       "time" % (f, as_of, age_h))
        last_age = (stamp.date() - d(s_dates[-1])).days
        if last_age > 2:
            suite.fail("%s: score_series ends %s, %d days before "
                       "the file's own as_of day %s"
                       % (f, s_dates[-1], last_age, stamp.date()))


# ------------------------------------------------------------- intraday + rungs
# ------------------------------------------------------- holiday lead
# BTC trades 24/7 and the VIX rungs' stamps follow the intraday
# build, so on a non-session run day (a holiday) those series
# legitimately carry the run date — past the daily file's last
# session — while the daily file correctly ends at that session.
# Johnny approved accepting exactly that shape (2026-11-26);
# every other lead still fails. The lead may span more than
# one calendar day when every day inside it is a non-session
# day — a Sunday run sits TWO days past Friday's session
# (Saturday + Sunday), and the one-day form of this rule failed
# every Sunday build's verify step (reproduced 2026-12-06:
# intraday through, the intraday BTC session, and all four BTC
# fine rungs, six failures, all this shape). This mirrors the
# daily file's own CALENDAR lead rule in check_daily (a lead
# is accepted only over non-session days); a lead spanning a
# session day is a missing session and still fails.
_ALWAYS_ON_KEYS = {"BTC", "VIX"}


def _holiday_lead(day, through, run_day):
    """True only for the approved holiday shape: the run date
    is not an NYSE session day (this module's own calendar,
    is_session) and `day` leads the daily through only over
    non-session days (no session day inside the lead)."""
    return (not is_session(run_day)
            and day > through
            and sessions_between(through, day) == 0)


def _inprogress_lead(day, through, run_day):
    """True only for the approved in-progress shape (Johnny,
    2026-12-04): the run date is an NYSE session day, `day` is
    that run date itself, and the run date is exactly the next
    session after the daily through — the intraday build and
    the fine rungs legitimately carry today's live session
    while the daily file correctly ends at the last completed
    one. Any other date — a lag, a lead past the run day, a
    run date more than one session past the through — is not
    this shape and still fails."""
    return (is_session(run_day) and day == run_day
            and sessions_between(through, run_day) == 1)


def _overnight_lead(day, through, run_day):
    """True only for the 23/5 overnight shape (from 2026-12-06):
    the run happens on a non-session day — Sunday — after the
    21:00 ET overnight open, so the intraday file legitimately
    carries the NEXT session (Monday) while the daily file
    correctly ends at the last completed one (Friday). `day`
    must be exactly the next session after the run day AND
    exactly the next session after the daily through; anything
    further out is a real lead and still fails. Mirrors the
    intraday builder's trade-date rule (fetch_intraday.py)."""
    return (not is_session(run_day)
            and sessions_between(run_day, day) == 1
            and sessions_between(through, day) == 1)


OVERNIGHT_START_MIN = 21 * 60  # 21:00 ET — fetch_intraday.py's rule


def _evening_overnight_lead(day, through, run_day, now_et):
    """True only for the weekday-evening form of the same 23/5
    shape (2026-12-14): the run happens on a SESSION day, at or
    after the 21:00 ET overnight open, so the intraday builder's
    trade-date rule (any bar at/after 21:00 ET belongs to the
    next session — every day, not only Sundays) legitimately
    dates the overnight bars to the NEXT session while the
    daily file correctly ends at the run day's completed
    session. `day` must be exactly the next session after both
    the run day and the daily through, and the run must
    actually be at/after 21:00 ET on the run day — a daytime
    run claiming the overnight session is false data and still
    fails. Mirrors fetch_intraday.py's trade-date rule, as
    _overnight_lead does for the Sunday form. (First hit by
    the 2026-12-14 evening heal dispatch, run 49453765883:
    verify at 23:24 ET failed BTC/GOLD intraday leads that the
    scheduled 17:00 ET run never produces.)"""
    if now_et is None or now_et.date() != run_day:
        return False
    if now_et.hour * 60 + now_et.minute < OVERNIGHT_START_MIN:
        return False
    return (is_session(run_day)
            and sessions_between(run_day, day) == 1
            and sessions_between(through, day) == 1)


def check_intraday(suite, doc, through, run_day, now_et=None):
    f = "finance-intraday.json"
    iday = d(doc.get("through") or "1970-01-01")
    if iday != through:
        if _holiday_lead(iday, through, run_day):
            suite.note("%s: through %s leads daily "
                       "through %s over non-session days only — "
                       "the accepted holiday lead "
                       "(non-session run day %s)"
                       % (f, iday, through, run_day))
        elif _inprogress_lead(iday, through, run_day):
            suite.note("%s: through %s is the in-progress "
                       "session (run day %s) past daily through "
                       "%s — accepted; the daily file ends at "
                       "the last completed session"
                       % (f, iday, run_day, through))
        elif _overnight_lead(iday, through, run_day):
            suite.note("%s: through %s is the overnight session "
                       "opened Sunday 21:00 ET (run day %s) past "
                       "daily through %s — accepted under the "
                       "23/5 trade-date rule; the daily file ends "
                       "at the last completed session"
                       % (f, iday, run_day, through))
        elif _evening_overnight_lead(iday, through, run_day,
                                     now_et):
            suite.note("%s: through %s is the overnight session "
                       "opened at 21:00 ET on session day %s past "
                       "daily through %s — accepted under the "
                       "23/5 trade-date rule; the daily file ends "
                       "at the last completed session"
                       % (f, iday, run_day, through))
        else:
            suite.fail("%s: through is %s, daily through is %s"
                       % (f, doc.get("through"), through))
    for key, entry in sorted((doc.get("series") or {}).items()):
        sess = entry.get("sessions") or []
        if not sess:
            suite.fail("%s: series %s has no sessions" % (f, key))
            continue
        last = d(sess[-1].get("date") or "1970-01-01")
        if key in HEADLINE_KEYS and last != through:
            if key in _ALWAYS_ON_KEYS and _holiday_lead(
                    last, through, run_day):
                suite.note("%s: headline series %s last session "
                           "%s is the accepted holiday lead "
                           "over daily through %s"
                           % (f, key, last, through))
            elif _inprogress_lead(last, through, run_day):
                suite.note("%s: headline series %s last session "
                           "%s is the in-progress session (run "
                           "day %s) past daily through %s — "
                           "accepted"
                           % (f, key, last, run_day, through))
            elif _overnight_lead(last, through, run_day):
                suite.note("%s: headline series %s last session "
                           "%s is the overnight session opened "
                           "Sunday 21:00 ET (run day %s) past "
                           "daily through %s — accepted under "
                           "the 23/5 trade-date rule"
                           % (f, key, last, run_day, through))
            elif _evening_overnight_lead(last, through, run_day,
                                         now_et):
                suite.note("%s: headline series %s last session "
                           "%s is the overnight session opened "
                           "at 21:00 ET on session day %s past "
                           "daily through %s — accepted under "
                           "the 23/5 trade-date rule"
                           % (f, key, last, run_day, through))
            else:
                suite.fail("%s: headline series %s last session is "
                           "%s, not %s" % (f, key, last, through))
        elif sessions_between(last, through) > 3:
            suite.fail("%s: series %s last session %s lags "
                       "through %s by more than 3 sessions"
                       % (f, key, last, through))


# Declared rung holds (Johnny's ruling, 2026-12-05): series
# whose daily data is current but whose fine rungs are the
# previously published files, kept untouched because the
# intraday source served nothing newer. check_rungs fills
# this; main() copies it into verification-report.json as
# "held_rungs" so the hold is part of the published record.
RUNG_HOLDS = {}


def check_rungs(suite, base_dir, daily_keys, through, allow_partial,
                now_utc, run_day, daily_held=frozenset()):
    for rung in ("fine5", "fine15", "fine30", "fine60"):
        rdir = os.path.join(base_dir, rung)
        if not os.path.isdir(rdir):
            suite.fail("%s/: directory missing — the fine layers "
                       "did not build" % rung)
            continue
        files = {fn[:-5] for fn in os.listdir(rdir)
                 if fn.endswith(".json")}
        if not allow_partial:
            missing = daily_keys - files
            if missing:
                suite.fail("%s/: %d series files missing (e.g. "
                           "%s) — a failed fine fetch leaves the "
                           "previous file, but a missing file means "
                           "the chart silently falls back to daily "
                           "bars for it"
                           % (rung, len(missing), sorted(missing)[0]))
        for key in sorted(files):
            path = os.path.join(rdir, key + ".json")
            try:
                doc = load_json(path)
            except Exception as exc:
                suite.fail("%s/%s.json: does not parse (%s)"
                           % (rung, key, exc))
                continue
            if doc.get("schema") != "finance-fine/v1":
                suite.fail("%s/%s.json: unexpected schema %s"
                           % (rung, key, doc.get("schema")))
            if doc.get("key") != key:
                suite.fail("%s/%s.json: carries key %s — wrong-"
                           "symbol mapping" % (rung, key,
                                               doc.get("key")))
            bars = doc.get("bars") or []
            if not bars:
                suite.fail("%s/%s.json: no bars" % (rung, key))
                continue
            ts = [b[0] for b in bars]
            if ts != sorted(ts):
                suite.fail("%s/%s.json: bar timestamps are not "
                           "increasing" % (rung, key))
            fthrough = doc.get("through_et")
            if not fthrough:
                suite.fail("%s/%s.json: no through_et" % (rung, key))
                continue
            fday = d(fthrough)
            rung_hold = False
            if key in HEADLINE_KEYS or key in _JOHNNYS_22:
                if fday != through:
                    if key in _ALWAYS_ON_KEYS and _holiday_lead(
                            fday, through, run_day):
                        suite.note("%s/%s.json: through_et %s is "
                                   "the accepted holiday lead "
                                   "over daily through %s"
                                   % (rung, key, fday, through))
                    elif _inprogress_lead(fday, through, run_day):
                        suite.note("%s/%s.json: through_et %s is "
                                   "the in-progress session (run "
                                   "day %s) past daily through %s "
                                   "— accepted"
                                   % (rung, key, fday, run_day,
                                      through))
                    else:
                        suite.fail("%s/%s.json: through_et is %s, "
                                   "daily through is %s — this rung "
                                   "did not refresh tonight"
                                   % (rung, key, fday, through))
            elif sessions_between(fday, through) > 1:
                # Declared rung hold (Johnny's ruling,
                # 2026-12-05): this series' intraday source
                # served no bars past fday, so the fine
                # builder kept the previously published rung
                # file untouched. (The series' daily layer is
                # judged by check_daily above: current there,
                # or itself a declared hold — either way this
                # rung check's question is only whether the
                # kept rung file is truly the previous
                # publish.) Publishable only when the
                # keep is PROVEN: the file on disk is
                # byte-identical to the previously committed
                # one. A lagging file that differs from the
                # previous publish is a fresh write ending
                # early — a wrong rung, not a hold — and fails
                # below as it always has. A series held at the
                # daily layer (daily_held) is judged by the
                # same proof: its rungs lag by the same cause
                # as its daily series (the source served the
                # series nothing newer at either layer), so
                # excluding it made every daily hold fatal to
                # the whole run — the two hold systems stopped
                # composing (2026-12-14, runs 49392692327 and
                # 49408392437: MAYS daily-held through 12-11,
                # its kept rung files failed here and the
                # verified build never committed). The proof
                # is the guard in both shapes: byte-identical
                # to the previous publish is a hold, declared
                # below; anything else still fails.
                prev = _prev_committed_bytes(
                    base_dir, "%s/%s.json" % (rung, key))
                cur = None
                if prev is not None:
                    try:
                        with open(path, "rb") as fh:
                            cur = fh.read()
                    except Exception:
                        cur = None
                if prev is not None and prev == cur:
                    rung_hold = True
                    hold = RUNG_HOLDS.setdefault(key, {
                        "rungs": [],
                        "through": fday.isoformat(),
                        "daily_through": through.isoformat(),
                        "reason": "intraday source served no "
                                  "bars past %s; the previously "
                                  "published rung file is kept "
                                  "untouched"
                                  % fday.isoformat()})
                    if rung not in hold["rungs"]:
                        hold["rungs"].append(rung)
                    suite.note("DECLARED RUNG HOLD: %s/%s.json "
                               "through_et %s lags daily through "
                               "%s — %s's daily series is current "
                               "but its intraday source served no "
                               "newer bars, and this rung file is "
                               "byte-identical to the previous "
                               "publish (kept untouched). The "
                               "publish proceeds; the hold is "
                               "named in verification-report.json "
                               "as held_rungs."
                               % (rung, key, fday, through, key))
                else:
                    suite.fail("%s/%s.json: through_et %s lags "
                               "daily through %s by more than "
                               "one session"
                               % (rung, key, fday, through))
            gen = doc.get("generated_at")
            if gen:
                stamp = datetime.strptime(
                    gen, "%Y-%m-%dT%H:%M:%SZ").replace(
                    tzinfo=timezone.utc)
                age_h = (now_utc - stamp).total_seconds() / 3600.0
                if age_h > 26:
                    if rung_hold:
                        # The kept previous file is old by
                        # construction — that age IS the hold
                        # (declared above), not a stale build.
                        suite.note("%s/%s.json: generated_at "
                                   "%s is %.0f hours old — the "
                                   "kept previous file, as "
                                   "expected under its declared "
                                   "rung hold"
                                   % (rung, key, gen, age_h))
                    else:
                        suite.fail("%s/%s.json: generated_at %s "
                                   "is %.0f hours old — this "
                                   "rung did not rebuild tonight"
                                   % (rung, key, gen, age_h))
                last_et = datetime.fromtimestamp(
                    ts[-1], tz=timezone.utc).astimezone(ET).date()
                if last_et < fday:
                    suite.fail("%s/%s.json: last bar lands on %s "
                               "ET, before its own through_et %s"
                               % (rung, key, last_et, fday))


# Johnny's stocks — the membership list, exactly 22 (Johnny's
# ruling, 2026-12-06; mirrors scoreboard-stocks.json). ANT is
# not one of Johnny's stocks and is not verified as one.
_JOHNNYS_22 = {"GOOGL", "ASST", "CIFR", "SPCX", "NBIS", "IREN",
               "AAOI", "NVDA", "AMD", "PLTR", "MU", "TSLA", "MSTR",
               "TSM", "LLY", "WM", "COST", "JPM", "WMT",
               "CNSWF", "CRWV", "BRK.B"}


# ------------------------------------------------------------- cross-check
# Which source verified each leg tonight; main() writes this to
# verification-report.json so a fallback-verified publish is
# visible outside the run log (the watchdog reads the served
# copy).
VERIFY_SOURCES = {}


def _compare(suite, label, mine, ref, tol, min_common, newest_within,
             through):
    common = sorted(set(mine) & set(ref))
    if len(common) < min_common:
        suite.fail("crosscheck %s: only %d common dates with the "
                   "independent source (need %d) — cannot verify"
                   % (label, len(common), min_common))
        return
    recent = common[-3:]
    newest = d(recent[-1])
    if (through - newest).days > newest_within:
        suite.fail("crosscheck %s: independent source's newest "
                   "comparable date is %s, too far behind through "
                   "%s to verify tonight's close"
                   % (label, newest, through))
        return
    for day in recent:
        diff = abs(mine[day] / ref[day] - 1)
        if diff > tol:
            suite.fail("crosscheck %s: %s close — built %.4f, "
                       "independent source %.4f (%+.2f%%, "
                       "tolerance %.2f%%)"
                       % (label, day, mine[day], ref[day],
                          100 * (mine[day] / ref[day] - 1), 100 * tol))
            return
    suite.note("crosscheck %s: %d dates agree within %.2f%%"
               % (label, len(recent), 100 * tol))


def _fred(series_id):
    cosd = (date.today() - timedelta(days=400)).isoformat()
    raw = fetch_text("https://fred.stlouisfed.org/graph/"
                     "fredgraph.csv?id=%s&cosd=%s" % (series_id, cosd))
    out = {}
    for row in csv.reader(io.StringIO(raw)):
        if len(row) == 2 and row[1] not in (".", ""):
            try:
                out[row[0]] = float(row[1])
            except ValueError:
                pass
    return out


def _cboe_index(name):
    """CBOE's published daily prices for one of its indexes
    ("SPX" or "VIX"), as {iso-date: close}. CBOE publishes the
    VIX and is the licensed disseminator of SPX index values —
    the official source, independent of Yahoo. The SPX file is
    DATE,SPX; the VIX file is DATE,OPEN,HIGH,LOW,CLOSE; the
    header row names the columns either way."""
    raw = fetch_text("https://cdn.cboe.com/api/global/us_indices/"
                     "daily_prices/%s_History.csv" % name)
    rows = [r for r in csv.reader(io.StringIO(raw)) if r]
    head = [c.strip().upper() for c in rows[0]]
    col = head.index("CLOSE") if "CLOSE" in head else 1
    out = {}
    for row in rows[1:]:
        if len(row) <= col:
            continue
        try:
            day = datetime.strptime(row[0].strip(),
                                    "%m/%d/%Y").strftime("%Y-%m-%d")
            out[day] = float(row[col])
        except (ValueError, IndexError):
            pass
    return out


def _nasdaq_index(sym, through):
    """Nasdaq's official history for an index symbol (COMP is
    the Nasdaq Composite, whose publisher is Nasdaq itself),
    or None."""
    try:
        raw = fetch_text(
            "https://api.nasdaq.com/api/quote/%s/"
            "historical?assetclass=index&fromdate=%s&limit=9999"
            % (sym, (through - timedelta(days=45)).isoformat()),
            tries=2, timeout=30)
        rows = ((json.loads(raw).get("data") or {})
                .get("tradesTable", {}).get("rows") or [])
        if rows:
            ref = {}
            for r in rows:
                day = datetime.strptime(
                    r["date"], "%m/%d/%Y").strftime("%Y-%m-%d")
                ref[day] = float(r["close"].replace("$", "")
                                 .replace(",", ""))
            return ref
    except Exception:
        pass
    return None


def _nasdaq(sym, through):
    """Nasdaq official history for one symbol, or None."""
    for assetclass in ("stocks", "etf"):
        try:
            raw = fetch_text(
                "https://api.nasdaq.com/api/quote/%s/"
                "historical?assetclass=%s&fromdate=%s&limit=9999"
                % (sym, assetclass,
                   (through - timedelta(days=20)).isoformat()),
                tries=2, timeout=30)
            rows = ((json.loads(raw).get("data") or {})
                    .get("tradesTable", {}).get("rows") or [])
            if rows:
                ref = {}
                for r in rows:
                    day = datetime.strptime(
                        r["date"], "%m/%d/%Y").strftime("%Y-%m-%d")
                    ref[day] = float(r["close"].replace("$", "")
                                     .replace(",", ""))
                return ref
        except Exception:
            pass
    return None


_CBOE_HIST_CACHE = {}


def _cboe_history(sym):
    """CBOE delayed-quotes daily closes for one US-listed
    symbol, or None: {iso-date: close}.

    The second named FALLBACK for the Nasdaq cross-checks
    (added 2026-12-18, ahead of Alpha Vantage). On 2026-12-17
    Nasdaq's API went unreachable from the run — its edge
    resets or stalls every request shape from the runner's
    egress (urllib, requests, curl; HTTP/1.1 and HTTP/2;
    browser headers throughout) while answering normally
    from other networks — and FRED hangs the same way, so
    the gate's equity legs were left standing on the shared
    Alpha Vantage key alone. CBOE's delayed-quotes history
    is an exchange-published daily series for every US
    listing (the same publisher whose index CSVs already
    back the SPX/VIX legs), keyless and uncapped, and it
    answers from the runner when the request carries the
    Referer its CDN demands (without it: 403; the endpoint
    also 307-redirects cdn.cboe.com to cdn-api.cboe.com,
    which the opener follows). Calibration on the day it
    was wired: MLM's 2026-12-17 close from CBOE, 537.23,
    against Yahoo's 537.2300 — agreement to the cent. The
    comparison it feeds is unchanged — same closes, same
    tolerance, same freshness demand — and every use is
    noted loudly, exactly as the Alpha Vantage fallback is.
    Fails closed: any error returns None."""
    if sym in _CBOE_HIST_CACHE:
        return _CBOE_HIST_CACHE[sym]
    ref = None
    try:
        req = urllib.request.Request(
            "https://cdn.cboe.com/api/global/delayed_quotes/"
            "charts/historical/%s.json"
            % urllib.parse.quote(sym),
            headers={"User-Agent":
                     "Mozilla/5.0 (Macintosh; Intel Mac OS X "
                     "10_15_7) AppleWebKit/537.36 "
                     "(KHTML, like Gecko) Chrome/120.0 "
                     "Safari/537.36",
                     "Accept": "application/json, text/plain, */*",
                     "Referer": "https://www.cboe.com/"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8",
                                                 "replace"))
        out = {}
        for row in data.get("data") or []:
            try:
                out[str(row["date"])[:10]] = float(row["close"])
            except (KeyError, TypeError, ValueError):
                pass
        ref = out or None
    except Exception:
        ref = None
    _CBOE_HIST_CACHE[sym] = ref
    return ref


def _ref_stale(ref, through):
    """True when an independent series is missing or its newest
    date sits more than 5 days behind `through` — the same
    freshness demand _compare enforces, checked before the
    comparison so a fallback source can be tried first."""
    if not ref:
        return True
    newest = datetime.strptime(max(ref), "%Y-%m-%d").date()
    return (through - newest).days > 5


_AV_CACHE = {}
_AV_LAST = [0.0]


def _alphavantage(sym):
    """Alpha Vantage daily closes for one symbol, or None.

    The named FALLBACK for the Nasdaq cross-checks (added
    2026-12-17). Alpha Vantage is this project's own quote
    provider (update_finance.py's API_KEY) and is independent
    of both the build source (Yahoo) and Nasdaq. On 2026-12-17
    Nasdaq's history endpoint first served per-symbol stale
    caches (MLM and MNST stopped at 2026-12-04, MPWR at
    2026-12-10) and then went unreachable from the run
    entirely (0 of 8 sampled tickers answered), while the
    gate rightly refused to certify unverified closes. The
    fallback changes nothing about the comparison — same
    closes, same tolerance, same freshness demand — it only
    gives the gate a second independent source to compare
    against when the first cannot speak, the same doctrine
    as the FRED legs' CBOE/Nasdaq fallbacks above, and every
    use is noted loudly in the report. Fails closed: no key,
    an error, or a rate-limit notice all return None and the
    Nasdaq comparison stands on its own."""
    if sym in _AV_CACHE:
        return _AV_CACHE[sym]
    ref = None
    key = os.environ.get("API_KEY")
    if key:
        # Paced and throttle-aware (hardened the same day):
        # the free key is shared with the updater step and
        # Alpha Vantage answers bursts with a notice payload
        # instead of data — in the first proving run GLD's
        # call landed and the eight ticker calls behind it
        # were all refused. Calls are spaced to the free
        # tier's five-a-minute, and a notice payload (never
        # an error, never data) is retried after a wait
        # instead of being read as "no history". An invalid
        # symbol still returns None at once, and a key that
        # stays throttled through every retry fails closed.
        for attempt in range(4):
            wait = _AV_LAST[0] + 12 - time.time()
            if wait > 0:
                time.sleep(wait)
            _AV_LAST[0] = time.time()
            try:
                raw = fetch_text(
                    "https://www.alphavantage.co/query?"
                    "function=TIME_SERIES_DAILY&symbol=%s"
                    "&outputsize=compact&apikey=%s"
                    % (urllib.parse.quote(sym), key),
                    tries=1, timeout=45)
                data = json.loads(raw)
            except Exception:
                data = None
            if data and (data.get("Time Series (Daily)")
                         or "Error Message" in data):
                ts = data.get("Time Series (Daily)") or {}
                out = {}
                for day, row in ts.items():
                    try:
                        out[day] = float(row["4. close"])
                    except (KeyError, TypeError, ValueError):
                        pass
                ref = out or None
                break
            if attempt < 3:
                time.sleep((30, 60, 120)[attempt])
    _AV_CACHE[sym] = ref
    return ref


def _yahoo_chart_closes(sym):
    """Yahoo v8 chart daily closes for one symbol as
    {iso-date: close}, or None. Used for the COMEX contract
    months (instruments Nasdaq does not carry).

    Transport is the pipeline builder's own proven form, not
    fetch_text's: Yahoo throttles the generic browser
    User-Agent from the automation environment's egress —
    proven 2026-12-10 by probe runs inside GitHub Actions
    (every browser-UA form drew HTTP 429, including for GC=F
    itself, while the builder's declared User-Agent —
    "Mozilla/5.0 (onealjb93.github.io chart updater)" — with
    period1/period2 parameters drew HTTP 200 for GC=F and
    the contract months alike). The first two pipeline runs
    carrying the GOLD contract leg failed on exactly this:
    the front contract could not be fetched, so the leg
    could not run. Same source, same data — the request now
    identifies itself the way the pipeline's builder does,
    alternating query1/query2 as the builder does."""
    raw = None
    now = int(time.time())
    for host in ("query1.finance.yahoo.com",
                 "query2.finance.yahoo.com"):
        url = ("https://%s/v8/finance/chart/%s"
               "?period1=%d&period2=%d&interval=1d"
               "&events=div,split"
               % (host, urllib.parse.quote(sym),
                  now - 100 * 86400, now + 86400))
        try:
            req = urllib.request.Request(
                url, headers={"User-Agent":
                              "Mozilla/5.0 (onealjb93.github.io "
                              "chart updater)"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read().decode("utf-8", "replace")
            break
        except Exception:
            raw = None
    if raw is None:
        return None
    try:
        result = (json.loads(raw).get("chart") or {}) \
            .get("result") or []
        if not result:
            return None
        d = result[0]
        ts = d.get("timestamp") or []
        quote = ((d.get("indicators") or {}).get("quote")
                 or [{}])[0]
        closes = quote.get("close") or []
        out = {}
        for i, t in enumerate(ts):
            if i < len(closes) and closes[i]:
                day = datetime.fromtimestamp(
                    t, timezone.utc).strftime("%Y-%m-%d")
                out[day] = float(closes[i])
        return out or None
    except Exception:
        return None


# COMEX gold delivery cycle: (month, Yahoo/Futures letter).
_GOLD_CYCLE = [(2, "G"), (4, "J"), (6, "M"), (8, "Q"),
               (10, "V"), (12, "Z")]


def _gold_next_contract(mine, through):
    """Identify the COMEX contract GC=F currently tracks and
    return the NEXT cycle contract's daily closes, or None.

    The front contract is identified by evidence, not by a
    calendar guess: it is the cycle contract whose closes equal
    GOLD's own closes (within 0.05%) on every one of GOLD's
    last three sessions. The next contract in the delivery
    cycle after it is the reference — same exchange, same
    13:30 ET settlement clock, an independently constructed
    series. Self-adjusting at every roll.

    The identification window is the last three sessions BEFORE
    the through date — completed sessions only. The through
    session's own bar is the bar under verification, and for a
    futures series it is provisional at build time under the
    builder's finalization discipline (futures finalize at
    23:00 UTC; the end-of-day dispatch builds at ~21:00 UTC),
    so its captured close is a live price, not the settlement
    the contract series carries. On 2026-12-10 gold fell 2.5%
    and that skew alone exceeded the 0.05% identification
    tolerance for every candidate, so no front contract could
    be identified and the leg failed (runs 48647427461 and
    48663339992) — even though the front contract matched
    GC=F's settled closes exactly. The through session is
    still verified, by the returns comparison below
    (1.50-point tolerance) and by the GLD range witness; it
    is not used as its own witness."""
    if len(mine) < 3:
        return None
    settled = [d for d in sorted(mine)
               if d < through.isoformat()]
    last3 = settled[-3:] if len(settled) >= 3 \
        else sorted(mine)[-3:]
    cands = []
    for yr in (through.year - 1, through.year,
               through.year + 1, through.year + 2):
        for mo, letter in _GOLD_CYCLE:
            first = datetime(yr, mo, 1).date()
            if -70 <= (first - through).days <= 370:
                cands.append((first, "%s%02d"
                              % (letter, yr % 100)))
    cands.sort()
    front_idx = None
    front_closes = None
    for idx, (first, code) in enumerate(cands):
        ref = _yahoo_chart_closes("GC%s.CMX" % code)
        if not ref:
            continue
        if all(d in ref
               and abs(ref[d] / mine[d] - 1) <= 0.0005
               for d in last3):
            front_idx = idx
            front_closes = ref
            break
    if front_idx is None or front_idx + 1 >= len(cands):
        return None
    nxt = _yahoo_chart_closes("GC%s.CMX" % cands[front_idx + 1][1])
    return nxt


def check_crosscheck(suite, series, through):
    def closes(key, n=12):
        return {b[0]: float(b[4])
                for b in (series.get(key) or {}).get("bars", [])[-n:]}
    # Indexes via FRED (Federal Reserve Bank of St. Louis —
    # independent of Yahoo, the builders' feed). FALLBACK
    # (Johnny, 2026-11-26): only when a FRED leg is unreachable
    # after its retries does that leg fall back to the index's
    # own publisher — SPX/VIX to CBOE's published daily prices,
    # IXIC to Nasdaq's official COMP history — with the SAME
    # tolerance and the SAME comparison. A fallback that
    # disagrees, or is also unreachable, still fails the leg.
    for key, fid, tol, minc, within in (
            ("SPX", "SP500", 0.0035, 2, 5),
            ("IXIC", "NASDAQCOM", 0.0035, 2, 7),
            ("VIX", "VIXCLS", 0.01, 2, 5)):
        ref = None
        fred_exc = None
        try:
            ref = _fred(fid)
        except Exception as exc:
            fred_exc = exc
        if ref is not None:
            VERIFY_SOURCES[key] = "FRED %s" % fid
            _compare(suite, "%s vs FRED %s" % (key, fid),
                     closes(key), ref, tol, minc, within, through)
            continue
        # FRED unreachable after its retries — publisher
        # fallback, never consulted when FRED answers.
        try:
            if key == "IXIC":
                ref = _nasdaq_index("COMP", through)
                if ref is None:
                    # Second fallback (2026-12-17): with FRED
                    # timing out and Nasdaq's API down in the
                    # same runs, this leg had no living source.
                    # ONEQ is the index ETF that tracks the
                    # Nasdaq Composite itself; its LEVEL is not
                    # the index's, so the comparison is on the
                    # last 3 daily RETURNS at the leg's own
                    # 0.35-point tolerance — the same returns
                    # construction the GOLD legs use. It can
                    # fail the leg; it cannot pass a leg whose
                    # returns disagree.
                    oneq = _cboe_history("ONEQ")
                    oneq_src = "CBOE delayed-quotes history"
                    if not oneq or _ref_stale(oneq, through):
                        oneq = _alphavantage("ONEQ")
                        oneq_src = "Alpha Vantage"
                    mine = closes(key)
                    common = (sorted(set(mine) & set(oneq))
                              if oneq else [])
                    ok = len(common) >= 4
                    if ok:
                        for i in range(len(common) - 3,
                                       len(common)):
                            day, prev = common[i], common[i - 1]
                            diff = abs(
                                (mine[day] / mine[prev] - 1)
                                - (oneq[day] / oneq[prev] - 1))
                            if diff > 0.0035:
                                ok = False
                                break
                    if ok:
                        suite.note(
                            "crosscheck IXIC: FRED %s "
                            "UNREACHABLE and Nasdaq COMP "
                            "unavailable — this leg was "
                            "verified against the SECOND "
                            "FALLBACK, ONEQ (Nasdaq Composite "
                            "index ETF) daily returns via "
                            "%s: last 3 daily "
                            "returns track within 0.35 points"
                            % (fid, oneq_src))
                        VERIFY_SOURCES[key] = (
                            "FALLBACK ONEQ returns via %s "
                            "(FRED and Nasdaq both unreachable)"
                            % oneq_src)
                        continue
                    raise RuntimeError("no COMP history returned")
                src = "Nasdaq official index history (COMP)"
            else:
                ref = _cboe_index(key)
                src = "CBOE published daily prices (%s)" % key
        except Exception as fb_exc:
            suite.fail("crosscheck %s: independent source (FRED "
                       "%s) %s; fallback source also failed (%s)"
                       % (key, fid, fred_exc, fb_exc))
            VERIFY_SOURCES[key] = ("UNVERIFIED — FRED and its "
                                   "fallback both failed")
            continue
        VERIFY_SOURCES[key] = "FALLBACK %s (FRED unreachable)" % src
        suite.note("crosscheck %s: FRED %s UNREACHABLE (%s) — "
                   "this leg was verified against the FALLBACK "
                   "source, %s, NOT against FRED"
                   % (key, fid, fred_exc, src))
        _compare(suite, "%s vs FALLBACK %s" % (key, src),
                 closes(key), ref, tol, minc, within, through)
    # BTC via Coinbase Exchange daily candles (independent of
    # both Yahoo and CoinMetrics).
    try:
        raw = fetch_text("https://api.exchange.coinbase.com/"
                         "products/BTC-USD/candles?granularity=86400")
        ref = {}
        for c in json.loads(raw):
            day = datetime.fromtimestamp(
                c[0], timezone.utc).strftime("%Y-%m-%d")
            ref[day] = float(c[4])
    except Exception as exc:
        suite.fail("crosscheck BTC: independent source (Coinbase) "
                   "%s" % exc)
        ref = None
        VERIFY_SOURCES["BTC"] = "UNVERIFIED — Coinbase failed"
    if ref:
        VERIFY_SOURCES["BTC"] = "Coinbase"
        _compare(suite, "BTC vs Coinbase", closes("BTC"), ref,
                 0.01, 2, 2, through)
    # GOLD (front-month COMEX futures) — REBUILT 2026-12-10.
    # The previous construction compared GOLD's daily returns
    # against GLD's (Nasdaq) and false-fired on 2026-12-09,
    # holding the publish (runs 48460867519, 48474934990).
    # Evidence, all fetched live on 2026-12-10: GOLD's Dec-9
    # bar IS GC=F's own print (close 3801.8, high 3881.2), and
    # GLD's Dec-9 close (+2.35%) is confirmed by Nasdaq AND
    # Yahoo, with IAU +2.29% beside it — both series are right;
    # the comparison was wrong. A futures daily close is the
    # 13:30 ET COMEX settlement; an ETF close is the 16:00 ET
    # equity close. On Dec 9 gold spiked at 15:00–16:00 ET
    # (GC=F traded to 3881.2; GLD closed on the spike) and
    # retraced that evening (GC=F ~3810 the next morning), so
    # the entire 2.23-point gap accrued between the two marks
    # and unwound after both. Silver printed the same pattern
    # the same day (SLV +4.40% vs SI=F +1.21%). A close-to-
    # close return comparison across the two conventions is
    # not like-for-like. The leg therefore runs two
    # like-for-like constructions, both hard failures, the
    # tolerance unchanged at 1.50 points, the leg never
    # skipped:
    # (1) GOLD vs the NEXT COMEX contract month — same
    #     exchange, same settlement clock, an independently
    #     constructed series: per-day returns over the last
    #     3 common sessions must track within 1.50 points.
    #     On 2026-12-09 the two contracts' returns agreed to
    #     0.01 points (+0.13% / +0.12%).
    # (2) GLD (Nasdaq) retained as the physical-market
    #     witness in the construction that IS comparable:
    #     GLD's daily return must be explainable by the range
    #     GOLD itself traded that day — it may not run more
    #     than 1.50 points beyond GOLD's high (or low),
    #     measured from the previous close. Dec 9: GLD +2.35%
    #     vs GOLD's high excursion +2.21% — inside 0.14
    #     points. A stale or corrupt GOLD bar still fails:
    #     a repeated bar's range is ~0, so a real GLD move
    #     stands unexplained.
    #     Dec 10 addendum (the 2026-12-11 run): GLD's return
    #     is marked 16:00-to-16:00 ET, a window that straddles
    #     TWO COMEX sessions — gold's price at the opening
    #     mark lies inside the PREVIOUS session's range, at
    #     the closing mark inside the current session's. On
    #     Dec 10 GLD fell 4.13% and ran 1.53 points past the
    #     single-session range while the same-clock contract
    #     pair (leg 1) agreed — the single-session band
    #     under-covers the window by construction. The band
    #     is therefore the cross-session one: GLD's return
    #     must lie within [today's low / yesterday's high,
    #     today's high / yesterday's low] (in price-ratio
    #     terms), still with the same 1.50-point allowance
    #     beyond it. A repeated bar still fails: its ~0
    #     range leaves the band at yesterday's span, and a
    #     real GLD move beyond that span stands unexplained
    #     (synthetic stale-bar overshoot: 2.09 points).
    mine = closes("GOLD", 30)
    gbars = {b[0]: b for b in
             (series.get("GOLD") or {}).get("bars", [])[-35:]}
    nxt = _gold_next_contract(mine, through)
    if nxt is None:
        VERIFY_SOURCES["GOLD"] = ("UNVERIFIED — COMEX contract "
                                  "pair unidentifiable")
        suite.fail("crosscheck GOLD: could not identify the "
                   "front COMEX contract or fetch the next "
                   "contract month (Yahoo)")
    else:
        VERIFY_SOURCES["GOLD"] = ("next COMEX contract daily "
                                  "returns (Yahoo) + GLD range "
                                  "witness (Nasdaq official "
                                  "history; CBOE delayed-quotes "
                                  "and Alpha Vantage fallbacks)")
        common = sorted(set(mine) & set(nxt))
        if len(common) < 4:
            suite.fail("crosscheck GOLD vs next COMEX "
                       "contract: only %d common dates — "
                       "cannot compare returns" % len(common))
        else:
            bad = None
            for i in range(len(common) - 3, len(common)):
                day, prev = common[i], common[i - 1]
                diff = abs((mine[day] / mine[prev] - 1)
                           - (nxt[day] / nxt[prev] - 1))
                if diff > 0.015:
                    bad = (day, diff)
                    break
            if bad:
                suite.fail("crosscheck GOLD vs next COMEX "
                           "contract: the %s daily return "
                           "differs by %.2f points (tolerance "
                           "1.50)" % (bad[0], bad[1] * 100))
            else:
                suite.note("crosscheck GOLD vs next COMEX "
                           "contract: last 3 daily returns "
                           "track within 1.50 points")
    gld = _nasdaq("GLD", through)
    if _ref_stale(gld, through):
        cb_gld = _cboe_history("GLD")
        if cb_gld and not _ref_stale(cb_gld, through):
            suite.note("crosscheck GOLD: Nasdaq GLD history "
                       "stale or unreachable — GLD verified "
                       "against the FALLBACK source, CBOE "
                       "delayed-quotes history, NOT against "
                       "Nasdaq")
            gld = cb_gld
    if _ref_stale(gld, through):
        av_gld = _alphavantage("GLD")
        if av_gld and not _ref_stale(av_gld, through):
            suite.note("crosscheck GOLD: Nasdaq GLD history "
                       "stale or unreachable — GLD verified "
                       "against the FALLBACK source, Alpha "
                       "Vantage daily history, NOT against "
                       "Nasdaq")
            gld = av_gld
    if gld is None:
        suite.fail("crosscheck GOLD: independent sources "
                   "(Nasdaq GLD history, CBOE delayed-quotes "
                   "history, Alpha Vantage) unreachable")
    else:
        common = sorted(set(mine) & set(gld))
        if len(common) < 4:
            suite.fail("crosscheck GOLD vs GLD range: only %d "
                       "common dates — cannot compare"
                       % len(common))
        else:
            bad = None
            for i in range(len(common) - 3, len(common)):
                day, prev = common[i], common[i - 1]
                bar = gbars.get(day)
                pbar = gbars.get(prev)
                if not bar or not pbar:
                    continue
                gret = gld[day] / gld[prev] - 1
                band_hi = float(bar[2]) / float(pbar[3]) - 1
                band_lo = float(bar[3]) / float(pbar[2]) - 1
                over = max(gret - band_hi, band_lo - gret)
                if over > 0.015:
                    bad = (day, over)
                    break
            if bad:
                suite.fail("crosscheck GOLD vs GLD range: "
                           "GLD's %s return runs %.2f points "
                           "beyond the band GOLD's two sessions "
                           "spanning GLD's marking window "
                           "traded (tolerance 1.50)"
                           % (bad[0], bad[1] * 100))
            else:
                suite.note("crosscheck GOLD vs GLD range: "
                           "GLD's last 3 daily returns are "
                           "explained by GOLD's traded ranges")
    # Rotating ticker sample via Nasdaq official history
    # (independent of Yahoo). Rotation is by date so every
    # eligible ticker is sampled roughly once a fortnight.
    cands = sorted(k for k, e in series.items()
                   if (e.get("symbol") or "").isalpha()
                   and len(e.get("symbol") or "") <= 5
                   and k not in HEADLINE_KEYS
                   and k not in _JOHNNY19_EXCLUDE)
    if cands:
        start = (through.toordinal() % len(cands))
        sample = [cands[(start + i) % len(cands)] for i in range(8)]
        found = 0
        for key in sample:
            sym = series[key]["symbol"]
            ref = _nasdaq(sym, through)
            src_name = "Nasdaq"
            if _ref_stale(ref, through):
                cb = _cboe_history(sym)
                if cb and not _ref_stale(cb, through):
                    suite.note("crosscheck %s: Nasdaq stale or "
                               "unreachable for %s — verified "
                               "against the FALLBACK source, "
                               "CBOE delayed-quotes history, "
                               "NOT against Nasdaq" % (key, sym))
                    ref = cb
                    src_name = "CBOE"
            if _ref_stale(ref, through):
                av = _alphavantage(sym)
                if av and not _ref_stale(av, through):
                    suite.note("crosscheck %s: Nasdaq stale or "
                               "unreachable for %s — verified "
                               "against the FALLBACK source, "
                               "Alpha Vantage daily history, "
                               "NOT against Nasdaq" % (key, sym))
                    ref = av
                    src_name = "Alpha Vantage"
            if not ref:
                suite.note("crosscheck %s: Nasdaq carries no "
                           "history for %s — noted, not failed"
                           % (key, sym))
                continue
            found += 1
            _compare(suite, "%s vs %s" % (key, src_name),
                     closes(key), ref, 0.005, 2, 5, through)
        VERIFY_SOURCES["tickers"] = ("Nasdaq official history "
                                      "(rotating sample); CBOE "
                                      "delayed-quotes history, "
                                      "then Alpha Vantage daily "
                                      "history, as named fallbacks")
        if found < 6:
            suite.fail("crosscheck tickers: only %d of the sampled "
                       "8 tickers could be verified against an "
                       "independent source (need 6)" % found)
        else:
            suite.note("crosscheck tickers: rotating sample of %d "
                       "verified against independent sources"
                       % found)


_JOHNNY19_EXCLUDE = set()  # Johnny's stocks ARE eligible for sampling


def check_split(suite, base_dir, doc):
    """The per-symbol daily split (daily/<KEY>.json + manifest,
    built by split_daily.py in the same run as the monolith) must
    equal the monolith it was derived from — symbol for symbol and
    entry for entry, with the manifest's checksums matching the
    files' actual bytes. The split and the monolith publish
    together or not at all: any divergence fails the run, the
    commit step never runs, and yesterday's matched pair stands."""
    f = "finance-chart-daily-manifest.json"
    series = doc.get("series") or {}
    mpath = os.path.join(base_dir, f)
    if not os.path.exists(mpath):
        suite.fail("%s: missing — the daily split was not built" % f)
        return
    try:
        manifest = load_json(mpath)
    except Exception as exc:
        suite.fail("%s: does not parse (%s)" % (f, exc))
        return
    if manifest.get("schema") != "finance-daily-manifest/v1":
        suite.fail("%s: unexpected schema %r"
                   % (f, manifest.get("schema")))
    for field in ("last_updated", "through"):
        if manifest.get(field) != doc.get(field):
            suite.fail("%s: %s %r does not match the monolith's %r"
                       % (f, field, manifest.get(field),
                          doc.get(field)))
    symbols = manifest.get("symbols")
    if not isinstance(symbols, dict):
        suite.fail("%s: carries no symbols map" % f)
        return
    if set(symbols) != set(series):
        missing = sorted(set(series) - set(symbols))[:5]
        extra = sorted(set(symbols) - set(series))[:5]
        suite.fail("%s: symbol set differs from the monolith "
                   "(%d vs %d; missing %s, extra %s)"
                   % (f, len(symbols), len(series), missing, extra))
        return
    if manifest.get("series_count") != len(series):
        suite.fail("%s: series_count %r != %d"
                   % (f, manifest.get("series_count"), len(series)))
    daily_dir = os.path.join(base_dir, "daily")
    for key in sorted(series):
        entry = series[key]
        info = symbols.get(key) or {}
        rel = info.get("path") or ("daily/%s.json" % key)
        path = os.path.join(base_dir, rel)
        if not os.path.exists(path):
            suite.fail("%s: listed in the manifest but missing" % rel)
            continue
        with open(path, "rb") as fh:
            raw = fh.read()
        if len(raw) != info.get("bytes"):
            suite.fail("%s: %d bytes, manifest says %r"
                       % (rel, len(raw), info.get("bytes")))
        if hashlib.sha256(raw).hexdigest() != info.get("sha256"):
            suite.fail("%s: sha256 does not match the manifest"
                       % rel)
        try:
            env = json.loads(raw)
        except Exception as exc:
            suite.fail("%s: does not parse (%s)" % (rel, exc))
            continue
        bars = entry.get("bars") or []
        own_through = bars[-1][0] if bars else None
        if env.get("schema") != "finance-daily/v1" \
                or env.get("key") != key:
            suite.fail("%s: envelope identity is not %s"
                       % (rel, key))
        if env.get("symbol") != entry.get("symbol") \
                or env.get("name") != entry.get("name"):
            suite.fail("%s: envelope symbol/name differ from the "
                       "monolith's %s entry" % (rel, key))
        if env.get("through") != own_through \
                or info.get("through") != own_through:
            suite.fail("%s: through %r / %r, the series' own last "
                       "bar is %r"
                       % (rel, env.get("through"),
                          info.get("through"), own_through))
        if info.get("bars") != len(bars):
            suite.fail("%s: manifest bar count %r, the monolith "
                       "carries %d" % (rel, info.get("bars"),
                                       len(bars)))
        if env.get("series") != entry:
            suite.fail("%s: series entry differs from the "
                       "monolith's %s entry" % (rel, key))
    if os.path.isdir(daily_dir):
        extra = sorted(n for n in os.listdir(daily_dir)
                       if n.endswith(".json")
                       and n[:-5] not in series)
        if extra:
            suite.fail("daily/: carries files the monolith has no "
                       "series for: %s" % extra[:5])
    suite.note("split: %d per-symbol files equal the monolith "
               "entry for entry (manifest checksums verified)"
               % len(series))


# ------------------------------------------------------------- main
def main():
    args = sys.argv[1:]
    base_dir = os.getcwd()
    prev_path = None
    allow_partial = "--allow-partial-rungs" in args
    skip_cross = "--skip-crosscheck" in args
    i = 0
    while i < len(args):
        if args[i] == "--dir":
            base_dir = args[i + 1]
            i += 2
        elif args[i] == "--prev":
            prev_path = args[i + 1]
            i += 2
        else:
            i += 1

    suite = Suite()
    now_utc = datetime.now(timezone.utc)
    now_et = now_utc.astimezone(ET)
    run_day = now_et.date()
    expected_through = last_completed_session(now_et)

    # The builder module is the reference implementation for the
    # recomputation. It sits beside this file in the repo; for
    # local runs it may sit in the artifact dir instead.
    fcd = None
    for cand in (os.path.dirname(os.path.abspath(__file__)), base_dir):
        if os.path.exists(os.path.join(cand, "fetch_chart_data.py")):
            sys.path.insert(0, cand)
            try:
                import fetch_chart_data as fcd
            except Exception as exc:
                suite.fail("recompute: fetch_chart_data.py could "
                           "not be imported (%s)" % exc)
            break
    if fcd is None:
        suite.fail("recompute: fetch_chart_data.py not found — "
                   "the indicator cannot be recomputed")

    daily = None
    daily_path = os.path.join(base_dir, "finance-chart-daily.json")
    try:
        daily = load_json(daily_path)
    except Exception as exc:
        suite.fail("finance-chart-daily.json: does not parse (%s)"
                   % exc)
    series = None
    through = expected_through
    if daily is not None:
        series = check_daily(suite, daily, expected_through, fcd)
        if daily.get("through"):
            through = d(daily["through"])
            # Sibling files (intraday, fine rungs) and the
            # cross-check anchor on the SESSION date: when the
            # daily through leads it only over non-session days
            # (BTC's holiday/weekend bar), the session-bound
            # series in those files correctly end at the
            # session, and their own BTC/VIX leads are judged
            # by the existing holiday-lead rule against it.
            if (through > expected_through
                    and sessions_between(expected_through,
                                         through) == 0):
                through = expected_through
    if daily is not None and series and fcd is not None:
        prev_series = None
        if prev_path:
            try:
                prev_series = (load_json(prev_path) or {}).get("series")
            except Exception:
                prev_series = None
        else:
            try:
                raw = subprocess.run(
                    ["git", "show", "HEAD:finance-chart-daily.json"],
                    cwd=base_dir, capture_output=True, timeout=120)
                if raw.returncode == 0 and raw.stdout:
                    prev_series = (json.loads(raw.stdout) or {}).get("series")
            except Exception:
                prev_series = None
        check_recompute(suite, daily, series, fcd, prev_series)

    if daily is not None:
        check_split(suite, base_dir, daily)

    btc_path = os.path.join(base_dir, "btc-state.json")
    try:
        check_btc(suite, load_json(btc_path), now_utc)
    except Exception as exc:
        suite.fail("btc-state.json: does not parse (%s)" % exc)

    intra_path = os.path.join(base_dir, "finance-intraday.json")
    try:
        check_intraday(suite, load_json(intra_path), through,
                       run_day, now_et=now_et)
    except Exception as exc:
        suite.fail("finance-intraday.json: does not parse (%s)"
                   % exc)

    if series:
        check_rungs(suite, base_dir, set(series.keys()), through,
                    allow_partial, now_utc, run_day,
                    daily_held=set((daily.get("held") or {}).keys()))
        if not skip_cross:
            check_crosscheck(suite, series, through)

    # The verification report is committed with the data, so
    # the watchdog (and anyone) can see WHICH source verified
    # each leg — in particular whether any leg ran on its
    # fallback. On a failed run nothing commits, so the served
    # copy always describes the last PUBLISHED data.
    report = {
        "generated_at": now_utc.isoformat(),
        "through": through.isoformat(),
        "crosscheck_skipped": skip_cross,
        "fallback_used": any(str(v).startswith("FALLBACK")
                             for v in VERIFY_SOURCES.values()),
        "sources": VERIFY_SOURCES,
    }
    # Declared holds are part of the published record: the daily
    # file's map verbatim, and the history file's when it carries
    # one (2026-11-29).
    if daily is not None and isinstance(daily.get("held"), dict) \
            and daily["held"]:
        report["held_series"] = daily["held"]
    # Declared rung holds (Johnny's ruling, 2026-12-05) are
    # part of the published record the same way: which series,
    # which rungs, the rungs' through date, the daily through,
    # and the reason.
    if RUNG_HOLDS:
        report["held_rungs"] = RUNG_HOLDS
    hist_path = os.path.join(base_dir, "finance-history.json")
    if os.path.exists(hist_path):
        try:
            hist_doc = load_json(hist_path)
            if isinstance(hist_doc.get("held"), dict) \
                    and hist_doc["held"]:
                report["held_history_series"] = hist_doc["held"]
        except Exception:
            pass
    try:
        with open(os.path.join(base_dir,
                               "verification-report.json"),
                  "w") as fh:
            json.dump(report, fh, indent=1, sort_keys=True)
            fh.write("\n")
    except Exception as exc:
        print("WARNING: verification-report.json could not be "
              "written (%s)" % exc)

    for line in suite.notes:
        print("ok: %s" % line)
    if suite.failures:
        for line in suite.failures:
            print("FAIL: %s" % line)
        print("VERIFY FAILED — %d problem(s); the commit step "
              "must not run." % len(suite.failures))
        return 1
    print("VERIFY PASSED — built data is internally consistent, "
          "calendar-true, and cross-checked.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
