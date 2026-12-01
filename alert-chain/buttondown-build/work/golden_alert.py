#!/usr/bin/env python3
"""Golden buy zone + top zone alert trigger (Buttondown).

Reads https://johnny-oneal.com/btc-state.json — written nightly by the
market workflow's update_btc_state.py — and emails the Buttondown list
once a day for every day the indicator sits in one of its bands: the
buy state (Johnny's ₿ Indicator in its buy band — a reading of 7.79
or lower) or the sell state (the indicator in its sell band — a
reading of 92.91 or higher). The indicator is the simple average of
the four models' fixed-anchor scalings (update_btc_state.py publishes
it as "score"; when a state predates that field, this script computes
the same reading from the state's own readings). Every subscriber
gets both alerts — there is no per-subscriber choice. The two bands
can never be on at once, and a day in neither band sends nothing.

The email's body order (Johnny, 2026-11-23, revised the same
morning): the scale at the top, then the power law, then a small
description. First a rendered IMAGE of the site's buy-zone
indicator card (email clients run no JavaScript and no canvas, so
the live card cannot be embedded as-is): render_card() draws the
card from the same btc-state.json readings, in the site's own
palette and formats — the four model rows with their dots (each
dot in the colour of the segment the model's part sits in on the
indicator's axis — the page's own rule, see _card_dot_bands), the
indicator on its scale, the three-stop legend and the closing
note, mirroring the site's card — and the PNG is hosted through
Buttondown's images API (POST /v1/images). Under the card, a
picture of the chart itself — og-bitcoin.jpg, the Bitcoin page's
share snapshot. Under the chart, the small description: the day's
state line and the standing expectation line, those two lines
only, no added prose. The card and the chart sit inside a dark
panel styled in the site's own colours (compose()), so the email
body is a piece of the website in either a light or a dark inbox.
The four models' threshold definitions ride in ONE collapsed
"How to read this" block after the description — behind a
dropdown, never on the email's face. If rendering or uploading
ever fails, the alert still sends, with the same panel minus the
picture — the picture must never cost the alert.

The chart snapshot (Johnny, 2026-11-22) is the page's own
power-law chart, rendered by the same
nightly run (update_btc_state.py) from the same state dict as the
readings, so the picture is always the chart of the very data the
email reports, never a separate or staler computation. The run
fetches the snapshot from the site and hosts it through the same
images API, freezing the picture the email's numbers describe; if
fetching or hosting it ever fails, the alert still sends, minus the
chart picture — the same rule as the card.

Card and text both carry the site's percent notes — the "1% under /
3% above / at the floor" distances the indicator prints beside each
model's name — from the readings' pct fields, formatted by a verbatim
port of the page's fmtDist (fmt_dist below).

Send rule (Johnny, 2026-11-22 — daily while in a band, replacing
the first-entry-only episode machines): on every run, if the
indicator is in a band and no alert has been sent yet today
(America/New_York), send one email and record last_sent_date in
the state file; a later run the same day (the timers fire at
18:40 and 23:00 ET) sees the date and skips. A Hold day sends
nothing. The email itself says so, in the expectation line under
the card. The retired episode keys (alerted / top_alerted and
their episode stamps) are kept cleared in the state file, so no
stale suppression can ever come back into force.

Usage:
  python3 golden_alert.py [--dry-run] [--test] [--state PATH]
                          [--card-out PATH]

  --dry-run   fetch and compose, print what would happen, never send,
              never write the state file.
  --test      compose a TEST email from the fetched state (a banner
              line on top says it is a test), print it, never send,
              never touch the state file. Meant for the live state, so
              the supervised test send shows today's real numbers.
  --state     state file path (default: golden_alert_state.json next to
              this script; env GOLDEN_ALERT_STATE also works).
  --card-out  also write the rendered card PNG to this path
              (dry-run / test runs).
  env GOLDEN_ALERT_STATE_URL overrides the state URL (test hook).
  env GOLDEN_ALERT_IMAGE_URL: compose with this already-hosted card
              image URL instead of uploading a fresh render (proof
              runs; a live send with it set skips the upload).
  env GOLDEN_ALERT_CHART_URL: compose with this already-hosted chart
              snapshot URL instead of fetching and hosting the fresh
              snapshot (proof runs; a live send with it set skips the
              fetch and the upload).

Exit code is 0 for every normal outcome (sent / already sent today /
not in a band) and 1 only when the fetch or the send actually failed,
so a broken run is visible to whatever schedules this.
"""
import http.client
import json
import math
import os
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone

try:
    from zoneinfo import ZoneInfo
    ET_ZONE = ZoneInfo("America/New_York")
except Exception:  # no tzdata on the host: UTC rather than a crash
    ET_ZONE = timezone.utc

STATE_URL = os.environ.get("GOLDEN_ALERT_STATE_URL",
                           "https://johnny-oneal.com/btc-state.json")
STATE_HOST = "johnny-oneal.com"
FALLBACK_IP = "185.199.108.153"  # GitHub Pages; the VM's DNS sinkholes the domain
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_STATE = os.path.join(SCRIPT_DIR, "golden_alert_state.json")
CHART_URL = "https://johnny-oneal.com/bitcoin.html#btc-value"
# The chart snapshot: og-bitcoin.jpg at the site root — the page's
# own power-law chart, rendered by update_btc_state.py in the same
# nightly run that publishes the state this script reads (an env
# override exists as a test hook, like the state URL's).
SNAPSHOT_URL = os.environ.get("GOLDEN_ALERT_SNAPSHOT_URL",
                              "https://johnny-oneal.com/og-bitcoin.jpg")
TEST_BANNER = ("This is a test of the rare buy alert. The indicator "
               "is not in the buy band today \u2014 the readings "
               "below are today's real numbers, in the exact format "
               "the alert will use.")
TEST_BANNER_TOP = ("This is a test of the rare sell alert. The "
                   "indicator is not in the sell band today "
                   "\u2014 the readings below are today's real "
                   "numbers, in the exact format the alert will use.")
GOLDEN_LINE = ("Rare buy \u2014 the indicator is in "
               "its buy band.")
TOP_LINE = "Rare sell \u2014 the indicator is in its sell band."
# The standing expectation line (Johnny, 2026-11-22): every alert
# email carries it, so a subscriber knows the daily cadence — and
# that it stops on its own at Hold — before the second email lands.
EXPECTATION_LINE = "You will get one of these every day the indicator is in a buy or sell zone. They stop when it returns to hold."

# The rarity lines (Johnny, 2026-11-18): stated from the record —
# the page's baked weekly series, counted by update_btc_state.py and
# published in btc-state.json under "score_record" (the indicator's
# own weekly record, since the 2026-11-19 overlay build) —
# so the lines stay exactly true as the record grows. Until a state
# carrying "score_record" is published, the measured record
# stands as the fallback: 564 weekly samples, the indicator in its buy
# band in 13 (the last completed buy episode ended Jul 9, 2026), in
# its sell band in 6 (the last completed sell episode ended
# Feb 18, 2021).
_RECORD_FALLBACK = {"weeks": 564, "golden_weeks": 13, "top_weeks": 6,
                    "last_golden_end": "2026-07-09",
                    "last_top_end": "2021-02-18"}


def _record(data):
    """The record facts for the rarity lines: the state's published
    "score_record" object when it carries the full set (its keys are
    mapped onto the names the rarity lines use), else the measured
    fallback above."""
    rec = data.get("score_record")
    if isinstance(rec, dict):
        mapped = {"weeks": rec.get("weeks"),
                  "golden_weeks": rec.get("buy_weeks"),
                  "top_weeks": rec.get("sell_weeks"),
                  "last_golden_end": rec.get("last_buy_end"),
                  "last_top_end": rec.get("last_sell_end")}
        if all(v is not None for v in mapped.values()):
            return mapped
    return _RECORD_FALLBACK


