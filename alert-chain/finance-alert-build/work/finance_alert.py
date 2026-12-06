#!/usr/bin/env python3
"""Finance buy / sell signal alert trigger (Buttondown).

The Finance page's mirror of the Bitcoin zone alert
(../../buttondown-build/work/golden_alert.py — the architecture,
fetch hardening, state discipline and email voice here follow it).

Reads https://johnny-oneal.com/finance-chart-daily.json — written
by the market workflow's fetch_chart_data.py — and emails the
Buttondown list (the same johnnybryantoneal newsletter as the
Bitcoin alerts) on a day when NEW buy or sell dots appear on the
chart for the watched series: Johnny's 19 stocks plus the S&P 500
(SPX), the Nasdaq Composite (IXIC), gold (GOLD) and Bitcoin (BTC).

What "new" means (the send rule):
  * The script keeps its own state file: the last data as_of it
    emailed, and per-series fingerprints — the full buy-day and
    sell-day sets it last saw, with a SHA-256 of each.
  * A run emails only when BOTH hold: the data's as_of ("through")
    has advanced past the last emailed as_of, AND at least one
    watched series gained a buy or sell day whose date is that
    series' own latest bar date (a series' latest date is its own:
    Bitcoin trades weekends, the stocks do not).
  * No new dots on the latest date — no email. The same data date
    is never emailed twice: after a send, the emailed as_of is the
    gate, and a later run on the same data stands down.
  * A fresh state (no fingerprints) establishes the baseline from
    the first data it sees and emails NOTHING — the whole history
    of dots is never mailed. Emails start with the next advance.

Each signal in the email carries the day's readings, recomputed
from the JSON's own bars, P/E array and VIX series with the
pipeline's own formulas (Wilder RSI(14); drawdown = close against
the trailing 504-bar high; PEG = P/E over the mean of the three
most recent year-over-year EPS growth rates, capped at 25 — the
_sig_rsi / _sig_drawdown / _sig_peg definitions in
fetch_chart_data.py, ported verbatim). The JSON carries no separate
RSI / drawdown / PEG arrays, so nothing here invents a reading: a
value the formulas leave undefined that day is omitted, and the
four no-PEG series (SPX, IXIC, GOLD, BTC) never show a PEG — for
them the pipeline itself never calculates one.

The email is the Bitcoin alert's construction and voice (Johnny,
2026-11-24 — the two alerts must feel like one system): Buttondown's
naked template, a dark panel in the site's own colours, and the same
footer — "— Johnny · Sent for the love of the game. Nothing sold,
no ads." The subject is the Bitcoin subject's grammar — "Johnny's
Finance Indicator: Buy zone entered — MSTR" on a run's first day,
"... Buy zone, day {N} — MSTR" after (the day counted from the
data's own dot sets, the way the Bitcoin alert counts its run
through the published score series). The body follows the Bitcoin
body's order: the signal panels, the primary signal's chart as an
embedded picture (rendered from this same JSON — the price line
with its buy and sell dots, the signal day's dot ringed — and
hosted through Buttondown's images API, as the Bitcoin card is;
if rendering or hosting ever fails the alert still sends, with a
chart link in the picture's place), a summary line per signal in
the Bitcoin state line's cadence, the standing expectation line,
the closer, and the indicator's definitions in one collapsed
"How to read this" block.

Usage:
  python3 finance_alert.py [--dry-run] [--state PATH] [--data PATH]
                          [--chart-out PATH]

  --dry-run   fetch (or read --data) and compose, print what would
              happen, never send, never write the state file.
  --state     state file path (default: finance_alert_state.json
              next to this script; env FINANCE_ALERT_STATE works).
  --data      read the chart JSON from this local file instead of
              fetching it (proof runs).
  --chart-out also write the rendered chart PNG to this path
              (dry-run runs).
  env FINANCE_ALERT_DATA_URL overrides the data URL (test hook).
  env FINANCE_ALERT_CHART_URL: compose with this already-hosted
              chart image URL instead of rendering and hosting a
              fresh chart (proof runs; a live send with it set
              skips the render and the upload).

Exit code is 0 for every normal outcome (sent / baseline set /
no advance / no new dots) and 1 only when the fetch or the send
actually failed, so a broken run is visible to whatever schedules
this.
"""
import bisect
import hashlib
import http.client
import json
import os
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections import deque
from datetime import datetime, timezone

try:
    from zoneinfo import ZoneInfo
    ET_ZONE = ZoneInfo("America/New_York")
except Exception:  # no tzdata on the host: UTC rather than a crash
    ET_ZONE = timezone.utc

DATA_URL = os.environ.get("FINANCE_ALERT_DATA_URL",
                          "https://johnny-oneal.com/finance-chart-daily.json")
DATA_HOST = "johnny-oneal.com"
FALLBACK_IP = "185.199.108.153"  # GitHub Pages; the VM's DNS sinkholes the domain
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_STATE = os.path.join(SCRIPT_DIR, "finance_alert_state.json")
CHART_URL = "https://johnny-oneal.com/finance.html#chart"

