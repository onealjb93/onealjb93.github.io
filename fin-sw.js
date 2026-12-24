/* fin-sw.js — cache-first stale-while-revalidate for the Finance
   page's three chart data files (load-speed build, 2026-11-23).

   Registered from finance.html only. It intercepts fetches for
   exactly these paths and nothing else — every other request,
   on every page, passes through untouched:

     finance-chart-first.json   (the first-paint split)
     finance-chart-daily.json   (the full daily file)
     finance-chart-data.json    (the weekly file)
     fine30/<KEY>.json          (30-minute bars, ~60 days)
     fine60/<KEY>.json          (hourly bars, ~730 days)

   The fine files (Phase B, 2026-11-24) ride the same discipline
   with one difference: their freshness key is `through_et`, the
   last bar's ET date, which the fine builder writes as a
   top-level key ahead of the bars — throughOf reads whichever
   key the file carries. A returning visitor paints fine data
   instantly; a stale fine file is stale only in its last
   session, because past bars are final.

   Strategy per handled request:
   - A cached copy younger than 26 hours is returned immediately;
     in parallel the network copy is fetched, and the cache entry
     is replaced ONLY when the network copy's `through` date
     differs from the cached copy's — `through`, not timestamps,
     decides, so re-pushing an identical file costs nothing and a
     new data day always lands. (The page's own background refresh
     picks the fresh copy up on the same terms as any fetch.)
   - A cached copy older than 26 hours is never painted from:
     the request goes network-first (a missed workflow evening
     plus a full day is the hard bound on staleness), falling
     back to the cached copy only if the network fails.
   - No cached copy: network, then cache what arrived.

   The `through` date and the storage time ride in a small
   metadata cache beside the responses, so the big bodies are
   never parsed just to decide freshness — `through` is read
   from the head of the network text, where the pipeline writes
   it as a top-level key ahead of the series block.

   Cache name is versioned: bump it to kill a bad cache.
   v3 (2026-12-05): store() can no longer reject — a failed
   cache write (quota, memory pressure) used to reject
   refresh() itself, so the daily file "didn't arrive" on
   phones where the download succeeded but the 54 MB cache
   write failed. The bump also retires every v2 entry sight
   unseen, so no possibly-bad cached daily body survives.
   2026-12-24 (cache name unchanged): two repairs. (1) The
   activate cleanup now retires only this worker's own
   fin-data-* family — it used to delete every other cache,
   including the site worker's, and the site worker returned
   the favour, so each activation wiped the other side's
   caches and every site push forced a full 55 MB re-download
   on the next Investing visit. (2) refresh() no longer reads
   the whole body as text inside the worker to find the
   `through` date: it reads the first bytes of a cloned stream
   for the head, and the cache receives a streaming clone —
   the 55 MB body is never materialised as a string here. */
'use strict';

var CACHE = 'fin-data-v3';
var META = 'fin-data-v3-meta';
var HANDLED = ['finance-chart-first.json', 'finance-chart-daily.json', 'finance-chart-data.json'];
var MAX_AGE_MS = 26 * 60 * 60 * 1000;

function handledName(url) {
    var path = new URL(url).pathname;
    for (var i = 0; i < HANDLED.length; i++) {
        if (path.slice(-HANDLED[i].length) === HANDLED[i]) return HANDLED[i];
    }
    // A fine file's cache name is its own path tail, so each of
    // the 252 files keys its own entry and its own metadata.
    var fm = /\/(fine30\/[^\/]+\.json|fine60\/[^\/]+\.json)$/.exec(path);
    if (fm) return fm[1];
    return null;
}

function throughOf(text) {
    // Top-level "through" is written before "series"; the first
    // match in the head of the file is the file's own date. Fine
    // files carry "through_et" instead — the same idea, the
    // fine builder's own key.
    var head = text.slice(0, 4096);
    var m = /"through":"([^"]+)"/.exec(head);
    if (m) return m[1];
    m = /"through_et":"([^"]+)"/.exec(head);
    return m ? m[1] : null;
}

/* The metadata key is a plain relative path — a 'meta:' prefix
   would parse as a URL scheme and the Cache API would refuse it. */
function metaKey(name) { return 'meta/' + name; }