def _month_year(iso):
    """'January 2023' from an ISO date ('2023-01-12')."""
    try:
        return datetime.strptime(str(iso)[:10],
                                 "%Y-%m-%d").strftime("%B %Y")
    except Exception:
        return str(iso)


def rarity_preheader(data, kind):
    """The inbox preview line: how long since the last completed
    episode of this kind, and in how many of the record's weeks the
    state has fired. From day 2 of a run the lead names the
    timespan rather than repeating "first" (Johnny, 2026-11-22)."""
    rec = _record(data)
    counted = _run_day(data, kind)
    day = counted[0] if counted else 1
    if kind == "top":
        lead = ("First rare sell since %s" if day < 2
                else "First rare-sell timespan since %s")
        return ((lead + " \u00b7 Johnny's \u20bf Indicator "
                 "in its sell band in %d of the %d weeks in the "
                 "record \u00b7 The rare sell")
                % (_month_year(rec["last_top_end"]),
                   int(rec["top_weeks"]), int(rec["weeks"])))
    lead = ("First rare buy since %s" if day < 2
            else "First rare-buy timespan since %s")
    return ((lead + " \u00b7 Johnny's \u20bf Indicator "
             "in its buy band in %d of the %d weeks in the record")
            % (_month_year(rec["last_golden_end"]),
               int(rec["golden_weeks"]), int(rec["weeks"])))


def rarity_sentence(data, kind):
    """The rarity line as a sentence in the body, under the card.
    Day 1 of a run keeps the "first rare buy/sell since" wording;
    from day 2 the sentence names the timespan instead of
    repeating "first" (Johnny, 2026-11-22)."""
    rec = _record(data)
    counted = _run_day(data, kind)
    day = counted[0] if counted else 1
    if kind == "top":
        lead = ("That is the first rare sell since %s." if day < 2
                else "This is the first rare-sell timespan since %s.")
        return ((lead + " The indicator "
                 "has been in its sell band in %d of the "
                 "%d weeks in the record \u2014 the page's rare sell "
                 "signal.")
                % (_month_year(rec["last_top_end"]),
                   int(rec["top_weeks"]), int(rec["weeks"])))
    lead = ("That is the first rare buy since %s." if day < 2
            else "This is the first rare-buy timespan since %s.")
    return ((lead + " The indicator "
             "has been in its buy band in %d of "
             "the %d weeks in the record.")
            % (_month_year(rec["last_golden_end"]),
               int(rec["golden_weeks"]), int(rec["weeks"])))

sys.path.insert(0, "/home/hatch/workspace/custom-connectors/"
                   "custom.buttondown/bin")
sys.path.insert(0, "/home/hatch/workspace/combined-alert-build/work")


def _read_body(response):
    """Read a response body fully and prove it is complete: when the
    response declares a Content-Length, the body must match it
    exactly. http.client already raises IncompleteRead when a
    connection closes early; this check also catches a short body
    that arrived without an error. (The 2026-11-21 18:40 run failed
    with IncompleteRead at 98,304 bytes, and the state file has
    since grown past 200KB — a short read must never be mistaken
    for the state.)"""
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


def _parse_state(body):
    """Parse a fetched body into the state dict. Anything else —
    truncated JSON, a proxy error page, a non-object — is a failed
    fetch, never a state to act on."""
    data = json.loads(body.decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("fetched state is not a JSON object")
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
            "User-Agent": "golden-alert/1.0",
            "Connection": "keep-alive"})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError("plain fetch HTTP %s" % response.status)
        return _read_body(response)
    finally:
        conn.close()


def fetch_via_ip(url):
    """Fetch url by connecting to the GitHub Pages IP directly, keeping
    the real hostname for TLS SNI and the Host header."""
    parts = urllib.parse.urlsplit(url)
    path = parts.path or "/"
    if parts.query:
        path += "?" + parts.query
    context = ssl.create_default_context()
    raw = socket.create_connection((FALLBACK_IP, 443), timeout=30)
    try:
        tls = context.wrap_socket(raw, server_hostname=STATE_HOST)
    except Exception:
        raw.close()
        raise
    conn = http.client.HTTPSConnection(STATE_HOST, timeout=30)
    conn.sock = tls
    try:
        conn.request("GET", path, headers={"User-Agent": "golden-alert/1.0"})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError("fallback fetch HTTP %s" % response.status)
        return _parse_state(_read_body(response))
    finally:
        conn.close()


def fetch_state(url=STATE_URL):
    """Return (state dict, how) where how is 'plain' or 'ip-fallback'.
    Every attempt must deliver the COMPLETE body — verified against
    Content-Length when the response declares one — that parses as
    a JSON object; a short or unparseable body is retried, never
    used. Plain fetch (which honours the environment's proxy) is
    tried three times; the direct-IP route is the last resort for a
    non-proxied host whose DNS sinkholes the domain. When every
    route fails, the last error propagates and the caller exits
    without sending: an alert never goes out on stale state."""
    plain_error = None
    for attempt in range(3):
        try:
            return _parse_state(
                _fetch_bytes_via_proxy(url, 30)), "plain"
        except Exception as exc:  # incomplete or bad body: retry
            plain_error = exc
            if attempt < 2:
                time.sleep(2)
    if urllib.parse.urlsplit(url).hostname != STATE_HOST:
        raise plain_error
    ip_error = None
    for attempt in range(2):
        try:
            return fetch_via_ip(url), "ip-fallback"
        except Exception as exc:
            ip_error = exc
            if attempt < 1:
                time.sleep(2)
    raise ip_error or plain_error


def _fetch_bytes_via_ip(url):
    """Fetch a binary body by connecting to the GitHub Pages IP
    directly — the fetch_via_ip route, without the JSON parse."""
    parts = urllib.parse.urlsplit(url)
    path = parts.path or "/"
    if parts.query:
        path += "?" + parts.query
    context = ssl.create_default_context()
    raw = socket.create_connection((FALLBACK_IP, 443), timeout=30)
    try:
        tls = context.wrap_socket(raw, server_hostname=STATE_HOST)
    except Exception:
        raw.close()
        raise
    conn = http.client.HTTPSConnection(STATE_HOST, timeout=30)
    conn.sock = tls
    try:
        conn.request("GET", path, headers={"User-Agent": "golden-alert/1.0"})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError("fallback fetch HTTP %s" % response.status)
        return _read_body(response)
    finally:
        conn.close()


def fetch_chart_snapshot(url=SNAPSHOT_URL):
    """Fetch og-bitcoin.jpg — the chart snapshot the same nightly run
    rendered from the same state this script acts on — and return its
    JPEG bytes. Every attempt must deliver the COMPLETE body
    (verified against Content-Length when the response declares one,
    as _read_body enforces) and the body must prove itself a real
    JPEG of plausible size before it is used; a short, truncated or
    non-JPEG body is retried, never used. Plain fetch three times,
    then the direct-IP route twice; when every route fails the last
    error propagates and the caller sends without the picture."""
    def checked(body):
        if len(body) < 10000 or not body.startswith(b"\xff\xd8"):
            raise ValueError("snapshot body is not a complete JPEG "
                             "(%d bytes)" % len(body))
        return body

    plain_error = None
    for attempt in range(3):
        try:
            return checked(_fetch_bytes_via_proxy(url, 30))
        except Exception as exc:  # incomplete or bad body: retry
            plain_error = exc
            if attempt < 2:
                time.sleep(2)
    if urllib.parse.urlsplit(url).hostname != STATE_HOST:
        raise plain_error
    ip_error = None
    for attempt in range(2):
        try:
            return checked(_fetch_bytes_via_ip(url))
        except Exception as exc:
            ip_error = exc
            if attempt < 1:
                time.sleep(2)
    raise ip_error or plain_error


def _fmt_pos(value):
    text = "%.1f" % float(value)
    if text.endswith(".0"):
        text = text[:-2]
    return text + "%"


