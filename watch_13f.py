#!/usr/bin/env python3
"""13F watch — keeps committee-holdings-source.json on each tracked
filer's LATEST 13F-HR, so the Holdings table can never sit a quarter
behind again (the Q3 2026 filings sat unused for two weeks because
nothing watched EDGAR; found by Johnny 2026-11-29).

Runs nightly inside update-market.yml, after the chart data updater
(whose finance-chart-daily.json supplies quarter-end closes) and
before build_holdings_data.py. For each tracked CIK it compares
EDGAR's latest 13F period/accession with the source file's; on a
newer filing (or a same-period restatement) it rebuilds just that
filer's rows from the filing's information table:

  - displayed rows are re-derived by CUSIP (shares + reported value);
    a row whose CUSIPs are gone exits the table;
  - a displayed name that gains an options position gains an options
    row; an options position on any name worth >= 0.5% of the book
    is shown too (the site's options convention: value = the filing's
    reported value of the underlying shares, shares null);
  - new stock positions are added at >= 0.5% of the filer's book
    (total reported value, stock + options), or >= $10M for filers
    whose table shows essentially the whole book;
  - investors[] period/quarter/accession (and book_m where the
    source carries it) move to the new filing.

Outputs: the updated source (unless --dry-run), plus
13f-watch-report.json / .md describing per-filer changes, errors,
and staleness alarms. The workflow files GitHub issues from the
report: one change-diff issue per changed filer, one alarm issue
for any error or stale filer. Exit code 2 when any filer errored
or is stale, so the step shows failed even though the run continues.

Value units: 13F filers report `value` in thousands OR in dollars
(filer-specific). The scale is detected per filer from a displayed
row whose ticker has a quarter-end close in the site's price file
(raw value / shares x close) and snapped to 1000 or 1,000,000.
"""
import json, os, re, sys, time, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.abspath(__file__))
EDGAR_UA = 'Johnny ONeal johnny-website@muse.ai'
INV_ORDER = ['buffett', 'klarman', 'tepper', 'druck', 'dalio', 'simons',
             'baker', 'aschenbrenner']

# ------------------------------------------------------------------ EDGAR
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
    for i in range(len(d['filings']['recent'].get('form', []))):
        block = d['filings']['recent']
        if block['form'][i] in ('13F-HR', '13F-HR/A'):
            out.append(dict(form=block['form'][i], period=block['reportDate'][i],
                            filed=block['filingDate'][i], acc=block['accessionNumber'][i],
                            primary=block.get('primaryDocument', [''])[i]))
    return out

def best_per_period(filings):
    by = {}
    for f in filings:
        p = f['period']
        if p not in by or f['filed'] > by[p]['filed']:
            by[p] = f
    return by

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

def period_tables(cik, period_filings):
    """Amendment-aware (stock, options) aggregates for one period.
    stock: cusip -> {name, shares, value_k, n_stock}; options:
    (cusip, putCall) -> {name, shares, value_k}. Values are the
    filing's raw reported units (thousands or dollars, per filer)."""
    fs = sorted(period_filings, key=lambda f: f['filed'])
    stock = opts = None
    for f in fs:
        rows = info_table(cik, f)
        s, o = {}, {}
        for r in rows:
            cus = r.get('cusip', '')
            if not cus:
                continue
            try: sh = int(float(r.get('sshPrnamt', '0') or 0))
            except ValueError: sh = 0
            try: val = int(float(r.get('value', '0') or 0))
            except ValueError: val = 0
            pc = r.get('putCall')
            if pc:
                d = o.setdefault((cus, pc), dict(name=r.get('nameOfIssuer', ''), shares=0, value_k=0))
                d['shares'] += sh
                d['value_k'] += val
            else:
                d = s.setdefault(cus, dict(name=r.get('nameOfIssuer', ''), shares=0, value_k=0, n_stock=0))
                d['shares'] += sh
                d['value_k'] += val
                d['n_stock'] += 1
        if f['form'] == '13F-HR':
            stock, opts = s, o
        else:
            t = amendment_type(cik, f)
            if t == 'RESTATEMENT' or stock is None:
                stock, opts = s, o
            else:  # NEW HOLDINGS partial amendment: merge
                for c, v in s.items():
                    if c in stock:
                        stock[c]['shares'] += v['shares']
                        stock[c]['value_k'] += v['value_k']
                        stock[c]['n_stock'] += v['n_stock']
                    else:
                        stock[c] = v
                for k, v in o.items():
                    if k in opts:
                        opts[k]['shares'] += v['shares']
                        opts[k]['value_k'] += v['value_k']
                    else:
                        opts[k] = v
    return stock or {}, opts or {}

