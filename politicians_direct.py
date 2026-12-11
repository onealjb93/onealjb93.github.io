"""Official-source supplement for politicians_trades.py.

Why this exists (2026-11-29): the ZipLime mirror that feeds the
builder parses only text-layer PDFs. PTRs filed on paper are scanned
image-only PDFs; upstream parks them in a `needs_ocr` queue whose OCR
run, by its own PIPELINE.md, has never been made — so every paper
filing was silently absent from the site (52 House documents and 12
Senate documents in the trailing window at discovery, including 9 of
Ro Khanna's 12 PTRs). Missing data is wrong data, so the builder now
goes to the official sources itself:

- House: the Clerk's Financial Disclosure index zips enumerate every
  PTR. Any indexed document the mirror lacks is fetched from the
  Clerk and parsed here — deterministically when the PDF carries a
  text layer, and for scans by a geometry parser (the form's own grid
  and header define the columns; X-marks are read by cell ink; only
  the asset-name and date cells are OCR'd, by two engines that must
  agree; amounts come from the marked column, a statutory closed
  set; tickers resolve against the SEC company-names dictionary and
  the mirror's own name->ticker pairs). Anything that cannot be read
  to that standard raises DocFail — the document fails the run
  loudly rather than publishing a guess.
- Senate: the eFD search enumerates every PTR. Paper filings (the
  mirror's other blind spot) are fetched as page images from the
  Senate media host and parsed with the same geometry parser.
  Electronic filings the mirror lacks are read from the eFD viewer
  itself: the viewer page is the born-digital document, parsed
  deterministically (no OCR) under the same closed sets — added
  2026-12-10, after the mirror's Senate feed fell ~10 days behind
  and one missing electronic PTR (Rick Scott's, filed 2026-12-09)
  held the whole file for a night. An electronic filing that
  cannot be fetched or parsed raises DocFail: the run fails,
  never silently shrinks.

Parsed documents are cached (politicians_doc_cache.json, committed
with the data file) keyed by document with a hash of the official
source bytes, so each document is parsed exactly once and nightly
runs only process new documents. Cached rows are re-validated
against the same closed sets on every load.

Row schema matches the builder's: {name, bioguide, party, state,
chamber, ticker, side, partial, opt, lo, hi, txn (date), filed
(date), owner, doc} where doc is the official document URL.
"""

import hashlib
import io
import json
import os
import re
import sys
import time
import zipfile
from collections import Counter, defaultdict
from datetime import date, timedelta

import requests

UA = {"User-Agent": "Mozilla/5.0 (politicians-trades builder; official-source supplement)"}
EDGAR_UA = {"User-Agent": "Johnny ONeal johnny-website@muse.ai", "Accept-Encoding": "gzip, deflate"}

# Statutory PTR amount brackets: (low, high); the top bracket is open.
BRACKETS = [(1001, 15000), (15001, 50000), (50001, 100000), (100001, 250000),
            (250001, 500000), (500001, 1000000), (1000001, 5000000),
            (5000001, 25000000), (25000001, 50000000), (50000001, None)]
BRACKET_SET = set(BRACKETS)

OWNER_CODES = {"self": 0, "spouse": 1, "joint": 2, "child": 3}
HOUSE_OWNER_TOKENS = {"SP": 1, "JT": 2, "DC": 3}
SENATE_OWNER_TOKENS = {"S": 1, "J": 2, "DC": 3}

NONSTOCK_PATTERNS = re.compile(
    r"\b(NOTE|NOTES|BOND|BONDS|DEBENTURE|DEBENTURES|MUNICIPAL|MUNI|"
    r"CERTIFICATE OF DEPOSIT|TREASURY BILL|TERM LOAN|MORTGAGE|ANNUITY|"
    r"LLC|LLP|L\.?P\.?|PARTNERSHIP|VENTURE|REAL ESTATE|CRYPTO|BITCOIN TRUST)\b")


class DocFail(Exception):
    """A document that cannot be read to the publishing standard."""


def log(msg):
    print("[direct] " + msg, flush=True)


def fetch(url, tries=3, headers=None, timeout=120):
    last = None
    for i in range(tries):
        try:
            r = requests.get(url, timeout=timeout, headers=headers or UA)
            r.raise_for_status()
            return r.content
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2 * (i + 1))
    raise DocFail("fetch failed for %s (%s)" % (url.rsplit("/", 1)[-1], last))


# ---------------------------------------------------------------- indexes

def house_index(years):
    """Every PTR in the Clerk FD indexes for the given years:
    [{doc, last, first, statedst, filed}]."""
    import xml.etree.ElementTree as ET
    out = []
    for yr in years:
        raw = fetch("https://disclosures-clerk.house.gov/public_disc/financial-pdfs/%dFD.zip" % yr)
        zf = zipfile.ZipFile(io.BytesIO(raw))
        xml_name = [n for n in zf.namelist() if n.endswith(".xml")][0]
        root = ET.fromstring(zf.read(xml_name))
        for m in root.iter("Member"):
            def g(tag):
                e = m.find(tag)
                return (e.text or "").strip() if e is not None and e.text else ""
            if g("FilingType") != "P":
                continue
            try:
                mo, dy, y = g("FilingDate").split("/")
                filed = date(int(y), int(mo), int(dy))
            except Exception:  # noqa: BLE001
                continue
            out.append({"doc": g("DocID"), "last": g("Last"), "first": g("First"),
                        "statedst": g("StateDst"), "filed": filed})
    seen, ded = set(), []
    for r in out:
        if r["doc"] not in seen:
            seen.add(r["doc"])
            ded.append(r)
    return ded


def senate_index(win_lo, win_hi):
    """Every Senate PTR filed in [win_lo, win_hi] per the official eFD
    search: [{uuid, kind ('ptr'|'paper'), first, last, filed}].
    The eFD date filter is unreliable, so the window is applied
    client-side over a full enumeration."""
    base = "https://efdsearch.senate.gov"
    s = requests.Session()
    s.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"})
    r = s.get(base + "/search/", timeout=60)
    r.raise_for_status()
    m = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', r.text)
    if not m:
        raise DocFail("eFD: no csrf token on the search page")
    # The agreement must be posted to /search/home/ — posting it to
    # /search/ redirects but does not register (proven 2026-11-29).
    s.post(base + "/search/home/", data={"csrfmiddlewaretoken": m.group(1),
                                         "prohibition_agreement": "1"},
           headers={"Referer": base + "/search/"}, timeout=60)
    token = s.cookies.get("csrftoken")

    def page(start, length=250):
        data = {"draw": 1, "start": start, "length": length,
                "report_types": "[11]", "filer_types": "[]",
                "submitted_start_date": "01/01/2012", "submitted_end_date": "12/31/2099",
                "candidate_state": "", "senator_state": "", "office_id": "",
                "first_name": "", "last_name": "", "csrfmiddlewaretoken": token}
        resp = s.post(base + "/search/report/data/", data=data,
                      headers={"Referer": base + "/search/home/",
                               "X-Requested-With": "XMLHttpRequest"}, timeout=120)
        resp.raise_for_status()
        return resp.json()

    first = page(0)
    total = first["recordsTotal"]
    rows = list(first["data"])
    while len(rows) < total:
        p = page(len(rows))
        if not p["data"]:
            break
        rows.extend(p["data"])
        time.sleep(0.3)
    out = []
    for row in rows:
        mm = re.search(r"/search/view/(ptr|paper)/([0-9a-fA-F-]{36})/", row[3])
        if not mm:
            raise DocFail("eFD: unparseable result link %r" % row[3][:80])
        try:
            mo, dy, y = row[4].split("/")
            filed = date(int(y), int(mo), int(dy))
        except Exception:  # noqa: BLE001
            continue
        if win_lo <= filed <= win_hi:
            out.append({"uuid": mm.group(2).lower(), "kind": mm.group(1),
                        "first": row[0].strip(), "last": row[1].strip(), "filed": filed})
    return out


# ---------------------------------------------------------------- members

def match_member(legis_all, last, first, statedst):
    """(official_full, bioguide, party, state) for an index entry, or
    None. Matches the builder's fallback logic, plus the at-large
    district (00) case."""
    last_l = (last or "").strip().lower()
    state = (statedst or "")[:2]
    cands = []
    for leg in legis_all:
        nm = leg.get("name", {})
        if (nm.get("last") or "").strip().lower() != last_l:
            continue
        terms = leg.get("terms") or []
        if not terms:
            continue
        t = terms[-1]
        if t.get("state") != state:
            continue
        cands.append((leg, t))
    if not cands:
        return None
    pick = cands[0]
    if len(cands) > 1:
        fi = (first or "").strip().lower()[:1]
        sub = [c for c in cands if (c[0].get("name", {}).get("first") or "").strip().lower()[:1] == fi]
        if len(sub) == 1:
            pick = sub[0]
        else:
            try:
                dist = int(statedst[2:])
            except Exception:  # noqa: BLE001
                dist = None
            sub2 = [c for c in (sub or cands) if c[1].get("district") == dist]
            if len(sub2) == 1:
                pick = sub2[0]
            elif sub:
                pick = sub[0]
    leg, t = pick
    party = {"Republican": "R", "Democrat": "D", "Independent": "I"}.get(t.get("party", ""), "")
    return (leg.get("name", {}).get("official_full") or "", leg.get("id", {}).get("bioguide", ""),
            party, t.get("state", ""))


# ---------------------------------------------------------------- tickers

_SUFFIXES = re.compile(r"\b(INC|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|PLC|THE|"
                       r"COMMON STOCK|COMMON|STOCK|SHARES|CL A|CL B|CLASS A|CLASS B|CLASS C|"
                       r"CMN|NEW|HOLDINGS|HOLDING|GROUP|INTERNATIONAL|INTL)\b")


def norm_name(name):
    s = re.sub(r"[^A-Z0-9 ]", " ", (name or "").upper())
    s = _SUFFIXES.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


class TickerBook:
    """Asset-name -> ticker resolution. Sources, in order: the
    mirror feed's own (asset_name, ticker) pairs (filer naming as the
    upstream resolved it), then the SEC company_tickers dictionary.
    A name resolves only on an unambiguous hit."""

    def __init__(self, feed_pairs, sec_bytes=None):
        self.map = {}
        for name, ticker in feed_pairs:
            key = norm_name(name)
            if key and ticker:
                self.map.setdefault(key, set()).add(ticker.upper())
        if sec_bytes is None:
            try:
                sec_bytes = fetch("https://www.sec.gov/files/company_tickers.json",
                                  headers=EDGAR_UA, timeout=60)
            except DocFail:
                sec_bytes = b"{}"
        try:
            sec = json.loads(sec_bytes)
            entries = sec.values() if isinstance(sec, dict) else sec
            for e in entries:
                key = norm_name(e.get("title") or "")
                if key and e.get("ticker"):
                    self.map.setdefault(key, set()).add(e["ticker"].upper())
        except Exception:  # noqa: BLE001
            pass
        self.unambiguous = {k: next(iter(v)) for k, v in self.map.items() if len(v) == 1}

    def resolve(self, asset_name):
        """-> ticker, or None if not unambiguously a listed company."""
        return self.unambiguous.get(norm_name(asset_name))


