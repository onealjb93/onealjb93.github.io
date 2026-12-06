#!/usr/bin/env python3
"""Treasury lens builder (2026-11-29): builds treasury-lens.json for
the two Bitcoin-treasury names in the chart universe, MSTR and ASST.

Why this exists: study #7 (2026-11-29) graded the production
indicator on the Bitcoin-treasury class and found it is not
validated there — MSTR's only dots come from the -40% stand-in door
(validation median 1y -52%), its PEG legs are computed off Bitcoin
fair-value EPS, and ASST has never produced a dot. Johnny's call:
the class leaves the dot system, and its two charts carry this
valuation lens instead — the shares priced against the Bitcoin
behind them. A lens, not a signal: nothing here buys or sells.

Method (study #7's, productionized):
- every balance-sheet / holdings quantity is a step in force from
  its FILED date, taken as first reported; restatements never used;
- MSTR diluted shares are split-adjusted on the filing-date basis
  (10:1 split effective 2024-08-08), the dilution builder's rule;
- MSTR BTC held comes from its 8-Ks (a holding counts from the day
  it was filed), resolved with study #7's rule;
- MSTR's capital stack (diluted shares, preferred at stated value,
  liquid cash) is rolled forward from the governing 10-Q/10-K steps
  by the weekly capital 8-Ks (items 7.01/8.01), which print an ATM
  table (shares sold per series, preferred at notional face), a
  repurchase table (shares per series) and the USD Reserve / USD
  Cash balances: each post-period week steps the stack at its
  filing date, exactly like a filing step. What the weekly tables
  do not carry stays on its 10-Q steps and says so in the entry's
  stack_note: convertible debt (the harvest scans every 8-K for
  note events and prints candidates to the build log as an audit
  alarm — it never auto-applies a regex-parsed offering amount)
  and the interest / preferred-dividend flows behind the carry.
  Conversions of preferred into common likewise land with the
  next 10-Q; the roll is ATM sales and repurchases only.
- ASST carries a company-reported cross-check when Strive's own
  treasury dashboard (strive.com/api/treasury, the JSON behind
  strive.com/treasury) reports a Bitcoin count materially
  different from the filed figure: the filed count stays the
  record, the dashboard count rides as a labeled, unaudited
  cross-check with the company's own as-of date. Live runs only —
  never in --asof verification runs — and fail-closed: any fetch,
  parse or integrity failure (holdings x price must reproduce
  the published fair value) leaves the field absent.
- MSTR preferred at stated value is parsed from the 10-Q/10-K XBRL
  instance documents — the company-concept API strips the
  per-series dimensional facts and reads 0;
- ASST BTC held is implied: its filings disclose the treasury only
  as a quarterly fair-value line, so units = fair value / the BTC
  close at the period end (study #7 §7);
- prices are this repo's own finance-chart-daily.json closes, built
  earlier in the same workflow run.

Fail-closed, per leg and per name: a leg that cannot be computed
from the filings ships as null with a plain note saying why — never
a fabricated number. A name whose build fails outright keeps its
previous treasury-lens.json entry (the dilution builder's pattern);
a systemic EDGAR failure exits non-zero and the workflow's
continue-on-error keeps the previous file live.

State: the output JSON carries a compact _state block (the last
resolved 8-K holding and the parsed preferred period ends) — the
same incremental-watermark pattern dilution-data.json uses.

Usage: python build_treasury_lens.py [daily.json] [out.json]
       python build_treasury_lens.py --asof YYYY-MM-DD ...
       (--asof evaluates every leg as of that date: facts and
       filings are filtered to filed <= asof, closes to bars <= asof.
       It exists to re-verify study #7's published anchors.)
"""
import bisect
import html as htmlmod
import json
import os
import re
import sys
import time
import urllib.request
from datetime import date, timedelta

UA = {"User-Agent": "Johnny ONeal johnny-website@muse.ai"}
EDGAR = "https://data.sec.gov"
ARCHIVES = "https://www.sec.gov/Archives/edgar/data"

NAMES = {
    "MSTR": {"cik": 1050446, "name": "Strategy",
             "split_date": "2024-08-08", "split_factor": 10.0,
             "has_preferred": True,
             "coherent_period_from": None},
    "ASST": {"cik": 1920406, "name": "Strive",
             "split_date": None, "split_factor": 1.0,
             "has_preferred": True,
             # ASST's diluted-share steps before the 2025-12-31 period
             # sit on the pre-merger / pre-reverse-split scale
             # (872,349,183 tagged for 2025-09-30 vs 43,997,862 for
             # 2025-12-31 — study #7 §7). A trailing-1y sats/share
             # comparison is honest only when both endpoints' steps
             # describe periods on the coherent scale.
             "coherent_period_from": "2025-12-31"},
}

# Bootstrap for the 8-K holdings resolver on the very first run,
# before any _state exists: study #7's verified anchor — 851,305 BTC
# in the weekly 8-K filed 2026-11-23 (snippet-verified against three
# independent anchors in the study). Later runs read _state instead.
HOLDINGS_SEED = {"filed": "2026-11-23",
                 "accession": "0001193125-26-470961", "btc": 851305}

NOTE = {
    "btc_held": "Bitcoin held isn't disclosed in a filing this lens can read yet.",
    "mnav_basic": "Needs Bitcoin held, the share count and both prices from the filings and the daily file.",
    "mnav_enterprise": "Needs debt and preferred totals from the filings; they aren't reported in a form this lens can total yet.",
    "carry": "Needs a full year of interest and preferred dividends from the filings; that record isn't complete yet.",
    "coverage": "Needs a full year of interest and preferred dividends from the filings; that record isn't complete yet.",
    "sats_yoy": "A one-year comparison isn't honest yet on this name's share history.",
    "sats_yoy_asst": "The share count crosses the September 2025 merger and reverse split at two different scales, so a one-year comparison isn't honest yet.",
}