def fmt_dist(d):
    """The page's fmtDist, verbatim in behaviour — the percent note
    the indicator prints beside each model's name:
        if (Math.abs(d) <= 0.5) return 'at the floor';
        return Math.round(Math.abs(d)) + '% ' + (d < 0 ? 'under' : 'above');
    JS Math.round on a non-negative value is floor(x + 0.5); Python's
    round() would banker's-round the .5 cases, so it is not used."""
    d = float(d)
    if abs(d) <= 0.5:
        return "at the floor"
    return "%d%% %s" % (int(math.floor(abs(d) + 0.5)),
                        "under" if d < 0 else "above")


def _pct_note(entry):
    """A reading's percent note in the site's wording, or None when
    the state carries no pct for it (omitted, never invented)."""
    pct = (entry or {}).get("pct")
    if pct is None:
        return None
    return fmt_dist(pct)


def _fmt_date(iso):
    try:
        parsed = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ")
        return parsed.strftime("%b %-d, %Y")
    except Exception:
        return iso


def _facts(data):
    """The four readings as one-line facts, in the site's order, each
    carrying its percent note in the site's wording when the state
    publishes one. A reading that is missing from the state is
    omitted, never invented."""
    readings = data.get("readings") or {}

    def with_note(fact, entry):
        note = _pct_note(entry)
        return fact + (" (%s)" % note if note else "")

    facts = []
    powerlaw = readings.get("powerlaw") or {}
    if powerlaw.get("pos") is not None:
        facts.append(with_note("Power law: position %s of its corridor"
                               % _fmt_pos(powerlaw["pos"]), powerlaw))
    cost = readings.get("cost") or {}
    if cost.get("pos") is not None:
        facts.append(with_note("Production cost: position %s"
                               % _fmt_pos(cost["pos"]), cost))
    mayer = readings.get("mayer") or {}
    if mayer.get("ratio") is not None:
        facts.append(with_note("Mayer Multiple: %.2f"
                               % float(mayer["ratio"]), mayer))
    mvrv = readings.get("mvrv") or {}
    if mvrv.get("z") is not None:
        facts.append(with_note("MVRV Z-Score: %.2f"
                               % float(mvrv["z"]), mvrv))
    return facts


def _green_count(data):
    readings = data.get("readings") or {}
    return sum(1 for key in ("powerlaw", "cost", "mayer", "mvrv")
               if (readings.get(key) or {}).get("band") == "green")


# The trigger (2026-11-19): Johnny's ₿ Indicator — the simple
# average of the four models' fixed-anchor scalings — in its bands.
SCORE_BUY = 7.79
SCORE_SELL = 92.91


def _clip100(v):
    return max(0.0, min(100.0, v))


def _score_parts_from_readings(data):
    """The four models' parts on the indicator's 0-100 axis,
    computed from the state's readings with the page's fixed-anchor
    scalings. The readings are the state's rounded published values
    (the cost ratio is rebuilt from its published percent-above-
    cost). Returns a dict keyed like the state's score.parts, or
    None when a reading is missing."""
    readings = data.get("readings") or {}
    try:
        pl_pos = float((readings.get("powerlaw") or {})["pos"])
        cost_ratio = 1.0 + float((readings.get("cost") or {})["pct"]) / 100.0
        mayer = float((readings.get("mayer") or {})["ratio"])
        z = float((readings.get("mvrv") or {})["z"])
    except (KeyError, TypeError, ValueError):
        return None
    return {
        "powerlaw": _clip100(pl_pos),
        "cost": _clip100(100.0 * math.log10(cost_ratio))
                if cost_ratio > 0 else 0.0,
        "mayer": _clip100(100.0 * (mayer - 0.5) / 1.9),
        "mvrv": _clip100(100.0 * z / 7.0),
    }


def _score_parts(data):
    """The four parts: the state's published score.parts when it
    carries them (the nightly script's own computation), else the
    same scalings computed from the readings."""
    published = data.get("score")
    if isinstance(published, dict):
        parts = published.get("parts")
        if isinstance(parts, dict):
            try:
                return {key: float(parts[key]) for key in
                        ("powerlaw", "cost", "mayer", "mvrv")}
            except (KeyError, TypeError, ValueError):
                pass
    return _score_parts_from_readings(data)


def _score_from_readings(data):
    """The indicator computed from the state's readings — the
    fallback for a state published before update_btc_state.py
    carried the score itself. The readings are the state's rounded
    published values (the cost ratio is rebuilt from its published
    percent-above-cost), so the result can sit a few thousandths off
    the nightly script's unrounded score; the published score wins
    whenever the state carries one."""
    parts = _score_parts_from_readings(data)
    if parts is None:
        return None
    return sum(parts.values()) / 4.0


# The card's dots (Johnny, 2026-11-23): the page colours each model
# row's dot by where the model's part sits on the indicator's
# shared 0-100 axis — green in the buy segment (the part at or
# under the buy line), red in the sell segment (at or over the
# sell line), amber between — NOT by the per-model band the state
# publishes in its readings, which is each model's own zone rule
# (power law and cost by position 5 / 50, Mayer by 1.0 / 2.4, MVRV
# by ratio 1.15 and Z 7). The two rules disagree — a Mayer of
# 0.84 is green by its zone rule and amber by its part, 17.96 —
# and the page is the reference, so the card takes its dots from
# the parts, exactly as the page takes them. The readings' band
# fields keep their own meaning everywhere else they are used
# (the green count, the rarity record); only the card's dots
# change hands.
def _dot_band(part):
    if part <= SCORE_BUY:
        return "green"
    if part >= SCORE_SELL:
        return "red"
    return "yellow"


def _card_dot_bands(data):
    """{model: dot band} for the card's four rows, by the page's
    rule; {} when no parts can be had, in which case the card
    falls back to the readings' published bands."""
    parts = _score_parts(data)
    if parts is None:
        return {}
    return {key: _dot_band(value) for key, value in parts.items()}


def score_states(data):
    """(golden, top, score, how): the Rare Buy / Rare Sell states
    from the indicator — the published "score" object when the
    state carries one, else the reading computed from the readings.
    When neither is available both states are off: no score, no
    alert."""
    score = None
    how = "readings"
    published = data.get("score")
    if isinstance(published, dict) and published.get("value") is not None:
        try:
            score = float(published["value"])
            how = "published"
        except (TypeError, ValueError):
            score = None
    if score is None:
        score = _score_from_readings(data)
    if score is None:
        return False, False, None, "unavailable"
    return score <= SCORE_BUY, score >= SCORE_SELL, score, how


def overall_line(data):
    """The indicator card's overall line, computed exactly as the site
    computes it from the published positions (power law + production
    cost publish positions; their average picks the range phrase) and
    the green count. (btc-state.json also publishes the per-model
    percent distances; the alerts only ever fire in the golden or
    top state, whose lines are the state file's own flags, so no
    other variant of the line is composed here.)"""
    if data.get("golden") is True:
        return GOLDEN_LINE
    if data.get("top") is True:
        return TOP_LINE
    readings = data.get("readings") or {}
    positions = []
    for key in ("powerlaw", "cost"):
        pos = (readings.get(key) or {}).get("pos")
        if pos is not None:
            positions.append(float(pos))
    count = _green_count(data)
    if not positions:
        return "Overall: %d of 4 in their buy zones." % count
    avg_pos = sum(positions) / len(positions)
    if avg_pos <= 5:
        where = "at the bottoms"
    elif avg_pos <= 25:
        where = "low in their ranges"
    elif avg_pos <= 50:
        where = "in the lower half of their ranges"
    else:
        where = "in the upper half of their ranges"
    return "Overall: %s \u2014 %d of 4 in their buy zones." % (where, count)


