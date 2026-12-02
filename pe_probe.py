"""Route-1 probe: Yahoo cookie+crumb handshake variants, run INSIDE
GitHub Actions (the environment where the sector P/E fetch failed
with 'no crumb issued'). Prints, per variant: prime statuses,
cookie names set, crumb outcome, v7 quote status, and the trailing
P/E dict on success. Never prints the crumb value itself.
"""
import json
import requests

SYMS = ["XLK", "XLF", "XLV", "XLE", "XLY", "XLP",
        "XLI", "XLB", "XLU", "XLRE", "XLC"]
HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]

NASDAQ_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                  "AppleWebKit/537.36 (KHTML, like Gecko) "
                  "Chrome/120.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
}
BROWSER_PAGE = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                  "AppleWebKit/537.36 (KHTML, like Gecko) "
                  "Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;"
              "q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Upgrade-Insecure-Requests": "1",
}
BROWSER_API = dict(BROWSER_PAGE)
BROWSER_API["Accept"] = "application/json, text/plain, */*"
BROWSER_API["Sec-Fetch-Dest"] = "empty"
BROWSER_API["Sec-Fetch-Mode"] = "cors"
BROWSER_API["Sec-Fetch-Site"] = "same-site"
BROWSER_API["Referer"] = "https://finance.yahoo.com/"


def looks_like_crumb(text):
    return bool(text and len(text) <= 32 and "<" not in text
                and " " not in text)


def try_quote(sess, headers, crumb, host):
    url = ("https://%s/v7/finance/quote?symbols=%s&crumb=%s"
           % (host, ",".join(SYMS), crumb))
    resp = sess.get(url, headers=headers, timeout=25)
    pe = {}
    if resp.status_code == 200:
        try:
            result = ((resp.json().get("quoteResponse") or {})
                      .get("result") or [])
            for q in result:
                v = q.get("trailingPE")
                if isinstance(v, (int, float)) and v > 0:
                    pe[q["symbol"]] = round(float(v), 2)
        except Exception as exc:
            return resp.status_code, "json err: %s" % exc
    return resp.status_code, pe


def run_variant(name, primes, api_headers, crumb_hosts,
                quote_host, use_crumb=True):
    sess = requests.Session()
    prime_info = []
    for url, hdrs in primes:
        try:
            r = sess.get(url, headers=hdrs, timeout=25)
            prime_info.append("%s->%d" % (url.split("/")[2],
                                          r.status_code))
        except Exception as exc:
            prime_info.append("%s->EXC %s"
                              % (url.split("/")[2],
                                 type(exc).__name__))
    cookies = sorted(sess.cookies.get_dict().keys())
    crumb = None
    crumb_note = "not attempted"
    if use_crumb:
        crumb_note = "none"
        for host in crumb_hosts:
            try:
                resp = sess.get("https://%s/v1/test/getcrumb" % host,
                                headers=api_headers, timeout=25)
                text = (resp.text or "").strip()
                if looks_like_crumb(text):
                    crumb = text
                    crumb_note = "ok via %s (len %d)" % (host,
                                                         len(text))
                    break
                crumb_note = ("%s status %d body[:80]=%r"
                              % (host, resp.status_code, text[:80]))
            except Exception as exc:
                crumb_note = "%s EXC %s" % (host, type(exc).__name__)
    if use_crumb and not crumb:
        print("VARIANT %s: primes=%s cookies=%s crumb=%s -> FAIL"
              % (name, prime_info, cookies, crumb_note), flush=True)
        return False
    try:
        if use_crumb:
            status, pe = try_quote(sess, api_headers, crumb,
                                   quote_host)
        else:
            url = ("https://%s/v7/finance/quote?symbols=%s"
                   % (quote_host, ",".join(SYMS)))
            resp = sess.get(url, headers=api_headers, timeout=25)
            status, pe = resp.status_code, {}
            if status == 200:
                result = ((resp.json().get("quoteResponse") or {})
                          .get("result") or [])
                for q in result:
                    v = q.get("trailingPE")
                    if isinstance(v, (int, float)) and v > 0:
                        pe[q["symbol"]] = round(float(v), 2)
    except Exception as exc:
        print("VARIANT %s: quote EXC %s" % (name, exc), flush=True)
        return False
    ok = len(pe) == len(SYMS)
    print("VARIANT %s: primes=%s cookies=%s crumb=%s quote=%d "
          "pe_count=%d %s -> %s"
          % (name, prime_info, cookies, crumb_note, status,
             len(pe), json.dumps(pe, sort_keys=True) if pe else "",
             "SUCCESS" if ok else "fail"), flush=True)
    return ok


def main():
    try:
        info = requests.get("https://ipinfo.io/json", timeout=15).json()
        print("EGRESS: %s" % {k: info.get(k) for k in
                              ("city", "region", "country", "org")},
              flush=True)
    except Exception as exc:
        print("EGRESS: lookup failed %s" % exc, flush=True)

    fc = "https://fc.yahoo.com"
    fin = "https://finance.yahoo.com/"
    finq = "https://finance.yahoo.com/quote/XLK"
    yahoo = "https://www.yahoo.com/"
    guce = "https://guce.yahoo.com/consent"

    results = {}
    results["V1-current-replica"] = run_variant(
        "V1-current-replica", [(fc, NASDAQ_HEADERS)], NASDAQ_HEADERS,
        HOSTS, HOSTS[0])
    results["V2-browser-prime-fc"] = run_variant(
        "V2-browser-prime-fc", [(fc, BROWSER_PAGE)], BROWSER_API,
        HOSTS, HOSTS[0])
    results["V3-prime-finance-home"] = run_variant(
        "V3-prime-finance-home", [(fin, BROWSER_PAGE)], BROWSER_API,
        HOSTS, HOSTS[0])
    results["V4-prime-finance-quote"] = run_variant(
        "V4-prime-finance-quote", [(finq, BROWSER_PAGE)], BROWSER_API,
        HOSTS, HOSTS[0])
    results["V5-prime-yahoo-home"] = run_variant(
        "V5-prime-yahoo-home", [(yahoo, BROWSER_PAGE)], BROWSER_API,
        HOSTS, HOSTS[0])
    results["V6-no-prime"] = run_variant(
        "V6-no-prime", [], BROWSER_API, HOSTS, HOSTS[0])
    results["V7-cookies-only-no-crumb"] = run_variant(
        "V7-cookies-only-no-crumb", [(fc, BROWSER_PAGE)], BROWSER_API,
        HOSTS, HOSTS[0], use_crumb=False)
    results["V8-query2-end-to-end"] = run_variant(
        "V8-query2-end-to-end", [(fc, BROWSER_PAGE)], BROWSER_API,
        [HOSTS[1]], HOSTS[1])
    results["V9-consent-then-fc"] = run_variant(
        "V9-consent-then-fc",
        [(guce, BROWSER_PAGE), (fc, BROWSER_PAGE)], BROWSER_API,
        HOSTS, HOSTS[0])
    results["V10-double-fc-prime"] = run_variant(
        "V10-double-fc-prime",
        [(fc, BROWSER_PAGE), (fc, BROWSER_PAGE)], BROWSER_API,
        HOSTS, HOSTS[0])
    print("SUMMARY: %s" % json.dumps(results), flush=True)


if __name__ == "__main__":
    main()
