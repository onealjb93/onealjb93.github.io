"""Build politicians-trades.json for the Politicians' Trades section
of finance.html — every buy and sell disclosed by a member of the
United States Congress under the STOCK Act, newest filings first.

Sources (all free, all public records):
- ZipLime/congress-trading (Hugging Face, rebuilt on a schedule from
  the primary documents): the House and Senate periodic transaction
  reports (PTRs), parsed transaction by transaction, each row linked
  to its official document — House Clerk PDFs for the House,
  efdsearch.senate.gov for the Senate. This is the primary feed for
  both chambers. (The older Senate Stock Watcher mirror stopped
  updating in December 2020 and its S3 bucket no longer answers, so
  it cannot be the source of a "latest trades" section; the House
  Stock Watcher mirror below still can, and is kept as the House
  cross-check and fallback.)
- House Stock Watcher (TattooedHead mirror of the official House
  Clerk disclosures): cross-check on House freshness, and the
  fallback House feed if the primary ever falls behind it.
- unitedstates/congress-legislators: committee assignments for
  current members (context that makes a trade readable), and party /
  state for fallback rows.
- finance-chart-daily.json (this repo, the page's own price file):
  the ONLY prices used for performance figures. A ticker the page
  does not carry gets trade data only — never an outside price,
  never an invented number.

Honesty rules:
- Amounts are the statutory disclosure RANGES, carried as the range's
  own low and high ends. The midpoint of a range is used ONLY inside
  labelled estimates (leaderboard volume, performance weighting,
  the analytics strip) and is never shown as a trade's amount.
- Performance for a disclosed buy is the underlying stock's return
  from the trade date to the latest close in the page's price file,
  weighted by range midpoint across the member's covered buys. Buys
  the price file does not cover are counted and reported as
  uncovered, never silently dropped from the methodology.
- Completeness guard: if either chamber's primary feed is missing,
  unparseable, or its newest filing is more than 21 days old, the
  run FAILS and the previous politicians-trades.json is left
  untouched — stale trades are never published dressed as fresh.
  The same if the combined five-year row count falls below
  3,000 (a truncation tripwire, far below the real count).
- Continuity guard (2026-11-29): the mirror parses only text-layer
  PDFs, so PTRs filed on paper (scanned, image-only) were silently
  absent — 52 House documents and 12 Senate documents in the
  trailing window at discovery, including 9 of one member's 12
  PTRs; the upstream's own docs park scans in an OCR queue that has
  never been run. Missing data is wrong data, so politicians_direct
  now enumerates the official indexes (House Clerk FD index; Senate
  eFD) on every run, parses any indexed document the mirror lacks
  from the official source itself, and this builder reconciles
  every indexed document in the window before writing: each must be
  accounted for by served rows, by the standing exclusions with
  counts, by a dedupe twin that is itself accounted, or by an
  accounted superseding document. Any unexplained document FAILS
  the run and nothing is published.
- Source-outage fallback (2026-12-15): the guard above made one
  chamber's official index a single point of failure for BOTH
  chambers — Senate eFD refusing the builders (403, in waves)
  killed every run for days, the file went stale, and a Wire
  edition closed unsent, even though the primary mirror's data
  was loaded and fresh. The guard now degrades PER CHAMBER: if a
  chamber's official index cannot be enumerated, or its
  official-source supplement fails, that chamber publishes from
  the primary mirror alone, the build log and the file's own
  sources text say so in plain words, and a top-level
  "reconciliation" field records the state. Reconciliation is
  automatic catch-up, not lost ground: the supplement works from
  the index rather than a since-date, so the next run where the
  index answers reads whatever the mirror lacked. The freshness
  guards are NOT relaxed — a chamber whose primary feed is
  missing or more than 21 days stale still fails the run.
- Shrink guard (2026-12-06): the window is anchored to the newest
  filing, so a jump in the newest filing date used to slide the
  window start forward by the same jump and silently eject every
  filing at the trailing edge — on 2026-12-05 the newest filing
  moved 2026-12-01 -> 2026-12-03, the window start moved
  2025-12-01 -> 2025-12-03, and 22 rows filed 2025-12-01/02
  (5 documents, incl. the only in-window row of one member) left
  the file while only 11 newer rows entered: 5,254 -> 5,243 rows,
  108 -> 107 members, published because the only count guard was
  the 3,000-row tripwire. Two-part fix: (1) the window start is
  anchored to the first of the month twelve months before the
  newest filing's month, so a jump of a few days in the newest
  filing date cannot eject edge filings at all; (2) the builder
  reads the previously published file before building: the window
  start never advances past the previous file's window start, and
  a finished file whose row or member count falls below the
  previously published file FAILS the run and is never written.
  A deliberate contraction is a re-baseline decision, never a
  side effect of a refresh. (The first heal run after this guard
  landed, 47653771208, proved why part (1) is needed: with only
  the previous-file ratchet, the run read the already-shrunken
  file as its floor and faithfully reproduced 5,243/107.)
- Superseded filings (amendments replace originals) are excluded;
  exchanges and non-stock assets are excluded and counted in the log.

Run locally with POL_SRC_DIR set to a directory holding
house_ziplime.parquet, senate_ziplime.parquet, house_gh.json,
committee-membership-current.json, committees-current.json and
board_prices.json; otherwise everything is downloaded and the price
file is read from ./finance-chart-daily.json (the repo checkout).
"""

import json
import math
import os
import re
import sys
from bisect import bisect_left
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone

import politicians_direct as direct

HF_HOUSE = "https://huggingface.co/datasets/ZipLime/congress-trading/resolve/main/data/trades/trades-house.parquet"
HF_SENATE = "https://huggingface.co/datasets/ZipLime/congress-trading/resolve/main/data/trades/trades-senate.parquet"
TH_HOUSE = "https://raw.githubusercontent.com/TattooedHead/house-stock-watcher-data/main/data/all_transactions.json"
LEGIS_MEMBERSHIP = "https://unitedstates.github.io/congress-legislators/committee-membership-current.json"
LEGIS_COMMITTEES = "https://unitedstates.github.io/congress-legislators/committees-current.json"
LEGIS_CURRENT = "https://unitedstates.github.io/congress-legislators/legislators-current.json"
LEGIS_HISTORICAL = "https://unitedstates.github.io/congress-legislators/legislators-historical.json"

EPOCH = date(1970, 1, 1)
STALE_DAYS = 21
MIN_ROWS = 3000
OUT = os.environ.get("POL_OUT", "politicians-trades.json")