def alt_text(data):
    """Alt text for the card image: names the state, so the email makes
    sense to screen readers and with images blocked."""
    facts = _facts(data)
    suffix = (" " + " \u00b7 ".join(facts) + ".") if facts else ""
    if data.get("golden") is True:
        return GOLDEN_LINE + suffix
    if data.get("top") is True:
        return TOP_LINE + suffix
    line = overall_line(data)
    if line.startswith("Overall: "):
        line = line[len("Overall: "):]
    return "Bitcoin buy-zone indicator: %s%s" % (line, suffix)


# ---------------------------------------------------------------------
# The card renderer. Palette sampled from the live site (style.css dark
# theme + bitcoin.html's .btc-zones rules):
#   --bg-color #07090e (the card's own background), --text-color
#   #f0f3f6, --text-muted #94a3b8 (the fallback the page's CSS uses;
#   the variable itself is never defined), --border-color
#   rgba(255,255,255,0.08) composited over the card background, band
#   dots #22c55e / #f59e0b / #ef4444; in the buy state the card's
#   edge takes the buy green #22c55e (the site card's buy-state
#   border colour). The top zone mirrors the buy callout in the
#   band red #ef4444 with the same
#   0.14 tint (.btc-zones.top); its dots keep their bands.
# Drawn at 4x display size and downscaled to 2x (1200px wide for a
# ~600px display width) so shapes and text land smooth.
# ---------------------------------------------------------------------

def _blend(fg, bg, alpha):
    return tuple(int(round(fg[i] * alpha + bg[i] * (1.0 - alpha)))
                 for i in range(3))


_CARD_BG = (7, 9, 14)
_CARD_TEXT = (240, 243, 246)
_CARD_MUTED = (148, 163, 184)
_CARD_GREEN = (34, 197, 94)
_CARD_BORDER = _blend((255, 255, 255), _CARD_BG, 0.08)
_CARD_RED = (239, 68, 68)
_RED_TINT = _blend(_CARD_RED, _CARD_BG, 0.14)
_BAND_FILL = {"green": (34, 197, 94), "yellow": (245, 158, 11),
              "red": (239, 68, 68)}
# The site card's legend: three stops in scale order — a dot in
# each zone's colour — then the
# threshold definitions (full brightness) and the closing note
# (muted).
_LEGEND_STOPS = (
    ("dot", (34, 197, 94), "Buy zone"),
    ("dot", (245, 158, 11), "Hold"),
    ("dot", (239, 68, 68), "Sell zone"),
)
# The threshold definitions, verbatim from the site card's
# explainer: (bold lead-in, remainder) pairs — one per model, in
# the page's order, each naming its model's boundary numbers in
# full. They ride in the email's collapsed "How to read this"
# block (_legend_details below), never on the card's face.
_QUANT_LINES = (
    ("Power law \u2014 ",
     "green in the bottom 5% of the range, yellow from 5% to 50% of "
     "the range, red above 50% of the range."),
    ("Production cost \u2014 ",
     "green in the bottom 5% of the range, yellow from 5% to 50% of "
     "the range, red above 50% of the range."),
    ("Mayer \u2014 ",
     "green at or under the 200-day average, yellow between the "
     "average and 2.4\u00d7 the average, red at or over 2.4\u00d7 "
     "the average."),
    ("MVRV \u2014 ",
     "green when the market value of all bitcoin is no more than "
     "15% above what holders paid for their bitcoin, yellow above "
     "15% up to a Z-score of 7, red at a Z-score of 7 or higher."),
)
_CLOSER = "A reading of the models, not a promise."
_FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
_FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def _card_rows(data):
    """(name, band, reading, note) per model, in the site's order,
    with the readings in the site's own formats and the percent note
    in the site's wording (None when the state publishes no pct).
    The band is the dot's colour, taken from the model's part on
    the indicator's axis by the page's rule (_card_dot_bands),
    falling back to the reading's published band when no parts
    can be had."""
    readings = data.get("readings") or {}
    dot_bands = _card_dot_bands(data)

    def reading(key, fmt):
        entry = readings.get(key) or {}
        band = dot_bands.get(key, entry.get("band"))
        value = entry.get(fmt[0])
        if value is None:
            return band, None, _pct_note(entry)
        return band, fmt[1](value), _pct_note(entry)

    rows = []
    band, text, note = reading("powerlaw", ("pos",
                                            lambda v: "Position "
                                            + _fmt_pos(v)))
    rows.append(("Power Law", band, text, note))
    band, text, note = reading("cost", ("pos",
                                        lambda v: "Position "
                                        + _fmt_pos(v)))
    rows.append(("Production Cost", band, text, note))
    band, text, note = reading("mayer", ("ratio",
                                         lambda v: "%.2f" % float(v)))
    rows.append(("Mayer Multiple", band, text, note))
    band, text, note = reading("mvrv", ("z",
                                        lambda v: "Z %.2f" % float(v)))
    rows.append(("MVRV Z-Score", band, text, note))
    return rows


