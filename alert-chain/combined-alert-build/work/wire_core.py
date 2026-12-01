#!/usr/bin/env python3
"""The Wire — presentation core for the combined alerts email.

Parses the verified outbox section payloads (the same payloads the
live combiner consumes: subject / preheader / panel_html / record)
back into facts, then re-renders them as an edited wire brief:
verdict first, the few verified numbers that prove it, trades
grouped and aggregated the way an editor groups them. No figure is
invented: every number printed is either a verbatim string from the
section's own payload or a sum recomputed from the payload's own
per-trade figures (asserted in code). A section whose panel does
not parse is withheld by the caller — never silently dropped,
never guessed at. Paragraphs the parser does not recognize are
carried into the rendering verbatim ("extras"), so a structure
drift in a composer degrades into extra lines, not lost data.
"""
import math
import re
from datetime import date, datetime
from html import escape as _esc
from html import unescape as _unescape

# ---------------------------------------------------------------------
# House constants
# ---------------------------------------------------------------------

FONT_STACK = ("-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, "
              "Helvetica, Arial, sans-serif")
SERIF_STACK = "Georgia, 'Times New Roman', serif"
BG = "#eceae4"
PAPER = "#fffdf7"
TX = "#16181d"
MUT = "#5d6470"
RULE = "#ddd8ca"
LINK = "#16181d"

BITCOIN_PAGE = "https://johnny-oneal.com/bitcoin.html"
FINANCE_CHART = "https://johnny-oneal.com/finance.html#chart"
FINANCE_PAGE = "https://johnny-oneal.com/finance.html"
MANAGE_URL = "https://johnny-oneal.com/alert-preferences.html"

# The Bitcoin page's own power-law corridor, constants verbatim
# from bitcoin.html's chart code:
#   var A = -16.493, N = 5.688, LO = 0.398, HI = 2.512;
#   fv = 10^(A + N*log10(days since the genesis block, Jan 3 2009))
#   floor = fv*LO, ceiling = fv*HI
PL_A, PL_N, PL_LO, PL_HI = -16.493, 5.688, 0.398, 2.512
GENESIS = date(2009, 1, 3)


class WireParseError(ValueError):
    """A section panel did not parse; the caller withholds it."""


# ---------------------------------------------------------------------
# Panel paragraph extraction
# ---------------------------------------------------------------------

_P_RE = re.compile(r"<p\b[^>]*>(.*?)</p>", re.S)
_DETAILS_RE = re.compile(r"<details\b[^>]*>.*?</details>", re.S)
_IMG_RE = re.compile(r'<img\b[^>]*\bsrc="([^"]*)"[^>]*\balt="([^"]*)"')
_HREF_RE = re.compile(r'<a\b[^>]*\bhref="([^"]*)"')
_TAG_RE = re.compile(r"<[^>]+>")
_DATE_LINE_RE = re.compile(
    r"^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), "
    r"(January|February|March|April|May|June|July|August|September|"
    r"October|November|December) \d{1,2}, \d{4}$")


def _text(html_fragment):
    return _unescape(_TAG_RE.sub("", html_fragment)).strip()


def _paragraphs(panel_html):
    """The panel's paragraphs in order, as (text, inner_html).
    <details> blocks (the glossaries) are removed first — they are
    the one element class that never survives into the Wire."""
    body = _DETAILS_RE.sub("", panel_html)
    return [(_text(m.group(1)), m.group(1))
            for m in _P_RE.finditer(body)]


def _money(value):
    return "$" + format(int(value), ",")


def _parse_money(text):
    return int(text.replace("$", "").replace(",", ""))


def _ordinal(n):
    if 10 <= n % 100 <= 20:
        suffix = "th"
    else:
        suffix = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return "%d%s" % (n, suffix)


_NUMBER_WORDS = {2: "twice", 3: "three times", 4: "four times",
                 5: "five times", 6: "six times", 7: "seven times",
                 8: "eight times", 9: "nine times", 10: "ten times",
                 11: "eleven times", 12: "twelve times"}


def _count_phrase(n):
    return _NUMBER_WORDS.get(n, "%d times" % n)


def _join_and(items):
    if len(items) == 1:
        return items[0]
    if len(items) == 2:
        return items[0] + " and " + items[1]
    return ", ".join(items[:-1]) + " and " + items[-1]


_DATE_TAIL = re.compile(r"^[A-Z][a-z]{2} \d{1,2}$")


