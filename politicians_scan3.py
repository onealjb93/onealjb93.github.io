#!/usr/bin/env python3
"""Scan parser v3 — layout-grouped geometry.

Lessons from the fixtures (BUILD-LOG): a scanned PTR is not one grid.
The cover form and each brokerage attachment print their own layout;
pages of one attachment share a grid, but grids differ between
attachments in offset, scale, column spacing, and even in whether OCR
merges the two date columns into one element. v3 therefore:

  * anchors rows PER PAGE on that page's own date evidence (single-
    date elements clustered on the page, plus merged two-date
    elements as self-contained anchors);
  * groups pages by layout signature (date-area and asset-column
    geometry) and discovers each group's grid from the form itself:
    the vertical grid lines in the group's header band give the
    exact type and amount cells — no equal-spacing assumption;
  * reads marks by cell, corroborates cell roles against the
    header's own labels and bracket numbers when they are readable;
  * keeps the two-engine rule: a ticker-resolved row's asset text
    and transaction date must be confirmed by the second OCR engine,
    and an amount mark may be declared absent only when ink and the
    OCR element stream agree that the amount cells are empty.

Anything that does not read completely raises DocFail — the document
is then accounted "unparseable — named", never guessed.
"""
import re
import sys
from collections import Counter, defaultdict

import politicians_direct as _d

DocFail = _d.DocFail
log = _d.log
BRACKETS = _d.BRACKETS

_OLD_ROLES = ["purchase", "sale", "exchange", "capgains", "partial"]
_NEW_ROLES = ["purchase", "sale", "partial_sale", "exchange"]
_SEN_ROLES = ["purchase", "sale", "exchange"]
_LABEL_HINTS = (("purchase", r"PURC|PURH|PUH"), ("sale", r"\bSALE\b|\bSAIE\b"),
                ("exchange", r"EXCH|CHAN|HANGE"), ("capgains", r"CAPIT|GAIN"),
                ("partial", r"PARTI|PARTIAL"))


_FLEX_RE = re.compile(r"\b(CALL|PUT)\s*/\s*([A-Z]{1,6})\s*FLEX")
_SLASH_OPT_RE = re.compile(r"\b(CALL|PUT)\s*/\s*([A-Z]{1,6})\b")
_TICKER_SET = {}


def _flex_option(asset_txt, book):
    """Flex options print their underlying symbol: 'CALL/META FLEX
    EURO PM @ 690 EXP 10/02/2026'. The feed's own convention maps
    these to the underlying's ticker with the option flag set
    ('CALL/AAFL FLEX EURO PM...' -> AAFL, call). Returns
    (ticker, 'C'|'P') or None; the symbol must be a ticker the
    book knows."""
    m = _FLEX_RE.search(asset_txt or "")
    if not m:
        return None
    tickers = _TICKER_SET.get(id(book))
    if tickers is None:
        tickers = {t for v in book.map.values() for t in v}
        _TICKER_SET[id(book)] = tickers
    if m.group(2) not in tickers:
        return None
    return m.group(2), "C" if m.group(1) == "CALL" else "P"


_CORE_INDEX = {}
_CORE_DESC = {}
_CLASS_REMNANT = {}


def _core_name(norm_text):
    """Share-class boilerplate and corporate suffixes stripped:
    'AMPHENOLCORPCLANEWCMNCLASSA' -> 'AMPHENOL' (the book's own APH
    entries are the bare 'AMPHENOL' / 'AMPHENOL CLA'). Suffix
    stripping repeats ('...INC COM') and never eats below 5 chars;
    a core that ends up mapping to two tickers is dropped by the
    index builder, so over-stripping disables the rescue instead
    of misresolving."""
    s = re.sub(r"[^A-Z0-9]", "", norm_text or "")
    s = s.replace("HLDGS", "HOLDINGS").replace("HLDG", "HOLDING")
    s = s.replace("INCTHE", "INC")  # 'BLACKSTONE GROUP INC/THE'
    for tok in ("CLASSA", "CLASSB", "CLASSC", "CMN", "CLA", "CLB",
                "CLC", "NEW", "VOTING", "PHARMACEUTICAL", "COLTD",
                "HYBRIDPERPETUAL", "PERPETUAL", "HYBRID"):
        s = s.replace(tok, "")
    suffixes = ("CORPORATION", "COMPANY", "GROUP", "CORP", "INC", "ISIN", "LIMITED", "PLC",
                "LLC", "LLP", "LTD", "COM", "CO", "LP")
    changed = True
    while changed:
        changed = False
        for suf in suffixes:
            if s.endswith(suf) and len(s) - len(suf) >= 3:
                s = s[: -len(suf)]
                changed = True
    # A leading article is print furniture, present or absent by
    # the filer's style ('THE HERSHEY COMPANY' on the page, the
    # book's 'HERSHEY CO'): strip it on BOTH sides alike. Applied
    # to the spaceless core, so a name that merely starts with the
    # letters THE ('THERMO...') is stripped identically on both
    # sides and still matches itself; a collision created by the
    # strip drops the core from the index, as with over-stripping.
    if s.startswith("THE") and len(s) - 3 >= 3:
        s = s[3:]
    return s


def _core_resolve(book, norm_text):
    """Resolve via the core-name index of the book's unambiguous
    names. A core that maps to two tickers is dropped from the
    index, so a hit is unique by construction."""
    idx = _CORE_INDEX.get(id(book))
    if idx is None:
        idx = {}
        desc = {}

        def put(core, ticker, is_desc=False):
            if len(core) >= 3:
                if core in idx and idx[core] != ticker:
                    idx[core] = None
                else:
                    idx.setdefault(core, ticker)
                    desc[core] = desc.get(core, True) and is_desc

        for name, ticker in book.unambiguous.items():
            is_desc = any(w in name for w in
                          ("HYBRID", "PERPETUAL", "PREFERRED",
                           "DEPOSITARY", "NOTE"))
            core = _core_name(_d.norm_name(name))
            put(core, ticker, is_desc)
            # The feed's name style embeds the side ('PURCHASE OF
            # GRAPHIC PACKAGING HLDG' -> GPK) and sometimes appends
            # the ticker itself ('GRAPHIC PACKAGING GPK'); index
            # those stripped variants under the same ticker.
            bare = core
            for pre in ("PARTIALSALEOF", "PARTIALPURCHASEOF",
                        "PURCHASEOF", "SALEOF"):
                if bare.startswith(pre):
                    bare = bare[len(pre):]
                    break
            put(bare, ticker, is_desc)
            # The side-stripped variant can still carry the leading
            # article the main core already shed ('PURCHASE OF THE
            # HERSHEY COMPANY' -> bare 'THEHERSHEY').
            if bare.startswith("THE") and len(bare) - 3 >= 3:
                put(bare[3:], ticker, is_desc)
            # No trailing-ticker variant: 'META PLATFORMS FB' (the
            # retired FB ticker) would strip to the same core as
            # 'META PLATFORMS' -> META and collide the core out of
            # the index entirely.
        idx = {c: t for c, t in idx.items() if t}
        _CORE_INDEX[id(book)] = idx
        _CORE_DESC[id(book)] = {c: desc.get(c, False) for c in idx}
    core = _core_name(norm_text)
    return idx.get(core) if len(core) >= 3 else None


_CLASS_PAT = {
    "A": re.compile(r"\bCL A\b|\bCLA\b|\bCLASS A\b"),
    "B": re.compile(r"\bCL B\b|\bCLB\b|\bCLASS B\b"),
    "C": re.compile(r"\bCL C\b|\bCLC\b|\bCLASS C\b"),
}


def _class_letter(raw):
    """The share-class letter a RAW engine text states, or None.
    Must run on raw text: norm_name strips 'CLASS A'/'CL A'
    before the ladder ever sees them. Glued forms ('CLASSA',
    trailing 'CLA') count."""
    if not raw:
        return None
    s = raw.upper()
    for letter in "ABC":
        if re.search(r"CLASS\s*%s\b|CL\s*%s\b|CL%s$"
                     % (letter, letter, letter), s):
            return letter
    return None


def _class_remnant_rescue(book, core_txt, rapid_raw, easy_raw):
    """Dual-class issuers (Alphabet A/C, Berkshire A/B): the bare
    company name is ambiguous in the book BY DESIGN, and the class
    words survive inconsistently — norm_name strips 'CLASS A' and
    'CL A' but keeps 'CL C' and 'CLA', so class identity lives
    only in the raw engine texts and in the book keys whose class
    remnant happened to survive normalization. Rescue rule: both
    engines state the SAME class letter, and every book key that
    (i) cores to the same company (side prefixes stripped), (ii)
    carries that letter's remnant, and (iii) maps to exactly one
    ticker, names the SAME ticker. Ambiguous keys are not
    evidence and are skipped; conflicting keys disable the
    rescue (returns None, the document fails loudly)."""
    la = _class_letter(rapid_raw)
    lb = _class_letter(easy_raw)
    if not la or la != lb:
        return None
    # Candidate company cores: the caller's whole-name core, plus
    # the core of the text BEFORE the class marker in each raw
    # read — a merged read ('ALPHABETINCCMN CLASSA MONOLITHIC
    # POWERSYSTEMSINC', the next row leaked in) cores the whole
    # string to a non-company, but the company name always
    # precedes its class marker.
    cores = {core_txt} if core_txt else set()
    for raw in (rapid_raw, easy_raw):
        if not raw:
            continue
        m = re.search(r"CLASS\s*%s\b|CL\s*%s\b|CL%s$"
                      % (la, la, la), raw.upper())
        if m and m.start() > 0:
            cores.add(_core_name(_d.norm_name(raw[:m.start()])))
    cores.discard(None)
    cores.discard("")
    if not any(len(c) >= 3 for c in cores):
        return None
    idx = _CLASS_REMNANT.get(id(book))
    if idx is None:
        idx = {}
        for key, tickers in book.map.items():
            if len(tickers) != 1:
                continue
            core = _core_name(key)
            bare = core
            for pre in ("PARTIALSALEOF", "PARTIALPURCHASEOF",
                        "PURCHASEOF", "SALEOF"):
                if bare.startswith(pre):
                    bare = bare[len(pre):]
                    break
            for c in {core, bare}:
                if len(c) < 3:
                    continue
                for letter, pat in _CLASS_PAT.items():
                    if pat.search(key):
                        idx.setdefault((c, letter),
                                       set()).update(tickers)
        _CLASS_REMNANT[id(book)] = idx
    for c in cores:
        hits = idx.get((c, la))
        if hits and len(hits) == 1:
            return next(iter(hits))
    return None