# Johnny's 22 stocks — the membership list (Johnny's ruling,
# 2026-12-06): exactly these, mirroring scoreboard-stocks.json.
# ANT is not one of Johnny's stocks; it left this scope with the
# membership fix and stays covered on the site (All Stocks).
HIS_22 = ("GOOGL", "JPM", "WMT", "WM", "COST", "LLY", "TSLA",
          "NVDA", "AMD", "MU", "TSM", "MSTR", "PLTR", "AAOI",
          "IREN", "CIFR", "ASST", "SPCX", "NBIS", "CNSWF", "CRWV",
          "BRK.B")
BENCHMARKS = ("SPX", "IXIC", "GOLD", "BTC")
WATCHED = HIS_22 + BENCHMARKS
# The pipeline never calculates a PEG for these four (no earnings
# exist); their emails never show one.
NO_PEG_KEYS = frozenset(BENCHMARKS)

sys.path.insert(0, "/home/hatch/workspace/custom-connectors/"
                   "custom.buttondown/bin")
sys.path.insert(0, "/home/hatch/workspace/combined-alert-build/work")


# ---------------------------------------------------------------------
# Fetching — the golden alert's hardening, verbatim in behaviour:
# a body must arrive complete (Content-Length checked when the
# response declares one) and parse as a JSON object; plain fetch
# three times, then the direct-IP route twice; every route failing
# propagates and the caller exits without sending — an alert never
# goes out on stale or partial data.
# ---------------------------------------------------------------------

def _read_body(response):
    body = response.read()
    headers = getattr(response, "headers", None)
    declared = None
    if headers is not None:
        try:
            declared = headers.get("Content-Length")
        except Exception:
            declared = None
    if declared is not None:
        try:
            expected = int(declared)
        except (TypeError, ValueError):
            expected = None
        if expected is not None and len(body) != expected:
            raise http.client.IncompleteRead(body, expected)
    return body


def _parse_data(body):
    data = json.loads(body.decode("utf-8"))
    if not isinstance(data, dict) or not isinstance(
            data.get("series"), dict):
        raise ValueError("fetched data is not the chart JSON object")
    return data


def _fetch_bytes_via_proxy(url, timeout):
    """Fetch a URL's body through the environment's proxy with
    http.client, sending an explicit `Connection: keep-alive` header.

    urllib.request cannot serve the plain route: it always sends
    `Connection: close` (the header is force-set in
    AbstractHTTPHandler.do_open, so a header on the Request cannot
    override it), and the current egress proxy truncates response
    bodies on requests carrying that header — proven 2026-11-24,
    bodies cut at multiples of 16,384 bytes while the same request
    with `Connection: keep-alive` arrives complete. http.client
    sends no Connection header of its own, so the keep-alive header
    below is the one that reaches the proxy. The returned body still
    goes through _read_body's completeness check at the call sites."""
    parts = urllib.parse.urlsplit(url)
    path = parts.path or "/"
    if parts.query:
        path += "?" + parts.query
    proxy_url = None
    for name in ("https_proxy", "HTTPS_PROXY", "http_proxy", "HTTP_PROXY"):
        proxy_url = os.environ.get(name)
        if proxy_url:
            break
    if proxy_url:
        proxy = urllib.parse.urlsplit(proxy_url)
        conn = http.client.HTTPSConnection(
            proxy.hostname, proxy.port or 80, timeout=timeout)
        conn.set_tunnel(parts.hostname, parts.port or 443)
    else:
        conn = http.client.HTTPSConnection(
            parts.hostname, parts.port or 443, timeout=timeout)
    try:
        conn.request("GET", path, headers={
            "User-Agent": "finance-alert/1.0",
            "Connection": "keep-alive"})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError("plain fetch HTTP %s" % response.status)
        return _read_body(response)
    finally:
        conn.close()


def _fetch_via_ip(url):
    parts = urllib.parse.urlsplit(url)
    path = parts.path or "/"
    if parts.query:
        path += "?" + parts.query
    context = ssl.create_default_context()
    raw = socket.create_connection((FALLBACK_IP, 443), timeout=30)
    try:
        tls = context.wrap_socket(raw, server_hostname=DATA_HOST)
    except Exception:
        raw.close()
        raise
    conn = http.client.HTTPSConnection(DATA_HOST, timeout=30)
    conn.sock = tls
    try:
        conn.request("GET", path,
                     headers={"User-Agent": "finance-alert/1.0"})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError("fallback fetch HTTP %s" % response.status)
        return _parse_data(_read_body(response))
    finally:
        conn.close()


def fetch_data(url=DATA_URL):
    """Return (data dict, how) where how is 'plain' or 'ip-fallback'."""
    plain_error = None
    for attempt in range(3):
        try:
            return _parse_data(
                _fetch_bytes_via_proxy(url, 60)), "plain"
        except Exception as exc:  # incomplete or bad body: retry
            plain_error = exc
            if attempt < 2:
                time.sleep(2)
    if urllib.parse.urlsplit(url).hostname != DATA_HOST:
        raise plain_error
    ip_error = None
    for attempt in range(2):
        try:
            return _fetch_via_ip(url), "ip-fallback"
        except Exception as exc:
            ip_error = exc
            if attempt < 1:
                time.sleep(2)
    raise ip_error or plain_error


# ---------------------------------------------------------------------
# The day's readings — the pipeline's own formulas
# (fetch_chart_data.py: _sig_rsi, _sig_drawdown, _sig_peg),
# ported verbatim so a reading here is the reading the chart used.
# ---------------------------------------------------------------------

def _rsi(closes, period=14):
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


