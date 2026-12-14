/* usage.js — first-party usage counter (analytics Slices 1 + 2:
   page views + visits, and the design's hand-picked feature
   events — site-analytics/DESIGN.md §2). Aggregates only; gates
   run first, in the design's order (DESIGN.md §3). Server-sourced
   events (board posts, comments, recipe submissions, hearts,
   Wire subscriptions) are never fired here: their own records
   are the count, read by the dashboard directly.

   The 2026-12-14 fixes round (AUDIT-2026-12-14): the session's
   entry referrer travels as a HOSTNAME only (body.src — never a
   URL, never a path from another site) and the server maps it to
   a source name; a page that buckets into 'other' carries its
   raw pathname so the dashboard can show which page it was; the
   Books & Podcasts page keys as 'media'; and a device carrying
   the proof flag (jbo-proof-v1 — set only by Muse's own
   verification harnesses) marks its batches proof, so a proof
   session counts in its own excluded class and never inflates
   a real day. */
(function () {
  'use strict';
  if (location.hostname !== 'johnny-oneal.com') return;
  /* Mock pages are copies of real pages and carry this tag, but
     they are not visits: never fire on a mock- path (2026-12-09,
     analytics Slice 2 — the mocks' views landed as 'other'). */
  if (/^mock-/.test((location.pathname.split('/').pop() || ''))) return;
  var LS = window.localStorage, SS = window.sessionStorage;
  function get(k) { try { return LS.getItem(k); } catch (e) { return null; } }
  if (get('jbo-nocount-v1') === '1') return;
  if (navigator.webdriver || /HeadlessChrome|Lighthouse/.test(navigator.userAgent || '')) return;
  var tok = get('jbo-session') || '';
  function fnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; } return h.toString(36); }
  if (tok && get('jbo-usage-own-v1') === fnv(tok)) return;
  var PAGES = {'/':'home','/index.html':'home','/finance.html':'finance','/bitcoin.html':'bitcoin','/recipes.html':'cooking','/messageboard.html':'board','/messages.html':'board','/health.html':'health','/random.html':'world','/games.html':'games','/books.html':'books','/podcasts.html':'podcasts','/media.html':'media','/sustainability.html':'sustainability','/about.html':'about'};
  var page = PAGES[location.pathname] || 'other';
  var today = new Date().toLocaleDateString('en-CA'), cls = 'unknown';
  try { var fs = get('jbo-first-seen-v1'); if (!fs) { LS.setItem('jbo-first-seen-v1', today); cls = 'new'; } else cls = fs === today ? 'new' : 'returning'; } catch (e) {}
  /* Where this session came from: the entry page's referrer,
     captured once per session and reduced to its hostname on
     the spot. An entry from the site itself is not a source
     (stored empty); no referrer at all is 'direct'. Only the
     hostname ever leaves the device. */
  var src = null;
  try {
    var s0 = SS.getItem('jbo-src-v1');
    if (s0 === null) {
      var rh = '';
      try { rh = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
      if (!rh) s0 = 'direct';
      else if (rh === 'johnny-oneal.com' || rh === 'www.johnny-oneal.com' || rh === 'onealjb93.github.io') s0 = '';
      else s0 = rh;
      SS.setItem('jbo-src-v1', s0);
    }
    src = s0 || null;
  } catch (e) {}
  var proof = get('jbo-proof-v1') === '1';
  var queue = [], timer = null, dead = false;
  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (dead || !queue.length) return;
    var payload = { v: 1, cls: cls, events: queue.splice(0) };
    if (src) payload.src = src;
    if (proof) payload.proof = 1;
    var body = JSON.stringify(payload);
    var API = 'https://comments.johnbryantoneal.workers.dev/a/collect';
    if (!tok && navigator.sendBeacon) { try { if (navigator.sendBeacon(API, body)) return; } catch (e) {} }
    var hd = { 'Content-Type': 'application/json' };
    if (tok) hd['Authorization'] = 'Bearer ' + tok;
    fetch(API, { method: 'POST', headers: hd, body: body, keepalive: true, credentials: 'include' })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (res) { if (res && res.own) { dead = true; queue.length = 0; if (tok) { try { LS.setItem('jbo-usage-own-v1', fnv(tok)); } catch (e) {} } } })
      .catch(function () {});
  }
  function push(e, d, o) {
    if (dead) return;
    var ev = { e: e, p: page }; if (d) ev.d = d; if (o) ev.o = o;
    queue.push(ev);
    if (queue.length >= 8) flush(); else if (!timer) timer = setTimeout(flush, 10000);
  }
  try { if (!SS.getItem('jbo-visit-v1')) { SS.setItem('jbo-visit-v1', '1'); push('visit_start'); } } catch (e) {}
  /* An 'other' page view carries its raw path (pathname only —
     never a query string) so the dashboard can name the page. */
  var otherPath = null;
  if (page === 'other') {
    var pn = location.pathname || '';
    if (pn && pn.length <= 120) otherPath = pn;
  }
  push('page_view', null, otherPath);
  flush();
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
  var FEATURE_KEYS = { checklist_run: 1, guided_review_opened: 1, guided_review_completed: 1, chart_fullscreen_opened: 1, people_bubble_opened: 1, indicator_explainer_opened: 1, recipe_opened: 1, recipe_submit_opened: 1, grocery_list_opened: 1, photo_fullscreen_opened: 1, health_review_opened: 1, health_tracker_used: 1, game_started: 1, search_run: 1, share_tapped: 1, app_download_tapped: 1, signin_card_shown: 1, signin_card_tapped: 1, signin_card_dismissed: 1 };
  window.jboUsage = function (key, dim) { if (key === 'page_view' || key === 'visit_start' || FEATURE_KEYS[key]) push(key, dim); };
})();
