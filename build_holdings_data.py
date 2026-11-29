#!/usr/bin/env python3
"""Build committee-holdings.json — the data file behind the Investor
Committee "Holdings & Cost Basis" table on finance.html.

Sources:
  - committee-holdings-source.json: the committee's disclosed 13F positions
    (per investor: company, ticker, CUSIPs, shares, value, form). Refreshed
    by hand when new 13Fs are worked into the profiles (quarterly cadence).
  - finance-chart-daily.json: the site's own price file (Yahoo Finance v8),
    refreshed by the nightly market run. Current prices and entry-quarter
    prices come from it wherever the ticker is in its universe, so the
    table always matches the rest of the page.
  - Yahoo Finance v8 chart API (the site's own upstream feed) for tickers
    outside that universe, priced as of the same through-date.
  - SEC EDGAR 13F history: each position's ESTIMATED ENTRY is the first
    quarter of its current unbroken run in the filer's 13Fs (floor:
    2013Q2, the first EDGAR XML quarter), priced at that quarter's
    quarter-end close. Entries and bases are computed once and cached in
    this file's own "cache" block; a nightly run only refreshes current
    prices unless the source gains a new position.

Discipline (same as build_shares_data.py): a per-row failure keeps the
previous run's computed values or honest nulls and never raises; only a
missing/corrupt source or price file fails the step, and the workflow
step is continue-on-error, so a failed refresh publishes nothing and
never breaks the market run.
"""
import json, os, re, sys, time, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC_PATH = os.path.join(ROOT, 'committee-holdings-source.json')
PRICES_PATH = os.path.join(ROOT, 'finance-chart-daily.json')
OUT_PATH = os.path.join(ROOT, 'committee-holdings.json')
FLOOR = '2013-06-30'
EDGAR_UA = 'Johnny ONeal johnny-website@muse.ai'
TRACE_CACHE_DIR = os.environ.get('HOLDINGS_TRACE_CACHE')  # local runs only
ENTRIES_SEED = os.environ.get('HOLDINGS_ENTRIES_SEED')    # local runs only