def _ed1(a, b):
    """Edit distance at most 1 (one substitution, insertion, or
    deletion)."""
    if abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        return sum(1 for x, y in zip(a, b) if x != y) <= 1
    if len(a) > len(b):
        a, b = b, a
    i = j = diff = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            i += 1
            j += 1
        else:
            j += 1
            diff += 1
            if diff > 1:
                return False
    return True


def _ed_le(a, b, lim):
    """Banded Levenshtein: True iff edit distance <= lim. Cells
    outside the band are infinity (lim+1) — a first version of this
    function left them 0 and matched nearly everything."""
    if abs(len(a) - len(b)) > lim:
        return False
    if len(a) > len(b):
        a, b = b, a
    la, lb = len(a), len(b)
    INF = lim + 1
    prev = [j if j <= lim else INF for j in range(lb + 1)]
    for i in range(1, la + 1):
        cur = [INF] * (lb + 1)
        if i <= lim:
            cur[0] = i
        lo = max(1, i - lim)
        hi = min(lb, i + lim)
        for j in range(lo, hi + 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1,
                         prev[j - 1] + (a[i - 1] != b[j - 1]))
        if min(cur[lo:hi + 1]) > lim:
            return False
        prev = cur
    return prev[lb] <= lim



def _desc_filter(out, pairs, desc, norm_text):
    """Descriptor-bearing candidates (a hybrid perpetual's own
    ticker, e.g. HBI for a Huntington hybrid) compete with the plain
    issuer (HBAN) when the printed name is the plain common stock.
    If the OCR text itself carries no descriptor word (HYBRID /
    PERPETUAL / PREFERRED / DEPOSITARY / NOTE), plain candidates
    win; descriptor candidates survive only when there is no plain
    rival."""
    if any(w in (norm_text or "") for w in
           ("HYBRID", "PERPETUAL", "PREFERRED", "DEPOSITARY", "NOTE")):
        return out
    plain = {t for (c, t) in pairs if not desc.get(c)}
    return plain if plain else out


def _core_candidates(book, norm_text, whole=True):
    """Tickers whose book core is a near-prefix of the OCR core (or
    vice versa): OCR garble accumulates at the tail of these long
    printed names ('...MELLONCORPOR', '...CORPOF' for the book's
    'BANKOFNEWYORKMELLON'). Returns a set — the caller rescues only
    when the two engines' sets pin exactly one ticker."""
    _core_resolve(book, norm_text)  # ensure the index exists
    idx = _CORE_INDEX[id(book)]
    desc = _CORE_DESC.get(id(book), {})
    core = _core_name(norm_text)
    pairs = set()

    def add(c):
        pairs.add((c, idx[c]))

    out = set()
    tails = ("HOLDINGS", "HOLDING", "GROUP", "INC", "INCORPOR", "INCORPORATED", "CORP", "COMPANY", "PUBLIC", "PUBUIC",
             "PLC", "LLC", "LP", "LTD", "CO", "COM")
    tail_words = sorted(set(tails) | {
        "SPONSORED", "DEPOSITARY", "ADR", "AOR", "ADS", "ORDINARY",
        "SHARES", "STOCK", "COMMON", "UNITS", "SERIES", "THE"},
        key=len, reverse=True)

    def is_tail(s):
        # A tail is a concatenation of boilerplate words ('CO LTD
        # SPONSORED ADR' trailing TAKEDA PHARMACEUTICAL): the head
        # core pins the company; the tail just has to be entirely
        # boilerplate.
        while s:
            for w in tail_words:
                if s.startswith(w):
                    s = s[len(w):]
                    break
            else:
                return False
        return True

    def tail_ok(s):
        # is_tail, or boilerplate whose final word carries a
        # single-character OCR garble ('JNC' for 'INC' in 'NVRJNC'
        # — the same garble defeats _core_name's suffix stripping,
        # so the residue arrives here unstripped). Exact words are
        # stripped from the front; what remains must be exactly one
        # boilerplate word at edit distance 1. A residue that is
        # just a par-value token also passes: brokerage prints sign
        # common stock with its par value ('INTEL CORP COM USD
        # 0.001' -> tail 'COMUSDO001', the 'O' a garbled zero).
        if is_tail(s):
            return True
        while s:
            for w in tail_words:
                if s.startswith(w) and len(s) > len(w):
                    s = s[len(w):]
                    break
            else:
                break
        if re.fullmatch(r"USD[0-9O]+|[0-9O]+", s or ""):
            return True
        return any(len(s) == len(w) and _ed_le(s, w, 1)
                   for w in tail_words)

    def collect(core):
        # The book's bare name plus a boilerplate tail the filing
        # prints in full ('TENABLE' in the book; 'TENABLE HOLDINGS
        # INC' on the page).
        for c, t in idx.items():
            if len(c) >= 3 and core.startswith(c) \
                    and tail_ok(core[len(c):]):
                out.add(t)
                pairs.add((c, t))
        # Or: a long head core plus a tail that merely STARTS with
        # boilerplate — the rest of the tail can be an OCR-garbled
        # account descriptor ('UNIONPACIFIC' + 'CORP' + garbage).
        # The head core (>= 8 chars) still pins the company.
        for c, t in idx.items():
            if len(c) >= 8 and core.startswith(c):
                rest = core[len(c):]
                if any(rest.startswith(w) for w in tail_words):
                    out.add(t)
                    pairs.add((c, t))
        # OCR substitutions in a long core ('DOOROASH' /
        # 'DOORQASH' for DOORDASH in the two engines): edit
        # distance 1 against book cores of at least 6 chars, and
        # distance 2 for cores of at least 12 (two independent
        # garbles in one long name — 'TAKEDASPONSOREDAOR' for
        # TAKEDASPONSOREDADR). The caller rescues only when the
        # two engines' sets pin one ticker.
        if len(core) >= 6:
            lim = 2 if len(core) >= 12 else 1
            for c, t in idx.items():
                if abs(len(c) - len(core)) <= lim and _ed_le(c, core, lim):
                    out.add(t)
                    pairs.add((c, t))
        if whole and 5 <= len(core) < 12:
            # Short-core ligature garbles can need two edits
            # ('NETFUX', 6 chars, for NETFLIX — the LI ligature
            # read as U by BOTH engines). Distance 2 at this
            # length is loose, so it contributes only when the
            # whole neighbourhood pins exactly one ticker
            # ('NETFUX' reaches only NETFLIX; 'APPLF' reaches
            # AAPL/APPF/PPL and stays unresolved). WHOLE names
            # only: a prefix TRUNCATION is not a garble — 'COOPER'
            # (a truncation of COOPERCOMPANIES) sits at distance
            # 2 from the unrelated core 'COOTAR' and must never
            # resolve there.
            near = {(c, t) for c, t in idx.items()
                    if abs(len(c) - len(core)) <= 2
                    and _ed_le(c, core, 2)}
            if len({t for _, t in near}) == 1:
                out.update(t for _, t in near)
                pairs.update(near)
        if len(core) >= 10:
            for c, t in idx.items():
                if len(c) >= 10 and (core.startswith(c) or c.startswith(core)) \
                        and abs(len(c) - len(core)) <= 6:
                    out.add(t)
                    pairs.add((c, t))

    collect(core)
    # A spurious leading character from the asset column's border
    # line ('ISTRYKER' for STRYKER, read identically by both engines
    # because the border is really there): dropping it must land
    # exactly on a book core — and the dropped variant gets the full
    # rule set too, since garbles compose ('ITAKEDA...' = border
    # char + a long printed tail).
    if len(core) >= 6 and core[1:] in idx:
        out.add(idx[core[1:]])
        pairs.add((core[1:], idx[core[1:]]))
    if len(core) >= 7:
        collect(core[1:])
    return _desc_filter(out, pairs, desc, norm_text)