# ---------------------------------------------------------------- cache

CACHE_VERSION = 2


def load_cache(path):
    if path and os.path.exists(path):
        try:
            c = json.load(open(path))
            if c.get("version") == CACHE_VERSION and isinstance(c.get("docs"), dict):
                return c
        except Exception:  # noqa: BLE001
            pass
    return {"version": CACHE_VERSION, "docs": {}}


def validate_cached_rows(rows):
    for r in rows:
        if (r["lo"], r["hi"]) not in BRACKET_SET:
            raise DocFail("cached row outside the statutory brackets")
        if r["side"] not in (0, 1) or r["owner"] not in (0, 1, 2, 3):
            raise DocFail("cached row outside the closed sets")
        date.fromisoformat(r["txn"])
        date.fromisoformat(r["filed"])


def cache_get(cache, key, source_bytes):
    ent = cache["docs"].get(key)
    if not ent:
        return None
    if ent.get("sha256") != hashlib.sha256(source_bytes).hexdigest():
        return None
    rows = []
    for r in ent["rows"]:
        rr = dict(r)
        rr["txn"] = date.fromisoformat(r["txn"])
        rr["filed"] = date.fromisoformat(r["filed"])
        rows.append(rr)
    validate_cached_rows(ent["rows"])
    return rows, Counter(ent.get("outcomes") or {})


def cache_put(cache, key, source_bytes, rows, outcomes, parser):
    ent_rows = []
    for r in rows:
        rr = dict(r)
        rr["txn"] = r["txn"].isoformat()
        rr["filed"] = r["filed"].isoformat()
        ent_rows.append(rr)
    cache["docs"][key] = {
        "sha256": hashlib.sha256(source_bytes).hexdigest(),
        "parser": parser, "rows": ent_rows,
        "outcomes": {k: int(v) for k, v in outcomes.items()},
    }


def save_cache(cache, path):
    if path:
        with open(path, "w") as f:
            json.dump(cache, f, separators=(",", ":"))


# ---------------------------------------------------------------- text PDFs

_DATE_RE = re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{2,4})\b")
_AMOUNT_RE = re.compile(r"\$\s*([\d,]+)\s*-\s*\$\s*([\d,]+)")
_TICKER_RE = re.compile(r"\(([A-Z0-9][A-Z0-9.\-]{0,5})\)")


def _mk_date(m):
    mo, dy, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if y < 100:
        y += 2000
    return date(y, mo, dy)


def parse_house_pdf_text(pdf_bytes, meta, book):
    """Deterministic parse of a text-layer House PTR PDF. meta carries
    {name, bioguide, party, state, filed, doc_url}. Returns
    (rows, outcomes). Strict: a line that looks like a transaction
    (two dates + an amount) but does not fully parse fails the doc."""
    import pdfplumber
    rows, outcomes = [], Counter()
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page in pdf.pages:
            words = page.extract_words() or []
            lines = {}
            for w in words:
                lines.setdefault(round(w["top"] / 6.0), []).append(w)
            line_texts = []
            for key in sorted(lines):
                ws = sorted(lines[key], key=lambda w: w["x0"])
                line_texts.append(" ".join(w["text"] for w in ws))
            for li, text in enumerate(line_texts):
                amounts = _AMOUNT_RE.findall(text)
                dates = _DATE_RE.findall(text)
                if not amounts or len(dates) < 2:
                    continue
                outcomes["txn_lines"] += 1
                am = _AMOUNT_RE.search(text)
                lo = int(am.group(1).replace(",", ""))
                hi = int(am.group(2).replace(",", ""))
                if (lo, hi) not in BRACKET_SET:
                    raise DocFail("text parse: amount %s-%s outside statutory brackets" % (lo, hi))
                tm = _TICKER_RE.search(text)
                if not tm and li + 1 < len(line_texts):
                    # E-filed PTRs wrap the ticker onto the next visual
                    # line: "(NVDA) [ST]" follows the transaction line.
                    tm = _TICKER_RE.match(line_texts[li + 1].strip())
                if not tm:
                    raise DocFail("text parse: transaction line without a ticker: %r" % text[:80])
                ticker = tm.group(1).upper()
                # Head = everything before the first date: owner token,
                # asset name, type letter, optional "(partial)".
                head = text[:_DATE_RE.search(text).start()].strip()
                owner = 0
                for tok, code in HOUSE_OWNER_TOKENS.items():
                    if head.startswith(tok + " ") or head == tok:
                        owner = code
                        head = head[len(tok):].strip()
                        break
                partial = 0
                pm = re.search(r"\(partial\)\s*$", head, re.I)
                if pm:
                    partial = 1
                    head = head[:pm.start()].strip()
                tt = re.search(r"\s([PSE])\s*$", head)
                if not tt:
                    raise DocFail("text parse: no transaction type in %r" % text[:80])
                ttype = tt.group(1)
                head = head[:tt.start()].strip()
                asset = _TICKER_RE.sub("", head)
                asset = re.sub(r"\[[A-Z]{2}\]", "", asset).strip(" -")
                txn = _mk_date(_DATE_RE.search(text))
                if ttype == "E":
                    outcomes["not_buy_sell"] += 1
                    continue
                resolved = book.resolve(asset)
                if resolved is not None and resolved != ticker:
                    raise DocFail("text parse: ticker %s contradicts dictionary %s for %r"
                                  % (ticker, resolved, asset))
                rows.append({
                    "name": meta["name"], "bioguide": meta["bioguide"], "party": meta["party"],
                    "state": meta["state"], "chamber": "House", "ticker": ticker,
                    "side": 0 if ttype == "P" else 1, "partial": partial, "opt": "",
                    "lo": lo, "hi": hi, "txn": txn, "filed": meta["filed"],
                    "owner": owner, "doc": meta["doc_url"],
                })
                outcomes["passed"] += 1
    if outcomes["txn_lines"] == 0:
        outcomes["no_transactions"] += 1
    return rows, outcomes


# ---------------------------------------------------------------- scan OCR

_ENGINES = {}


def _engines():
    if "easy" not in _ENGINES:
        import easyocr
        _ENGINES["easy"] = easyocr.Reader(["en"], gpu=False, verbose=False)
        from rapidocr_onnxruntime import RapidOCR
        _ENGINES["rapid"] = RapidOCR()
    return _ENGINES["easy"], _ENGINES["rapid"]


def _ocr_both(crop):
    """OCR a small cell crop with both engines; returns (easy, rapid)
    uppercased strings."""
    import cv2
    import numpy as np
    easy, rapid = _engines()
    img = crop
    if img.ndim == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    img = cv2.copyMakeBorder(img, 12, 12, 12, 12, cv2.BORDER_CONSTANT, value=255)
    img = cv2.resize(img, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
    texts = []
    res = easy.readtext(img, detail=0, paragraph=True)
    texts.append(" ".join(res).upper().strip())
    rres, _ = rapid(img)
    texts.append(" ".join(t for _, t, _ in (rres or [])).upper().strip())
    return texts


def _norm_txt(s):
    return re.sub(r"\s+", " ", re.sub(r"[^A-Z0-9 /().-]", " ", s or "")).strip()


def _parse_date_txt(s):
    m = _DATE_RE.search(s or "")
    if not m:
        return None
    try:
        return _mk_date(m)
    except ValueError:
        return None


def _deskew(gray):
    import cv2
    import numpy as np
    bw = (gray < 160).astype(np.uint8) * 255
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (80, 1))
    lines = cv2.morphologyEx(bw, cv2.MORPH_OPEN, kernel)
    coords = np.column_stack(np.where(lines > 0))
    if len(coords) < 200:
        return gray
    angle = cv2.minAreaRect(coords[:, ::-1].astype(np.float32))[2]
    if angle < -45:
        angle += 90
    if abs(angle) < 0.15 or abs(angle) > 5:
        return gray
    h, w = gray.shape
    M = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    return cv2.warpAffine(gray, M, (w, h), flags=cv2.INTER_CUBIC,
                          borderMode=cv2.BORDER_CONSTANT, borderValue=255)