def subject_head(subject):
    """A section subject's own headline: the text after its first
    ': ', minus a trailing ' · Mon D' date segment. (Same helper
    the live combiner's summary lines use.)"""
    head = subject.split(": ", 1)[1] if ": " in subject else subject
    parts = head.split(" · ")
    if len(parts) > 1 and _DATE_TAIL.match(parts[-1].strip()):
        parts = parts[:-1]
    return " · ".join(parts).strip()


# ---------------------------------------------------------------------
# Bitcoin
# ---------------------------------------------------------------------

_BTC_STATE_RE = re.compile(
    r"^(Day \d+|First day) in the (buy|sell) zone · Score [\d.]+ "
    r"today, [\d.]+ yesterday · Bitcoin \$[\d,]+\.$")


def parse_bitcoin(section):
    facts = {"alert": "bitcoin", "extras": [], "chart": None,
             "readings": None, "chart_link": None}
    for text, inner in _paragraphs(section["panel_html"]):
        img = _IMG_RE.search(inner)
        if img:
            src, alt = img.group(1), _unescape(img.group(2))
            href_m = _HREF_RE.search(inner)
            if alt.startswith("The Bitcoin power-law chart"):
                facts["chart"] = {"src": src, "alt": alt,
                                   "caption": alt}
                facts["chart_link"] = (href_m.group(1) if href_m
                                       else BITCOIN_PAGE +
                                       "#btc-value")
            elif "Power law:" in alt:
                idx = alt.find("Power law:")
                facts["readings"] = alt[idx:].rstrip(".")
            else:
                facts["extras"].append(text or alt)
            continue
        if _DATE_LINE_RE.match(text):
            facts["date_line"] = text
        elif _BTC_STATE_RE.match(text):
            facts["state_line"] = text
        elif text.startswith("You will get one of these"):
            pass  # cadence: the combined closing line carries it
        elif text:
            facts["extras"].append(text)
    if not facts.get("state_line"):
        raise WireParseError("bitcoin: no state line found")
    head = subject_head(section["subject"])  # "Buy zone, day 13"
    facts["head"] = head
    m = re.match(r"^(Day (\d+)|First day) in the (buy|sell) zone",
                 facts["state_line"])
    day = int(m.group(2)) if m.group(2) else 1
    zone = m.group(3)
    facts["zone"], facts["day"] = zone, day
    if day == 1:
        facts["breath"] = "Bitcoin entered the %s zone today" % zone
    else:
        facts["breath"] = ("Bitcoin is in the %s zone for a %s day"
                           % (zone, _ordinal(day)))
    facts["subject_fragment"] = head
    return facts


# ---------------------------------------------------------------------
# Finance (Johnny's indicator)
# ---------------------------------------------------------------------

_FIN_HEAD_RE = re.compile(
    r"^(.+?) \(([A-Z0-9.]+)\) — (Buy|Sell) · "
    r"([A-Z][a-z]{2} \d{1,2}, \d{4})$")
_FIN_METRICS_RE = re.compile(
    r"^Close (\$[\d,]+\.\d{2}) · RSI ([\d.]+) · VIX ([\d.]+) · "
    r"Drawdown (-?[\d.]+%)$")
_FIN_STATUS_RE = re.compile(
    r"^(Day \d+ in the (?:buy|sell) zone|First day in the "
    r"(?:buy|sell) zone) · RSI ([\d.]+) today, ([\d.]+) yesterday · "
    r"([A-Z0-9.]+) (\$[\d,]+\.\d{2})\.$")