def get_json(url, tries=3):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001 - retried, then raised
            last = e
            time.sleep(1.0 + i)
    raise last


def get_text(url, tries=2):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.0 + i)
    raise last


# ------------------------------------------------------------------
# EDGAR stack steps — study #7 build_stack.py, ported verbatim in
# method (as-first-reported, filed-date steps).
# ------------------------------------------------------------------

def fact_rows(cf, concept, ns="us-gaap"):
    out = []
    units = cf["facts"].get(ns, {}).get(concept, {}).get("units", {})
    for lst in units.values():
        out.extend(lst)
    return out


def instant_steps(cf, concept, asof, ns="us-gaap"):
    """As-first-reported instant facts -> [(filed, end, val)]."""
    best = {}
    for r in fact_rows(cf, concept, ns):
        if "start" in r or r["filed"] > asof:
            continue
        key = r["end"]
        if key not in best or r["filed"] < best[key]["filed"]:
            best[key] = r
    return sorted((r["filed"], r["end"], float(r["val"]))
                  for r in best.values())


def duration_facts(cf, concept, asof, ns="us-gaap"):
    """Duration facts as first reported per (start, end)."""
    best = {}
    for r in fact_rows(cf, concept, ns):
        if "start" not in r or r["filed"] > asof:
            continue
        key = (r["start"], r["end"])
        if key not in best or r["filed"] < best[key]["filed"]:
            best[key] = r
    return [best[k] for k in sorted(best)]


def ttm_from_ytd(cf, concepts, asof):
    """TTM of a YTD-reported cash-flow flow (study #7's construction)."""
    facts = []
    for c in concepts:
        facts += duration_facts(cf, c, asof)
    by_start = {}
    for r in facts:
        by_start.setdefault(r["start"], []).append(r)
    periods = []
    for start, lst in by_start.items():
        for r in lst:
            periods.append((r["end"], r["filed"], float(r["val"]), start))
    periods.sort()
    fy = {}
    for end, filed, val, start in periods:
        span = (date.fromisoformat(end) - date.fromisoformat(start)).days
        if 330 <= span <= 400:
            fy[start] = (end, val)
    out = []
    for end, filed, val, start in periods:
        span = (date.fromisoformat(end) - date.fromisoformat(start)).days
        if 330 <= span <= 400:
            out.append((filed, end, val))
            continue
        prev = prev_start = None
        for (e2, f2, v2, s2) in periods:
            if s2 == start:
                continue
            span2 = (date.fromisoformat(e2) - date.fromisoformat(s2)).days
            if span2 == span and abs((date.fromisoformat(start)
                                      - date.fromisoformat(s2)).days - 365) <= 4:
                prev, prev_start = v2, s2
        if prev is None:
            continue
        fy_prev = fy.get(prev_start)
        if fy_prev is None:
            continue
        out.append((filed, end, fy_prev[1] - prev + val))
    out.sort()
    return out


def era_ttm(steps):
    """Drop pre-treasury-era TTM steps (study #7): without this an old
    $0 step sits 'in force' and poisons the carry leg."""
    return [s for s in steps if s[1] >= "2019-12-31"]


def diluted_steps(cf, cfg, asof):
    """Diluted weighted-average shares per period end (quarterly
    preferred), stepped at filed date, split-adjusted on the
    filing-date basis."""
    facts = duration_facts(
        cf, "WeightedAverageNumberOfDilutedSharesOutstanding", asof)
    per_end = {}
    for r in facts:
        span = (date.fromisoformat(r["end"])
                - date.fromisoformat(r["start"])).days
        if span > 400:
            continue
        cur = per_end.get(r["end"])
        if cur is None or span < cur[0]:
            per_end[r["end"]] = (span, r)
    steps = []
    for end, (span, r) in per_end.items():
        v = float(r["val"])
        if cfg["split_date"] and r["filed"] < cfg["split_date"]:
            v *= cfg["split_factor"]
        steps.append((r["filed"], end, v))
    return sorted(steps)


def debt_steps(cf, asof):
    """Long-term debt: current + noncurrent where both exist, else
    the total, else either part. Returns (steps, basis)."""
    cur = {e: (f, v) for f, e, v in instant_steps(cf, "LongTermDebtCurrent", asof)}
    non = {e: (f, v) for f, e, v in instant_steps(cf, "LongTermDebtNoncurrent", asof)}
    tot = {e: (f, v) for f, e, v in instant_steps(cf, "LongTermDebt", asof)}
    steps = []
    for end in sorted(set(cur) | set(non) | set(tot)):
        if end in cur and end in non:
            steps.append((max(cur[end][0], non[end][0]), end,
                          cur[end][1] + non[end][1]))
        elif end in tot:
            steps.append((tot[end][0], end, tot[end][1]))
        elif end in non:
            steps.append((non[end][0], end, non[end][1]))
        elif end in cur:
            steps.append((cur[end][0], end, cur[end][1]))
    if steps:
        return sorted(steps), "long-term debt as tagged in the filings"
    # Fallback: total liabilities (a company carrying essentially no
    # debt may tag no debt concept at all). The basis is named in the
    # output so the number never masquerades as a debt-only total.
    liab = instant_steps(cf, "Liabilities", asof)
    if liab:
        return liab, "total liabilities (no debt concept is tagged)"
    return [], None


def in_force(steps, day):
    """The step in force on `day`: last step with filed <= day.
    Returns (filed, end, val) or None."""
    out = None
    for s in steps:
        if s[0] <= day:
            out = s
        else:
            break
    return out


# ------------------------------------------------------------------
# MSTR preferred at stated value — XBRL instance parsing (study #7
# build_preferred.py). Parsed period ends are cached in _state so a
# nightly run only parses filings it has not seen.
# ------------------------------------------------------------------

