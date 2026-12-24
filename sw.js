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
const VERSION = 'jbo-pwa-v198';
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
  // Evict ONLY this worker's own cache family (jbo-pwa-*). Other
  // workers own other families — fin-sw.js owns fin-data-* — and
  // deleting theirs on every version bump wiped the Finance
  // page's chart-data cache on the v196 and v197 activations
  // (2026-12-23), forcing a 55 MB re-download through the finance
  // worker on the next Investing visit. A worker retires its own
  // old versions, never another worker's caches.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('jbo-pwa-') && !k.startsWith(VERSION)).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
      .catch(() => {})
  );
});

function isStaticAsset(url) {
  return /\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)$/i.test(url.pathname);
}

// --- admin push: the icon badge while the app is closed ------
// The comments Worker pushes the Admin queues' live total when
// it changes (the owner opted in from Admin → Notifications).
// The payload is the whole message: {count, title, body, url}.
// The badge is set from the count alone — a count of zero
// clears it — and a notification carries the same number in
// words. Every step is defensive: a malformed payload still
// shows a plain notification, and a badge API that is absent
// (or throws) never breaks the handler.
function setBadgeFromCount(count) {
  const n = Number(count) || 0;
  const apply = (target) => {
    if (!target) return Promise.resolve();
    if (n > 0 && typeof target.setAppBadge === 'function') {
      return target.setAppBadge(n);
    }
    if (n <= 0 && typeof target.clearAppBadge === 'function') {
      return target.clearAppBadge();
    }
    return Promise.resolve();
  };
  return Promise.resolve()
    .then(() => apply(self.registration))
    .catch(() => {})
    .then(() => apply(self.navigator))
    .catch(() => {});
}

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {}
  const title = data.title || 'Admin';
  const body = data.body || 'Something is waiting on you';
  const url = data.url || '/';
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'jbo-admin',
      data: { url },
    }),
    setBadgeFromCount(data.count),
  ]).catch(() => {}));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data &&
    event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => {
        for (const client of list) {
          if ('focus' in client) {
            if ('navigate' in client) {
              client.navigate(url).catch(() => {});
            }
            return client.focus();
          }
        }
        return self.clients.openWindow(url);
      })
      .catch(() => {}));
});

// If the push service rotates this device's subscription, re-
// register the fresh one with the comments Worker so the icon
// badge never silently stops. Best-effort by design: the Admin
// bubble's Notifications section also re-registers on open.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const res = await fetch(
        'https://comments.johnbryantoneal.workers.dev' +
        '/push/vapid-public-key');
      const body = await res.json();
      const key = body && body.key;
      if (!key) return;
      const pad = '='.repeat((4 - (key.length % 4)) % 4);
      const b64 = (key + pad).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(b64);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) {
        bytes[i] = raw.charCodeAt(i);
      }
      const sub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: bytes,
      });
      await fetch(
        'https://comments.johnbryantoneal.workers.dev' +
        '/owner/push-subscribe', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Comments-Request': '1',
          },
          body: JSON.stringify(sub.toJSON()),
        });
    } catch (e) { /* the Admin open re-registers instead */ }
  })());
});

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