# ------------------------------------------------------------------ names
TICKER_OVERRIDE = {
    'T19377109': None, '43849R105': 'HONA', '82982L103': 'SITE',
    '68389X105': 'ORCL', '038222105': 'AMAT', '607828100': 'MOD',
    '69331C108': 'PCG', '91332U101': 'U', '88023U101': 'SGI',
    '651639106': 'NEM', '06849F108': 'B', '008474108': 'AEM',
    '22266T109': 'CPNG', '958102105': 'WDC', '343412102': 'FLR',
    '830830105': 'SKY', '03831W108': 'APP', '149568107': 'CVCO',
    '234264109': 'DAKT', '84615Q103': 'SPCX', '77543R102': 'ROKU',
    '87305R109': 'TTMI', '76243J105': 'RYTM', '444859102': 'HUM',
    '000899104': 'ADMA', '44916Y106': 'PURR', '595112103': 'MU',
    '780259305': 'SHEL', '747525103': 'QCOM', '30303M102': 'META',
    '478160104': 'JNJ', '02209S103': 'MO', '26875P101': 'EOG',
    '92826C839': 'V', '74736K101': 'QRVO', '80004C200': 'SNDK',
    '49177J102': 'KVUE', '71654V408': 'PBR', '922042858': 'VWO',
    '46434G103': 'IEMG', '464288588': 'MBB', '007903107': 'AMD',
    '91324P102': 'UNH', '218352102': 'CORT', 'G7997R103': 'STX',
    '94419L101': 'W', '29786A106': 'ETSY', '351858105': 'FNV',
    '009066101': 'ABNB', '74624M102': 'P', '166764100': 'CVX',
    '808513105': 'SCHW', '45337C102': 'INCY', '654106103': 'NKE',
    '316841105': 'FIG', 'N97284108': 'NBIS', '90138F102': 'TWLO',
    '00971T101': 'AKAM', 'H5919C104': 'ONON', '146869102': 'CVNA',
    '594918104': 'MSFT', '37637K108': 'GTLB', '79589L106': 'IOT',
    '92189F676': 'SMH',
}
NAME_OVERRIDE = {
    'T19377109': 'Bending Spoons', '43849R105': 'Honeywell Aerospace',
    '922042858': 'Vanguard FTSE Emerging Markets ETF',
    '46434G103': 'iShares Core MSCI Emerging Markets ETF',
    '464288588': 'iShares MBS ETF',
    '06849F108': 'Barrick Mining Corp',
    '44916Y106': 'Hyperliquid Strategies Inc',
    '74624M102': 'Everpure Inc',
    '88023U101': 'Somnigroup International Inc',
    '84615Q103': 'Space Exploration Technologies',
    '82982L103': 'SiteOne Landscape Supply Inc',
    '038222105': 'Applied Materials Inc',
    '69331C108': 'PG&E Corp',
    '87305R109': 'TTM Technologies Inc',
    '26875P101': 'EOG Resources Inc',
    '351858105': 'Franco-Nevada Corp',
    '808513105': 'Charles Schwab Corp',
    'G7997R103': 'Seagate Technology Holdings',
    '80004C200': 'SanDisk Corp',
    '71654V408': 'Petrobras',
    '91324P102': 'UnitedHealth Group Inc',
    'H5919C104': 'On Holding AG',
    'N97284108': 'Nebius Group',
    '03831W108': 'AppLovin Corp',
    '149568107': 'Cavco Industries Inc',
    '92189F676': 'VanEck Semiconductor ETF',
}