def parse_pref_instance(xml):
    ctxs = {}
    for m in re.finditer(r'(?s)<context id="([^"]+)">(.*?)</context>', xml):
        body = m.group(2)
        inst = re.search(r"<instant>([^<]+)</instant>", body)
        mem = re.findall(r"explicitMember[^>]*>([^<]+)<", body)
        ctxs[m.group(1)] = (inst.group(1) if inst else None,
                            mem[0].split(":")[-1] if mem else None)
    per = {}
    for concept, key in (("PreferredStockSharesIssued", "sh"),
                         ("PreferredStockLiquidationPreference", "lp")):
        pat = re.compile(r"<(?:us-gaap|mstr):" + concept +
                         r"\s+contextRef=\"([^\"]+)\"[^>]*>([\d.\-]+)<")
        for m in pat.finditer(xml):
            instant, member = ctxs.get(m.group(1), (None, None))
            if not instant or not member:
                continue
            per.setdefault((instant, member), {})[key] = float(m.group(2))
    out = {}
    for (instant, member), d in per.items():
        if "sh" not in d:
            continue
        lp = d.get("lp", 100.0)
        o = out.setdefault(instant, 0.0)
        out[instant] = o + d["sh"] * lp
    return out


PREF_MEMBER_TICKER = {"Strife": "STRF", "Stretch": "STRC",
                      "Strike": "STRK", "Stride": "STRD"}


def parse_pref_series(xml):
    """Per-series (shares, liquidation preference) at the latest
    instant in one instance document, keyed by ticker — the
    roll-forward needs each series' own liquidation preference to
    decrement stated value when shares are repurchased."""
    ctxs = {}
    for m in re.finditer(r'(?s)<context id="([^"]+)">(.*?)</context>', xml):
        body = m.group(2)
        inst = re.search(r"<instant>([^<]+)</instant>", body)
        mem = re.findall(r"explicitMember[^>]*>([^<]+)<", body)
        ctxs[m.group(1)] = (inst.group(1) if inst else None,
                            mem[0].split(":")[-1] if mem else None)
    per = {}
    for concept, key in (("PreferredStockSharesIssued", "sh"),
                         ("PreferredStockLiquidationPreference", "lp")):
        pat = re.compile(r"<(?:us-gaap|mstr):" + concept +
                         r"\s+contextRef=\"([^\"]+)\"[^>]*>([\d.\-]+)<")
        for m in pat.finditer(xml):
            instant, member = ctxs.get(m.group(1), (None, None))
            if not instant or not member:
                continue
            per.setdefault((instant, member), {})[key] = float(m.group(2))
    if not per:
        return {}
    latest = max(i for i, _ in per)
    out = {}
    for (instant, member), d in per.items():
        if instant != latest or "sh" not in d:
            continue
        for kw, tic in PREF_MEMBER_TICKER.items():
            if kw in member:
                out[tic] = (d["sh"], d.get("lp", 100.0))
    return out


def pref_steps_mstr(cik, asof, state):
    """[(filed, period_end, stated_value)] from 10-Q/10-K instances
    filed since 2025-02-01 (the study's window — the per-series
    tagging starts there). state['pref_periods'] caches
    {period_end: [filed, stated]}; returns (steps, new_state)."""
    cache = dict(state.get("pref_periods") or {})
    lp_map = dict(state.get("pref_lp") or {})
    subs = get_json(f"{EDGAR}/submissions/CIK{cik:010d}.json")
    time.sleep(0.15)
    recent = subs["filings"]["recent"]
    targets = []
    for i, form in enumerate(recent["form"]):
        if form in ("10-Q", "10-K") and "2025-02-01" <= recent["filingDate"][i] <= asof:
            targets.append((recent["filingDate"][i], recent["accessionNumber"][i]))
    targets.sort()
    known_filed = {v[0] for v in cache.values()}
    for filed, acc in targets:
        if filed in known_filed:
            continue
        acc_nd = acc.replace("-", "")
        base = f"{ARCHIVES}/{cik}/{acc_nd}/"
        try:
            idx = get_json(base + "index.json")
            inst = [it["name"] for it in idx["directory"]["item"]
                    if it["name"].endswith("_htm.xml")]
            if not inst:
                continue
            xml = get_text(base + inst[0])
            parsed = parse_pref_instance(xml)
            series = parse_pref_series(xml)
        except Exception as e:  # noqa: BLE001 - one filing must not kill the run
            print(f"  pref: instance parse failed for {acc}: {e}")
            continue
        time.sleep(0.15)
        for end, stated in parsed.items():
            if end not in cache or filed < cache[end][0]:
                cache[end] = [filed, stated]
        for tic, (_sh, lp) in series.items():
            lp_map[tic] = lp
    steps = sorted((v[0], k, v[1]) for k, v in cache.items())
    return steps, {"pref_periods": cache, "pref_lp": lp_map}


# ------------------------------------------------------------------
# MSTR BTC held — the 8-K resolver (study #7 fetch + resolve).
# ------------------------------------------------------------------

HOLD_PATTERNS = [
    re.compile(r"aggregate bitcoin holdings[^0-9]{0,80}?([\d,]{3,})", re.I),
    re.compile(r"held an aggregate of (?:approximately )?([\d,]+) bitcoins?", re.I),
    re.compile(r"holds an aggregate of (?:approximately )?([\d,]+) bitcoins?", re.I),
    re.compile(r"aggregate of (?:approximately )?([\d,]+) bitcoins?", re.I),
    re.compile(r"total bitcoin holdings[^0-9]{0,30}?([\d,]+)", re.I),
    re.compile(r"holdings of (?:approximately )?([\d,]+) bitcoins?", re.I),
    re.compile(r"holdings to (?:approximately )?([\d,]+) bitcoins?", re.I),
    re.compile(r"\bholds (?:approximately )?([\d,]+) bitcoins?", re.I),
    re.compile(r"total of (?:approximately )?([\d,]+) bitcoins?", re.I),
    re.compile(r"now holds (?:approximately )?([\d,]+) bitcoins?", re.I),
    re.compile(r"bitcoin holdings[^0-9]{0,40}?([\d,]{3,})\s*(?:bitcoin|btc)\b", re.I),
    # 'held approximately N bitcoins' — the study's manual-override
    # phrasing, promoted to a pattern here; the resolver's
    # smallest-candidate->=prev-1000 rule guards it like the rest.
    re.compile(r"held (?:approximately )?([\d,]+) bitcoins?", re.I),
]
AGG_TABLE = re.compile(r"aggregate btc holdings", re.I)
NUM = re.compile(r"[\d,]{3,}")


