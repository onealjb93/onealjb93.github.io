#!/usr/bin/env python3
"""Politicians' Trades filing alert — one digest email on each day
new congressional filings appear in the published data, and no
email on any other day (Johnny approved the package 2026-11-27).

The data is politicians-trades.json, rebuilt daily from the
official STOCK Act disclosures and published with the Finance
page. Each run fetches the published file fresh, diffs its rows
against the identities this service has already emailed, and — if
anything is new — sends ONE digest to the subscribers carrying
the "politicians" topic tag on the one shared Buttondown list
(the same list, and the same tag-filter mechanism, as the Bitcoin
and Finance alerts; those two scripts are never touched by this
one).

Row identity is member name + ticker + buy/sell + traded day +
filed day + the filed range's two bounds: a filing is emailed
exactly once, ever. The state file is the only memory, and it is
marked ONLY after Buttondown confirms the send (HTTP 200/201) —
a failed send leaves the same set new for the next run.

First-run discipline (mirrors finance_alert.py): a fresh state
baselines silently — every current row identity is recorded and
nothing is emailed, so the trailing twelve months of history can
never land in an inbox.

Every figure in the digest comes from the JSON row itself, in the
Finance page's own renderings: the range exactly as filed (never
a point value), the dates from the row's traded and filed day
numbers, the filing lag against the 45-day STOCK Act deadline,
and the committee-context sentence the page stamps on tagged
rows.

Charts (Johnny approved the design 2026-11-28): like the Bitcoin
and Finance alert emails, the digest carries one price chart per
distinct ticker in the batch — rendered from the site's own
finance-chart-daily.json, each filing's trade marked as the
site's ringed politician dot at its traded date — inserted under
that ticker's filing lines. Charts are decoration on a text
digest that is already complete: the enrichment step can never
fail or block the send, and any chart failure leaves the
text-only digest to go out exactly as before.

Usage:
  python3 politicians_alert.py [--dry-run] [--state PATH]
                               [--data PATH]

  --dry-run   fetch and compose, print what would happen, never
              send, never write the state file.
  --state     state file path (default: politicians_alert_state.json
              next to this script; env POLITICIANS_ALERT_STATE also
              works).
  --data      read the filings JSON from a local file instead of
              fetching the published one (test hook; env
              POLITICIANS_ALERT_DATA_URL overrides the fetch URL).

Exit code is 0 for every normal outcome (sent / baseline set /
nothing new) and 1 only when the fetch or the send actually
failed, so a broken run is visible to whatever schedules this.
"""
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

try:
    from zoneinfo import ZoneInfo
    ET_ZONE = ZoneInfo("America/New_York")
except Exception:  # no tzdata on the host: UTC rather than a crash
    ET_ZONE = timezone.utc

DATA_URL = os.environ.get(
    "POLITICIANS_ALERT_DATA_URL",
    "https://onealjb93.github.io/politicians-trades.json")
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_STATE = os.path.join(SCRIPT_DIR, "politicians_alert_state.json")
SECTION_URL = "https://johnny-oneal.com/finance.html"
PRICE_URL = os.environ.get(
    "POLITICIANS_ALERT_PRICE_URL",
    "https://johnny-oneal.com/finance-chart-daily.json")
TAG_NAME = "politicians"
MAX_LINES = 25
LATE_AFTER = 45  # the STOCK Act filing deadline, in days

sys.path.insert(0, "/home/hatch/workspace/custom-connectors/"
                   "custom.buttondown/bin")
sys.path.insert(0, "/home/hatch/workspace/combined-alert-build/work")

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
          "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)


# ---------------------------------------------------------------- fetch

def _parse_data(raw):
    data = json.loads(raw.decode("utf-8"))
    if not isinstance(data, dict) or "rows" not in data \
            or "members" not in data:
        raise ValueError("filings JSON is missing rows/members")
    return data


def fetch_data(url=DATA_URL):
    """Fetch the published filings file, plainly (the service's
    environment carries the egress proxy). The body must parse as
    the filings object; a short or unparseable body is retried,
    never used — an alert never goes out on stale or partial data.
    Returns (data, how)."""
    last_error = None
    for attempt in range(3):
        try:
            request = urllib.request.Request(
                url, headers={"User-Agent": "politicians-alert/1.0"})
            with urllib.request.urlopen(request, timeout=60) as resp:
                raw = resp.read()
                declared = resp.headers.get("Content-Length")
            if declared is not None and len(raw) != int(declared):
                raise ValueError("short body: %d of %s bytes"
                                 % (len(raw), declared))
            return _parse_data(raw), "plain"
        except Exception as exc:  # incomplete or bad body: retry
            last_error = exc
            if attempt < 2:
                time.sleep(2)
    raise last_error


