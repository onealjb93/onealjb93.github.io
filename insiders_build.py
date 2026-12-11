#!/usr/bin/env python3
"""Build insiders.json for the Finance chart's Insiders layer —
open-market buys and sells (SEC Form 4 transaction codes P and S
only) by officers, directors and 10% owners of the companies the
page covers, trailing five years.

Source: SEC EDGAR (free, public). Form 4 reports EXACT shares and
prices — the opposite of Congress's statutory ranges — and the
layer says so wherever it shows them.

Discipline, mirroring the politicians pipeline:
- Descriptive User-Agent, polite rate (<= ~8 requests/second).
- Completeness guard: if fewer than 95% of the universe's
  tickers were pulled cleanly, the run FAILS and publishes
  nothing — a truncated pull never ships dressed as complete.
- Reliability accounting: every filing ends in exactly one of
  three counted states — fetched & parsed (its P/S rows, possibly
  zero, are real), fetch-failed, or parse-failed (the fetched
  document was not a parseable ownership XML). The states are
  logged per ticker and totalled in the run summary, so a failed
  fetch can never again masquerade as a filing with no trades.
  If fetch+parse failures exceed 5% of attempted filings, the
  run FAILS and publishes nothing; ten consecutive failures (or
  >50% once 20+ filings are attempted) abort the run at once
  with the dominant reason named. Filings that failed get one
  second-chance retry after the main loop before any of this is
  judged. Transient EDGAR errors (429/5xx, timeouts) are
  retried with backoff inside fetch(); permanent ones (403/404)
  fail immediately and loudly.
- Only non-derivative transactions with code P (open-market
  purchase) or S (open-market sale) count. Grants (A), option
  exercises (M), gifts (G), tax withholding (F) and everything
  else are excluded by the code filter, never by guessing.
- A transaction dated AFTER the build date cannot have
  happened: a filer can type a wrong year on the Form 4 itself
  (Deutsche Telekom's Form 4 filed 2024-05-28, accession
  0001140361-24-027755, carries two sales dated 2028-05-24
  against its own periodOfReport of 2024-05-24). Such rows are
  EXCLUDED and counted, per filing and in the run summary —
  never corrected to a guessed date. The output prune applies
  the same ceiling to carried-forward rows, so a merge run
  cleans a bad row it did not re-pull.
- STRC and SATS are excluded from the universe: they are
  preferred shares of an issuer whose insiders file under the
  common stock's record, so per-ticker attribution would be
  guesswork.

Run: python3 insiders_build.py [--full]
  Default (CI) mode: if insiders.json already exists at OUT,
  pull only the last 60 days of filings and merge (dedupe on the
  full row), then prune trades older than the window. --full
  (or no existing file) pulls the whole trailing five years.
"""
import json
import os
import re
import sys
import time
import requests
import xml.etree.ElementTree as ET
from datetime import date, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
UA = "Johnny ONeal johnny-website@muse.ai"
OUT = os.environ.get("INS_OUT", "insiders.json")
# Locally the price file and caches live under ../raw; in CI the
# checkout's own finance-chart-daily.json is the price file and
# caches sit in the working directory.
RAW = os.path.join(ROOT, "raw") if os.path.isdir(os.path.join(ROOT, "raw")) else "."
CACHE = os.path.join(RAW, "insiders_cache")
WINDOW_DAYS = 1827  # five years, incl. a leap day (Johnny, 2026-12-10:
# the Wire's people charts span five years, so the trade record
# spans five years too — no unmarked territory inside the frame)
MERGE_DAYS = 60
NON_EQUITY = {"SPX", "IXIC", "RUT", "VIX", "TNX", "DOLLAR", "EURO", "GOLD",
              "SILVER", "COPPER", "OIL", "BRENT", "NATGAS", "CORN", "WHEAT",
              "BTC", "STRC", "SATS"}
EPOCH = date(1970, 1, 1)
# EDGAR's ticker files (company_tickers.json and the exchange
# variant) currently assign XOM to CIK 2115436, "ExxonMobil
# Holdings Corp" — a holder that files as an insider — and carry
# no row at all for the issuer, Exxon Mobil Corp, whose feed
# (CIK 34088) holds all of XOM's Form 4s. Hand-verified against
# the issuer's submissions feed 2026-11-28.
CIK_OVERRIDE = {"XOM": (34088, "Exxon Mobil Corp")}