# --- committee-context tags (2026-11-27) --------------------------------
# A trade is tagged when a committee the member sits on oversees
# the sector the traded stock belongs to. Jurisdiction is CONTEXT
# — it says what a committee's remit covers, nothing about any
# member's conduct — and the maps below are deliberately
# conservative: only jurisdictions that are clear on their face
# are listed. Appropriations is excluded on purpose: it funds
# everything, so a match there would mean nothing. Matching uses
# the PARENT committee only (the part of the dataset's label
# before " — "), so an Appropriations subcommittee named
# "Defense" or "Financial Services and General Government" can
# never produce a tag.
# (parent-name suffix, short name for the readout, what it
# oversees in plain words, the sector keys it covers)
COMMITTEE_JURISDICTIONS = [
    ("Committee on Armed Services", "Armed Services", "defense", {"defense"}),
    ("Committee on Financial Services", "Financial Services", "banks, fintech and payments", {"banks", "fintech", "payments"}),
    ("Banking, Housing, and Urban Affairs", "Banking", "banks", {"banks"}),
    ("Committee on Energy and Commerce", "Energy and Commerce", "energy", {"energy"}),
    ("Committee on Energy and Natural Resources", "Energy and Natural Resources", "energy", {"energy"}),
    ("Committee on Commerce, Science, and Transportation", "Commerce, Science and Transportation", "technology, telecom and transport", {"tech", "telecom", "transport"}),
    ("Committee on Agriculture", "Agriculture", "agriculture and food", {"agriculture", "food"}),
    ("Agriculture, Nutrition, and Forestry", "Agriculture", "agriculture and food", {"agriculture", "food"}),
    ("Health, Education, Labor, and Pensions", "Health (HELP)", "health and pharma", {"pharma", "health"}),
    ("Select Committee on Intelligence", "Intelligence", "defense and technology", {"defense", "tech"}),
]

# One primary sector per ticker — standard classifications, only
# for the sectors the jurisdictions above cover (a ticker outside
# them can never be tagged, so it needs no entry). Seeded from
# the price file's universe and extended to the other names the
# filings actually trade.
TICKER_SECTORS = {}
for _sec, _tickers in {
    "defense": "LMT RTX NOC GD BA LHX HII TXT HON RKLB SPCX AVAV KTOS LDOS SAIC CACI BWXT",
    "banks": "JPM BAC WFC C GS MS SCHW COF USB PNC TFC RF CFG KEY HBAN FITB MTB BK STT NTRS",
    "fintech": "COIN HOOD SOFI AFRM UPST NU",
    "payments": "V MA AXP PYPL FIS FISV GPN XYZ FOUR TOST",
    "energy": "XOM CVX COP EOG SLB OXY MPC PSX VLO HAL BKR FANG DVN KMI WMB OKE CTRA APA EQT LNG HES MRO TRGP",
    "tech": ("AAPL MSFT NVDA GOOG GOOGL META AVGO AMD INTC QCOM TXN CSCO ADBE ADSK AMAT LRCX KLAC SNPS CDNS CRWD PANW "
             "FTNT DDOG ARM ASML TSM MU PLTR ORCL CRM NOW IBM ACN HPQ HPE DELL NTAP STX WDC SNDK SMCI ANSS KEYS GLW "
             "NBIS CRWV ALAB LITE MRVL MPWR NXPI MCHP ADI TER ON SWKS QRVO SHOP INTU WDAY APP RDDT NET ZS OKTA TEAM "
             "MDB SNOW HUBS TWLO ENTG"),
    "telecom": "T VZ TMUS CMCSA CHTR LUMN",
    "transport": "UNP NSC CSX ODFL UPS FDX DAL UAL AAL LUV JBHT CHRW XPO PCAR UBER KNX SAIA",
    "agriculture": "ADM BG CF MOS DE AGCO CTVA NTR CNH",
    "food": "TSN HRL GIS CPB KHC SYY PEP MNST KDP MDLZ HSY MKC SJM KR ACI STZ KO",
    "pharma": "LLY AMGN GILD VRTX REGN MRNA ALNY MRK PFE ABBV BMY AZN NVO BIIB INCY",
    "health": "UNH ELV CI HUM CVS MDT ABT BSX SYK EW TMO DHR A MCK CAH BDX ZBH ISRG GEHC DXCM RMD STE WST CNC MOH HCA ZTS",
}.items():
    for _t in _tickers.split():
        TICKER_SECTORS[_t] = _sec


def committee_tag(committee_labels, ticker):
    """The jurisdiction tag for one trade, or None: (short name,
    oversees phrase) of the first of the member's committees whose
    remit covers the ticker's sector."""
    sector = TICKER_SECTORS.get(ticker)
    if sector is None:
        return None
    for label in committee_labels or []:
        parent = label.split(" — ")[0].strip()
        for suffix in (" (Chair)", " (Ranking Member)"):
            if parent.endswith(suffix):
                parent = parent[: -len(suffix)]
        for needle, short, area, sectors in COMMITTEE_JURISDICTIONS:
            if parent.endswith(needle) and sector in sectors:
                return (short, area)
    return None


def log(msg):
    print("[politicians] " + msg, flush=True)


def fail(msg):
    print("[politicians] FAIL: " + msg, flush=True)
    sys.exit(1)


def fetch_bytes(url, tries=3):
    import requests
    last = None
    for i in range(tries):
        try:
            r = requests.get(url, timeout=120, headers={"User-Agent": "Mozilla/5.0 (politicians-trades builder)"})
            r.raise_for_status()
            return r.content
        except Exception as e:  # noqa: BLE001
            last = e
            log("fetch retry %d for %s (%s)" % (i + 1, url.rsplit("/", 1)[-1], e))
    raise last


def epoch_day(iso):
    return (date.fromisoformat(iso) - EPOCH).days


def fmt_range(lo, hi):
    def money(n):
        return "$" + format(int(n), ",")
    if hi is None:
        return money(lo) + " +"
    return money(lo) + " \u2013 " + money(hi)


def midpoint(lo, hi):
    if hi is None:
        return float(lo)
    return (float(lo) + float(hi)) / 2.0


# --- ticker hygiene (2026-12-01) ---------------------------------------
# A missing ticker in the ZipLime feed is a pandas NaN, and NaN is
# truthy: str(nan) -> "NAN" sailed past the old exclusion set and was
# published as if it were a real symbol, grouping unrelated companies
# into one fake ticker (and one fake cluster). Two defences, applied
# in both loaders of both builder copies:
#   1. RESOLVE: a row whose ticker is missing is looked up by its
#      asset name in the feed's own (asset name -> ticker) book,
#      harvested from the same dataset; a name resolves only when the
#      book maps it to exactly one ticker.
#   2. GUARD: whatever is still missing after resolution is excluded
#      as no_ticker, and the cleaned-ticker test treats every
#      stringified missing value ("NAN", "<NA>", "NONE", ...) as
#      missing. main() additionally asserts no such value can appear
#      in the written file.
NO_TICKER_STRINGS = {"", "--", "N/A", "NONE", "NAN", "NULL", "<NA>", "NAT"}