def _drawdown(closes):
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


def _peg(bars, pe):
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


def readings_for(data, key, day):
    """The readings the email prints for one signal: the close, the
    daily RSI, the VIX (the last VIX close on or before the day),
    the drawdown from the two-year high, and the PEG where the
    pipeline calculates one. Anything undefined that day is left
    out — never invented."""
    series = data["series"][key]
    bars = series["bars"]
    dates = [b[0] for b in bars]
    try:
        i = dates.index(day)
    except ValueError:
        return {}
    closes = [float(b[4]) for b in bars]
    out = {"close": closes[i]}
    rsi = _rsi(closes)
    if rsi[i] is not None:
        out["rsi"] = rsi[i]
    dd = _drawdown(closes)
    if dd[i] is not None:
        out["drawdown"] = dd[i]
    vix_series = (data.get("series") or {}).get("VIX") or {}
    vix_bars = vix_series.get("bars") or []
    if vix_bars:
        vix_dates = [b[0] for b in vix_bars]
        j = bisect.bisect_right(vix_dates, day) - 1
        if j >= 0:
            out["vix"] = float(vix_bars[j][4])
    if key not in NO_PEG_KEYS:
        peg = _peg(bars, series.get("pe"))
        if peg[i] is not None:
            out["peg"] = peg[i]
    return out


# ---------------------------------------------------------------------
# The diff — fingerprints and new dots.
# ---------------------------------------------------------------------

def _fingerprint(days):
    return hashlib.sha256(
        "\n".join(sorted(days)).encode("utf-8")).hexdigest()


def current_fingerprints(data):
    """{key: {"buy": [...], "sell": [...], "buy_sha": ..., ...}}
    for every watched series the data carries."""
    out = {}
    series = data.get("series") or {}
    for key in WATCHED:
        entry = series.get(key)
        if not isinstance(entry, dict):
            continue
        buy = sorted(entry.get("buy") or [])
        sell = sorted(entry.get("sell") or [])
        out[key] = {"buy": buy, "sell": sell,
                    "buy_sha": _fingerprint(buy),
                    "sell_sha": _fingerprint(sell)}
    return out


def find_new_signals(data, previous):
    """New dots: days a watched series gained since the previous
    fingerprints, kept only when the gained day is that series'
    own latest bar date. Returns a list of dicts:
    {key, name, side ("buy"/"sell"), day, readings}."""
    series = data.get("series") or {}
    signals = []
    for key in WATCHED:
        entry = series.get(key)
        if not isinstance(entry, dict):
            continue
        bars = entry.get("bars") or []
        if not bars:
            continue
        latest = bars[-1][0]
        prev = previous.get(key) or {}
        for side in ("buy", "sell"):
            gained = sorted(set(entry.get(side) or [])
                            - set(prev.get(side) or []))
            for day in gained:
                if day == latest:
                    signals.append({
                        "key": key,
                        "name": entry.get("name") or key,
                        "side": side,
                        "day": day,
                        "readings": readings_for(data, key, day),
                    })
    # buys first, then sells, each by the stock's name — the same
    # order the subject lists them in.
    signals.sort(key=lambda s: (0 if s["side"] == "buy" else 1,
                                s["name"]))
    return signals


# ---------------------------------------------------------------------
# The email — the Bitcoin alert's construction (naked template,
# dark panel, real text, the same footer).
# ---------------------------------------------------------------------

_EDITOR_MODE = "<!-- buttondown-editor-mode: fancy -->"
_FONT_STACK = ("-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, "
               "Helvetica, Arial, sans-serif")
_PANEL_BG = "#07090e"
_PANEL_BORDER = "#1a1d23"
_PANEL_TEXT = "#f0f3f6"
_PANEL_MUTED = "#94a3b8"
_PANEL_LINK = "#4da6ff"
_BUY_GREEN = "#22c55e"
_SELL_RED = "#ef4444"
_CLOSER = "A reading of the indicator, not a promise."
# The standing expectation line: the Bitcoin alert's cadence (two
# sentences opening "You will get one of these") carrying the
# finance alert's own facts — an email only ever follows NEW dots.
_EXPECTATION = ("You will get one of these on each day new buy or "
                "sell dots appear. No email goes out on any other "
                "day.")
# The indicator's definitions, in the Bitcoin card explainer's
# format — (bold lead-in, remainder) pairs — riding in the email's
# collapsed "How to read this" block (_legend_details below), never
# on the email's face. Every number is the indicator's own settled
# rule: a dot means the day's shared conditions held at once.
_READ_LINES = (
    ("Buy dots \u2014 ",
     "the green dots: a day the buy conditions all held at once "
     "\u2014 RSI at or below 30, the VIX at or above 25, the close "
     "at least 30% below the trailing two-year high, and a PEG at "
     "or below 1 where the series has the earnings to compute one."),
    ("Sell dots \u2014 ",
     "the red dots: a day the sell conditions all held at once, "
     "five trading days running \u2014 RSI over 70, the VIX under "
     "15, the close at or above one and a half times its 200-week "
     "average, and a PEG at or above 2 where one is computed."),
    ("RSI \u2014 ",
     "the relative strength index over 14 days, on a scale of 0 to "
     "100: how hard the price has moved lately. At or below 30 is "
     "oversold; over 70 is overbought."),
    ("Drawdown and PEG \u2014 ",
     "the drawdown is the close against the highest close of the "
     "last two years. The PEG is the price-to-earnings ratio "
     "divided by the earnings growth rate \u2014 at or below 1, the "
     "price is low for the growth. The two indexes, gold and "
     "Bitcoin have no earnings, so no PEG is ever computed for "
     "them."),
)
_FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
_FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def _fmt_day(iso):
    try:
        return datetime.strptime(iso, "%Y-%m-%d").strftime("%b %-d, %Y")
    except Exception:
        return iso