_last = [0.0]
_session = [None]


def _get_session():
    # EDGAR's front door refused the stdlib urllib client from
    # the CI runners (403 on the very first request, Actions run
    # 46058270264, 2026-11-27) even with the declared User-Agent
    # below. The same declared agent sent through requests — the
    # client the politicians builder already uses — is the fix.
    # And the declared agent itself matters: with the old UA
    # ("onealjb93.github.io johnny-website@muse.ai") SEC's edge
    # 403'd EVERY client and header profile — urllib, requests,
    # curl, browser headers — while the identical requests with
    # a person-named UA ("Johnny ONeal johnny-website@muse.ai")
    # return 200 on www.sec.gov, data.sec.gov and Archives
    # (proven 2026-11-27 after run 46084775013 died on the same
    # 403). The blocked token was the github.io domain standing
    # as the declarer's name; keep a person's name there.
    if _session[0] is None:
        s = requests.Session()
        s.headers.update({
            "User-Agent": UA,
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "en-US,en;q=0.9",
        })
        _session[0] = s
    return _session[0]


RETRY_STATUSES = {429, 500, 502, 503, 504}


def fetch(url, binary=False):
    # Polite global pacing: at most ~8 requests/second. Transient
    # failures (429/5xx, timeouts, connection errors) are retried
    # with exponential backoff (2s, 6s, 15s; a Retry-After header
    # is honored up to 30s) for up to 4 attempts total. Permanent
    # failures (403, 404, other 4xx) raise at once: retrying them
    # cannot help, and the run should hear about them immediately.
    s = _get_session()
    for attempt in range(4):
        wait = _last[0] + 0.13 - time.time()
        if wait > 0:
            time.sleep(wait)
        try:
            r = s.get(url, timeout=30)
        except Exception:
            _last[0] = time.time()
            if attempt == 3:
                raise
            time.sleep(2.0 * (3 ** attempt))
            continue
        _last[0] = time.time()
        if r.status_code in RETRY_STATUSES and attempt < 3:
            delay = 2.0 * (3 ** attempt)
            try:
                ra = float(r.headers.get("Retry-After") or 0)
            except (TypeError, ValueError):
                ra = 0
            if ra > 0:
                delay = min(ra, 30.0)
            time.sleep(delay)
            continue
        r.raise_for_status()
        data = r.content
        return data if binary else data.decode("utf-8", "replace")


def epoch_day(iso):
    y, m, d = (int(x) for x in iso.split("-"))
    return (date(y, m, d) - EPOCH).days


def universe():
    src = os.path.join(RAW, "board_prices.json")
    if not os.path.exists(src):
        src = "finance-chart-daily.json"
    bp = json.load(open(src))
    return sorted(k for k in bp["series"].keys() if k not in NON_EQUITY)


def cik_map(tickers):
    path = os.path.join(RAW, "company_tickers.json")
    if not os.path.exists(path):
        raw = fetch("https://www.sec.gov/files/company_tickers.json")
        with open(path, "w") as f:
            f.write(raw)
    data = json.load(open(path))
    by_ticker = {}
    for row in data.values():
        by_ticker[row["ticker"]] = (int(row["cik_str"]), row["title"])
    for t, v in CIK_OVERRIDE.items():
        by_ticker[t] = v
    missing = [t for t in tickers if t not in by_ticker]
    return by_ticker, missing


def filing_list(cik, since_iso):
    """(accession, primary_doc, filed_iso) for Form 4s filed on or
    after since_iso, walking EDGAR's history shards if the recent
    list does not reach back far enough."""
    out = []

    def take(forms, dates, accs, docs):
        stop = True
        for f, d, a, doc in zip(forms, dates, accs, docs):
            if f == "4" and d >= since_iso:
                # EDGAR's submissions feed names the STYLESHEET
                # rendering (e.g. "xslF345X06/form4.xml") as the
                # primary document for Form 4s. That URL serves a
                # formatted HTML page, not the ownership XML, and
                # parsing it silently yields zero rows — the
                # 2026-11-28 CI failure (110/110 tickers covered,
                # 0 rows, guard withheld the file). The raw XML
                # sits at the same path minus the xsl prefix.
                doc = re.sub(r"^xsl[^/]*/", "", doc)
                out.append((a, doc, d))
            if d >= since_iso:
                stop = False
        return stop

    sub = json.loads(fetch("https://data.sec.gov/submissions/CIK%010d.json" % cik))
    recent = sub["filings"]["recent"]
    stop = take(recent["form"], recent["filingDate"], recent["accessionNumber"], recent["primaryDocument"])
    shards = sub["filings"].get("files") or []
    n = 0
    while not stop and n < len(shards) and n < 24:
        shard = json.loads(fetch("https://data.sec.gov/submissions/" + shards[n]["name"]))
        stop = take(shard["form"], shard["filingDate"], shard["accessionNumber"], shard["primaryDocument"])
        n += 1
    return out