def strip_tags(raw):
    raw = re.sub(r"(?is)<(script|style).*?</\1>", " ", raw)
    raw = re.sub(r"(?s)<[^>]+>", " ", raw)
    return re.sub(r"\s+", " ", htmlmod.unescape(raw))


def extract_holdings(txt):
    cands = set()
    for m in AGG_TABLE.finditer(txt):
        window = txt[m.start():m.start() + 500]
        nums = []
        for nm in NUM.finditer(window):
            try:
                v = int(nm.group(0).replace(",", ""))
            except ValueError:
                continue
            if 1000 <= v <= 1500000:
                nums.append(v)
        if nums:
            cands.add(max(nums))
    for pat in HOLD_PATTERNS:
        for m in pat.finditer(txt):
            try:
                v = int(m.group(1).replace(",", ""))
            except ValueError:
                continue
            if 1000 <= v <= 1500000:
                cands.add(v)
    return sorted(cands)


def resolve_holdings(cik, asof, state):
    """Scan 8-Ks filed in the 150 days before `asof` (and after the
    state's last resolved filing) and advance the resolved holding
    with study #7's rule: the smallest candidate >= prev - 1000 (the
    tolerance admits the known small sales), else the largest
    candidate, flagged. Returns (holding_dict, new_state)."""
    last = state.get("holdings") or HOLDINGS_SEED
    prev = last["btc"]
    resolved = dict(last)
    floor_date = (date.fromisoformat(asof) - timedelta(days=150)).isoformat()
    subs = get_json(f"{EDGAR}/submissions/CIK{cik:010d}.json")
    time.sleep(0.15)
    recent = subs["filings"]["recent"]
    todo = []
    for i, form in enumerate(recent["form"]):
        fd = recent["filingDate"][i]
        if form in ("8-K", "8-K/A") and floor_date <= fd <= asof \
                and fd >= last["filed"]:
            todo.append((fd, recent["accessionNumber"][i],
                         recent["primaryDocument"][i]))
    todo.sort()
    for fd, acc, primary in todo:
        if acc == resolved.get("accession") and fd == resolved["filed"]:
            continue
        acc_nd = acc.replace("-", "")
        base = f"{ARCHIVES}/{cik}/{acc_nd}/"
        try:
            idx = get_json(base + "index.json")
            names = [it["name"] for it in idx["directory"]["item"]
                     if it["name"].lower().endswith((".htm", ".html", ".txt"))
                     and not it["name"].startswith("R")]
        except Exception:  # noqa: BLE001
            names = [primary]
        docs = [primary] + [n for n in names
                            if n != primary and "99" in n.lower()]
        cands = set()
        for name in docs[:5]:
            try:
                raw = get_text(base + name)
            except Exception:  # noqa: BLE001
                continue
            if len(raw) > 3000000:
                continue
            txt = strip_tags(raw)
            if "itcoin" not in txt:
                continue
            cands.update(extract_holdings(txt))
            time.sleep(0.12)
        if not cands:
            continue
        cands = sorted(cands)
        ok = [c for c in cands if c >= prev - 1000]
        if ok:
            v, flagged = ok[0], False
        else:
            v, flagged = cands[-1], True
        resolved = {"filed": fd, "accession": acc, "btc": v,
                    "flagged": flagged}
        prev = v
        print(f"  holdings: {fd} {acc} -> {v} BTC"
              + (" (FLAGGED: all candidates below floor)" if flagged else ""))
    return resolved, {"holdings": resolved}


# ------------------------------------------------------------------
# MSTR capital events — the weekly capital 8-Ks (items 7.01/8.01)
# print an ATM table (shares sold per series; preferred sold at
# notional face value), a repurchase table (shares per series)
# and the USD Reserve / USD Cash balances as of the Sunday the
# period ends. Parsed events are cached in _state by accession
# (the dilution watermark pattern); a filing with no capital
# tables is cached as null and never re-fetched; a filing whose
# tables are present but malformed is NOT cached, so it is
# retried next run and its events never apply until they parse —
# the roll fails closed, per filing.
# ------------------------------------------------------------------

CAP_SERIES = ("STRF", "STRC", "STRK", "STRD", "MSTR")
DEBT_CANDIDATE = re.compile(
    r"[^.]{0,120}(Convertible Senior Notes|aggregate principal amount"
    r"|notice of redemption|notes offering)[^.]{0,160}\.", re.I)
MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
               "July", "August", "September", "October", "November",
               "December"]


def fmt_day(iso):
    return (f"{MONTH_NAMES[int(iso[5:7]) - 1]} {int(iso[8:10])}, "
            f"{iso[:4]}")


def _html_tables(html_text):
    out = []
    for tm in re.finditer(r"(?is)<table.*?</table>", html_text):
        rows = []
        for rm in re.finditer(r"(?is)<tr.*?</tr>", tm.group(0)):
            cells = []
            for cm in re.finditer(r"(?is)<t[dh][^>]*>(.*?)</t[dh]>",
                                  rm.group(0)):
                cells.append(strip_tags(cm.group(1)).strip())
            if cells:
                rows.append(cells)
        if rows:
            out.append(rows)
    return out


def _cell_num(s):
    s = s.replace("$", "").replace(",", "").strip()
    s = re.sub(r"\(\d+\)$", "", s).strip()
    if s in ("", "-", "—"):
        return 0.0
    try:
        return float(s)
    except ValueError:
        return None