def _fmt_money(value):
    if value >= 1000:
        return "${:,.2f}".format(value)
    return "${:.2f}".format(value)


def _readings_line(readings):
    parts = []
    if readings.get("close") is not None:
        parts.append("Close " + _fmt_money(readings["close"]))
    if readings.get("rsi") is not None:
        parts.append("RSI %.1f" % readings["rsi"])
    if readings.get("vix") is not None:
        parts.append("VIX %.2f" % readings["vix"])
    if readings.get("drawdown") is not None:
        parts.append("Drawdown %+.1f%%" % (readings["drawdown"] * 100.0))
    if readings.get("peg") is not None:
        parts.append("PEG %.2f" % readings["peg"])
    return " \u00b7 ".join(parts)


def _signal_day_count(data, key, side, day):
    """Which day of the current run of same-side dots the signal
    day is (1-based), counted back through the series' own bar
    dates — consecutive bars whose date sits in the side's dot
    set, the signal day closing the run. The finance mirror of
    the Bitcoin alert's _run_day (which counts its run back
    through the published score series): the count is derived
    from the data itself, so no state tracking is needed.
    Returns None when the day is not a dot in the series' bars."""
    series = (data.get("series") or {}).get(key) or {}
    bars = series.get("bars") or []
    dates = [b[0] for b in bars]
    try:
        i = dates.index(day)
    except ValueError:
        return None
    dots = set(series.get(side) or [])
    if day not in dots:
        return None
    count = 0
    while i >= 0 and dates[i] in dots:
        count += 1
        i -= 1
    return count


def _prev_bar_day(data, key, day):
    """The bar date immediately before `day` in the series, or
    None when there is none."""
    series = (data.get("series") or {}).get(key) or {}
    dates = [b[0] for b in (series.get("bars") or [])]
    try:
        i = dates.index(day)
    except ValueError:
        return None
    return dates[i - 1] if i > 0 else None


def subject_for(data, signals):
    """The subject in the Bitcoin subject's grammar (subject_line
    in golden_alert.py): the indicator's name and the zone fact,
    nothing else — no emoji, the numbers in the preheader and the
    body. A single signal appends its ticker after the zone
    phrase, word for word the Bitcoin shape: "Johnny's Finance
    Indicator: Buy zone entered \u2014 MSTR" on the run's entry
    day, "Johnny's Finance Indicator: Buy zone, day 3 \u2014 MSTR"
    from day 2 (sell mirrors). A multi-signal day keeps the zone
    phrase and lists the tickers after it; the per-name day
    counts ride in the body's summary lines, since each name's
    count is its own."""
    if len(signals) == 1:
        s = signals[0]
        zone = "Buy" if s["side"] == "buy" else "Sell"
        day = _signal_day_count(data, s["key"], s["side"], s["day"])
        if day and day >= 2:
            return ("Johnny's Finance Indicator: %s zone, day %d "
                    "\u2014 %s" % (zone, day, s["key"]))
        return ("Johnny's Finance Indicator: %s zone entered "
                "\u2014 %s" % (zone, s["key"]))
    buys = [s for s in signals if s["side"] == "buy"]
    sells = [s for s in signals if s["side"] == "sell"]
    names = ", ".join(s["key"] for s in signals)
    if buys and sells:
        return ("Johnny's Finance Indicator: Buy and sell zones "
                "\u2014 " + names)
    if buys:
        return "Johnny's Finance Indicator: Buy zone \u2014 " + names
    return "Johnny's Finance Indicator: Sell zone \u2014 " + names


def inbox_preheader(data, signals):
    """The hidden preheader — the Bitcoin inbox_preheader's
    mirror: the facts an inbox list shows under the subject. Per
    signal, the ticker and its close in the body's own rendering;
    a single signal on its entry day closes with Bitcoin's own
    words, "First day in the zone"."""
    parts = []
    for s in signals:
        close = s["readings"].get("close")
        if close is not None:
            parts.append("%s %s" % (s["key"], _fmt_money(close)))
        else:
            parts.append(s["key"])
    if len(signals) == 1:
        s = signals[0]
        day = _signal_day_count(data, s["key"], s["side"], s["day"])
        if not day or day < 2:
            parts.append("First day in the zone")
    return " \u00b7 ".join(parts)