# ---------------------------------------------------------------- state

def load_state(path):
    try:
        with open(path, "r", encoding="utf-8") as fh:
            state = json.load(fh)
        if isinstance(state, dict):
            return state
    except Exception:
        pass
    return {}


def save_state(path, state):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(state, fh, indent=1, sort_keys=True)
    os.replace(tmp, path)


# ------------------------------------------------------- row renderings
# The Finance page's own formats, mirrored exactly (rangeText,
# dstr, mid and lagCell in finance.html's Politicians' Trades
# section): the alert and the page can never disagree about a row.

def money(v):
    return "$" + format(int(round(v)), ",")


def range_text(row):
    lo, hi = row[5], row[6]
    if not hi:
        return "Over " + money(lo - 1)
    return money(lo) + " \u2013 " + money(hi)


def mid(row):
    return (row[5] + row[6]) / 2.0 if row[6] else float(row[5])


def dstr(day):
    d = datetime.fromtimestamp(day * 86400, tz=timezone.utc)
    return "%d %s %d" % (d.day, MONTHS[d.month - 1], d.year)


def lag(row):
    return row[8] - row[7]


def late_days(row):
    return lag(row) - LATE_AFTER


def member_name(data, row):
    return data["members"][row[0]][0]


def tag_sentence(data, row_index):
    tags = data.get("tags") or {}
    t = tags.get(str(row_index))
    if t is None:
        return None
    info = (data.get("tagInfo") or [])[t]
    return "Sits on %s, which oversees %s" % (info[0], info[1])


def identity(data, row):
    """The filing's identity: member + ticker + type + traded day
    + filed day + range bounds. Two published rows with the same
    identity are the same filing."""
    return "|".join([
        member_name(data, row), row[1],
        "buy" if row[2] == 0 else "sell",
        str(row[7]), str(row[8]), str(row[5]), str(row[6])])


def row_facts(data, row, row_index):
    """Every rendered field of one filing, derived from the row
    alone — the single source the email composes from and the
    accuracy harness re-derives against."""
    late = late_days(row)
    return {
        "member": member_name(data, row),
        "ticker": row[1],
        "side": "Buy" if row[2] == 0 else "Sell",
        "side_code": row[2],
        "range": range_text(row),
        "mid": mid(row),
        "traded_day": row[7],
        "filed_day": row[8],
        "traded": dstr(row[7]),
        "filed": dstr(row[8]),
        "lag": lag(row),
        "late": late if late > 0 else 0,
        "tag": tag_sentence(data, row_index),
        "identity": identity(data, row),
    }


# ------------------------------------------------------------- clusters

def find_clusters(facts):
    """Clusters inside the NEW set only: one ticker traded by at
    least 3 distinct members whose traded days fall within a
    7-day span. Returns counted facts, biggest member count
    first: [{ticker, members, span, from, to}]."""
    by_ticker = {}
    for f in facts:
        by_ticker.setdefault(f["ticker"], []).append(f)
    out = []
    for ticker, rows in by_ticker.items():
        rows = sorted(rows, key=lambda f: f["traded_day"])
        best = None
        for i in range(len(rows)):
            members = set()
            end = rows[i]["traded_day"]
            for j in range(i, len(rows)):
                if rows[j]["traded_day"] - rows[i]["traded_day"] > 7:
                    break
                members.add(rows[j]["member"])
                end = rows[j]["traded_day"]
            if len(members) >= 3 and (best is None
                                      or len(members) > best[0]):
                best = (len(members), rows[i]["traded_day"], end)
        if best:
            out.append({"ticker": ticker, "members": best[0],
                        "from_day": best[1], "to_day": best[2],
                        "span": best[2] - best[1]})
    out.sort(key=lambda c: (-c["members"], c["ticker"]))
    return out


# -------------------------------------------------------------- compose
# The visual family of the two existing alerts: the naked
# template, the dark panel, the same footer voice. The content is
# this alert's own — filings, not indicator readings.

_EDITOR_MODE = "<!-- buttondown-editor-mode: fancy -->"
_FONT_STACK = ("-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, "
              "Helvetica, Arial, sans-serif")