def parse_capital_event(html_text, filed):
    """One filing's capital events, or None when the filing carries
    no capital tables. Raises ValueError when a capital table is
    present but a data row does not parse (the caller then leaves
    the filing uncached and unapplied)."""
    ev = {"filed": filed, "as_of": None, "common_sold": 0.0,
          "common_repurchased": 0.0, "pref_sold_usd": 0.0,
          "pref_repurchased": {}, "usd_total": None}
    found = False
    for rows in _html_tables(html_text):
        flat = " ".join(" ".join(r) for r in rows)
        is_atm = "Shares Sold" in flat and "Available for Issuance" in flat
        is_rep = "Shares Repurchased" in flat
        if not (is_atm or is_rep):
            continue
        for r in rows:
            head = r[0].strip()
            sym = None
            for s in CAP_SERIES:
                if head.startswith(s + " Stock") or head == s:
                    sym = s
                    break
            if not sym:
                continue
            # EDGAR cells interleave empty spacers and bare "$"
            # separator cells; the values are the remaining cells.
            vals = [_cell_num(c) for c in r[1:]
                    if c.strip() not in ("", "$")]
            if any(v is None for v in vals):
                raise ValueError(f"unparsable row for {sym}: {r}")
            if is_atm:
                if len(vals) < 4:
                    raise ValueError(f"short ATM row for {sym}: {r}")
                if sym == "MSTR":
                    ev["common_sold"] += vals[0]
                else:
                    ev["pref_sold_usd"] += vals[1] * 1e6
                found = True
            if is_rep:
                if len(vals) < 2:
                    raise ValueError(
                        f"short repurchase row for {sym}: {r}")
                if sym == "MSTR":
                    ev["common_repurchased"] += vals[0]
                elif vals[0]:
                    ev["pref_repurchased"][sym] = \
                        ev["pref_repurchased"].get(sym, 0.0) + vals[0]
                found = True
    txt = strip_tags(html_text)
    m = re.search(r"balances of the USD Reserve and USD Cash were "
                  r"\$([\d.]+) (billion|million) and "
                  r"\$([\d.]+) (billion|million)", txt)
    if m:
        unit = {"billion": 1e9, "million": 1e6}
        ev["usd_total"] = (float(m.group(1)) * unit[m.group(2)]
                           + float(m.group(3)) * unit[m.group(4)])
        found = True
    m = re.search(r"As of (" + "|".join(MONTH_NAMES) + r") "
                  r"(\d{1,2}), (20\d\d)", txt)
    if m:
        ev["as_of"] = (f"{m.group(3)}-"
                       f"{MONTH_NAMES.index(m.group(1)) + 1:02d}-"
                       f"{int(m.group(2)):02d}")
    if found and ev["as_of"] is None:
        raise ValueError("capital tables without a period as-of date")
    return ev if found else None


def harvest_cap_events(cik, asof, state, window_start):
    """Scan 8-Ks filed in [window_start, asof] for capital events.
    Returns (events, new_state, debt_candidates): events are the
    parsed event dicts with filed <= asof, one per period end (an
    amended filing supersedes the original for its period);
    debt_candidates are text snippets naming possible convertible
    note events, printed by the caller as an audit alarm — the
    roll never applies them."""
    cache = dict(state.get("cap_events") or {})
    subs = get_json(f"{EDGAR}/submissions/CIK{cik:010d}.json")
    time.sleep(0.15)
    recent = subs["filings"]["recent"]
    todo = []
    for i, form in enumerate(recent["form"]):
        fd = recent["filingDate"][i]
        if form in ("8-K", "8-K/A") and window_start <= fd <= asof \
                and recent["accessionNumber"][i] not in cache:
            todo.append((fd, recent["accessionNumber"][i],
                         recent["primaryDocument"][i]))
    todo.sort()
    debt_cands = []
    for fd, acc, primary in todo:
        acc_nd = acc.replace("-", "")
        base = f"{ARCHIVES}/{cik}/{acc_nd}/"
        try:
            idx = get_json(base + "index.json")
            names = [it["name"] for it in idx["directory"]["item"]
                     if it["name"].lower().endswith((".htm", ".html",
                                                     ".txt"))
                     and not it["name"].startswith("R")]
        except Exception:  # noqa: BLE001
            names = [primary]
        docs = [primary] + [n for n in names
                            if n != primary and "99" in n.lower()]
        html_text = ""
        for name in docs[:5]:
            try:
                raw = get_text(base + name)
            except Exception:  # noqa: BLE001
                continue
            if len(raw) > 3000000:
                continue
            html_text += "\n" + raw
            time.sleep(0.12)
        if not html_text:
            continue
        txt = strip_tags(html_text)
        for m in DEBT_CANDIDATE.finditer(txt):
            debt_cands.append((fd, acc, m.group(0).strip()[:240]))
        try:
            ev = parse_capital_event(html_text, fd)
        except ValueError as e:
            print(f"  cap-events: {acc} NOT applied ({e})")
            continue
        cache[acc] = ev
    by_period = {}
    for ev in cache.values():
        if not ev or ev["filed"] > asof:
            continue
        key = ev["as_of"]
        if key not in by_period or ev["filed"] > by_period[key]["filed"]:
            by_period[key] = ev
    return (sorted(by_period.values(), key=lambda e: e["filed"]),
            {"cap_events": cache}, debt_cands)