_NAME_SUFFIXES = re.compile(r"\b(INC|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|PLC|THE|"
                            r"COMMON STOCK|COMMON|STOCK|SHARES|CL A|CL B|CLASS A|CLASS B|CLASS C|"
                            r"CMN|NEW|HOLDINGS|HOLDING|GROUP|INTERNATIONAL|INTL)\b")


def _norm_asset_name(name):
    s = re.sub(r"[^A-Z0-9 ]", " ", (name or "").upper())
    s = _NAME_SUFFIXES.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


def clean_ticker(raw):
    """The row's ticker, or "" when the source carries none. A real
    NaN check first (float NaN is truthy and stringifies to 'NAN'),
    then every stringified missing form is rejected."""
    if raw is None:
        return ""
    if isinstance(raw, float) and math.isnan(raw):
        return ""
    s = str(raw).strip().upper()
    return "" if s in NO_TICKER_STRINGS else s


def feed_ticker_book(pairs):
    """(asset name -> ticker) book from the feed's own rows: a name
    enters only when every row that names it agrees on one ticker."""
    by_name = defaultdict(set)
    for name, raw_ticker in pairs:
        ticker = clean_ticker(raw_ticker)
        if ticker and isinstance(name, str) and name.strip():
            by_name[_norm_asset_name(name)].add(ticker)
    return {k: next(iter(v)) for k, v in by_name.items() if len(v) == 1}


def resolve_ticker(book, asset_name, stats):
    ticker = book.get(_norm_asset_name(asset_name)) if isinstance(asset_name, str) else None
    if ticker:
        stats["ticker_resolved"] += 1
    return ticker or ""


# ---------------------------------------------------------------- feeds

def load_ziplime(path_or_bytes, chamber):
    import io
    import pyarrow.parquet as pq
    if isinstance(path_or_bytes, (bytes, bytearray)):
        table = pq.read_table(io.BytesIO(bytes(path_or_bytes)))
    else:
        table = pq.read_table(path_or_bytes)
    df = table.to_pandas()
    rows = []
    stats = Counter()
    doc_stats = defaultdict(Counter)
    records = df.to_dict("records")
    book = feed_ticker_book((rec.get("asset_name"), rec.get("ticker")) for rec in records
                            if str(rec.get("source_form")) == "ptr")
    for rec in records:
        stats["seen"] += 1
        doc_url = str(rec.get("report_url") or "")
        ds = doc_stats[doc_url]
        if str(rec.get("source_form")) != "ptr":
            stats["not_ptr"] += 1
            ds["not_ptr"] += 1
            continue
        if rec.get("superseded_by") is not None and str(rec.get("superseded_by")) not in ("", "None", "nan"):
            stats["superseded"] += 1
            ds["superseded"] += 1
            ds["superseded_by_url"] = str(rec.get("superseded_by"))
            continue
        ttype = str(rec.get("transaction_type") or "")
        if ttype == "purchase":
            side, partial = 0, 0
        elif ttype == "sale_full":
            side, partial = 1, 0
        elif ttype == "sale_partial":
            side, partial = 1, 1
        else:
            stats["not_buy_sell"] += 1
            ds["not_buy_sell"] += 1
            continue
        if str(rec.get("asset_category") or "") not in ("stock", "option"):
            stats["not_stock"] += 1
            ds["not_stock"] += 1
            continue
        ticker = clean_ticker(rec.get("ticker"))
        if not ticker:
            ticker = resolve_ticker(book, rec.get("asset_name"), stats)
        if not ticker:
            stats["no_ticker"] += 1
            ds["no_ticker"] += 1
            continue
        txn = rec.get("transaction_date")
        filed = rec.get("filing_date")
        txn_s = "" if txn is None else str(txn)[:10]
        filed_s = "" if filed is None else str(filed)[:10]
        try:
            txn_d = date.fromisoformat(txn_s)
            filed_d = date.fromisoformat(filed_s)
        except ValueError:
            stats["bad_date"] += 1
            ds["bad_date"] += 1
            continue
        if filed_d < txn_d:
            stats["negative_lag"] += 1
            ds["negative_lag"] += 1
            continue
        lo = rec.get("min_amount_usd")
        hi = rec.get("max_amount_usd")
        if lo is None or str(lo) == "nan":
            stats["no_amount"] += 1
            ds["no_amount"] += 1
            continue
        lo = int(float(lo))
        hi = None if hi is None or str(hi) == "nan" else int(float(hi))
        owner = str(rec.get("owner") or "").strip().lower()
        owner_code = {"self": 0, "spouse": 1, "joint": 2, "child": 3}.get(owner, 4)
        opt = ""
        if rec.get("is_option"):
            ot = str(rec.get("option_type") or "").strip().lower()
            opt = "C" if ot.startswith("call") else ("P" if ot.startswith("put") else "")
        party_full = str(rec.get("party") or "")
        party = {"Republican": "R", "Democrat": "D", "Independent": "I"}.get(party_full, "")
        rows.append({
            "name": str(rec.get("member_name") or "").strip(),
            "bioguide": str(rec.get("bioguide_id") or ""),
            "party": party,
            "state": str(rec.get("state") or ""),
            "chamber": chamber,
            "ticker": ticker,
            "side": side,
            "partial": partial,
            "opt": opt,
            "lo": lo,
            "hi": hi,
            "txn": txn_d,
            "filed": filed_d,
            "owner": owner_code,
            "doc": str(rec.get("report_url") or ""),
        })
        ds["passed"] += 1
    log("%s ZipLime: %s" % (chamber, dict(stats)))
    return rows, doc_stats