def render_card(data):
    """Draw the indicator card for a btc-state dict and return PNG
    bytes (1200px wide, transparent outside the card's rounded
    corners so it sits on the mail app's own background). The card
    mirrors the site's card: the four model rows carry dots in the
    colour of the segment each model's part sits in on the
    indicator's axis — the page's own rule; under the rows, Johnny's ₿ Indicator
    sits on its scale — green from 0 to 7.79, amber to 92.91, red to
    100 — with the indicator's needle and value. In a band state the
    card's edge takes the band's colour, as the site's card does."""
    from PIL import Image, ImageDraw, ImageFont

    # the page tests golden first; the two states can never co-fire
    golden = data.get("golden") is True
    top = not golden and data.get("top") is True
    mode = "golden" if golden else ("top" if top else None)
    _, _, score, _ = score_states(data)
    rows = _card_rows(data)

    disp_w = 600
    pad_x, pad_top, pad_bottom = 20, 18, 16
    row_h = 38
    content_w = disp_w - 2 * pad_x

    D = 4  # draw scale over display px; output is downscaled to 2x

    def font(path, disp_size):
        return ImageFont.truetype(path, int(disp_size * D))

    f_name = font(_FONT_BOLD, 16)
    f_note = font(_FONT_REG, 13)
    f_reading = font(_FONT_REG, 15)
    f_score_label = font(_FONT_BOLD, 15)
    f_score_val = font(_FONT_BOLD, 22)
    f_score_num = font(_FONT_BOLD, 15)
    f_score_word = font(_FONT_BOLD, 12.5)
    f_scale = font(_FONT_REG, 11.5)
    f_legend = font(_FONT_REG, 12.5)
    # The ₿ in the label is drawn in Noto Sans Bold: DejaVu Sans
    # (the card's font) has no U+20BF glyph.
    f_btc = font("/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", 15)

    measure = ImageDraw.Draw(Image.new("RGBA", (8, 8)))

    # the score block, in the site's order: the label row (the
    # indicator's name and its value), the scale, the boundary
    # numbers, the zone names, and the three-stop legend; then the
    # closing note
    gap_rows_score = 14
    score_row_h = 28
    gap_label_scale = 8
    scale_h = 14
    gap_scale_numbers = 4
    numbers_h = 15
    gap_numbers_names = 2
    names_h = 15
    gap_names_legend = 13
    legend_h = 18
    score_block_h = (score_row_h + gap_label_scale + scale_h
                     + gap_scale_numbers + numbers_h
                     + gap_numbers_names + names_h
                     + gap_names_legend + legend_h)
    if score is None:
        score_text = "\u2014"
    elif float(score) == int(float(score)):
        score_text = "%d" % int(float(score))
    else:
        score_text = "%.1f" % float(score)
    note_h = 19
    # The threshold definitions no longer ride on the card
    # (Johnny, 2026-11-23 — the email is chart-first, its words
    # behind one dropdown): the four definitions live in the
    # email's collapsed "How to read this" block instead. The card
    # keeps the rows, the gauge, the legend and the closing note.
    gap_legend_closer = 13

    disp_h = (pad_top + len(rows) * row_h + gap_rows_score
              + score_block_h + gap_legend_closer + note_h
              + pad_bottom)

    img = Image.new("RGBA", (disp_w * D, disp_h * D), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    def S(value):
        return value * D

    # the card itself: the site's 12px radius and 1px border; golden
    # adds the site's second ring (border + 0 0 0 1px shadow) in the
    # buy green, drawn here as one heavier green edge — top adds the
    # same ring in red (.btc-zones.top)
    if mode == "golden":
        edge, edge_w = _CARD_GREEN, 2
    elif mode == "top":
        edge, edge_w = _CARD_RED, 2
    else:
        edge, edge_w = _CARD_BORDER, 1
    draw.rounded_rectangle([S(edge_w) / 2, S(edge_w) / 2,
                            S(disp_w) - S(edge_w) / 2,
                            S(disp_h) - S(edge_w) / 2],
                           radius=S(12), fill=_CARD_BG + (255,),
                           outline=edge + (255,), width=S(edge_w))

    dot_cx = pad_x + 8
    name_x = pad_x + 28
    y = pad_top
    for idx, (name, band, text, note) in enumerate(rows):
        cy = y + row_h / 2
        if band in _BAND_FILL:
            r = S(15) / 2
            draw.ellipse([S(dot_cx) - r, S(cy) - r, S(dot_cx) + r,
                          S(cy) + r], fill=_BAND_FILL[band] + (255,))
        else:  # no reading yet: the site's hollow muted dot
            r = S(15) / 2
            draw.ellipse([S(dot_cx) - r, S(cy) - r, S(dot_cx) + r,
                          S(cy) + r], outline=_CARD_MUTED + (255,),
                         width=S(2))
        bbox = draw.textbbox((0, 0), name, font=f_name)
        draw.text((S(name_x), S(cy) - (bbox[3] - bbox[1]) / 2 - bbox[1]),
                  name, font=f_name, fill=_CARD_TEXT + (255,))
        if note:
            # the site's placement: the percent note rides right
            # after the model's name, muted and smaller (its
            # .btc-zone-dist span)
            nb = draw.textbbox((0, 0), note, font=f_note)
            draw.text((S(name_x) + draw.textlength(name, font=f_name)
                       + S(10),
                       S(cy) - (nb[3] - nb[1]) / 2 - nb[1]),
                      note, font=f_note, fill=_CARD_MUTED + (255,))
        shown = text if text is not None else "\u2014"
        tw = draw.textlength(shown, font=f_reading)
        bbox = draw.textbbox((0, 0), shown, font=f_reading)
        draw.text((S(disp_w - pad_x) - tw,
                   S(cy) - (bbox[3] - bbox[1]) / 2 - bbox[1]),
                  shown, font=f_reading, fill=_CARD_TEXT + (255,))
        y += row_h
        if idx < len(rows) - 1:
            draw.line([S(pad_x), S(y), S(disp_w - pad_x), S(y)],
                      fill=_CARD_BORDER + (255,), width=S(1))

    # the score block. The label row: the indicator's name at the
    # left. The value no longer sits at the row's right end (over
    # the sell zone, whatever today's number was); it hangs on the
    # needle as one line of text in the space above the scale —
    # see below. With no score yet, the em dash keeps the label
    # row's right end, as it always has.
    y += gap_rows_score
    # the label in three segments: the ₿ takes the Noto Sans Bold
    # fallback (DejaVu has no U+20BF); the segments share the row's
    # middle line via the "lm" anchor. When a score is present the
    # name rides 3px higher in its own row — the one tightening
    # inside this cluster — so the score line below it clears it;
    # every gap around the row is unchanged.
    seg_x = S(pad_x)
    seg_mid = S(y + score_row_h / 2 - (3 if score is not None
                                      else 0))
    for seg_text, seg_font in (("Johnny's ", f_score_label),
                               ("\u20bf", f_btc),
                               (" Indicator", f_score_label)):
        draw.text((seg_x, seg_mid), seg_text, font=seg_font,
                  fill=_CARD_TEXT + (255,), anchor="lm")
        seg_x += draw.textlength(seg_text, font=seg_font)
    needle_top = None
    if score is None:
        val_w = draw.textlength(score_text, font=f_score_val)
        val_x = S(disp_w - pad_x) - val_w
        bbox = draw.textbbox((0, 0), score_text, font=f_score_val)
        draw.text((val_x,
                   S(y + score_row_h / 2) - (bbox[3] - bbox[1]) / 2
                   - bbox[1]),
                  score_text, font=f_score_val, fill=_CARD_TEXT + (255,))
    else:
        # the score line: the number, its plain meaning and its
        # zone, in one line of text ink in the zone's own colour —
        # ink paints no area, so the scale underneath keeps its
        # true proportions. The line lives in the space the card
        # already has between the label row and the scale: its
        # ink bottom sits 3px above the bar, the needle reaches
        # up to 1px under it, and the number's ink is centred on
        # the needle's x. The words extend toward the side with
        # room (at the sell end the number comes last, so it can
        # stay on the needle without the line leaving the card).
        s_val = float(score)
        if s_val <= SCORE_BUY:
            band, plain, zone = "green", "Cheap", "Buy zone"
        elif s_val < SCORE_SELL:
            band, plain, zone = "yellow", "Fairly priced", "Hold zone"
        else:
            band, plain, zone = "red", "Expensive", "Sell zone"
        words = "%s \u00b7 %s" % (plain, zone)
        ink = _BAND_FILL[band] + (255,)
        nx = (S(pad_x)
              + max(0.0, min(100.0, s_val)) / 100.0 * S(content_w))
        nb = draw.textbbox((0, 0), score_text, font=f_score_num,
                           anchor="ls")
        num_cx = (nb[0] + nb[2]) / 2
        num_x = nx - num_cx
        tail = " \u00b7 " + words
        tb = draw.textbbox((0, 0), tail, font=f_score_word,
                           anchor="ls")
        tail_x = num_x + draw.textlength(score_text,
                                         font=f_score_num)
        if (num_x + nb[0] < S(pad_x)
                or tail_x + tb[2] > S(disp_w - pad_x)):
            # mirrored: words first, the number last on the needle
            tail = words + " \u00b7 "
            tb = draw.textbbox((0, 0), tail, font=f_score_word,
                               anchor="ls")
            tail_x = num_x - draw.textlength(tail,
                                             font=f_score_word)
            if tail_x + tb[0] < S(pad_x):
                shift = S(pad_x) - (tail_x + tb[0])
                tail_x += shift
                num_x += shift
        baseline = S(217) - nb[3]
        draw.text((tail_x, baseline), tail, font=f_score_word,
                  fill=ink, anchor="ls")
        draw.text((num_x, baseline), score_text, font=f_score_num,
                  fill=ink, anchor="ls")
        needle_top = S(217) + S(1)
    y += score_row_h + gap_label_scale

    # the scale, drawn on its own layer and clipped to the bar's
    # rounded ends: green to the buy line, amber to the sell line,
    # red to 100 — then the needle at the indicator's position
    bar = Image.new("RGBA", (int(S(content_w)), int(S(scale_h))),
                    (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(bar)
    x_buy = SCORE_BUY / 100.0 * S(content_w)
    x_sell = SCORE_SELL / 100.0 * S(content_w)
    bdraw.rectangle([0, 0, x_buy, S(scale_h)],
                    fill=_BAND_FILL["green"] + (255,))
    bdraw.rectangle([x_buy, 0, x_sell, S(scale_h)],
                    fill=_BAND_FILL["yellow"] + (255,))
    bdraw.rectangle([x_sell, 0, S(content_w), S(scale_h)],
                    fill=_BAND_FILL["red"] + (255,))
    mask = Image.new("L", bar.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, bar.size[0] - 1, bar.size[1] - 1],
        radius=S(scale_h) / 2, fill=255)
    img.paste(bar, (int(S(pad_x)), int(S(y))), mask)
    if score is not None:
        # the needle: the live tick, slimmer (2.5 output px) and
        # reaching up to just under the score line, so the number
        # and the tick read as one object. It paints no zone
        # colour and covers nothing of the scale but its own
        # width at the score's true x.
        nx = (S(pad_x)
              + max(0.0, min(100.0, float(score))) / 100.0
              * S(content_w))
        draw.line([nx, needle_top, nx, S(y + scale_h) + S(3)],
                  fill=(255, 255, 255, 255), width=int(S(1.25)))
    y += scale_h + gap_scale_numbers

    # the boundary numbers at their lines, 0 and 100 at the ends
    def scale_text(text, cx):
        w = draw.textlength(text, font=f_scale)
        bbox = draw.textbbox((0, 0), text, font=f_scale)
        draw.text((S(cx) - w / 2, S(y) - bbox[1]), text,
                  font=f_scale, fill=_CARD_MUTED + (255,))

    bbox = draw.textbbox((0, 0), "0", font=f_scale)
    draw.text((S(pad_x), S(y) - bbox[1]), "0", font=f_scale,
              fill=_CARD_MUTED + (255,))
    scale_text("7.79", pad_x + SCORE_BUY / 100.0 * content_w)
    scale_text("92.91", pad_x + SCORE_SELL / 100.0 * content_w)
    bbox = draw.textbbox((0, 0), "100", font=f_scale)
    draw.text((S(disp_w - pad_x)
               - draw.textlength("100", font=f_scale),
               S(y) - bbox[1]), "100", font=f_scale,
              fill=_CARD_MUTED + (255,))
    y += numbers_h + gap_numbers_names

    # the zone names under the numbers: Buy zone at the left, Hold
    # centred, Sell zone at the right
    bbox = draw.textbbox((0, 0), "Buy zone", font=f_scale)
    draw.text((S(pad_x), S(y) - bbox[1]), "Buy zone", font=f_scale,
              fill=_CARD_MUTED + (255,))
    scale_text("Hold", pad_x + content_w / 2)
    bbox = draw.textbbox((0, 0), "Sell zone", font=f_scale)
    draw.text((S(disp_w - pad_x)
               - draw.textlength("Sell zone", font=f_scale),
               S(y) - bbox[1]), "Sell zone", font=f_scale,
              fill=_CARD_MUTED + (255,))
    y += names_h + gap_names_legend

    # the three-stop legend, spread across the card as on the page
    stop_ws = [21 + measure.textlength(text, font=f_legend) / D
               for _, _, text in _LEGEND_STOPS]
    stop_gap = (content_w - sum(stop_ws)) / (len(stop_ws) - 1)
    x = pad_x
    cy = y + legend_h / 2
    for (kind, color, text), stop_w in zip(_LEGEND_STOPS, stop_ws):
        r = S(11) / 2
        draw.ellipse([S(x + 8) - r, S(cy) - r, S(x + 8) + r,
                      S(cy) + r], fill=color + (255,))
        bbox = draw.textbbox((0, 0), text, font=f_legend)
        draw.text((S(x + 21),
                   S(cy) - (bbox[3] - bbox[1]) / 2 - bbox[1]),
                  text, font=f_legend, fill=_CARD_TEXT + (255,))
        x += stop_w + stop_gap
    y += legend_h

    # the closer, muted
    y += gap_legend_closer
    bbox = draw.textbbox((0, 0), _CLOSER, font=f_note)
    draw.text((S(pad_x), S(y) - bbox[1]), _CLOSER, font=f_note,
              fill=_CARD_MUTED + (255,))

    img = img.resize((disp_w * 2, disp_h * 2), Image.LANCZOS)
    import io
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def upload_image(png_bytes, data, filename="btc-zones-card.png",
                 content_type="image/png"):
    """Host an image through Buttondown's images API
    (POST /v1/images, multipart field 'image' — docs.buttondown.com
    'Creating an image') and return the hosted URL from the response's
    'image' field. The defaults are the card PNG's; the chart snapshot
    passes its JPEG filename and type. Raises on any failure; the
    caller decides the fallback."""
    import buttondown  # the connector helper; owns the authed opener
    boundary = "golden-alert-" + uuid.uuid4().hex
    head = (
        "--" + boundary + "\r\n"
        'Content-Disposition: form-data; name="image"; '
        'filename="' + filename + '"\r\n'
        "Content-Type: " + content_type + "\r\n\r\n"
    ).encode("utf-8")
    meta = json.dumps({"source": "golden_alert.py",
                       "as_of": data.get("as_of")})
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


# ---------------------------------------------------------------------
# The email body (Part 5): a dark panel in the site's own colours,
# sent as HTML (Buttondown's fancy mode — the editor-mode comment
# below pins the format per the API docs, "Creating an email"). The
# panel's background is the site's #07090e, so the body reads as a
# piece of the website in a light inbox and sits seamlessly in a dark
# one, whatever Buttondown's light template and the mail app's dark
# mode do around it. Email-safe construction only: tables, inline
# styles, no scripts, no external CSS. The visible text is the quiet
# minimum — the facts line, the chart link, the closer — and every
# word of it is real text, so the email still reads completely if the
# HTML or the image is stripped.
# ---------------------------------------------------------------------

_EDITOR_MODE = "<!-- buttondown-editor-mode: fancy -->"
_FONT_STACK = ("-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, "
               "Helvetica, Arial, sans-serif")
_PANEL_BG = "#07090e"
_PANEL_BORDER = "#1a1d23"  # the card border blend, as a hex
_PANEL_TEXT = "#f0f3f6"
_PANEL_MUTED = "#94a3b8"
_PANEL_LINK = "#4da6ff"  # the site's dark-mode --link-color


def _facts_line(data):
    """The facts as one quiet line: the four readings (each with its
    percent note when published), then price and date. Omits whatever
    the state does not carry — never invents it."""
    parts = list(_facts(data))
    if data.get("price") is not None:
        parts.append("Bitcoin: ${:,}".format(int(data["price"])))
    if data.get("as_of"):
        parts.append("readings as of " + _fmt_date(data["as_of"]))
    return " \u00b7 ".join(parts) + ("." if parts else "")


def _fmt_score(value):
    """A score as the email prints it: up to two decimals, no
    trailing zeros (4.68, 5.7, 6)."""
    text = "%.2f" % float(value)
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text


def _series_scores(data):
    """The daily scores from the state's published score_series —
    [date, score] pairs (a dict entry's score/value is accepted
    too) — oldest first. Unparseable entries are skipped."""
    series = data.get("score_series")
    scores = []
    if isinstance(series, list):
        for entry in series:
            try:
                if isinstance(entry, (list, tuple)) and len(entry) >= 2:
                    scores.append(float(entry[1]))
                elif isinstance(entry, dict):
                    value = entry.get("score", entry.get("value"))
                    if value is not None:
                        scores.append(float(value))
            except (TypeError, ValueError):
                continue
    return scores


def _run_day(data, kind):
    """Which day of the current run in this band today is (1-based),
    counted back through the published score_series — same band, no
    Hold gap — with today's score closing the series when the baked
    series ends a day behind the state's own score, so the count
    stays truthful. Returns (day, today, scores); None when the
    state carries no score or is not in this band. Shared by the
    state line and the rarity lines, so the day the email names is
    the day the rarity framing keys off."""
    _, _, today, _ = score_states(data)
    if today is None:
        return None
    scores = _series_scores(data)
    if scores and abs(scores[-1] - today) > 0.005:
        scores = scores + [today]
    if not scores:
        scores = [today]

    def in_band(value):
        return value <= SCORE_BUY if kind == "golden" \
            else value >= SCORE_SELL

    if not in_band(scores[-1]):
        return None
    day = 0
    for value in reversed(scores):
        if not in_band(value):
            break
        day += 1
    return day, today, scores


def state_line(data, kind):
    """The daily state line for the email: which day of the current
    run in this band today is — counted back through the published
    score_series, same band, no Hold gap — plus today's score,
    yesterday's score, and the current price, all from the same
    fetched state. The series is baked nightly and can end a day
    behind the state's own score; when its last entry is not
    today's score, today's score closes the series for the count,
    so the day count and yesterday stay truthful. Returns None
    when the state is not in this band — the line is only ever
    printed on a band day."""
    counted = _run_day(data, kind)
    if counted is None:
        return None
    day, today, scores = counted
    parts = ["Day %d in the %s zone"
             % (day, "buy" if kind == "golden" else "sell")]
    score_part = "Score %s today" % _fmt_score(today)
    if len(scores) >= 2:
        score_part += ", %s yesterday" % _fmt_score(scores[-2])
    parts.append(score_part)
    if data.get("price") is not None:
        parts.append("Bitcoin ${:,}".format(int(data["price"])))
    return " \u00b7 ".join(parts) + "."


def chart_alt_text(data):
    """Alt text for the chart snapshot: names the chart and the day
    its data is from, so the email still says what the picture shows
    with images blocked."""
    if data.get("as_of"):
        return ("The Bitcoin power-law chart from the page \u2014 "
                "snapshot as of " + _fmt_date(data["as_of"]) + ".")
    return "The Bitcoin power-law chart from the page."


def _legend_details():
    """The four models' threshold definitions as ONE collapsed
    block — the email's dropdown (Johnny, 2026-11-23: the words
    live behind it, never on the email's face). A <details>
    element, closed by default: Apple Mail, Gmail (web and apps)
    and the new Outlook honour the collapse; legacy Outlook
    desktop for Windows (the Word engine) ignores it and shows
    the paragraphs open — degraded, never broken, and the block
    sits low in the email by design."""
    import html as _html

    def esc(text):
        return _html.escape(text, quote=True)

    paras = "".join(
        '<p style="margin:0 0 10px;font-family:%s;font-size:13.5px;'
        'line-height:1.65;color:%s;"><strong>%s</strong>%s</p>'
        % (_FONT_STACK, _PANEL_TEXT, esc(lead), esc(rest))
        for lead, rest in _QUANT_LINES)
    return (
        '<details style="margin:16px 0 0;">'
        '<summary style="font-family:%s;font-size:13.5px;'
        'line-height:1.65;color:%s;cursor:pointer;">'
        'How to read this</summary>'
        '<div style="margin:12px 0 0;">%s</div></details>'
        % (_FONT_STACK, _PANEL_MUTED, paras))


def subject_line(data, kind):
    """The subject (Johnny, 2026-11-23 — the refined pair, shipped
    on his tap): the indicator's name and the zone fact, nothing
    else. The entry day — day 1 of the run, counted by _run_day,
    the same count the state line names — reads "Johnny's
    \u20bf Indicator: Buy zone entered"; from day 2,
    "Johnny's \u20bf Indicator: Buy zone, day {N}". Sell mirrors
    word for word. No emoji, no hype: the numbers live in the
    preheader and the body, the colour lives on the card. Since
    2026-11-27 the subject also carries the date — see
    _email_date."""
    counted = _run_day(data, kind)
    day = counted[0] if counted else 1
    zone = "Sell" if kind == "top" else "Buy"
    short, _ = _email_date()
    if day < 2:
        return ("Johnny's \u20bf Indicator: %s zone entered \u00b7 %s"
                % (zone, short))
    return ("Johnny's \u20bf Indicator: %s zone, day %d \u00b7 %s"
            % (zone, day, short))


def _email_date():
    """Today's date (America/New_York) in two renderings: the
    subject suffix ("Nov 27") and the body's dateline ("Friday,
    November 27, 2026"). Added on Johnny's instruction
    (2026-11-27) after Buttondown rejected the day's send as a
    duplicate of the previous day's: while the indicator state
    holds steady, the score, the day count and the images can
    repeat from one day to the next, so the date is what makes
    each day's email its own."""
    now = datetime.now(ET_ZONE)
    short = now.strftime("%b ") + str(now.day)
    long = (now.strftime("%A, %B ") + str(now.day)
            + now.strftime(", %Y"))
    return short, long


def inbox_preheader(data, kind):
    """The hidden preheader (Johnny, 2026-11-23): the second data
    line an inbox list shows under the subject — today's score and
    the price, in the same renderings the body's state line uses
    (_fmt_score; ${:,} on the whole-dollar price) — closing, on
    the entry day only, with "First day in the zone"."""
    counted = _run_day(data, kind)
    if counted:
        day, today = counted[0], counted[1]
    else:
        day = 1
        _, _, today, _ = score_states(data)
    parts = []
    if today is not None:
        parts.append("Score %s" % _fmt_score(today))
    if data.get("price") is not None:
        parts.append("Bitcoin ${:,}".format(int(data["price"])))
    if day < 2:
        parts.append("First day in the zone")
    return " \u00b7 ".join(parts)


def compose(data, image_url=None, chart_url=None, test=False,
            kind=None):
    """Build (subject, HTML body) from a btc-state dict. The subject
    is the refined pair (subject_line): the indicator's name and
    the zone fact, entered on day 1 and day-counted after; the
    body's first node is a hidden preheader carrying the day's
    score and price (inbox_preheader), which inbox list views
    show as the preview line under the subject. The body order
    (Johnny, 2026-11-23, revised the same
    morning): the scale at the top — the rendered indicator card
    leads inside the panel (linked to the chart, alt text naming
    the state); under it the power law — the chart snapshot,
    large; under the chart, a small description: the day's state
    line and the standing expectation line, those two lines only;
    last, the four threshold definitions in their one collapsed
    "How to read this" block. In test mode the test banner rides
    at the top of the panel. Without an image URL the same panel
    carries the text alone — the fallback if rendering or hosting
    ever fails.

    kind ("golden" or "top") picks the subject and, in test mode,
    the banner; the default is the state the data is in (top only
    when the top state is on, golden otherwise). The footer names
    both alerts — every subscriber receives both — so the golden
    email's footer changed with the two-alert build and nothing
    else in the golden email did."""
    import html as _html

    def esc(text):
        return _html.escape(text, quote=True)

    if kind is None:
        kind = "top" if data.get("top") is True else "golden"
    subject = subject_line(data, kind)
    banner = TEST_BANNER_TOP if kind == "top" else TEST_BANNER
    blocks = []
    _, dateline = _email_date()
    blocks.append(
        '<p style="margin:0 0 14px;font-family:%s;font-size:12.5px;'
        'line-height:1.5;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_MUTED, esc(dateline)))
    if test:
        blocks.append(
            '<p style="margin:0 0 18px;font-family:%s;font-size:13px;'
            'line-height:1.55;color:%s;">%s</p>'
            % (_FONT_STACK, _PANEL_MUTED, esc(banner)))
    if image_url:
        blocks.append(
            '<p style="margin:0;">'
            '<a href="%s" style="text-decoration:none;">'
            '<img src="%s" alt="%s" width="600" '
            'style="display:block;width:100%%;max-width:600px;'
            'height:auto;border:0;border-radius:12px;" /></a></p>'
            % (CHART_URL, esc(image_url), esc(alt_text(data))))
    if chart_url:
        blocks.append(
            '<p style="margin:18px 0 0;">'
            '<a href="%s" style="text-decoration:none;">'
            '<img src="%s" alt="%s" width="600" '
            'style="display:block;width:100%%;max-width:600px;'
            'height:auto;border:0;border-radius:12px;" /></a></p>'
            % (CHART_URL, esc(chart_url), esc(chart_alt_text(data))))
    state_text = state_line(data, kind)
    if state_text:
        blocks.append(
            '<p style="margin:18px 0 0;font-family:%s;font-size:14.5px;'
            'line-height:1.6;color:%s;">%s</p>'
            % (_FONT_STACK, _PANEL_TEXT, esc(state_text)))
    blocks.append(
        '<p style="margin:12px 0 0;font-family:%s;font-size:13.5px;'
        'line-height:1.65;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_MUTED, esc(EXPECTATION_LINE)))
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
    # Naked template: the body IS the whole email, so it carries its
    # own full-canvas dark background and its own footer. Buttondown
    # requires the {{ unsubscribe_url }} tag in naked mode; it is
    # substituted per recipient at send time.
    footer = (
        '<table role="presentation" width="100%%" cellpadding="0" '
        'cellspacing="0" border="0"><tr><td align="center">'
        '<table role="presentation" width="100%%" cellpadding="0" '
        'cellspacing="0" border="0" style="max-width:648px;">'
        '<tr><td align="center" style="padding:16px 24px 0;'
        'font-family:%s;font-size:12px;line-height:1.6;color:%s;">'
        'You subscribed to the rare buy and rare sell alerts '
        'at johnny-oneal.com.<br />'
        '— Johnny · Sent for the love of the game. '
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
        % esc(inbox_preheader(data, kind)))
    return subject, _EDITOR_MODE + "\n" + preheader + canvas + "\n"


def load_state(path):
    try:
        with open(path, "r", encoding="utf-8") as fh:
            state = json.load(fh)
        if isinstance(state, dict):
            return state
    except Exception:
        pass
    return {"alerted": False, "episode_as_of": None,
            "top_alerted": False, "top_episode_as_of": None,
            "last_sent_date": None, "last_sent_kind": None}


def save_state(path, state):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(state, fh, indent=1, sort_keys=True)
    os.replace(tmp, path)


def _opt(argv, name):
    if name in argv:
        return argv[argv.index(name) + 1]
    return None


def _card_out(argv, data):
    """Render the card to --card-out's path when asked (proof runs)."""
    path = _opt(argv, "--card-out")
    if not path:
        return
    png = render_card(data)
    with open(path, "wb") as fh:
        fh.write(png)
    print("Card render written: %s (%d bytes)" % (path, len(png)))


def main(argv):
    dry_run = "--dry-run" in argv
    test_mode = "--test" in argv
    state_path = (_opt(argv, "--state") or os.environ.get("GOLDEN_ALERT_STATE")
                  or DEFAULT_STATE)
    try:
        data, how = fetch_state()
    except Exception as exc:
        print("ERROR: could not fetch %s: %s" % (STATE_URL, exc))
        return 1
    golden, top, score_value, score_how = score_states(data)
    # The card and its lines read the state's golden / top flags;
    # point the flags at the indicator's states so one run tells one
    # story even while the published state still carries the
    # pre-score flags.
    data["golden"] = golden
    data["top"] = top
    print("btc-state as_of=%s score=%s (%s) golden=%s top=%s (fetch: %s)"
          % (data.get("as_of"),
             ("%.2f" % score_value) if score_value is not None else "n/a",
             score_how, golden, top, how))

    if test_mode:
        _card_out(argv, data)
        subject, body = compose(
            data, image_url=os.environ.get("GOLDEN_ALERT_IMAGE_URL"),
            chart_url=os.environ.get("GOLDEN_ALERT_CHART_URL"),
            test=True)
        print("TEST MODE \u2014 composed only; nothing sent, state "
              "file untouched.")
        print("Subject: " + subject)
        print("Body:\n" + body)
        return 0

    state = load_state(state_path)
    state["last_check"] = datetime.now(timezone.utc).isoformat()
    state["last_golden"] = golden
    state["last_top"] = top
    state["fetch"] = how

    # The daily send rule (Johnny, 2026-11-22): one email per
    # calendar day (America/New_York) for every day the indicator
    # sits in a band; a Hold day sends nothing. The script runs
    # twice a day (the 18:40 and 23:00 ET timers), so
    # last_sent_date is the gate: the first run of a band day
    # sends and records the date, the second run sees it and
    # skips. The retired episode flags are kept cleared —
    # first-entry-only suppression is gone for good.
    state["alerted"] = False
    state["episode_as_of"] = None
    state["top_alerted"] = False
    state["top_episode_as_of"] = None
    kind = "golden" if golden else ("top" if top else None)
    today_et = datetime.now(ET_ZONE).strftime("%Y-%m-%d")
    if kind is None:
        print("Not in a buy or sell band today \u2014 no email.")
    elif state.get("last_sent_date") == today_et:
        print("Today's %s alert was already sent (%s) \u2014 one "
              "email per day; not sending again." % (kind, today_et))
    elif dry_run:
        _card_out(argv, data)
        image_url = os.environ.get("GOLDEN_ALERT_IMAGE_URL")
        if not image_url:
            print("NOTE: GOLDEN_ALERT_IMAGE_URL is not set, so "
                  "the body below is the panel without its "
                  "card image; a live send uploads a fresh "
                  "card render and leads with it.")
        chart_url = os.environ.get("GOLDEN_ALERT_CHART_URL")
        if not chart_url:
            print("NOTE: GOLDEN_ALERT_CHART_URL is not set, so "
                  "the body below is the panel without its "
                  "chart picture; a live send fetches the fresh "
                  "chart snapshot, hosts it and sets it under "
                  "the state line.")
        subject, body = compose(data, image_url=image_url,
                                chart_url=chart_url, kind=kind)
        print("DRY RUN \u2014 would send today's %s alert email now."
              % kind)
        print("Subject: " + subject)
        print("Body:\n" + body)
    else:
        image_url = os.environ.get("GOLDEN_ALERT_IMAGE_URL")
        if not image_url:
            try:
                image_url = upload_image(render_card(data), data)
                print("Card image hosted: " + image_url)
            except Exception as exc:
                print("WARNING: card image failed (%s) \u2014 sending "
                      "the alert text-only." % exc)
                image_url = None
        chart_url = os.environ.get("GOLDEN_ALERT_CHART_URL")
        if not chart_url:
            try:
                chart_url = upload_image(
                    fetch_chart_snapshot(), data,
                    filename="btc-chart-snapshot.jpg",
                    content_type="image/jpeg")
                print("Chart snapshot hosted: " + chart_url)
            except Exception as exc:
                print("WARNING: chart snapshot failed (%s) \u2014 "
                      "sending the alert without the chart picture."
                      % exc)
                chart_url = None
        subject, body = compose(data, image_url=image_url,
                                chart_url=chart_url, kind=kind)
        import buttondown
        import alert_outbox
        # Topic filter (Johnny approved 2026-11-24): this alert goes only
        # to subscribers carrying the "bitcoin" topic tag. The send
        # goes through the combined-email outbox shim (Johnny,
        # 2026-11-30): in individual mode it makes exactly the
        # create_email call this script has always made, with this
        # tag filter; in outbox mode it writes the day's verified
        # section for the one combined morning email instead.
        status, resp = alert_outbox.deliver(
            buttondown, "bitcoin",
            "sub_tag_74g8t23mc28mhtq3r6pkwdm8r5", subject, body,
            record={"kind": kind, "score": score_value,
                    "as_of": data.get("as_of"),
                    "price": data.get("price")})
        if status not in (200, 201):
            print("ERROR: Buttondown create returned %s: %s"
                  % (status, resp))
            return 1
        state["last_sent_date"] = today_et
        state["last_sent_kind"] = kind
        state["last_send"] = {"email_id": resp.get("id"),
                              "status": status,
                              "at": state["last_check"],
                              "image_url": image_url,
                              "chart_image_url": chart_url}
        save_state(state_path, state)
        print("ALERT SENT \u2014 Buttondown email %s (HTTP %s); "
              "%s alert for %s marked sent."
              % (resp.get("id"), status, kind, today_et))
    if dry_run:
        print("State file NOT written (dry run).")
        return 0
    save_state(state_path, state)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
