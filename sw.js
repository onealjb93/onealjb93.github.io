/* johnny-oneal.com service worker — installable-site machinery (PWA).
 *
 * DATA-CURRENCY RULE (existential for this site): pages and ALL data are
 * NETWORK-FIRST, always. The cache is an offline fallback only — it is
 * never a freshness source, and no data file is ever precached. A visitor
 * must never be shown stale numbers dressed as current.
 *
 * Cache-first is used ONLY for static images and fonts.
 *
 * VERSION: bump this constant on every push that changes any served file,
 * so the activate step evicts every older cache.
 */
const VERSION = 'jbo-pwa-v59';
const STATIC_CACHE = VERSION + '-static';
const PAGE_CACHE = VERSION + '-pages';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  // Cache only the honest offline page — never content, never data.
  event.waitUntil(
    caches.open(PAGE_CACHE)
      .then((cache) => cache.add(OFFLINE_URL))
      .then(() => self.skipWaiting())
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
      .catch(() => {})
  );
});

function isStaticAsset(url) {
  return /\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // cross-origin: untouched

  if (/\.glb$/i.test(url.pathname)) {
    // 3D room models: pure cache-first, no background refresh. The file is
    // megabytes and changes only with a versioned push (the VERSION bump
    // evicts it), so a repeat visit inside a version costs no network.
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  if (isStaticAsset(url)) {
    // Static images/fonts: cache-first (they are not data; content never is).
    event.respondWith(
      caches.match(req).then((hit) => {
        const network = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => hit);
        return hit || network;
      })
    );
    return;
  }

  // Everything else — page navigations, .json, data .js, CSS, scripts:
  // NETWORK-FIRST, with revalidation forced (cache:'no-cache'), so the
  // browser's own HTTP cache can never quietly serve an older copy either:
  // the live response always wins; it also refreshes the offline fallback
  // copy. The SW cache is consulted only when the network fails.
  event.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok && req.mode === 'navigate') {
        const copy = res.clone();
        caches.open(PAGE_CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() =>
      caches.match(req).then((hit) => {
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match(OFFLINE_URL);
        return Response.error();
      })
    )
  );
});