def _state_line(data, s):
    """One signal's summary line, in the Bitcoin state line's
    exact cadence \u2014 the day of the run, the reading today and
    yesterday, the price last: "Day 3 in the buy zone \u00b7 RSI
    27.0 today, 31.4 yesterday \u00b7 MSTR $84.40." The reading
    is the RSI (the one reading every dot day carries); yesterday
    is the previous bar's RSI from the same formulas, omitted
    when undefined. Day 1 reads "First day in the buy zone"."""
    zone = "buy" if s["side"] == "buy" else "sell"
    day = _signal_day_count(data, s["key"], s["side"], s["day"])
    if day and day >= 2:
        parts = ["Day %d in the %s zone" % (day, zone)]
    else:
        parts = ["First day in the %s zone" % zone]
    readings = s["readings"]
    if readings.get("rsi") is not None:
        segment = "RSI %.1f today" % readings["rsi"]
        prev = _prev_bar_day(data, s["key"], s["day"])
        if prev:
            yesterday = readings_for(data, s["key"], prev)
            if yesterday.get("rsi") is not None:
                segment += ", %.1f yesterday" % yesterday["rsi"]
        parts.append(segment)
    if readings.get("close") is not None:
        parts.append("%s %s" % (s["key"],
                                _fmt_money(readings["close"])))
    return " \u00b7 ".join(parts) + "."


def _legend_details():
    """The indicator's definitions as ONE collapsed block \u2014
    the Bitcoin email's "How to read this" dropdown, construction
    and all (a <details> element, closed by default; clients that
    ignore it show the paragraphs open, degraded, never broken,
    and the block sits low in the email by design)."""
    import html as _html

    def esc(text):
        return _html.escape(text, quote=True)

    paras = "".join(
        '<p style="margin:0 0 10px;font-family:%s;font-size:13.5px;'
        'line-height:1.65;color:%s;"><strong>%s</strong>%s</p>'
        % (_FONT_STACK, _PANEL_TEXT, esc(lead), esc(rest))
        for lead, rest in _READ_LINES)
    return (
        '<details style="margin:16px 0 0;">'
        '<summary style="font-family:%s;font-size:13.5px;'
        'line-height:1.65;color:%s;cursor:pointer;">'
        'How to read this</summary>'
        '<div style="margin:12px 0 0;">%s</div></details>'
        % (_FONT_STACK, _PANEL_MUTED, paras))


def chart_alt_text(data, signal):
    """Alt text for the chart snapshot: names the chart and the
    day its data is through, so the email still says what the
    picture shows with images blocked."""
    as_of = data.get("through") or data.get("last_updated") or ""
    text = ("The %s chart from the finance page, with its buy "
            "and sell dots" % signal["name"])
    if as_of:
        text += " \u2014 data through " + _fmt_day(as_of)
    return text + "."