def parse_finance(section):
    facts = {"alert": "finance", "extras": [], "signals": [],
             "caveat": None, "chart_link": FINANCE_CHART}
    paras = _paragraphs(section["panel_html"])
    pending = None
    for text, inner in paras:
        head = _FIN_HEAD_RE.match(text)
        metrics = _FIN_METRICS_RE.match(text)
        status = _FIN_STATUS_RE.match(text)
        if head:
            if pending is not None:
                raise WireParseError(
                    "finance: signal head without metrics")
            pending = {"label": head.group(1).lstrip("● ").strip()
                       + " (" + head.group(2) + ")",
                       "ticker": head.group(2),
                       "verdict": head.group(3),
                       "as_of": head.group(4)}
        elif metrics:
            if pending is None:
                raise WireParseError(
                    "finance: metrics without a signal head")
            pending.update({"close": metrics.group(1),
                            "rsi": metrics.group(2),
                            "vix": metrics.group(3),
                            "dd": metrics.group(4)})
            facts["signals"].append(pending)
            pending = None
        elif status:
            facts.setdefault("statuses", []).append({
                "status": status.group(1), "rsi": status.group(2),
                "rsi_yday": status.group(3),
                "ticker": status.group(4), "close": status.group(5)})
        elif text.startswith("See the chart:"):
            href_m = _HREF_RE.search(inner)
            if href_m:
                facts["chart_link"] = href_m.group(1)
        elif text.startswith("You will get one of these"):
            pass  # cadence
        elif text == "A reading of the indicator, not a promise.":
            facts["caveat"] = text
        elif text:
            facts["extras"].append(text)
    if pending is not None or not facts["signals"]:
        raise WireParseError("finance: incomplete signals")
    statuses = facts.pop("statuses", [])
    if len(statuses) != len(facts["signals"]):
        raise WireParseError(
            "finance: %d signals but %d status lines"
            % (len(facts["signals"]), len(statuses)))
    for sig, st in zip(facts["signals"], statuses):
        if (st["ticker"] != sig["ticker"] or st["rsi"] != sig["rsi"]
                or st["close"] != sig["close"]):
            raise WireParseError(
                "finance: status line does not agree with the "
                "signal for %s" % sig["ticker"])
        sig["status"] = st["status"]
        sig["rsi_yday"] = st["rsi_yday"]
    buys = sum(1 for s in facts["signals"] if s["verdict"] == "Buy")
    sells = len(facts["signals"]) - buys
    facts["buys"], facts["sells"] = buys, sells
    vixes = {s["vix"] for s in facts["signals"]}
    facts["vix_shared"] = (vixes.pop() if len(vixes) == 1 else None)
    dates = {s["as_of"] for s in facts["signals"]}
    facts["as_of_shared"] = (dates.pop() if len(dates) == 1
                             else None)
    tickers = [s["ticker"] for s in facts["signals"]]
    if buys and sells:
        frag = "%d indicator signals" % len(tickers)
        breath_frag = ("Johnny's indicator flags %d buys and %d "
                       "sells — %s" % (buys, sells,
                                       _join_and(tickers)))
    elif buys:
        frag = "%d indicator buy%s" % (buys, "" if buys == 1 else "s")
        breath_frag = ("Johnny's indicator flags %d buy%s — %s"
                       % (buys, "" if buys == 1 else "s",
                          _join_and(tickers)))
    else:
        frag = "%d indicator sell%s" % (sells,
                                        "" if sells == 1 else "s")
        breath_frag = ("Johnny's indicator flags %d sell%s — %s"
                       % (sells, "" if sells == 1 else "s",
                          _join_and(tickers)))
    facts["subject_fragment"] = frag
    facts["breath"] = breath_frag
    if buys and not sells:
        facts["head"] = "JOHNNY'S INDICATOR — %d BUY%s" % (
            buys, "" if buys == 1 else "S")
    elif sells and not buys:
        facts["head"] = "JOHNNY'S INDICATOR — %d SELL%s" % (
            sells, "" if sells == 1 else "S")
    else:
        facts["head"] = ("JOHNNY'S INDICATOR — %d BUYS, %d SELLS"
                         % (buys, sells))
    return facts


# ---------------------------------------------------------------------
# Politicians' trades
# ---------------------------------------------------------------------

_POL_SUMMARY_RE = re.compile(
    r"^(\d+) new filings since the last email — (\d+) buys?, "
    r"(\d+) sells?\.")
_POL_TRADE_RE = re.compile(
    r"^(.+?) · ([A-Za-z0-9.]+) · (Buy|Sell) · "
    r"(\$[\d,]+ – \$[\d,]+|Over \$[\d,]+) · "
    r"traded (\d{1,2} [A-Z][a-z]{2} \d{4}) "
    r"· filed (\d{1,2} [A-Z][a-z]{2} \d{4})$")


def _fmt_day(iso_text):
    dt = datetime.strptime(iso_text, "%d %b %Y")
    return dt.strftime("%d %b %Y").lstrip("0"), dt