_PANEL_BG = "#07090e"
_PANEL_BORDER = "#1a1d23"
_PANEL_TEXT = "#f0f3f6"
_PANEL_MUTED = "#94a3b8"
_BUY = "#22c55e"
_SELL = "#ef4444"

EXPECTATION_LINE = ("You get one of these on each day new filings "
                    "appear \u2014 and no email on any other day.")


def _esc(text):
    import html as _html
    return _html.escape(str(text), quote=True)


def _date_strings(now_et):
    short = "%s %d" % (MONTHS[now_et.month - 1], now_et.day)
    long = "%s, %s %d, %d" % (
        now_et.strftime("%A"), now_et.strftime("%B"),
        now_et.day, now_et.year)
    return short, long


def _line_html(f):
    parts = [
        '<strong>%s</strong>' % _esc(f["member"]),
        _esc(f["ticker"]),
        '<span style="color:%s;">%s</span>'
        % (_BUY if f["side_code"] == 0 else _SELL, f["side"]),
        _esc(f["range"]),
        "traded " + _esc(f["traded"]),
        "filed " + _esc(f["filed"]),
    ]
    text = " \u00b7 ".join(parts)
    if f["late"]:
        text += (" \u2014 filed %d %s late"
                 % (f["late"], "day" if f["late"] == 1 else "days"))
    if f["tag"]:
        text += " \u00b7 " + _esc(f["tag"]) + "."
    return ('<p style="margin:0 0 10px;font-family:%s;font-size:14px;'
            'line-height:1.55;color:%s;">%s</p>'
            % (_FONT_STACK, _PANEL_TEXT, text))