def render_chart(data, signal):
    """Draw the primary signal's chart snapshot and return PNG
    bytes, or None when the series cannot be drawn. The last five
    years of daily closes from the same JSON the email reports
    \u2014 the window the page's own share snapshots open on \u2014
    in the site's palette and the og snapshots' construction:
    dark stage (#07090e), the white price line, muted labels,
    DejaVu; the series' buy dots in the buy green and sell dots
    in the sell red on the line, and the signal day's dot ringed
    in white. (The site's per-name og-finance snapshots draw the
    Price view without the signal dots, so the email renders its
    own from the data in hand.) Drawn at 2x and downscaled, like
    the Bitcoin card."""
    from PIL import Image, ImageDraw, ImageFont

    series = (data.get("series") or {}).get(signal["key"]) or {}
    bars = series.get("bars") or []
    if len(bars) < 30:
        return None
    win = bars[-1260:]  # ~5 trading years, the page's 5Y window
    dates = [b[0] for b in win]
    closes = [float(b[4]) for b in win]
    buy_days = set(series.get("buy") or [])
    sell_days = set(series.get("sell") or [])

    SS = 2
    W, H = 1200, 630
    BG = (7, 9, 14)
    TEXT = (240, 243, 246)
    MUTED = (148, 163, 184)
    GREEN = (34, 197, 94)
    RED = (239, 68, 68)
    GRID = tuple(int(round(255 * 0.07 + BG[i] * 0.93))
                 for i in range(3))

    def font(path, size):
        return ImageFont.truetype(path, int(size * SS))

    f_title = font(_FONT_BOLD, 30)
    f_price = font(_FONT_BOLD, 30)
    f_small = font(_FONT_REG, 15)
    f_axis = font(_FONT_REG, 14)

    img = Image.new("RGB", (W * SS, H * SS), BG)
    draw = ImageDraw.Draw(img)

    def X(value):
        return value * SS

    # the header, the og snapshots' own: name at the left, the
    # latest close at the right with the data date under it, and
    # the legend row under the name.
    title = "%s (%s)" % (signal["name"], signal["key"])
    draw.text((X(28), X(26)), title, font=f_title, fill=TEXT)
    price_text = _fmt_money(closes[-1])
    pw = draw.textlength(price_text, font=f_price)
    draw.text((X(W - 28) - pw, X(26)), price_text, font=f_price,
              fill=TEXT)
    as_of = data.get("through") or data.get("last_updated") or ""
    if as_of:
        sub = "Data through " + _fmt_day(as_of)
        sw = draw.textlength(sub, font=f_small)
        draw.text((X(W - 28) - sw, X(66)), sub, font=f_small,
                  fill=MUTED)
    lx = 28
    ly = 78
    draw.line([X(lx), X(ly + 5), X(lx + 26), X(ly + 5)], fill=TEXT,
              width=X(3))
    draw.text((X(lx + 34), X(ly - 6)), "Price", font=f_small,
              fill=MUTED)
    lx += 34 + draw.textlength("Price", font=f_small) / SS + 22
    for label, colour in (("Buy dots", GREEN), ("Sell dots", RED)):
        cx, cy, r = X(lx + 6), X(ly + 5), X(6)
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=colour)
        draw.text((X(lx + 18), X(ly - 6)), label, font=f_small,
                  fill=MUTED)
        lx += 18 + draw.textlength(label, font=f_small) / SS + 22

    # the plot
    plot_l, plot_r = 28, W - 84
    plot_t, plot_b = 128, H - 46
    lo, hi = min(closes), max(closes)
    pad = (hi - lo) * 0.06 or 1.0
    # prices never go below zero, so the axis floor clamps at 0 —
    # the pad below the minimum price applies only where it stays
    # positive; no negative gridline labels.
    lo, hi = max(0.0, lo - pad), hi + pad

    def px(i):
        return X(plot_l + (plot_r - plot_l) * i / (len(closes) - 1))

    def py(v):
        return X(plot_t + (plot_b - plot_t) * (hi - v) / (hi - lo))

    for frac in (0.0, 0.25, 0.5, 0.75, 1.0):
        v = lo + (hi - lo) * frac
        y = py(v)
        draw.line([X(plot_l), y, X(plot_r), y], fill=GRID,
                  width=SS)
        label = "{:,.2f}".format(v)
        lw = draw.textlength(label, font=f_axis)
        draw.text((X(W - 28) - lw, y - X(8)), label, font=f_axis,
                  fill=MUTED)
    ticks = 5
    for k in range(ticks):
        i = int((len(closes) - 1) * k / (ticks - 1))
        try:
            label = datetime.strptime(
                dates[i], "%Y-%m-%d").strftime("%b \u2019%y")
        except Exception:
            label = dates[i]
        lw = draw.textlength(label, font=f_axis)
        x = px(i) - lw / 2
        x = max(X(4), min(x, X(W - 4) - lw))
        draw.text((x, X(plot_b + 12)), label, font=f_axis,
                  fill=MUTED)

    points = [(px(i), py(v)) for i, v in enumerate(closes)]
    draw.line(points, fill=TEXT, width=X(2))

    def dot(i, colour, r):
        cx, cy = points[i]
        rr = X(r)
        draw.ellipse([cx - rr, cy - rr, cx + rr, cy + rr],
                     fill=colour)

    for i, day in enumerate(dates):
        if day in buy_days:
            dot(i, GREEN, 5)
        elif day in sell_days:
            dot(i, RED, 5)
    # the signal day's dot, ringed \u2014 by the send rule it is the
    # series' latest bar, the line's last point.
    try:
        si = dates.index(signal["day"])
    except ValueError:
        si = len(dates) - 1
    colour = GREEN if signal["side"] == "buy" else RED
    cx, cy = points[si]
    rr = X(10)
    draw.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=TEXT)
    rr = X(6)
    draw.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=colour)

    img = img.resize((W, H), Image.LANCZOS)
    import io
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def upload_image(png_bytes, data, filename="finance-chart.png",
                 content_type="image/png"):
    """Host an image through Buttondown's images API \u2014 the
    Bitcoin alert's upload_image, verbatim in construction \u2014
    and return the hosted URL from the response's 'image' field.
    Raises on any failure; the caller decides the fallback."""
    import buttondown  # the connector helper; owns the authed opener
    boundary = "finance-alert-" + uuid.uuid4().hex
    head = (
        "--" + boundary + "\r\n"
        'Content-Disposition: form-data; name="image"; '
        'filename="' + filename + '"\r\n'
        "Content-Type: " + content_type + "\r\n\r\n"
    ).encode("utf-8")
    meta = json.dumps({"source": "finance_alert.py",
                       "as_of": data.get("through")
                       or data.get("last_updated")})
    mid = (
        "\r\n--" + boundary + "\r\n"
        'Content-Disposition: form-data; name="metadata"\r\n\r\n'
        + meta + "\r\n"
    ).encode("utf-8")
    tail = ("--" + boundary + "--\r\n").encode("utf-8")
    request = urllib.request.Request(buttondown.BASE + "/images",
                                     data=head + png_bytes + mid + tail,
                                     method="POST")
    request.add_header("Content-Type",
                       "multipart/form-data; boundary=" + boundary)
    try:
        with buttondown._open(request) as response:
            status = response.status
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:300]
        raise RuntimeError("images API HTTP %s: %s" % (exc.code, detail))
    if status not in (200, 201) or not payload.get("image"):
        raise RuntimeError("images API HTTP %s: %s" % (status, payload))
    return payload["image"]