def roll_steps(base_steps, events, kind, lp_map=None):
    """Step a (filed, end, value) series forward with capital
    events. An event belongs to the base step with the greatest
    period end before the event's own period end; within that
    group the events accumulate (shares, preferred) or set
    (liquid balances) in period order, each emitting a step at
    its filing date. Events at or before the base period are
    already inside the base step and never double-counted."""
    if not events or not base_steps:
        return list(base_steps)
    groups = {}
    for ev in events:
        gov = None
        for s in base_steps:
            if s[1] < ev["as_of"] and (gov is None or s[1] > gov[1]):
                gov = s
        if gov is None:
            continue
        groups.setdefault(gov[1], (gov, []))[1].append(ev)
    out = list(base_steps)
    for _end, (gov, evs) in groups.items():
        running = gov[2]
        for ev in sorted(evs, key=lambda e: e["as_of"]):
            if kind == "shares":
                running += ev["common_sold"] - ev["common_repurchased"]
            elif kind == "pref":
                dec = sum(sh * (lp_map or {}).get(sym, 100.0)
                          for sym, sh
                          in ev["pref_repurchased"].items())
                running += ev["pref_sold_usd"] - dec
            elif kind == "liquid":
                if ev["usd_total"] is None:
                    continue
                running = ev["usd_total"]
            out.append((ev["filed"], ev["as_of"], running))
    return sorted(out)


STRIVE_API = "https://strive.com/api/treasury"


def fetch_strive_report(entry):
    """Strive's own published treasury figures as a cross-check on
    the filed ASST count (the JSON behind strive.com/treasury).
    Fail-closed: returns None on any fetch, parse or integrity
    failure, when the dashboard is not fresher than the filed
    balance, or when the two counts agree within 2% — the line
    exists only while they materially differ."""
    try:
        url = os.environ.get("STRIVE_TREASURY_API", STRIVE_API)
        req = urllib.request.Request(
            url, headers={"User-Agent": "Mozilla/5.0 (compatible; "
                          "treasury-lens cross-check)"})
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.loads(r.read().decode("utf-8"))
        t = data["treasury"]
        held = float(t["btcHoldings"])
        fmv = float(t["bitcoinFairMarketValue"])
        px = float(t["btcPrice"])
        as_of = str(t["asOf"])
        date.fromisoformat(as_of)
        if held <= 0 or fmv <= 0 or px <= 0:
            return None
        if abs(held * px - fmv) / fmv > 0.01:
            print("  ASST cross-check: dashboard figures "
                  "inconsistent; skipped")
            return None
        filed = entry.get("btc_held")
        period_end = entry.get("btc_held_as_of")
        if not filed or not period_end or as_of < period_end:
            return None
        if abs(held / filed - 1.0) <= 0.02:
            return None
        print(f"  ASST cross-check: Strive reports {held:,.0f} BTC "
              f"as of {as_of} vs filed {filed:,.0f}")
        return {"btc": int(round(held)), "as_of": as_of,
                "fmv_usd": int(round(fmv))}
    except Exception as e:  # noqa: BLE001 - fail-closed
        print(f"  ASST cross-check unavailable ({e}); line absent")
        return None


# ------------------------------------------------------------------
# Per-name lens assembly
# ------------------------------------------------------------------

def close_on_or_before(bars, day):
    """bars: [[date, o, h, l, c, v], ...] sorted. Last close <= day."""
    dates = [b[0] for b in bars]
    i = bisect.bisect_right(dates, day) - 1
    if i < 0:
        return None, None
    return bars[i][0], float(bars[i][4])


def lag_year(day):
    y, m, d = int(day[:4]), int(day[5:7]), int(day[8:10])
    try:
        return date(y - 1, m, d).isoformat()
    except ValueError:  # Feb 29
        return date(y - 1, m, 28).isoformat()


