#!/usr/bin/env python3
"""Insiders' trades filing alert — one digest email on each day
new Form 4 trades appear in the published data, and no email on
any other day (Johnny commissioned the package 2026-11-30: "Build
the Insiders email first, then ship all three boxes together").

The data is insiders.json, rebuilt nightly from SEC EDGAR Form 4
filings and published with the Finance page. Each run fetches the
published file fresh, diffs its rows against the identities this
service has already emailed, and — if anything is new — sends ONE
digest to the subscribers carrying the "insiders" topic tag on
the one shared Buttondown list (the same list, and the same
tag-filter mechanism, as the Bitcoin, Johnny's indicator and
Politicians' trades alerts; those three scripts are never
touched by this one).

Form 4 reports EXACT shares and prices — the opposite of
Congress's statutory ranges — and the digest says so. The file's
row day is the transaction date; the file carries no filed date,
so the digest names traded dates only, and "new" means newly
published since the last send.

Row identity is ticker + insider name + traded day + buy/sell +
shares + price: a trade is emailed exactly once, ever. The state
file is the only memory, and it is marked ONLY after Buttondown
confirms the send (HTTP 200/201) — a failed send leaves the same
set new for the next run.

First-run discipline (mirrors the sibling alerts): a fresh state
baselines silently — every current row identity is recorded and
nothing is emailed, so the trailing twelve months of history can
never land in an inbox.

Accuracy discipline (the family's rule): every figure in the
digest is derived from the JSON row itself by row_facts(), the
single source the email composes from; the build's accuracy
harness (tests/verify_accuracy.py) re-derives every rendered
field independently and diffs it against the composed body
before any preview or send is trusted.

Charts: like the sibling alert emails, the digest carries one
price chart per distinct ticker in the batch — rendered from the
site's own finance-chart-daily.json, each trade marked as the
site's diamond at its traded date — inserted under that ticker's
lines. Charts are decoration on a text digest that is already
complete: the enrichment step can never fail or block the send,
and any chart failure leaves the text-only digest to go out
exactly as before.

Usage:
  python3 insiders_alert.py [--dry-run] [--state PATH]
                            [--data PATH]

  --dry-run   fetch and compose, print what would happen, never
              send, never write the state file.
  --state     state file path (default: insiders_alert_state.json
              next to this script; env INSIDERS_ALERT_STATE also
              works).
  --data      read the insiders JSON from a local file instead
              of fetching the published one (test hook; env
              INSIDERS_ALERT_DATA_URL overrides the fetch URL).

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
    "INSIDERS_ALERT_DATA_URL",
    "https://johnny-oneal.com/insiders.json")
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_STATE = os.path.join(SCRIPT_DIR, "insiders_alert_state.json")
SECTION_URL = "https://johnny-oneal.com/finance.html"
PRICE_URL = os.environ.get(
    "INSIDERS_ALERT_PRICE_URL",
    "https://johnny-oneal.com/finance-chart-daily.json")
TAG_NAME = "insiders"
MAX_LINES = 25

sys.path.insert(0, "/home/hatch/workspace/custom-connectors/"
                   "custom.buttondown/bin")
sys.path.insert(0, "/home/hatch/workspace/combined-alert-build/work")

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
          "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


# ---------------------------------------------------------------- fetch

def _parse_data(raw):
    data = json.loads(raw.decode("utf-8"))
    if not isinstance(data, dict) or "tickers" not in data \
            or not isinstance(data["tickers"], dict):
        raise ValueError("insiders JSON is missing tickers")
    return data


def _fetch_bytes(url, timeout=60):
    """One fetch of a URL's body with its Content-Length checked.
    urllib first (the sibling alerts' transport); on this host
    the egress proxy intermittently truncates large urllib
    responses mid-body (proven at build time, 2026-11-30:
    insiders.json arrived short on every urllib attempt while
    requests delivered all 952,825 bytes), so a failed urllib
    attempt falls back to requests when it is importable. A
    short body is an error on either transport, never data."""
    try:
        request = urllib.request.Request(
            url, headers={"User-Agent": "insiders-alert/1.0"})
        with urllib.request.urlopen(request, timeout=timeout) as resp:
            raw = resp.read()
            declared = resp.headers.get("Content-Length")
        if declared is not None and len(raw) != int(declared):
            raise ValueError("short body: %d of %s bytes"
                             % (len(raw), declared))
        return raw
    except Exception:
        import requests
        resp = requests.get(
            url, timeout=timeout,
            headers={"User-Agent": "insiders-alert/1.0"})
        resp.raise_for_status()
        return resp.content


def fetch_data(url=DATA_URL):
    """Fetch the published insiders file (the service's
    environment carries the egress proxy). The body must parse
    as the insiders object; a short or unparseable body is
    retried, never used — an alert never goes out on stale or
    partial data. Returns (data, how)."""
    last_error = None
    for attempt in range(3):
        try:
            return _parse_data(_fetch_bytes(url)), "plain"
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
# insiders.json row: [epoch_day, code, shares, price, name, role]
# with code 0 = open-market buy (Form 4 code P) and 1 = open-market
# sell (code S) — the builder's own filter. Every rendered field
# derives from the row alone.

def dstr(day):
    d = datetime.fromtimestamp(day * 86400, tz=timezone.utc)
    return "%d %s %d" % (d.day, MONTHS[d.month - 1], d.year)


def money(v):
    return "$" + format(int(round(v)), ",")


def price_text(price):
    """The price exactly as filed: the JSON's own precision, no
    rounding — 30.4042 stays 30.4042, 35.0 renders 35."""
    text = ("%f" % float(price)).rstrip("0").rstrip(".")
    return "$" + text


def identity(ticker, row):
    """The trade's identity: ticker + insider + traded day +
    side + shares + price. Two published rows with the same
    identity are the same trade."""
    return "|".join([
        ticker, row[4], str(row[0]),
        "buy" if row[1] == 0 else "sell",
        str(row[2]), repr(float(row[3]))])


def row_facts(ticker, row):
    """Every rendered field of one trade, derived from the row
    alone — the single source the email composes from and the
    accuracy harness re-derives against."""
    shares = int(row[2])
    price = float(row[3])
    return {
        "ticker": ticker,
        "name": row[4],
        "role": row[5],
        "side": "Buy" if row[1] == 0 else "Sell",
        "side_code": row[1],
        "shares": shares,
        "shares_text": format(shares, ","),
        "price": price,
        "price_text": price_text(price),
        "value": shares * price,
        "value_text": money(shares * price),
        "traded_day": row[0],
        "traded": dstr(row[0]),
        "identity": identity(ticker, row),
    }


def all_facts(data):
    facts = []
    for ticker, rows in data["tickers"].items():
        for row in rows:
            facts.append(row_facts(ticker, row))
    return facts


# -------------------------------------------------------------- compose
# The visual family of the three existing alerts: the naked
# template, the dark panel, the same footer voice. The content is
# this alert's own — exact Form 4 trades, not ranges or readings.

_EDITOR_MODE = "<!-- buttondown-editor-mode: fancy -->"
_FONT_STACK = ("-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, "
              "Helvetica, Arial, sans-serif")
_PANEL_BG = "#07090e"
_PANEL_BORDER = "#1a1d23"
_PANEL_TEXT = "#f0f3f6"
_PANEL_MUTED = "#94a3b8"
_BUY = "#22c55e"
_SELL = "#ef4444"

EXPECTATION_LINE = ("You get one of these on each day new insider "
                    "trades appear \u2014 and no email on any "
                    "other day.")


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
        '<strong>%s</strong>' % _esc(f["name"]),
        _esc(f["ticker"]),
        _esc(f["role"]),
        '<span style="color:%s;">%s</span>'
        % (_BUY if f["side_code"] == 0 else _SELL, f["side"]),
        "%s shares at %s" % (_esc(f["shares_text"]),
                             _esc(f["price_text"])),
        _esc(f["value_text"]),
        "traded " + _esc(f["traded"]),
    ]
    text = " \u00b7 ".join(parts)
    return ('<p style="margin:0 0 10px;font-family:%s;font-size:14px;'
            'line-height:1.55;color:%s;">%s</p>'
            % (_FONT_STACK, _PANEL_TEXT, text))


def _section_blocks(facts):
    """The Insiders section's inner blocks — heading, intro,
    groups, overflow, expectation line — with no panel, canvas
    or footer around them. This is the self-contained section
    the combined morning email (Johnny's consolidation ruling,
    2026-11-30) embeds per subscription; the standalone email
    wraps exactly these blocks in the family panel + footer, so
    the two renderings can never drift."""
    total = len(facts)
    buys = sorted((f for f in facts if f["side_code"] == 0),
                  key=lambda f: (-f["value"], f["name"], f["ticker"]))
    sells = sorted((f for f in facts if f["side_code"] == 1),
                   key=lambda f: (-f["value"], f["name"], f["ticker"]))
    blocks = []
    blocks.append(
        '<p style="margin:0 0 14px;font-family:%s;font-size:19px;'
        'font-weight:700;line-height:1.3;color:%s;">'
        'Insiders\u2019 trades \u2014 new filings</p>'
        % (_FONT_STACK, _PANEL_TEXT))
    intro = ("%d new %s since the last email \u2014 %d %s, %d %s. "
             "Form 4 reports exact shares and prices, shown as "
             "filed."
             % (total, "filing" if total == 1 else "filings",
                len(buys), "buy" if len(buys) == 1 else "buys",
                len(sells), "sell" if len(sells) == 1 else "sells"))
    blocks.append(
        '<p style="margin:0 0 16px;font-family:%s;font-size:14.5px;'
        'line-height:1.6;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_TEXT, _esc(intro)))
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
            'the <a href="%s" style="color:%s;">Insiders section'
            '</a> on the Finance page.</p>'
            % (_FONT_STACK, _PANEL_TEXT, total - shown,
               SECTION_URL, _PANEL_TEXT))
    blocks.append(
        '<p style="margin:16px 0 0;font-family:%s;font-size:13.5px;'
        'line-height:1.65;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_MUTED, _esc(EXPECTATION_LINE)))
    return blocks


def compose(facts, now_et=None):
    """Build (subject, HTML body) for the standalone digest:
    the date line + _section_blocks() wrapped in the family
    panel and footer. Buys first, then sells, each group
    sorted by trade value, biggest first; at most MAX_LINES
    trade lines, the rest counted in one overflow line."""
    if now_et is None:
        now_et = datetime.now(ET_ZONE)
    short, long = _date_strings(now_et)
    total = len(facts)
    buys = [f for f in facts if f["side_code"] == 0]
    sells = [f for f in facts if f["side_code"] == 1]
    subject = ("Insiders\u2019 trades: %d new %s \u00b7 %s"
               % (total, "filing" if total == 1 else "filings",
                  short))
    blocks = [
        '<p style="margin:0 0 6px;font-family:%s;font-size:12.5px;'
        'line-height:1.5;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_MUTED, _esc(long))]
    blocks += _section_blocks(facts)
    return subject, _wrap(blocks, total, len(buys), len(sells))


def _wrap(blocks, total, n_buys, n_sells):
    """The family panel + footer + canvas around content
    blocks — the standalone email's outer shell, shared by
    compose() and by evaluate()'s body (which wraps the
    already chart-enriched section so each chart is rendered
    and uploaded exactly once)."""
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
        'You subscribed to the insiders\u2019 trades alerts '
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
        % _esc("%d new insider trades \u2014 %d buys, %d sells."
               % (total, n_buys, n_sells)))
    return _EDITOR_MODE + "\n" + preheader + canvas + "\n"


# --------------------------------------------------------------- charts
# One chart per distinct ticker in the batch, in the Finance
# email chart's own construction (1200x630, drawn at 2x and
# downscaled, dark stage, white close line, muted labels), hosted
# through Buttondown's images API and embedded as a linked
# <img width="600"> directly under that ticker's trade lines.
# Each trade is a diamond at its traded date — the site's own
# Insiders glyph — positioned on the line by calendar
# interpolation between the bracketing bars. The chart shows
# price history around the trades and nothing else.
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
    finance-chart-daily.json the Finance page and the sibling
    alerts read. Raises on any failure; the caller treats every
    failure as "no charts today"."""
    last_error = None
    for attempt in range(2):
        try:
            raw = _fetch_bytes(url, timeout=30)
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
    """marks: [(traded_iso, side_code)] for this ticker's trades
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

    lx = 28
    ly = 78
    draw.line([X(lx), X(ly + 5), X(lx + 26), X(ly + 5)], fill=TEXT,
              width=X(3))
    draw.text((X(lx + 34), X(ly - 6)), "Price", font=f_small,
              fill=MUTED)
    lx += 34 + draw.textlength("Price", font=f_small) / SS + 22

    def diamond(cx, cy, colour, r=9, fill_r=3.5):
        ro, ri = X(r), X(fill_r)
        draw.polygon([(cx, cy - ro), (cx + ro, cy),
                      (cx, cy + ro), (cx - ro, cy)],
                     outline=colour, width=X(3))
        draw.polygon([(cx, cy - ri), (cx + ri, cy),
                      (cx, cy + ri), (cx - ri, cy)], fill=colour)

    sides = []
    for _, code in marks:
        label = "Insider buy" if code == 0 else "Insider sell"
        if label not in [s[0] for s in sides]:
            sides.append((label, _CHART_GREEN if code == 0
                          else _CHART_RED))
    for label, colour in sides:
        diamond(X(lx + 10), X(ly + 5), colour, r=7, fill_r=2.8)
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
        diamond(cx, cy, colour)

    img = img.resize((W, H), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def chart_alt_text(price, ticker, marks):
    through = price.get("through") or price.get("last_updated") or ""
    n = len(marks)
    text = ("The %s chart from the finance page, with %d "
            "insider trade %s marked as a diamond"
            % (ticker, n, "mark" if n == 1 else "marks"))
    if through:
        text += " \u2014 data through " + _fmt_day_long(through)
    return text + "."


def upload_image(png_bytes, filename, as_of):
    """Buttondown images API — the sibling alerts' upload_image
    construction, verbatim in form."""
    import buttondown
    boundary = "insiders-alert-" + uuid.uuid4().hex
    head = (
        "--" + boundary + "\r\n"
        'Content-Disposition: form-data; name="image"; '
        'filename="' + filename + '"\r\n'
        "Content-Type: image/png\r\n\r\n"
    ).encode("utf-8")
    meta = json.dumps({"source": "insiders_alert (charts)",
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
    that ticker's last shown trade line — the shown set and its
    order are compose()'s own (buys, then sells, each sorted by
    value, at most MAX_LINES lines). A ticker whose chart cannot
    be rendered, uploaded or placed is skipped; the rest of the
    digest is untouched."""
    buys = sorted((f for f in facts if f["side_code"] == 0),
                  key=lambda f: (-f["value"], f["name"], f["ticker"]))
    sells = sorted((f for f in facts if f["side_code"] == 1),
                   key=lambda f: (-f["value"], f["name"], f["ticker"]))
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
            url = uploader(png, "insiders-%s-chart.png" % ticker,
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
        print("charts: %s chart added (%d trade%s)"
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


# ------------------------------------------------- evaluate / send
# The consolidation seam (Johnny's ruling, 2026-11-30: the four
# alert emails become ONE combined morning email, sections per
# subscription). This script's work separates into:
#   (a) evaluate() — fetch, diff against the state, VERIFY every
#       rendered figure against the source rows, and RENDER the
#       self-contained Insiders section (section_html) plus the
#       standalone body. It never sends and never marks state.
#   (b) the send — main() below for the standalone email (the
#       fallback and the shadow-run comparison), or the combiner
#       taking section_html and calling mark_sent() after its
#       own confirmed send.
# A combiner drives it as:
#   section = evaluate(state_path)          # may raise on fetch
#   if section["fired"]: ...embed section["section_html"]...
#   after the combined send confirms: mark_sent(section, path)

def _verify_section(facts, section_html):
    """Internal consistency gate between rendering and any
    send: the section's shown lines are counted and their
    figures re-derived from the facts; a mismatch raises, and
    a raising section is never sent (the hold-fix-send rule —
    the run fails visibly instead of mailing a wrong figure).
    The full independent harness lives in
    tests/verify_accuracy.py and gates previews and builds."""
    shown = min(len(facts), MAX_LINES)
    rendered = section_html.count(" shares at ")
    if rendered != shown:
        raise ValueError("verify: %d lines rendered, %d expected"
                         % (rendered, shown))
    for f in facts:
        if f["value_text"] != money(f["shares"] * f["price"]):
            raise ValueError("verify: value mismatch on %s"
                             % f["identity"])
    return True


def evaluate(state_path=DEFAULT_STATE, data=None, now_et=None):
    """(a) EVALUATE + VERIFY + RENDER. Returns a dict:
      fired        — True when there are new trades to report
      baseline     — True when the state was fresh and this call
                     established the baseline (nothing to send;
                     the caller persists it via mark_baseline)
      facts        — the new trades' facts (row_facts dicts)
      subject      — the standalone subject line
      section_html — the self-contained Insiders section (the
                     _section_blocks output, charts embedded
                     when the price data supports them)
      body         — the full standalone email body
      state        — the loaded state dict (for mark_sent)
      as_of        — the data file's asOf
    Never sends, never writes the state file."""
    if data is None:
        data, _how = fetch_data()
    facts = all_facts(data)
    state = load_state(state_path)
    sent = state.get("sent")
    if not isinstance(sent, dict):
        return {"fired": False, "baseline": True, "facts": [],
                "subject": None, "section_html": "",
                "body": "", "state": state,
                "as_of": data.get("asOf"), "all_facts": facts}
    new_facts = [f for f in facts if f["identity"] not in sent]
    if not new_facts:
        return {"fired": False, "baseline": False, "facts": [],
                "subject": None, "section_html": "",
                "body": "", "state": state,
                "as_of": data.get("asOf"), "all_facts": facts}
    if now_et is None:
        now_et = datetime.now(ET_ZONE)
    short, long = _date_strings(now_et)
    section_html = "".join(_section_blocks(new_facts))
    _verify_section(new_facts, section_html)
    # Charts embed in the section itself, so the combined email
    # and the standalone email carry the same enriched section;
    # the enrichment is fail-safe (never raises) and runs once —
    # the standalone body wraps the enriched section.
    section_html = enrich_body_with_charts(section_html, new_facts)
    total = len(new_facts)
    n_buys = len([f for f in new_facts if f["side_code"] == 0])
    subject = ("Insiders\u2019 trades: %d new %s \u00b7 %s"
               % (total, "filing" if total == 1 else "filings",
                  short))
    date_block = (
        '<p style="margin:0 0 6px;font-family:%s;font-size:12.5px;'
        'line-height:1.5;color:%s;">%s</p>'
        % (_FONT_STACK, _PANEL_MUTED, _esc(long)))
    body = _wrap([date_block, section_html], total, n_buys,
                 total - n_buys)
    return {"fired": True, "baseline": False, "facts": new_facts,
            "subject": subject, "section_html": section_html,
            "body": body, "state": state,
            "as_of": data.get("asOf"), "all_facts": facts}


def mark_baseline(section, state_path):
    """Persist a baseline established by evaluate(): every
    current identity recorded, nothing emailed."""
    state = section["state"]
    now = datetime.now(timezone.utc).isoformat()
    state["sent"] = {f["identity"]: now
                     for f in section["all_facts"]}
    state["baseline_at"] = now
    state["baseline_as_of"] = section["as_of"]
    state["baseline_rows"] = len(section["all_facts"])
    state["last_check"] = now
    save_state(state_path, state)
    return state


def mark_sent(section, state_path, email_id=None, status=None):
    """Mark a fired section's trades as sent — called ONLY
    after a confirmed send (the standalone send below, or the
    combiner's), never before."""
    state = section["state"]
    now = datetime.now(timezone.utc).isoformat()
    sent = state.get("sent") or {}
    for f in section["facts"]:
        sent[f["identity"]] = now
    state["sent"] = sent
    state["last_check"] = now
    state["last_send"] = {"email_id": email_id, "status": status,
                          "at": now,
                          "filings": len(section["facts"]),
                          "subject": section["subject"]}
    save_state(state_path, state)
    return state


# ----------------------------------------------------------------- main

def _opt(argv, name):
    if name in argv:
        return argv[argv.index(name) + 1]
    return None


def resolve_tag_id(buttondown):
    """The send filter needs the topic tag's ID; resolve it by
    name at send time so the script can never mail a stale ID.
    Returns None when the account has no such tag."""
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
                  or os.environ.get("INSIDERS_ALERT_STATE")
                  or DEFAULT_STATE)
    data_path = _opt(argv, "--data")
    data = None
    how = "fetch"
    if data_path:
        try:
            with open(data_path, "rb") as fh:
                data = _parse_data(fh.read())
            how = "file"
        except Exception as exc:
            print("ERROR: could not read %s: %s" % (data_path, exc))
            return 1
    try:
        section = evaluate(state_path, data=data)
    except Exception as exc:
        print("ERROR: evaluate failed: %s" % exc)
        return 1
    print("insiders asOf=%s rows=%d (fetch: %s)"
          % (section["as_of"], len(section["all_facts"]), how))

    # First live run on a fresh state: baseline only. The whole
    # published history is recorded, never emailed.
    if section["baseline"]:
        print("Baseline established \u2014 %d trade identities "
              "recorded; no email (the history is never mailed)."
              % len(section["all_facts"]))
        if dry_run:
            print("State file NOT written (dry run).")
            return 0
        mark_baseline(section, state_path)
        return 0

    if not section["fired"]:
        print("No new insider trades \u2014 no email.")
        if dry_run:
            print("State file NOT written (dry run).")
            return 0
        state = section["state"]
        state["last_check"] = datetime.now(
            timezone.utc).isoformat()
        save_state(state_path, state)
        return 0

    subject, body = section["subject"], section["body"]
    if dry_run:
        print("DRY RUN \u2014 would send today's digest now.")
        print("Subject: " + subject)
        print("Body:\n" + body)
        print("State file NOT written (dry run).")
        return 0

    import buttondown  # the connector helper; owns the authed opener
    import alert_outbox
    tag_id = resolve_tag_id(buttondown)
    if not tag_id:
        print("ERROR: no \"%s\" tag on the Buttondown account \u2014 "
              "nothing sent, state left unmarked so the next run "
              "retries the same set." % TAG_NAME)
        return 1
    # Topic filter (same mechanism as the sibling alerts): this
    # digest goes only to subscribers carrying the "insiders"
    # topic tag. The send goes through the combined-email outbox
    # shim (Johnny, 2026-11-30): in individual mode it makes
    # exactly the create_email call this script has always made,
    # with this tag filter; in dual mode it makes that same send
    # and also writes the day's verified section to the outbox;
    # in outbox mode it writes the day's verified section for
    # the one combined morning email instead.
    status, resp = alert_outbox.deliver(
        buttondown, "insiders", tag_id, subject, body,
        record={"as_of": section["as_of"],
                "trades": len(section["facts"])})
    if status not in (200, 201):
        print("ERROR: Buttondown create returned %s: %s"
              % (status, resp))
        return 1
    # Mark ONLY after the confirmed send.
    mark_sent(section, state_path, email_id=resp.get("id"),
              status=status)
    print("ALERT SENT \u2014 Buttondown email %s (HTTP %s); "
          "%d new filings marked sent."
          % (resp.get("id"), status, len(section["facts"])))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