def text_of(node, path):
    el = node.find(path) if node is not None else None
    if el is None:
        return None
    v = el.find("value")
    if v is not None and v.text:
        return v.text.strip()
    return el.text.strip() if el.text else None


def parse_form4(xml_text, win_start_iso, today_iso=None, excluded=None):
    """Rows: [tradedDayNum, side, shares, price, name, role] for
    non-derivative P/S transactions inside the window.

    A transaction dated after today_iso (default: the real
    today) is a filer-entered date error on the Form 4 itself —
    the transaction cannot have happened yet. It is excluded,
    never corrected to a guessed date; when the caller passes
    a list as `excluded`, each such date is appended to it so
    the exclusion is counted and named in the run's log.

    Returns None when the document is not a parseable ownership
    XML at all — a fetch/parse FAILURE, counted separately by
    the caller. A valid Form 4 with no qualifying transactions
    returns [], which is a genuine zero and must never be
    conflated with None (the 2026-11-28 silent-zero failure was
    exactly that conflation: EDGAR's stylesheet HTML parsed to
    [] for every filing in the run)."""
    i = xml_text.find("<ownershipDocument")
    if i < 0:
        return None
    try:
        root = ET.fromstring(xml_text[i:])
    except ET.ParseError:
        return None
    owner = root.find("reportingOwner")
    name = text_of(owner, "reportingOwnerId/rptOwnerName") or ""
    rel = owner.find("reportingOwnerRelationship") if owner is not None else None

    def flag(tag):
        t = text_of(rel, tag)
        return t in ("1", "true")

    if rel is not None and flag("isOfficer"):
        role = text_of(rel, "officerTitle") or "Officer"
    elif rel is not None and flag("isDirector"):
        role = "Director"
    elif rel is not None and flag("isTenPercentOwner"):
        role = "10% owner"
    else:
        role = "Insider"
    name = " ".join(w.title() if w.isupper() else w for w in name.split())
    rows = []
    table = root.find("nonDerivativeTable")
    if table is None:
        return []
    for txn in table.findall("nonDerivativeTransaction"):
        code = text_of(txn, "transactionCoding/transactionCode")
        if code not in ("P", "S"):
            continue
        diso = text_of(txn, "transactionDate")
        if not diso or diso < win_start_iso:
            continue
        if diso > (today_iso or date.today().isoformat()):
            # Dated after the build day: a filer-entered error
            # on the Form 4 itself. Excluded and counted via
            # the caller's list — never corrected by guessing.
            if excluded is not None:
                excluded.append(diso)
            continue
        try:
            shares = float(text_of(txn, "transactionAmounts/transactionShares/value"))
            price = float(text_of(txn, "transactionAmounts/transactionPricePerShare/value"))
        except (TypeError, ValueError):
            continue
        rows.append([epoch_day(diso), 0 if code == "P" else 1,
                     int(shares) if shares == int(shares) else shares,
                     round(price, 4), name, role])
    return rows