def build_name(sym, cfg, daily, asof, state):
    """Returns (entry, state_updates). Raises on systemic failure;
    per-leg gaps are nulls with notes inside the entry."""
    cf = get_json(f"{EDGAR}/api/xbrl/companyfacts/CIK{cfg['cik']:010d}.json")
    time.sleep(0.15)
    series = daily["series"]
    bars = series[sym]["bars"]
    btc_bars = series["BTC"]["bars"]
    close_date, close = close_on_or_before(bars, asof)
    btc_date, btc_close = close_on_or_before(btc_bars, asof)
    if close is None or btc_close is None:
        raise RuntimeError(f"{sym}: no close on or before {asof}")

    shares_steps = diluted_steps(cf, cfg, asof)
    shares_now = in_force(shares_steps, asof)
    debt, debt_basis = debt_steps(cf, asof)
    debt_now = in_force(debt, asof)
    cash_steps = instant_steps(
        cf, "CashAndCashEquivalentsAtCarryingValue", asof)
    afs_steps = instant_steps(
        cf, "AvailableForSaleSecuritiesDebtSecuritiesCurrent", asof)
    cash_now = in_force(cash_steps, asof)
    afs_now = in_force(afs_steps, asof)
    liquid = None
    if cash_now is not None:
        liquid = cash_now[2] + (afs_now[2] if afs_now is not None else 0.0)
    interest = era_ttm(ttm_from_ytd(
        cf, ["InterestPaid", "InterestPaidNet"], asof))
    prefdiv = era_ttm(ttm_from_ytd(cf, ["DividendsPreferredStockCash"], asof))
    interest_now = in_force(interest, asof)
    prefdiv_now = in_force(prefdiv, asof)

    updates = {}
    notes = {}
    bps_steps = None
    held_as_of = None
    stack_note = None
    stack_filed = None
    pref_filed = None
    liquid_filed = None
    if cash_now is not None:
        liquid_filed = max(cash_now[0],
                           afs_now[0] if afs_now else cash_now[0])

    # ---- BTC held + preferred stated value (name-specific) ----
    btc_held = btc_filed = None
    pref_now = None
    if sym == "MSTR":
        resolved, hupd = resolve_holdings(cfg["cik"], asof, state)
        updates.update(hupd)
        steps = [tuple(s) for s in (state.get("holdings_steps") or [])]
        cur = (resolved["filed"], resolved["btc"])
        if not steps or steps[-1][0] < cur[0]:
            steps.append(cur)
        elif steps[-1][0] == cur[0]:
            steps[-1] = cur
        steps = sorted(set(steps))
        updates["holdings_steps"] = [list(s) for s in steps]
        h_now = None
        for f, v in steps:
            if f <= asof:
                h_now = (f, v)
        if h_now:
            btc_filed, btc_held = h_now
        pref_steps, pupd = pref_steps_mstr(cfg["cik"], asof, state)
        updates.update(pupd)
        p = in_force(pref_steps, asof)
        if p is not None:
            pref_now = p[2]
            pref_filed = p[0]

        # ---- capital-stack roll-forward (weekly capital 8-Ks) ----
        # The XBRL steps above are the base, exactly as filed in
        # the governing 10-Q/10-K; the weekly capital updates step
        # shares / preferred / liquid forward from there. Debt and
        # the carry flows stay on their 10-Q steps (see the module
        # docstring); debt candidates are printed as an audit alarm.
        if not os.environ.get("TREASURY_NO_ROLL"):
            gov_ends = [s[1] for s in
                        (shares_now, debt_now, cash_now) if s]
            window_start = (
                date.fromisoformat(max(gov_ends))
                - timedelta(days=10)).isoformat() if gov_ends else asof
            events, ce_state, debt_cands = harvest_cap_events(
                cfg["cik"], asof, state, window_start)
            updates.update(ce_state)
            for fd, acc, snip in debt_cands:
                print(f"  DEBT-CANDIDATE {fd} {acc}: {snip}")
            for e in events:
                if e["filed"] == btc_filed:
                    held_as_of = e["as_of"]
            base_end = max(gov_ends) if gov_ends else None
            rolled = [e for e in events
                      if base_end and e["as_of"] > base_end]
            if rolled:
                lp_map = (updates.get("pref_lp")
                          or state.get("pref_lp") or {})
                shares_steps = roll_steps(shares_steps, rolled,
                                          "shares")
                shares_now = in_force(shares_steps, asof) or shares_now
                pref_steps = roll_steps(pref_steps, rolled, "pref",
                                        lp_map)
                p = in_force(pref_steps, asof)
                if p is not None:
                    pref_now = p[2]
                    pref_filed = p[0]
                if cash_now is not None and liquid is not None:
                    base_liq = [(liquid_filed, cash_now[1], liquid)]
                    lq = in_force(roll_steps(base_liq, rolled,
                                             "liquid"), asof)
                    if lq is not None:
                        liquid = lq[2]
                        liquid_filed = lq[0]
                stack_note = (
                    "Share count, preferred and cash are rolled "
                    "forward from the " + fmt_day(base_end) +
                    " 10-Q by the weekly 8-K capital updates "
                    "through the " + fmt_day(rolled[-1]["filed"]) +
                    " filing; debt and the dividend record remain "
                    "as filed in the 10-Q, and preferred "
                    "conversions land with the next 10-Q.")
            stack_filed = {
                "shares": shares_now[0] if shares_now else None,
                "debt": debt_now[0] if debt_now else None,
                "preferred": pref_filed,
                "liquid": liquid_filed,
            }
        # Filed Bitcoin-per-share step series (2026-12-05) — the
        # treasury dots builder's G3 sell leg reads the accretion
        # state of every day from this series. A step lands on each
        # filed date where the (holdings, diluted shares) pair in
        # force changes; the value is holdings / diluted shares at
        # that step. Built from the same steps this lens prices
        # from — the holdings steps and the (rolled) diluted share
        # steps — so the series is the filings' own, never derived
        # from prices.
        bps_steps = []
        ev = sorted(set([s[0] for s in steps])
                    | set([s[0] for s in shares_steps]))
        last_pair = None
        for d in ev:
            hv = None
            for f, v in steps:
                if f <= d:
                    hv = v
            sh = in_force(shares_steps, d)
            sv = sh[2] if sh is not None else None
            if hv is None or sv is None:
                continue
            pair = (hv, sv)
            if pair != last_pair:
                bps_steps.append([d, hv / sv])
                last_pair = pair
        # lag holdings for the sats/share 1y leg, from the step series
        lag = lag_year(asof)
        h_lag = None
        for f, v in steps:
            if f <= lag:
                h_lag = v
        updates["_h_lag"] = h_lag
    else:  # ASST — implied units from the fair-value steps
        fv = instant_steps(cf, "CryptoAssetFairValueNoncurrent", asof)
        fv += instant_steps(cf, "CryptoAssetFairValue", asof)
        fv = sorted(set(fv))
        unit_steps = []
        for filed, end, val in fv:
            _, pc = close_on_or_before(btc_bars, end)
            if pc:
                unit_steps.append((filed, end, val / pc))
        u_now = None
        for f, e_end, v in unit_steps:
            if f <= asof:
                u_now = (f, e_end, v)
        if u_now:
            btc_filed, held_as_of, btc_held = u_now
        lag = lag_year(asof)
        u_lag = None
        for f, _e_end, v in unit_steps:
            if f <= lag:
                u_lag = v
        updates["_h_lag"] = u_lag
        # ASST preferred: the PreferredStockValue concept family is
        # not tagged for this registrant (study #7 found the same);
        # probe it anyway so a future tagging change is picked up.
        pref_steps = instant_steps(cf, "PreferredStockValue", asof)
        p = in_force(pref_steps, asof)
        if p is not None:
            pref_now = p[2]

    # ---- the legs ----
    entry = {
        "name": cfg["name"], "as_of": close_date, "close": close,
        "btc_close": btc_close, "btc_held": None, "btc_held_filed": None,
        "mnav_basic": None, "mnav_enterprise": None,
        "breakeven_arr_pct": None, "coverage_years": None,
        "sats_per_share_yoy_pct": None, "notes": {},
    }
    if bps_steps is not None:
        entry["bps_steps"] = bps_steps
    shares_val = shares_now[2] if shares_now else None
    if btc_held is not None:
        entry["btc_held"] = (round(btc_held, 2) if sym == "ASST"
                             else int(round(btc_held)))
        entry["btc_held_filed"] = btc_filed
        # The date the held figure describes: for MSTR the Sunday
        # the weekly 8-K reports as of; for ASST the balance-sheet
        # date behind the fair-value line. The strip shows it so a
        # quarter-old count never wears a fresh date.
        entry["btc_held_as_of"] = held_as_of
    else:
        notes["btc_held"] = NOTE["btc_held"]

    nav = btc_held * btc_close if btc_held is not None else None
    mktcap = close * shares_val if shares_val else None
    if nav and mktcap:
        entry["mnav_basic"] = round(mktcap / nav, 4)
    else:
        notes["mnav_basic"] = NOTE["mnav_basic"]

    if nav and mktcap and debt_now is not None and pref_now is not None \
            and liquid is not None:
        ev = mktcap + debt_now[2] + pref_now - liquid
        entry["mnav_enterprise"] = round(ev / nav, 4)
        entry["debt_basis"] = debt_basis
    else:
        notes["mnav_enterprise"] = NOTE["mnav_enterprise"]

    carry = None
    if interest_now is not None and prefdiv_now is not None:
        carry = interest_now[2] + prefdiv_now[2]
    elif interest_now is not None and not cfg["has_preferred"]:
        # No preferred exists, so interest alone is the whole carry.
        # (For a company WITH preferred whose declared dividends are
        # not tagged completely, the carry stays null — an
        # interest-only figure would understate it into a lie.)
        carry = interest_now[2]
    if nav and carry is not None:
        entry["breakeven_arr_pct"] = round(100.0 * carry / nav, 2)
    else:
        notes["breakeven_arr_pct"] = NOTE["carry"]
    if liquid is not None and carry:
        entry["coverage_years"] = round(liquid / carry, 2)
    else:
        notes["coverage_years"] = NOTE["coverage"]

    # sats per diluted share, trailing 1y — with the coherence guard
    h_lag = updates.pop("_h_lag", None)
    lag = lag_year(asof)
    shares_lag = in_force(shares_steps, lag)
    coherent_from = cfg["coherent_period_from"]
    coherent_ok = True
    if coherent_from:
        coherent_ok = bool(
            shares_now and shares_lag
            and shares_now[1] >= coherent_from
            and shares_lag[1] >= coherent_from)
    if btc_held is not None and h_lag and shares_val and shares_lag \
            and coherent_ok:
        sats_now = btc_held * 1e8 / shares_val
        sats_lag = h_lag * 1e8 / shares_lag[2]
        if sats_lag > 0:
            entry["sats_per_share_yoy_pct"] = round(
                100.0 * (sats_now / sats_lag - 1.0), 1)
    if entry["sats_per_share_yoy_pct"] is None:
        notes["sats_per_share_yoy_pct"] = (
            NOTE["sats_yoy_asst"] if coherent_from else NOTE["sats_yoy"])

    if stack_filed is not None:
        entry["stack_filed"] = stack_filed
    if stack_note is not None:
        entry["stack_note"] = stack_note
    entry["notes"] = notes
    return entry, updates