function readMeta(name) {
    return caches.open(META).then(function (c) {
        return c.match(metaKey(name)).then(function (r) {
            return r ? r.json() : null;
        });
    }).catch(function () { return null; });
}

function writeMeta(name, through) {
    return caches.open(META).then(function (c) {
        return c.put(metaKey(name), new Response(JSON.stringify({ through: through, at: Date.now() }), {
            headers: { 'Content-Type': 'application/json' }
        }));
    }).catch(function () { /* metadata is an optimisation; its loss is a cache miss, never an error */ });
}

function store(name, request, response, through) {
    var copy = response.clone();
    return caches.open(CACHE).then(function (c) {
        return c.put(request, copy);
    }).then(function () { return writeMeta(name, through); })
    .catch(function () { /* the cache is an optimisation: a write
        that fails must never take the network response down with
        it — refresh() already holds the fresh copy, and the
        cache simply stays a miss for next time. */ });
}

/* Read just the head of a cloned response body and extract
   the `through` date from it, then cancel the stream. The
   daily file is ~55 MB: reading it whole as text inside the
   worker was the memory event behind the phone failures in
   this file's history. The head read touches a few KB; the
   body itself is never materialised here. Falls back to a
   full text read only where no stream reader exists. */
function headThrough(response) {
    if (!response.body || typeof response.body.getReader !== 'function') {
        return response.text().then(throughOf).catch(function () { return null; });
    }
    var reader = response.body.getReader();
    var parts = [];
    var total = 0;
    function step() {
        return reader.read().then(function (r) {
            if (r.done || total >= 8192) {
                try { reader.cancel(); } catch (e) {}
                var decoder = new TextDecoder();
                var text = '';
                for (var i = 0; i < parts.length; i++) text += decoder.decode(parts[i], { stream: true });
                text += decoder.decode();
                return throughOf(text);
            }
            parts.push(r.value);
            total += r.value.length;
            return step();
        });
    }
    return step().catch(function () { return null; });
}

/* Fetch the network copy; if its `through` moved, replace the
   cache entry. Returns the network response (for network-first
   callers). Any failure rejects and the caller decides. The
   response streams to the caller and (on a `through` move) to
   the cache as a clone — neither copy is read into a string. */
function refresh(name, request) {
    return fetch(request).then(function (response) {
        if (!response || !response.ok) throw new Error('HTTP ' + (response && response.status));
        var forCache = response.clone();
        var forHead = response.clone();
        return headThrough(forHead).then(function (through) {
            return readMeta(name).then(function (meta) {
                if (!meta || meta.through !== through) {
                    return store(name, request, forCache, through).then(function () { return response; });
                }
                return response;
            });
        });
    });
}

self.addEventListener('install', function (event) {
    self.skipWaiting();
});

self.addEventListener('activate', function (event) {
    // Retire only this worker's own fin-data-* family (a bump
    // retires the previous fin-data names outright). Every other
    // cache belongs to another worker — the site worker owns
    // jbo-pwa-* — and deleting those from here wiped the site's
    // caches on every finance activation, just as the site
    // worker's cleanup wiped these. A worker retires its own
    // old versions, never another worker's caches.
    event.waitUntil(
        caches.keys().then(function (names) {
            return Promise.all(names.map(function (n) {
                return (n === CACHE || n === META || n.indexOf('fin-data-') !== 0) ? null : caches.delete(n);
            }));
        }).then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('fetch', function (event) {
    var name = handledName(event.request.url);
    if (!name || event.request.method !== 'GET') return; // untouched pass-through
    event.respondWith(
        caches.open(CACHE).then(function (cache) {
            return cache.match(event.request).then(function (cached) {
                if (!cached) return refresh(name, event.request);
                return readMeta(name).then(function (meta) {
                    var age = meta && meta.at ? Date.now() - meta.at : Infinity;
                    if (age > MAX_AGE_MS) {
                        // Never painted from: network-first, the
                        // stale copy only as a failure fallback.
                        return refresh(name, event.request).catch(function () { return cached; });
                    }
                    // Paint the cached copy now; refresh behind it.
                    event.waitUntil(refresh(name, event.request).catch(function () { /* the cached copy already answered */ }));
                    return cached;
                });
            });
        }).catch(function () {
            // The cache layer itself failed: an ordinary fetch is
            // the answer — a cache miss, never a broken page.
            return fetch(event.request);
        })
    );
});