def load_house_fallback(raw_json, legis_by_name):
    """House rows from the House Stock Watcher mirror (official House
    Clerk PTRs). Party/state come from the legislators datasets,
    matched on name + district state."""
    data = json.loads(raw_json)
    rows = []
    stats = Counter()
    doc_stats = defaultdict(Counter)
    book = feed_ticker_book((rec.get("asset_description"), rec.get("ticker")) for rec in data)
    for rec in data:
        stats["seen"] += 1
        ds = doc_stats[str(rec.get("source_url") or "")]
        ttype = str(rec.get("type") or "")
        if ttype == "Purchase":
            side, partial = 0, 0
        elif ttype.startswith("Sale"):
            side, partial = 1, 0
        else:
            stats["not_buy_sell"] += 1
            ds["not_buy_sell"] += 1
            continue
        if str(rec.get("asset_type") or "") != "Stock":
            stats["not_stock"] += 1
            ds["not_stock"] += 1
            continue
        ticker = clean_ticker(rec.get("ticker"))
        if not ticker:
            ticker = resolve_ticker(book, rec.get("asset_description"), stats)
        if not ticker:
            stats["no_ticker"] += 1
            ds["no_ticker"] += 1
            continue
        try:
            txn_d = datetime.strptime(rec["transaction_date"], "%m/%d/%Y").date()
            filed_d = datetime.strptime(rec["disclosure_date"], "%m/%d/%Y").date()
        except Exception:  # noqa: BLE001
            stats["bad_date"] += 1
            ds["bad_date"] += 1
            continue
        amt = str(rec.get("amount") or "")
        lo = hi = None
        if " - " in amt:
            a, b = amt.replace("$", "").replace(",", "").split(" - ")
            lo, hi = int(a), int(b)
        elif amt.endswith("+"):
            lo = int(amt.replace("$", "").replace(",", "").replace("+", "").strip())
        if lo is None:
            stats["no_amount"] += 1
            ds["no_amount"] += 1
            continue
        name = str(rec.get("representative") or "").strip()
        district = str(rec.get("district") or "")
        leg = legis_by_name.get(name.lower())
        party = leg["party"] if leg else ""
        state = district[:2] if len(district) >= 2 else (leg["state"] if leg else "")
        owner = str(rec.get("owner") or "").strip().lower()
        owner_code = {"self": 0, "spouse": 1, "joint": 2, "child": 3}.get(owner, 4)
        rows.append({
            "name": name,
            "bioguide": leg["bioguide"] if leg else "",
            "party": party,
            "state": state,
            "chamber": "House",
            "ticker": ticker,
            "side": side,
            "partial": partial,
            "opt": "",
            "lo": lo,
            "hi": hi,
            "txn": txn_d,
            "filed": filed_d,
            "owner": owner_code,
            "doc": str(rec.get("source_url") or ""),
        })
        ds["passed"] += 1
    log("House fallback (Stock Watcher): %s" % dict(stats))
    return rows, doc_stats


# ---------------------------------------------------------------- main