def norm_name(n):
    n = n.upper()
    n = re.sub(r'[^A-Z0-9 ]', ' ', n)
    n = re.sub(r'\b(INC|CORP|CORPORATION|CO|LTD|LIMITED|PLC|NV|SA|AG|HOLDINGS|HLDGS|GROUP|THE|COM|LP|LLC)\b', '', n)
    return re.sub(r'\s+', ' ', n).strip()

def clean_name(raw, cusip):
    if cusip in NAME_OVERRIDE:
        return NAME_OVERRIDE[cusip]
    n = raw.title()
    n = re.sub(r'\bIncorporated\b', 'Inc', n)
    return re.sub(r'\s+', ' ', n).strip()

_tickers = [None]
def resolve_ticker(cusip, issuer_name):
    if cusip in TICKER_OVERRIDE:
        return TICKER_OVERRIDE[cusip]
    if _tickers[0] is None:
        try:
            d = json.loads(http_get('https://www.sec.gov/files/company_tickers.json',
                                    EDGAR_UA))
            _tickers[0] = {norm_name(v['title']): v['ticker'] for v in d.values()}
        except Exception:
            _tickers[0] = {}
    return _tickers[0].get(norm_name(issuer_name))

# ------------------------------------------------------------------ prices
class SitePrices:
    def __init__(self, path):
        d = json.load(open(path))
        self.series = {}
        for tick, s in d['series'].items():
            self.series[tick] = [(b[0], b[4]) for b in (s.get('bars') or [])
                                 if b[4] is not None]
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

def detect_scale(inv_rows, stock, prices, period):
    rows = [r for r in inv_rows if r['form'] == 'Stock'
            and r.get('ticker') and prices.has(r['ticker']) and r.get('cusips')]
    rows.sort(key=lambda r: -(r['shares'] or 0))
    for r in rows:
        raw = sum(stock[c]['value_k'] for c in r['cusips'] if c in stock)
        sh = sum(stock[c]['shares'] for c in r['cusips'] if c in stock)
        px = prices.close_on(r['ticker'], period)
        if raw and sh and px:
            return 1000 if raw / (sh * px / 1e6) < 31623 else 1000000
    raise ValueError('no scale evidence (no displayed row with a site price)')

def q_label(period):
    y, m = int(period[:4]), int(period[5:7])
    return f"Q{(m - 1) // 3 + 1} {y}"