def log(*a):
    print('[holdings]', *a, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- EDGAR
_last = [0.0]

def http_get(url, ua, binary=False, timeout=60):
    dt = time.time() - _last[0]
    if dt < 0.17:
        time.sleep(0.17 - dt)
    req = urllib.request.Request(url, headers={'User-Agent': ua})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read()
    _last[0] = time.time()
    return data if binary else data.decode('utf-8', 'replace')

def edgar_get(url, binary=False):
    return http_get(url, EDGAR_UA, binary=binary)

def submissions(cik):
    d = json.loads(edgar_get(f"https://data.sec.gov/submissions/CIK{int(cik):010d}.json"))
    out = []
    def eat(block):
        for i in range(len(block.get('form', []))):
            if block['form'][i] in ('13F-HR', '13F-HR/A'):
                out.append(dict(form=block['form'][i], period=block['reportDate'][i],
                                filed=block['filingDate'][i], acc=block['accessionNumber'][i],
                                primary=block.get('primaryDocument', [''])[i]))
    eat(d['filings']['recent'])
    return out, d['filings'].get('files', [])

def submissions_extra(cik, file_refs, want_periods):
    extra, covered = [], set()
    for ref in file_refs:
        data = json.loads(edgar_get(f"https://data.sec.gov/submissions/{ref['name']}"))
        for i in range(len(data.get('form', []))):
            if data['form'][i] in ('13F-HR', '13F-HR/A'):
                extra.append(dict(form=data['form'][i], period=data['reportDate'][i],
                                  filed=data['filingDate'][i], acc=data['accessionNumber'][i],
                                  primary=data.get('primaryDocument', [''])[i]))
                covered.add(data['reportDate'][i])
        if want_periods <= covered:
            break
    return extra

def parse_info_table(raw):
    root = ET.fromstring(raw)
    rows = []
    for el in root.iter():
        if el.tag.endswith('infoTable'):
            d = {}
            for ch in el:
                tag = ch.tag.split('}')[-1]
                if tag == 'shrsOrPrnAmt':
                    for sub in ch:
                        d[sub.tag.split('}')[-1]] = (sub.text or '').strip()
                else:
                    d[tag] = (ch.text or '').strip()
            rows.append(d)
    return rows

def aggregate(rows):
    agg = {}
    for r in rows:
        cus = r.get('cusip', '')
        if not cus:
            continue
        a = agg.setdefault(cus, dict(shares=0, n_stock=0))
        try:
            sh = int(float(r.get('sshPrnamt', '0') or 0))
        except ValueError:
            sh = 0
        if r.get('putCall'):
            continue
        a['n_stock'] += 1
        a['shares'] += sh
    return agg

def info_table(cik, filing):
    acc = filing['acc'].replace('-', '')
    base = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{acc}"
    idx = json.loads(edgar_get(f"{base}/index.json"))
    names = [it['name'] for it in idx['directory']['item']]
    xmls = [n for n in names if n.lower().endswith('.xml')]
    cand = [n for n in xmls if 'infotable' in n.lower().replace('_', '').replace('-', '')]
    if not cand:
        cand = [n for n in xmls if n != filing.get('primary', '')]
    if not cand:
        raise ValueError(f'no info table xml in {base}')
    if len(cand) > 1:
        sizes = {it['name']: int(it.get('size') or 0) for it in idx['directory']['item']}
        cand.sort(key=lambda n: -sizes.get(n, 0))
    return parse_info_table(edgar_get(f"{base}/{cand[0]}", binary=True))

def amendment_type(cik, filing):
    acc = filing['acc'].replace('-', '')
    url = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{acc}/{filing['primary'].split('/')[-1]}"
    try:
        txt = edgar_get(url)
    except Exception:
        return None
    m = re.search(r'<amendmentType>([^<]+)</amendmentType>', txt)
    return m.group(1).strip() if m else None

def period_aggregate(cik, period_filings):
    """Amendment-aware: start from the original 13F-HR; a RESTATEMENT
    replaces it; a NEW HOLDINGS amendment (partial by design) merges in,
    never substitutes."""
    fs = sorted(period_filings, key=lambda f: f['filed'])
    agg = None
    for f in fs:
        a = aggregate(info_table(cik, f))
        if f['form'] == '13F-HR':
            agg = a
        else:
            t = amendment_type(cik, f)
            if t == 'RESTATEMENT' or agg is None:
                agg = a
            else:
                for c, v in a.items():
                    if c in agg:
                        agg[c]['shares'] += v['shares']
                        agg[c]['n_stock'] += v['n_stock']
                    else:
                        agg[c] = v
    return agg or {}


# ---------------------------------------------------------------- prices
class SitePrices:
    def __init__(self, path):
        d = json.load(open(path))
        self.through = d['through']
        self.series = {}
        for tick, s in d['series'].items():
            bars = s.get('bars') or []
            self.series[tick] = [(b[0], b[4]) for b in bars if b[4] is not None]

    def close_on(self, ticker, date):
        bars = self.series.get(ticker)
        if not bars:
            return None
        out = None
        for d, c in bars:
            if d <= date:
                out = c
            else:
                break
        return out

    def has(self, ticker):
        return ticker in self.series


class YahooPrices:
    """Window fetches from the site's own upstream feed (Yahoo v8)."""
    UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'

    def __init__(self):
        self.cache = {}

    def close_on(self, ticker, date):
        for cand in self._candidates(ticker):
            v = self._fetch(cand, date)
            if v is not None:
                return v
        return None

    @staticmethod
    def _candidates(ticker):
        out = [ticker]
        if '.' in ticker:
            out.append(ticker.replace('.', '-'))
        if '-' in ticker:
            out.append(ticker.replace('-', '.'))
        return out

    def _fetch(self, ticker, date):
        key = (ticker, date)
        if key in self.cache:
            return self.cache[key]
        val = None
        try:
            t = datetime.strptime(date, '%Y-%m-%d').replace(tzinfo=timezone.utc)
            p1 = int((t - timedelta(days=50)).timestamp())
            p2 = int((t + timedelta(days=3)).timestamp())
            url = (f'https://query2.finance.yahoo.com/v8/finance/chart/{ticker}'
                   f'?period1={p1}&period2={p2}&interval=1d')
            raw = http_get(url, self.UA, timeout=30)
            d = json.loads(raw)
            res = d['chart']['result'][0]
            ts = res['timestamp']
            closes = res['indicators']['quote'][0]['close']
            for i, tt in enumerate(ts):
                day = datetime.fromtimestamp(tt, tz=timezone.utc).strftime('%Y-%m-%d')
                if day <= date and closes[i] is not None:
                    val = closes[i]
        except Exception as e:
            log('yahoo', ticker, date, 'failed:', e)
            val = None
        self.cache[key] = val
        return val


# ---------------------------------------------------------------- tracing
def quarter_ends(end):
    out = []
    y, m = 2013, 6
    while True:
        d = f"{y}-{m:02d}-{'30' if m in (6, 9) else '31'}"
        out.append(d)
        if d == end:
            return out
        m += 3
        if m > 12:
            m, y = 3, y + 1

def next_q(period):
    y, m = int(period[:4]), int(period[5:7])
    m += 3
    if m > 12:
        m, y = 3, y + 1
    return f"{y}-{m:02d}-{'30' if m in (6, 9) else '31'}"

def q_label(period):
    y, m = int(period[:4]), int(period[5:7])
    return f"Q{(m - 1) // 3 + 1} {y}"

def prev_q(period):
    y, m = int(period[:4]), int(period[5:7])
    m -= 3
    if m < 1:
        m, y = 12, y - 1
    return f"{y}-{m:02d}-{'30' if m in (6, 9) else '31'}"

class Tracer:
    def __init__(self, cik, cur_period):
        self.cik = cik
        self.cur_period = cur_period
        recent, files = submissions(cik)
        allf = list(recent)
        need = set(quarter_ends(cur_period))
        if not need <= {f['period'] for f in allf}:
            allf += submissions_extra(cik, files, need)
        self.by = {}
        for f in allf:
            self.by.setdefault(f['period'], []).append(f)
        self.agg_cache = {}

    def agg(self, period):
        if period in self.agg_cache:
            return self.agg_cache[period]
        slim = None
        if TRACE_CACHE_DIR:
            fp = os.path.join(TRACE_CACHE_DIR, f'{self.cik}-{period}.json')
            if os.path.exists(fp):
                raw = json.load(open(fp))
                slim = {c: {'shares': v[0], 'n_stock': v[1]} for c, v in raw.items()}
        if slim is None:
            fs = self.by.get(period)
            slim = period_aggregate(self.cik, fs) if fs else {}
        self.agg_cache[period] = slim
        return slim

    def filed_for(self, period):
        """Filed date of the period's original 13F-HR (earliest if several)."""
        fs = self.by.get(period, [])
        if not fs:
            return None
        orig = [f for f in fs if f['form'] == '13F-HR'] or fs
        return min(f['filed'] for f in orig)

    def trace(self, cusips):
        """{cusip: entry period 'YYYY-MM-DD' or 'FLOOR'} — first quarter of
        the current unbroken run, walking down from the current period."""
        unresolved = set(cusips)
        entry = {}
        walk = [p for p in quarter_ends(self.cur_period) if p < self.cur_period][::-1]
        for p in walk:
            if not unresolved:
                break
            agg = self.agg(p)
            still = set()
            for c in unresolved:
                if c in agg and agg[c]['n_stock'] > 0:
                    still.add(c)
                else:
                    entry[c] = next_q(p)
            unresolved = still
        for c in unresolved:
            entry[c] = 'FLOOR'
        return entry


# ---------------------------------------------------------------- main
def main():
    src = json.load(open(SRC_PATH))
    site = SitePrices(PRICES_PATH)
    yahoo = YahooPrices()
    prev = {}
    prev_cache = {'cusip_entry': {}, 'row_basis': {}}
    if os.path.exists(OUT_PATH):
        try:
            old = json.load(open(OUT_PATH))
            for r in old.get('rows', []):
                prev[(r['inv'], r.get('ticker'), r.get('form'))] = r
            prev_cache = old.get('cache', prev_cache)
        except Exception:
            pass
    cusip_entry = dict(prev_cache.get('cusip_entry', {}))
    row_basis = dict(prev_cache.get('row_basis', {}))
    row_change = dict(prev_cache.get('row_change', {}))
    row_hist = dict(prev_cache.get('row_hist', {}))
    filer_filed = dict(prev_cache.get('filer_filed', {}))
    if ENTRIES_SEED and os.path.exists(ENTRIES_SEED):
        for k, v in json.load(open(ENTRIES_SEED)).items():
            cusip_entry.setdefault(k, 'FLOOR' if v == 'FLOOR-2013Q2' else v)

    investors = {i['id']: i for i in src['investors']}
    tracers = {}

    def get_tracer(inv):
        if inv not in tracers:
            tracers[inv] = Tracer(investors[inv]['cik'], investors[inv]['period'])
        return tracers[inv]

    def ensure_filed(inv):
        period = investors[inv]['period']
        cur = filer_filed.get(inv)
        if cur and cur.get('q') == period:
            return
        try:
            filer_filed[inv] = {'q': period, 'f': get_tracer(inv).filed_for(period)}
        except Exception as e:
            log('filed lookup failed:', inv, e)

    def ensure_change(inv, r, entry_p):
        """Change vs prior quarter (Moomoo-style buckets): new / inc / dec /
        same, from share counts in the filer's own 13F aggregates."""
        bkey = f"{inv}:{r['ticker']}"
        period = investors[inv]['period']
        cur = row_change.get(bkey)
        if cur and cur.get('q') == period:
            return cur
        tr = get_tracer(inv)
        if entry_p == period:
            got = {'q': period, 't': 'new', 'pct': None}
        else:
            agg = tr.agg(prev_q(period))
            prior = 0
            seen = False
            for c in r.get('cusips', []):
                a = agg.get(c)
                if a and a['n_stock'] > 0:
                    prior += a['shares']
                    seen = True
            cur_sh = r.get('shares')
            if not seen or not prior or cur_sh is None:
                got = {'q': period, 't': 'new', 'pct': None}
            else:
                pct = round((cur_sh / prior - 1) * 100, 1)
                t = 'inc' if pct > 0 else ('dec' if pct < 0 else 'same')
                got = {'q': period, 't': t, 'pct': pct}
        row_change[bkey] = got
        return got

    def ensure_hist(inv, r, entry_p):
        """Shares per quarter from the entry quarter to the current one,
        summed over the row's CUSIPs in the filer's 13F aggregates."""
        bkey = f"{inv}:{r['ticker']}"
        period = investors[inv]['period']
        cur = row_hist.get(bkey)
        if cur and cur.get('q') == period:
            return cur['h']
        tr = get_tracer(inv)
        hist = []
        for p in quarter_ends(period):
            if p < entry_p:
                continue
            agg = tr.agg(p)
            sh = 0
            for c in r.get('cusips', []):
                a = agg.get(c)
                if a and a['n_stock'] > 0:
                    sh += a['shares']
            hist.append([p, sh])
        row_hist[bkey] = {'q': period, 'h': hist}
        return hist

    def price_at(ticker, date):
        if ticker is None:
            return None, None
        v = site.close_on(ticker, date)
        if v is not None:
            return v, 'site'
        v = yahoo.close_on(ticker, date)
        if v is not None:
            return v, 'yahoo'
        return None, None

    out_rows = []
    for r in src['rows']:
        inv = r['inv']
        key = (inv, r.get('ticker'), r.get('form'))
        row = {'inv': inv, 'company': r['company'], 'ticker': r.get('ticker'),
               'shares': r.get('shares'), 'value_m': r.get('value_m'),
               'form': r.get('form'), 'basis': None, 'basis_kind': None,
               'entry_q': None, 'price': None, 'gain_pct': None, 'price_src': None,
               'chg': None, 'hist': None}
        try:
            if r.get('form') == 'Stock' and r.get('ticker'):
                price, psrc = price_at(r['ticker'], site.through)
                row['price'] = round(price, 4) if price is not None else None
                row['price_src'] = psrc
                price = row['price']
                bkey = f"{inv}:{r['ticker']}"
                got = row_basis.get(bkey)
                if got is not None and got.get('b') is None:
                    got = None  # a cached miss is not a result; recompute
                if got is None:
                    need = [c for c in r.get('cusips', [])
                            if f'{inv}:{c}' not in cusip_entry]
                    if need:
                        if inv not in tracers:
                            tracers[inv] = Tracer(investors[inv]['cik'],
                                                  investors[inv]['period'])
                        for c, e in tracers[inv].trace(need).items():
                            cusip_entry[f'{inv}:{c}'] = e
                    periods = []
                    for c in r.get('cusips', []):
                        e = cusip_entry.get(f'{inv}:{c}')
                        if e:
                            periods.append(FLOOR if e in ('FLOOR', 'FLOOR-2013Q2') else e)
                    if periods:
                        entry_p = min(periods)
                        basis, _ = price_at(r['ticker'], entry_p)
                        got = {'p': entry_p, 'b': basis}
                        row_basis[bkey] = got
                if got is not None and got.get('b') is not None:
                    row['basis'] = round(got['b'], 4)
                    row['basis_kind'] = 'est'
                    row['entry_q'] = q_label(got['p'])
                if row['basis'] and price:
                    row['gain_pct'] = round((price / row['basis'] - 1) * 100, 1)
                if got is not None:
                    try:
                        ensure_filed(inv)
                        chg = ensure_change(inv, r, got['p'])
                        row['chg'] = {'t': chg['t'], 'pct': chg['pct']}
                        row['hist'] = ensure_hist(inv, r, got['p'])
                    except Exception as e:
                        log('change/hist failed, keeping previous/nulls:', key, e)
                        old = prev.get(key)
                        if old:
                            row['chg'] = old.get('chg')
                            row['hist'] = old.get('hist')
        except Exception as e:
            log('row failed, keeping previous/nulls:', key, e)
            old = prev.get(key)
            if old:
                for f in ('basis', 'basis_kind', 'entry_q', 'price', 'gain_pct',
                          'price_src', 'chg', 'hist'):
                    row[f] = old.get(f)
        out_rows.append(row)

    # Per-investor shorthand for the profile cards: top holding and its
    # share of the 13F book (stock rows only; book total from the source
    # file where the profiles sample a larger book), biggest share-count
    # increase vs the prior quarter, and the current filing's filed date.
    summaries = {}
    for i in src['investors']:
        iid = i['id']
        ensure_filed(iid)
        stock = [r for r in out_rows if r['inv'] == iid and r['form'] == 'Stock']
        book = i.get('book_m') or sum(r['value_m'] or 0 for r in stock)
        top = max(stock, key=lambda r: r['value_m'] or 0) if stock else None
        incs = [r for r in stock if r.get('chg') and r['chg']['t'] == 'inc'
                and r['chg']['pct'] is not None]
        inc = max(incs, key=lambda r: r['chg']['pct']) if incs else None
        summaries[iid] = {
            'top_ticker': top['ticker'] if top else None,
            'top_company': top['company'] if top else None,
            'top_pct': round(top['value_m'] / book * 100, 1) if top and book else None,
            'inc_ticker': inc['ticker'] if inc else None,
            'inc_pct': inc['chg']['pct'] if inc else None,
        }

    out = {
        'generated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'prices_through': site.through,
        'investors': [{'id': i['id'], 'name': i['name'], 'filer': i['filer'],
                       'quarter': i['quarter'],
                       'filed': (filer_filed.get(i['id']) or {}).get('f'),
                       'summary': summaries[i['id']]} for i in src['investors']],
        'rows': out_rows,
        'cache': {'cusip_entry': cusip_entry, 'row_basis': row_basis,
                  'row_change': row_change, 'row_hist': row_hist,
                  'filer_filed': filer_filed},
    }
    tmp = OUT_PATH + '.tmp'
    json.dump(out, open(tmp, 'w'), indent=1)
    os.replace(tmp, OUT_PATH)
    n_basis = sum(1 for r in out_rows if r['basis'] is not None)
    n_price = sum(1 for r in out_rows if r['price'] is not None)
    log(f'wrote {OUT_PATH}: {len(out_rows)} rows, {n_basis} with basis, '
        f'{n_price} with current price, through {site.through}')


if __name__ == '__main__':
    main()