def main():
    full = "--full" in sys.argv
    today = date.today()
    win_start = today - timedelta(days=WINDOW_DAYS)
    win_iso = win_start.isoformat()
    existing = None
    if os.path.exists(OUT) and not full:
        try:
            existing = json.load(open(OUT))
        except Exception:
            existing = None
    pull_since = win_iso if (full or not existing) else (today - timedelta(days=MERGE_DAYS)).isoformat()
    tickers = universe()
    by_ticker, missing = cik_map(tickers)
    if missing:
        print("[insiders] no CIK for: %s" % ", ".join(missing), flush=True)
    os.makedirs(CACHE, exist_ok=True)
    data = {}
    if existing:
        data = {t: [list(r) for r in rows] for t, rows in existing.get("tickers", {}).items()}
    print("[insiders] mode: %s, pulling filings since %s, window from %s"
          % ("full" if (full or not existing) else "merge", pull_since, win_iso), flush=True)
    failed = []
    total_new = 0
    # Per-filing accounting: every filing attempted ends as
    # exactly one of ok (fetched & parsed — its rows, possibly
    # zero, are genuine), fetch_fail, or parse_fail. The counters
    # are what the publish gate judges; a failure can never again
    # hide inside a zero-row count.
    stats = {"ok": 0, "fetch_fail": 0, "parse_fail": 0}
    future_excl = [0]  # transactions excluded for a future date
    reasons = {}
    retry_queue = []  # (ticker, cik, accession, doc, kind) that failed pass 1
    consec_fail = [0]

    def note_reason(kind, reason):
        key = (kind, reason)
        reasons[key] = reasons.get(key, 0) + 1

    def dominant_reason():
        if not reasons:
            return "none"
        (kind, reason), n = max(reasons.items(), key=lambda kv: kv[1])
        return "%s x%d: %s" % (kind, n, reason)

    def fail_fast_check():
        attempted = stats["ok"] + stats["fetch_fail"] + stats["parse_fail"]
        bad = stats["fetch_fail"] + stats["parse_fail"]
        if consec_fail[0] >= 10 or (attempted >= 20 and bad > 0.5 * attempted):
            print("[insiders] FAIL FAST: %d of %d filings attempted have failed "
                  "(%d fetch, %d parse) — dominant reason: %s. Aborting; "
                  "publishing nothing." % (bad, attempted, stats["fetch_fail"],
                                           stats["parse_fail"], dominant_reason()), flush=True)
            sys.exit(1)

    def absorb(t, rows):
        nonlocal total_new
        if not rows:
            return
        if t in data:
            seen = {tuple(r) for r in data[t]}
            for r in rows:
                if tuple(r) not in seen:
                    data[t].append(r)
                    total_new += 1
        else:
            data[t] = list(rows)
            total_new += len(rows)

    def pull_filing(t, cik, acc, doc):
        """One filing, fully accounted. Returns (kind, rows):
        ("ok", rows) / ("fetch_fail", None) / ("parse_fail", None)."""
        nodash = acc.replace("-", "")
        cpath = os.path.join(CACHE, nodash + ".xml")
        try:
            if os.path.exists(cpath):
                xml_text = open(cpath, encoding="utf-8", errors="replace").read()
            else:
                xml_text = fetch("https://www.sec.gov/Archives/edgar/data/%d/%s/%s" % (cik, nodash, doc))
                with open(cpath, "w", encoding="utf-8") as f:
                    f.write(xml_text)
        except Exception as e:
            reason = "%s: %s" % (type(e).__name__, e)
            print("[insiders] %s %s fetch failed: %s" % (t, acc, reason), flush=True)
            note_reason("fetch", reason)
            return "fetch_fail", None
        excl = []
        rows = parse_form4(xml_text, win_iso, today.isoformat(), excl)
        if excl:
            future_excl[0] += len(excl)
            print("[insiders] %s %s: excluded %d transaction(s) dated "
                  "%s — after the build date %s (a filer-entered date "
                  "error on the Form 4 itself; excluded, not corrected)"
                  % (t, acc, len(excl), ", ".join(sorted(set(excl))),
                     today.isoformat()), flush=True)
        if rows is None:
            reason = "document is not a parseable ownership XML (first bytes: %r)" % xml_text[:60]
            print("[insiders] %s %s parse failed: %s" % (t, acc, reason), flush=True)
            note_reason("parse", reason)
            return "parse_fail", None
        return "ok", rows

    for t in tickers:
        if t not in by_ticker:
            failed.append(t)
            continue
        cik, _title = by_ticker[t]
        try:
            filings = filing_list(cik, pull_since)
        except Exception as e:
            print("[insiders] %s filing list failed: %s" % (t, e), flush=True)
            failed.append(t)
            continue
        got = []
        t_bad = 0
        for acc, doc, _filed in filings:
            kind, rows = pull_filing(t, cik, acc, doc)
            if kind == "ok":
                stats["ok"] += 1
                consec_fail[0] = 0
                got.extend(rows)
            else:
                stats[kind] += 1
                t_bad += 1
                consec_fail[0] += 1
                retry_queue.append((t, cik, acc, doc, kind))
                fail_fast_check()
        if filings and t_bad == len(filings) and len(filings) >= 3:
            # Every filing for this ticker failed: it was NOT
            # covered, whatever the filing list said.
            failed.append(t)
            print("[insiders] %s: all %d filings failed — ticker counted as NOT covered" % (t, len(filings)), flush=True)
        absorb(t, got)
        print("[insiders] %s: %d filings, %d P/S rows, %d failed (total %d)"
              % (t, len(filings), len(got), t_bad, total_new), flush=True)
    if retry_queue:
        print("[insiders] second-chance pass: retrying %d failed filings" % len(retry_queue), flush=True)
        recovered = 0
        for t, cik, acc, doc, kind0 in retry_queue:
            kind, rows = pull_filing(t, cik, acc, doc)
            if kind == "ok":
                stats[kind0] -= 1
                stats["ok"] += 1
                recovered += 1
                absorb(t, rows)
        print("[insiders] second-chance pass: recovered %d of %d" % (recovered, len(retry_queue)), flush=True)
    # prune to the window and sort — the window has a ceiling
    # as well as a floor: a carried-forward row dated after
    # today came from a future-dated source filing and is
    # dropped here too (counted), so a merge run cleans a bad
    # row even when it did not re-pull the filing behind it.
    floor = epoch_day(win_iso)
    ceiling = epoch_day(today.isoformat())
    out_tickers = {}
    n_rows = 0
    n_pruned_future = 0
    for t, rows in data.items():
        n_pruned_future += sum(1 for r in rows if r[0] > ceiling)
        rows = sorted({tuple(r) for r in rows if floor <= r[0] <= ceiling})
        if rows:
            out_tickers[t] = [list(r) for r in rows]
            n_rows += len(rows)
    if future_excl[0] or n_pruned_future:
        print("[insiders] future-dated transactions excluded: %d at "
              "parse, %d carried row(s) pruned at output — the source "
              "filings carry the wrong date; excluded, not corrected"
              % (future_excl[0], n_pruned_future), flush=True)
    covered = len(tickers) - len(failed)
    attempted = stats["ok"] + stats["fetch_fail"] + stats["parse_fail"]
    bad = stats["fetch_fail"] + stats["parse_fail"]
    print("[insiders] covered %d/%d tickers, %d rows" % (covered, len(tickers), n_rows), flush=True)
    print("[insiders] filings attempted %d: %d fetched & parsed, %d fetch-failed, %d parse-failed"
          % (attempted, stats["ok"], stats["fetch_fail"], stats["parse_fail"]), flush=True)
    if covered < 0.95 * len(tickers):
        print("[insiders] FAIL: coverage below 95% — publishing nothing", flush=True)
        sys.exit(1)
    if attempted and bad > 0.05 * attempted:
        # The fresh pull itself is not trustworthy: too much of
        # it never arrived. In merge mode this is the guard that
        # stops a broken run from re-stamping carried-forward
        # rows with a fresh asOf.
        print("[insiders] FAIL: %d of %d filings failed to fetch/parse (%.1f%% > 5%%) "
              "— dominant reason: %s. Publishing nothing."
              % (bad, attempted, 100.0 * bad / attempted, dominant_reason()), flush=True)
        sys.exit(1)
    if n_rows == 0:
        print("[insiders] FAIL: zero rows — publishing nothing", flush=True)
        sys.exit(1)
    out = {
        "asOf": today.isoformat(),
        "windowFrom": win_iso,
        "counts": {"tickers": covered, "rows": n_rows},
        "method": ("Open-market purchases (code P) and sales (code S) by officers, directors and 10% owners, "
                   "from SEC Form 4 filings — exact shares and prices as filed. Grants, option exercises, "
                   "gifts and tax withholding are not open-market trades and are excluded."),
        "tickers": out_tickers,
    }
    with open(OUT, "w") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    print("[insiders] wrote %s — %d rows across %d tickers, %.0f KB" % (OUT, n_rows, len(out_tickers), os.path.getsize(OUT) / 1024.0), flush=True)


if __name__ == "__main__":
    main()