# ------------------------------------------------------------------ rebuild
def rebuild_filer(inv, old_rows, stock, opts, prev_stock, div):
    """Returns (new_rows, diff) applying the documented refresh rules."""
    stock_total_m = sum(v['value_k'] for v in stock.values()) / div
    opt_total_m = sum(v['value_k'] for v in opts.values()) / div
    book = stock_total_m + opt_total_m
    used = {c for r in old_rows for c in r.get('cusips', [])}
    cov = (len([c for c in prev_stock if c in used]) / len(prev_stock)
           if prev_stock else 0)
    full_book = cov >= 0.8
    diff = dict(exits=[], adds=[], big_moves=[], newopts=[])
    kept = []
    old_by_key = {(r['company'], r['form']): r for r in old_rows}
    for r in old_rows:
        cus = r.get('cusips', [])
        if r['form'] == 'Stock':
            sh = sum(stock[c]['shares'] for c in cus if c in stock)
            raw = sum(stock[c]['value_k'] for c in cus if c in stock)
            if sh:
                kept.append(dict(inv=inv, company=r['company'], ticker=r.get('ticker'),
                                 cusips=cus, shares=sh, value_m=round(raw / div, 1),
                                 form='Stock'))
                if r.get('shares'):
                    pct = (sh / r['shares'] - 1) * 100
                    if abs(pct) >= 25:
                        diff['big_moves'].append(
                            dict(company=r['company'], ticker=r.get('ticker'),
                                 pct=round(pct, 1), shares_from=r['shares'], shares_to=sh))
            else:
                diff['exits'].append(dict(company=r['company'], ticker=r.get('ticker'),
                                          form=r['form'], was_m=r['value_m']))
        else:
            pc = 'Call' if 'Call' in r['form'] else 'Put'
            raw = sum(opts[(c, pc)]['value_k'] for c in cus if (c, pc) in opts)
            if raw:
                kept.append(dict(inv=inv, company=r['company'], ticker=r.get('ticker'),
                                 cusips=cus, shares=r.get('shares'),
                                 value_m=round(raw / div, 1), form=r['form']))
            else:
                diff['exits'].append(dict(company=r['company'], ticker=r.get('ticker'),
                                          form=r['form'], was_m=r['value_m']))
    have_opt = {(r['company'], 'Call' if 'Call' in r['form'] else 'Put')
                for r in kept if r['form'] != 'Stock'}
    name_by_cusip = {}
    for r in old_rows:
        for c in r.get('cusips', []):
            name_by_cusip[c] = r
    for (c, pc), v in sorted(opts.items(), key=lambda kv: -kv[1]['value_k']):
        base = name_by_cusip.get(c)
        if base and (base['company'], pc) not in have_opt:
            kept.append(dict(inv=inv, company=base['company'], ticker=base.get('ticker'),
                             cusips=[c], shares=None, value_m=round(v['value_k'] / div, 1),
                             form=f'{pc} options'))
            have_opt.add((base['company'], pc))
            diff['newopts'].append(dict(company=base['company'], pc=pc,
                                        value_m=round(v['value_k'] / div, 1)))
        elif not base and v['value_k'] / div >= 0.005 * book:
            tk = resolve_ticker(c, v['name'])
            kept.append(dict(inv=inv, company=clean_name(v['name'], c), ticker=tk,
                             cusips=[c], shares=None, value_m=round(v['value_k'] / div, 1),
                             form=f'{pc} options'))
            diff['adds'].append(dict(company=clean_name(v['name'], c), ticker=tk,
                                     form=f'{pc} options', shares=None,
                                     value_m=round(v['value_k'] / div, 1)))
    cand = [(c, v) for c, v in stock.items() if c not in used and v['shares']]
    cand.sort(key=lambda kv: -kv[1]['value_k'])
    thr = 0.005 * book
    groups = {}
    for c, v in cand:
        vm = v['value_k'] / div
        if vm >= thr or (full_book and vm >= 10):
            tk = resolve_ticker(c, v['name'])
            gkey = tk or clean_name(v['name'], c)
            g = groups.setdefault(gkey, dict(cusips=[], shares=0, raw=0,
                                             name=clean_name(v['name'], c), ticker=tk))
            g['cusips'].append(c)
            g['shares'] += v['shares']
            g['raw'] += v['value_k']
    for g in groups.values():
        kept.append(dict(inv=inv, company=g['name'], ticker=g['ticker'],
                         cusips=g['cusips'], shares=g['shares'],
                         value_m=round(g['raw'] / div, 1), form='Stock'))
        diff['adds'].append(dict(company=g['name'], ticker=g['ticker'], form='Stock',
                                 shares=g['shares'], value_m=round(g['raw'] / div, 1)))
    kept.sort(key=lambda r: -r['value_m'])
    return kept, diff, stock_total_m