def main():
    argv = sys.argv[1:]
    asof = None
    if "--asof" in argv:
        i = argv.index("--asof")
        asof = argv[i + 1]
        argv = argv[:i] + argv[i + 2:]
    args = argv
    daily_path = args[0] if len(args) > 0 else "finance-chart-daily.json"
    out_path = args[1] if len(args) > 1 else "treasury-lens.json"
    daily = json.load(open(daily_path))
    asof_explicit = asof is not None
    if asof is None:
        asof = daily["through"]
    prev = {}
    state = {}
    try:
        prev = json.load(open(out_path))
        state = prev.get("_state") or {}
    except Exception:  # noqa: BLE001 - first run has no previous file
        prev = {}
    out = {
        "generated_for": asof,
        "source": ("SEC EDGAR filings — 8-K Bitcoin holdings and "
                   "weekly capital updates, 10-Q/10-K facts and XBRL "
                   "instances — with the site's own daily closes "
                   "(finance-chart-daily.json). Point-in-time: a "
                   "figure counts from the day it was filed. ASST's "
                   "company_report, when present, is Strive's own "
                   "dashboard figure (unaudited), shown beside the "
                   "filed count, never instead of it."),
        "names": {},
        "_state": state,
    }
    failures = 0
    for sym, cfg in NAMES.items():
        try:
            entry, updates = build_name(sym, cfg, daily, asof, state)
            out["names"][sym] = entry
            state.update({k: v for k, v in updates.items()
                          if not k.startswith("_")})
            print(f"{sym}: basic={entry['mnav_basic']} "
                  f"ent={entry['mnav_enterprise']} "
                  f"arr={entry['breakeven_arr_pct']} "
                  f"cov={entry['coverage_years']} "
                  f"sats1y={entry['sats_per_share_yoy_pct']}")
        except Exception as e:  # noqa: BLE001 - keep the previous entry
            failures += 1
            print(f"{sym}: BUILD FAILED ({e}); previous entry kept")
            if prev.get("names", {}).get(sym):
                out["names"][sym] = prev["names"][sym]
    # ASST company-reported cross-check: live runs only. An
    # --asof verification run must reproduce the historical record
    # exactly, and today's dashboard is not part of it.
    if not asof_explicit and "ASST" in out["names"]:
        rep = fetch_strive_report(out["names"]["ASST"])
        if rep is not None:
            out["names"]["ASST"]["company_report"] = rep
    out["_state"] = state
    if failures == len(NAMES) and not prev:
        print("systemic failure: no name built and no previous file")
        return 1
    with open(out_path, "w") as fh:
        json.dump(out, fh, indent=1, sort_keys=True)
    print(f"wrote {out_path} for {asof}: "
          f"{len(out['names'])} names, {failures} failures")
    return 0


if __name__ == "__main__":
    sys.exit(main())