def parse_politicians(section):
    facts = {"alert": "politicians", "extras": [], "trades": [],
             "clusters": [], "more_line": None}
    for text, inner in _paragraphs(section["panel_html"]):
        summary = _POL_SUMMARY_RE.match(text)
        trade = _POL_TRADE_RE.match(text)
        if _DATE_LINE_RE.match(text):
            facts["date_line"] = text
        elif summary:
            facts["summary"] = text
            facts["count"] = int(summary.group(1))
            facts["buys"] = int(summary.group(2))
            facts["sells"] = int(summary.group(3))
        elif text.startswith("Cluster: "):
            facts["clusters"].append(text)
        elif text in ("Buys", "Sells"):
            pass  # group heads: each trade carries its own side
        elif trade:
            facts["trades"].append({
                "name": trade.group(1), "ticker": trade.group(2),
                "side": trade.group(3), "range": trade.group(4),
                "traded": trade.group(5), "filed": trade.group(6)})
        elif text.startswith("…and ") and " more — " in text:
            facts["more_line"] = text
        elif text.startswith("You get one of these"):
            pass  # cadence
        elif text.startswith("Politicians") and "— new filings" in text:
            pass  # section title: the masthead + head carry it
        elif text:
            facts["extras"].append(text)
    if not facts.get("summary") or not facts["trades"]:
        raise WireParseError("politicians: summary or trades missing")
    shown = len(facts["trades"])
    facts["truncated"] = bool(facts["more_line"]) or \
        shown != facts["count"]
    if facts["buys"] and facts["sells"]:
        frag = "%d congressional filings" % facts["count"]
    elif facts["buys"]:
        frag = "%d congressional buy%s" % (
            facts["buys"], "" if facts["buys"] == 1 else "s")
    else:
        frag = "%d congressional sell%s" % (
            facts["sells"], "" if facts["sells"] == 1 else "s")
    facts["subject_fragment"] = frag
    facts["breath"] = ("Congress filed %s and %s"
                        % (_side_count(facts["buys"], "buy"),
                           _side_count(facts["sells"], "sell")))
    facts["head"] = "POLITICIANS' TRADES"
    return facts


def _side_count(n, noun):
    if n == 0:
        return "no %ss" % noun
    return "%d %s%s" % (n, noun, "" if n == 1 else "s")


# ---------------------------------------------------------------------
# Insiders' trades
# ---------------------------------------------------------------------

_INS_SUMMARY_RE = re.compile(
    r"^(\d+) new filings since the last email — (\d+) buys?, "
    r"(\d+) sells?\.")
_INS_TRADE_RE = re.compile(
    r"^(.+?) · ([A-Za-z0-9.]+) · (.+?) · (Buy|Sell) · "
    r"([\d,]+) shares at (\$[\d.]+) · (\$[\d,]+) · "
    r"traded (\d{1,2} [A-Z][a-z]{2} \d{4})$")
_INS_CHART_ALT_RE = re.compile(
    r"^The ([A-Za-z0-9.]+) chart from the finance page")


def parse_insiders(section):
    facts = {"alert": "insiders", "extras": [], "trades": [],
             "chart_tickers": [], "more_line": None}
    for text, inner in _paragraphs(section["panel_html"]):
        img = _IMG_RE.search(inner)
        if img:
            alt = _unescape(img.group(2))
            m = _INS_CHART_ALT_RE.match(alt)
            if m and m.group(1) not in facts["chart_tickers"]:
                facts["chart_tickers"].append(m.group(1))
            elif text:
                facts["extras"].append(text)
            continue
        summary = _INS_SUMMARY_RE.match(text)
        trade = _INS_TRADE_RE.match(text)
        if _DATE_LINE_RE.match(text):
            facts["date_line"] = text
        elif summary:
            facts["summary"] = text
            facts["count"] = int(summary.group(1))
            facts["buys"] = int(summary.group(2))
            facts["sells"] = int(summary.group(3))
        elif text in ("Buys", "Sells"):
            pass
        elif trade:
            facts["trades"].append({
                "name": trade.group(1), "ticker": trade.group(2),
                "role": trade.group(3), "side": trade.group(4),
                "shares": trade.group(5), "price": trade.group(6),
                "value": trade.group(7), "traded": trade.group(8),
                "value_int": _parse_money(trade.group(7)),
                "shares_int": int(trade.group(5).replace(",", ""))})
        elif text.startswith("…and ") and " more — " in text:
            facts["more_line"] = text
        elif text.startswith("You get one of these"):
            pass
        elif text.startswith("Insiders") and "— new filings" in text:
            pass
        elif text:
            facts["extras"].append(text)
    if not facts.get("summary") or not facts["trades"]:
        raise WireParseError("insiders: summary or trades missing")
    facts["truncated"] = bool(facts["more_line"]) or \
        len(facts["trades"]) != facts["count"]
    facts["total_value"] = sum(t["value_int"] for t in facts["trades"])
    dates = {t["traded"] for t in facts["trades"]}
    facts["uniform_date"] = (dates.pop() if len(dates) == 1
                             else None)
    if facts["buys"] and facts["sells"]:
        frag = "%d insider trades" % facts["count"]
    elif facts["buys"]:
        frag = "%d insider buy%s" % (facts["buys"],
                                     "" if facts["buys"] == 1
                                     else "s")
    else:
        frag = "%d insider sell%s" % (facts["sells"],
                                      "" if facts["sells"] == 1
                                      else "s")
    facts["subject_fragment"] = frag
    breath = ("insiders filed %s and %s"
              % (_side_count(facts["sells"], "sell")
                 if facts["sells"] >= facts["buys"] else
                 _side_count(facts["buys"], "buy"),
                 _side_count(facts["buys"], "buy")
                 if facts["sells"] >= facts["buys"] else
                 _side_count(facts["sells"], "sell")))
    if not facts["truncated"]:
        breath += ", %s in all" % _money(facts["total_value"])
    facts["breath"] = breath
    facts["head"] = "INSIDERS' TRADES"
    return facts