# ------------------------------------------------------------------ main
def main():
    args = sys.argv[1:]
    def opt(name, default):
        return args[args.index(name) + 1] if name in args else default
    src_path = opt('--source', os.path.join(ROOT, 'committee-holdings-source.json'))
    daily_path = opt('--daily', os.path.join(ROOT, 'finance-chart-daily.json'))
    report_base = opt('--report', os.path.join(ROOT, '13f-watch-report'))
    dry_run = '--dry-run' in args

    src = json.load(open(src_path))
    prices = SitePrices(daily_path)
    today = datetime.now(timezone.utc).date()
    report = dict(changed={}, errors={}, stale=[], checked=[])
    rows_by_inv = {}
    for r in src['rows']:
        rows_by_inv.setdefault(r['inv'], []).append(r)
    out_investors = []
    out_rows = []

    for meta in src['investors']:
        inv = meta['id']
        old_rows = rows_by_inv.get(inv, [])
        try:
            filings = submissions(meta['cik'])
            by = best_per_period(filings)
            latest = max(by.keys())
            latest_acc = by[latest]['acc']
            latest_filed = by[latest]['filed']
            stale_days = (today - datetime.strptime(latest_filed, '%Y-%m-%d').date()).days
            need = (latest != meta['period']) or (meta.get('acc') not in (None, latest_acc))
            if need:
                pf = [f for f in filings if f['period'] == latest]
                stock, opts = period_tables(meta['cik'], pf)
                div = detect_scale(old_rows, stock, prices, latest)
                prev_stock = {}
                if meta['period'] in by and meta['period'] != latest:
                    ppf = [f for f in filings if f['period'] == meta['period']]
                    prev_stock, _ = period_tables(meta['cik'], ppf)
                kept, diff, stock_total_m = rebuild_filer(
                    inv, old_rows, stock, opts, prev_stock, div)
                diff.update(period_from=meta['period'], period_to=latest,
                            filed=latest_filed, rows_from=len(old_rows),
                            rows_to=len(kept))
                report['changed'][inv] = diff
                new_meta = dict(meta)
                new_meta['period'] = latest
                new_meta['quarter'] = q_label(latest)
                new_meta['acc'] = latest_acc
                if meta.get('book_m'):
                    new_meta['book_m'] = round(stock_total_m)
                out_investors.append(new_meta)
                out_rows.extend(kept)
            else:
                report['checked'].append(inv)
                out_investors.append(meta)
                out_rows.extend(old_rows)
            # staleness guard, evaluated on the post-watch state
            final_period = out_investors[-1]['period']
            if final_period != latest and stale_days > 7:
                report['stale'].append(dict(inv=inv, filer=meta['filer'],
                                            served_period=final_period,
                                            edgar_period=latest, filed=latest_filed,
                                            days=stale_days))
        except Exception as e:
            report['errors'][inv] = f'{type(e).__name__}: {e}'
            out_investors.append(meta)
            out_rows.extend(old_rows)
            # a filer we could not even check: if EDGAR's latest is
            # unknowable we cannot judge staleness; the error alarm fires.

    out_rows.sort(key=lambda r: (INV_ORDER.index(r['inv']) if r['inv'] in INV_ORDER else 99,
                                 -r['value_m']))
    changed = bool(report['changed'])
    if changed and not dry_run:
        tmp = src_path + '.tmp'
        json.dump(dict(investors=out_investors, rows=out_rows), open(tmp, 'w'), indent=1)
        os.replace(tmp, src_path)

    # markdown summary for the issue step
    lines = []
    for inv, d in report['changed'].items():
        name = next(m['name'] for m in src['investors'] if m['id'] == inv)
        lines.append(f"## {name} — {d['period_from']} → {d['period_to']} (filed {d['filed']})")
        lines.append(f"Rows {d['rows_from']} → {d['rows_to']}.")
        if d['exits']:
            lines.append('**Exits:** ' + '; '.join(
                f"{e['company']} ({e['ticker'] or '—'}, was ${e['was_m']}M"
                + (f", {e['form']}" if e['form'] != 'Stock' else '') + ')'
                for e in d['exits']))
        if d['adds']:
            lines.append('**New positions:** ' + '; '.join(
                f"{a['company']} ({a['ticker'] or '—'}, ${a['value_m']}M)" for a in d['adds']))
        if d['newopts']:
            lines.append('**New options rows:** ' + '; '.join(
                f"{n['company']} {n['pc']} options (${n['value_m']}M)" for n in d['newopts']))
        if d['big_moves']:
            lines.append('**Big share moves (≥25%):** ' + '; '.join(
                f"{b['company']} {b['pct']:+}%" for b in d['big_moves']))
        lines.append('')
    if report['errors']:
        lines.append('## Watch errors')
        for inv, e in report['errors'].items():
            lines.append(f'- {inv}: {e}')
    if report['stale']:
        lines.append('## STALE filers (served period >7 days behind EDGAR)')
        for s in report['stale']:
            lines.append(f"- {s['filer']}: serving {s['served_period']}, EDGAR latest "
                         f"{s['edgar_period']} filed {s['filed']} ({s['days']} days ago)")
    if not lines:
        lines = ['No 13F changes, errors, or staleness this run.']
    json.dump(report, open(report_base + '.json', 'w'), indent=1)
    open(report_base + '.md', 'w').write('\n'.join(lines) + '\n')
    print('\n'.join(lines))
    if report['errors'] or report['stale']:
        return 2
    return 0

if __name__ == '__main__':
    sys.exit(main())