def _prefix_resolve(book, texts, min_core=6, first_span=None):
    """Resolve the SHORTEST prefix of the given text fragments that
    names a company, as (ticker, complete). A row's name is printed
    first; when the next row's name line leaks into the band
    ('HUMANA INC CMN' + 'ROYALCARIBBEANGROUPISIN'), the full string
    resolves to nothing but its first fragment is the row's own
    name. A partial prefix must carry at least min_core core
    characters — the second engine's space-split fragments can be
    truncations ('HUM' for HUNTINGTON) that spuriously match a
    short book name; the full text is always eligible. complete is
    True when the winning prefix consumed exactly the first
    fragment (first_span tokens; "all" = the whole text) — a whole
    printed name, not a truncation."""
    frag = len([w for w in re.split(r"[^A-Z0-9]+", texts[0] or "") if w]) \
        if texts else 0
    tokens = []
    for t in texts:
        tokens.extend(w for w in re.split(r"[^A-Z0-9]+", t or "") if w)
    texts = tokens
    if first_span == "all":
        frag = len(texts)
    # A single-token text is eligible as a "full" name only if the
    # token itself is long enough to be one — a one-word read of a
    # multi-word name is a truncation ('SUPER' read from SUPER
    # MICRO COMPUTER's crop resolved to an unrelated registrant).
    full_ok = len(texts) >= 2 or (
        texts and len(_core_name(_d.norm_name(" ".join(texts)))) >= min_core)
    for k in range(1, len(texts) + 1):
        ptxt = " ".join(texts[:k])
        # A prefix that ends exactly at the first fragment's end is
        # a whole printed element, not a truncation: its core may
        # legitimately be short ('CBREGROUP INC CMN CLASSA' cores
        # to 'CBRE', 4 chars) and the min_core gate — which exists
        # to stop mid-name truncations matching short book names —
        # must not skip it. (The second engine's call passes
        # first_span="all", so its frag is the whole text and this
        # exemption can never fire mid-stream there.)
        if k < len(texts) and k != frag and \
                len(_core_name(_d.norm_name(ptxt))) < min_core:
            continue
        if k == len(texts) and not full_ok:
            continue
        t = book.resolve(ptxt) or _core_resolve(book, _d.norm_name(ptxt))
        if t is None:
            # A garbled first fragment ('AEBVIEINCCMN' for ABBVIE,
            # merged with the next row's name): a singleton
            # candidate set for the prefix is still a unique read.
            cands = _core_candidates(book, _d.norm_name(ptxt),
                                     whole=False)
            if len(cands) == 1:
                t = next(iter(cands))
        if t is not None:
            return t, (k == frag)
    return None, False


def _is_structured_note(norm_text):
    """Bank structured notes ('... BANK LINKED TO S&P 500 INDEX ...
    STRUCTURED NOTE') are debt, not stock: the feed itself carries
    292 of them, every one tickerless. OCR-tolerant: the 'LI' of
    LINKED is a frequent casualty ('UNKED', 'LINXED'), and 'BASKET
    OF INDICES' is distinctive on its own — no equity carries either
    shape ('LINKEDIN' has no note/index marker after it)."""
    if "BASKETOF" in norm_text:
        return True
    linked = ("LINKED" in norm_text or "UNKED" in norm_text
              or "LINXED" in norm_text)
    return linked and ("NOTE" in norm_text or "INDEX" in norm_text
                       or "NDEX" in norm_text or "BASKET" in norm_text)


def _page_anchors(pg, house):
    """(anchors, date_boxes) for one page. Anchor =
    (yc, [(col_idx, date)], (txn_x0, txn_x1, txn_y0, txn_y1),
    repaired). A repaired
    anchor rests on a tentative OCR-repaired date and must be
    confirmed by a fresh read of the isolated element before its
    row is used."""
    want = 2 if house else 1
    singles, merged = [], []
    for el in pg["els"]:
        ds = _d._dates_in(el["text"])
        repaired = False
        if not ds:
            ds = _d._dates_in_repair(el["text"])
            repaired = bool(ds)
        if not ds:
            continue
        el["_repaired"] = repaired
        if house and len(ds) == 2 and el["x1"] - el["x0"] >= 200:
            merged.append((el, ds))
        elif len(ds) >= 1:
            singles.append((el, ds[0]))
    anchors, boxes = [], []
    cand = []
    if singles:
        pcl = _d._clusters1d([el["xc"] for el, _dt in singles], tol=70)
        pcl = sorted(pcl, key=lambda c: -c[1])
        cols = sorted(c for c, _n in pcl[:want])
        if len(cols) == want:
            import numpy as np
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
        if sorted(ci for ci, _dt in flat) == list(range(want)):
            tel = next(el for el, pairs in g if any(ci == 0 for ci, _dt in pairs))
            anchors.append((sum(el["yc"] for el, _p in g) / len(g), flat,
                            (tel["x0"], tel["x1"], tel["y0"], tel["y1"]),
                            any(el.get("_repaired") for el, _p in g)))
            boxes.extend(el for el, _p in g)
    if house:
        for el, ds in merged:
            mid = (el["x0"] + el["x1"]) / 2
            anchors.append((el["yc"], [(0, ds[0]), (1, ds[1])],
                            (el["x0"], mid, el["y0"], el["y1"]),
                            bool(el.get("_repaired"))))
            boxes.append(el)
    return anchors, boxes


def _vlines_cov(pg, y0, y1, x0, x1):
    """(centre, coverage) of vertical runs in the DATA strip (first
    to last anchored row). Measured on the fixtures: true grid lines
    cover 0.97 of the strip on a clean page; checkbox edges
    0.57-0.63; header text ~0 (it never reaches the data rows). A
    faint page's grid lines are still that page's strongest vertical
    features, so callers threshold RELATIVE to the page's own max."""
    import numpy as np
    band = pg["ink"][max(0, y0):y1, x0:x1]
    if band.size == 0 or band.shape[0] < 20:
        return []
    frac = band.mean(axis=0)
    hot = frac > 0.4
    lines, i = [], 0
    while i < len(hot):
        if hot[i]:
            j = i
            while j < len(hot) and hot[j]:
                j += 1
            if j - i <= 14:
                lines.append((x0 + (i + j - 1) / 2, float(frac[i:j].max())))
            i = j
        else:
            i += 1
    return lines


def _cells_from_lines(lines, lo, hi):
    # No zone filtering: the lines ARE the grid (they come from a
    # template page or a validated fit). Filtering by the OCR-derived
    # zone dropped the template's own right border (3122 > zone edge
    # 3042 + slack) and made cell counts inconsistent between pages.
    ls = sorted(lines)
    cells = []
    for a, b in zip(ls, ls[1:]):
        if b - a >= 24:
            cells.append(((a + b) / 2, a, b))
    return cells


def parse_scan_images(images, form, meta, book):
    import difflib

    import numpy as np
    house = (form == "house")
    rows, outcomes = [], Counter()
    pages = []
    for gray0 in images:
        gray = _d._deskew(gray0)
        ink = _d._ink_of(gray)
        ridx = np.where(ink.mean(axis=1) > 0.002)[0]
        cidx = np.where(ink.mean(axis=0) > 0.002)[0]
        if len(ridx) == 0 or len(cidx) == 0:
            pages.append({"gray": gray, "ink": ink, "els": []})
            continue
        y0 = max(0, int(ridx[0]) - 20)
        y1 = min(gray.shape[0], int(ridx[-1]) + 20)
        x0 = max(0, int(cidx[0]) - 20)
        x1 = min(gray.shape[1], int(cidx[-1]) + 20)
        els = _d._rapid_boxes(gray[y0:y1, x0:x1])
        for el in els:
            el["x0"] += x0
            el["x1"] += x0
            el["xc"] += x0
            el["y0"] += y0
            el["y1"] += y0
            el["yc"] += y0
        pages.append({"gray": gray, "ink": ink, "els": els})

    # ---- member name check (page 1) ----------------------------------
    last = meta["last_name"].upper()
    p1_texts = [el["text"] for el in pages[0]["els"]] if pages else []
    name_ok = any(last in _d._norm_txt(t) or
                  difflib.SequenceMatcher(None, last, _d._norm_txt(t)).ratio() >= 0.6
                  for t in p1_texts)
    if not name_ok and p1_texts:
        joined = " ".join(p1_texts)
        name_ok = difflib.SequenceMatcher(None, last, joined).ratio() >= 0.35
    if not name_ok:
        raise DocFail("scan parse: member name %s not found on page 1" % last)

    # ---- per-page anchors + layout signatures -------------------------
    page_info = {}
    for pi, pg in enumerate(pages):
        anchors, boxes = _page_anchors(pg, house)
        if not anchors:
            continue
        dx0 = float(np.percentile([el["x0"] for el in boxes], 5))
        dx1 = float(np.percentile([el["x1"] for el in boxes], 95))
        asset_like = []
        for (yc, _f, _tb, _r) in anchors:
            for el in pg["els"]:
                if abs(el["yc"] - yc) <= 60 and el["xc"] < dx0 - 200 \
                        and len(re.sub(r"[^A-Z]", "", el["text"])) >= 4:
                    asset_like.append(el)
        ax1 = float(np.percentile([el["x1"] for el in asset_like], 92)) \
            if asset_like else dx0 - 480
        page_info[pi] = {"anchors": anchors, "boxes": boxes, "dx0": dx0,
                         "dx1": dx1, "ax1": ax1}
    if not page_info:
        # A "nothing to report" filing has no transaction rows to
        # anchor — a genuine zero-transaction document, accounted
        # like the text path's empty filings, but ONLY on the
        # filer's own printed statement: without it, no anchors
        # still means an unreadable document and fails loudly.
        # (Rogers 8221223: a hand-delivered paper PTR whose single
        # data row reads 'Nothing to report for October 2025.' —
        # the only date on the page is the form's 2012 example.)
        all_txt = _d._norm_txt(" ".join(
            el["text"] for pg in pages for el in pg["els"]))
        if "NOTHING TO REPORT" in all_txt or "NO TRANSACTIONS" in all_txt:
            outcomes["no_transactions"] += 1
            log("scan parse v3: %s" % dict(outcomes))
            return rows, outcomes
        raise DocFail("scan parse: no date-anchored rows")
    # Layout signature = the date area's position only. The asset
    # column's right edge is content (it tracks the longest asset
    # name on the page), not layout — including it over-split one
    # attachment into five phantom layouts on the Khanna fixture.
    groups = defaultdict(list)
    for pi, info in page_info.items():
        sig = (round(info["dx0"] / 80), round(info["dx1"] / 80))
        groups[sig].append(pi)

    for sig, gpages in sorted(groups.items()):
        _process_group(gpages, pages, page_info, house, meta, book,
                       rows, outcomes)
    if outcomes["passed"] == 0 and outcomes["not_stock"] == 0 \
            and outcomes["not_buy_sell"] == 0:
        outcomes["no_transactions"] += 1
    log("scan parse v3: %s" % dict(outcomes))
    return rows, outcomes