PARSERS = {"bitcoin": parse_bitcoin, "finance": parse_finance,
           "politicians": parse_politicians,
           "insiders": parse_insiders}


def parse_section(section):
    parser = PARSERS.get(section["alert"])
    if parser is None:
        raise WireParseError("no parser for %s" % section["alert"])
    facts = parser(section)
    facts["section"] = section
    return facts


# ---------------------------------------------------------------------
# Subject + one-breath line
# ---------------------------------------------------------------------

def wire_subject(facts_list, date_short):
    """One section keeps its own subject verbatim. Several get a
    verdict-led composite from the sections' own headline strings."""
    if len(facts_list) == 1:
        return facts_list[0]["section"]["subject"]
    lead = facts_list[0]
    if lead["alert"] == "bitcoin":
        lead_text = lead["head"]
    elif lead["alert"] == "finance":
        lead_text = subject_head(lead["section"]["subject"])
    elif lead["alert"] == "politicians":
        lead_text = "%d new filings from Congress" % lead["count"]
    else:
        lead_text = "%d new insider trades" % lead["count"]
    rest = [f["subject_fragment"] for f in facts_list[1:]]
    return "%s — plus %s" % (lead_text, _join_and(rest))


def wire_breath(facts_list):
    parts = [f["breath"] for f in facts_list]
    return "; ".join(parts) + "."


def wire_preheader(facts_list):
    return wire_breath(facts_list)


# ---------------------------------------------------------------------
# Rendering — the Wire's typography (concept B, tightened so the
# one graph fits inside concept B's measured height)
# ---------------------------------------------------------------------

def _row(inner):
    return ('<tr><td style="padding:0;">'
            '<table role="presentation" width="100%%" cellpadding="0" '
            'cellspacing="0" border="0">%s</table></td></tr>' % inner)


def _head(label):
    return ('<tr><td style="padding:14px 26px 0;">'
            '<table role="presentation" width="100%%" cellpadding="0" '
            'cellspacing="0" border="0"><tr><td style="border-top:'
            '2px solid %s;padding-top:7px;font-family:%s;'
            'font-size:12px;letter-spacing:2px;color:%s;">'
            '<strong>%s</strong></td></tr></table></td></tr>'
            % (TX, FONT_STACK, TX, _esc(label)))


def _para(html, size=15, color=TX, pad="5px 26px 0", lh="1.48"):
    return ('<tr><td style="padding:%s;font-family:%s;font-size:%spx;'
            'line-height:%s;color:%s;">%s</td></tr>'
            % (pad, FONT_STACK, size, lh, color, html))


def _extras(facts):
    return "".join(_para(_esc(x)) for x in facts["extras"])


def _a(href, text):
    return ('<a href="%s" style="color:%s;">%s</a>'
            % (_esc(href), LINK, _esc(text)))


def render_bitcoin(facts):
    out = [_head("BITCOIN — " + facts["head"].upper())]
    state = _esc(facts["state_line"])
    # Bold the state line's first clause (formatting only — the
    # words are the panel's own, character for character).
    first, sep, rest = state.partition(" · ")
    out.append(_para("<strong>%s</strong>%s%s" % (first, sep, rest)))
    if facts.get("readings"):
        out.append(_para(_esc(facts["readings"]), size=13.5,
                         color=MUT, lh="1.5"))
    chart = facts.get("chart")
    if chart:
        out.append(
            '<tr><td style="padding:9px 26px 0;">'
            '<a href="%s" style="text-decoration:none;">'
            '<img src="%s" alt="%s" width="600" style="display:block;'
            'width:100%%;max-width:600px;height:auto;border:0;'
            'border-radius:8px;" /></a></td></tr>'
            % (_esc(facts.get("chart_link") or BITCOIN_PAGE),
               _esc(chart["src"]), _esc(chart["alt"])))
        if chart.get("caption"):
            out.append(_para(_esc(chart["caption"]), size=12,
                             color=MUT, pad="4px 26px 0",
                             lh="1.45"))
    out.append(_extras(facts))
    return "".join(out)


