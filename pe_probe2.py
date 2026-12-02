"""Route-1 probe #2: is the Actions-egress 429 on Yahoo's
getcrumb/quote endpoints transient or persistent? Patient retries
with backoff, alternating hosts, one fresh session; also re-tests
the plain v8 chart endpoint as a control (the nightly builder's
chart calls succeed from this same egress)."""
import json
import time
import requests

SYMS = ["XLK", "XLF", "XLV", "XLE", "XLY", "XLP",
        "XLI", "XLB", "XLU", "XLRE", "XLC"]
BROWSER_PAGE = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                  "AppleWebKit/537.36 (KHTML, like Gecko) "
                  "Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;"
              "q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}
BROWSER_API = dict(BROWSER_PAGE)
BROWSER_API["Accept"] = "application/json, text/plain, */*"
BROWSER_API["Referer"] = "https://finance.yahoo.com/"


def looks_like_crumb(text):
    return bool(text and len(text) <= 32 and "<" not in text
                and " " not in text)


def main():
    # Control: v8 chart (no handshake) from this egress.
    try:
        r = requests.get(
            "https://query1.finance.yahoo.com/v8/finance/chart/XLK",
            params={"range": "5d", "interval": "1d"},
            headers=BROWSER_API, timeout=25)
        print("CONTROL v8 chart status: %d" % r.status_code,
              flush=True)
    except Exception as exc:
        print("CONTROL v8 chart EXC: %s" % exc, flush=True)

    sess = requests.Session()
    try:
        r = sess.get("https://fc.yahoo.com", headers=BROWSER_PAGE,
                     timeout=25)
        print("prime fc: %d cookies=%s"
              % (r.status_code, sorted(sess.cookies.get_dict())),
              flush=True)
    except Exception as exc:
        print("prime fc EXC: %s" % exc, flush=True)

    hosts = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]
    crumb = None
    for attempt in range(6):
        host = hosts[attempt % 2]
        try:
            resp = sess.get("https://%s/v1/test/getcrumb" % host,
                            headers=BROWSER_API, timeout=25)
            text = (resp.text or "").strip()
            print("getcrumb attempt %d via %s: status %d body[:60]=%r"
                  % (attempt + 1, host, resp.status_code, text[:60]),
                  flush=True)
            if looks_like_crumb(text):
                crumb = text
                break
        except Exception as exc:
            print("getcrumb attempt %d EXC: %s" % (attempt + 1, exc),
                  flush=True)
        if attempt < 5:
            time.sleep(20)
    if not crumb:
        print("RESULT: no crumb after 6 patient attempts over ~100s "
              "-> 429 is persistent for this egress, not a brief "
              "window", flush=True)
        return
    url = ("https://query1.finance.yahoo.com/v7/finance/quote"
           "?symbols=%s&crumb=%s" % (",".join(SYMS), crumb))
    resp = sess.get(url, headers=BROWSER_API, timeout=25)
    print("quote status: %d" % resp.status_code, flush=True)
    pe = {}
    if resp.status_code == 200:
        result = ((resp.json().get("quoteResponse") or {})
                  .get("result") or [])
        for q in result:
            v = q.get("trailingPE")
            if isinstance(v, (int, float)) and v > 0:
                pe[q["symbol"]] = round(float(v), 2)
    print("RESULT PE (%d): %s" % (len(pe), json.dumps(pe,
                                                     sort_keys=True)),
          flush=True)


if __name__ == "__main__":
    main()