def compose(data, signals, chart_url=None):
    """Build (subject, HTML body) for one day's new signals, in
    the Bitcoin alert's body order: the signal panels lead (each
    name with its dot and the day's readings); under them the
    primary signal's chart as an embedded picture, linked to the
    chart page (without a hosted chart, the chart link as text
    instead \u2014 the fallback if rendering or hosting ever
    fails); the summary lines in the Bitcoin state line's
    cadence; the standing expectation line; the closer; and the
    definitions in their one collapsed "How to read this" block.
    The body's first node is the hidden preheader (the per-signal
    tickers and closes). The footer is unchanged."""
    import html as _html

    def esc(text):
        return _html.escape(text, quote=True)

    subject = subject_for(data, signals)

    blocks = []
    for idx, s in enumerate(signals):
        colour = _BUY_GREEN if s["side"] == "buy" else _SELL_RED
        word = "Buy" if s["side"] == "buy" else "Sell"
        blocks.append(
            '<p style="margin:%s;font-family:%s;font-size:14.5px;'
            'line-height:1.6;color:%s;">'
            '<span style="color:%s;">\u25cf</span> '
            '<strong>%s (%s) \u2014 %s</strong> \u00b7 %s</p>'
            % ("0" if idx == 0 else "16px 0 0",
               _FONT_STACK, _PANEL_TEXT, colour,
               esc(s["name"]), esc(s["key"]), word,
               esc(_fmt_day(s["day"]))))
        line = _readings_line(s["readings"])
        if line:
            blocks.append(
                '<p style="margin:2px 0 0;font-family:%s;'
                'font-size:13.5px;line-height:1.65;color:%s;">%s</p>'
                % (_FONT_STACK, _PANEL_MUTED, esc(line)))
    if chart_url:
        blocks.append(
            '<p style="margin:18px 0 0;">'
            '<a href="%s" style="text-decoration:none;">'
            '<img src="%s" alt="%s" width="600" '
            'style="display:block;width:100%%;max-width:600px;'
            'height:auto;border:0;border-radius:12px;" /></a></p>'
            % (CHART_URL, esc(chart_url),
               esc(chart_alt_text(data, signals[0]))))
    else:
        blocks.append(
            '<p style="margin:18px 0 0;font-family:%s;font-size:14.5px;'
            'line-height:1.6;color:%s;">See the chart: '
            '<a href="%s" style="color:%s;">%s</a></p>'
            % (_FONT_STACK, _PANEL_TEXT, CHART_URL, _PANEL_LINK,
               CHART_URL))
    for idx, s in enumerate(signals):
        blocks.append(
            '<p style="margin:%s;font-family:%s;font-size:14.5px;'
            'line-height:1.6;color:%s;">%s</p>'
            % ("18px 0 0" if idx == 0 else "6px 0 0",
               _FONT_STACK, _PANEL_TEXT, esc(_state_line(data, s))))
    blocks.append(
        '<p style="margin:12px 0 0;font-family:%s;font-size:13.5px;'
        'line-height:1.65;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_MUTED, esc(_EXPECTATION)))
    blocks.append(
        '<p style="margin:12px 0 0;font-family:%s;font-size:13.5px;'
        'line-height:1.65;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_MUTED, _CLOSER))
    blocks.append(_legend_details())
    panel = (
        '<table role="presentation" width="100%%" cellpadding="0" '
        'cellspacing="0" border="0"><tr><td align="center">'
        '<table role="presentation" width="100%%" cellpadding="0" '
        'cellspacing="0" border="0" style="max-width:648px;">'
        '<tr><td style="background:%s;border:1px solid %s;'
        'border-radius:16px;padding:26px 24px;">%s</td></tr>'
        '</table></td></tr></table>'
        % (_PANEL_BG, _PANEL_BORDER, "".join(blocks)))
    footer = (
        '<table role="presentation" width="100%%" cellpadding="0" '
        'cellspacing="0" border="0"><tr><td align="center">'
        '<table role="presentation" width="100%%" cellpadding="0" '
        'cellspacing="0" border="0" style="max-width:648px;">'
        '<tr><td align="center" style="padding:16px 24px 0;'
        'font-family:%s;font-size:12px;line-height:1.6;color:%s;">'
        'You subscribed to the finance buy and sell signal alerts '
        'at johnny-oneal.com.<br />'
        '\u2014 Johnny \u00b7 Sent for the love of the game. '
        'Nothing sold, no ads.<br />'
        '<a href="{{ unsubscribe_url }}" style="color:%s;">'
        'Unsubscribe</a></td></tr></table></td></tr></table>'
        % (_FONT_STACK, _PANEL_MUTED, _PANEL_MUTED))
    canvas = (
        '<table role="presentation" width="100%%" cellpadding="0" '
        'cellspacing="0" border="0" bgcolor="%s"><tr>'
        '<td style="background:%s;padding:28px 12px 32px;">%s%s'
        '</td></tr></table>'
        % (_PANEL_BG, _PANEL_BG, panel, footer))
    preheader = (
        '<div style="display:none;mso-hide:all;visibility:hidden;'
        'max-height:0;overflow:hidden;">%s</div>'
        % esc(inbox_preheader(data, signals)))
    return subject, _EDITOR_MODE + "\n" + preheader + canvas + "\n"


# ---------------------------------------------------------------------
# State — the golden alert's pattern: a JSON file beside the script,
# written through a temp file and os.replace.
# ---------------------------------------------------------------------

def load_state(path):
    try:
        with open(path, "r", encoding="utf-8") as fh:
            state = json.load(fh)
        if isinstance(state, dict):
            return state
    except Exception:
        pass
    return {"version": 1, "last_emailed_as_of": None,
            "last_seen_as_of": None, "fingerprints": {},
            "last_check": None, "last_send": None}


def save_state(path, state):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(state, fh, indent=1, sort_keys=True)
    os.replace(tmp, path)


def _opt(argv, name):
    if name in argv:
        return argv[argv.index(name) + 1]
    return None


def _chart_out(argv, data, signals):
    """Render the primary signal's chart to --chart-out's path
    when asked (proof runs) \u2014 the Bitcoin alert's --card-out,
    mirrored."""
    path = _opt(argv, "--chart-out")
    if not path:
        return
    png = render_chart(data, signals[0])
    if png is None:
        print("Chart render produced nothing \u2014 no file written.")
        return
    with open(path, "wb") as fh:
        fh.write(png)
    print("Chart render written: %s (%d bytes)" % (path, len(png)))


def main(argv):
    dry_run = "--dry-run" in argv
    state_path = (_opt(argv, "--state")
                  or os.environ.get("FINANCE_ALERT_STATE")
                  or DEFAULT_STATE)
    data_path = _opt(argv, "--data")
    if data_path:
        try:
            with open(data_path, "rb") as fh:
                data = _parse_data(fh.read())
            how = "file"
        except Exception as exc:
            print("ERROR: could not read %s: %s" % (data_path, exc))
            return 1
    else:
        try:
            data, how = fetch_data()
        except Exception as exc:
            print("ERROR: could not fetch %s: %s" % (DATA_URL, exc))
            return 1
    as_of = data.get("through") or data.get("last_updated")
    print("finance-chart-daily as_of=%s (fetch: %s)" % (as_of, how))

    state = load_state(state_path)
    state["last_check"] = datetime.now(timezone.utc).isoformat()
    state["fetch"] = how
    current = current_fingerprints(data)
    previous = state.get("fingerprints") or {}

    # First live run on a fresh state: baseline only. The whole
    # history of dots is recorded, never emailed.
    if not previous:
        state["fingerprints"] = current
        state["last_seen_as_of"] = as_of
        state["last_emailed_as_of"] = as_of
        state["baseline_as_of"] = as_of
        print("Baseline established at %s \u2014 %d watched series "
              "fingerprinted; no email (the history is never mailed)."
              % (as_of, len(current)))
        if dry_run:
            print("State file NOT written (dry run).")
            return 0
        save_state(state_path, state)
        return 0

    last_emailed = state.get("last_emailed_as_of")
    if not as_of or (last_emailed and as_of <= last_emailed):
        print("Data has not advanced past the last emailed as_of "
              "(%s) \u2014 no email." % last_emailed)
        if dry_run:
            print("State file NOT written (dry run).")
            return 0
        state["last_seen_as_of"] = as_of
        save_state(state_path, state)
        return 0

    signals = find_new_signals(data, previous)
    # The fingerprints always advance to what this run saw, emailed
    # or not — the next diff is against today's published sets.
    state["fingerprints"] = current
    state["last_seen_as_of"] = as_of

    if not signals:
        print("Data advanced to %s but no new buy or sell dots on "
              "the latest dates \u2014 no email." % as_of)
        if dry_run:
            print("State file NOT written (dry run).")
            return 0
        save_state(state_path, state)
        return 0

    # The chart picture, the Bitcoin alert's discipline: render
    # and host it on the live path; any failure leaves chart_url
    # None and the alert sends with the chart link in the
    # picture's place \u2014 the picture must never cost the alert.
    chart_url = os.environ.get("FINANCE_ALERT_CHART_URL")
    if not chart_url and not dry_run:
        try:
            png = render_chart(data, signals[0])
            if png is not None:
                chart_url = upload_image(png, data)
                print("Chart image hosted: " + chart_url)
        except Exception as exc:
            print("WARNING: chart image failed (%s) \u2014 sending "
                  "the alert without the chart picture." % exc)
            chart_url = None
    if dry_run:
        _chart_out(argv, data, signals)
    subject, body = compose(data, signals, chart_url=chart_url)
    if dry_run:
        if not chart_url:
            print("NOTE: FINANCE_ALERT_CHART_URL is not set, so "
                  "the body below carries the chart as a text "
                  "link; a live send renders the primary signal's "
                  "chart, hosts it and embeds it under the panels.")
        print("DRY RUN \u2014 would send the finance signal email now.")
        print("Subject: " + subject)
        print("Body:\n" + body)
        print("State file NOT written (dry run).")
        return 0

    import buttondown
    import alert_outbox
    # Topic filter (Johnny approved 2026-11-24): this alert goes only
    # to subscribers carrying the "finance" topic tag. The send
    # goes through the combined-email outbox shim (Johnny,
    # 2026-11-30): in individual mode it makes exactly the
    # create_email call this script has always made, with this
    # tag filter; in outbox mode it writes the day's verified
    # section for the one combined morning email instead.
    status, resp = alert_outbox.deliver(
        buttondown, "finance",
        "sub_tag_557zfngs218aqvdnjrpx2fxk0t", subject, body,
        record={"as_of": as_of,
                "signals": ["%s:%s:%s" % (s["key"], s["side"],
                                          s["day"])
                            for s in signals]})
    if status not in (200, 201):
        print("ERROR: Buttondown create returned %s: %s" % (status, resp))
        return 1
    state["last_emailed_as_of"] = as_of
    state["last_send"] = {"email_id": resp.get("id"), "status": status,
                          "at": state["last_check"],
                          "subject": subject,
                          "signals": ["%s:%s:%s" % (s["key"], s["side"],
                                                    s["day"])
                                      for s in signals]}
    save_state(state_path, state)
    print("ALERT SENT \u2014 Buttondown email %s (HTTP %s); finance "
          "signals for %s marked sent."
          % (resp.get("id"), status, as_of))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
