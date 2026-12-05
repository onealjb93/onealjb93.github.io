// Comments widget — the drop-in replacement for the giscus embed on
// Johnny O'Neal's website. Talks to the Comments store Worker
// (../src/index.js); visitors sign in with Google or X, never GitHub.
//
// Drop-in shape (per page notes: INTEGRATION.md):
//   <div class="jbo-comments" data-thread="board/general"></div>
//   <script src="comments-widget.js"
//           data-api="https://comments.johnbryantoneal.workers.dev">
//   </script>
// data-providers="google" on the script tag limits the sign-in
// buttons to the listed providers (absent = all of them). X joins
// the list when its app is configured on the Worker.
// data-api can also sit on the container. A page carries ONE widget
// instance (the same constraint giscus had): the message board's
// tabs switch threads by setting the container's data-thread
// attribute, which the widget observes and reloads — the direct
// analogue of giscus's setConfig message.
//
// Rendering rules: all visitor text goes through textContent, never
// innerHTML, so a comment can contain anything printable and still
// be inert. Styling rides the site's own CSS variables (glass
// surface, subtext, border, link) with fallbacks, so the widget
// matches the page in both themes.
//
// The sign-in return (fixed 2026-12-03): a session cookie set while
// the Worker origin was top-level (the popup / redirect chain) sits
// in a cookie jar Firefox and Safari will not hand to this page's
// cross-site fetches — the first live check failed exactly there.
// So a completed sign-in lands back here carrying a one-time token
// (URL fragment, or the popup's message); the widget trades it at
// /auth/exchange, whose response sets the session cookie in the
// jar this page's fetches use, then re-reads /me. Touch browsers
// take the whole tab through the redirect flow (the popup pattern
// is a separate tab there, whose opener message never arrives),
// and the widget re-checks /me whenever the tab comes back to the
// front, so a finished sign-in is picked up without a reload.
//
// The session repair (2026-12-04): that jar still failed two ways
// on Johnny's phone — the first /me after the exchange could
// answer null until a refresh (his photo lagged the sign-in), and
// the cookie sometimes vanished days later. Three changes: the
// exchange now also returns the session token in its body and
// /me echoes the current one, and the token is kept in THIS
// site's first-party storage and presented as a Bearer — a
// credential whose home no third-party purge can reach, which
// the Worker accepts as the same session and answers by
// re-setting the cookie, so the jar heals itself. /me and the
// other session answers are no-store, so no cached {user:null}
// can answer a live read. And a failed read never settles the
// state signed-out any more: ensure() stays unsettled and
// retries until a read answers, and a tab returning to the front
// re-verifies whenever the state is unsettled or a stored token
// says a session exists. Sign-out — the menu's explicit press,
// the only way out — clears the stored copy first.
//
// The one board + the sign-in bubble (2026-12-04, Johnny's
// ruling): there is ONE message board — a single stream of every
// post on the site, each carrying a tag naming its page (a tag is
// a reader's lens, never a separate board and never a posting
// requirement). The board page's container carries
// data-stream="all": it renders the composer first (the front
// door), then the tag filters, then the stream itself, read from
// the Worker's /stream. Page sections keep their own thread view
// of the same posts. And no surface narrates sign-in state: the
// composer stands open in both states, and a signed-out visitor
// who starts typing or presses Post gets the site's R1 sign-in
// bubble — liquid glass, the real Google "G", one tap — while
// their words stay in the box; a Post pressed signed-out completes
// by itself once the sign-in settles, on the popup path and on
// the redirect path alike (the intent is stashed with the draft).
//
// The town square, finished (2026-12-04, completion pass): the
// composer's tag choice and the reader's filters are ONE tag set
// — the same six page tags, in the same order, in the same chips
// (an earlier cut offered only four posting contexts beside six
// filters: two taxonomies, and the redundancy Johnny named).
//
// The front door, redesigned (2026-12-04, Johnny's verdict on the
// town square: the tag set still RENDERED twice — the composer's
// row and the filter row stacked above the stream, two cards of
// furniture before the first post; his benchmark is X: the
// stream is the front door). Now: the tag set is rendered ONCE,
// as the filter lens at the head of the stream, and the composer
// carries no tag row at all — a post takes the lens's selected
// tag, or the board itself (General) when the lens is on All.
// The composer is one line — avatar, field, Post — and the
// stream is the page's body from the first screen. The same
// verdict brought post deletion: a Delete control on the
// reader's own posts (and on every post for the owner, user 1),
// rendered only when the Worker's read flags say canDelete; one
// press raises a glass-bubble confirm naming the post, and the
// Worker enforces authorship server-side on /comments/delete.
// The stream carries a presence line computed from the real
// /stream payload — the recent voices, the post count in the
// record served, the latest poster and when — never a faked
// crowd; and
// the square stays in motion: posts settle in on arrival, and a
// visible tab re-reads the stream on a slow poll, merging new
// posts live when the reader is at the square and offering them
// on a pill when they have scrolled into the stream, so nothing
// ever shifts under their eyes. The bubble decision reads the
// session fresh: before the bubble may rise — on a first
// keystroke or a Post press — the widget re-reads /me, so a
// visitor the settled state wrongly holds as signed out is never
// asked to sign in; and the stream surface re-checks the session
// when its tab returns to the front, like every other surface.
//
// The header account chip (2026-12-03): account state has ONE home
// on every page. Johnny picked Style D3 — Two Doors, One Chip:
// the avatar lives inside the Explore pages chip itself, at its
// left, always visible in both states. One capsule, two
// independent press targets: the avatar opens the account menu
// (the profile hub); the words open the pages menu. Neither
// press opens the other's menu. Signed out the avatar shows an
// empty portrait and a press starts the same sign-in flow the
// comments bar used; signed in it shows the visitor's Google
// photo (or their initial). The old in-card sign-in bar is gone:
// no page narrates sign-in state any more. Both surfaces run on
// the single Auth core below — one /me, one exchange, one flow —
// so a sign-in finished anywhere settles everywhere on the page.
(function () {
  'use strict';

  var script = document.currentScript;
  var API = (script && script.getAttribute('data-api')) || '';
  var PROVIDERS = (script && script.getAttribute('data-providers')) || '';
  var styleDone = false;

  function injectStyle() {
    if (styleDone) return;
    styleDone = true;
    var css =
      '.jbo-comments{font:inherit;color:var(--text-color,#e8e4da)}' +
      '.jbo-comments button{font:inherit;cursor:pointer;border-radius:999px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(60,58,50,.35));' +
      'color:var(--text-color,#e8e4da);padding:.42rem .9rem}' +
      '.jbo-comments button:hover{border-color:var(--link-color,#7db4e8)}' +
      '.jbo-comments .jc-list{list-style:none;margin:0;padding:0}' +
      '.jbo-comments .jc-item{display:flex;gap:.6rem;padding:.6rem 0;' +
      'border-top:1px solid var(--border-color,rgba(140,135,120,.25))}' +
      '.jbo-comments .jc-item img{width:32px;height:32px;border-radius:50%;' +
      'flex:none}' +
      '.jbo-comments .jc-name{font-weight:600;font-size:.9rem}' +
      '.jbo-comments .jc-when{color:var(--subtext-color,#9a958a);' +
      'font-size:.78rem;margin-left:.45rem;font-weight:400}' +
      '.jbo-comments .jc-body{white-space:pre-wrap;word-break:break-word;' +
      'font-size:.95rem;margin-top:.15rem}' +
      '.jbo-comments .jc-note{color:var(--subtext-color,#9a958a);' +
      'font-size:.85rem;margin:.5rem 0}' +
      '.jbo-comments .jc-compose{margin-top:.8rem}' +
      '.jbo-comments textarea{width:100%;box-sizing:border-box;min-height:40px;' +
      'font:inherit;padding:.55rem .7rem;border-radius:12px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(60,58,50,.35));' +
      'color:var(--text-color,#e8e4da)}' +
      // === THE COMPOSER IS ONE LINE (2026-12-04, front-door
      // redesign): avatar, field, Post in a single quiet row —
      // the X shape. The field grows as the words do, to a cap;
      // nothing else stands in the row, and no tag row hangs
      // under it: the one tag set lives at the head of the
      // stream, and a post takes the lens's tag.
      '.jbo-comments .jc-composerow{display:flex;gap:.55rem;' +
      'align-items:flex-end}' +
      '.jbo-comments .jc-composerow textarea{flex:1;min-width:0;' +
      'resize:none;overflow:hidden;line-height:1.35}' +
      '.jbo-comments .jc-cavatar{width:34px;height:34px;' +
      'border-radius:50%;flex:none;object-fit:cover;' +
      'margin-bottom:3px}' +
      '.jbo-comments .jc-cavatar-fallback{display:flex;' +
      'align-items:center;justify-content:center;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(60,58,50,.35));' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments .jc-cavatar-fallback svg{width:20px;height:20px}' +
      '.jbo-comments .jc-postbtn{flex:none;margin-bottom:2px;' +
      'font-weight:600}' +
      // === ONE STREAM: the one tag set, at the head ==============
      '.jbo-comments .jc-filters{display:flex;flex-wrap:wrap;gap:.4rem;' +
      'margin:.9rem 0 .2rem}' +
      '.jbo-comments .jc-fchip{padding:.3rem .8rem;font-size:.85rem;' +
      'border-radius:999px}' +
      '.jbo-comments .jc-fchip.on{border-color:var(--link-color,#7db4e8);' +
      'color:var(--link-color,#7db4e8);font-weight:600}' +
      '.jbo-comments .jc-tagchip{display:inline-block;font-size:.72rem;' +
      'font-weight:600;letter-spacing:.02em;padding:.08rem .5rem;' +
      'border-radius:999px;margin-left:.5rem;vertical-align:1px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments.jc-stream .jc-compose{margin-top:0}' +
      '.jbo-comments.jc-stream .jc-filters{margin-top:.65rem}' +
      // === DELETING A POST (2026-12-04) ==========================
      // A quiet Delete at the head of the reader's own posts (and
      // of every post for the owner); the confirm is the glass
      // bubble, the site's one language for a question.
      '.jbo-comments .jc-head{display:flex;align-items:center}' +
      '.jbo-comments .jc-del{margin-left:auto;flex:none;' +
      'padding:.14rem .6rem;font-size:.78rem;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments .jc-del:hover{color:#e0685a;' +
      'border-color:#e0685a}' +
      '.jc-bubble .jc-excerpt{color:var(--subtext-color,#9a958a);' +
      'font-size:.9rem;white-space:pre-wrap;word-break:break-word}' +
      '.jc-bubble .jc-btnrow{display:flex;gap:.5rem;' +
      'justify-content:center}' +
      '.jc-bubble .jc-delbtn{background:#9c3226;border-color:#9c3226;' +
      'color:#fff;font-weight:600}' +
      '.jc-bubble .jc-delbtn:hover{border-color:#c0452f}' +
      // === THE SQUARE: presence, the new-posts pill, motion ====
      // Presence is a quiet line, not a banner: the recent
      // voices' faces and one true sentence about the record.
      '.jbo-comments .jc-presence{display:flex;align-items:center;' +
      'gap:.55rem;margin:.55rem 0 .1rem;font-size:.86rem;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments .jc-presence[hidden]{display:none}' +
      '.jbo-comments .jc-pfaces{display:flex;flex:none}' +
      '.jbo-comments .jc-pfaces img{width:24px;height:24px;' +
      'border-radius:50%;border:2px solid var(--card-bg,#26241f);' +
      'margin-left:-7px;object-fit:cover}' +
      '.jbo-comments .jc-pfaces img:first-child{margin-left:0}' +
      '.jbo-comments .jc-presence b{color:var(--text-color,#e8e4da);' +
      'font-weight:600}' +
      // The new-posts pill: offered, never imposed — a press
      // merges what arrived and brings the square back into view.
      '.jbo-comments .jc-newpill{margin:.6rem 0 .1rem;' +
      'border-color:var(--link-color,#7db4e8);' +
      'color:var(--link-color,#7db4e8);font-weight:600;' +
      'font-size:.86rem;padding:.34rem .85rem}' +
      '.jbo-comments .jc-newpill[hidden]{display:none}' +
      // Motion: posts settle in on first paint (a short stagger),
      // and a post that arrives while the reader is here carries
      // a brief wash of the link colour that fades on its own.
      // Reduced motion turns both off entirely.
      '@keyframes jc-in{from{opacity:0;transform:translateY(7px)}' +
      'to{opacity:1;transform:none}}' +
      '@keyframes jc-new{0%{background:rgba(125,180,232,.16)}' +
      '100%{background:transparent}}' +
      '.jbo-comments .jc-item.jc-in{animation:jc-in .45s ease both}' +
      '.jbo-comments .jc-item.jc-new{animation:jc-new 2.4s ease both}' +
      '@media (prefers-reduced-motion: reduce){' +
      '.jbo-comments .jc-item.jc-in,.jbo-comments .jc-item.jc-new' +
      '{animation:none}}' +
      // === THE R1 SIGN-IN BUBBLE ================================
      // Liquid glass, centred, fully in view at any width; exits
      // are structural — Esc or a press on the scrim — never a
      // close button (the deletion principle).
      '.jc-bubble-scrim{position:fixed;inset:0;z-index:1400;' +
      'background:rgba(10,10,8,.45);display:flex;align-items:center;' +
      'justify-content:center;padding:18px}' +
      '.jc-bubble{max-width:340px;width:100%;border-radius:26px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(46,44,38,.92));' +
      'backdrop-filter:blur(14px) saturate(1.5);' +
      '-webkit-backdrop-filter:blur(14px) saturate(1.5);' +
      'box-shadow:0 18px 48px rgba(0,0,0,.4);padding:1.1rem 1.15rem;' +
      'color:var(--text-color,#e8e4da);text-align:center;' +
      'font-family:-apple-system,BlinkMacSystemFont,"Inter",sans-serif}' +
      '.jc-bubble p{margin:0 0 .85rem;font-size:.95rem;line-height:1.45}' +
      '.jc-gbtn{display:inline-flex;align-items:center;gap:.55rem;' +
      'font:inherit;font-weight:600;cursor:pointer;border-radius:999px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--card-bg,#26241f);' +
      'color:var(--text-color,#e8e4da);padding:.55rem 1.05rem}' +
      '.jc-gbtn:hover{border-color:var(--link-color,#7db4e8)}' +
      '.jc-gbtn svg{width:18px;height:18px;display:block;flex:none}' +
      // === HEADER ACCOUNT CHIP — STYLE D3 =====================
      // Johnny picked Style D3 — Two Doors, One Chip
      // (2026-12-03): the avatar sits inside the Explore pages
      // chip itself, at its left, always visible in both
      // states. The chip capsule (.jbo-chip3) restates the pill
      // the site's .site-nav-toggle used to carry; inside it the
      // toggle is bare text and the avatar is its own 24px
      // button. Every chip rule lives between these two markers
      // and the chip's markup is built in ONE function
      // (buildChip). Nothing outside the markers styles the chip.
      '.jbo-chip3{display:inline-flex;align-items:center;' +
      'height:32px;background:var(--card-bg,#26241f);' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'border-radius:20px;padding:0 13px 0 4px;flex:none}' +
      // The chip is inline-flex inside a block wrapper; making
      // the wrapper a flex container removes its line box, whose
      // font strut + the chip's shifting baseline (photo swapping
      // in) would otherwise stretch the 55px header (the mock's
      // gate caught exactly this).
      '.site-nav-menu:has(> .jbo-chip3){display:flex;' +
      'align-items:center}' +
      '.jbo-acct-wrap{position:relative;display:flex;' +
      'align-items:center;flex:none;margin-right:7px}' +
      '.jbo-acct-btn{width:24px;height:24px;border-radius:50%;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--bg-color,#171613);' +
      'color:var(--subtext-color,#9a958a);display:inline-flex;' +
      'align-items:center;justify-content:center;padding:0;' +
      'cursor:pointer;overflow:hidden;flex:none}' +
      '.jbo-acct-btn:hover{border-color:var(--link-color,#7db4e8);' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-acct-btn[aria-expanded="true"]{' +
      'border-color:var(--link-color,#7db4e8)}' +
      '.jbo-acct-btn:focus-visible{outline:2px solid ' +
      'var(--link-color,#7db4e8);outline-offset:2px}' +
      '.jbo-acct-btn svg{width:14px;height:14px;display:block}' +
      '.jbo-acct-btn img{width:100%;height:100%;object-fit:cover;' +
      'display:block}' +
      '.jbo-acct-initial{font-size:11px;font-weight:600;' +
      'color:var(--text-color,#e8e4da);line-height:1}' +
      '.jbo-acct-btn.jbo-acct-pending{opacity:.55;cursor:default}' +
      '.jbo-chip3 .site-nav-toggle{background:none;border:none;' +
      'border-radius:0;height:32px;padding:0}' +
      '.jbo-chip3 .site-nav-toggle:hover{' +
      'color:var(--link-color,#7db4e8)}' +
      '.jbo-acct-menu{position:absolute;left:0;' +
      'top:calc(100% + 12px);min-width:190px;z-index:1200;' +
      'border-radius:14px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(46,44,38,.97));' +
      'backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);' +
      'box-shadow:0 12px 32px rgba(0,0,0,.35);padding:.5rem;' +
      'color:var(--text-color,#e8e4da);font-size:.92rem;' +
      'font-family:-apple-system,BlinkMacSystemFont,"Inter",' +
      'sans-serif}' +
      '.jbo-acct-menu[hidden]{display:none}' +
      '.jbo-acct-name{display:flex;align-items:center;gap:.5rem;' +
      'font-weight:600;padding:.35rem .55rem .5rem;white-space:nowrap}' +
      '.jbo-acct-name img{width:24px;height:24px;border-radius:50%;' +
      'flex:none}' +
      '.jbo-acct-door{display:block;font:inherit;' +
      'padding:.45rem .55rem;border-radius:9px;' +
      'color:var(--text-color,#e8e4da);text-decoration:none;' +
      'white-space:nowrap;cursor:pointer}' +
      '.jbo-acct-door:hover{background:rgba(140,135,120,.16)}' +
      '.jbo-acct-div{height:1px;margin:.45rem .3rem;' +
      'background:var(--border-color,rgba(140,135,120,.35))}' +
      '.jbo-acct-out{font:inherit;cursor:pointer;width:100%;' +
      'text-align:left;border:none;border-radius:9px;' +
      'padding:.45rem .55rem;background:transparent;' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-acct-out:hover{background:rgba(140,135,120,.16)}' +
      // Style D3 responsive steps (mirror the toggle's own).
      '@media (max-width:480px){' +
      '.jbo-chip3{padding:0 10px 0 3px}' +
      '.jbo-acct-wrap{margin-right:6px}}' +
      '@media (max-width:380px){' +
      '.jbo-chip3{padding:0 9px 0 3px}' +
      '.jbo-acct-wrap{margin-right:5px}' +
      '.jbo-acct-btn{width:22px;height:22px}' +
      '.jbo-acct-menu{top:calc(100% + 13px)}}';
      // === END HEADER ACCOUNT CHIP BLOCK =======================
    var el = document.createElement('style');
    el.textContent = css;
    document.head.appendChild(el);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function when(ts) {
    var d = new Date(ts);
    return d.toLocaleDateString(undefined,
      { year: 'numeric', month: 'short', day: 'numeric' });
  }

  // A relative time for the presence line: "just now", minutes,
  // hours, days — then the plain date, the same when() the posts
  // themselves carry.
  function ago(ts) {
    var s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 90) return 'just now';
    if (s < 5400) return Math.round(s / 60) + 'm ago';
    if (s < 129600) return Math.round(s / 3600) + 'h ago';
    if (s < 86400 * 6.5) return Math.round(s / 86400) + 'd ago';
    return when(ts);
  }

  // A sign-in return lands on this page with its one-time token in
  // the fragment. Read it and scrub it from the address bar in the
  // same breath; any other fragment content is preserved.
  function takeAuthToken() {
    var hash = window.location.hash || '';
    if (hash.indexOf('jbo-auth=') === -1) return null;
    var token = null;
    var kept = [];
    hash.slice(1).split('&').forEach(function (part) {
      var eq = part.indexOf('=');
      var key = eq === -1 ? part : part.slice(0, eq);
      if (key === 'jbo-auth' && eq !== -1) {
        token = decodeURIComponent(part.slice(eq + 1));
      } else if (part) {
        kept.push(part);
      }
    });
    if (token) {
      try {
        window.history.replaceState(null, '',
          window.location.pathname + window.location.search +
          (kept.length ? '#' + kept.join('&') : ''));
      } catch (e) { /* the token still works from memory */ }
    }
    return token;
  }

  function providerList() {
    return PROVIDERS
      ? PROVIDERS.split(',').map(function (p) { return p.trim(); })
      : ['google', 'x'];
  }

  // --- return scroll -------------------------------------------
  // A redirect-flow sign-in leaves the page and comes back to the
  // same URL; the browser does not always restore the reading
  // position on that landing. The position is stashed as the flow
  // starts and restored when the return token is traded in.
  var SCROLL_KEY = 'jbo-acct-return-scroll';

  function saveReturnScroll() {
    try {
      window.sessionStorage.setItem(SCROLL_KEY, JSON.stringify({
        path: window.location.pathname,
        y: window.scrollY || window.pageYOffset || 0,
      }));
    } catch (e) { /* storage unavailable: the top of the page it is */ }
  }

  function restoreReturnScroll() {
    var s = null;
    try {
      var raw = window.sessionStorage.getItem(SCROLL_KEY);
      if (!raw) return;
      window.sessionStorage.removeItem(SCROLL_KEY);
      s = JSON.parse(raw);
    } catch (e) { return; }
    if (!s || s.path !== window.location.pathname ||
        typeof s.y !== 'number') return;
    var y = s.y;
    window.scrollTo(0, y);
    // Late layout (images, decks) can shift the page after the
    // first restore; land it once more when loading finishes.
    if (document.readyState !== 'complete') {
      window.addEventListener('load', function () {
        window.scrollTo(0, y);
      }, { once: true });
    }
  }

  // --- the stored session --------------------------------------
  // The session token's second home (2026-12-04, session repair).
  // The cookie lives in the Worker origin's jar: partitioned per
  // browser context, set through a cross-site handoff that can
  // lag a full page view (the photo that painted only after a
  // refresh), and purgeable by ITP after days away (the sign-outs
  // nobody asked for). The token the exchange hands back in its
  // body is kept HERE instead — this site's own first-party
  // storage, which no third-party purge touches — and presented
  // as an Authorization Bearer on every call; the Worker accepts
  // it as the same credential and re-sets the cookie whenever a
  // Bearer read succeeds, so the jar heals itself. Explicit
  // sign-out clears this copy first, before its POST, so a local
  // sign-out always takes effect locally.
  var SESSION_KEY = 'jbo-session';
  function storedSession() {
    try { return window.localStorage.getItem(SESSION_KEY) || ''; }
    catch (e) { return ''; }
  }
  function saveSession(token) {
    if (!token) return;
    try { window.localStorage.setItem(SESSION_KEY, token); }
    catch (e) { /* storage unavailable: the cookie carries on alone */ }
  }
  function clearSession() {
    try { window.localStorage.removeItem(SESSION_KEY); }
    catch (e) { /* nothing to clear */ }
  }

  // --- the Auth core ---------------------------------------------
  // ONE sign-in implementation for the whole page. The comments
  // surfaces and the header chip read and drive this state and
  // nothing else: one return-token exchange (memoized), one /me,
  // one sign-in flow, one sign-out. Listeners are told only when
  // the settled user actually changes (and once when it first
  // settles), so no surface flickers between states.
  var Auth = {
    user: undefined, // undefined = not settled yet, null = signed out
    _ready: null,
    _refreshing: false,
    _listeners: [],
    _stash: [],

    on: function (fn) { this._listeners.push(fn); },

    // Surfaces with state worth carrying through a sign-in (a
    // comment draft) register a stash hook; signIn runs them all
    // before the flow starts.
    onBeforeSignIn: function (fn) { this._stash.push(fn); },

    _notify: function () {
      var u = this.user;
      this._listeners.slice().forEach(function (fn) {
        try { fn(u); } catch (e) { /* one surface never breaks another */ }
      });
    },

    _setUser: function (u) {
      var prev = this.user;
      var same = prev === u ||
        (prev === null && u === null) ||
        (!!prev && !!u && prev.id === u.id &&
         prev.name === u.name && prev.avatar === u.avatar);
      this.user = u;
      if (!same) this._notify();
    },

    call: function (path, opts) {
      opts = opts || {};
      opts.credentials = 'include';
      opts.headers = opts.headers || {};
      var stored = storedSession();
      if (stored && !opts.headers['Authorization']) {
        opts.headers['Authorization'] = 'Bearer ' + stored;
      }
      if (opts.body) {
        opts.headers['Content-Type'] = 'application/json';
        opts.headers['X-Comments-Request'] = '1';
      }
      return fetch(API + path, opts).then(function (r) {
        return r.json().catch(function () { return {}; })
          .then(function (body) { return { status: r.status, body: body }; });
      });
    },

    exchange: function (token) {
      return this.call('/auth/exchange', {
        method: 'POST',
        body: JSON.stringify({ token: token }),
      }).then(function (res) {
        // The body carries the session token itself: keeping it
        // is what frees the /me below from cookie-jar timing.
        if (res.status === 200 && res.body && res.body.session) {
          saveSession(res.body.session);
        }
        return res.status === 200;
      })
        .catch(function () { return false; });
    },

    me: function () {
      var had = !!storedSession();
      return this.call('/me').then(function (res) {
        // /me echoes the current token on a user answer (the
        // renewed one when renewal minted): the stored copy
        // tracks it. An ANSWERED null while a token was presented
        // means that token is dead — stop presenting it. A failed
        // or errored read clears nothing: it proves nothing.
        if (res.body && res.body.session) saveSession(res.body.session);
        else if (had && res.status === 200 &&
                 !(res.body && res.body.user)) clearSession();
        return (res.body && res.body.user) || null;
      });
    },

    // /me with one retry on a network failure: a dropped request
    // must not brand a signed-in visitor signed out. An answered
    // /me — a user or an explicit null — is definitive and is
    // never retried.
    meSettled: function () {
      var self = this;
      return this.me().catch(function () {
        return new Promise(function (res) {
          window.setTimeout(res, 900);
        }).then(function () { return self.me(); });
      });
    },

    // A fresh session read for a decision point — the bubble is
    // about to rise, or Post was pressed on a settled signed-out
    // state: re-read /me now and settle the shared state with
    // what it finds, so the decision is made on the real session,
    // never on a state that merely raced or went stale. Callers
    // share the one in-flight read. A network failure answers
    // with the state already held; it invents nothing.
    verify: function () {
      if (this._verifying) return this._verifying;
      var self = this;
      this._verifying = this.me().then(function (u) {
        self._verifying = null;
        self._setUser(u);
        return u;
      }).catch(function () {
        self._verifying = null;
        return self.user || null;
      });
      return this._verifying;
    },

    // Settle the sign-in state once: a returning token is traded
    // first, then /me decides — a signed-in visitor never sees a
    // signed-out surface flash.
    ensure: function () {
      if (this._ready) return this._ready;
      var self = this;
      var ret = takeAuthToken();
      var step = ret ? this.exchange(ret) : Promise.resolve(false);
      this._ready = step.then(function (exchanged) {
        return self.meSettled().then(function (u) {
          self._setUser(u);
          if (exchanged) restoreReturnScroll();
          return u;
        }, function () {
          // A failed read is NOT a sign-out (2026-12-04, session
          // repair): the old code settled null here, branding a
          // signed-in visitor signed out for the whole page view
          // whenever the return landing's read dropped — the
          // phone's post-Google network handover is exactly when
          // that happens. The state now stays unsettled (the
          // pending face, never the portrait) and the settle is
          // retried until a read ANSWERS; only an answered /me
          // may settle the state, either way.
          self._retrySettle();
          return null;
        });
      });
      return this._ready;
    },

    _settleTries: 0,
    _retrySettle: function () {
      if (this.user !== undefined || this._settleTries >= 5) return;
      this._settleTries++;
      var self = this;
      window.setTimeout(function () {
        if (self.user !== undefined) return;
        self.meSettled().then(function (u) { self._setUser(u); },
          function () { self._retrySettle(); });
      }, 2500);
    },

    refresh: function () {
      if (this._refreshing) return;
      this._refreshing = true;
      var self = this;
      this.me().then(function (u) { self._setUser(u); })
        .catch(function () { /* keep the state we already have */ })
        .then(function () { self._refreshing = false; });
    },

    signIn: function (provider) {
      this._stash.forEach(function (fn) {
        try { fn(); } catch (e) { /* a stash must never block sign-in */ }
      });
      saveReturnScroll();
      var ret = encodeURIComponent(window.location.href);
      var start = API + '/auth/' + provider;
      // Touch browsers take the whole tab through the redirect
      // flow: there the "popup" is a separate tab whose opener
      // message never reaches this page (Firefox iOS, 2026-12-03).
      // The redirect return lands back on this page with the
      // return token in the fragment, which ensure() trades in.
      var coarse = !!(window.matchMedia &&
        window.matchMedia('(pointer: coarse)').matches);
      var small = Math.min(window.screen.width || 9999,
        window.screen.height || 9999) < 820;
      if (coarse || small) {
        window.location.assign(start + '?flow=redirect&return=' + ret);
        return;
      }
      var pop = window.open(start + '?flow=popup&return=' + ret,
        'jbo-comments-signin', 'width=480,height=640');
      if (!pop) {
        // Popups blocked: take the whole tab through the redirect
        // flow instead — the Worker sends the visitor back here.
        window.location.assign(start + '?flow=redirect&return=' + ret);
        return;
      }
      // If the popup's message never arrives, its closing still
      // earns a re-check when this tab comes back to the front.
      var self = this;
      var timer = window.setInterval(function () {
        if (pop.closed) {
          window.clearInterval(timer);
          self.refresh();
        }
      }, 600);
    },

    signOut: function () {
      var self = this;
      // The stored copy goes FIRST, before the POST: a local
      // sign-out must take effect locally even if the request
      // that clears the cookie never lands. The face settles
      // signed-out on the press either way; if the clearing POST
      // failed, one delayed retry lands it when the network
      // returns — unless a fresh sign-in has superseded it.
      clearSession();
      var clear = function () {
        return self.call('/auth/signout', { method: 'POST', body: '{}' });
      };
      return clear()
        .then(function () { self._setUser(null); })
        .catch(function () {
          self._setUser(null);
          window.setTimeout(function () {
            if (self.user === null && !storedSession()) clear()
              .catch(function () { /* best effort, as the cookie is */ });
          }, 4000);
        });
    },
  };

  // A sign-in finished in the popup posts its exchange token back
  // here; one listener serves every surface on the page.
  window.addEventListener('message', function (ev) {
    if (!API) return;
    var origin = null;
    try { origin = new URL(API).origin; } catch (e) { return; }
    if (ev.origin !== origin) return;
    if (!ev.data || ev.data.type !== 'jbo-comments-auth') return;
    if (ev.data.exchange) {
      Auth.exchange(ev.data.exchange)
        .then(function () { Auth.refresh(); });
    } else {
      Auth.refresh();
    }
  });

  // The session heals itself when the tab comes back to the
  // front (2026-12-04, session repair). The chip has no re-check
  // of its own and comment surfaces exist only on some pages, so
  // this one registration serves the whole page: when the state
  // never settled (a failed first read), or settled signed-out
  // while a stored session token exists (the read missed the
  // session the browser is holding), a fresh /me decides. A
  // signed-out visitor with no stored token costs no traffic,
  // and verify() invents nothing on a network failure.
  function healSession() {
    if (Auth.user === undefined ||
        (Auth.user === null && storedSession())) {
      Auth.verify();
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') healSession();
  });
  window.addEventListener('focus', healSession);

  // --- the R1 sign-in bubble -----------------------------------
  // One bubble per page, shared by every comment surface on it.
  // It rises when a signed-out visitor starts typing or presses
  // Post; its one button starts the shared sign-in flow. A press
  // on the scrim or Esc puts it away and disarms the pending post
  // it carried — the words stay in the box either way, and a
  // sign-in finished later, anywhere, never fires a post the
  // visitor walked away from.
  var GOOGLE_G =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 10 20 20" ' +
    'aria-hidden="true" focusable="false"><path d="M29.6 20.2273C29.6 ' +
    '19.5182 29.5364 18.8364 29.4182 18.1818H20V22.05H25.3818C25.15 ' +
    '23.3 24.4455 24.3591 23.3864 25.0682V27.5773H26.6182C28.5091 ' +
    '25.8364 29.6 23.2727 29.6 20.2273Z" fill="#4285F4"/><path d="M20 ' +
    '30C22.7 30 24.9636 29.1045 26.6181 27.5773L23.3863 25.0682C22.4909 ' +
    '25.6682 21.3454 26.0227 20 26.0227C17.3954 26.0227 15.1909 24.2636 ' +
    '14.4045 21.9H11.0636V24.4909C12.7091 27.7591 16.0909 30 20 30Z" ' +
    'fill="#34A853"/><path d="M14.4045 21.9C14.2045 21.3 14.0909 20.6591 ' +
    '14.0909 20C14.0909 19.3409 14.2045 18.7 14.4045 18.1V15.5091H11.0636' +
    'C10.3864 16.8591 10 18.3864 10 20C10 21.6136 10.3864 23.1409 11.0636 ' +
    '24.4909L14.4045 21.9Z" fill="#FBBC04"/><path d="M20 13.9773C21.4681 ' +
    '13.9773 22.7863 14.4818 23.8227 15.4727L26.6909 12.6045C24.9591 ' +
    '10.9909 22.6954 10 20 10C16.0909 10 12.7091 12.2409 11.0636 ' +
    '15.5091L14.4045 18.1C15.1909 15.7364 17.3954 13.9773 20 13.9773Z" ' +
    'fill="#E94235"/></svg>';

  var bubbleScrim = null;
  var bubbleOwner = null;

  function closeSignInBubble(started) {
    if (!bubbleScrim) return;
    bubbleScrim.remove();
    bubbleScrim = null;
    if (!started && bubbleOwner) bubbleOwner.disarmPending();
    bubbleOwner = null;
  }

  function raiseSignInBubble(owner) {
    if (bubbleScrim) { bubbleOwner = owner || bubbleOwner; return; }
    injectStyle();
    bubbleOwner = owner || null;
    var scrim = el('div', 'jc-bubble-scrim');
    var bubble = el('div', 'jc-bubble');
    bubble.setAttribute('role', 'dialog');
    bubble.setAttribute('aria-modal', 'true');
    bubble.setAttribute('aria-label', 'Sign in to post');
    bubble.appendChild(el('p', null,
      'Sign in with Google to post — your words stay in the box, ' +
      'and your post goes up as soon as you are signed in.'));
    var btn = el('button', 'jc-gbtn');
    btn.type = 'button';
    btn.innerHTML = GOOGLE_G; // a fixed asset string
    btn.appendChild(el('span', null, 'Sign in with Google'));
    btn.addEventListener('click', function () {
      closeSignInBubble(true);
      var providers = providerList();
      Auth.signIn(providers[0] || 'google');
    });
    bubble.appendChild(btn);
    scrim.appendChild(bubble);
    scrim.addEventListener('pointerdown', function (ev) {
      if (ev.target === scrim) closeSignInBubble(false);
    });
    document.body.appendChild(scrim);
    bubbleScrim = scrim;
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' || ev.keyCode === 27) {
      closeSignInBubble(false);
    }
  });

  // A sign-in that settles while the bubble stands — finished in
  // another tab and picked up on this tab's return, say — puts
  // the bubble away itself: it has nothing left to ask. The
  // pending post it may carry is NOT disarmed (started = true);
  // the owning surface's own listener completes it.
  Auth.on(function (u) {
    if (u) closeSignInBubble(true);
  });

  // --- the delete confirm ---------------------------------------
  // One press on a post's Delete raises the glass bubble naming
  // the post — its author's name and its own opening words — and
  // only the bubble's Delete button sends the call. Esc, the
  // scrim, or Keep it put the bubble away and nothing is sent.
  // The Worker enforces authorship server-side; a refusal (the
  // session changed under the reader, say) surfaces as the
  // surface's note, and the post stays.
  var deleteScrim = null;

  function closeDeleteConfirm() {
    if (!deleteScrim) return;
    deleteScrim.remove();
    deleteScrim = null;
  }

  function raiseDeleteConfirm(owner, c, li) {
    if (deleteScrim) return;
    injectStyle();
    var scrim = el('div', 'jc-bubble-scrim');
    var bubble = el('div', 'jc-bubble');
    bubble.setAttribute('role', 'dialog');
    bubble.setAttribute('aria-modal', 'true');
    bubble.setAttribute('aria-label', 'Delete this post?');
    bubble.appendChild(el('p', null,
      'Delete this post by ' + c.name +
      '? It comes down for everyone.'));
    var words = String(c.body || '');
    if (words.length > 140) words = words.slice(0, 140) + '…';
    if (words) bubble.appendChild(el('p', 'jc-excerpt', words));
    var btnrow = el('div', 'jc-btnrow');
    var del = el('button', 'jc-gbtn jc-delbtn', 'Delete');
    del.type = 'button';
    del.addEventListener('click', function () {
      closeDeleteConfirm();
      owner.call('/comments/delete', {
        method: 'POST',
        body: JSON.stringify({ id: c.id }),
      }).then(function (res) {
        if (res.status === 200) {
          if (li && li.parentNode) li.parentNode.removeChild(li);
          owner.loadComments();
        } else {
          owner.note.textContent = (res.body && res.body.error) ||
            'That post could not be deleted — try again in a moment.';
          owner.note.hidden = false;
        }
      }).catch(function () {
        owner.note.textContent =
          'The comments store could not be reached — try again in a moment.';
        owner.note.hidden = false;
      });
    });
    btnrow.appendChild(del);
    var keep = el('button', 'jc-gbtn', 'Keep it');
    keep.type = 'button';
    keep.addEventListener('click', closeDeleteConfirm);
    btnrow.appendChild(keep);
    bubble.appendChild(btnrow);
    scrim.appendChild(bubble);
    scrim.addEventListener('pointerdown', function (ev) {
      if (ev.target === scrim) closeDeleteConfirm();
    });
    document.body.appendChild(scrim);
    deleteScrim = scrim;
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' || ev.keyCode === 27) {
      closeDeleteConfirm();
    }
  });

  // ONE tag set for the whole square, rendered ONCE (2026-12-04,
  // front-door redesign): the stream's tags — the Worker's TAGS,
  // in its order — are the reader's filter lenses at the head of
  // the stream, and that row is the only place they appear. The
  // composer carries no tag row: a post takes the lens's
  // currently selected tag, through the thread the Worker
  // derives that tag from, or the board itself (General) when
  // the lens is on All. No choice is ever required.
  var STREAM_TAGS = ['Finance', 'Health', 'Sustainability',
    'Cooking', "Johnny's View", 'Message Board'];
  var TAG_THREADS = {
    'Finance': 'board/finance',
    'Health': 'board/health',
    'Sustainability': 'board/sustainability',
    'Cooking': 'board/cooking',
    "Johnny's View": 'board/johnnys-view',
    'Message Board': 'board/general',
  };

  function Widget(root) {
    this.root = root;
    this.thread = root.getAttribute('data-thread') || '';
    this.stream = root.getAttribute('data-stream') === 'all';
    this.tag = '';
    this.postTag = 'Message Board';
    this.postThread = 'board/general';
    this._refreshing = false;
    this._pendingPost = false;
    this._bubbleArmed = false;
    // The square's bookkeeping: the ids on screen (so an arriving
    // post is known to be new), whether the list has painted yet,
    // the newest id the unfiltered record has shown, and how
    // many arrivals wait on the pill.
    this._knownIds = null;
    this._everIds = null;
    this._listKey = null;
    this._firstRender = true;
    this._squareTopId = null;
    this._pendingNew = 0;
    if (this.stream) {
      // A reader may land with a lens already chosen: ?tag=<name>,
      // or the old board deep links (?category=finance and its
      // aliases) carried forward onto the matching tag.
      var q = '';
      try { q = new URLSearchParams(window.location.search).get('tag') || ''; } catch (e) { /* no query: the whole stream */ }
      if (!q) {
        var cat = '';
        try { cat = new URLSearchParams(window.location.search).get('category') || ''; } catch (e) { /* as above */ }
        var alias = { finance: 'Finance', bitcoin: 'Finance',
          health: 'Health', cooking: 'Cooking',
          sustainability: 'Sustainability', general: 'Message Board' };
        q = alias[cat] || '';
      }
      if (STREAM_TAGS.indexOf(q) !== -1) this.tag = q;
      // A post takes the lens the reader landed under: the
      // composer's standing tag starts as the lens's tag.
      if (this.tag) {
        this.postTag = this.tag;
        this.postThread = TAG_THREADS[this.tag] || 'board/general';
      }
    }
    // A pending post survives the redirect sign-in round trip, on
    // every surface: the intent was stashed with the draft when
    // Post was pressed, and it completes when the return settles
    // and this surface's box is rebuilt.
    try {
      var pend = window.sessionStorage.getItem(this.pendingKey());
      if (pend && Date.now() - (+pend) < 30 * 60 * 1000) {
        this._pendingPost = true;
      }
    } catch (e) { /* storage unavailable: no carried intent */ }
    this.render();
    var self = this;
    // The compose box follows the shared Auth state: it paints
    // once that state settles and repaints whenever it changes —
    // a sign-in or sign-out finished at the header chip settles
    // here too, and the thread's comments reload with it.
    Auth.on(function () {
      self.renderCompose();
      self.loadComments();
      // A Post pressed while signed out completes itself the
      // moment the sign-in settles (the R1 promise): the words
      // are the restored draft in the rebuilt box. A sign-out
      // disarms any pending post instead.
      if (Auth.user && self._pendingPost) {
        self._pendingPost = false;
        self.clearPending();
        var ta = self.compose.querySelector('textarea');
        if (ta && ta.value.trim()) self.post(ta);
      } else if (!Auth.user) {
        self._pendingPost = false;
        self.clearPending();
      }
    });
    // Whatever is in the box rides through a sign-in started
    // anywhere on the page, the header chip included.
    Auth.onBeforeSignIn(function () {
      var ta = self.compose.querySelector('textarea');
      if (ta) self.saveDraft(ta);
    });
    Auth.ensure();
    // A surface mounted after the session already settled — a
    // Johnny's View notes bubble, a recipe card opened late in
    // a long visit — paints from the settled state at once. The
    // listener above only speaks when the state CHANGES; a
    // state that settled before this surface existed would
    // otherwise leave its composer unpainted until some
    // unrelated refresh happened by (found by the completion
    // pass's host probe, 2026-12-04: the View's notes mount sat
    // blank on a settled signed-out state).
    if (Auth.user !== undefined) {
      this.renderCompose();
      this.loadComments();
      if (Auth.user && this._pendingPost) {
        this._pendingPost = false;
        this.clearPending();
        var ta0 = this.compose.querySelector('textarea');
        if (ta0 && ta0.value.trim()) this.post(ta0);
      }
    }
    // A sign-in finished somewhere this tab never heard about (a
    // popup whose message was lost, a return in another tab) is
    // picked up when the tab comes back to the front. EVERY
    // surface registers this re-check, the stream included — an
    // earlier cut returned before it on the stream path, so the
    // board alone could sit on a stale signed-out state while
    // the rest of the page had settled (defect (a), completion
    // pass).
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && !Auth.user) {
        self.refresh();
      }
    });
    window.addEventListener('focus', function () {
      if (!Auth.user) self.refresh();
    });
    if (this.stream) {
      // The stream has no thread to switch; it has a square to
      // keep alive instead — presence first, then the slow poll.
      this.loadPresence();
      this.startPoll();
      return;
    }
    new MutationObserver(function () {
      var t = root.getAttribute('data-thread') || '';
      if (t !== self.thread) {
        self.thread = t;
        self.loadComments();
        // Drafts are per thread: the box starts on the new
        // thread's own saved words, if any.
        var ta = self.compose.querySelector('textarea');
        if (ta) { ta.value = ''; self.restoreDraft(ta); }
      }
    }).observe(root, { attributes: true, attributeFilter: ['data-thread'] });
  }

  Widget.prototype.call = function (path, opts) {
    return Auth.call(path, opts);
  };

  Widget.prototype.refresh = function () {
    if (this._refreshing) return;
    this._refreshing = true;
    var self = this;
    Auth.me().then(function (u) { Auth._setUser(u); })
      .catch(function () { /* keep the state we already have */ })
      .then(function () {
        self._refreshing = false;
        self.renderCompose();
        self.loadComments();
      });
  };

  Widget.prototype.loadComments = function () {
    var self = this;
    if (this.stream) {
      var path = '/stream' + (this.tag
        ? '?tag=' + encodeURIComponent(this.tag) : '');
      this.call(path).then(function (res) {
        var comments = res.body.comments || [];
        // An identical payload is not re-painted: the settle
        // re-reads (Auth settling, a focus return) would
        // otherwise cut the entrance short and flicker the
        // stream under the reader.
        var key = comments.map(function (c) { return c.id; }).join(',');
        if (key !== self._listKey) {
          self._listKey = key;
          self.renderList(comments, true);
        }
        // The unfiltered read IS the whole square: presence is
        // computed from it. A lens read never shrinks presence.
        if (!self.tag) self.renderPresence(comments);
      }).catch(function () { /* keep what is on screen */ });
      return;
    }
    if (!this.thread) return;
    this.call('/comments?thread=' + encodeURIComponent(this.thread))
      .then(function (res) {
        self.renderList(res.body.comments || [], false);
      }).catch(function () { /* keep what is on screen */ });
  };

  // --- presence --------------------------------------------------
  // The square shows it is alive with the record's own facts:
  // the recent voices' faces, who posted last and when, and the
  // counts of the record the stream serves. Every figure comes
  // from the payload in hand — nothing is estimated, rounded
  // into existence, or carried from anywhere else.
  Widget.prototype.renderPresence = function (comments) {
    if (!this.presence) return;
    if (comments.length && comments[0]) {
      this._squareTopId = comments[0].id;
    }
    this.presence.textContent = '';
    if (!comments.length) {
      this.presence.appendChild(el('span', null,
        'No posts yet — yours could be the first voice here.'));
      this.presence.hidden = false;
      return;
    }
    var seen = {};
    var voices = [];
    comments.forEach(function (c) {
      if (!seen[c.name]) { seen[c.name] = c; voices.push(c); }
    });
    var faces = el('span', 'jc-pfaces');
    voices.slice(0, 5).forEach(function (c) {
      if (!c.avatar) return;
      var img = document.createElement('img');
      img.src = c.avatar;
      img.alt = '';
      img.title = c.name;
      faces.appendChild(img);
    });
    if (faces.childNodes.length) this.presence.appendChild(faces);
    var latest = comments[0];
    var text = el('span');
    var b = el('b', null, latest.name);
    text.appendChild(b);
    text.appendChild(document.createTextNode(
      ' posted ' + ago(latest.created_at) + ' · ' +
      comments.length + (comments.length === 1 ? ' post' : ' posts') +
      ' · ' + voices.length +
      (voices.length === 1 ? ' voice' : ' voices') + ' here'));
    this.presence.appendChild(text);
    this.presence.hidden = false;
  };

  Widget.prototype.loadPresence = function () {
    var self = this;
    this.call('/stream').then(function (res) {
      self.renderPresence(res.body.comments || []);
    }).catch(function () { /* presence waits for a read that lands */ });
  };

  // --- the slow poll ---------------------------------------------
  // A visible tab re-reads the square every 45 seconds. New
  // posts merge live, marked, when the reader is at the square;
  // when they have scrolled into the stream the arrivals wait on
  // the pill instead — the page never moves under a reader.
  Widget.prototype.startPoll = function () {
    var self = this;
    window.setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      self.pollTick();
    }, 45000);
  };

  Widget.prototype.pollTick = function () {
    var self = this;
    this.call('/stream').then(function (res) {
      var comments = res.body.comments || [];
      var topId = comments.length ? comments[0].id : null;
      var arrived = topId !== null &&
        topId !== self._squareTopId && self._squareTopId !== null;
      self.renderPresence(comments);
      if (!arrived) return;
      // Arrivals that belong to the reader's current lens.
      var fresh = comments.filter(function (c) {
        return !(self._knownIds || {})[c.id] &&
          (!self.tag || c.tag === self.tag);
      });
      if (!fresh.length) return;
      var r = self.root.getBoundingClientRect();
      if (r.top > -260) {
        self.loadComments(); // at the square: merge live
      } else {
        self._pendingNew = fresh.length;
        self.newPill.textContent = fresh.length +
          (fresh.length === 1 ? ' new post' : ' new posts') +
          ' — see ' + (fresh.length === 1 ? 'it' : 'them');
        self.newPill.hidden = false;
      }
    }).catch(function () { /* the next tick reads again */ });
  };

  Widget.prototype.render = function () {
    injectStyle();
    this.root.textContent = '';
    this.list = el('ul', 'jc-list');
    this.note = el('p', 'jc-note');
    this.note.hidden = true;
    this.compose = el('div', 'jc-compose');
    if (this.stream) {
      // The global square: the composer is the front door, the
      // tag filters are the reader's lenses, the presence line
      // names the voices already here, and the stream itself —
      // real posts, real names — is the invitation.
      this.root.classList.add('jc-stream');
      this.filters = el('div', 'jc-filters');
      this.renderFilters();
      this.presence = el('div', 'jc-presence');
      this.presence.hidden = true;
      this.newPill = el('button', 'jc-newpill');
      this.newPill.type = 'button';
      this.newPill.hidden = true;
      var self = this;
      this.newPill.addEventListener('click', function () {
        self._pendingNew = 0;
        self.newPill.hidden = true;
        self.loadComments();
        self.root.scrollIntoView({ block: 'start' });
      });
      this.root.appendChild(this.compose);
      this.root.appendChild(this.filters);
      this.root.appendChild(this.presence);
      this.root.appendChild(this.newPill);
      this.root.appendChild(this.note);
      this.root.appendChild(this.list);
      this.loadComments();
    } else {
      this.root.appendChild(this.list);
      this.root.appendChild(this.note);
      this.root.appendChild(this.compose);
    }
    // No sign-in bar any more: account state lives in the header
    // chip alone (Johnny's ruling, 2026-12-03). The compose box
    // stays unpainted until the shared Auth state settles, so a
    // signed-in visitor never sees the signed-out box flash.
  };

  // The reader's lenses on the one stream: All, then one chip per
  // tag. Pressing one narrows the reading; it never changes what
  // the board is, and posting never depends on it.
  Widget.prototype.renderFilters = function () {
    if (!this.filters) return;
    var self = this;
    this.filters.textContent = '';
    [{ tag: '', label: 'All' }].concat(STREAM_TAGS.map(function (t) {
      return { tag: t, label: t };
    })).forEach(function (f) {
      var b = el('button', 'jc-fchip' + (self.tag === f.tag ? ' on' : ''),
        f.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', self.tag === f.tag ? 'true' : 'false');
      b.addEventListener('click', function () {
        if (self.tag === f.tag) return;
        self.tag = f.tag;
        self.renderFilters();
        // One instrument: the lens IS the composer's tag —
        // reading under a lens files the next post under that
        // lens's tag. The All lens returns the composer to the
        // board itself. There is no second picker anywhere.
        self.setPostTag(f.tag || 'Message Board');
        self.loadComments();
      });
      self.filters.appendChild(b);
    });
  };

  // --- drafts ------------------------------------------------------
  // A visitor may write before signing in (Johnny's ruling,
  // 2026-12-03: a save action asks for sign-in, and the action
  // resumes when the visitor returns). The in-progress text is
  // kept in sessionStorage, per thread, on every keystroke and
  // again at the moment a sign-in starts; when the round trip
  // lands back here — redirect return, popup, a re-render — the
  // box is rebuilt with the text already in it, ready to post.
  // A successful post clears the stored draft.
  Widget.prototype.draftKey = function () {
    return 'jbo-draft:' + (this.stream ? '__stream' : this.thread);
  };

  // --- the pending post --------------------------------------------
  // A Post pressed while signed out is an instruction, not a
  // dead end (R1): it stays armed — in memory for the popup path,
  // in sessionStorage beside the draft for the redirect path,
  // where the page itself is rebuilt on return — until the
  // sign-in settles and the Auth listener completes it. Dismissing
  // the bubble without signing in disarms it; so does a sign-out.
  // The stash carries a timestamp and goes stale after 30
  // minutes, so an abandoned intent can never fire later.
  Widget.prototype.pendingKey = function () {
    return 'jbo-pending:' + (this.stream ? '__stream' : this.thread);
  };

  Widget.prototype.armPending = function () {
    this._pendingPost = true;
    try {
      window.sessionStorage.setItem(this.pendingKey(),
        String(Date.now()));
    } catch (e) { /* the in-memory arm still covers the popup path */ }
  };

  Widget.prototype.clearPending = function () {
    try {
      window.sessionStorage.removeItem(this.pendingKey());
    } catch (e) { /* already gone */ }
  };

  Widget.prototype.disarmPending = function () {
    this._pendingPost = false;
    this.clearPending();
  };

  Widget.prototype.saveDraft = function (ta) {
    try {
      if (ta && ta.value) {
        window.sessionStorage.setItem(this.draftKey(), ta.value);
      } else if (ta) {
        window.sessionStorage.removeItem(this.draftKey());
      }
    } catch (e) { /* storage unavailable: the words just don't ride along */ }
  };

  Widget.prototype.restoreDraft = function (ta) {
    try {
      var d = window.sessionStorage.getItem(this.draftKey());
      if (d && !ta.value) ta.value = d;
    } catch (e) { /* nothing to restore */ }
  };

  Widget.prototype.clearDraft = function () {
    try {
      window.sessionStorage.removeItem(this.draftKey());
    } catch (e) { /* already gone */ }
  };

  // The compose box, built the same whether the visitor is signed
  // in or not — it never narrates state. Signed out, the first
  // typing raises the sign-in bubble once, and Post arms the
  // pending post and raises it again: the words stay in the box
  // (the draft above carries them through the round trip) and the
  // post completes when the sign-in settles.
  // ONE LINE (2026-12-04, front-door redesign): avatar, field,
  // Post in a single row — the X shape. The field starts at one
  // line and grows with the words, to a cap. The avatar is the
  // signed-in visitor's own photo, or the empty portrait signed
  // out — a face, never a sign-in line. No tag row: the post
  // takes the lens's tag (setPostTag, driven by the filters).
  Widget.prototype.composeBox = function () {
    var self = this;
    var box = el('div');
    var row = el('div', 'jc-composerow');
    var av;
    if (Auth.user && Auth.user.avatar) {
      av = document.createElement('img');
      av.className = 'jc-cavatar';
      av.src = Auth.user.avatar;
      av.alt = '';
    } else {
      av = el('span', 'jc-cavatar jc-cavatar-fallback');
      av.innerHTML = PORTRAIT_SVG; // a fixed asset string
      av.setAttribute('aria-hidden', 'true');
    }
    row.appendChild(av);
    var ta = document.createElement('textarea');
    ta.rows = 1;
    ta.maxLength = 2000;
    ta.placeholder = 'Join the conversation…';
    ta.setAttribute('aria-label', 'Write a comment');
    var grow = function () {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 140) + 'px';
    };
    ta.addEventListener('input', function () {
      grow();
      self.saveDraft(ta);
      if (!Auth.user && !self._bubbleArmed) {
        self._bubbleArmed = true;
        // The bubble decision reads the real session, fresh
        // (defect (a)): a settled state can be stale or raced,
        // so /me is re-read before the bubble may rise. A
        // signed-in answer stands the bubble down — the state
        // settles, the box rebuilds with the words in it, and
        // no prompt is ever shown.
        Auth.verify().then(function (u) {
          if (!u) raiseSignInBubble(self);
        });
      }
    });
    this.restoreDraft(ta);
    row.appendChild(ta);
    var post = el('button', 'jc-postbtn', 'Post');
    post.type = 'button';
    post.addEventListener('click', function () {
      if (Auth.user) { self.post(ta); return; }
      self.saveDraft(ta);
      // The same fresh read governs Post: if the session is in
      // fact signed in, the post simply lands.
      Auth.verify().then(function (u) {
        if (u) { self.post(ta); return; }
        self.armPending();
        raiseSignInBubble(self);
      });
    });
    row.appendChild(post);
    box.appendChild(row);
    return box;
  };

  // The composer's standing tag: the lens's tag, nothing else.
  // The filters drive it (renderFilters); the constructor seeds
  // it from the landing lens. General — the board itself — is
  // the standing default under the All lens.
  Widget.prototype.setPostTag = function (tag) {
    this.postTag = tag;
    this.postThread = TAG_THREADS[tag] || 'board/general';
  };

  Widget.prototype.renderCompose = function () {
    if (Auth.user === undefined) return; // not settled yet
    // A rebuild must not steal the visitor's place mid-sentence:
    // if the box being replaced holds the focus, the new box
    // takes it back with the caret where it was (the draft
    // mechanism already carries the words themselves). A box
    // rebuilt onto a signed-out state re-arms the bubble for
    // its own first keystroke.
    var old = this.compose.querySelector('textarea');
    var hadFocus = !!(old && document.activeElement === old);
    var caret = hadFocus ? old.selectionStart : null;
    if (!Auth.user) this._bubbleArmed = false;
    this.compose.textContent = '';
    this.compose.appendChild(this.composeBox());
    // A restored draft of several lines opens at its full height,
    // not at one line with the rest hidden (the box is attached
    // now, so the field's scrollHeight is real).
    var built = this.compose.querySelector('textarea');
    if (built && built.value) {
      built.style.height = 'auto';
      built.style.height =
        Math.min(built.scrollHeight, 140) + 'px';
    }
    if (hadFocus) {
      var ta = this.compose.querySelector('textarea');
      if (ta) {
        ta.focus();
        try { ta.setSelectionRange(caret, caret); } catch (e) { /* end of the words is fine */ }
      }
    }
  };

  Widget.prototype.post = function (ta) {
    var self = this;
    var text = ta.value.trim();
    if (!text) return;
    this.note.hidden = true;
    var thread = this.stream ? this.postThread : this.thread;
    this.call('/comments', {
      method: 'POST',
      body: JSON.stringify({ thread: thread, body: text }),
    }).then(function (res) {
      if (res.status === 201) {
        ta.value = '';
        self.clearDraft();
        self.clearPending();
        self.loadComments();
        // Under a reader's lens that excludes the new post's tag,
        // the stream correctly does not show it — say where it
        // landed instead of letting it look lost.
        if (self.stream && self.tag && res.body.comment &&
            res.body.comment.tag && res.body.comment.tag !== self.tag) {
          self.note.textContent = 'Posted — it stands in the ' +
            'stream under ' + res.body.comment.tag + '.';
          self.note.hidden = false;
        }
      } else {
        self.note.textContent = res.body.error ||
          'That did not post — try again in a moment.';
        self.note.hidden = false;
      }
    }).catch(function () {
      self.note.textContent =
        'The comments store could not be reached — try again in a moment.';
      self.note.hidden = false;
    });
  };

  Widget.prototype.renderList = function (comments, withTags) {
    // On the square, a render knows what is new: the first paint
    // settles its posts in with a short stagger, and a later
    // paint marks only the posts that were not on screen before.
    // Thread surfaces render exactly as they always have.
    var ever = this.stream ? (this._everIds || {}) : null;
    var first = this.stream && this._firstRender;
    this.list.textContent = '';
    var self = this;
    var next = {};
    comments.forEach(function (c, i) {
      var li = el('li', 'jc-item');
      if (self.stream) {
        next[c.id] = true;
        if (first) {
          li.classList.add('jc-in');
          li.style.animationDelay = Math.min(i * 60, 600) + 'ms';
        } else if (ever && !ever[c.id]) {
          // New means new to the square this session — a post
          // returning to view when a lens lifts is not marked.
          li.classList.add('jc-new');
        }
      }
      if (c.avatar) {
        var img = document.createElement('img');
        img.src = c.avatar;
        img.alt = '';
        li.appendChild(img);
      }
      var main = el('div');
      var head = el('div', 'jc-head');
      head.appendChild(el('span', 'jc-name', c.name));
      head.appendChild(el('span', 'jc-when', when(c.created_at)));
      if (withTags && c.tag) {
        head.appendChild(el('span', 'jc-tagchip', c.tag));
      }
      // Deleting: the control stands only where the Worker's
      // read said this reader may delete (the author, or the
      // owner on any post). The Worker checks again on the
      // delete call itself — this button is a door, not the lock.
      if (c.canDelete) {
        var del = el('button', 'jc-del', 'Delete');
        del.type = 'button';
        del.setAttribute('aria-label',
          'Delete the post by ' + c.name);
        del.addEventListener('click', function () {
          raiseDeleteConfirm(self, c, li);
        });
        head.appendChild(del);
      }
      main.appendChild(head);
      main.appendChild(el('div', 'jc-body', c.body));
      li.appendChild(main);
      self.list.appendChild(li);
    });
    if (this.stream) {
      this._knownIds = next;
      this._everIds = Object.assign({}, this._everIds, next);
      this._firstRender = false;
      // Whatever waited on the pill is on screen now.
      this._pendingNew = 0;
      if (this.newPill) this.newPill.hidden = true;
    }
  };

  // === HEADER ACCOUNT CHIP — markup + behavior (Style D3) =====
  // The chip's markup is built in this one function and styled
  // only by the marked CSS block in injectStyle(). buildChip
  // retargets into the Explore pages pill the page already
  // carries: it wraps the pill's own toggle and dropdown in the
  // chip capsule and sets the avatar at the capsule's left, so
  // the header gains no element and the pill is the chip. The
  // pages menu stays script.js's own (it wires #nav-toggle /
  // #nav-menu by id); this code only adds the two-doors
  // exclusivity — opening either menu closes the other. The
  // account menu is the visitor's profile hub (Johnny,
  // 2026-12-03): name with photo, Manage profile (added by his
  // word, 2026-12-04), Manage subscriptions, Manage nutrition
  // targets, a divider, Sign out — nothing else without his
  // word. Exits are structural only: press the
  // avatar again, press outside, or Esc — there is no close
  // button (the deletion principle).
  var PORTRAIT_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.7" stroke-linecap="round" aria-hidden="true" ' +
    'focusable="false"><circle cx="12" cy="8.2" r="3.6"/>' +
    '<path d="M4.9 19.3c1.3-3.1 4-4.7 7.1-4.7s5.8 1.6 7.1 4.7"/></svg>';

  var openChip = null; // the one chip whose menu is open, if any

  function closeChipMenu() {
    if (!openChip) return;
    openChip.menu.hidden = true;
    openChip.btn.setAttribute('aria-expanded', 'false');
    openChip = null;
  }

  document.addEventListener('pointerdown', function (ev) {
    if (openChip && !openChip.slot.contains(ev.target)) {
      closeChipMenu();
    }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' || ev.keyCode === 27) closeChipMenu();
  });

  // === NUTRITION TARGETS DEEP LINK ===========================
  // The account menu's "Manage nutrition targets" door points
  // at recipes.html#targets. This receiver is what answers
  // that hash on the Cooking page — on arrival and on
  // hashchange — by pressing the page's own targets door (the
  // basis line), the same press a tap on the bar makes. It
  // fires only where the targets bar exists, and only while
  // the targets editor is closed, so it never toggles an open
  // editor shut. (The page-side hook from the D3 plumbing
  // never landed on the served page; the door was a dead end
  // without its receiver.)
  function targetsEditorOpen() {
    var tb = document.getElementById('targetsBubble');
    if (tb && !tb.hidden) return true;
    var prof = document.getElementById('nutrition-profile');
    if (prof && !prof.hidden &&
        !(prof.closest && prof.closest('.nt-machinery'))) return true;
    return false;
  }

  function openTargetsHere() {
    var basis = document.getElementById('targetsBasis');
    if (!basis || targetsEditorOpen()) return;
    basis.click();
  }

  function openTargetsFromHash() {
    if ((window.location.hash || '') !== '#targets') return;
    openTargetsHere();
  }
  window.addEventListener('hashchange', openTargetsFromHash);
  if (document.readyState === 'complete') openTargetsFromHash();
  else window.addEventListener('load', openTargetsFromHash);

  // === PROFILE SHEET DEEP LINK ===============================
  // The account menu's "Manage profile" door points at
  // recipes.html#profile. This receiver answers that hash on
  // the Cooking page — on arrival and on hashchange — by
  // calling the opener the page's profile layer exposes
  // (window.__jboOpenProfileSheet, the recognition sheet).
  // The opener is defined by a page script that can run after
  // this file, so a landing is retried briefly before giving
  // up; the sheet itself decides which view (setup or main)
  // the visitor's state earns.
  function openProfileFromHash() {
    if ((window.location.hash || '') !== '#profile') return;
    var tries = 0;
    (function attempt() {
      if (typeof window.__jboOpenProfileSheet === 'function') {
        window.__jboOpenProfileSheet();
        return;
      }
      if (++tries <= 10) window.setTimeout(attempt, 300);
    })();
  }
  window.addEventListener('hashchange', openProfileFromHash);
  if (document.readyState === 'complete') openProfileFromHash();
  else window.addEventListener('load', openProfileFromHash);

  function buildChip(menuWrap) {
    if (menuWrap.__jboChip || !API) return;
    var toggle = menuWrap.querySelector('#nav-toggle');
    var dropdown = menuWrap.querySelector('#nav-menu');
    if (!toggle || !dropdown) return;
    menuWrap.__jboChip = true;
    injectStyle();
    var chip = el('div', 'jbo-chip3');
    var wrap = el('span', 'jbo-acct-wrap');
    var btn = el('button', 'jbo-acct-btn jbo-acct-pending');
    btn.type = 'button';
    btn.disabled = true;
    btn.setAttribute('aria-label', 'Account');
    var menu = el('div', 'jbo-acct-menu');
    menu.hidden = true;
    menu.setAttribute('role', 'menu');
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    chip.appendChild(wrap);
    menuWrap.appendChild(chip);
    chip.appendChild(toggle);
    chip.appendChild(dropdown);
    var chipObj = { slot: chip, btn: btn, menu: menu };

    function closePages() {
      dropdown.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }
    // The toggle's own press opens the pages menu (script.js);
    // this listener only adds the exclusivity: that press also
    // closes the account menu. (Pressing the avatar closes the
    // pages menu in its own handler below, and script.js's
    // document handler closes it too — the avatar is outside
    // #nav-menu.)
    toggle.addEventListener('click', function () {
      closeChipMenu();
    });

    function fillMenu(u) {
      menu.textContent = '';
      var name = el('div', 'jbo-acct-name');
      if (u.avatar) {
        var img = document.createElement('img');
        img.src = u.avatar;
        img.alt = '';
        name.appendChild(img);
      }
      name.appendChild(el('span', null, u.name));
      menu.appendChild(name);
      // "Manage profile" is the menu's first door (Johnny,
      // 2026-12-04): it opens the page's own profile sheet —
      // the surface that carries the name, the account line,
      // the tint, and the device linking. On the Cooking page
      // the sheet lives in the page itself, so the door works
      // in place through the opener the page exposes; from any
      // other page the link carries the visitor to
      // recipes.html#profile, where the deep-link receiver
      // above opens the same sheet on arrival.
      var profile = el('a', 'jbo-acct-door', 'Manage profile');
      profile.href = 'recipes.html#profile';
      profile.setAttribute('role', 'menuitem');
      profile.addEventListener('click', function (ev) {
        if (typeof window.__jboOpenProfileSheet !== 'function') {
          return; // not the Cooking page: the link's navigation rules
        }
        ev.preventDefault();
        closeChipMenu();
        window.__jboOpenProfileSheet();
      });
      menu.appendChild(profile);
      // Subscriptions are keyed by email in the alert-preferences
      // system while this account is Google-keyed, and /me never
      // exposes the email — so this door lands on the manage
      // page's normal entry (its email confirm), never on a link
      // guessed at client-side. The matched-email direct landing
      // needs a server-side resolver; see header-avatar/REPORT.md.
      var subs = el('a', 'jbo-acct-door', 'Manage subscriptions');
      subs.href = 'alert-preferences.html';
      subs.setAttribute('role', 'menuitem');
      menu.appendChild(subs);
      var targets = el('a', 'jbo-acct-door',
        'Manage nutrition targets');
      targets.href = 'recipes.html#targets';
      targets.setAttribute('role', 'menuitem');
      targets.addEventListener('click', function (ev) {
        // From any other page the link's own navigation carries
        // the visitor to recipes.html#targets, where the deep-
        // link receiver above opens the targets on arrival; the
        // menu closes behind them either way. On the Cooking
        // page itself the door works in place: close the menu,
        // bring the targets bar into view if it is off screen,
        // and open the targets through the page's own door.
        closeChipMenu();
        if (!document.getElementById('targetsBasis')) return;
        ev.preventDefault();
        var bar = document.getElementById('targetsBar');
        if (bar && bar.scrollIntoView) {
          var r = bar.getBoundingClientRect();
          if (r.bottom < 0 || r.top > window.innerHeight) {
            bar.scrollIntoView({ block: 'start' });
          }
        }
        openTargetsHere();
      });
      menu.appendChild(targets);
      menu.appendChild(el('div', 'jbo-acct-div'));
      var out = el('button', 'jbo-acct-out', 'Sign out');
      out.type = 'button';
      out.setAttribute('role', 'menuitem');
      out.addEventListener('click', function () {
        closeChipMenu();
        Auth.signOut();
      });
      menu.appendChild(out);
    }

    function paint(u) {
      btn.classList.remove('jbo-acct-pending');
      btn.textContent = '';
      menu.hidden = true;
      if (openChip === chipObj) openChip = null;
      if (u === undefined) {
        // The avatar's place inside the chip is reserved from
        // the moment buildChip runs (the wrap and button are in
        // the capsule); its face waits for the settled state, so
        // it never flashes the wrong one.
        btn.classList.add('jbo-acct-pending');
        btn.disabled = true;
        return;
      }
      btn.disabled = false;
      if (!u) {
        btn.innerHTML = PORTRAIT_SVG; // a fixed asset string
        btn.setAttribute('aria-label', 'Sign in with Google');
        btn.removeAttribute('aria-haspopup');
        btn.removeAttribute('aria-expanded');
        return;
      }
      if (u.avatar) {
        var img = document.createElement('img');
        img.src = u.avatar;
        img.alt = '';
        btn.appendChild(img);
      } else {
        btn.appendChild(el('span', 'jbo-acct-initial',
          (u.name || '?').charAt(0).toUpperCase()));
      }
      btn.setAttribute('aria-label', 'Account — ' + u.name);
      btn.setAttribute('aria-haspopup', 'menu');
      btn.setAttribute('aria-expanded', 'false');
      fillMenu(u);
    }

    btn.addEventListener('click', function () {
      if (Auth.user === undefined) return;
      if (!Auth.user) {
        var providers = providerList();
        Auth.signIn(providers[0] || 'google');
        return;
      }
      if (menu.hidden) {
        closeChipMenu();
        closePages();
        menu.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        openChip = chipObj;
      } else {
        closeChipMenu();
      }
    });

    Auth.on(paint);
    paint(Auth.user);
    Auth.ensure();
  }

  function mountChips() {
    document.querySelectorAll('.site-nav-menu')
      .forEach(function (menuWrap) { buildChip(menuWrap); });
  }

  function boot() {
    document.querySelectorAll('.jbo-comments').forEach(function (root) {
      if (!root.__jboWidget) root.__jboWidget = new Widget(root);
    });
    mountChips();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // Pages that build their comment surface late (the Random bubble,
  // a recipe's expander) call this after inserting the container.
  window.JBOComments = { mount: boot };
})();