def compose(facts, now_et=None):
    """Build (subject, HTML body) for one digest from the new
    filings' facts. Buys first, then sells, each group sorted by
    the filed range's midpoint, biggest first; at most MAX_LINES
    filing lines, the rest counted in one overflow line."""
    if now_et is None:
        now_et = datetime.now(ET_ZONE)
    short, long = _date_strings(now_et)
    total = len(facts)
    buys = sorted((f for f in facts if f["side_code"] == 0),
                  key=lambda f: (-f["mid"], f["member"], f["ticker"]))
    sells = sorted((f for f in facts if f["side_code"] == 1),
                   key=lambda f: (-f["mid"], f["member"], f["ticker"]))
    clusters = find_clusters(facts)

    subject = ("Politicians' Trades: %d new %s \u00b7 %s"
               % (total, "filing" if total == 1 else "filings", short))

    blocks = []
    blocks.append(
        '<p style="margin:0 0 6px;font-family:%s;font-size:12.5px;'
        'line-height:1.5;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_MUTED, _esc(long)))
    blocks.append(
        '<p style="margin:0 0 14px;font-family:%s;font-size:19px;'
        'font-weight:700;line-height:1.3;color:%s;">'
        'Politicians\u2019 Trades \u2014 new filings</p>'
        % (_FONT_STACK, _PANEL_TEXT))
    intro = ("%d new %s since the last email \u2014 %d %s, %d %s. "
             "Amounts are the ranges as filed, never a single figure."
             % (total, "filing" if total == 1 else "filings",
                len(buys), "buy" if len(buys) == 1 else "buys",
                len(sells), "sell" if len(sells) == 1 else "sells"))
    blocks.append(
        '<p style="margin:0 0 16px;font-family:%s;font-size:14.5px;'
        'line-height:1.6;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_TEXT, _esc(intro)))
    for c in clusters[:3]:
        callout = ("Cluster: %s \u2014 %d members traded it within "
                   "%d %s (%s \u2013 %s)."
                   % (c["ticker"], c["members"], c["span"],
                      "day" if c["span"] == 1 else "days",
                      dstr(c["from_day"]), dstr(c["to_day"])))
        blocks.append(
            '<p style="margin:0 0 16px;font-family:%s;font-size:14px;'
            'line-height:1.6;color:%s;">%s</p>'
            % (_FONT_STACK, _PANEL_TEXT, _esc(callout)))
    shown = 0
    for title, group in (("Buys", buys), ("Sells", sells)):
        if not group:
            continue
        blocks.append(
            '<p style="margin:18px 0 10px;font-family:%s;'
            'font-size:13px;font-weight:700;letter-spacing:0.06em;'
            'text-transform:uppercase;color:%s;">%s</p>'
            % (_FONT_STACK, _PANEL_MUTED, title))
        for f in group:
            if shown >= MAX_LINES:
                break
            blocks.append(_line_html(f))
            shown += 1
    if total > shown:
        blocks.append(
            '<p style="margin:6px 0 0;font-family:%s;font-size:14px;'
            'line-height:1.6;color:%s;">\u2026and %d more \u2014 see '
            'the <a href="%s" style="color:%s;">Politicians\u2019 '
            'Trades section</a> on the Finance page.</p>'
            % (_FONT_STACK, _PANEL_TEXT, total - shown,
               SECTION_URL, _PANEL_TEXT))
    blocks.append(
        '<p style="margin:16px 0 0;font-family:%s;font-size:13.5px;'
        'line-height:1.65;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_MUTED, _esc(EXPECTATION_LINE)))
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
        'You subscribed to the politicians\u2019 trades alerts '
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
        % _esc("%d new filings from members of Congress \u2014 "
               "%d buys, %d sells."
               % (total, len(buys), len(sells))))
    return subject, _EDITOR_MODE + "\n" + preheader + canvas + "\n"


# --------------------------------------------------------------- charts
# One chart per distinct ticker in the batch, in the Finance
# email chart's own construction (1200x630, drawn at 2x and
# downscaled, dark stage, white close line, muted labels), hosted
# through Buttondown's images API and embedded as a linked
# <img width="600"> directly under that ticker's filing lines.
# Each filing's trade is a ringed dot at its traded date,
# positioned on the line by calendar interpolation between the
# bracketing bars (a weekend traded date sits between its Friday
# and Monday bars). The chart shows price history around the
# trades and nothing else.
#
# FAIL SAFE, by construction: enrich_body_with_charts never
# raises. The price fetch is bounded (2 attempts, 30s timeout);
# a ticker whose chart cannot be rendered or uploaded is simply
# skipped; and any unexpected failure returns the original
# text-only body. A missing chart is a cosmetic loss — the send
# itself is never at risk.

_CHART_FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
_CHART_FONT_BOLD = ("/usr/share/fonts/truetype/dejavu/"
                    "DejaVuSans-Bold.ttf")
_CHART_GREEN = (34, 197, 94)
_CHART_RED = (239, 68, 68)


def _iso(day):
    return datetime.fromtimestamp(day * 86400,
                                  tz=timezone.utc).strftime("%Y-%m-%d")


def _fmt_day_long(iso_str):
    d = datetime.strptime(iso_str, "%Y-%m-%d")
    return "%s %d, %d" % (MONTHS[d.month - 1], d.day, d.year)


def _fmt_money(v):
    return "${:,.2f}".format(v)


def fetch_price_data(url=PRICE_URL):
    """Fetch the site's published daily price file — the same
    finance-chart-daily.json the Finance page and the Finance
    alert read. Raises on any failure; the caller treats every
    failure as "no charts today"."""
    last_error = None
    for attempt in range(2):
        try:
            request = urllib.request.Request(
                url, headers={"User-Agent": "politicians-alert/1.0"})
            with urllib.request.urlopen(request, timeout=30) as resp:
                raw = resp.read()
                declared = resp.headers.get("Content-Length")
            if declared is not None and len(raw) != int(declared):
                raise ValueError("short body: %d of %s bytes"
                                 % (len(raw), declared))
            price = json.loads(raw.decode("utf-8"))
            if not isinstance(price, dict) \
                    or not isinstance(price.get("series"), dict):
                raise ValueError("price JSON is missing series")
            return price
        except Exception as exc:  # bad or partial body: retry once
            last_error = exc
            if attempt < 1:
                time.sleep(1)
    raise last_error


def render_chart(price, ticker, marks):
    """marks: [(traded_iso, side_code)] for this ticker's filings
    in the batch. Returns PNG bytes, or None when the site's
    price data cannot support the chart (no series, too few
    bars, or a traded date outside the bars' span)."""
    from PIL import Image, ImageDraw, ImageFont

    series = (price.get("series") or {}).get(ticker) or {}
    bars = series.get("bars") or []
    if len(bars) < 30:
        return None
    dates = [b[0] for b in bars]
    mark_days = sorted(m[0] for m in marks)
    if mark_days[0] < dates[0] or mark_days[-1] > dates[-1]:
        return None
    # window: ~120 trading days before the earliest trade,
    # through the last bar the site serves — history around the
    # trades.
    first_idx = dates.index(
        next(d for d in dates if d >= mark_days[0]))
    start = max(0, first_idx - 120)
    win = bars[start:]
    wdates = [b[0] for b in win]
    closes = [float(b[4]) for b in win]
    name = series.get("name") or ticker

    SS = 2
    W, H = 1200, 630
    BG = (7, 9, 14)
    TEXT = (240, 243, 246)
    MUTED = (148, 163, 184)
    GRID = tuple(int(round(255 * 0.07 + BG[i] * 0.93))
                 for i in range(3))

    def font(path, size):
        return ImageFont.truetype(path, int(size * SS))

    f_title = font(_CHART_FONT_BOLD, 30)
    f_price = font(_CHART_FONT_BOLD, 30)
    f_small = font(_CHART_FONT_REG, 15)
    f_axis = font(_CHART_FONT_REG, 14)

    img = Image.new("RGB", (W * SS, H * SS), BG)
    draw = ImageDraw.Draw(img)

    def X(value):
        return value * SS

    title = "%s (%s)" % (name, ticker)
    draw.text((X(28), X(26)), title, font=f_title, fill=TEXT)
    price_text = _fmt_money(closes[-1])
    pw = draw.textlength(price_text, font=f_price)
    draw.text((X(W - 28) - pw, X(26)), price_text, font=f_price,
              fill=TEXT)
    sub = "Data through " + _fmt_day_long(wdates[-1])
    sw = draw.textlength(sub, font=f_small)
    draw.text((X(W - 28) - sw, X(66)), sub, font=f_small,
              fill=MUTED)

    # legend: the price line, then a ringed dot per side present
    lx = 28
    ly = 78
    draw.line([X(lx), X(ly + 5), X(lx + 26), X(ly + 5)], fill=TEXT,
              width=X(3))
    draw.text((X(lx + 34), X(ly - 6)), "Price", font=f_small,
              fill=MUTED)
    lx += 34 + draw.textlength("Price", font=f_small) / SS + 22

    def ring(cx, cy, colour, r_out=9, r_in=3.5, width=3):
        ro, ri = X(r_out), X(r_in)
        draw.ellipse([cx - ro, cy - ro, cx + ro, cy + ro],
                     outline=colour, width=X(width))
        draw.ellipse([cx - ri, cy - ri, cx + ri, cy + ri],
                     fill=colour)

    sides = []
    for _, code in marks:
        label = "Politician buy" if code == 0 else "Politician sell"
        if label not in [s[0] for s in sides]:
            sides.append((label, _CHART_GREEN if code == 0
                          else _CHART_RED))
    for label, colour in sides:
        ring(X(lx + 10), X(ly + 5), colour, r_out=7, r_in=2.8,
             width=2)
        draw.text((X(lx + 24), X(ly - 6)), label, font=f_small,
                  fill=MUTED)
        lx += 24 + draw.textlength(label, font=f_small) / SS + 22

    plot_l, plot_r = 28, W - 84
    plot_t, plot_b = 128, H - 46
    lo, hi = min(closes), max(closes)
    pad = (hi - lo) * 0.06 or 1.0
    lo, hi = max(0.0, lo - pad), hi + pad

    def px(i):
        return X(plot_l + (plot_r - plot_l) * i / (len(closes) - 1))

    def py(v):
        return X(plot_t + (plot_b - plot_t) * (hi - v) / (hi - lo))

    for frac in (0.0, 0.25, 0.5, 0.75, 1.0):
        v = lo + (hi - lo) * frac
        y = py(v)
        draw.line([X(plot_l), y, X(plot_r), y], fill=GRID, width=SS)
        label = "{:,.2f}".format(v)
        lw = draw.textlength(label, font=f_axis)
        draw.text((X(W - 28) - lw, y - X(8)), label, font=f_axis,
                  fill=MUTED)
    for k in range(5):
        i = int((len(closes) - 1) * k / 4)
        try:
            label = datetime.strptime(
                wdates[i], "%Y-%m-%d").strftime("%b \u2019%y")
        except Exception:
            label = wdates[i]
        lw = draw.textlength(label, font=f_axis)
        x = max(X(4), min(px(i) - lw / 2, X(W - 4) - lw))
        draw.text((x, X(plot_b + 12)), label, font=f_axis,
                  fill=MUTED)

    points = [(px(i), py(v)) for i, v in enumerate(closes)]
    draw.line(points, fill=TEXT, width=X(2))

    # the filings' dots, ringed, at their traded dates — a date
    # between two bars sits on the segment between them.
    import bisect
    for traded_iso, code in marks:
        colour = _CHART_GREEN if code == 0 else _CHART_RED
        j = bisect.bisect_left(wdates, traded_iso)
        if j < len(wdates) and wdates[j] == traded_iso:
            cx, cy = points[j]
        elif j == 0:
            cx, cy = points[0]
        elif j >= len(wdates):
            cx, cy = points[-1]
        else:
            d0 = datetime.strptime(wdates[j - 1], "%Y-%m-%d")
            d1 = datetime.strptime(wdates[j], "%Y-%m-%d")
            dm = datetime.strptime(traded_iso, "%Y-%m-%d")
            frac = (dm - d0).days / max(1, (d1 - d0).days)
            x0, y0 = points[j - 1]
            x1, y1 = points[j]
            cx, cy = x0 + (x1 - x0) * frac, y0 + (y1 - y0) * frac
        ring(cx, cy, colour)

    img = img.resize((W, H), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def chart_alt_text(price, ticker, marks):
    through = price.get("through") or price.get("last_updated") or ""
    n = len(marks)
    text = ("The %s chart from the finance page, with %d "
            "politician trade %s marked as a ringed dot"
            % (ticker, n, "dot" if n == 1 else "dots"))
    if through:
        text += " \u2014 data through " + _fmt_day_long(through)
    return text + "."


def upload_image(png_bytes, filename, as_of):
    """Buttondown images API — the Finance alert's upload_image
    construction, verbatim in form."""
    import buttondown
    boundary = "politicians-alert-" + uuid.uuid4().hex
    head = (
        "--" + boundary + "\r\n"
        'Content-Disposition: form-data; name="image"; '
        'filename="' + filename + '"\r\n'
        "Content-Type: image/png\r\n\r\n"
    ).encode("utf-8")
    meta = json.dumps({"source": "politicians_alert (charts)",
                       "as_of": as_of})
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


def _chart_block(price, ticker, fs, src):
    marks = [(_iso(f["traded_day"]), f["side_code"]) for f in fs]
    return ('<p style="margin:2px 0 16px;">'
            '<a href="%s" style="text-decoration:none;">'
            '<img src="%s" alt="%s" width="600" '
            'style="display:block;width:100%%;max-width:600px;'
            'height:auto;border:0;border-radius:12px;" />'
            '</a></p>'
            % (SECTION_URL, src,
               _esc(chart_alt_text(price, ticker, marks))))


def add_charts(body, facts, price, uploader):
    """Insert one chart block per distinct ticker directly after
    that ticker's last shown filing line — the shown set and its
    order are compose()'s own (buys, then sells, each sorted by
    midpoint, at most MAX_LINES lines). A ticker whose chart
    cannot be rendered, uploaded or placed is skipped; the rest
    of the digest is untouched."""
    buys = sorted((f for f in facts if f["side_code"] == 0),
                  key=lambda f: (-f["mid"], f["member"], f["ticker"]))
    sells = sorted((f for f in facts if f["side_code"] == 1),
                   key=lambda f: (-f["mid"], f["member"], f["ticker"]))
    shown = (buys + sells)[:MAX_LINES]
    by_ticker = {}
    for f in shown:
        by_ticker.setdefault(f["ticker"], []).append(f)
    for ticker, fs in by_ticker.items():
        try:
            marks = [(_iso(f["traded_day"]), f["side_code"])
                     for f in fs]
            png = render_chart(price, ticker, marks)
            if png is None:
                print("charts: no chart for %s — the price data "
                      "cannot support it" % ticker)
                continue
            url = uploader(png, "politicians-%s-chart.png" % ticker,
                           price.get("through"))
        except Exception as exc:
            print("charts: %s chart skipped (%s)" % (ticker, exc))
            continue
        last_line = _line_html(fs[-1])
        pos = body.rfind(last_line)
        if pos < 0:
            print("charts: could not place the %s chart — skipped"
                  % ticker)
            continue
        end = pos + len(last_line)
        body = (body[:end] + _chart_block(price, ticker, fs, url)
                + body[end:])
        print("charts: %s chart added (%d dot%s)"
              % (ticker, len(fs), "" if len(fs) == 1 else "s"))
    return body


def enrich_body_with_charts(body, facts):
    """The composed digest, with charts — or, on any failure,
    the composed digest exactly as it was. Never raises: the
    send path calls this unconditionally."""
    try:
        price = fetch_price_data()
    except Exception as exc:
        print("charts: price data unavailable (%s) — sending "
              "the text-only digest" % exc)
        return body
    try:
        return add_charts(body, facts, price, upload_image)
    except Exception as exc:
        print("charts: enrichment failed (%s) — sending the "
              "text-only digest" % exc)
        return body


# ----------------------------------------------------------------- main

def _opt(argv, name):
    if name in argv:
        return argv[argv.index(name) + 1]
    return None


def resolve_tag_id(buttondown):
    """The send filter needs the topic tag's ID; resolve it by
    name at send time so the script can never mail a stale ID.
    Returns None when the account has no such tag (the subscribe
    form's checkbox and the API both create it on first use)."""
    status, data = buttondown.get("/tags")
    if status != 200:
        return None
    for tag in data.get("results", []):
        if tag.get("name") == TAG_NAME:
            return tag.get("id")
    return None


def main(argv):
    dry_run = "--dry-run" in argv
    state_path = (_opt(argv, "--state")
                  or os.environ.get("POLITICIANS_ALERT_STATE")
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
    rows = data["rows"]
    print("politicians-trades asOf=%s rows=%d (fetch: %s)"
          % (data.get("asOf"), len(rows), how))

    state = load_state(state_path)
    state["last_check"] = datetime.now(timezone.utc).isoformat()
    state["fetch"] = how
    sent = state.get("sent")
    facts = [row_facts(data, row, i) for i, row in enumerate(rows)]

    # First live run on a fresh state: baseline only. The whole
    # published history is recorded, never emailed.
    if not isinstance(sent, dict):
        state["sent"] = {f["identity"]: state["last_check"]
                         for f in facts}
        state["baseline_at"] = state["last_check"]
        state["baseline_as_of"] = data.get("asOf")
        state["baseline_rows"] = len(facts)
        print("Baseline established \u2014 %d filing identities "
              "recorded; no email (the history is never mailed)."
              % len(facts))
        if dry_run:
            print("State file NOT written (dry run).")
            return 0
        save_state(state_path, state)
        return 0

    new_facts = [f for f in facts if f["identity"] not in sent]
    if not new_facts:
        print("No new filings \u2014 no email.")
        if dry_run:
            print("State file NOT written (dry run).")
            return 0
        save_state(state_path, state)
        return 0

    subject, body = compose(new_facts)
    if dry_run:
        print("DRY RUN \u2014 would send today's digest now.")
        print("Subject: " + subject)
        print("Body:\n" + body)
        print("State file NOT written (dry run).")
        return 0

    # Charts ride on top of the finished text digest; the
    # enrichment can never fail the send (see the charts
    # section) — worst case the body stays text-only.
    body = enrich_body_with_charts(body, new_facts)

    import buttondown  # the connector helper; owns the authed opener
    import alert_outbox
    tag_id = resolve_tag_id(buttondown)
    if not tag_id:
        print("ERROR: no \"%s\" tag on the Buttondown account \u2014 "
              "nothing sent, state left unmarked so the next run "
              "retries the same set." % TAG_NAME)
        return 1
    # Topic filter (same mechanism as the Bitcoin and Finance
    # alerts): this digest goes only to subscribers carrying the
    # "politicians" topic tag. The send goes through the
    # combined-email outbox shim (Johnny, 2026-11-30): in
    # individual mode it makes exactly the create_email call this
    # script has always made, with this tag filter; in outbox
    # mode it writes the day's verified section for the one
    # combined morning email instead.
    status, resp = alert_outbox.deliver(
        buttondown, "politicians", tag_id, subject, body,
        record={"filings": len(new_facts),
                "as_of": data.get("asOf")})
    if status not in (200, 201):
        print("ERROR: Buttondown create returned %s: %s"
              % (status, resp))
        return 1
    # Mark ONLY after the confirmed send.
    for f in new_facts:
        sent[f["identity"]] = state["last_check"]
    state["sent"] = sent
    state["last_send"] = {"email_id": resp.get("id"),
                          "status": status,
                          "at": state["last_check"],
                          "filings": len(new_facts),
                          "subject": subject}
    save_state(state_path, state)
    print("ALERT SENT \u2014 Buttondown email %s (HTTP %s); "
          "%d new filings marked sent."
          % (resp.get("id"), status, len(new_facts)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