def render_finance(facts):
    out = [_head(facts["head"])]
    lines = []
    for s in facts["signals"]:
        line = ("<strong>%s — %s</strong>. Close %s · RSI %s "
                "(was %s) · Drawdown %s"
                % (_esc(s["label"]), _esc(s["verdict"]),
                   _esc(s["close"]), _esc(s["rsi"]),
                   _esc(s["rsi_yday"]), _esc(s["dd"])))
        if facts["vix_shared"] is None:
            line += " · VIX %s" % _esc(s["vix"])
        line += " · %s." % _esc(s["status"])
        if facts["as_of_shared"] is None:
            line += " (as of %s)" % _esc(s["as_of"])
        lines.append(line)
    out.append(_para("<br>".join(lines)))
    closing = []
    if facts["as_of_shared"]:
        closing.append("Signals as of %s" % _esc(facts["as_of_shared"]))
    if facts["vix_shared"] is not None:
        closing.append("VIX %s for all %s"
                       % (_esc(facts["vix_shared"]),
                          "three" if len(facts["signals"]) == 3
                          else str(len(facts["signals"]))))
    if facts.get("caveat"):
        closing.append(_esc(facts["caveat"]))
    closing.append(_a(facts["chart_link"], "See the chart"))
    out.append(_para(" · ".join(closing) + ".", size=13.5, color=MUT,
                     lh="1.5"))
    out.append(_extras(facts))
    return "".join(out)


def _pol_group_lines(trades):
    groups = {}
    order = []
    for t in trades:
        key = (t["name"], t["ticker"], t["side"], t["range"])
        if key not in groups:
            groups[key] = []
            order.append(key)
        groups[key].append(t)
    lines = []
    for key in order:
        name, ticker, side, rng = key
        members = groups[key]
        verb = "bought" if side == "Buy" else "sold"
        if len(members) == 1:
            t = members[0]
            lines.append(
                "<strong>%s</strong> · %s · %s · %s · traded %s · "
                "filed %s" % (_esc(name), _esc(ticker), _esc(side),
                              _esc(rng), _esc(t["traded"]),
                              _esc(t["filed"])))
            continue
        pairs = sorted(members,
                       key=lambda t: datetime.strptime(
                           t["traded"], "%d %b %Y"))
        filed_dates = {t["filed"] for t in pairs}
        if len(filed_dates) == 1:
            traded_list = _join_and([t["traded"] for t in pairs])
            dates = ("traded %s, all filed %s"
                     % (traded_list, pairs[0]["filed"]))
        else:
            dates = "traded " + _join_and(
                ["%s (filed %s)" % (t["traded"], t["filed"])
                 for t in pairs])
        range_phrase = ("%s each, the range as filed" % _esc(rng)
                        if " – " in rng else
                        "%s each, as filed" % _esc(rng))
        lines.append(
            "<strong>%s</strong> %s <strong>%s</strong> %s — %s — %s."
            % (_esc(name), verb, _esc(ticker),
               _count_phrase(len(members)), range_phrase, dates))
    return lines


def render_politicians(facts):
    out = [_head(facts["head"])]
    out.append(_para(_esc(facts["summary"])))
    for cluster in facts["clusters"]:
        out.append(_para(_esc(cluster)))
    out.append(_para("<br>".join(_pol_group_lines(facts["trades"]))))
    if facts.get("more_line"):
        out.append(_para(_esc(facts["more_line"]), size=13.5,
                         color=MUT, lh="1.5"))
    out.append(_extras(facts))
    return "".join(out)


def _ins_groups(trades):
    groups = {}
    order = []
    for t in trades:
        key = (t["name"], t["ticker"], t["role"], t["side"])
        if key not in groups:
            groups[key] = []
            order.append(key)
        groups[key].append(t)
    clusters, singles = [], []
    for key in order:
        members = groups[key]
        total = sum(t["value_int"] for t in members)
        entry = (key, members, total)
        (clusters if len(members) > 1 else singles).append(entry)
    clusters.sort(key=lambda e: -e[2])
    singles.sort(key=lambda e: -e[2])
    return clusters, singles