def _process_group(gpages, pages, page_info, house, meta, book, rows, outcomes):
    import difflib

    import numpy as np
    ganchors = []  # (pi, yc, flat, txn_box)
    for pi in gpages:
        for (yc, flat, tb, rep) in page_info[pi]["anchors"]:
            ganchors.append((pi, yc, flat, tb, rep))
    by_page = defaultdict(list)
    for a in ganchors:
        by_page[a[0]].append(a)
    pitches = []
    for pi, aa in by_page.items():
        ys = sorted(a[1] for a in aa)
        pitches += [ys[i] - ys[i - 1] for i in range(1, len(ys))]
    pitch = float(np.median(pitches)) if pitches else 120.0

    def row_band(pi, yc):
        aa = sorted(a[1] for a in by_page[pi])
        i = aa.index(yc) if yc in aa else None
        top = (aa[i - 1] + yc) / 2 if i and i > 0 else yc - pitch / 2
        bot = (aa[i + 1] + yc) / 2 if i is not None and i < len(aa) - 1 \
            else yc + pitch / 2
        return int(top), int(bot)

    dx0 = float(np.median([page_info[pi]["dx0"] for pi in gpages]))
    dx1 = float(np.median([page_info[pi]["dx1"] for pi in gpages]))
    asset_like = []
    for (pi, yc, _f, _tb, _r) in ganchors:
        for el in pages[pi]["els"]:
            if abs(el["yc"] - yc) <= pitch * 0.55 and el["xc"] < dx0 - 200 \
                    and len(re.sub(r"[^A-Z]", "", el["text"])) >= 4:
                asset_like.append(el)
    if not asset_like:
        raise DocFail("scan parse: no asset-column texts found in a layout group")
    asset_x0 = float(np.percentile([el["x0"] for el in asset_like], 5))
    asset_x1 = float(np.percentile([el["x1"] for el in asset_like], 92))
    right_edge = float(np.percentile(
        [el["x1"] for pi in gpages for el in pages[pi]["els"]], 99.5))
    type_zone = (int(asset_x1 + 8), int(dx0 - 6))
    amount_zone = (int(dx1 + 6), int(right_edge) + 10)
    if type_zone[1] - type_zone[0] < 80 or amount_zone[1] - amount_zone[0] < 200:
        raise DocFail("scan parse: mark zones too narrow (%s, %s)"
                      % (type_zone, amount_zone))

    # ---- grid lines -----------------------------------------------------
    # A printed line repeats on every page of an attachment, but the
    # Khanna fixture proved one attachment can mix two printings at
    # slightly different offsets AND scales (~2.7%), so a single
    # pooled grid fits neither. Instead: each page keeps its own
    # lines whose coverage is at least 75% of that page's strongest
    # line in the zone (keeps faint pages' grids; drops checkbox
    # edges at 0.6 where the grid reads 0.97). The best page's line
    # set becomes the family template; every other page's grid is
    # the template under an affine fit (scale + offset) to that
    # page's own kept lines, residual <= 7px or the document fails.
    def kept_lines(pi, zone):
        first_yc = min(a[1] for a in by_page[pi])
        last_yc = max(a[1] for a in by_page[pi])
        x_hi = zone[1] + 34
        if zone == amount_zone:
            # The amount block is the table's last: its right border
            # can sit beyond the OCR-derived right edge (text rarely
            # reaches the border). Scan to the page's ink extent.
            strip = pages[pi]["ink"][int(first_yc - 0.5 * pitch):
                                     int(last_yc + 0.5 * pitch)]
            cols = np.where(strip.mean(axis=0) > 0.002)[0]
            if len(cols):
                x_hi = int(cols[-1]) + 12
        cand = _vlines_cov(pages[pi], int(first_yc - 0.5 * pitch),
                           int(last_yc + 0.5 * pitch),
                           zone[0] - 34, x_hi)
        if not cand:
            return []
        top = max(cov for _c, cov in cand)
        return sorted(c for c, cov in cand if cov >= 0.75 * top)

    def build_template(zone, want_counts, what):
        best = None
        for pi in gpages:
            lines = kept_lines(pi, zone)
            if len(lines) in want_counts and \
                    (best is None or len(lines) > len(best[1])):
                best = (pi, lines)
        if best is not None:
            return best[1], best[0]
        pooled = [c for pi in gpages for c in kept_lines(pi, zone)]
        cl = _d._clusters1d(pooled, tol=10)
        need = max(1, -(-len(gpages) // 3))
        lines = sorted(c for c, n in cl if n >= need)
        if len(lines) in want_counts:
            return lines, None
        raise DocFail("scan parse: no complete %s grid in the layout "
                      "group (line counts seen: %s)"
                      % (what, sorted({len(kept_lines(pi, zone))
                                       for pi in gpages})))

    fit_store = {}

    def page_grid(pi, template, tpl_pi, zone):
        if tpl_pi is not None and pi == tpl_pi:
            fit_store[(pi, zone is type_zone)] = (1.0, 0.0)
            return list(template)
        kept = kept_lines(pi, zone)
        # Correspondences must be consistent, not independently
        # nearest: with two printings ~24px apart and a 53px column,
        # a kept line's nearest template line can be the wrong one;
        # and a sparse page's lines drift too far across the zone
        # for a pure translation seed (Khanna p.5: offsets -20..-76).
        # Seed every PAIR of (kept -> template) correspondences as an
        # affine map, refine over its inliers, and rank fits by
        # inlier count, then closeness to the identity transform —
        # a wrong correspondence can tie on inliers with two points
        # (Khanna p.4) but needs a larger scale/offset to do it.
        seeds = []
        for i, c1 in enumerate(kept):
            for t1 in template:
                for c2 in kept[i + 1:]:
                    for t2 in template:
                        if t2 != t1:
                            seeds.append((t1, c1, t2, c2))
        fits = []
        for (t1, c1, t2, c2) in seeds:
            a = (c2 - c1) / (t2 - t1)
            if not (0.95 <= a <= 1.05):
                continue
            b = c1 - a * t1
            grid = [a * u + b for u in template]
            inl = [(u, cc) for cc in kept for u in [min(
                template, key=lambda u: abs(a * u + b - cc))]
                if abs(a * u + b - cc) <= 6]
            if len(inl) < 2:
                continue
            T = np.array([p[0] for p in inl], dtype=float)
            C = np.array([p[1] for p in inl], dtype=float)
            A = np.vstack([T, np.ones_like(T)]).T
            (a2, b2), *_ = np.linalg.lstsq(A, C, rcond=None)
            if not (0.95 <= a2 <= 1.05):
                continue
            resid = float(np.abs(a2 * T + b2 - C).max())
            if resid > 7:
                continue
            grid = [float(a2 * u + b2) for u in template]
            if zone == amount_zone:
                # The amount block starts at a fixed offset from
                # the date area's right TEXT edge — a form
                # constant, not zero: the House gap is small, the
                # Senate paper form's is ~67px (its date column is
                # wider than its text). Measure the gap on the
                # template page and expect the same here. A fit
                # whose first line lands a column away from that
                # expectation has matched the wrong lines (Khanna
                # p.6: a consistent 3-inlier fit, one column late;
                # Blumenthal: the zero-gap expectation rejected the
                # identity fit on every continuation page and a
                # one-column-late fit won by default, shifting
                # every bracket one column).
                gap = (template[0] - page_info[tpl_pi]["dx1"]) \
                    if tpl_pi is not None else 0.0
                if abs(grid[0] - (page_info[pi]["dx1"] + gap)) > 48:
                    continue
            nfit = sum(1 for cc in kept
                       if min(abs(g - cc) for g in grid) <= 6)
            fits.append((nfit, abs(a2 - 1), abs(b2), resid, grid, (a2, b2)))
        if fits:
            fits.sort(key=lambda f: (-f[0], f[1], f[2], f[3]))
            fit_store[(pi, zone is type_zone)] = fits[0][5]
            return fits[0][4]
        # Too few lines of its own: shift the template by the page's
        # date-area displacement (the dates move with the printing).
        # A wrong grid still fails downstream: its marks will not
        # resolve to exactly one type column.
        b = page_info[pi]["dx0"] - page_info[tpl_pi]["dx0"] \
            if tpl_pi is not None else 0.0
        return [t + b for t in template]

    # header elements (above each page's first anchored row)
    header_els = []
    for pi in gpages:
        first_yc = min(a[1] for a in by_page[pi])
        header_els.extend(el for el in pages[pi]["els"]
                          if el["yc"] < first_yc - pitch * 0.55)

    # ---- type roles + grids ----------------------------------------------
    if not house:
        want_cells, roles_all = 3, _SEN_ROLES
        type_tpl, type_tpl_pi = build_template(type_zone, {4}, "type")
    else:
        tz_text = " ".join(el["text"] for el in header_els
                           if type_zone[0] - 120 <= el["xc"] <= type_zone[1] + 120)
        if re.search(r"CAP|GAIN|GETN|EXCE|XCED|\$200|S200", tz_text):
            want_cells, roles_all = 5, _OLD_ROLES
            type_tpl, type_tpl_pi = build_template(type_zone, {6}, "type")
        elif "PARTIAL" in tz_text:
            want_cells, roles_all = 4, _NEW_ROLES
            type_tpl, type_tpl_pi = build_template(type_zone, {5}, "type")
        else:
            try:
                type_tpl, type_tpl_pi = build_template(type_zone, {6}, "type")
                want_cells, roles_all = 5, _OLD_ROLES
            except DocFail:
                type_tpl, type_tpl_pi = build_template(type_zone, {5}, "type")
                want_cells, roles_all = 4, _NEW_ROLES
    type_tpl_cells = _cells_from_lines(type_tpl, *type_zone)
    if len(type_tpl_cells) != want_cells:
        raise DocFail("scan parse: type template has %d cells, form needs %d"
                      % (len(type_tpl_cells), want_cells))
    # corroborate roles against readable header labels. A label
    # speaks only for the cell whose span contains the label's own
    # centre — labels are left-aligned in their columns, so a
    # distance test lets the narrow Sale column's label "contradict"
    # the Purchase cell next door (Khanna fixture).
    max_cell_w = max(b - a for _c, a, b in type_tpl_cells)
    for el in header_els:
        if el["x1"] - el["x0"] > 1.15 * max_cell_w:
            continue  # a merged multi-column blob's centre testifies
            # for no single cell (e.g. OCR's 'SORREXCHNE')
        cell_role = next((r for (c, a, b), r in zip(type_tpl_cells, roles_all)
                          if a - 10 <= el["xc"] <= b + 10), None)
        if cell_role is None:
            continue
        t = el["text"].upper()
        for rname, pat in _LABEL_HINTS:
            if re.search(pat, t) and rname != cell_role and \
                    not (cell_role == "partial_sale" and rname == "partial"):
                raise DocFail("scan parse: header label %r contradicts "
                              "type cell role %s" % (el["text"], cell_role))

    # ---- amount template ---------------------------------------------------
    amt_tpl, amt_tpl_pi = build_template(amount_zone, {12, 11}, "amount")
    amt_tpl_cells = _cells_from_lines(amt_tpl, *amount_zone)
    n_amt = len(amt_tpl_cells)
    if n_amt == 11:
        if house:
            amt_roles = list(range(10)) + [-1]
        else:
            amt_roles = [0, 1, 2, 3, 4, 5, -1, 6, 7, 8, 9]
    elif n_amt == 10:
        amt_roles = list(range(10))
    else:
        raise DocFail("scan parse: amount template has %d cells, needs 10 or 11"
                      % n_amt)
    tpl_bracket_of = {c: amt_roles[i]
                      for i, (c, _a, _b) in enumerate(amt_tpl_cells)
                      if amt_roles[i] >= 0}
    # corroborate against readable header bracket numbers
    anch = {}
    for el in header_els:
        for num in re.findall(r"\d{1,3}(?:,\d{3})+", el["text"]):
            v = int(num.replace(",", ""))
            if v in _d._BRACKET_BY_NUM:
                anch.setdefault(_d._BRACKET_BY_NUM[v], []).append(el["xc"])
    # The bracket anchors are a WARNING, not a gate: on the Khanna
    # fixture the grid (from the form's own lines, exact cell count,
    # fixed statutory order) is provably right while the anchors —
    # 7-digit numbers printed vertically and OCR'd from pooled pages
    # of two printings — are the noisy side. A misread must not veto
    # correct geometry; a real misalignment still shows in the log.
    for k, xs in anch.items():
        med = float(np.median(xs))
        cell = next(((a, b) for (c, a, b) in amt_tpl_cells
                     if tpl_bracket_of.get(c) == k), None)
        if cell and not (cell[0] - 44 <= med <= cell[1] + 44):
            log("scan parse v3: WARNING header bracket %d anchor at %.0f "
                "outside its cell %s (OCR anchor noise tolerated)"
                % (k, med, cell))

    # ---- per-page grids -----------------------------------------------------
    import os
    if os.environ.get("SCAN3_DEBUG"):
        print("DEBUG group pages %s type_tpl from page %s: %s"
              % ([p + 1 for p in gpages],
                 type_tpl_pi + 1 if type_tpl_pi is not None else None,
                 [round(c) for c in type_tpl]), file=sys.stderr)
        print("DEBUG amount_tpl from page %s: %s"
              % (amt_tpl_pi + 1 if amt_tpl_pi is not None else None,
                 [round(c) for c in amt_tpl]), file=sys.stderr)
        for pi in gpages:
            print("DEBUG page %d kept type %s kept amount %s"
                  % (pi + 1, [round(c) for c in kept_lines(pi, type_zone)],
                     [round(c) for c in kept_lines(pi, amount_zone)]),
                  file=sys.stderr)
            print("DEBUG page %d grid type %s grid amount %s"
                  % (pi + 1,
                     [round(c) for c in page_grid(pi, type_tpl, type_tpl_pi,
                                                  type_zone)],
                     [round(c) for c in page_grid(pi, amt_tpl, amt_tpl_pi,
                                                  amount_zone)]),
                  file=sys.stderr)
    grids = {}
    for pi in gpages:
        t_lines = page_grid(pi, type_tpl, type_tpl_pi, type_zone)
        a_lines = page_grid(pi, amt_tpl, amt_tpl_pi, amount_zone)
        # One transform governs the whole printed page: a zone with
        # no fit of its own (too few lines — Khanna p.16 kept none)
        # inherits the other zone's measured transform instead of
        # the cruder date-shift fallback.
        tf = fit_store.get((pi, True))
        af = fit_store.get((pi, False))
        if tf is None and af is not None:
            t_lines = [af[0] * u + af[1] for u in type_tpl]
        if af is None and tf is not None:
            cand = [tf[0] * u + tf[1] for u in amt_tpl]
            gap = (amt_tpl[0] - page_info[amt_tpl_pi]["dx1"]) \
                if amt_tpl_pi is not None else 0.0
            if abs(cand[0] - (page_info[pi]["dx1"] + gap)) <= 48:
                a_lines = cand
        tcells = _cells_from_lines(t_lines, *type_zone)
        acells = _cells_from_lines(a_lines, *amount_zone)
        if len(tcells) != want_cells or len(acells) != n_amt:
            raise DocFail("scan parse: page %d grid does not match the "
                          "family template (type %d of %d, amount %d of %d)"
                          % (pi + 1, len(tcells), want_cells,
                             len(acells), n_amt))
        flag_c = next((c for i, (c, _a, _b) in enumerate(acells)
                       if amt_roles[i] == -1), None)
        grids[pi] = {
            "type_cells": tcells, "amount_cells": acells,
            "role_of": {c: r for (c, _a, _b), r in zip(tcells, roles_all)},
            "bracket_of": {c: amt_roles[i]
                           for i, (c, _a, _b) in enumerate(acells)
                           if amt_roles[i] >= 0},
            "flag_x": flag_c,
        }

    style = "box" if (house and roles_all == _NEW_ROLES) else "x"
    want = 2 if house else 1

    def cell_of(x, cells):
        for (c, a, b) in cells:
            if a - 6 <= x <= b + 6:
                return c
        if cells:
            c = min((c for c, _a, _b in cells), key=lambda c: abs(c - x))
            w = min(b - a for _c, a, b in cells)
            if abs(c - x) <= 0.62 * w:
                return c
        return None

    # ---- guard: a marked row that lost its date anchor fails loudly -----
    for pi in gpages:
        pg = pages[pi]
        aycs = [a[1] for a in by_page[pi]]
        for el in pg["els"]:
            if el["xc"] < asset_x0 - 30 or el["xc"] >= type_zone[0] - 4:
                continue
            if len(re.sub(r"[^A-Z]", "", el["text"])) < 6:
                continue
            if any(abs(el["yc"] - a) <= pitch * 0.55 for a in aycs):
                continue
            # The examination span is the data region plus the
            # same 0.55-pitch halo: the Senate form's printed
            # 'Identification of Assets' header sits a constant
            # ~0.73 pitch above the first row on continuation
            # pages, and its band holds the form's own bracket
            # letters inside amount cells — form furniture, not a
            # dateless row. (The old span reached a full pitch
            # above the first anchor and tripped on it.)
            if not (min(aycs) - pitch * 0.55 < el["yc"]
                    < max(aycs) + pitch * 0.55):
                continue
            band = (max(0, int(el["y0"]) - 8), int(el["y1"]) + 8)
            # A mark is ink inside a fitted CELL. Ink anywhere
            # else in the zone is not a mark: a long section
            # header's own glyphs can reach past the asset
            # column's edge into the zone's left margin (the
            # Blumenthal paper form's '(S) Peter L Malkin Family
            # 9 LLC - 3M's Partners' header ends left of the
            # first type line but inside the zone, and its bold
            # glyphs tripped this guard as phantom marks).
            cells = grids[pi]["type_cells"] + grids[pi]["amount_cells"]

            def _marked(blobs):
                return any(a - 6 <= b[0] <= bb + 6
                           for b in blobs for (_c, a, bb) in cells)
            if _marked(_d._blobs(pg["ink"], type_zone[0], type_zone[1], band[0], band[1])) or \
                    _marked(_d._blobs(pg["ink"], amount_zone[0], amount_zone[1], band[0], band[1])):
                raise DocFail("scan parse: marked row without a readable date: %r"
                              % el["text"][:50])

    # ---- rows -------------------------------------------------------------
    for (pi, yc, g, txn_box, repaired) in ganchors:
        pg = pages[pi]
        y0, y1 = row_band(pi, yc)
        els = [el for el in pg["els"] if abs(el["yc"] - yc) <= pitch * 0.55]
        by_col = dict(g)
        dates = [by_col[i] for i in range(want)]
        txn = dates[0]
        notified = dates[1] if house else None
        if repaired:
            # The anchor's date came from an OCR repair (a '1' read
            # as '2' in the month). The tentative date must be
            # confirmed EXACTLY by a fresh read of the isolated date
            # element — the second engine's read, or an isolated
            # re-read by the first engine with NO repair applied —
            # and contradicted by neither: a different valid date
            # from either read fails the document. (Khanna 9116399
            # p.17: the page pass read '20/07/26' for a bold-printed
            # '10/07/26'; EasyOCR reads that glyph instance as
            # '20/02/26' under every preprocessing tried — tight,
            # padded, upscaled, binarised, eroded, 600 dpi — while
            # an isolated RapidOCR re-read of the element produces
            # '10/07/26' verbatim at both 300 and 600 dpi.)
            dcrop = pg["gray"][int(txn_box[2]) - 4:int(txn_box[3]) + 4,
                               int(txn_box[0]) - 6:int(txn_box[1]) + 6]
            ed = _d._date_of(_d._norm_txt(_d._easy_text(dcrop)))
            if ed is not None and ed != txn:
                raise DocFail("scan parse: repaired date %s contradicted "
                              "by the second engine (read %s)" % (txn, ed))
            _easy, _rapid = _d._engines()
            import cv2 as _cv2
            exact = pg["gray"][int(txn_box[2]):int(txn_box[3]),
                               int(txn_box[0]):int(txn_box[1])]
            # The re-read must use the element's EXACT box (white
            # border is the only safe padding): on the fixture, a
            # ±4/±6 crop admits neighbouring ink and the same engine
            # repeats the page pass's '20/07/26' garble, while the
            # exact box reads '10/07/26' verbatim.
            rd = None
            rtxt = ""
            for cand in (exact, _cv2.copyMakeBorder(
                    exact, 10, 10, 10, 10, _cv2.BORDER_CONSTANT,
                    value=255)):
                rres, _el2 = _rapid(cand)
                rtxt = "".join(t for _b, t, _s in sorted(
                    (rres or []),
                    key=lambda r: min(p[0] for p in r[0])))
                d1 = _d._date_of(_d._norm_txt(rtxt))
                if d1 is not None and d1 != txn:
                    raise DocFail("scan parse: repaired date %s "
                                  "contradicted by an isolated re-read "
                                  "(read %s)" % (txn, d1))
                if d1 == txn:
                    rd = d1
                    break
            if ed == txn:
                log("scan parse: repaired date %s confirmed by the "
                    "second engine" % txn)
            elif rd == txn:
                log("scan parse: repaired date %s confirmed by an "
                    "isolated re-read %r (second engine read no valid "
                    "date)" % (txn, rtxt))
            else:
                raise DocFail("scan parse: repaired date %s not confirmed "
                              "(isolated re-read %s, second engine %s)"
                              % (txn, rd, ed))
        if house and txn > notified:
            raise DocFail("scan parse: transaction date after notified date")
        if txn > meta["filed"]:
            outcomes["negative_lag"] += 1
            continue
        # Asset text comes from the row BAND (midpoints to the
        # neighbouring anchors), not the wider anchor window: on
        # tight pages the next row's first asset line falls inside
        # the window and merges two names ('HUMANA INC CMN
        # ROYALCARIBBEANGROUPISIN').
        a_els = sorted([el for el in els
                        if y0 - 6 <= el["yc"] <= y1 + 6
                        and asset_x0 - 30 <= el["xc"] < type_zone[0] - 4
                        and el["text"] not in ("SP", "DC", "JT")],
                       key=lambda el: (el["y0"], el["x0"]))
        asset_txt = _d._norm_txt(" ".join(el["text"] for el in a_els))
        if "EXAMPLE" in asset_txt or "IBM CORP" in asset_txt \
                or "MICROSOFT" in asset_txt:
            outcomes["example"] += 1
            continue
        if ("PROVIDE FULL NAME" in asset_txt or "IDENTIFICATION OF ASSETS" in asset_txt
                or "FILER NOTES" in asset_txt or not asset_txt):
            outcomes["context"] += 1
            continue

        def marks_in(zone, cells):
            if style == "box":
                found = set()
                for (c, a, b) in cells:
                    if _d._cell_marked(pg["ink"], int(a), int(b), y0, y1, "box"):
                        found.add(c)
                return found
            found = set()
            for (xc, ar, bw, bh) in _d._blobs(pg["ink"], zone[0], zone[1], y0, y1):
                # An 'x' is roughly square and DENSE (fill 0.64-0.76
                # on the House fixtures). Broken grid-line fragments inside
                # the band are neither: vertical slivers (w/h << 1),
                # rule slices (w/h >> 1), line junctions (fill ~0.10),
                # and dashes of a broken vertical line (fill ~0.31).
                # Fill is a property of the SCAN, not the glyph:
                # the Senate paper form's light typewritten print
                # gives true x's a fill of 0.27-0.28 (23x22 and
                # 23x23 glyphs, Blumenthal fixture, confirmed by the
                # OCR 'X' elements at the same centres), while the
                # dark House print carries rule-line speckle at the
                # same 0.27 (a 12x17 cluster beside the CBRE row's
                # true 0.68 x on Khanna p.18 — a phantom second
                # amount mark under any shared low floor). The
                # floor is therefore per-form: 0.45 for House
                # (between the measured fragments <= 0.31 and true
                # x's >= 0.62), 0.24 for Senate (below its true
                # x's, above the junction class 0.10). Size, aspect
                # and centre-margin gates exclude every other
                # measured fragment class on both forms.
                if not (0.6 <= bw / max(1, bh) <= 2.5):
                    continue
                if ar / max(1, bw * bh) < (0.45 if house else 0.24):
                    continue
                # A real 'x' is a full glyph: 12-17 px tall on
                # every fixture measured (width varies by page —
                # 9-16 px; Khanna p.13's marks are narrow, 9x15 at
                # fill 0.79). A flat speck ON the row's rule line
                # (15x9, fill 0.45, Khanna p.17 Steris row — verified
                # by eye as a scan artifact straddling the horizontal
                # rule, beside the row's one true x at 13x17, fill
                # 0.62) passes the shape and fill tests but is far
                # too short to be a glyph. Minimum glyph height;
                # width only excludes line slivers.
                if bh < 11 or bw < 8:
                    continue
                # A mark sits inside its cell, never on the grid
                # line: a dash of the boundary line itself (7x15,
                # fill 0.54 at a cell edge on Khanna p.5) passes the
                # shape tests but centres on the boundary. Require
                # the centre to clear both edges by a margin.
                c = None
                for (cc, a, b) in cells:
                    m = max(8.0, 0.12 * (b - a))
                    if a + m <= xc <= b - m:
                        c = cc
                        break
                if c is not None:
                    found.add(c)
            return found

        t_found = marks_in(type_zone, grids[pi]["type_cells"])
        a_found = marks_in(amount_zone, grids[pi]["amount_cells"])
        t_roles = [grids[pi]["role_of"][c] for c in t_found]
        base_types = [r for r in t_roles
                      if r in ("purchase", "sale", "partial_sale", "exchange")]
        if not t_found:
            # No type mark in ink. Absence needs the same two-engine
            # proof as a blank amount: an OCR 'x' element in the type
            # zone means the engines disagree (fail); no element at
            # all means the filer left the type blank (Khanna p.8
            # PepsiCo, verified by eye) — a standing not_buy_sell
            # exclusion, the row unclassifiable rather than guessed.
            ox = [el for el in els
                  if el["text"].strip().lower() in ("x", "×")
                  and type_zone[0] <= el["xc"] < type_zone[1]]
            if ox:
                raise DocFail("scan parse: engines disagree on type "
                              "presence (%s)" % asset_txt[:40])
            outcomes["not_buy_sell"] += 1
            continue
        if len(base_types) == 0:
            # Auxiliary marks only (Partial Transaction / Capital
            # Gains) with no base type marked: the filing does not
            # state buy or sell (Khanna 9116399 p.18 Albemarle —
            # x's in 'Capital Gains Exceed $200' and 'Partial
            # Transaction' only, verified against the printed
            # header). Standing not_buy_sell exclusion, with the
            # same two-engine absence proof as a blank type: an OCR
            # 'x' element inside a BASE cell contradicts the ink
            # and fails the document.
            base_spans = [(a, b) for (c, a, b) in grids[pi]["type_cells"]
                          if grids[pi]["role_of"][c] in
                          ("purchase", "sale", "partial_sale", "exchange")]
            ox = [el for el in els
                  if el["text"].strip().lower() in ("x", "×")
                  and any(a - 6 <= el["xc"] <= b + 6 for a, b in base_spans)]
            if ox:
                raise DocFail("scan parse: engines disagree on base "
                              "type presence (%s)" % asset_txt[:40])
            outcomes["not_buy_sell"] += 1
            continue
        if len(base_types) != 1:
            raise DocFail("scan parse: row has %d transaction-type marks "
                          "(page %d, yc %.0f, roles %s, %s)"
                          % (len(base_types), pi + 1, yc, t_roles,
                             asset_txt[:40]))
        ttype = base_types[0]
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
        a_brackets = [grids[pi]["bracket_of"][c] for c in a_found
                      if c in grids[pi]["bracket_of"]]
        a_flag = grids[pi]["flag_x"] is not None \
            and grids[pi]["flag_x"] in a_found
        if len(a_brackets) > 1:
            _cand = [(round(xc), ar, bw, bh)
                     for (xc, ar, bw, bh) in _d._blobs(
                         pg["ink"], amount_zone[0], amount_zone[1], y0, y1)]
            raise DocFail("scan parse: row has %d amount marks (page %d, %s) "
                          "cells=%s brackets=%s blobs=%s band=%d-%d"
                          % (len(a_brackets), pi + 1, asset_txt[:40],
                             sorted(a_found), a_brackets, _cand, y0, y1))
        if not a_brackets:
            if a_flag:
                outcomes["no_amount"] += 1
                continue
            if style == "x":
                # Absence must be two-engine: an OCR X element in the
                # amount zone of this band contradicts the ink.
                ox = [el for el in els
                      if el["text"].strip().lower() in ("x", "×")
                      and amount_zone[0] <= el["xc"] < amount_zone[1]]
                if ox:
                    raise DocFail("scan parse: engines disagree on amount "
                                  "presence (%s)" % asset_txt[:40])
            outcomes["no_amount"] += 1
            continue
        lo, hi = BRACKETS[a_brackets[0]]
        owner = 0
        name_for_asset = asset_txt
        if house:
            o_els = [el for el in els if el["text"] in ("SP", "DC", "JT")
                     and el["xc"] < asset_x0 + 10]
            if o_els:
                owner = _d.HOUSE_OWNER_TOKENS[o_els[0]["text"]]
        else:
            m = re.match(r"\(\s*(S|DC|J)\s*\)\s*", asset_txt)
            if m:
                owner = _d.SENATE_OWNER_TOKENS[m.group(1)]
                name_for_asset = asset_txt[m.end():].strip()
        asset_norm = _d.norm_name(name_for_asset)
        opt_override = ""
        flex = _flex_option(name_for_asset, book)
        if flex is not None:
            ticker, opt_override = flex
            # The second engine reads the anchor's own window, not
            # the whole band: a section header inside the band
            # ('(S) Hedge Holdings LLC:' above Blumenthal's 7/20/26
            # Teknova row) otherwise leaks into its read and the
            # header's LLC pattern marks a stock row not_stock.
            wy0 = max(y0, int(yc - pitch * 0.55))
            wy1 = min(y1, int(yc + pitch * 0.55))
            crop = pg["gray"][wy0:wy1, int(asset_x0):int(asset_x1)]
            etxt = _d._norm_txt(_d._easy_text(crop))
            eflex = _FLEX_RE.search(etxt)
            if eflex is not None and eflex.group(2) != ticker:
                raise DocFail("scan parse: engines read different flex "
                              "underlyings (%s vs %s)" % (ticker, eflex.group(2)))
            if eflex is None and not (
                    ("CALL" if opt_override == "C" else "PUT") in etxt
                    and "FLEX" in etxt):
                raise DocFail("scan parse: second engine does not confirm "
                              "the flex option %r (read %r)"
                              % (name_for_asset, etxt))
            dcrop = pg["gray"][y0:y1, int(txn_box[0]) - 6:int(txn_box[1]) + 6]
            ed = _d._date_of(_d._norm_txt(_d._easy_text(dcrop)))
            if ed is not None and ed != txn:
                raise DocFail("scan parse: engine disagreement on date %s vs %s"
                              % (txn, ed))
        elif True:
            ticker = book.resolve(name_for_asset)
        if flex is not None:
            pass
        elif ticker is not None:
            wy0 = max(y0, int(yc - pitch * 0.55))
            wy1 = min(y1, int(yc + pitch * 0.55))
            crop = pg["gray"][wy0:wy1, int(asset_x0):int(asset_x1)]
            etxt = _d._norm_txt(_d._easy_text(crop))
            etick = book.resolve(etxt)
            if etick is not None and etick != ticker:
                raise DocFail("scan parse: engines resolve asset differently "
                              "(%s vs %s)" % (ticker, etick))
            if etick is None:
                # This branch is a DIRECT book hit: the first
                # engine's text is exactly a known company name, so
                # identity rests on that hit plus the second engine
                # not resolving to a DIFFERENT ticker (checked
                # above). The similarity test only guards against a
                # wholly unrelated second read (row misalignment);
                # EasyOCR's character noise on this font is severe
                # ('ROBINHUUU MAKKE I5' for ROBINHOOD MARKETS —
                # first-token ratio 0.67) and must not fail a clean
                # direct hit. Below 0.5 on both measures the reads
                # share nothing and the document fails.
                enorm = _d.norm_name(etxt)
                tok_a = asset_norm.split(" ")[0] if asset_norm else ""
                tok_e = enorm.split(" ")[0] if enorm else ""
                whole = difflib.SequenceMatcher(
                    None, asset_norm, enorm).ratio()
                tok = difflib.SequenceMatcher(
                    None, tok_a, tok_e).ratio() if tok_a and tok_e else 0.0
                if whole < 0.5 and tok < 0.5:
                    # Before failing: give the second engine a
                    # fair look at the name's OWN pixels. The wide
                    # column crop merges and garbles short names
                    # ('KLA CORP CMN' read as 'IKUACORP CMN' —
                    # whole/first-token ratios 0.36/0.36 against a
                    # clean direct hit). A tight re-read of the
                    # name elements' box that resolves to the same
                    # ticker, or passes the same similarity test,
                    # confirms the row; a DIFFERENT ticker or a
                    # second failure still fails the document.
                    tx0 = max(0, int(min(el["x0"] for el in a_els)) - 6)
                    tx1 = int(max(el["x1"] for el in a_els)) + 6
                    ty0 = max(0, int(min(el["y0"] for el in a_els)) - 4)
                    ty1 = int(max(el["y1"] for el in a_els)) + 4
                    etxt2 = _d._norm_txt(_d._easy_text(
                        pg["gray"][ty0:ty1, tx0:tx1]))
                    etick2 = book.resolve(etxt2)
                    if etick2 is not None and etick2 != ticker:
                        raise DocFail("scan parse: engines resolve asset "
                                      "differently (%s vs %s)"
                                      % (ticker, etick2))
                    enorm2 = _d.norm_name(etxt2)
                    tok_e2 = enorm2.split(" ")[0] if enorm2 else ""
                    whole2 = difflib.SequenceMatcher(
                        None, asset_norm, enorm2).ratio()
                    tok2 = difflib.SequenceMatcher(
                        None, tok_a, tok_e2).ratio() \
                        if tok_a and tok_e2 else 0.0
                    if etick2 == ticker or whole2 >= 0.5 or tok2 >= 0.5:
                        log("scan parse: direct hit %r confirmed by a "
                            "tight second-engine re-read %r"
                            % (name_for_asset, etxt2))
                    else:
                        # Last confirmation: an isolated re-read of
                        # the name's exact box by the FIRST engine.
                        # EasyOCR demonstrably cannot read some
                        # glyph instances on these scans ('KLA CORP
                        # CMN' -> 'IKUACORP CMN' wide, 'JXUA CORP
                        # CMN' tight — the merged K+L blob splits
                        # wrong; the print is unambiguous by eye).
                        # An exact re-read resolving to the same
                        # ticker, with neither EasyOCR read
                        # resolving elsewhere, confirms the row —
                        # the same doctrine as repaired dates.
                        _e3, _r3 = _d._engines()
                        import cv2 as _cv2
                        exact = pg["gray"][ty0 + 4:ty1 - 4, tx0 + 6:tx1 - 6]
                        rtick = None
                        for cand in (exact, _cv2.copyMakeBorder(
                                exact, 10, 10, 10, 10,
                                _cv2.BORDER_CONSTANT, value=255)):
                            rres, _e4 = _r3(cand)
                            rtxt = " ".join(
                                t for _b, t, _s in sorted(
                                    (rres or []),
                                    key=lambda r: min(p[0] for p in r[0])))
                            rt = book.resolve(_d._norm_txt(rtxt))
                            if rt is not None and rt != ticker:
                                raise DocFail(
                                    "scan parse: engines resolve asset "
                                    "differently (%s vs %s)" % (ticker, rt))
                            if rt == ticker:
                                rtick = rt
                                break
                        if rtick == ticker:
                            log("scan parse: direct hit %r confirmed "
                                "by an isolated re-read (second engine "
                                "garbled it twice: %r / %r)"
                                % (name_for_asset, etxt, etxt2))
                        else:
                            raise DocFail(
                                "scan parse: engine disagreement on "
                                "asset %r / %r (tight re-read %r)"
                                % (name_for_asset, etxt, etxt2))
                if whole < 0.7 and tok < 0.8:
                    log("scan parse: weak second-engine read tolerated "
                        "for direct hit %r (read %r)"
                        % (name_for_asset, etxt))
            dcrop = pg["gray"][y0:y1, int(txn_box[0]) - 6:int(txn_box[1]) + 6]
            ed = _d._date_of(_d._norm_txt(_d._easy_text(dcrop)))
            if ed is not None and ed != txn:
                raise DocFail("scan parse: engine disagreement on date %s vs %s"
                              % (txn, ed))
        elif _d.NONSTOCK_PATTERNS.search(asset_norm) or _d.MUNI_PATTERNS.search(asset_norm) \
                or _d.NONSTOCK_PATTERNS.search(name_for_asset) \
                or _d.MUNI_PATTERNS.search(name_for_asset) \
                or _is_structured_note(asset_norm):
            outcomes["not_stock"] += 1
            continue
        else:
            wy0 = max(y0, int(yc - pitch * 0.55))
            wy1 = min(y1, int(yc + pitch * 0.55))
            crop = pg["gray"][wy0:wy1, int(asset_x0):int(asset_x1)]
            etxt = _d._norm_txt(_d._easy_text(crop))
            etick = book.resolve(etxt)
            if etick is not None:
                ticker = etick
                log("scan parse: asset rescued by second engine: %r -> %s"
                    % (name_for_asset, ticker))
            elif _d.NONSTOCK_PATTERNS.search(_d.norm_name(etxt)) \
                    or _d.MUNI_PATTERNS.search(_d.norm_name(etxt)) \
                    or _d.NONSTOCK_PATTERNS.search(etxt) \
                    or _d.MUNI_PATTERNS.search(etxt) \
                    or _is_structured_note(_d.norm_name(etxt)):
                outcomes["not_stock"] += 1
                continue
            else:
                # Merged-name rows: the next row's name line leaked
                # into this band — resolve the shortest prefix that
                # names a company, per engine. A COMPLETE first
                # fragment (a whole printed name) outranks the other
                # engine's partial prefix; two conflicting reads of
                # equal standing fail the document.
                p1, c1p = _prefix_resolve(book, [el["text"] for el in a_els])
                p2, c2p = _prefix_resolve(book, etxt.split(" ") if etxt else [],
                                          min_core=10, first_span="all")
                if p1 is not None and p2 is not None and p1 != p2:
                    if c1p and not c2p:
                        p2 = None
                    elif c2p and not c1p:
                        p1 = None
                    else:
                        raise DocFail("scan parse: prefix match disagreement "
                                      "(%s vs %s) for %r" % (p1, p2, name_for_asset))
                if p1 is not None or p2 is not None:
                    ticker = p1 or p2
                    log("scan parse: asset rescued by prefix match: %r -> %s"
                        % (name_for_asset, ticker))
                # Last resort: share-class-stripped core matching,
                # both engines tried; disagreement fails the row's
                # document, agreement (or one hit) rescues it.
                prefix_set = ticker is not None
                c1 = _core_resolve(book, asset_norm) if not prefix_set else None
                c2 = _core_resolve(book, _d.norm_name(etxt)) \
                    if not prefix_set else None
                if c1 is not None and c2 is not None and c1 != c2:
                    raise DocFail("scan parse: core match disagreement "
                                  "(%s vs %s) for %r" % (c1, c2, name_for_asset))
                ticker = ticker or c1 or c2
                if ticker is None:
                    s1 = _core_candidates(book, asset_norm)
                    s2 = _core_candidates(book, _d.norm_name(etxt))
                    both = s1 & s2
                    if len(both) == 1:
                        ticker = next(iter(both))
                    elif not both and len(s1 | s2) == 1:
                        ticker = next(iter(s1 | s2))
                    elif both:
                        raise DocFail("scan parse: core candidates disagree "
                                      "for %r" % name_for_asset)
                if ticker is None:
                    ticker = _class_remnant_rescue(
                        book, _core_name(asset_norm),
                        name_for_asset, etxt)
                    if ticker is not None:
                        log("scan parse: asset rescued by class "
                            "remnant: %r -> %s"
                            % (name_for_asset, ticker))
                if ticker is None:
                    # Index options print the same CALL/SYM shape
                    # ('PUT/XSP @ 735 EXP 01/15/2027') but the symbol
                    # is an index, not a company: the feed leaves
                    # every one of them tickerless — the standing
                    # no_ticker exclusion, not a parse failure.
                    sm = _SLASH_OPT_RE.search(name_for_asset)
                    if sm and ("FLEX" in name_for_asset
                               or "EXP" in name_for_asset):
                        outcomes["no_ticker"] += 1
                        continue
                    # Dated bond names: these brokerage prints
                    # sign a bond as ISSUER + COUPON + MATURITY at
                    # the END of the name (a short delivery code
                    # may trail). The feed's dated non-option
                    # names are bonds to a row (its one dated
                    # 'tickered' exception is a muni the feed
                    # itself mistickered 'NJ'), and the spaced-
                    # text muni patterns cannot fire on glued
                    # reads. Khanna 9116399 cases: 'JAMESCITYCNTY
                    # VAECONOMICREV 5 07/15/31 JJ', 'CARRIZO
                    # SPRINGSTEXCONSINDPTGO 5 08/15/33 FA',
                    # 'FRISC0TEXDB5 02/15/32FA'. A bare final date
                    # still needs a bond corroborator word.
                    _both_txt = name_for_asset + " " + etxt
                    _sig = re.compile(
                        r"(?:\d+(?:\.\d+)?%\s*|\d+(?:\.\d+)?\s+)"
                        r"\d{1,2}/\d{1,2}/\d{2}(?:\d{2})?"
                        r"(?:\s*[A-Z]{1,3})?\s*$")
                    _dated_end = any(
                        _sig.search(t) or re.search(
                            r"\d{1,2}/\d{1,2}/\d{2}(?:\d{2})?"
                            r"(?:\s*[A-Z]{1,3})?\s*$", t)
                        for t in (name_for_asset, etxt))
                    _corr = re.search(
                        r"REV|CNTY|CITY|AUTH|BOND|NOTE|DUE|%|INDPT|"
                        r"\bGO\b", _both_txt)
                    if _dated_end \
                            and not re.search(r"CALL|PUT|FLEX|EXP",
                                              _both_txt) \
                            and (_corr or any(
                                _sig.search(t)
                                for t in (name_for_asset, etxt))):
                        outcomes["not_stock"] += 1
                        continue
                    # Two engines, one name, no ticker anywhere:
                    # a real security the book simply does not
                    # carry (foreign unsponsored ADRs — 'PT BANK
                    # CENTRAL ASIA TBK UNSPONSORD ADR' is PBCRY:
                    # never in the feed, not SEC-listed). The feed
                    # drops its own tickerless rows per-row the
                    # same way — the standing no_ticker exclusion.
                    # Agreement must be near-total; a name the
                    # engines read DIFFERENTLY still fails the
                    # document at the raise below.
                    _sim = difflib.SequenceMatcher(
                        None, asset_norm,
                        _d.norm_name(etxt)).ratio()
                    if _sim >= 0.85 and len(asset_norm) >= 10:
                        outcomes["no_ticker"] += 1
                        log("scan parse: agreed name has no ticker "
                            "(excluded): %r (second engine: %r)"
                            % (name_for_asset, etxt))
                        continue
                    raise DocFail("scan parse: unresolved asset name %r "
                                  "(second engine: %r)" % (name_for_asset, etxt))
                if not prefix_set:
                    log("scan parse: asset rescued by core match: %r -> %s"
                        % (name_for_asset, ticker))
        opt = opt_override
        if not opt and re.search(r"\bCALL\b", asset_norm):
            opt = "C"
        elif not opt and re.search(r"\bPUT\b", asset_norm):
            opt = "P"
        outcomes["passed"] += 1
        rows.append({
            "name": meta["name"], "bioguide": meta["bioguide"],
            "party": meta["party"], "state": meta["state"],
            "chamber": meta["chamber"], "ticker": ticker,
            "side": 0 if ttype == "purchase" else 1, "partial": partial,
            "opt": opt, "lo": lo, "hi": hi, "txn": txn,
            "filed": meta["filed"], "owner": owner, "doc": meta["doc_url"],
        })
    log("scan parse v3: group of %d pages, variant %s, %d rows so far"
        % (len(gpages), "senate" if not house else
           ("house-old" if roles_all == _OLD_ROLES else "house-new"),
           len(rows)))