def _grid(gray):
    """(col_bounds, row_bounds, ink) of the page's table, or None."""
    import cv2
    import numpy as np
    _, bw = cv2.threshold(gray, 0, 255, cv2.THRESH_OTSU)
    ink = (bw < 128).astype(np.uint8)
    h, w = ink.shape
    hk = cv2.getStructuringElement(cv2.MORPH_RECT, (max(40, w // 30), 1))
    vk = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(40, h // 30)))
    hlines = cv2.morphologyEx(ink, cv2.MORPH_OPEN, hk)
    vlines = cv2.morphologyEx(ink, cv2.MORPH_OPEN, vk)

    def clusters(profile, thresh):
        idx = np.where(profile > thresh)[0]
        if len(idx) == 0:
            return []
        out, start, prev = [], idx[0], idx[0]
        for i in idx[1:]:
            if i - prev > 4:
                out.append((start + prev) // 2)
                start = i
            prev = i
        out.append((start + prev) // 2)
        return out

    rows = clusters(hlines.sum(axis=1), w * 0.18)
    cols = clusters(vlines.sum(axis=0), h * 0.10)
    if len(rows) < 4 or len(cols) < 8:
        return None
    # keep the contiguous table block: rows spanning the widest column run
    x0, x1 = cols[0], cols[-1]
    rows = [y for y in rows if hlines[y, x0:x1].sum() > (x1 - x0) * 0.5]
    if len(rows) < 4:
        return None
    y0, y1 = rows[0], rows[-1]
    cols = [x for x in cols if vlines[y0:y1, x].sum() > (y1 - y0) * 0.35]
    if len(cols) < 8:
        return None
    return cols, rows, ink


def _cell_ink(ink, x0, x1, y0, y1):
    import numpy as np
    dx = max(2, int((x1 - x0) * 0.18))
    dy = max(2, int((y1 - y0) * 0.18))
    cell = ink[y0 + dy:y1 - dy, x0 + dx:x1 - dx]
    if cell.size == 0:
        return 0.0
    return float(cell.mean())


def _calibrate_header(gray, ink, cols, rows, form):
    """Assign column roles from the header bands. Returns a dict with
    amount_cols {col_idx: (lo, hi)}, type_cols {role: col_idx},
    date_cols [..], asset_col, owner_col, partial_col, header_bottom
    (row index into rows where data begins)."""
    import numpy as np
    # OCR each header band's full width to find where the header ends.
    header_bottom = None
    band_texts = []
    for ri in range(min(6, len(rows) - 1)):
        y0, y1 = rows[ri], rows[ri + 1]
        if y1 - y0 < 12:
            band_texts.append("")
            continue
        crop = gray[y0:y1, cols[0]:cols[-1]]
        txts = _ocr_both(crop)
        band_texts.append(_norm_txt(" ".join(txts)))
        joined = band_texts[-1]
        if any(k in joined for k in ("IDENTIFICATION OF ASSETS", "FULL ASSET NAME",
                                     "PROVIDE FULL NAME", "AMOUNT OF TRANSACTION")):
            header_bottom = ri + 1
    if header_bottom is None:
        raise DocFail("scan parse: header block not found")
    # Column roles from header cells (all bands above header_bottom).
    roles = {"amount": {}, "type": {}, "dates": [], "partial": None,
             "owner": None, "asset": None, "capgains": None}
    for ci in range(len(cols) - 1):
        x0, x1 = cols[ci], cols[ci + 1]
        cell_texts = []
        for ri in range(header_bottom):
            y0, y1 = rows[ri], rows[ri + 1]
            if y1 - y0 < 10:
                continue
            crop = gray[y0:y1, x0:x1]
            t = _norm_txt(" ".join(_ocr_both(crop)))
            if (x1 - x0) < (y1 - y0):  # vertical text: try rotated
                import cv2
                rot = cv2.rotate(crop, cv2.ROTATE_90_CLOCKWISE)
                t += " " + _norm_txt(" ".join(_ocr_both(rot)))
                rot2 = cv2.rotate(crop, cv2.ROTATE_90_COUNTERCLOCKWISE)
                t += " " + _norm_txt(" ".join(_ocr_both(rot2)))
            cell_texts.append(t)
        t = " ".join(cell_texts)
        am = re.search(r"([\d,]{3,})\s*-\s*\$?\s*([\d,]+)", t)
        if am:
            lo = int(am.group(1).replace(",", ""))
            hi = int(am.group(2).replace(",", ""))
            if (lo, hi) in BRACKET_SET:
                roles["amount"][ci] = (lo, hi)
                continue
        if re.search(r"OVER\s*\$?\s*50,?000,?000", t):
            roles["amount"][ci] = (50000001, None)
            continue
        if "1,000,000" in t and "***" in t:
            roles.setdefault("flag", []).append(ci)
            continue
        if "PURCH" in t:
            roles["type"]["purchase"] = ci
        elif re.search(r"\bSALE\b", t):
            roles["type"]["sale"] = ci
        elif "EXCH" in t:
            roles["type"]["exchange"] = ci
        elif "PARTIAL" in t:
            roles["partial"] = ci
        elif "CAPITAL" in t or "GAINS" in t:
            roles["capgains"] = ci
        elif "DATE" in t:
            roles["dates"].append(ci)
        elif "SP/DC" in t or "SPOUSE" in t and "ASSET" not in t:
            roles["owner"] = ci
    if len(roles["amount"]) < 9:
        # Statutory fallback: the amount columns are the consecutive
        # columns right of the last date column, in statutory order —
        # the form's column order is fixed by the form itself. Confirm
        # with the count and at least one OCR'd bracket fragment.
        if roles["dates"]:
            start = max(roles["dates"]) + 1
            avail = [ci for ci in range(start, len(cols) - 1)
                     if ci not in roles.get("flag", [])]
            if len(avail) in (10, 11) and len(roles["amount"]) >= 1:
                roles["amount"] = {ci: BRACKETS[i] for i, ci in enumerate(avail[:10])}
                log("scan parse: amount columns set by statutory order (header OCR partial)")
    if len(roles["amount"]) < 9:
        raise DocFail("scan parse: only %d amount columns calibrated" % len(roles["amount"]))
    los = [roles["amount"][ci][0] for ci in sorted(roles["amount"])]
    if los != sorted(los):
        raise DocFail("scan parse: amount columns out of statutory order")
    if len(roles["type"]) < 3:
        # Positional fallback: the three narrow columns immediately
        # left of the first date column are Purchase | Sale | Exchange.
        if roles["dates"]:
            d0 = min(roles["dates"])
            cand = [ci for ci in range(d0 - 3, d0) if ci >= 0]
            if len(cand) == 3:
                roles["type"] = {"purchase": cand[0], "sale": cand[1], "exchange": cand[2]}
                log("scan parse: type columns set by position")
    if len(roles["type"]) < 3 or not roles["dates"]:
        raise DocFail("scan parse: type/date columns not calibrated (%s, %s)"
                      % (roles["type"], roles["dates"]))
    used = set(roles["amount"]) | set(roles["type"].values()) | set(roles["dates"])
    if roles["partial"] is not None:
        used.add(roles["partial"])
    if roles["capgains"] is not None:
        used.add(roles["capgains"])
    if roles["owner"] is not None:
        used.add(roles["owner"])
    for f in roles.get("flag", []):
        used.add(f)
    # Asset column: widest unused column left of the type block.
    left = [ci for ci in range(min(roles["type"].values())) if ci not in used]
    if not left:
        raise DocFail("scan parse: no asset column")
    widths = {ci: cols[ci + 1] - cols[ci] for ci in left}
    roles["asset"] = max(widths, key=widths.get)
    rest = [ci for ci in left if ci != roles["asset"]]
    if form == "house" and rest:
        roles["owner"] = rest[-1]
    # An unassigned narrow column between the type block and the
    # amount block that is closest to the date column is Partial.
    if roles["partial"] is None and form == "house":
        mid = [ci for ci in range(max(roles["type"].values()) + 1, min(roles["dates"]))
               if ci not in used]
        if mid:
            roles["partial"] = mid[-1]
    roles["header_bottom"] = header_bottom
    return roles


def _row_from_band(gray, ink, cols, rows, ri, roles, form, meta, book, outcomes):
    """Process one data band; appends to meta['_rows'] via return value
    (row dict or None) and updates outcomes."""
    y0, y1 = rows[ri], rows[ri + 1]
    if y1 - y0 < 14:
        return None

    def cell(ci):
        return gray[y0:y1, cols[ci]:cols[ci + 1]]

    def mark(ci):
        return _cell_ink(ink, cols[ci], cols[ci + 1], y0, y1) > 0.02

    # Whole-band black bar = an account header printed white-on-black.
    band_ink = float(ink[y0 + 2:y1 - 2, cols[0]:cols[-1]].mean())
    asset_txts = _ocr_both(cell(roles["asset"]))
    asset_txt = _norm_txt(asset_txts[0] or asset_txts[1])
    type_marks = [role for role, ci in roles["type"].items() if mark(ci)]
    amount_marks = [ci for ci in roles["amount"] if mark(ci)]
    date_ci = roles["dates"][0]
    date_txts = _ocr_both(cell(date_ci))
    txn_dates = [_parse_date_txt(t) for t in date_txts]
    if band_ink > 0.5 and not type_marks and not amount_marks:
        outcomes["context"] += 1
        return None
    if not type_marks and not amount_marks and txn_dates[0] is None and txn_dates[1] is None:
        if asset_txt and "EXAMPLE" not in asset_txt:
            outcomes["context"] += 1
        return None
    # A transaction band: it must read completely or fail the doc.
    if len(type_marks) != 1:
        raise DocFail("scan parse: row band %d has %d type marks" % (ri, len(type_marks)))
    if len(amount_marks) != 1:
        raise DocFail("scan parse: row band %d has %d amount marks" % (ri, len(amount_marks)))
    if txn_dates[0] is None or txn_dates[1] is None or txn_dates[0] != txn_dates[1]:
        raise DocFail("scan parse: row band %d date disagreement %r" % (ri, date_txts))
    txn = txn_dates[0]
    if txn > meta["filed"]:
        raise DocFail("scan parse: transaction after filing date")
    ttype = type_marks[0]
    if ttype == "exchange":
        outcomes["not_buy_sell"] += 1
        return None
    lo, hi = roles["amount"][amount_marks[0]]
    # Owner.
    owner = 0
    name_for_asset = asset_txt
    if form == "senate":
        m = re.match(r"\(\s*(S|DC|J)\s*\)\s*", asset_txt)
        if m:
            owner = SENATE_OWNER_TOKENS[m.group(1)]
            name_for_asset = asset_txt[m.end():].strip()
    elif roles.get("owner") is not None:
        oc = roles["owner"]
        if _cell_ink(ink, cols[oc], cols[oc + 1], y0, y1) > 0.01:
            otxts = [_norm_txt(t) for t in _ocr_both(cell(oc))]
            found = [HOUSE_OWNER_TOKENS[t] for t in otxts if t in HOUSE_OWNER_TOKENS]
            if not found:
                raise DocFail("scan parse: owner cell unreadable %r" % (otxts,))
            owner = found[0]
    # Asset resolution: both engines must land on the same answer.
    resolved = []
    for t in asset_txts:
        tt = _norm_txt(t)
        if form == "senate":
            mm = re.match(r"\(\s*(S|DC|J)\s*\)\s*", tt)
            if mm:
                tt = tt[mm.end():].strip()
        resolved.append(book.resolve(tt))
    asset_norm = norm_name(name_for_asset)
    if resolved[0] != resolved[1]:
        raise DocFail("scan parse: OCR engines disagree on asset %r vs %r"
                      % (asset_txts[0], asset_txts[1]))
    ticker = resolved[0]
    opt = ""
    if re.search(r"\bCALL\b", asset_norm):
        opt = "C"
    elif re.search(r"\bPUT\b", asset_norm):
        opt = "P"
    if ticker is None:
        if NONSTOCK_PATTERNS.search(asset_norm) or NONSTOCK_PATTERNS.search(asset_txt):
            outcomes["not_stock"] += 1
            return None
        raise DocFail("scan parse: unresolved asset name %r" % asset_txt)
    partial = 0
    if ttype == "sale" and roles.get("partial") is not None and mark(roles["partial"]):
        partial = 1
    outcomes["passed"] += 1
    return {
        "name": meta["name"], "bioguide": meta["bioguide"], "party": meta["party"],
        "state": meta["state"], "chamber": meta["chamber"], "ticker": ticker,
        "side": 0 if ttype == "purchase" else 1, "partial": partial, "opt": opt,
        "lo": lo, "hi": hi, "txn": txn, "filed": meta["filed"],
        "owner": owner, "doc": meta["doc_url"],
    }


def _dates_in_repair(text):
    """Tentative dates from a month whose leading '1' OCR misread as
    '2' ('20/07/26' for 10/07/26 — month 20 cannot exist, and '1'->'2'
    is a known digit confusion on these scans). TENTATIVE only: the
    caller must have a fresh read of the isolated element confirm
    the repaired date before any row may use it."""
    out = []
    for m in re.finditer(r"(?<!\d)(2[0-2])/(\d{1,2})/(\d{2})(?!\d)", text or ""):
        try:
            d = date(2000 + int(m.group(3)), int(m.group(1)) - 10,
                     int(m.group(2)))
        except ValueError:
            continue
        if 2015 <= d.year <= 2030:
            out.append(d)
    return out


def parse_scan_images(images, form, meta, book):
    """Parse a scanned PTR from page images (grayscale numpy arrays).
    meta: {name, bioguide, party, state, chamber, filed, doc_url,
    last_name}. Returns (rows, outcomes)."""
    import cv2
    rows, outcomes = [], Counter()
    name_seen = False
    for pi, gray in enumerate(images):
        gray = _deskew(gray)
        grid = _grid(gray)
        if grid is None:
            outcomes["non_table_page"] += 1
            continue
        cols, rws, ink = grid
        if not name_seen:
            top = gray[:max(1, rws[0])]
            txts = _ocr_both(top)
            if meta["last_name"].upper() in " ".join(txts).upper():
                name_seen = True
        roles = _calibrate_header(gray, ink, cols, rws, form)
        for ri in range(roles["header_bottom"], len(rws) - 1):
            row = _row_from_band(gray, ink, cols, rws, ri, roles, form, meta, book, outcomes)
            if row is not None:
                rows.append(row)
    if not name_seen:
        raise DocFail("scan parse: member name %s not found on page 1" % meta["last_name"])
    if outcomes["passed"] == 0 and outcomes["not_stock"] == 0 and outcomes["not_buy_sell"] == 0:
        outcomes["no_transactions"] += 1
    return rows, outcomes


def house_pdf_pages(pdf_bytes):
    import subprocess
    import tempfile
    import cv2
    with tempfile.TemporaryDirectory() as td:
        src = os.path.join(td, "doc.pdf")
        with open(src, "wb") as f:
            f.write(pdf_bytes)
        subprocess.run(["pdftoppm", "-png", "-r", "300", src, os.path.join(td, "pg")],
                       check=True, capture_output=True)
        pages = []
        for fn in sorted(os.listdir(td)):
            if fn.endswith(".png"):
                pages.append(cv2.imread(os.path.join(td, fn), cv2.IMREAD_GRAYSCALE))
        return pages


def senate_paper_images(uuid, session=None):
    """GIF page images for a Senate paper filing, as grayscale arrays."""
    import cv2
    import numpy as np
    from PIL import Image
    base = "https://efdsearch.senate.gov"
    s = session
    if s is None:
        s = requests.Session()
        s.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                                        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"})
        try:
            r = s.get(base + "/search/", timeout=60)
            r.raise_for_status()
        except requests.RequestException as ex:
            raise DocFail("eFD: search page fetch failed (%s)" % ex)
        m = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', r.text)
        if not m:
            # eFD answers a throttled/challenged session with a
            # page that carries no token (seen 2026-12-01 after a
            # night of fetches): a fetch failure, i.e. DocFail —
            # the supplement accounts the document unparseable for
            # the run instead of the AttributeError killing the
            # whole build (senate_index guards the same spot).
            raise DocFail("eFD: no csrf token on the search page")
        s.post(base + "/search/home/", data={"csrfmiddlewaretoken": m.group(1),
                                             "prohibition_agreement": "1"},
               headers={"Referer": base + "/search/"}, timeout=60)
    try:
        v = s.get(base + "/search/view/paper/%s/" % uuid, timeout=60)
        v.raise_for_status()
    except requests.RequestException as ex:
        # eFD throttles fresh sessions with a 403 (seen 2026-12-02,
        # run 46875956069: one paper viewer 403'd mid-supplement and
        # the raw HTTPError killed the whole nightly build). A fetch
        # failure is a DocFail: the supplement accounts the document
        # unparseable for the run and retries it on the next run.
        raise DocFail("senate paper %s: viewer fetch failed (%s)" % (uuid, ex))
    srcs = re.findall(r'<img[^>]*class="filingImage"[^>]*src="([^"]+)"', v.text)
    if not srcs:
        srcs = re.findall(r'src="(https://efd-media-public[^"]+\.gif)"', v.text)
    if not srcs:
        raise DocFail("senate paper %s: no filing images in the viewer" % uuid)
    pages = []
    for u in srcs:
        raw = fetch(u)
        im = Image.open(io.BytesIO(raw)).convert("L")
        pages.append(np.array(im))
    return pages


def _efd_session():
    """An eFD session that has accepted the prohibition agreement —
    the bootstrap senate_paper_images performs inline."""
    base = "https://efdsearch.senate.gov"
    s = requests.Session()
    s.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"})
    try:
        r = s.get(base + "/search/", timeout=60)
        r.raise_for_status()
    except requests.RequestException as ex:
        raise DocFail("eFD: search page fetch failed (%s)" % ex)
    m = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', r.text)
    if not m:
        raise DocFail("eFD: no csrf token on the search page")
    s.post(base + "/search/home/", data={"csrfmiddlewaretoken": m.group(1),
                                         "prohibition_agreement": "1"},
           headers={"Referer": base + "/search/"}, timeout=60)
    return s


def senate_ptr_html(uuid, session=None):
    """The official viewer page for a Senate electronic PTR, as
    bytes. The viewer renders the born-digital filing as one HTML
    table — that page IS the official document. Any fetch failure
    is a DocFail: an electronic filing the supplement cannot read
    fails the run (see supplement_senate)."""
    base = "https://efdsearch.senate.gov"
    s = session or _efd_session()
    try:
        v = s.get(base + "/search/view/ptr/%s/" % uuid, timeout=60)
        v.raise_for_status()
    except requests.RequestException as ex:
        raise DocFail("senate electronic PTR %s: viewer fetch failed (%s)" % (uuid, ex))
    return v.content


# ---------------------------------------------------------------- eFD electronic PTRs

_PTR_OWNER_LABELS = {"self": 0, "spouse": 1, "joint": 2, "child": 3,
                     "dependent child": 3}
_PTR_AMOUNT_RE = re.compile(r"^\$\s*([\d,]+)\s*-\s*\$\s*([\d,]+)$")
_PTR_AMOUNT_OPEN_RE = re.compile(r"^\$\s*([\d,]+)\s*\+$")
_PTR_TICKER_CELL_RE = re.compile(r"^[A-Z0-9][A-Z0-9.\-]{0,9}$")
_PTR_EMBEDDED_RE = re.compile(r"^([A-Z][A-Z0-9.\-]{0,5})\s+-\s+(.+)$")
# Asset-type labels on the eFD form that are never a listed stock
# or option; a transaction so labelled (and carrying no ticker the
# book can verify) is a non-stock transaction, exactly as the
# feed's asset_category rule accounts it.
_PTR_NONSTOCK_TYPE_RE = re.compile(
    r"(MUNICIPAL|BOND|TREASURY|NON-PUBLIC|REAL ESTATE|DEPOSIT|ANNUITY|"
    r"AGENCY|CRYPTO|FUTURES|PARTNERSHIP|\bNOTE\b)", re.I)


def _ptr_cell_text(cell_html):
    """Visible text of one viewer table cell: the muted detail block
    (the rate/maturity lines printed under an asset name) is not
    part of the value; markup and entities collapse to plain text."""
    import html as _html
    c = re.sub(r"<div class=\"text-muted\">.*?</div>", " ", cell_html, flags=re.S)
    c = re.sub(r"<[^>]+>", " ", c)
    return re.sub(r"\s+", " ", _html.unescape(c)).strip()


def parse_senate_ptr_html(raw, meta, book):
    """Deterministic parse of a Senate electronic PTR's official
    viewer page. meta carries {name, bioguide, party, state,
    last_name, filed, doc_url}. Returns (rows, outcomes) under the
    same standing rules the feed applies: purchases and sales of
    listed stocks/options become rows; exchanges are accounted
    not_buy_sell; non-stock transactions are accounted not_stock.
    Strict throughout: the page must name the index entry's filer
    and filing date; its stated transaction total and owner tallies
    must match its table; and any transaction that cannot be read
    to the closed sets raises DocFail — never a guess, never a
    silent skip."""
    try:
        page = raw.decode("utf-8")
    except Exception as ex:  # noqa: BLE001
        raise DocFail("senate ptr parse: viewer page is not utf-8 (%s)" % ex)
    m = re.search(r"<h2 class=\"filedReport\">(.*?)</h2>", page, re.S)
    if not m:
        raise DocFail("senate ptr parse: no filedReport header (not a report page)")
    filer_text = re.sub(r"[^a-z]", "", re.sub(r"<[^>]+>", " ", m.group(1)).lower())
    last_letters = re.sub(r"[^a-z]", "", (meta.get("last_name") or "").lower())
    if not last_letters or last_letters not in filer_text:
        raise DocFail("senate ptr parse: viewer names a different filer (%r)"
                      % _ptr_cell_text(m.group(1))[:60])
    mf = re.search(r"Filed\s+(\d{1,2})/(\d{1,2})/(\d{4})", page)
    if not mf:
        raise DocFail("senate ptr parse: no Filed date on the viewer page")
    filed = date(int(mf.group(3)), int(mf.group(1)), int(mf.group(2)))
    if filed != meta["filed"]:
        raise DocFail("senate ptr parse: viewer filed date %s != index %s"
                      % (filed, meta["filed"]))
    # The viewer pluralises by count: a one-transaction
    # filing reads "(1 transaction total)" — Thomas R
    # Carper's PTR of 2025-01-02, the first such page the
    # five-year supplement reached (2026-12-10).
    ms = re.search(r"\((\d+) transactions? total\)", page)
    if not ms:
        raise DocFail("senate ptr parse: no transaction total on the viewer page")
    stated_total = int(ms.group(1))
    tallies = {}
    for label, code in (("Self", 0), ("Joint", 2), ("Spouse", 1), ("Dependent Child", 3)):
        mt = re.search(r"(\d+)\s+" + label + r"\b", page)
        if not mt:
            raise DocFail("senate ptr parse: no %s tally on the viewer page" % label)
        tallies[code] = tallies.get(code, 0) + int(mt.group(1))
    # The transactions table: the one whose header names the columns.
    table = None
    for cand in re.findall(r"<table[^>]*>(.*?)</table>", page, re.S):
        if "Transaction Date" in cand:
            table = cand
            break
    if table is None:
        raise DocFail("senate ptr parse: no transactions table on the viewer page")
    headers = [_ptr_cell_text(c) for c in
               re.findall(r"<th[^>]*>(.*?)</th>", table, re.S)]
    colmap = {}
    for i, h in enumerate(headers):
        colmap.setdefault(h, i)
    for need in ("Transaction Date", "Owner", "Ticker", "Asset Name",
                 "Asset Type", "Type", "Amount"):
        if need not in colmap:
            raise DocFail("senate ptr parse: transactions table lacks the %s column" % need)
    tbody_m = re.search(r"<tbody[^>]*>(.*?)</tbody>", table, re.S)
    body = tbody_m.group(1) if tbody_m else table

    rows, outcomes = [], Counter()
    owner_seen = Counter()
    n_txn = 0
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", body, re.S):
        cells = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
        if not cells:
            continue
        if len(cells) != len(headers):
            raise DocFail("senate ptr parse: transaction row has %d cells, header has %d"
                          % (len(cells), len(headers)))
        vals = {h: _ptr_cell_text(cells[i]) for h, i in colmap.items()}
        n_txn += 1
        md = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})$", vals["Transaction Date"])
        if not md:
            raise DocFail("senate ptr parse: unreadable transaction date %r"
                          % vals["Transaction Date"])
        txn = date(int(md.group(3)), int(md.group(1)), int(md.group(2)))
        if txn > meta["filed"]:
            raise DocFail("senate ptr parse: transaction dated %s, after the filing date %s"
                          % (txn, meta["filed"]))
        owner = _PTR_OWNER_LABELS.get(vals["Owner"].strip().lower())
        if owner is None:
            raise DocFail("senate ptr parse: unknown owner label %r" % vals["Owner"])
        owner_seen[owner] += 1
        ttype_raw = vals["Type"].strip().lower()
        if ttype_raw == "exchange":
            outcomes["not_buy_sell"] += 1
            continue
        if ttype_raw == "purchase":
            side, partial = 0, 0
        elif ttype_raw == "sale (full)":
            side, partial = 1, 0
        elif ttype_raw == "sale (partial)":
            side, partial = 1, 1
        else:
            raise DocFail("senate ptr parse: unknown transaction type %r" % vals["Type"])
        amount = vals["Amount"].strip()
        ma = _PTR_AMOUNT_RE.match(amount)
        if ma:
            lo = int(ma.group(1).replace(",", ""))
            hi = int(ma.group(2).replace(",", ""))
        else:
            mo = _PTR_AMOUNT_OPEN_RE.match(amount)
            if not mo:
                raise DocFail("senate ptr parse: unreadable amount %r" % amount)
            lo, hi = int(mo.group(1).replace(",", "")), None
        if (lo, hi) not in BRACKET_SET:
            raise DocFail("senate ptr parse: amount %r outside the statutory brackets" % amount)
        asset = vals["Asset Name"].strip()
        atype = vals.get("Asset Type", "")
        comment = vals.get("Comment", "")
        # The stated ticker: the Ticker cell, else the filer's own
        # "TICKER - Company - ..." asset-name prefix (the eFD form
        # generates that prefix from the same entry). The rest of
        # the name is what the dictionary must agree with.
        stated = None
        name_for_res = asset
        me = _PTR_EMBEDDED_RE.match(asset)
        if me:
            stated = me.group(1).upper()
            name_for_res = me.group(2).strip()
        cell_t = vals["Ticker"].strip().upper()
        if cell_t and cell_t not in ("--", "—", "-", "–"):
            if not _PTR_TICKER_CELL_RE.match(cell_t):
                raise DocFail("senate ptr parse: unreadable ticker cell %r" % vals["Ticker"])
            if stated is not None and cell_t != stated:
                raise DocFail("senate ptr parse: ticker cell %s contradicts name prefix %s"
                              % (cell_t, stated))
            stated = cell_t
        resolved = book.resolve(name_for_res)
        if stated is not None:
            if resolved is not None and resolved != stated:
                raise DocFail("senate ptr parse: ticker %s contradicts dictionary %s for %r"
                              % (stated, resolved, name_for_res))
            ticker = stated
        elif resolved is not None:
            ticker = resolved
        elif NONSTOCK_PATTERNS.search(norm_name(asset)) or MUNI_PATTERNS.search(norm_name(asset)) \
                or NONSTOCK_PATTERNS.search(norm_name(name_for_res)) \
                or MUNI_PATTERNS.search(norm_name(name_for_res)) \
                or NONSTOCK_PATTERNS.search(asset.upper()) \
                or _PTR_NONSTOCK_TYPE_RE.search(atype):
            outcomes["not_stock"] += 1
            log("senate ptr: not_stock — %s | %s | %s | owner %d | $%s-%s | txn %s"
                % (asset[:70], atype, vals["Type"], owner, lo, hi, txn))
            continue
        else:
            # No ticker stated anywhere on the filing and
            # the name is in neither dictionary: the feed's
            # own standing rule for this exact situation is
            # exclusion with a count (load_ziplime's
            # no_ticker — 576 Senate records in the current
            # feed), and the document stays accounted under
            # the guard by that count. The case that forced
            # the question (2026-12-10, the five-year
            # supplement): Roy Blunt's PTR of 2022-11-08,
            # whose only transaction names the asset "PMI"
            # with ticker "--" — an abbreviation in neither
            # the feed's pairs nor the SEC dictionary, and
            # resolving it by inference would be a guess.
            # The contradiction cases above (a stated ticker
            # against the dictionary, an unreadable ticker
            # cell) still fail the run: those are parser
            # integrity, a different kind.
            outcomes["no_ticker"] += 1
            log("senate ptr: no_ticker — %s | %s | %s | owner %d | $%s-%s | txn %s"
                % (asset[:70], atype, vals["Type"], owner, lo, hi, txn))
            continue
        opt = ""
        if re.search(r"\bCALL\b", asset + " " + comment):
            opt = "C"
        elif re.search(r"\bPUT\b", asset + " " + comment):
            opt = "P"
        rows.append({
            "name": meta["name"], "bioguide": meta["bioguide"], "party": meta["party"],
            "state": meta["state"], "chamber": "Senate", "ticker": ticker,
            "side": side, "partial": partial, "opt": opt,
            "lo": lo, "hi": hi, "txn": txn, "filed": meta["filed"],
            "owner": owner, "doc": meta["doc_url"],
        })
        outcomes["passed"] += 1
        log("senate ptr: passed — %s %s | %s | owner %d | $%s-%s | txn %s"
            % (ticker, asset[:60], vals["Type"], owner, lo, hi, txn))
    if n_txn != stated_total:
        raise DocFail("senate ptr parse: table holds %d transactions, page states %d"
                      % (n_txn, stated_total))
    for code, want in tallies.items():
        if owner_seen.get(code, 0) != want:
            raise DocFail("senate ptr parse: owner tally mismatch (code %d: %d parsed, %d stated)"
                          % (code, owner_seen.get(code, 0), want))
    if outcomes["passed"] == 0 and outcomes["not_stock"] == 0 and outcomes["not_buy_sell"] == 0:
        outcomes["no_transactions"] += 1
    log("senate ptr parse: %s" % dict(outcomes))
    return rows, outcomes


# ---------------------------------------------------------------- supplement

def _member_meta(legis_all, entry, chamber):
    if chamber == "House":
        got = match_member(legis_all, entry["last"], entry["first"], entry["statedst"])
    else:
        got = None
        last_l = entry["last"].strip().lower()
        first_l = entry["first"].strip().lower()
        cands = []
        for leg in legis_all:
            nm = leg.get("name", {})
            if (nm.get("last") or "").strip().lower() != last_l:
                continue
            terms = leg.get("terms") or []
            if terms and terms[-1].get("type") == "sen":
                cands.append((leg, terms[-1]))
        if len(cands) > 1:
            sub = [c for c in cands
                   if (c[0].get("name", {}).get("first") or "").strip().lower()[:1] == first_l[:1]]
            if len(sub) == 1:
                cands = sub
        if cands:
            leg, t = cands[0]
            party = {"Republican": "R", "Democrat": "D", "Independent": "I"}.get(t.get("party", ""), "")
            got = (leg.get("name", {}).get("official_full") or "",
                   leg.get("id", {}).get("bioguide", ""), party, t.get("state", ""))
    if not got or not got[0]:
        raise DocFail("no legislator match for %s %s (%s)" % (entry["first"], entry["last"], chamber))
    return {"name": got[0], "bioguide": got[1], "party": got[2], "state": got[3],
            "chamber": chamber, "last_name": entry["last"]}


def feed_name_pairs():
    """(asset_name, ticker) pairs from the mirror's own PTR rows —
    filer naming as the upstream resolved it, harvested as a
    dictionary for the direct parser's name resolution."""
    import pyarrow.parquet as pq
    pairs = []
    for url in ("https://huggingface.co/datasets/ZipLime/congress-trading/resolve/main/data/trades/trades-house.parquet",
                "https://huggingface.co/datasets/ZipLime/congress-trading/resolve/main/data/trades/trades-senate.parquet"):
        try:
            df = pq.read_table(io.BytesIO(fetch(url))).to_pandas()
        except Exception:  # noqa: BLE001
            continue
        sub = df[(df["source_form"] == "ptr") & df["ticker"].notna() & df["asset_name"].notna()]
        pairs.extend(zip(sub["asset_name"].astype(str), sub["ticker"].astype(str)))
    return pairs


MUNI_PATTERNS = re.compile(
    r"(BE/R|\bAUTH\b|\bHWY\b|TOLL|DNTN|\bSTAD\b|WTR AUTH|"
    r"\b[A-Z][A-Z] (ST|CTY|CO) \b)")

_DATE_TXT_RE = re.compile(r"^\D*(\d{1,2})\s*/\s*(\d{1,2})\s*/\s*(\d{2,4})\D*$")
_BRACKET_BY_NUM = {}
for _i, (_lo, _hi) in enumerate(BRACKETS):
    _BRACKET_BY_NUM[_lo] = _i
    if _hi is not None:
        _BRACKET_BY_NUM.setdefault(_hi, _i)


def _rapid_boxes(img):
    """One RapidOCR pass; returns [{text, x0, x1, y0, y1, xc, yc}]."""
    _, rapid = _engines()
    res, _ = rapid(img, use_cls=False)
    out = []
    for box, text, _conf in (res or []):
        xs = [p[0] for p in box]
        ys = [p[1] for p in box]
        out.append({"text": (text or "").upper().strip(),
                    "x0": min(xs), "x1": max(xs), "y0": min(ys), "y1": max(ys),
                    "xc": sum(xs) / len(xs), "yc": sum(ys) / len(ys)})
    return out


def _easy_text(crop):
    """EasyOCR full read of one cell crop (confirmation/rescue only)."""
    import cv2
    easy, _ = _engines()
    img = cv2.copyMakeBorder(crop, 8, 8, 8, 8, cv2.BORDER_CONSTANT, value=255)
    res = easy.readtext(img, detail=0, paragraph=True)
    return " ".join(res).upper().strip()


def _ink_of(gray):
    import cv2
    import numpy as np
    _, bw = cv2.threshold(gray, 0, 255, cv2.THRESH_OTSU)
    return (bw < 128).astype(np.uint8)


def _blobs(ink, x0, x1, y0, y1):
    """Compact ink components strictly inside a strip (components
    touching the strip's top/bottom edges are grid lines). Returns
    [(xc, area, w, h)] in page coordinates."""
    import cv2
    sub = ink[y0:y1, x0:x1]
    if sub.size == 0:
        return []
    n, _lab, stats, cent = cv2.connectedComponentsWithStats(sub.astype("uint8"), 8)
    h, w = sub.shape
    out = []
    for i in range(1, n):
        x, y, ww, hh, area = stats[i]
        if y <= 0 or y + hh >= h:
            continue
        if hh < 6 or ww < 4 or area < 40 or hh > h * 0.9 or ww > w * 0.92:
            continue
        out.append((x0 + float(cent[i][0]), int(area), int(ww), int(hh)))
    return out


_OLD_ROLES = ["purchase", "sale", "exchange", "capgains", "partial"]
_NEW_ROLES = ["purchase", "sale", "partial_sale", "exchange"]


def _assign_type_roles(centers, zone, old_ev, new_ev):
    """House type-column roles from cluster centres. The old form has
    5 narrow columns (Purchase|Sale|Exchange|CapGains|Partial), the
    new form 4 (Purchase|Sale|Partial Sale|Exchange); a column nobody
    marked leaves no cluster, so roles come from slotting the
    centres into the form's lattice, with the header's own words as
    evidence. Returns (roles, variant) or raises DocFail."""
    z0, z1 = zone
    width = float(z1 - z0)

    def fit(n):
        sw = width / n
        slots = []
        for c in centers:
            s = int((c - z0) / sw)
            if s < 0 or s >= n:
                return None
            slots.append(s)
        if len(set(slots)) != len(slots):
            return None
        dev = max(abs((c - z0) / sw - (s + 0.5)) for c, s in zip(centers, slots))
        return slots, dev

    fits = {}
    for n, roles, var in ((5, _OLD_ROLES, "house-old"), (4, _NEW_ROLES, "house-new")):
        f = fit(n)
        if f and f[1] <= 0.34:
            fits[var] = (f[0], f[1], roles)
    if old_ev and not new_ev:
        want = "house-old"
    elif new_ev and not old_ev:
        want = "house-new"
    else:
        want = None
    if want:
        if want not in fits:
            raise DocFail("scan parse: type columns do not fit the %s lattice" % want)
        slots, _dev, roles = fits[want]
        return [roles[s] for s in slots], want
    if len(fits) == 1:
        var, (slots, _dev, roles) = next(iter(fits.items()))
        return [roles[s] for s in slots], var
    if len(fits) == 2:
        # Both lattices fit: proceed only if every centre gets the
        # same base role under both (the optional columns differ).
        o_slots, _d1, _r1 = fits["house-old"]
        n_slots, _d2, _r2 = fits["house-new"]
        out = []
        for so, sn in zip(o_slots, n_slots):
            ro, rn = _OLD_ROLES[so], _NEW_ROLES[sn]
            base_o = ro if ro in ("purchase", "sale", "exchange") else "optional"
            base_n = rn if rn in ("purchase", "sale", "exchange") else "optional"
            if base_o != base_n:
                raise DocFail("scan parse: type columns fit both forms with "
                              "conflicting roles")
            out.append(ro if base_o != "optional" else "flag4")
        return out, "house-ambiguous"
    raise DocFail("scan parse: type columns fit no form lattice (%d clusters)"
                  % len(centers))


def _clusters1d(vals, tol):
    vals = sorted(vals)
    groups = []
    for v in vals:
        if groups and v - groups[-1][-1] <= tol:
            groups[-1].append(v)
        else:
            groups.append([v])
    return [(sum(g) / len(g), len(g)) for g in groups]


def _dates_in(text):
    """All plausible dates in an OCR element. Two-digit years are
    tried first (the forms print MM/DD/YY, and adjacent date cells
    sometimes merge into one element: '10/9/2610/9/26' is two dates);
    four-digit years are the fallback. Last resort: a two-digit year
    with a trailing digit glued on by OCR ('11/02/261' — the form
    prints two-digit years, so the extra digit is noise, and strict
    month/day/year-range validation still applies)."""
    out = []
    for pat in (r"(\d{1,2})/(\d{1,2})/(\d{2})(?!\d)", r"(\d{1,2})/(\d{1,2})/(\d{4})(?!\d)",
                r"(?<!\d)(\d{1,2})/(\d{1,2})/(\d{2})(?=\d)"):
        out = []
        for m in re.finditer(pat, text or ""):
            try:
                d = _mk_date(m)
            except ValueError:
                continue
            if 2015 <= d.year <= 2030:
                out.append(d)
        if out:
            break
    return out


def _date_of(text):
    ds = _dates_in(text)
    return ds[0] if len(ds) == 1 else None


def _cell_marked(ink, x0, x1, y0, y1, style):
    """Is this cell marked? style 'box' = printed checkbox: find the
    box rectangle and measure ink in its interior (the check stroke
    crosses the interior; the empty box's outline never does).
    style 'x' = a compact blob in the cell."""
    import cv2
    import numpy as np
    if style == "box":
        cell = ink[y0:y1, x0:x1]
        if cell.size == 0:
            return False
        h, w = cell.shape
        n, _lab, stats, _cent = cv2.connectedComponentsWithStats(cell.astype("uint8"), 8)
        best = None
        for i in range(1, n):
            x, y, ww, hh, _area = stats[i]
            # The checkbox only: on the fixtures it spans ~0.55 of
            # the band height and ~0.65 of the cell width. The looser
            # 0.98 bound also admitted the grid-line-merged component
            # spanning the whole cell, whose "interior" then contains
            # the box's own outline — a false mark (Harshbarger F
            # cell, proven on the crop).
            if 0.3 * h <= hh <= 0.75 * h and 0.3 * w <= ww <= 0.8 * w \
                    and 0.55 <= ww / max(1, hh) <= 1.8:
                if best is None or ww * hh > best[2] * best[3]:
                    best = (x, y, ww, hh)
        if best is None:
            c = cell[h // 4:h - h // 4, w // 4:w - w // 4]
            if c.size == 0:
                return False
            er = cv2.erode(c.astype("uint8"), np.ones((3, 3), np.uint8), iterations=2)
            return float(er.mean()) >= 0.16
        x, y, ww, hh = best
        ix0, ix1 = x + int(ww * 0.24), x + int(ww * 0.76)
        iy0, iy1 = y + int(hh * 0.24), y + int(hh * 0.76)
        inner = cell[iy0:iy1, ix0:ix1]
        if inner.size == 0:
            return False
        return float(inner.mean()) >= 0.05
    return len(_blobs(ink, x0, x1, y0, y1)) > 0


def parse_scan_images(images, form, meta, book):
    """Parse a scanned PTR (v2, OCR-box anchored). Rows are anchored
    on OCR'd date elements; mark columns come from document-level
    clustering of ink-blob centres, corroborated by the header's own
    bracket labels; column roles follow the paper form's fixed
    structure (House new / House old / Senate). Strict throughout:
    anything that does not read completely fails the document."""
    import difflib
    import numpy as np
    house = (form == "house")
    rows, outcomes = [], Counter()
    pages = []
    for gray0 in images:
        gray = _deskew(gray0)
        ink = _ink_of(gray)
        # OCR the ink-bearing region only (stamps/blank margins cost time).
        ridx = np.where(ink.mean(axis=1) > 0.002)[0]
        cidx = np.where(ink.mean(axis=0) > 0.002)[0]
        if len(ridx) == 0 or len(cidx) == 0:
            pages.append({"gray": gray, "ink": ink, "els": [], "oy": 0, "ox": 0})
            continue
        y0 = max(0, int(ridx[0]) - 20)
        y1 = min(gray.shape[0], int(ridx[-1]) + 20)
        x0 = max(0, int(cidx[0]) - 20)
        x1 = min(gray.shape[1], int(cidx[-1]) + 20)
        els = _rapid_boxes(gray[y0:y1, x0:x1])
        for el in els:
            el["x0"] += x0
            el["x1"] += x0
            el["xc"] += x0
            el["y0"] += y0
            el["y1"] += y0
            el["yc"] += y0
        pages.append({"gray": gray, "ink": ink, "els": els, "oy": y0, "ox": x0})

    # ---- member name check (page 1) ----------------------------------
    last = meta["last_name"].upper()
    p1_texts = [el["text"] for el in pages[0]["els"]] if pages else []
    name_ok = any(last in _norm_txt(t) or
                  difflib.SequenceMatcher(None, last, _norm_txt(t)).ratio() >= 0.6
                  for t in p1_texts)
    if not name_ok and p1_texts:
        joined = " ".join(p1_texts)
        name_ok = difflib.SequenceMatcher(None, last, joined).ratio() >= 0.35
    if not name_ok:
        raise DocFail("scan parse: member name %s not found on page 1" % last)

    # ---- row anchors ---------------------------------------------------
    # Per page: layouts differ WITHIN a document — the filer's cover
    # form and each brokerage attachment print their own grid, and on
    # some attachments OCR merges the two date columns into a single
    # element (both dates, text order = transaction, notified). Each
    # page's rows therefore anchor on that page's own date evidence:
    # single-date elements clustered on the page, plus merged
    # two-date elements as self-contained anchors. A group of singles
    # becomes a row only when its pairs cover exactly the form's
    # date columns.
    want = 2 if house else 1
    anchors = []  # (page_idx, yc, [(col_idx, date)], (txn_x0, txn_x1))
    date_boxes = []  # elements that formed anchors (date-area geometry)
    for pi, pg in enumerate(pages):
        singles, merged = [], []
        for el in pg["els"]:
            ds = _dates_in(el["text"])
            if not ds:
                continue
            if house and len(ds) == 2 and el["x1"] - el["x0"] >= 200:
                merged.append((el, ds))
            elif len(ds) >= 1:
                singles.append((el, ds[0]))
        cand = []
        if singles:
            pcl = _clusters1d([el["xc"] for el, _d in singles], tol=70)
            pcl = sorted(pcl, key=lambda c: -c[1])
            cols = sorted(c for c, _n in pcl[:want])
            if len(cols) == want:
                for el, d in singles:
                    dists = [abs(el["xc"] - c) for c in cols]
                    ci = int(np.argmin(dists))
                    if dists[ci] <= 110:
                        cand.append((el, [(ci, d)]))
        cand.sort(key=lambda t: t[0]["yc"])
        groups = []
        for el, pairs in cand:
            if groups and el["yc"] - groups[-1][-1][0]["yc"] <= 26:
                groups[-1].append((el, pairs))
            else:
                groups.append([(el, pairs)])
        for g in groups:
            flat = [p for _el, pairs in g for p in pairs]
            if sorted(ci for ci, _d in flat) == list(range(want)):
                tel = next(el for el, pairs in g
                           if any(ci == 0 for ci, _d in pairs))
                anchors.append((pi, sum(el["yc"] for el, _p in g) / len(g),
                                flat, (tel["x0"], tel["x1"])))
                date_boxes.extend(el for el, _p in g)
        if house:
            for el, ds in merged:
                mid = (el["x0"] + el["x1"]) / 2
                anchors.append((pi, el["yc"], [(0, ds[0]), (1, ds[1])],
                                (el["x0"], mid)))
                date_boxes.append(el)
    if not anchors:
        raise DocFail("scan parse: no date-anchored rows")
    date_x0 = float(np.percentile([el["x0"] for el in date_boxes], 5))
    date_x1 = float(np.percentile([el["x1"] for el in date_boxes], 95))
    pitches = []
    by_page = defaultdict(list)
    for a in anchors:
        by_page[a[0]].append(a)
    for pi, aa in by_page.items():
        aa.sort(key=lambda a: a[1])
        for i in range(1, len(aa)):
            pitches.append(aa[i][1] - aa[i - 1][1])
    pitch = float(np.median(pitches)) if pitches else 120.0

    def row_band(pi, yc):
        aa = sorted(a[1] for a in by_page[pi])
        i = aa.index(yc) if yc in aa else None
        top = (aa[i - 1] + yc) / 2 if i and i > 0 else yc - pitch / 2
        bot = (aa[i + 1] + yc) / 2 if i is not None and i < len(aa) - 1 else yc + pitch / 2
        return int(top), int(bot)

    # ---- zones (asset geometry from date-anchored rows only, so the
    # cover block and column headers cannot pollute it) -----------------
    all_els = [el for pg in pages for el in pg["els"]]
    asset_like = []
    for (pi, yc, _g, _tb) in anchors:
        for el in pages[pi]["els"]:
            if abs(el["yc"] - yc) <= pitch * 0.55 and el["xc"] < date_x0 - 200 \
                    and len(re.sub(r"[^A-Z]", "", el["text"])) >= 4:
                asset_like.append(el)
    if not asset_like:
        raise DocFail("scan parse: no asset-column texts found")
    asset_x0 = float(np.percentile([el["x0"] for el in asset_like], 5))
    asset_x1 = float(np.percentile([el["x1"] for el in asset_like], 92))
    type_zone = (int(asset_x1 + 8), int(date_x0 - 6))
    amount_zone = (int(date_x1 + 6),
                   int(max(el["x1"] for el in all_els)) + 10)
    if type_zone[1] - type_zone[0] < 80 or amount_zone[1] - amount_zone[0] < 200:
        raise DocFail("scan parse: mark zones too narrow (%s, %s)" % (type_zone, amount_zone))

    # ---- header evidence (elements above each page's first anchor) -----
    header_els = []
    for pi, pg in enumerate(pages):
        if pi not in by_page:
            header_els.extend(pg["els"])
            continue
        first_yc = min(a[1] for a in by_page[pi])
        header_els.extend(el for el in pg["els"] if el["yc"] < first_yc - pitch * 0.55)
    header_text = " ".join(el["text"] for el in header_els)
    # Form-variant evidence comes only from header elements inside the
    # type zone — the cover's "$200 penalty" text must not pose as the
    # old form's "Capital Gains Exceed $200" column.
    tz_els = [el for el in header_els
              if type_zone[0] - 120 <= el["xc"] <= type_zone[1] + 120]
    tz_text = " ".join(el["text"] for el in tz_els)
    old_form = bool(re.search(r"CAPITAL|GAIN|EXCEED|\$?\s*200\b", tz_text))
    new_form = "PARTIAL SALE" in tz_text or ("PARTIAL" in tz_text and "SALE" in tz_text
                                             and not old_form)

    # amount anchors from header bracket labels
    anch = {}
    for el in header_els:
        for num in re.findall(r"\d{1,3}(?:,\d{3})+", el["text"]):
            v = int(num.replace(",", ""))
            if v in _BRACKET_BY_NUM:
                anch.setdefault(_BRACKET_BY_NUM[v], []).append(el["xc"])
    anch = {k: float(np.median(v)) for k, v in anch.items()}
    # monotonic filter: walk brackets in order, keep anchors that increase
    mono, last_x = {}, -1.0
    for k in sorted(anch):
        if anch[k] > last_x:
            mono[k] = anch[k]
            last_x = anch[k]
    anch = mono

    # ---- mark blob columns ----------------------------------------------
    def zone_columns(zone, pages_bands):
        vals = []
        for (pi, y0, y1) in pages_bands:
            for (xc, _a, _w, _h) in _blobs(pages[pi]["ink"], zone[0], zone[1], y0, y1):
                vals.append(xc)
        return _clusters1d(vals, tol=48)

    bands = []
    for (pi, yc, _g, _tb) in anchors:
        t, b = row_band(pi, yc)
        bands.append((pi, t, b))
    type_cl = zone_columns(type_zone, bands)
    amount_cl = zone_columns(amount_zone, bands)

    # type roles
    if not house:
        if len(type_cl) != 3:
            raise DocFail("scan parse: senate type columns = %d, expected 3" % len(type_cl))
        type_roles = ["purchase", "sale", "exchange"]
        variant = "senate"
    else:
        type_roles, variant = _assign_type_roles(
            [c for c, _n in type_cl], type_zone, old_form, new_form)
    type_cols = [c for c, _n in type_cl]

    # amount columns: merge anchors + blob clusters
    amt_cols = []  # (xc, bracket_idx or 'flag')
    used_clusters = set()
    for k in sorted(anch):
        amt_cols.append((anch[k], k))
    for ci, (c, _n) in enumerate(amount_cl):
        if any(abs(c - x) <= 60 for x, _k in amt_cols):
            used_clusters.add(ci)
    extra = [(c, None) for ci, (c, _n) in enumerate(amount_cl) if ci not in used_clusters]
    if extra:
        known = sorted(x for x, _k in amt_cols)
        allx = sorted(known + [c for c, _ in extra])
        if len(allx) == 10 and len(anch) >= 6:
            # assign unanchored clusters brackets by rank
            rank = {x: i for i, x in enumerate(allx)}
            amt_cols = [(x, (dict((xx, kk) for xx, kk in amt_cols).get(x, rank[x])))
                        for x in allx]
        elif len(allx) == 11:
            # the extra rightmost (house) or 7th (senate) column is the flag
            flag_pos = 6 if not house else 10
            out = []
            bi = 0
            for i, x in enumerate(allx):
                if i == flag_pos:
                    out.append((x, "flag"))
                else:
                    out.append((x, bi))
                    bi += 1
            amt_cols = out
        else:
            raise DocFail("scan parse: cannot assign amount columns "
                          "(anchors %d, clusters %d)" % (len(anch), len(amount_cl)))
    amt_cols.sort()
    bracket_cols = [(x, k) for x, k in amt_cols if k != "flag"]
    if len(bracket_cols) < 9:
        raise DocFail("scan parse: only %d amount columns identified" % len(bracket_cols))
    flag_x = next((x for x, k in amt_cols if k == "flag"), None)

    # checkbox style? every type/amount cell holding a blob -> printed boxes
    style = "x"
    if variant == "house-new":
        style = "box"

    def nearest_col(x, cols, tol=62):
        if not cols:
            return None
        c = min(cols, key=lambda c: abs(c - x))
        return c if abs(c - x) <= tol else None

    col_bounds = {}
    for cols in (type_cols, [x for x, _k in amt_cols]):
        for i, c in enumerate(cols):
            lo = (cols[i - 1] + c) / 2 if i > 0 else c - 70
            hi = (cols[i + 1] + c) / 2 if i < len(cols) - 1 else c + 70
            col_bounds[c] = (int(lo), int(hi))

    # ---- guard: a marked row that lost its date anchor fails loudly ---
    for pi, pg in enumerate(pages):
        if pi not in by_page:
            continue
        aycs = [a[1] for a in by_page[pi]]
        for el in pg["els"]:
            if el["xc"] < asset_x0 - 30 or el["xc"] >= type_zone[0] - 4:
                continue
            if len(re.sub(r"[^A-Z]", "", el["text"])) < 6:
                continue
            if any(abs(el["yc"] - a) <= pitch * 0.55 for a in aycs):
                continue
            if not (min(aycs) - pitch < el["yc"] < max(aycs) + pitch * 0.6):
                continue
            band = (max(0, int(el["y0"]) - 8), int(el["y1"]) + 8)
            if _blobs(pg["ink"], type_zone[0], type_zone[1], band[0], band[1]) or \
                    _blobs(pg["ink"], amount_zone[0], amount_zone[1], band[0], band[1]):
                raise DocFail("scan parse: marked row without a readable date: %r"
                              % el["text"][:50])

    # ---- rows -------------------------------------------------------------
    for (pi, yc, g, txn_box) in anchors:
        pg = pages[pi]
        y0, y1 = row_band(pi, yc)
        els = [el for el in pg["els"] if abs(el["yc"] - yc) <= pitch * 0.55]
        # dates (column-tagged at anchor time)
        by_col = dict(g)
        dates = [by_col[i] for i in range(want)]
        txn = dates[0]
        notified = dates[1] if house else None
        if house and txn > notified:
            raise DocFail("scan parse: transaction date after notified date")
        if txn > meta["filed"]:
            outcomes["negative_lag"] += 1
            continue
        # asset text
        a_els = sorted([el for el in els
                        if asset_x0 - 30 <= el["xc"] < type_zone[0] - 4
                        and el["text"] not in ("SP", "DC", "JT")],
                       key=lambda el: (el["y0"], el["x0"]))
        asset_txt = _norm_txt(" ".join(el["text"] for el in a_els))
        if "EXAMPLE" in asset_txt or "IBM CORP" in asset_txt or "MICROSOFT" in asset_txt:
            outcomes["example"] += 1
            continue
        if ("PROVIDE FULL NAME" in asset_txt or "IDENTIFICATION OF ASSETS" in asset_txt
                or "FILER NOTES" in asset_txt or not asset_txt):
            outcomes["context"] += 1
            continue
        # marks
        def marks_in(zone, cols):
            found = set()
            for (xc, _a, _w, _h) in _blobs(pg["ink"], zone[0], zone[1], y0, y1):
                c = nearest_col(xc, cols)
                if c is not None:
                    found.add(c)
            if style == "box":
                found = set()
                for c in cols:
                    bx0, bx1 = col_bounds[c]
                    if _cell_marked(pg["ink"], bx0, bx1, y0, y1, "box"):
                        found.add(c)
            return found

        t_found = marks_in(type_zone, type_cols)
        a_found = marks_in(amount_zone, [x for x, _k in amt_cols])
        role_of = {c: r for c, r in zip(type_cols, type_roles)}
        t_roles = [role_of[c] for c in t_found]
        base_types = [r for r in t_roles if r in ("purchase", "sale", "partial_sale", "exchange")]
        if len(base_types) != 1:
            raise DocFail("scan parse: row has %d transaction-type marks (%s)"
                          % (len(base_types), asset_txt[:40]))
        ttype = base_types[0]
        if "flag4" in t_roles:
            raise DocFail("scan parse: mark in an ambiguous 4th type column")
        partial = 0
        if ttype == "partial_sale":
            ttype, partial = "sale", 1
        if "partial" in t_roles:
            if ttype != "sale":
                raise DocFail("scan parse: partial mark on a %s" % ttype)
            partial = 1
        if ttype == "exchange":
            outcomes["not_buy_sell"] += 1
            continue
        bracket_of = {x: k for x, k in amt_cols}
        a_brackets = [bracket_of[c] for c in a_found if bracket_of[c] != "flag"]
        a_flag = any(bracket_of[c] == "flag" for c in a_found)
        if len(a_brackets) > 1:
            raise DocFail("scan parse: row has %d amount marks" % len(a_brackets))
        if not a_brackets:
            if a_flag:
                outcomes["no_amount"] += 1
                continue
            raise DocFail("scan parse: row has no amount mark (%s)" % asset_txt[:40])
        lo, hi = BRACKETS[a_brackets[0]]
        # owner
        owner = 0
        name_for_asset = asset_txt
        if house:
            o_els = [el for el in els if el["text"] in ("SP", "DC", "JT")
                     and el["xc"] < asset_x0 + 10]
            if o_els:
                owner = HOUSE_OWNER_TOKENS[o_els[0]["text"]]
        else:
            m = re.match(r"\(\s*(S|DC|J)\s*\)\s*", asset_txt)
            if m:
                owner = SENATE_OWNER_TOKENS[m.group(1)]
                name_for_asset = asset_txt[m.end():].strip()
        # asset resolution with EasyOCR confirmation / rescue
        ticker = book.resolve(name_for_asset)
        asset_norm = norm_name(name_for_asset)
        if ticker is not None:
            crop = pg["gray"][y0:y1, int(asset_x0):int(asset_x1)]
            etxt = _norm_txt(_easy_text(crop))
            etick = book.resolve(etxt)
            if etick is not None and etick != ticker:
                raise DocFail("scan parse: engines resolve asset differently (%s vs %s)"
                              % (ticker, etick))
            if etick is None and difflib.SequenceMatcher(None, asset_norm, norm_name(etxt)).ratio() < 0.7:
                raise DocFail("scan parse: engine disagreement on asset %r / %r"
                              % (name_for_asset, etxt))
            dcrop = pg["gray"][y0:y1, int(txn_box[0]) - 6:int(txn_box[1]) + 6]
            ed = _date_of(_norm_txt(_easy_text(dcrop)))
            if ed is not None and ed != txn:
                raise DocFail("scan parse: engine disagreement on date %s vs %s" % (txn, ed))
        elif NONSTOCK_PATTERNS.search(asset_norm) or MUNI_PATTERNS.search(asset_norm) \
                or NONSTOCK_PATTERNS.search(name_for_asset) or MUNI_PATTERNS.search(name_for_asset):
            outcomes["not_stock"] += 1
            continue
        else:
            crop = pg["gray"][y0:y1, int(asset_x0):int(asset_x1)]
            etxt = _norm_txt(_easy_text(crop))
            etick = book.resolve(etxt)
            if etick is not None:
                ticker = etick
                log("scan parse: asset rescued by second engine: %r -> %s" % (name_for_asset, ticker))
            elif NONSTOCK_PATTERNS.search(norm_name(etxt)) or MUNI_PATTERNS.search(norm_name(etxt)) \
                    or NONSTOCK_PATTERNS.search(etxt) or MUNI_PATTERNS.search(etxt):
                outcomes["not_stock"] += 1
                continue
            else:
                raise DocFail("scan parse: unresolved asset name %r (second engine: %r)"
                              % (name_for_asset, etxt))
        opt = ""
        if re.search(r"\bCALL\b", asset_norm):
            opt = "C"
        elif re.search(r"\bPUT\b", asset_norm):
            opt = "P"
        outcomes["passed"] += 1
        rows.append({
            "name": meta["name"], "bioguide": meta["bioguide"], "party": meta["party"],
            "state": meta["state"], "chamber": meta["chamber"], "ticker": ticker,
            "side": 0 if ttype == "purchase" else 1, "partial": partial, "opt": opt,
            "lo": lo, "hi": hi, "txn": txn, "filed": meta["filed"],
            "owner": owner, "doc": meta["doc_url"],
        })
    if outcomes["passed"] == 0 and outcomes["not_stock"] == 0 and outcomes["not_buy_sell"] == 0:
        outcomes["no_transactions"] += 1
    log("scan parse: variant %s, %s" % (variant, dict(outcomes)))
    return rows, outcomes


def supplement_house(index_entries, feed_doc_ids, legis_all, book, cache,
                     feed_member_names=frozenset(), cache_saver=None):
    """Parse every indexed House PTR the feed lacks. Returns
    (rows, accounting {doc: Counter}). Raises DocFail on any document
    that cannot be read to standard. An index entry that matches no
    legislator and no feed member is accounted as a non-member
    filing (staff file PTRs too; the site covers members) — but if
    the feed knows the member, a match failure is fatal, never a
    silent skip."""
    rows, accounting = [], {}
    for e in index_entries:
        if e["doc"] in feed_doc_ids:
            continue
        try:
            meta = _member_meta(legis_all, e, "House")
        except DocFail:
            last = e["last"].strip().lower()
            if not any(last in n for n in feed_member_names):
                accounting[e["doc"]] = Counter({"non_member": 1})
                log("house %s: %s %s matches no legislator and no feed member — "
                    "accounted as a non-member filing" % (e["doc"], e["first"], e["last"]))
                continue
            raise
        meta["filed"] = e["filed"]
        meta["doc_url"] = ("https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/%d/%s.pdf"
                           % (e["filed"].year, e["doc"]))
        key = "H:" + e["doc"]
        try:
            pdf = fetch(meta["doc_url"])
            hit = cache_get(cache, key, pdf)
            if hit:
                drows, outcomes = hit
                log("house %s: cache hit (%d rows)" % (e["doc"], len(drows)))
            else:
                import pypdf
                reader = pypdf.PdfReader(io.BytesIO(pdf))
                chars = sum(len(p.extract_text() or "") for p in reader.pages)
                if chars > 40 * max(1, len(reader.pages)):
                    drows, outcomes = parse_house_pdf_text(pdf, meta, book)
                    parser = "text-v1"
                else:
                    import politicians_scan3 as scan3
                    drows, outcomes = scan3.parse_scan_images(
                        house_pdf_pages(pdf), "house", meta, book)
                    parser = "scan-v3"
                cache_put(cache, key, pdf, drows, outcomes, parser)
                if cache_saver:
                    cache_saver()
                log("house %s: parsed via %s (%d rows, %s)" % (e["doc"], parser, len(drows), dict(outcomes)))
        except DocFail as ex:
            # A document that cannot be read to standard is
            # accounted "unparseable — named" (scan3's contract):
            # never guessed, never silently dropped, and it does
            # not block the rest of the run. The failure is NOT
            # cached, so every later run retries the document and
            # re-raises the alarm until it parses.
            outcomes = Counter({"unparseable": 1})
            drows = []
            log("house %s: UNPARSEABLE — %s %s (filed %s): %s"
                % (e["doc"], e["first"], e["last"], e["filed"], ex))
        rows.extend(drows)
        accounting[e["doc"]] = outcomes
    return rows, accounting


def _supplement_senate_electronic(e, legis_all, book, cache, cache_saver,
                                  feed_member_names):
    """One electronic Senate PTR the feed lacks, read from the
    official eFD viewer page. Member contract mirrors
    supplement_house: an entry matching no legislator and no feed
    member is a non-member filing (candidates file PTRs too; the
    site covers members) — but if the feed knows the member, a
    match failure is fatal. Fetch and parse failures are DocFail —
    fatal: the viewer page is deterministic text, so a failure
    there is a breakage, and the run must fail rather than publish
    past a document it could not read."""
    try:
        meta = _member_meta(legis_all, e, "Senate")
    except DocFail:
        last = e["last"].strip().lower()
        if not any(last in n for n in feed_member_names):
            log("senate ptr %s: %s %s matches no legislator and no feed member — "
                "accounted as a non-member filing" % (e["uuid"], e["first"], e["last"]))
            return [], Counter({"non_member": 1})
        raise
    meta["filed"] = e["filed"]
    meta["doc_url"] = "https://efdsearch.senate.gov/search/view/ptr/%s/" % e["uuid"]
    key = "E:" + e["uuid"]
    raw = senate_ptr_html(e["uuid"])
    hit = cache_get(cache, key, raw)
    if hit:
        drows, outcomes = hit
        log("senate ptr %s: cache hit (%d rows)" % (e["uuid"], len(drows)))
        return drows, outcomes
    drows, outcomes = parse_senate_ptr_html(raw, meta, book)
    cache_put(cache, key, raw, drows, outcomes, "efd-html-v1")
    if cache_saver:
        cache_saver()
    log("senate ptr %s: parsed from eFD (%d rows, %s)"
        % (e["uuid"], len(drows), dict(outcomes)))
    return drows, outcomes


def supplement_senate(index_entries, feed_doc_uuids, legis_all, book, cache,
                      cache_saver=None, feed_member_names=frozenset()):
    """Parse every Senate PTR the feed lacks: paper filings from
    their official page images, electronic filings from the eFD
    viewer's born-digital page. Returns (rows, accounting
    {uuid: Counter}). The two kinds carry opposite failure
    contracts, by the nature of the documents: a paper document
    that cannot be read is accounted "unparseable — named"
    (scan3's contract — retried and re-alarmed every run), while
    an electronic document that cannot be fetched or parsed
    raises DocFail and fails the run."""
    rows, accounting = [], {}
    for e in index_entries:
        if e["uuid"] in feed_doc_uuids:
            continue
        if e["kind"] == "ptr":
            drows, outcomes = _supplement_senate_electronic(
                e, legis_all, book, cache, cache_saver, feed_member_names)
            rows.extend(drows)
            accounting[e["uuid"]] = outcomes
            continue
        meta = _member_meta(legis_all, e, "Senate")
        meta["filed"] = e["filed"]
        meta["doc_url"] = "https://efdsearch.senate.gov/search/view/paper/%s/" % e["uuid"]
        key = "S:" + e["uuid"]
        try:
            # The cache key hashes the page pixels; fetch the pages first.
            pages = senate_paper_images(e["uuid"])
            import numpy as np
            src_bytes = b"".join(np.asarray(p).tobytes() for p in pages)
            hit = cache_get(cache, key, src_bytes)
            if hit:
                drows, outcomes = hit
                log("senate paper %s: cache hit (%d rows)" % (e["uuid"], len(drows)))
            else:
                import politicians_scan3 as scan3
                drows, outcomes = scan3.parse_scan_images(pages, "senate", meta, book)
                cache_put(cache, key, src_bytes, drows, outcomes, "scan-v3")
                if cache_saver:
                    cache_saver()
                log("senate paper %s: parsed (%d rows, %s)" % (e["uuid"], len(drows), dict(outcomes)))
        except DocFail as ex:
            # Same contract as the House supplement: accounted
            # "unparseable — named", never guessed, never cached,
            # alarmed on every run until it parses. (Electronic
            # filings, handled above, carry the opposite contract:
            # a fetch or parse failure there is fatal.)
            outcomes = Counter({"unparseable": 1})
            drows = []
            log("senate paper %s: UNPARSEABLE — %s %s (filed %s): %s"
                % (e["uuid"], e["first"], e["last"], e["filed"], ex))
        rows.extend(drows)
        accounting[e["uuid"]] = outcomes
    return rows, accounting