def main():
    src = os.environ.get("POL_SRC_DIR")
    if src:
        house_rows, house_doc_stats = load_ziplime(os.path.join(src, "house_ziplime.parquet"), "House")
        senate_rows, senate_doc_stats = load_ziplime(os.path.join(src, "senate_ziplime.parquet"), "Senate")
        th_raw = open(os.path.join(src, "house_gh.json"), "rb").read()
        membership = json.load(open(os.path.join(src, "committee-membership-current.json")))
        committees = json.load(open(os.path.join(src, "committees-current.json")))
        prices = json.load(open(os.path.join(src, "board_prices.json")))
        legis_current = json.load(open(os.path.join(src, "legislators-current.json"))) if os.path.exists(os.path.join(src, "legislators-current.json")) else []
        legis_historical = []
    else:
        house_rows, house_doc_stats = load_ziplime(fetch_bytes(HF_HOUSE), "House")
        senate_rows, senate_doc_stats = load_ziplime(fetch_bytes(HF_SENATE), "Senate")
        th_raw = fetch_bytes(TH_HOUSE)
        membership = json.loads(fetch_bytes(LEGIS_MEMBERSHIP))
        committees = json.loads(fetch_bytes(LEGIS_COMMITTEES))
        prices = json.load(open("finance-chart-daily.json"))
        legis_current = json.loads(fetch_bytes(LEGIS_CURRENT))
        legis_historical = json.loads(fetch_bytes(LEGIS_HISTORICAL))

    today = datetime.now(timezone.utc).replace(tzinfo=None).date()

    # --- completeness guard: both chambers fresh at the source ------
    for rows, chamber in ((house_rows, "House"), (senate_rows, "Senate")):
        if not rows:
            fail("%s primary feed returned no usable rows" % chamber)
        newest = max(r["filed"] for r in rows)
        if (today - newest).days > STALE_DAYS:
            fail("%s primary feed is stale: newest filing %s is %d days old" % (chamber, newest, (today - newest).days))
        log("%s primary: %d rows, newest filing %s" % (chamber, len(rows), newest))

    # --- House cross-check / fallback --------------------------------
    th_max = None
    try:
        th_data = json.loads(th_raw)
        th_dates = []
        for rec in th_data:
            try:
                th_dates.append(datetime.strptime(rec["disclosure_date"], "%m/%d/%Y").date())
            except Exception:  # noqa: BLE001
                pass
        th_max = max(th_dates) if th_dates else None
    except Exception as e:  # noqa: BLE001
        log("House cross-check unavailable (%s) — proceeding on the primary feed" % e)
    house_newest = max(r["filed"] for r in house_rows)
    if th_max and (th_max - house_newest).days > 14:
        log("Primary House feed lags the Stock Watcher mirror by %d days — falling back" % (th_max - house_newest).days)
        legis_by_name = {}
        for leg in list(legis_current) + list(legis_historical):
            nm = leg.get("name", {})
            official = (nm.get("official_full") or "").strip()
            if official:
                terms = leg.get("terms") or []
                state = terms[-1].get("state", "") if terms else ""
                party_full = terms[-1].get("party", "") if terms else ""
                legis_by_name[official.lower()] = {
                    "bioguide": leg.get("id", {}).get("bioguide", ""),
                    "party": {"Republican": "R", "Democrat": "D", "Independent": "I"}.get(party_full, ""),
                    "state": state,
                }
        house_rows, house_doc_stats = load_house_fallback(th_raw, legis_by_name)
        if not house_rows:
            fail("House fallback returned no usable rows")
        house_newest = max(r["filed"] for r in house_rows)

    # --- official-source supplement (continuity guard, part 1) -------
    # The mirror cannot read scanned paper filings; the official
    # indexes can enumerate them. Parse whatever the mirror lacks
    # from the official source itself, before anything is windowed,
    # so those rows flow through the same dedupe and pricing as any
    # other row. See politicians_direct and the header docstring.
    legis_all = list(legis_current) + list(legis_historical)
    # The reconciliation span (2026-12-10): the supplement
    # and the continuity guard answer for the whole
    # published window, so both official indexes are
    # enumerated back to the window's floor — the first
    # of the month five years before the feeds' newest
    # filing (the floor the shrink-guard block below will
    # compute from the final as_of, which can only be
    # later, so this floor is a safe superset). At the
    # twelve-month window the enumeration covered two
    # House years and 400 Senate days, which between them
    # covered the window; the first five-year run failed
    # its guard on 12 House documents from the uncovered
    # span — indexed, in-window, and never supplemented.
    feed_as_of = max(r["filed"] for r in house_rows + senate_rows)
    _wa = feed_as_of - timedelta(days=1827)
    win_floor = date(_wa.year, _wa.month, 1)
    house_index_entries, senate_index_entries = [], []
    direct_house_acct, direct_senate_acct = {}, {}
    guard_active = True
    # Per-chamber reconciliation state (2026-12-15 fallback):
    # "reconciled" = the official index enumerated and the
    # supplement completed; "fallback" = one of those failed and
    # the chamber publishes from the primary mirror alone;
    # "not-run" = local mode without index snapshots.
    house_recon, senate_recon = "not-run", "not-run"
    if src:
        cache_path = os.path.join(src, "politicians_doc_cache.json")
        hip, sip = os.path.join(src, "house_index.json"), os.path.join(src, "senate_index.json")
        if os.path.exists(hip) and os.path.exists(sip):
            house_index_entries = [{**e, "filed": date.fromisoformat(e["filed"])}
                                   for e in json.load(open(hip))]
            senate_index_entries = [{**e, "filed": date.fromisoformat(e["filed"])}
                                    for e in json.load(open(sip))]
            house_recon = senate_recon = "reconciled"
        else:
            guard_active = False
            log("POL_SRC_DIR without index snapshots — supplement and continuity guard skipped (local mode only)")
    else:
        cache_path = os.environ.get("POL_CACHE") or os.path.join(
            os.path.dirname(os.path.abspath(OUT)), "politicians_doc_cache.json")
        # Each chamber's index is enumerated independently: one
        # chamber's official source refusing (Senate eFD's 403s)
        # degrades that chamber to the primary mirror instead of
        # failing the whole build (2026-12-15 fallback).
        try:
            house_index_entries = direct.house_index(
                list(range(win_floor.year, today.year + 1)))
            house_recon = "reconciled"
        except Exception as e:  # noqa: BLE001
            house_recon = "fallback"
            log("FALLBACK — House Clerk index enumeration failed (%s); "
                "the House publishes from the primary mirror only on "
                "this build, unreconciled" % e)
        try:
            senate_index_entries = direct.senate_index(win_floor, today)
            senate_recon = "reconciled"
        except Exception as e:  # noqa: BLE001
            senate_recon = "fallback"
            log("FALLBACK — Senate eFD index enumeration failed (%s); "
                "the Senate publishes from the primary mirror only on "
                "this build, unreconciled" % e)
    cache = direct.load_cache(cache_path)
    if guard_active:
        def _feed_ids(doc_stats, pattern):
            ids = set()
            for u, c in doc_stats.items():
                if sum(v for k, v in c.items() if k != "not_ptr" and isinstance(v, int)) <= 0:
                    continue
                m = re.search(pattern, u or "")
                if m:
                    ids.add(m.group(1).lower())
            return ids

        feed_house_docs = _feed_ids(house_doc_stats, r"/(\d+)\.pdf")
        feed_senate_docs = _feed_ids(senate_doc_stats, r"/(?:ptr|paper)/([0-9a-f-]{36})/")
        book = direct.TickerBook(direct.feed_name_pairs())
        # Each chamber's supplement runs only if its index
        # enumerated, and a supplement failure degrades that
        # chamber to the primary mirror (its partial rows are
        # dropped — half a supplement would be unaccountable)
        # instead of failing the build (2026-12-15 fallback).
        dh_rows, ds_rows = [], []
        if house_recon == "reconciled":
            try:
                dh_rows, direct_house_acct = direct.supplement_house(
                    [e for e in house_index_entries if e["filed"] >= win_floor],
                    feed_house_docs, legis_all, book, cache,
                    {r["name"].lower() for r in house_rows},
                    cache_saver=lambda: direct.save_cache(cache, cache_path))
            except direct.DocFail as e:
                house_recon = "fallback"
                dh_rows, direct_house_acct = [], {}
                log("FALLBACK — House official-source supplement failed "
                    "(%s); the House publishes from the primary mirror "
                    "only on this build, unreconciled" % e)
        if senate_recon == "reconciled":
            try:
                ds_rows, direct_senate_acct = direct.supplement_senate(
                    senate_index_entries, feed_senate_docs, legis_all, book, cache,
                    cache_saver=lambda: direct.save_cache(cache, cache_path),
                    feed_member_names={r["name"].lower() for r in senate_rows})
            except direct.DocFail as e:
                senate_recon = "fallback"
                ds_rows, direct_senate_acct = [], {}
                log("FALLBACK — Senate official-source supplement failed "
                    "(%s); the Senate publishes from the primary mirror "
                    "only on this build, unreconciled" % e)
        if dh_rows or ds_rows:
            log("supplement: +%d House rows, +%d Senate rows from official sources"
                % (len(dh_rows), len(ds_rows)))
        house_rows += dh_rows
        senate_rows += ds_rows
        direct.save_cache(cache, cache_path)

    rows_all = house_rows + senate_rows
    as_of = max(r["filed"] for r in rows_all)

    # --- shrink guard (2026-12-06): read the previously published
    # file before anything is windowed. The window start never
    # advances past the previous file's window start, so a jump in
    # the newest filing date cannot silently eject the trailing
    # edge; and the finished file is checked against the previous
    # file's counts before it is written (see the write-out below).
    prev_counts = {}
    prev_window = None
    if os.path.exists(OUT):
        try:
            with open(OUT) as fh:
                prev_doc = json.load(fh)
            prev_counts = prev_doc.get("counts") or {}
            if prev_doc.get("windowFrom"):
                prev_window = date.fromisoformat(prev_doc["windowFrom"])
            log("shrink guard: previously published file has %s rows, "
                "%s members, window from %s"
                % (prev_counts.get("rows"), prev_counts.get("members"),
                   prev_doc.get("windowFrom")))
        except Exception as e:  # noqa: BLE001
            log("shrink guard: previous file unreadable (%s) — "
                "proceeding without a floor" % e)
    # Calendar-month anchor (shrink guard part 1): the first of
    # the month five years before the newest filing's month.
    # (The span was twelve months until 2026-12-10, when Johnny
    # ruled the Wire's people charts span five years and the
    # trade record extends to meet the chart.) Anchoring to
    # as_of - N days made the window start jump day-for-day with
    # the newest filing, ejecting the trailing edge on every
    # jump — the 2026-12-05 shrink.
    anchor = as_of - timedelta(days=1827)
    window_start = date(anchor.year, anchor.month, 1)
    if prev_window and prev_window < window_start:
        log("shrink guard: window start %s would eject the trailing "
            "edge of the previously published window — keeping %s"
            % (window_start, prev_window))
        window_start = prev_window
    rows = [r for r in rows_all if r["filed"] >= window_start]
    log("window: filed %s .. %s — %d rows" % (window_start, as_of, len(rows)))
    if len(rows) < MIN_ROWS:
        fail("only %d rows in the five-year window (tripwire %d) — refusing to publish a truncated file" % (len(rows), MIN_ROWS))

    # --- dedupe -------------------------------------------------------
    kept_by_key = {}
    deduped = []
    dupe_docs = defaultdict(Counter)  # dropped row's doc -> surviving doc -> count
    for r in rows:
        key = (r["name"], r["ticker"], r["side"], r["lo"], r["hi"], r["txn"].isoformat(), r["filed"].isoformat(), r["owner"])
        if key in kept_by_key:
            dupe_docs[r["doc"]][kept_by_key[key]["doc"]] += 1
            continue
        kept_by_key[key] = r
        deduped.append(r)
    log("dedupe: %d -> %d rows" % (len(rows), len(deduped)))
    rows = deduped

    # --- continuity guard (part 2): every indexed document accounted -
    if guard_active:
        def _ids_from_urls(urls, pattern):
            out = set()
            for u in urls:
                m = re.search(pattern, u or "")
                if m:
                    out.add(m.group(1).lower())
            return out

        served_house = _ids_from_urls([r["doc"] for r in rows if r["chamber"] == "House"],
                                      r"/(\d+)\.pdf")
        served_senate = _ids_from_urls([r["doc"] for r in rows if r["chamber"] == "Senate"],
                                       r"/(?:ptr|paper)/([0-9a-f-]{36})/")
        stats_house = {}
        for u, c in house_doc_stats.items():
            m = re.search(r"/(\d+)\.pdf", u or "")
            if m:
                stats_house[m.group(1)] = c
        stats_senate = {}
        for u, c in senate_doc_stats.items():
            m = re.search(r"/(?:ptr|paper)/([0-9a-f-]{36})/", u or "")
            if m:
                stats_senate[m.group(1).lower()] = c
        dupes_house = defaultdict(int)
        for u, ctr in dupe_docs.items():
            m = re.search(r"/(\d+)\.pdf", u or "")
            if m:
                dupes_house[m.group(1)] += sum(ctr.values())
        dupes_senate = defaultdict(int)
        for u, ctr in dupe_docs.items():
            m = re.search(r"/(?:ptr|paper)/([0-9a-f-]{36})/", u or "")
            if m:
                dupes_senate[m.group(1).lower()] += sum(ctr.values())

        def _accounted(doc_id, served, stats, direct_acct, dupes):
            if doc_id in served:
                return True
            c = direct_acct.get(doc_id) or stats.get(doc_id) or Counter()
            if c.get("non_member"):
                return True
            passed = c.get("passed", 0)
            total = sum(v for v in c.values() if isinstance(v, int))
            if total > 0 and passed == 0:
                return True  # every record excluded by a standing rule
            if passed > 0 and dupes.get(doc_id, 0) >= passed:
                return True  # every passed row survives under a twin document
            return False

        unaccounted = []
        if house_recon == "reconciled":
            for e in house_index_entries:
                if window_start <= e["filed"] <= as_of and not _accounted(
                        e["doc"], served_house, stats_house, direct_house_acct, dupes_house):
                    unaccounted.append("H:" + e["doc"])
        else:
            log("continuity guard: House reconciliation SKIPPED "
                "(fallback) — the chamber publishes from the primary "
                "mirror alone on this build")
        if senate_recon == "reconciled":
            for e in senate_index_entries:
                if window_start <= e["filed"] <= as_of and not _accounted(
                        e["uuid"], served_senate, stats_senate, direct_senate_acct, dupes_senate):
                    unaccounted.append("S:" + e["uuid"])
        else:
            log("continuity guard: Senate reconciliation SKIPPED "
                "(fallback) — the chamber publishes from the primary "
                "mirror alone on this build")
        if unaccounted:
            fail("continuity guard: %d indexed documents unaccounted for: %s"
                 % (len(unaccounted), ", ".join(unaccounted[:20])))
        if house_recon == "reconciled" and senate_recon == "reconciled":
            log("continuity guard: every indexed document in the window is accounted for")

    # --- committees (current members) ---------------------------------
    committee_names = {c["thomas_id"]: c["name"] for c in committees if c.get("thomas_id")}
    for sub in committees:
        for s in sub.get("subcommittees", []) or []:
            committee_names[sub["thomas_id"] + s["thomas_id"]] = sub["name"] + " — " + s["name"]
    member_committees = {}
    for cid, people in membership.items():
        cname = committee_names.get(cid)
        if not cname:
            continue
        for p in people:
            bg = p.get("bioguide")
            if not bg:
                continue
            label = cname
            title = (p.get("title") or "").strip()
            if title in ("Chair", "Chairman", "Ranking Member"):
                label = cname + " (" + ("Chair" if title != "Ranking Member" else "Ranking Member") + ")"
            member_committees.setdefault(bg, []).append(label)
    for bg in member_committees:
        member_committees[bg] = sorted(set(member_committees[bg]))[:5]

    # --- members table --------------------------------------------------
    # Identity is the bioguide, not the display name: the feed calls
    # him "Rohit Khanna" and the legislators file "Ro Khanna", and
    # keying on the name split one person into two members (66 feed
    # rows under one, 228 supplement rows under the other) the first
    # time the official-source supplement landed. First-seen name
    # wins, and primary-feed rows are processed before supplement
    # rows, so a member the feed carries keeps the feed's name.
    members = []
    member_idx = {}
    for r in rows:
        key = ("bg:" + r["bioguide"]) if r["bioguide"] else (r["name"], r["chamber"])
        if key not in member_idx:
            member_idx[key] = len(members)
            members.append([
                r["name"], r["party"], r["state"], r["chamber"], r["bioguide"],
                member_committees.get(r["bioguide"], []),
            ])
        r["m"] = member_idx[key]

    # --- prices ---------------------------------------------------------
    series = prices.get("series", {})
    board = sorted(series.keys())
    board_set = set(board)
    price_through = prices.get("through", "")
    closes = {}
    for t in board:
        bars = series[t].get("bars") or []
        if bars:
            closes[t] = ([b[0] for b in bars], [float(b[4]) for b in bars])

    def board_ticker(ticker):
        if ticker in board_set:
            return ticker
        alt = ticker.replace(".", "-")
        if alt in board_set:
            return alt
        alt2 = ticker.replace("-", ".")
        if alt2 in board_set:
            return alt2
        return None

    def ret_since(ticker, when):
        bt = board_ticker(ticker)
        if not bt or bt not in closes:
            return None
        dates, vals = closes[bt]
        iso = when.isoformat()
        i = bisect_left(dates, iso)
        if i >= len(dates):
            return None
        base = vals[i]
        if not base:
            return None
        return vals[-1] / base - 1.0

    def perf_of(buys):
        """Midpoint-weighted return of covered buys; returns
        (pct or None, covered count, total buys with any ticker)."""
        wsum = 0.0
        acc = 0.0
        covered = 0
        for r in buys:
            ret = ret_since(r["ticker"], r["txn"])
            if ret is None:
                continue
            w = midpoint(r["lo"], r["hi"])
            acc += w * ret
            wsum += w
            covered += 1
        if covered == 0 or wsum == 0:
            return None, 0, len(buys)
        return round(100.0 * acc / wsum, 1), covered, len(buys)

    # --- leaderboard ----------------------------------------------------
    by_member = defaultdict(list)
    for r in rows:
        by_member[r["m"]].append(r)
    lb = []
    for m, mrows in by_member.items():
        vol = sum(midpoint(r["lo"], r["hi"]) for r in mrows)
        buys = [r for r in mrows if r["side"] == 0]
        sells = [r for r in mrows if r["side"] == 1]
        perf, cov, tot = perf_of(buys)
        top = [t for t, _ in Counter(r["ticker"] for r in mrows).most_common(3)]
        lb.append({
            "m": m,
            "trades": len(mrows),
            "buys": len(buys),
            "sells": len(sells),
            "volMid": int(round(vol)),
            "buyPerf": perf,
            "buyPerfCovered": cov,
            "buyPerfOf": tot,
            "avgLag": round(sum((r["filed"] - r["txn"]).days for r in mrows) / len(mrows), 1),
            "top": top,
            "lastFiled": max(r["filed"] for r in mrows).isoformat(),
        })
    lb.sort(key=lambda e: (-e["volMid"], -e["trades"]))
    lb = lb[:12]

    # --- clusters ---------------------------------------------------------
    buys_by_ticker = defaultdict(list)
    for r in rows:
        if r["side"] == 0:
            buys_by_ticker[r["ticker"]].append(r)
    clusters = []
    for ticker, brows in buys_by_ticker.items():
        brows.sort(key=lambda r: r["txn"])
        best = None
        j = 0
        for i in range(len(brows)):
            if j < i:
                j = i
            while j < len(brows) and (brows[j]["txn"] - brows[i]["txn"]).days <= 45:
                j += 1
            window = brows[i:j]
            distinct = {r["m"] for r in window}
            if len(distinct) >= 3:
                cand = (len(distinct), len(window), window)
                if best is None or cand[:2] > best[:2]:
                    best = cand
        if best:
            # No recency filter: disclosure lag means the most recent
            # trade weeks are always incompletely filed, so a "current
            # clusters only" rule would hide real clusters and flatter
            # old ones. Every cluster prints its own trade window —
            # the dates keep it honest.
            window = best[2]
            perf, cov, tot = perf_of(window)
            clusters.append({
                "t": ticker,
                "n": best[0],
                "members": sorted({r["m"] for r in window}),
                "from": window[0]["txn"].isoformat(),
                "to": window[-1]["txn"].isoformat(),
                "trades": len(window),
                "perf": perf,
                "perfCovered": cov,
                "perfOf": tot,
            })
    clusters.sort(key=lambda c: (c["n"], c["to"], c["trades"]), reverse=True)
    clusters = clusters[:10]

    # --- synthetic portfolio curves (Phase 5) -------------------------
    # A reconstruction from the disclosed trades — never the member's
    # real account. Covered trades only (ticker in the page's price
    # file): a buy opens a lot of midpoint/close shares at the trade
    # date's close; a sell closes the oldest lots first at that day's
    # close (a sell of shares never bought inside the window is left
    # out — the position it came from is invisible). The curve is
    # 100 + 100 * (realised + open P&L) / total covered buy midpoints,
    # sampled on the last trading day of each week, beside the S&P 500
    # on the same footing.
    spx_dates, spx_vals = closes.get("SPX", ([], []))

    def close_on(bt, iso):
        dates, vals = closes[bt]
        i = bisect_left(dates, iso)
        if i >= len(dates):
            return None
        return vals[i]

    week_ends = []
    seen_weeks = set()
    for dstr in spx_dates:
        d0 = date.fromisoformat(dstr)
        if d0 < window_start or d0 > as_of:
            continue
        key = (d0.isocalendar()[0], d0.isocalendar()[1])
        if key in seen_weeks:
            week_ends[-1] = dstr
        else:
            seen_weeks.add(key)
            week_ends.append(dstr)
    spx_curve = []
    if week_ends and spx_vals:
        base_spx = close_on("SPX", week_ends[0])
        for w in week_ends:
            c = close_on("SPX", w)
            spx_curve.append(round(100.0 * c / base_spx, 1) if c and base_spx else None)

    def build_curve(trades):
        lots = defaultdict(list)  # board ticker -> [[shares, buy_price], ...]
        realised = 0.0
        total_buy_mid = 0.0
        covered_buys = 0
        events = []
        for r in trades:
            bt = board_ticker(r["ticker"])
            if not bt or bt not in closes:
                continue
            px = close_on(bt, r["txn"].isoformat())
            if px is None or px <= 0:
                continue
            events.append((r["txn"], r["side"], bt, px, midpoint(r["lo"], r["hi"])))
            if r["side"] == 0:
                total_buy_mid += midpoint(r["lo"], r["hi"])
                covered_buys += 1
        if covered_buys < 3 or total_buy_mid <= 0 or not week_ends:
            return None
        events.sort(key=lambda e: e[0])
        vals = []
        ei = 0
        for w in week_ends:
            wd = date.fromisoformat(w)
            while ei < len(events) and events[ei][0] <= wd:
                _, side, bt, px, mid = events[ei]
                ei += 1
                if side == 0:
                    lots[bt].append([mid / px, px])
                else:
                    to_sell = mid / px
                    while to_sell > 1e-12 and lots[bt]:
                        lot = lots[bt][0]
                        take = min(lot[0], to_sell)
                        realised += take * (px - lot[1])
                        lot[0] -= take
                        to_sell -= take
                        if lot[0] <= 1e-12:
                            lots[bt].pop(0)
            open_pnl = 0.0
            for bt, bt_lots in lots.items():
                if not bt_lots:
                    continue
                c = close_on(bt, w)
                if c is None:
                    continue
                for shares, buy_px in bt_lots:
                    open_pnl += shares * (c - buy_px)
            vals.append(round(100.0 + 100.0 * (realised + open_pnl) / total_buy_mid, 1))
        return vals

    curves = {}
    lb_members = {e["m"] for e in lb}
    for m in sorted(lb_members):
        cv = build_curve(by_member[m])
        if cv:
            curves[str(m)] = cv
    congress_curve = build_curve(rows)
    log("curves: %d of %d leaderboard members covered; congress curve %s" % (
        len(curves), len(lb_members), "yes" if congress_curve else "no"))

    # --- analytics --------------------------------------------------------
    month_key = as_of.isoformat()[:7]
    month_rows = [r for r in rows if r["filed"].isoformat()[:7] == month_key]
    m_buys = [r for r in month_rows if r["side"] == 0]
    m_sells = [r for r in month_rows if r["side"] == 1]
    hot_cut = as_of - timedelta(days=30)
    hot = Counter(r["ticker"] for r in rows if r["filed"] >= hot_cut)
    analytics = {
        "month": month_key,
        "volEst": int(round(sum(midpoint(r["lo"], r["hi"]) for r in month_rows))),
        "buys": len(m_buys),
        "sells": len(m_sells),
        "buyVolEst": int(round(sum(midpoint(r["lo"], r["hi"]) for r in m_buys))),
        "sellVolEst": int(round(sum(midpoint(r["lo"], r["hi"]) for r in m_sells))),
        "hot30": [[t, c] for t, c in hot.most_common(5)],
    }

    # --- rows out ----------------------------------------------------------
    rows.sort(key=lambda r: (r["filed"], r["txn"]), reverse=True)
    out_rows = [[
        r["m"], r["ticker"], r["side"], r["partial"], r["opt"], r["lo"],
        (r["hi"] if r["hi"] is not None else 0),
        epoch_day(r["txn"].isoformat()), epoch_day(r["filed"].isoformat()),
        r["owner"], r["doc"],
    ] for r in rows]

    # Committee-context tags: a sparse map from row index to a
    # tagInfo entry, computed from the member's committees and
    # the ticker's sector (see COMMITTEE_JURISDICTIONS above).
    tag_info = []
    tag_ids = {}
    tags = {}
    for i, r in enumerate(rows):
        t = committee_tag(members[r["m"]][5], r["ticker"])
        if t is None:
            continue
        if t not in tag_ids:
            tag_ids[t] = len(tag_info)
            tag_info.append([t[0], t[1]])
        tags[str(i)] = tag_ids[t]
    log("committee tags: %d of %d rows tagged, %d distinct tags" % (len(tags), len(rows), len(tag_info)))

    # Source attribution (2026-12-15 fallback): the published
    # sources text states plainly when a chamber was published
    # from the primary mirror without reconciliation on this
    # build, and the "reconciliation" field below records the
    # state machine-readably for the Wire and the page.
    house_source = "House Clerk PTRs via ZipLime/congress-trading (primary); House Stock Watcher mirror cross-check; any document the mirror lacks is parsed from the House Clerk's own PDF (politicians_direct), and every indexed document is reconciled before publishing"
    if house_recon == "fallback":
        house_source = "House Clerk PTRs via ZipLime/congress-trading (primary mirror) — FALLBACK on this build: the House Clerk index could not be fully read, so this build was not reconciled against the official index and any document the mirror lacks is absent until the next reconciled build; reconciliation resumes automatically and reads what the mirror lacked from the Clerk's own PDFs"
    senate_source = "Senate eFD PTRs via ZipLime/congress-trading (primary); any filing the mirror lacks is read from the Senate's own eFD record — paper filings from their filing images, electronic filings from the viewer page (politicians_direct) — and every indexed document is reconciled before publishing"
    if senate_recon == "fallback":
        senate_source = "Senate eFD PTRs via ZipLime/congress-trading (primary mirror) — FALLBACK on this build: the Senate eFD index could not be fully read, so this build was not reconciled against the official index and any filing the mirror lacks (including paper filings) is absent until the next reconciled build; reconciliation resumes automatically and reads what the mirror lacked from the Senate's own eFD record"

    def _recon_text(state):
        if state == "reconciled":
            return "reconciled against the official index on this build"
        if state == "fallback":
            return "unreconciled on this build — official index unavailable; published from the primary mirror"
        return "not run on this build"

    out = {
        "counts": {"rows": len(rows), "members": len(members)},
        "asOf": as_of.isoformat(),
        "builtAt": datetime.now(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds") + "Z",
        "windowFrom": window_start.isoformat(),
        "priceThrough": price_through,
        "sources": {
            "house": house_source,
            "senate": senate_source,
            "committees": "unitedstates/congress-legislators (current members)",
            "prices": "finance-chart-daily.json — this page's own price file",
        },
        "reconciliation": {
            "house": _recon_text(house_recon),
            "senate": _recon_text(senate_recon),
        },
        "method": {
            "leaderboard": "Members ranked by total disclosed volume over the five years of filings in this file, each trade counted at the midpoint of its disclosed range (an estimate — trades themselves are always shown as ranges); ties broken by trade count.",
            "performance": "For each disclosed buy, the underlying stock's return from the trade date to the latest close in this page's price file, weighted by range midpoint. Only buys in stocks the price file covers are graded; the covered count is shown with every figure.",
            "clusters": "A ticker appears when at least 3 different members bought it within one rolling 45-day window of trade dates; each cluster shows its strongest such window from the five years of filings in this file, with the window's dates. Disclosure lag means the most recent weeks are always incompletely filed, so clusters are not filtered to 'recent' ones.",
            "curves": "A reconstruction from the disclosed trades, not the member's real account: each covered buy opens a position sized at its range midpoint at the trade date's close in this page's price file; sells close the oldest positions first; sales of positions opened before the window are left out, as are trades in stocks the price file does not cover. Indexed to 100 at the window's start, beside the S&P 500 over the same weeks.",
            "late": "The STOCK Act gives a member 45 days from a trade to disclose it. A filing that took longer is flagged with the number of days past the deadline — the dates themselves, stated plainly.",
            "committees": "A trade is marked when a committee the member sits on oversees the sector the traded stock belongs to — Armed Services and defense, Financial Services and banks, Energy and Commerce and energy, and the like, under a short explicit map. Appropriations is left out: it funds everything, so a match there would say nothing. The mark is jurisdiction context only; it claims nothing about why a trade happened.",
        },
        "members": members,
        "rows": out_rows,
        "tags": tags,
        "tagInfo": tag_info,
        "board": board,
        "leaderboard": lb,
        "clusters": clusters,
        "analytics": analytics,
        "curveDates": week_ends,
        "spxCurve": spx_curve,
        "curves": curves,
        "congressCurve": congress_curve,
    }
    # Regression guard (2026-12-01): a missing-value ticker string
    # ("NAN" and kin) in the output is a build failure, never a
    # publishable file — see the ticker-hygiene block above.
    bad_tickers = [r for r in out_rows if not r[1] or r[1] in NO_TICKER_STRINGS]
    if bad_tickers:
        fail("regression guard: %d output rows carry a missing-value ticker (first: %r) — refusing to publish"
             % (len(bad_tickers), bad_tickers[0][1]))
    # Shrink guard (2026-12-06), final check: a finished file that
    # carries fewer rows or fewer members than the previously
    # published file is a truncated file, whatever the cause —
    # fail the run and leave the previous file untouched.
    if prev_counts.get("rows") and (
            len(out_rows) < prev_counts["rows"]
            or len(members) < (prev_counts.get("members") or 0)):
        fail("shrink guard: new file has %d rows / %d members, below "
             "the previously published %d rows / %d members — "
             "refusing to publish a shrunken file"
             % (len(out_rows), len(members),
                prev_counts["rows"], prev_counts.get("members") or 0))
    with open(OUT, "w") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    log("wrote %s — %d rows, %d members, as-of %s, %.0f KB" % (
        OUT, len(out_rows), len(members), as_of, os.path.getsize(OUT) / 1024.0))


if __name__ == "__main__":
    main()