def render_insiders(facts):
    out = [_head(facts["head"])]
    summary = _esc(facts["summary"])
    if facts.get("uniform_date"):
        summary += " All traded %s." % _esc(facts["uniform_date"])
    out.append(_para(summary, size=13.5, color=MUT, lh="1.5"))
    clusters, singles = _ins_groups(facts["trades"])
    uniform = facts.get("uniform_date")
    blocks = []
    for (name, ticker, role, side), members, _total in clusters:
        shares = sum(t["shares_int"] for t in members)
        value = sum(t["value_int"] for t in members)
        verb = "sells" if side == "Sell" else "buys"
        head_line = ("<strong>%s · %s</strong>, %s — %d %s"
                     % (_esc(ticker), _esc(name), _esc(role),
                        len(members), verb))
        if not facts["truncated"]:
            head_line += ", %s shares, %s in all" % (
                format(shares, ","), _money(value))
        head_line += ":"
        run_items = []
        for t in members:
            item = "%s @ %s = %s" % (t["shares"], t["price"],
                                     t["value"])
            if not uniform:
                item += " (%s)" % t["traded"]
            run_items.append(_esc(item))
        blocks.append(head_line + "<br>" + " · ".join(run_items) +
                      ".")
    for (name, ticker, role, side), members, _total in singles:
        t = members[0]
        verb = "sold" if side == "Sell" else "bought"
        line = ("<strong>%s</strong> — <strong>%s</strong>, %s, %s "
                "%s shares @ %s for %s."
                % (_esc(ticker), _esc(name), _esc(role), verb,
                   t["shares"], t["price"], t["value"]))
        if not uniform:
            line += " Traded %s." % _esc(t["traded"])
        blocks.append(line)
    if blocks:
        out.append(_para("<br>".join(blocks)))
    if facts.get("more_line"):
        out.append(_para(_esc(facts["more_line"]), size=13.5,
                         color=MUT, lh="1.5"))
    if facts["chart_tickers"]:
        tickers = facts["chart_tickers"]
        out.append(_para(
            "The %s chart%s, with each trade marked, %s on the %s."
            % (_esc(_join_and(tickers)),
               "s" if len(tickers) > 1 else "",
               "are" if len(tickers) > 1 else "is",
               _a(FINANCE_PAGE, "Finance page")),
            size=13.5, color=MUT, lh="1.5"))
    out.append(_extras(facts))
    return "".join(out)


RENDERERS = {"bitcoin": render_bitcoin, "finance": render_finance,
             "politicians": render_politicians,
             "insiders": render_insiders}


def render_section(facts):
    return RENDERERS[facts["alert"]](facts)


# ---------------------------------------------------------------------
# Whole-email body
# ---------------------------------------------------------------------

def wire_body(facts_list):
    """(body_html, preheader_text) for the included sections."""
    breath = wire_breath(facts_list)
    date_line = None
    for f in facts_list:
        if f.get("date_line"):
            date_line = f["date_line"]
            break
    rows = []
    rows.append(
        '<tr><td style="padding:18px 26px 0;font-family:%s;'
        'font-size:23px;font-weight:bold;color:%s;">'
        'Johnny\'s Alerts</td></tr>' % (SERIF_STACK, TX))
    if date_line:
        rows.append(
            '<tr><td style="padding:2px 26px 0;font-family:%s;'
            'font-size:12.5px;color:%s;">%s · everything today in '
            'about a minute</td></tr>'
            % (FONT_STACK, MUT, _esc(date_line)))
    rows.append(_para("<strong>Today in one breath:</strong> %s"
                      % _esc(breath), size=16, pad="11px 26px 0",
                      lh="1.5"))
    for f in facts_list:
        rows.append(render_section(f))
    rows.append(
        '<tr><td style="padding:14px 26px 0;">'
        '<table role="presentation" width="100%%" cellpadding="0" '
        'cellspacing="0" border="0"><tr><td style="border-top:1px '
        'solid %s;padding-top:11px;font-family:%s;font-size:13px;'
        'line-height:1.6;color:%s;">New to these? %s lives on the '
        'site — it isn\'t repeated here every day. You get this '
        'email only on days something fires.</td></tr></table>'
        '</td></tr>'
        % (RULE, FONT_STACK, MUT,
           _a(BITCOIN_PAGE, "How to read the indicator")))
    rows.append(
        '<tr><td style="padding:12px 26px 18px;font-family:%s;'
        'font-size:12.5px;line-height:1.6;color:%s;">'
        'You subscribed to alerts at johnny-oneal.com.<br />'
        'Choose which ones you get — Bitcoin, Johnny\'s indicator, '
        'Politicians\' trades, Insiders\' trades: %s.<br />'
        '— Johnny · I send this free to subscribers. '
        'No ads, nothing sold — for the love of the game.<br />'
        '<a href="{{ unsubscribe_url }}" style="color:%s;">'
        'Unsubscribe</a></td></tr>'
        % (FONT_STACK, MUT, _a(MANAGE_URL, "Manage your alerts"),
           MUT))
    paper = ('<table role="presentation" width="100%%" cellpadding="0" '
             'cellspacing="0" border="0" style="max-width:600px;'
             'background:%s;">%s</table>'
             % (PAPER, "".join(rows)))
    canvas = ('<table role="presentation" width="100%%" cellpadding="0" '
              'cellspacing="0" border="0" bgcolor="%s"><tr>'
              '<td align="center" style="background:%s;'
              'padding:18px 8px 22px;">%s</td></tr></table>'
              % (BG, BG, paper))
    pre = ('<div style="display:none;mso-hide:all;visibility:hidden;'
           'max-height:0;overflow:hidden;">%s</div>' % _esc(breath))
    return pre + canvas, breath


# ---------------------------------------------------------------------
# The corridor chart — rendered from the site's published series
# (used only when a bitcoin panel carries no chart of its own)
# ---------------------------------------------------------------------

def corridor(days):
    fv = 10 ** (PL_A + PL_N * math.log10(days))
    return fv, fv * PL_LO, fv * PL_HI


def render_corridor_chart(closes, as_of):
    """closes: [(datetime.date, float)] daily closes; as_of: the
    section's date (a datetime.date) — the series is truncated
    there. Returns (png_bytes, facts) where facts carries the
    plotted endpoint so the caller can verify it against the
    published series."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.ticker import FuncFormatter

    series = [(d, c) for d, c in closes if d <= as_of and c > 0]
    if not series:
        raise WireParseError("chart: no closes on or before %s"
                             % as_of)
    days = [(d - GENESIS).days for d, _ in series]
    prices = [c for _, c in series]
    fv = [corridor(d)[0] for d in days]
    floor = [corridor(d)[1] for d in days]
    ceiling = [corridor(d)[2] for d in days]

    fig, ax = plt.subplots(figsize=(6.0, 1.95), dpi=200)
    fig.patch.set_facecolor("#fffdf7")
    ax.set_facecolor("#fffdf7")
    ax.fill_between(days, floor, ceiling, color="#16181d",
                    alpha=0.07, lw=0)
    ax.plot(days, ceiling, color="#d64541", lw=0.9)
    ax.plot(days, floor, color="#2e9e5b", lw=0.9)
    ax.plot(days, fv, color="#16181d", lw=1.1)
    ax.plot(days, prices, color="#f7931a", lw=1.3)
    ax.plot([days[-1]], [prices[-1]], "o", color="#f7931a",
            ms=4.5, mec="#16181d", mew=0.7)
    ax.annotate("%s · $%s" % (series[-1][0].strftime("%b %-d, %Y"),
                              format(int(round(prices[-1])), ",")),
                xy=(days[-1], prices[-1]),
                xytext=(-6, 10), textcoords="offset points",
                ha="right", fontsize=8, color="#16181d")
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlim(days[0], days[-1] * 1.02)
    ax.set_ylim(0.03, 2_000_000)
    ax.set_yticks([0.1, 10, 1000, 100000, 1000000])
    ax.yaxis.set_major_formatter(FuncFormatter(
        lambda v, _p: {0.1: "$0.10", 10.0: "$10", 1000.0: "$1K",
                       100000.0: "$100K",
                       1000000.0: "$1M"}.get(v, "")))
    year_ticks, year_labels = [], []
    for year in (2012, 2015, 2018, 2021, 2024):
        d = (date(year, 1, 1) - GENESIS).days
        if days[0] <= d <= days[-1]:
            year_ticks.append(d)
            year_labels.append(str(year))
    ax.set_xticks(year_ticks)
    ax.set_xticklabels(year_labels)
    ax.tick_params(labelsize=7.5, colors="#5d6470", length=0)
    for spine in ax.spines.values():
        spine.set_visible(False)
    ax.grid(axis="y", color="#ddd8ca", lw=0.5, alpha=0.8)
    ax.set_axisbelow(True)
    ax.text(0.012, 0.955, "Bitcoin — price vs the power-law corridor",
            transform=ax.transAxes, fontsize=8.5,
            color="#16181d", va="top")
    ax.text(0.012, 0.865,
            "orange: price · black: trend · green: floor · "
            "red: ceiling",
            transform=ax.transAxes, fontsize=7.5, color="#5d6470",
            va="top")
    fig.tight_layout(pad=0.4)
    import io
    buf = io.BytesIO()
    fig.savefig(buf, format="png", facecolor=fig.get_facecolor())
    plt.close(fig)
    last_date, last_close = series[-1]
    _fv, fl, ce = corridor(days[-1])
    pos = ((math.log10(last_close) - math.log10(fl))
           / (math.log10(ce) - math.log10(fl)) * 100)
    return buf.getvalue(), {
        "last_date": last_date.isoformat(), "last_close": last_close,
        "floor": fl, "ceiling": ce, "trend": _fv,
        "pos_pct": pos, "points": len(series)}
