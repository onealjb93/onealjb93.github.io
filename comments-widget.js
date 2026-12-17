/* Build fingerprint + self-update (2026-12-06, watchlist round 2):
   window.__jboBuild names the build that is actually executing, so
   a live proof can prove which bytes ran. The widget also polls the
   tiny build.json beside its own script URL (cache: no-store) at
   load and whenever the tab becomes visible again; if the deployed
   build differs from the running one, the page reloads ONCE per
   target build (guard in sessionStorage) and lands on the fresh
   bytes — a page opened before a push heals itself instead of
   running stale code inside the HTTP cache's freshness window. */
(function () {
    var BUILD_ID = 'wl2-cd1852335b7f';
    window.__jboBuild = { build: BUILD_ID, widget: BUILD_ID };
    var base = '';
    try {
        var tags = document.getElementsByTagName('script');
        for (var i = 0; i < tags.length; i++) {
            var src = tags[i].getAttribute('src') || '';
            if (src.indexOf('comments-widget.js') !== -1) { base = src.split('comments-widget.js')[0]; break; }
        }
    } catch (e) {}
    var lastCheck = 0;
    function check() {
        var now = Date.now();
        if (now - lastCheck < 20000) return;
        lastCheck = now;
        try {
            fetch(base + 'build.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
                if (!j || !j.build || j.build === BUILD_ID) return;
                var guard = null;
                try { guard = sessionStorage.getItem('jbo-build-reload'); } catch (e) {}
                if (guard === j.build) return;
                try { sessionStorage.setItem('jbo-build-reload', j.build); } catch (e) {}
                location.reload();
            }).catch(function () {});
        } catch (e) {}
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check);
    else check();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
})();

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
// The chat room (2026-12-06, Johnny's ruling on his recording of
// the board): the square's furniture shrinks to the conversation.
// The filter chip row is RETIRED — the feed is the conversation
// in order, and categories leave the reader's face entirely. A
// category now arrives one way only: while a visitor types, the
// composer quietly recognises a likely page from the words
// themselves (transparent keyword signals, scored conservatively
// — a clear winner or no offer, a tie offers neither) and offers
// it once, as one dismissible line: "Post under Finance?" Accept
// and the post files there; dismiss, ignore, or never be offered,
// and it stands on the board itself. Never assigned silently,
// never required, never offered twice for the same draft. The
// tag still shows on the post once posted — what disappeared is
// the picking, not the information. A ?tag= landing still opens
// under that page's lens (other pages link that way), now named
// by one slim line with its own way back to everything — never a
// chip row, never a trap. The presence line is retired as a
// standing element: it restated the newest post standing directly
// under it (his word: redundant); it survives only as the empty
// square's invitation, when there is no post below to speak.
// Each post's loose Delete button becomes one quiet "···" at the
// head of the post, opening a small glass menu. The fork this
// build first reported — Heart and Respond had no home in the
// comments model — Johnny ruled the same night (2026-12-06):
// THREADED REPLIES, STORED PROPERLY. The Worker now carries
// both: a board_parent column (a reply attaches to its post,
// one level deep, on the board's threads only, filed by the
// server into the parent's own thread) and a comment_hearts
// store (one heart per person per post, toggled). Replies stand
// nested under their post, oldest first. Every other page's
// comments render and behave exactly as before: threading and
// hearts show only where the stream runs.
//
// The post face, finished (2026-12-06): on the board a post's
// full name never truncates — it wraps in the head, the date
// quiet beside it — and a post filed on the board itself
// carries no 'Message Board' chip (the real page tags, Finance,
// Health, Sustainability, Cooking and View the World, keep
// theirs, in the same spot). Under the words stands one icon
// row: a heart — the like, its count beside it when it carries
// one — a bookmark for save (private to the saver, never a
// count), and, at the row's left end ahead of the heart, a
// respond arrow — pointing down and to the right, the way the
// answer itself lands — that opens the indented answer box
// in place. A signed-out press on
// the heart or the bookmark raises the sign-in bubble, and the
// press itself lands once the sign-in settles. The "···" now
// carries Delete alone, and renders only where the viewer may
// delete (Delete still exactly where the Worker's canDelete
// says so, the same glass confirm as before — now naming the
// replies that go with the post).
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
      // === ONE STREAM: the tag on the post, nothing at the head ==
      // (2026-12-06, the chat room: the filter chip row is
      // retired. A post's tag survives as one compact chip in its
      // own head line; a landed lens is one slim line, below.)
      '.jbo-comments .jc-tagchip{display:inline-block;font-size:.72rem;' +
      'font-weight:600;letter-spacing:.02em;padding:.08rem .5rem;' +
      'border-radius:999px;margin-left:.5rem;vertical-align:1px;' +
      'flex:none;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'color:var(--subtext-color,#9a958a)}' +
      // === THE ITEM BEHIND A POST (2026-12-07): a stream post made
      // on a View the World entry carries that entry's photo and
      // name under its words, one link back to the entry itself.
      // The photo is resolved from the entry's share stub (see
      // resolveItemPhotos): an entry with no photo of its own
      // never grows this block — no placeholder ever stands in.
      '.jbo-comments a.jc-tagchip{text-decoration:none;cursor:pointer}' +
      '.jbo-comments .jc-itemphoto{display:flex;align-items:center;' +
      'gap:.6rem;margin-top:.5rem;text-decoration:none;color:inherit}' +
      '.jbo-comments .jc-item img.jc-itemphoto-img{width:76px;' +
      'height:56px;border-radius:10px;object-fit:cover;flex:none;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.25))}' +
      '.jbo-comments .jc-itemphoto-name{font-size:.86rem;' +
      'font-weight:600;color:var(--text-color,#e8e4da)}' +
      // === THE ITEM PHOTO, EXPANDED (2026-12-07) =============
      // A press on the photo raises it in the .jc-bubble glass:
      // expanded enough to look closely, never fullscreen, the
      // true aspect kept — the picture is never cropped or
      // stretched to fill its frame, and never stretched past
      // its own size. The item's name and the door onward stand
      // under it.
      '.jbo-comments a.jc-itemphoto{cursor:pointer}' +
      '.jc-bubble.jc-photo{position:relative;max-width:560px;' +
      'padding:.85rem;max-height:calc(100vh - 36px);' +
      'overflow-y:auto}' +
      '.jc-bubble .jc-photo-img{display:block;margin:0 auto;' +
      'max-width:100%;max-height:62vh;width:auto;height:auto;' +
      'border-radius:16px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.25))}' +
      '.jc-bubble .jc-photo-name{font-weight:600;font-size:1rem;' +
      'line-height:1.3;margin:.65rem 2.2rem .6rem}' +
      '.jc-bubble a.jc-photo-door{text-decoration:none}' +
      // The x floats over the picture itself here (the member
      // card's never does), so it carries the sheet x's backed
      // glass — a disc the eye can find on any corner of any
      // photo, in either theme.
      '.jc-bubble.jc-photo .jc-member-x{' +
      'background:linear-gradient(165deg,rgba(255,255,255,.16),' +
      'rgba(255,255,255,.06) 42%,rgba(255,255,255,.10)),' +
      'color-mix(in srgb,var(--card-bg) 78%,transparent);' +
      'box-shadow:inset 0 1px 0 rgba(255,255,255,.35),' +
      '0 8px 20px -10px rgba(0,0,0,.50)}' +
      '.jbo-comments.jc-stream .jc-compose{margin-top:0}' +
      // The landed lens, named once: what is being shown, and the
      // one tap back to everything. Never a row of chips.
      '.jbo-comments .jc-lens{display:flex;align-items:center;' +
      'gap:.55rem;margin:.6rem 0 .1rem;font-size:.86rem;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments .jc-lens[hidden]{display:none}' +
      '.jbo-comments .jc-lens b{color:var(--text-color,#e8e4da);' +
      'font-weight:600}' +
      '.jbo-comments .jc-lens button{padding:.16rem .65rem;' +
      'font-size:.8rem}' +
      // === THE STOCK ON A POST (2026-12-07) ==================
      // A post made on a stock carries the stock's own chip
      // under its words: the ticker in bold, the company's name
      // quiet beside it (filled by resolveTickerChips from the
      // chart file's names; a name that cannot be read is never
      // invented — the ticker stands alone). The chip is a
      // pressable lens: pressing it narrows the square to that
      // stock's conversation, pressing the standing chip again
      // clears it. Form: the mock's ticker chip, in the widget's
      // own chip language.
      '.jbo-comments .jc-tickrow{margin-top:.45rem}' +
      '.jbo-comments .jc-tickchip{display:inline-flex;' +
      'align-items:center;gap:.4rem;font-size:.78rem;' +
      'padding:.22rem .7rem;border-radius:999px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:transparent;' +
      'color:var(--subtext-color,#9a958a);cursor:pointer}' +
      '.jbo-comments .jc-tickchip b{font-weight:700;' +
      'letter-spacing:.02em;color:var(--text-color,#e8e4da)}' +
      '.jbo-comments .jc-tickchip .jc-ticknm{' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments .jc-tickchip:hover{' +
      'border-color:var(--link-color,#7db4e8)}' +
      '.jbo-comments .jc-tickchip[aria-pressed="true"]{' +
      'border-color:var(--link-color,#7db4e8);' +
      'color:var(--text-color,#e8e4da);font-weight:600}' +
      // === THE READER'S OWN VIEWS (2026-12-07) =================
      // All · Saved · Liked: one small switch at the head of the
      // board, in the lens line's own language — quiet pills, the
      // standing view lit. It exists only for a signed-in reader;
      // signed out it is not in the page at all. An empty view
      // says so in plain words where the posts would stand, and a
      // post leaving its own view (the bookmark or heart tapped
      // off) fades the way posts arrive, then the view repaints
      // without it.
      // === THE FILTER ROW (2026-12-07, later) =================
      // The switch grew into the square's filter row (the rules
      // below): one set of pills and a sort. The row itself
      // stands for every reader; the yours three alone are
      // signed-in-only, hidden whole when signed out. (Latest,
      // same day: the row's two families became one set —
      // Johnny used it and ruled it one at a time.)
      '.jbo-comments .jc-views{display:flex;align-items:center;' +
      'gap:.35rem;margin:.6rem 0 .1rem}' +
      '.jbo-comments .jc-views[hidden]{display:none}' +
      '.jbo-comments .jc-views button{padding:.2rem .8rem;' +
      'font-size:.84rem;color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments .jc-views button[aria-pressed="true"]{' +
      'color:var(--text-color,#e8e4da);font-weight:600;' +
      'border-color:var(--link-color,#7db4e8)}' +
      // The row's focus ring (2026-12-07, latest): the site's
      // ring is link-coloured, and in this row that colour is
      // the standing chip's own border — on Johnny's live
      // audit a focused chip read as a second standing view.
      // The row's ring is the text colour instead: the ring
      // says "your keyboard is here", the one blue border
      // says "this view stands", and the two never trade
      // places.
      '.jbo-comments .jc-views button:focus-visible{' +
      'outline:2px solid var(--text-color,#e8e4da);' +
      'outline-offset:2px}' +
      // The filter row (2026-12-07, the community square):
      // one set of the same pills — the six cuts, exactly one
      // standing — then the sort, standing apart at the row's
      // end behind the hairline. No hairline divides the cuts
      // from each other: one set reads as one set. The counts
      // ride quiet inside their chips, and the row wraps
      // whole on a narrow screen rather than squeezing.
      '.jbo-comments .jc-filters{flex-wrap:wrap;row-gap:.35rem}' +
      '.jbo-comments .jc-fgroup{display:inline-flex;' +
      'align-items:center;gap:.35rem}' +
      '.jbo-comments .jc-fgroup[hidden]{display:none}' +
      '.jbo-comments .jc-fsort{border-left:1px solid ' +
      'var(--border-color,rgba(140,135,120,.4));' +
      'padding-left:.55rem;margin-left:auto}' +
      '.jbo-comments .jc-fcount{opacity:.6;font-weight:400;' +
      'margin-left:.32rem}' +
      '.jbo-comments .jc-viewempty{' +
      'color:var(--subtext-color,#9a958a);font-size:.92rem;' +
      'padding:1.1rem 0 .6rem}' +
      '.jbo-comments .jc-viewempty[hidden]{display:none}' +
      // === MENTIONS (2026-12-07) ===============================
      // A mention in a post's words is a door in the link
      // language, nothing louder; the picker is a quiet panel
      // under the field, there only while it is being used; the
      // Mentions chip's count is a notification — full strength
      // in the link colour, and it stands only while something
      // is unseen (paintFilterRow empties it at zero).
      '.jbo-comments .jc-composerow{position:relative}' +
      '.jbo-comments .jc-replybox{position:relative}' +
      '.jbo-comments .jc-mention{background:none;border:0;' +
      'padding:0;font:inherit;color:var(--link-color);' +
      'font-weight:600;cursor:pointer}' +
      '.jbo-comments .jc-mention:hover{' +
      'text-decoration:underline}' +
      '.jbo-comments .jc-mention:focus-visible{outline:2px ' +
      'solid var(--link-color,#7db4e8);outline-offset:2px;' +
      'border-radius:6px}' +
      '.jbo-comments .jc-picker{position:absolute;left:0;' +
      'right:0;top:100%;z-index:60;margin-top:.3rem;' +
      'background:var(--card-bg);border:1px solid ' +
      'var(--border-color,rgba(140,135,120,.4));' +
      'border-radius:14px;box-shadow:0 18px 40px -12px ' +
      'rgba(0,0,0,.45);padding:.3rem;max-height:246px;' +
      'overflow-y:auto}' +
      '.jbo-comments .jc-pickrow{display:flex;' +
      'align-items:center;gap:.55rem;width:100%;' +
      'background:none;border:0;padding:.38rem .5rem;' +
      'border-radius:10px;color:var(--text-color);' +
      'font:inherit;font-size:.92rem;text-align:left;' +
      'cursor:pointer;touch-action:manipulation}' +
      '.jbo-comments .jc-pickrow.on{' +
      'background:var(--badge-bg)}' +
      '.jbo-comments .jc-pickrow img{width:26px;height:26px;' +
      'border-radius:50%;object-fit:cover;flex:none}' +
      '.jbo-comments .jc-pickinit{width:26px;height:26px;' +
      'border-radius:50%;flex:none;display:flex;' +
      'align-items:center;justify-content:center;' +
      'background:var(--badge-bg);' +
      'color:var(--subtext-color);font-weight:700;' +
      'font-size:.85rem}' +
      '.jbo-comments .jc-pickname{flex:1;min-width:0;' +
      'overflow:hidden;text-overflow:ellipsis;' +
      'white-space:nowrap}' +
      '.jbo-comments button[data-view="mentions"] ' +
      '.jc-fcount{opacity:1;color:var(--link-color);' +
      'font-weight:700}' +
      // === CASHTAGS (2026-12-10) ==============================
      // A cashtag in a post's words is a door in the same link
      // language as a mention — the site's link blue, nothing
      // louder — standing in the text where the author wrote
      // it. Recognition is Johnny's consistency rule: the
      // dollar sign is required ($GOOGL links; a bare GOOGL in
      // prose stays prose), and only a symbol the site covers
      // links at all.
      '.jbo-comments .jc-cashtag{background:none;border:0;' +
      'padding:0;font:inherit;color:var(--link-color);' +
      'font-weight:600;cursor:pointer}' +
      '.jbo-comments .jc-cashtag:hover{' +
      'text-decoration:underline}' +
      '.jbo-comments .jc-cashtag:focus-visible{outline:2px ' +
      'solid var(--link-color,#7db4e8);outline-offset:2px;' +
      'border-radius:6px}' +
      '.jbo-comments .jc-item.jc-out{transition:opacity .25s ease,' +
      'transform .25s ease;opacity:0;transform:translateY(-4px)}' +
      // === THE COMPOSER'S ONE SUGGESTION (2026-12-06) ============
      // One quiet line under the composer, only while it has
      // something to offer or something accepted to name.
      '.jbo-comments .jc-suggest{display:flex;align-items:center;' +
      'gap:.5rem;flex-wrap:wrap;margin:.5rem 0 0 .2rem;' +
      'font-size:.86rem;color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments .jc-suggest[hidden]{display:none}' +
      '.jbo-comments .jc-suggest button{padding:.2rem .7rem;' +
      'font-size:.82rem}' +
      '.jbo-comments .jc-sug-yes{' +
      'border-color:var(--link-color,#7db4e8);' +
      'color:var(--link-color,#7db4e8);font-weight:600}' +
      '.jbo-comments .jc-sug-no{border:none;background:none;' +
      'padding:.2rem .35rem;color:var(--subtext-color,#9a958a)}' +
      // === A POST'S ACTIONS (2026-12-06) ==========================
      // One quiet "···" at the head of a post that offers this
      // reader an action; the menu is a small glass popover in the
      // site's language. The confirm for Delete stays the glass
      // bubble, as before.
      '.jbo-comments .jc-head{display:flex;align-items:center;' +
      'min-width:0}' +
      '.jbo-comments .jc-main{flex:1;min-width:0}' +
      '.jbo-comments .jc-name{white-space:nowrap;overflow:hidden;' +
      'text-overflow:ellipsis}' +
      '.jbo-comments .jc-when{flex:none}' +
      // On the board the full name never truncates (2026-12-06):
      // it wraps in the head while the date and the menu button
      // hold the first line. Thread surfaces keep the ellipsis.
      '.jbo-comments.jc-stream .jc-head{align-items:flex-start;' +
      'flex-wrap:wrap;row-gap:.15rem}' +
      '.jbo-comments.jc-stream .jc-name{white-space:normal;' +
      'overflow:visible;text-overflow:clip;overflow-wrap:anywhere;' +
      'min-width:0;flex:1 1 7.5rem}' +
      '.jbo-comments.jc-stream .jc-when{flex:none}' +
      '.jbo-comments.jc-stream .jc-menu-btn{flex:none}' +
      '.jbo-comments .jc-menu-btn{margin-left:auto;flex:none;' +
      'padding:.12rem .55rem;font-size:.95rem;line-height:1.1;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jc-postmenu{position:fixed;z-index:1500;min-width:158px;' +
      'border-radius:16px;padding:.35rem;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(46,44,38,.94));' +
      'backdrop-filter:blur(14px) saturate(1.5);' +
      '-webkit-backdrop-filter:blur(14px) saturate(1.5);' +
      'box-shadow:0 14px 36px rgba(0,0,0,.38);' +
      'font-family:-apple-system,BlinkMacSystemFont,"Inter",sans-serif}' +
      '.jc-postmenu button{display:flex;width:100%;' +
      'align-items:center;gap:.5rem;border:none;background:none;' +
      'border-radius:11px;padding:.5rem .65rem;font:inherit;' +
      'font-size:.9rem;cursor:pointer;text-align:left;' +
      'color:var(--text-color,#e8e4da)}' +
      '.jc-postmenu button:hover{background:rgba(125,180,232,.13)}' +
      '.jc-postmenu .jc-mi-del{color:#e0685a}' +
      // The menu's fuller set (2026-12-07, the next tier): Copy
      // link and Share for every reader, Edit for the author,
      // Delete last and set apart behind a hairline — the
      // destructive item is never the lone or the loudest
      // thing in the menu.
      '.jc-postmenu .jc-mi-sep{height:1px;margin:.3rem .45rem;' +
      'background:var(--border-color,rgba(140,135,120,.4))}' +
      // The composer input discipline (2026-12-07): the field
      // never renders under 16px, so a phone never zooms it.
      '.jbo-comments .jc-composerow textarea{font-size:16px}' +
      '.jbo-comments .jc-editta{font-size:16px}' +
      // The composer's filing line and its Discard (2026-12-07):
      // one quiet standing line under the composer — where the
      // post will stand, and the one press that clears a draft.
      '.jbo-comments .jc-fileline{display:flex;align-items:center;' +
      'gap:.5rem;margin:.45rem 0 0 .2rem;font-size:.84rem;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments .jc-fileas{flex:1;min-width:0}' +
      '.jbo-comments .jc-discard{flex:none;border:none;' +
      'background:none;padding:.15rem .35rem;font-size:.84rem;' +
      'color:var(--subtext-color,#9a958a);cursor:pointer}' +
      '.jbo-comments .jc-discard:hover{' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-comments .jc-discard[hidden]{display:none}' +
      // The edit box stands where the words stand, in the
      // answer box's own language.
      '.jbo-comments .jc-editbox{margin-top:.5rem;' +
      'position:relative}' +
      '.jbo-comments .jc-editbox textarea{resize:none;' +
      'overflow:hidden;line-height:1.35}' +
      '.jbo-comments .jc-editrow{display:flex;gap:.5rem;' +
      'margin-top:.45rem;align-items:center}' +
      // A post a link lands on (2026-12-07): the new-post wash
      // held a little longer, the link colour at its left edge
      // — the reader sees where the link meant.
      '.jbo-comments .jc-item.jc-marked{' +
      'animation:jc-new 3.2s ease both;' +
      'box-shadow:inset 3px 0 0 var(--link-color,#7db4e8)}' +
      // The edited mark rides quiet in the head, beside the time.
      '.jbo-comments .jc-edited{opacity:.75}' +
      // The Commented-on view's one naming line (2026-12-07):
      // the section line's own metrics, standing over the list
      // only while that view stands.
      '.jbo-comments .jc-viewline{font-size:.86rem;' +
      'color:var(--subtext-color,#9a958a);margin:.55rem 0 .1rem}' +
      '.jbo-comments .jc-viewline[hidden]{display:none}' +
      // The icon action row, answers, and the thread they stand
      // in (2026-12-06): the row stands under the words on every
      // board post — quiet icon buttons, the heart lit in its
      // colour when it is the reader's own, the bookmark filled
      // when the post is saved, the respond arrow at the row's
      // left end, ahead of the heart. Replies indent under their
      // post behind a
      // hairline in the site's border colour — the
      // conversation's shape. The answer box speaks the
      // composer's own language, standing in place.
      '.jbo-comments .jc-actions{display:flex;align-items:center;' +
      'gap:.35rem;margin-top:.3rem}' +
      '.jbo-comments .jc-act{border:none;background:none;' +
      'padding:.3rem .35rem;color:var(--subtext-color,#9a958a);' +
      'display:inline-flex;align-items:center;gap:.3rem;' +
      'font-size:.82rem}' +
      '.jbo-comments .jc-act:hover{border:none;' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-comments .jc-act svg{width:17px;height:17px;' +
      'display:block}' +
      '.jbo-comments .jc-act-heart.on{color:#e0685a}' +
      '.jbo-comments .jc-act-heart.on svg{fill:#e0685a}' +
      '.jbo-comments .jc-act-save.on{' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-comments .jc-act-save.on svg{fill:currentColor}' +
      '.jbo-comments .jc-replies{margin-top:.45rem;' +
      'border-left:2px solid ' +
      'var(--border-color,rgba(140,135,120,.4));' +
      'padding-left:.7rem}' +
      '.jbo-comments .jc-replies .jc-item{border-top:none;' +
      'padding:.4rem 0}' +
      '.jbo-comments .jc-replies .jc-item img{width:26px;' +
      'height:26px}' +
      '.jbo-comments .jc-replybox{margin-top:.5rem}' +
      // The answer box stands where the answers nest: down and
      // to the right, its left edge past the replies' hairline.
      '.jbo-comments.jc-stream .jc-replybox{' +
      'margin-left:calc(.7rem + 2px)}' +
      '.jbo-comments .jc-replybox textarea{resize:none;' +
      'overflow:hidden;line-height:1.35}' +
      '.jbo-comments .jc-replyrow{display:flex;gap:.5rem;' +
      'margin-top:.45rem;align-items:center}' +
      '.jc-bubble .jc-excerpt{color:var(--subtext-color,#9a958a);' +
      'font-size:.9rem;white-space:pre-wrap;word-break:break-word}' +
      '.jc-bubble .jc-btnrow{display:flex;gap:.5rem;' +
      'justify-content:center}' +
      '.jc-bubble .jc-delbtn{background:#9c3226;border-color:#9c3226;' +
      'color:#fff;font-weight:600}' +
      '.jc-bubble .jc-delbtn:hover{border-color:#c0452f}' +
      // === THE MEMBER CARD (2026-12-06) ========================
      // On the board, an author's picture and name are doors to
      // the member card: the same glass bubble, carrying exactly
      // the member's public face — picture, name, bio, and
      // nothing else. The pressable identity reads
      // as what it is (a pointer, the name underlined on hover)
      // and nothing else on the post changes.
      '.jbo-comments .jc-author{cursor:pointer}' +
      '.jbo-comments .jc-name.jc-author:hover{' +
      'text-decoration:underline}' +
      '.jbo-comments .jc-author:focus-visible{outline:2px solid ' +
      'var(--link-color,#7db4e8);outline-offset:2px;' +
      'border-radius:6px}' +
      '.jc-bubble.jc-member{position:relative;' +
      'padding-top:1.35rem;max-width:320px}' +
      '.jc-member-x{position:absolute;top:.55rem;right:.55rem;' +
      'width:32px;height:32px;border-radius:50%;display:flex;' +
      'align-items:center;justify-content:center;padding:0;' +
      'font:inherit;font-size:.85rem;cursor:pointer;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:transparent;' +
      'color:var(--text-color,#e8e4da)}' +
      '.jc-member-x:hover{border-color:var(--link-color,#7db4e8)}' +
      '.jc-member-ava{width:72px;height:72px;border-radius:50%;' +
      'object-fit:cover;display:block;margin:0 auto .55rem}' +
      '.jc-member-ava-fallback{width:72px;height:72px;' +
      'border-radius:50%;display:flex;align-items:center;' +
      'justify-content:center;margin:0 auto .55rem;' +
      'font-size:1.5rem;font-weight:700;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(60,58,50,.35));' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jc-member-name{font-weight:700;font-size:1.12rem;' +
      'line-height:1.25;margin:0 0 .35rem;' +
      'overflow-wrap:anywhere}' +
      '.jc-member-bio{font-size:.95rem;line-height:1.5;' +
      'white-space:pre-wrap;word-break:break-word;' +
      'margin:0 0 .85rem}' +
      '.jc-member-note{font-size:.9rem;' +
      'color:var(--subtext-color,#9a958a);margin:0 0 .85rem}' +
      // The cashtag bubble (2026-12-10): the same glass as the
      // member card — the glance inside the bubble, the depth
      // one press further. The ticker line is itself the door
      // to the Finance chart: it reads as what it is (the link
      // colour, a pointer, underlined on hover) in the
      // bubble's own grammar. The day's move wears the site's
      // gain and loss colours, the quote's time stands quiet
      // under the numbers, and an unreachable price says so —
      // no number is ever invented for the space.
      '.jc-bubble.jc-cashtag{position:relative;' +
      'padding-top:1.35rem;max-width:320px}' +
      '.jc-cash-door{display:inline-block;font-size:1.35rem;' +
      'font-weight:700;line-height:1.2;cursor:pointer;' +
      'color:var(--link-color,#7db4e8);text-decoration:none}' +
      '.jc-cash-door:hover{text-decoration:underline}' +
      '.jc-cash-door:focus-visible{outline:2px solid ' +
      'var(--link-color,#7db4e8);outline-offset:3px;' +
      'border-radius:6px}' +
      '.jc-cash-name{font-size:.92rem;margin:.2rem 0 0;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jc-cash-price{font-size:1.6rem;font-weight:700;' +
      'line-height:1.15;margin:.55rem 0 0}' +
      '.jc-cash-chg{font-size:1rem;font-weight:700;' +
      'margin:.15rem 0 0}' +
      '.jc-cash-up{color:#22c55e}' +
      '.jc-cash-down{color:#ef4444}' +
      'body.light-mode .jc-cash-up{color:#16a34a}' +
      'body.light-mode .jc-cash-down{color:#dc2626}' +
      '.jc-cash-time{font-size:.8rem;margin:.55rem 0 0;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jc-cash-note{font-size:.9rem;margin:.55rem 0 0;' +
      'color:var(--subtext-color,#9a958a)}' +
      // The member's recent posts (2026-12-07): a short list of
      // their own words under the bio; a press closes the card
      // and stands the reader at that post on the board.
      '.jc-member-posts{margin-top:.15rem;text-align:left}' +
      '.jc-member-posts-title{font-size:.72rem;font-weight:700;' +
      'letter-spacing:.14em;text-transform:uppercase;' +
      'color:var(--subtext-color,#9a958a);margin:0 0 .35rem}' +
      '.jc-member-post{display:block;width:100%;text-align:left;' +
      'background:none;border:none;border-top:1px solid ' +
      'var(--border-color,rgba(140,135,120,.35));' +
      'padding:.5rem .1rem;cursor:pointer;color:inherit;' +
      'font:inherit}' +
      '.jc-member-post-body{font-size:.92rem;line-height:1.45;' +
      'display:-webkit-box;-webkit-line-clamp:3;' +
      '-webkit-box-orient:vertical;overflow:hidden;' +
      'white-space:pre-wrap;word-break:break-word}' +
      '.jc-member-post-meta{display:block;font-size:.8rem;' +
      'margin-top:.2rem;' +
      'color:var(--subtext-color,#9a958a)}' +
      // === THE EVIDENCE BUBBLE (2026-12-11) ====================
      // One shared component for every page: a claim's proof —
      // the graph redrawn from the published numbers, one
      // sentence of verdict, and the study named with its
      // caveat. Raised by any page's [data-evidence] button.
      '.jc-bubble.jc-ev{position:relative;max-width:560px;' +
      'text-align:left;padding:1.25rem 1.25rem 1.15rem;' +
      'max-height:88vh;overflow-y:auto}' +
      '.jc-ev-kicker{font-size:.7rem;font-weight:700;' +
      'letter-spacing:.14em;text-transform:uppercase;' +
      'color:var(--subtext-color,#9a958a);margin:0 0 .3rem}' +
      '.jc-ev-title{font-size:1.18rem;font-weight:700;' +
      'line-height:1.25;margin:0 2.2rem .75rem 0}' +
      '.jc-ev-chart{display:block;width:100%;height:auto}' +
      '.jc-ev-chart text{font-family:inherit;' +
      'fill:var(--text-color,#e8e4da)}' +
      '.jc-ev-chart .ev-sub{fill:var(--subtext-color,#9a958a)}' +
      '.jc-ev-chart .ev-bar{fill:var(--link-color,#7db4e8)}' +
      '.jc-ev-chart .ev-bar-mut{fill:var(--subtext-color,#9a958a);' +
      'opacity:.55}' +
      '.jc-ev-chart .ev-line{fill:none;' +
      'stroke:var(--link-color,#7db4e8);stroke-width:2.5}' +
      '.jc-ev-chart .ev-dot{fill:var(--link-color,#7db4e8)}' +
      '.jc-ev-chart .ev-grid{' +
      'stroke:var(--border-color,rgba(140,135,120,.4));' +
      'stroke-width:1;opacity:.45}' +
      '.jc-ev-chart .ev-axis{' +
      'stroke:var(--border-color,rgba(140,135,120,.4));' +
      'stroke-width:1}' +
      '.jc-ev-cap{font-size:.78rem;line-height:1.4;' +
      'color:var(--subtext-color,#9a958a);margin:.45rem 0 0}' +
      '.jc-ev-big{display:flex;align-items:baseline;gap:.6rem;' +
      'margin:.1rem 0 .35rem}' +
      '.jc-ev-bignum{font-size:1.85rem;font-weight:750;' +
      'line-height:1;flex:none}' +
      '.jc-ev-biglab{font-size:.85rem;line-height:1.35;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jc-ev-verdict{font-size:.98rem;line-height:1.5;' +
      'margin:.8rem 0 0}' +
      '.jc-ev-source{font-size:.8rem;line-height:1.45;' +
      'color:var(--subtext-color,#9a958a);margin:.55rem 0 0}' +
      // The affordance on the page itself: a small pill standing
      // in the claim's own line. The page's face is otherwise
      // exactly as it was.
      '.ev-btn{display:inline-flex;align-items:center;gap:.4rem;' +
      'font:inherit;font-size:.8rem;font-weight:600;cursor:pointer;' +
      'border-radius:999px;padding:.34rem .85rem;min-height:32px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(60,58,50,.35));' +
      'color:var(--link-color,#7db4e8);vertical-align:middle}' +
      '.ev-btn:hover{border-color:var(--link-color,#7db4e8)}' +
      // === THE SQUARE: the empty invitation, the pill, motion ===
      // Presence survives only as the empty square's invitation
      // (2026-12-06): with posts on the board the line restated
      // the post standing under it, so it stands down.
      '.jbo-comments .jc-presence{display:flex;align-items:center;' +
      'gap:.55rem;margin:.55rem 0 .1rem;font-size:.86rem;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments .jc-presence[hidden]{display:none}' +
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
      '.jc-bubble-scrim{position:fixed;inset:0;z-index:4900;' +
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
      '.jbo-acct-btn:focus-visible{outline:2px solid ' +
      'var(--link-color,#7db4e8);outline-offset:2px}' +
      '.jbo-acct-btn svg{width:14px;height:14px;display:block}' +
      '.jbo-acct-btn img{width:100%;height:100%;object-fit:cover;' +
      'display:block}' +
      '.jbo-acct-initial{font-size:11px;font-weight:600;' +
      'color:var(--text-color,#e8e4da);line-height:1}' +
      '.jbo-acct-btn.jbo-acct-pending{opacity:.55;cursor:default}' +
      // The signed-out invitation (Johnny, 2026-12-10): in the
      // SETTLED signed-out state only, the portrait breathes —
      // a soft glow that swells and settles on a 2.4s cycle, so
      // the account door reads as alive rather than as a dark
      // picture that failed to load. Glow only: box-shadow
      // never moves layout and nothing scales or resizes at
      // any point in the cycle. The pending face never pulses
      // (its state is not settled) and the signed-in face never
      // carries the class. A visitor who asks for reduced
      // motion gets the same invitation standing still — a
      // softly lit ring, no animation.
      '.jbo-acct-btn.jbo-acct-out{' +
      'animation:jbo-acct-breathe 2.4s ease-in-out infinite}' +
      '@keyframes jbo-acct-breathe{' +
      '0%,100%{box-shadow:0 0 3px 0 rgba(96,165,250,.16)}' +
      '50%{box-shadow:0 0 11px 2px rgba(96,165,250,.45)}}' +
      '@media (prefers-reduced-motion:reduce){' +
      '.jbo-acct-btn.jbo-acct-out{animation:none;' +
      'border-color:var(--link-color,#7db4e8);' +
      'box-shadow:0 0 8px 1px rgba(96,165,250,.35)}}' +
      // One glow at a time (Johnny, 2026-12-10): the same
      // settled signed-out state stands on <body> too —
      // paint() sets the class in both places in the same
      // call, so the two effects share one signal and can
      // never disagree. While it stands, the header's
      // Bitcoin dot (.golden-star in style.css, coloured
      // there for the buy, hold, and sell states) keeps its
      // colour and its meaning but holds still: its pulse
      // yields to the invitation. Signed in, the state is
      // gone and the dot breathes as it always has.
      'body.jbo-acct-out .golden-star{animation:none}' +
      // The label's type (Johnny, 2026-12-10 — treatment C of
      // the explore-type mock): the section-label voice —
      // 0.72rem, weight 700, letterspaced 0.16em, uppercase by
      // transform only; the words "Explore pages" never change.
      // The font-family restates the toggle's own stack with
      // !important so the treatment holds on the homepage too,
      // where the Synthesis rule (body.home *) forces Georgia
      // over everything else it governs — the chip label alone
      // is excepted, nothing else the rule touches moves.
      '.jbo-chip3 .site-nav-toggle{background:none;border:none;' +
      'border-radius:0;height:32px;padding:0;' +
      'font-family:-apple-system,BlinkMacSystemFont,"Inter",' +
      'sans-serif !important;font-size:0.72rem;font-weight:700;' +
      'letter-spacing:0.16em;text-transform:uppercase}' +
      '.jbo-chip3 .site-nav-toggle:hover{' +
      'color:var(--link-color,#7db4e8)}' +
      // Style D3 responsive steps (mirror the toggle's own).
      '@media (max-width:480px){' +
      '.jbo-chip3{padding:0 10px 0 3px}' +
      '.jbo-acct-wrap{margin-right:6px}}' +
      '@media (max-width:380px){' +
      '.jbo-chip3{padding:0 9px 0 3px}' +
      '.jbo-acct-wrap{margin-right:5px}' +
      '.jbo-acct-btn{width:22px;height:22px}}' +
      // === THE BOARD, REDESIGNED (2026-12-09, the approved
      // mock landed): no card, one control row, the composer an
      // invitation, posts at hairline weight. Stream surfaces
      // only — every rule is scoped to .jc-stream, so thread
      // surfaces keep their standing forms exactly.
      '.jbo-comments.jc-stream .jc-compose{margin-bottom:.9rem}' +
      '.jbo-comments.jc-stream .jc-composerow{' +
      'align-items:flex-start}' +
      '.jbo-comments.jc-stream .jc-composerow textarea{' +
      'background:var(--card-bg,#2a2925);' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'border-radius:22px;padding:.55rem .95rem;min-height:44px;' +
      'line-height:1.45}' +
      '.jbo-comments.jc-stream .jc-composerow textarea:focus{' +
      'outline:none;border-color:var(--link-color,#7db4e8);' +
      'box-shadow:0 0 0 3px var(--glow-color,rgba(125,180,232,.25))}' +
      '.jbo-comments.jc-stream .jc-cavatar{margin-top:5px;' +
      'margin-bottom:0}' +
      '.jbo-comments.jc-stream .jc-cactions{display:flex;' +
      'align-items:center;gap:.9rem;' +
      'margin:.55rem 0 0 calc(34px + .55rem)}' +
      '.jbo-comments.jc-stream .jc-cactions[hidden]{display:none}' +
      '.jbo-comments.jc-stream .jc-cactions .jc-discard{' +
      'font-size:.9rem;padding:.35rem 0}' +
      '.jbo-comments.jc-stream .jc-postbtn{' +
      'background:var(--accent-color,#7db4e8);color:#fff;' +
      'border:0;border-radius:999px;padding:.5rem 1.25rem;' +
      'font-size:.95rem;margin:0;transition:transform .12s ease}' +
      '.jbo-comments.jc-stream .jc-postbtn:hover{border:0;' +
      'color:#fff}' +
      '.jbo-comments.jc-stream .jc-postbtn:active{' +
      'transform:scale(.96)}' +
      '.jbo-comments.jc-stream .jc-cactions .jc-postbtn{' +
      'margin-left:auto}' +
      '.jbo-comments.jc-stream .jc-replyrow .jc-postbtn,' +
      '.jbo-comments.jc-stream .jc-editrow .jc-postbtn{' +
      'padding:.42rem 1.05rem;font-size:.9rem}' +
      '.jbo-comments.jc-stream .jc-replyrow>button:not(.jc-postbtn),' +
      '.jbo-comments.jc-stream .jc-editrow>button:not(.jc-postbtn){' +
      'border:none;background:none;' +
      'color:var(--subtext-color,#9a958a);font-size:.9rem;' +
      'padding:6px 0}' +
      '.jbo-comments.jc-stream .jc-replyrow>button:not(.jc-postbtn):hover,' +
      '.jbo-comments.jc-stream .jc-editrow>button:not(.jc-postbtn):hover{' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-comments.jc-stream .jc-replybox textarea,' +
      '.jbo-comments.jc-stream .jc-editbox textarea{' +
      'border-radius:16px;background:var(--card-bg,#2a2925)}' +
      '.jbo-comments.jc-stream .jc-suggest{' +
      'margin:.5rem 0 0 calc(34px + .55rem);font-size:.88rem}' +
      '.jbo-comments.jc-stream .jc-suggest button{border:none;' +
      'background:none;padding:2px 0;font-size:.88rem;' +
      'color:var(--link-color,#7db4e8)}' +
      '.jbo-comments.jc-stream .jc-suggest button:hover{border:none;' +
      'text-decoration:underline}' +
      // The composer's cashtag hint (2026-12-10): one quiet
      // line in the label voice under the composer, teaching
      // the one convention — a dollar sign makes a stock a
      // door. It stands always; it is guidance, not chrome.
      '.jbo-comments.jc-stream .jc-cashhint{' +
      'margin:.5rem 0 0 calc(34px + .55rem);font-size:.72rem;' +
      'font-weight:700;letter-spacing:.14em;' +
      'text-transform:uppercase;' +
      'color:var(--subtext-color,#9a958a)}' +
      // The one control row: the topic strip (capped, so it
      // never grows), then More — only when topics outnumber
      // the seats — then the Yours and Sort menus.
      '.jbo-comments.jc-stream .jc-views{display:flex;' +
      'align-items:center;gap:.45rem;margin:0 0 .4rem;' +
      'flex-wrap:nowrap}' +
      '.jbo-comments.jc-stream .jc-topics{display:flex;gap:.3rem;' +
      'overflow-x:auto;flex:1 1 auto;min-width:0;' +
      'scrollbar-width:none;-webkit-overflow-scrolling:touch;' +
      '-webkit-mask-image:linear-gradient(to right,#000 90%,' +
      'transparent 100%);mask-image:linear-gradient(to right,' +
      '#000 90%,transparent 100%)}' +
      '.jbo-comments.jc-stream .jc-topics::-webkit-scrollbar{' +
      'display:none}' +
      '.jbo-comments.jc-stream .jc-topics>button,' +
      '.jbo-comments.jc-stream .jc-mwrap>button{border:0;' +
      'background:none;border-radius:999px;padding:.4rem .66rem;' +
      'font-size:.92rem;color:var(--subtext-color,#9a958a);' +
      'white-space:nowrap;flex:none;touch-action:manipulation;' +
      'transition:transform .12s ease,background .15s ease,' +
      'color .15s ease}' +
      '.jbo-comments.jc-stream .jc-topics>button:hover,' +
      '.jbo-comments.jc-stream .jc-mwrap>button:hover{border:0;' +
      'background:var(--hover-bg,rgba(140,135,120,.14));' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-comments.jc-stream .jc-topics>button:active,' +
      '.jbo-comments.jc-stream .jc-mwrap>button:active{' +
      'transform:scale(.96)}' +
      '.jbo-comments.jc-stream .jc-views button[aria-pressed="true"]{' +
      'background:var(--badge-bg,rgba(140,135,120,.22));' +
      'color:var(--text-color,#e8e4da);font-weight:600}' +
      '.jbo-comments.jc-stream .jc-menubtn{display:inline-flex;' +
      'align-items:center;gap:.3rem;position:relative}' +
      '.jbo-comments.jc-stream .jc-chev{font-size:.7rem;' +
      'opacity:.75}' +
      '.jbo-comments.jc-stream .jc-badge{position:absolute;' +
      'top:-5px;right:-5px;min-width:18px;height:18px;' +
      'border-radius:999px;background:var(--accent-color,#7db4e8);' +
      'color:#fff;font-size:.7rem;font-weight:700;line-height:18px;' +
      'text-align:center;padding:0 5px;box-sizing:border-box}' +
      '.jbo-comments.jc-stream .jc-badge[hidden]{display:none}' +
      '.jbo-comments.jc-stream .jc-mwrap{position:relative;' +
      'flex:none}' +
      '.jbo-comments.jc-stream .jc-mwrap[hidden]{display:none}' +
      '.jbo-comments.jc-stream .jc-menu{position:absolute;' +
      'top:calc(100% + 6px);right:0;z-index:70;min-width:196px;' +
      'background:var(--card-bg,#2a2925);' +
      'backdrop-filter:blur(20px);' +
      '-webkit-backdrop-filter:blur(20px);' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,.22);' +
      'padding:6px}' +
      '.jbo-comments.jc-stream .jc-menu[hidden]{display:none}' +
      '.jbo-comments.jc-stream .jc-menu button{display:flex;' +
      'align-items:center;gap:.5rem;width:100%;border:0;' +
      'background:none;border-radius:8px;padding:.52rem .65rem;' +
      'font-size:.94rem;color:var(--text-color,#e8e4da);' +
      'text-align:left}' +
      '.jbo-comments.jc-stream .jc-menu button:hover{border:0;' +
      'background:var(--hover-bg,rgba(140,135,120,.14))}' +
      '.jbo-comments.jc-stream .jc-menu .jc-check{width:1em;' +
      'flex:none;color:var(--accent-color,#7db4e8);' +
      'font-weight:700}' +
      '.jbo-comments.jc-stream .jc-menu .jc-mcount{' +
      'margin-left:auto;color:var(--subtext-color,#9a958a);' +
      'font-size:.86rem;padding-left:.8rem}' +
      '.jbo-comments.jc-stream .jc-menu .jc-mbadge{' +
      'margin-left:auto;min-width:18px;height:18px;' +
      'border-radius:999px;background:var(--accent-color,#7db4e8);' +
      'color:#fff;font-size:.7rem;font-weight:700;line-height:18px;' +
      'text-align:center;padding:0 5px;box-sizing:border-box}' +
      '.jbo-comments.jc-stream .jc-menu .jc-mbadge[hidden]{' +
      'display:none}' +
      '.jbo-comments.jc-stream .jc-menu .jc-sep{height:1px;' +
      'background:var(--border-color,rgba(140,135,120,.4));' +
      'margin:5px 8px}' +
      '.jbo-comments.jc-stream .jc-moremenu{min-width:232px}' +
      // On a phone the More button stands mid-row, and a
      // right-anchored panel would run off the left edge:
      // there the panel drops from the button's left edge
      // instead, and fits.
      '@media (max-width:720px){' +
      '.jbo-comments.jc-stream .jc-moremenu{left:0;right:auto}}' +
      '.jbo-comments.jc-stream .jc-search{display:block;' +
      'width:100%;box-sizing:border-box;font:inherit;' +
      'font-size:16px;padding:.45rem .6rem;margin:2px 0 4px;' +
      'border-radius:8px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:transparent;color:var(--text-color,#e8e4da)}' +
      '.jbo-comments.jc-stream .jc-search:focus{outline:none;' +
      'border-color:var(--link-color,#7db4e8)}' +
      // Posts at the mock weight: hairlines, a quiet head, the
      // tag on its own row, the icon row the widget already had
      // at the mock metrics.
      '.jbo-comments.jc-stream .jc-item{padding:.85rem 0 .8rem;' +
      'gap:.65rem}' +
      '.jbo-comments.jc-stream .jc-list>.jc-item:first-child{' +
      'border-top:0}' +
      '.jbo-comments.jc-stream .jc-head{gap:.2rem .5rem}' +
      '.jbo-comments.jc-stream .jc-name{font-size:.98rem}' +
      '.jbo-comments.jc-stream .jc-when{font-size:.84rem;' +
      'margin-left:0}' +
      '.jbo-comments.jc-stream .jc-tagrow{margin-top:.32rem}' +
      '.jbo-comments.jc-stream .jc-tagchip{font-size:.8rem;' +
      'font-weight:400;letter-spacing:0;padding:.14rem .6rem;' +
      'margin-left:0;vertical-align:baseline;border:0;' +
      'background:var(--badge-bg,rgba(140,135,120,.22));' +
      'color:var(--badge-text,var(--text-color,#e8e4da))}' +
      '.jbo-comments.jc-stream a.jc-tagchip:hover{' +
      'text-decoration:underline}' +
      '.jbo-comments.jc-stream .jc-menu-btn{width:32px;' +
      'height:26px;padding:0;border:0;background:none;' +
      'border-radius:999px;font-size:.95rem;line-height:1;' +
      'color:var(--subtext-color,#9a958a)}' +
      '.jbo-comments.jc-stream .jc-menu-btn:hover{border:0;' +
      'background:var(--hover-bg,rgba(140,135,120,.14));' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-comments.jc-stream .jc-body{font-size:1rem;' +
      'line-height:1.5;margin-top:.12rem}' +
      '.jbo-comments.jc-stream .jc-actions{gap:.2rem;' +
      'margin-top:.3rem;margin-left:-8px}' +
      '.jbo-comments.jc-stream .jc-act{min-width:36px;' +
      'height:36px;padding:0 8px;border-radius:999px;gap:2px;' +
      'font-size:.86rem;justify-content:center}' +
      '.jbo-comments.jc-stream .jc-act svg{width:20px;' +
      'height:20px}' +
      '.jbo-comments.jc-stream .jc-act:hover{' +
      'background:var(--hover-bg,rgba(140,135,120,.14))}' +
      '.jbo-comments.jc-stream .jc-act-heart.on{color:#e5534b}' +
      '.jbo-comments.jc-stream .jc-act-heart.on svg{' +
      'fill:currentColor}' +
      '.jbo-comments.jc-stream .jc-act-save.on{' +
      'color:var(--accent-color,#7db4e8)}' +
      '.jbo-comments.jc-stream .jc-act-save.on svg{' +
      'fill:currentColor}' +
      '.jbo-comments.jc-stream a.jc-itemphoto{gap:.7rem;' +
      'margin-top:.55rem}' +
      '.jbo-comments.jc-stream .jc-item img.jc-itemphoto-img{' +
      'width:76px;height:76px;border-radius:10px}' +
      '.jbo-comments.jc-stream .jc-itemphoto-name{' +
      'font-size:1.02rem}' +
      '.jbo-comments.jc-stream .jc-replies{' +
      'margin:.35rem 0 .1rem 15px;padding-left:.7rem}' +
      '.jbo-comments.jc-stream .jc-replies .jc-item{' +
      'padding:.45rem 0 .3rem}' +
      '.jbo-comments.jc-stream .jc-replybox{margin-left:0}' +
      '.jbo-comments.jc-stream .jc-viewempty{' +
      'padding:1.3rem 0 .7rem;font-size:.95rem;line-height:1.5}' +
      '.jbo-comments.jc-stream .jc-note{font-size:.88rem;' +
      'margin:.35rem 0 0;line-height:1.45}' +
      '.jbo-comments.jc-stream .jc-viewline button{border:none;' +
      'background:none;padding:0;font:inherit;font-size:.86rem;' +
      'color:var(--link-color,#7db4e8);cursor:pointer}' +
      '@media (prefers-reduced-motion: reduce){' +
      '.jbo-comments.jc-stream .jc-item.jc-out{transition:none}' +
      '.jbo-comments.jc-stream .jc-postbtn{transition:none}}' +
      '';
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

  // The board's fuller clock (2026-12-07, the next tier): a post
  // on the board shows when it was said, not only the day —
  // today, the time of day alone ('4:32 PM'); earlier this year,
  // the date with its time ('Dec 5, 4:32 PM'); before this year,
  // the year rides too. The reader's own clock and calendar,
  // like when() above, off the store's own created_at, painted
  // on the board's existing live repaint — a fresh post reads
  // fresh because it is, never because the line pretends.
  function whenFull(ts) {
    var d = new Date(ts);
    var now = new Date();
    var time = d.toLocaleTimeString(undefined,
      { hour: 'numeric', minute: '2-digit' });
    if (d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()) {
      return time;
    }
    if (d.getFullYear() === now.getFullYear()) {
      return d.toLocaleDateString(undefined,
        { month: 'short', day: 'numeric' }) + ', ' + time;
    }
    return d.toLocaleDateString(undefined,
      { year: 'numeric', month: 'short', day: 'numeric' }) +
      ', ' + time;
  }

  // The whole moment, for a head's hover title: the exact date
  // and time behind the shorter line.
  function whenExact(ts) {
    var d = new Date(ts);
    return d.toLocaleDateString(undefined,
      { year: 'numeric', month: 'short', day: 'numeric' }) +
      ', ' + d.toLocaleTimeString(undefined,
      { hour: 'numeric', minute: '2-digit' });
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

  // The return token's second chance (2026-12-09, session
  // persistence). takeAuthToken scrubs the one-time token from
  // the address bar the moment it is read, and the trade that
  // spends it is a single POST at the phone's flakiest network
  // moment — the handover right after the provider's pages. A
  // dropped trade used to strand a completed sign-in at a
  // signed-out page with no way back but signing in again. The
  // token is therefore kept in this tab's session storage until
  // the trade CONFIRMS; a later settle in the same tab retries
  // it. The Worker's five-minute window bounds its life, a
  // definitive refusal (400/404) drops it, and explicit sign-out
  // drops it too — a leftover token can never resurrect a
  // session the person ended.
  var RETURN_STASH_KEY = 'jbo-auth-return';
  function stashReturn(token) {
    if (!token) return;
    try { window.sessionStorage.setItem(RETURN_STASH_KEY, token); }
    catch (e) { /* the fragment trade still runs its once */ }
  }
  function stashedReturn() {
    try { return window.sessionStorage.getItem(RETURN_STASH_KEY) || null; }
    catch (e) { return null; }
  }
  function dropReturn() {
    try { window.sessionStorage.removeItem(RETURN_STASH_KEY); }
    catch (e) { /* nothing to drop */ }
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
      stashReturn(token);
      return this.call('/auth/exchange', {
        method: 'POST',
        body: JSON.stringify({ token: token }),
      }).then(function (res) {
        // The body carries the session token itself: keeping it
        // is what frees the /me below from cookie-jar timing.
        if (res.status === 200 && res.body && res.body.session) {
          saveSession(res.body.session);
          dropReturn();
        } else if (res.status === 400 || res.status === 404) {
          // A definitive refusal — the token is invalid, expired,
          // spent, or its account is gone: stop offering it. An
          // HTTP failure (429, 5xx) or a dropped request proves
          // nothing and keeps the stash for a later settle.
          dropReturn();
        }
        return res.status === 200;
      })
        .catch(function () { return false; });
    },

    me: function () {
      var had = !!storedSession();
      return this.call('/me').then(function (res) {
        if (res.status !== 200) {
          // An HTTP error is a FAILED read, not an answered
          // sign-out (2026-12-05, header avatar repair): an
          // error page from the service — the free-limit 429
          // (error 1027), a 5xx — proves nothing about the
          // session. Throwing routes it down the same retry
          // path as a network failure: the state stays
          // unsettled, the stored token is kept, and no
          // listener hears a sign-out that never happened.
          throw new Error('me HTTP ' + res.status);
        }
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
      return tradeStashed().then(function () {
        return self.me().catch(function () {
          return new Promise(function (res) {
            window.setTimeout(res, 900);
          }).then(function () { return self.me(); });
        });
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
      this._verifying = tradeStashed().then(function () {
        return self.me();
      }).then(function (u) {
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
      var step = ret ? this.exchange(ret) : tradeStashed();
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
      if (this.user !== undefined) return;
      this._settleTries++;
      var self = this;
      // Quick retries first, then a slow heartbeat for the
      // life of the tab (2026-12-05, header avatar repair):
      // when the account service is down for a stretch — the
      // free-limit outage — the chip must heal itself when
      // the service returns, without a page reload. The
      // heartbeat stops the moment any read answers.
      var delay = this._settleTries <= 5 ? 2500 : 60000;
      window.setTimeout(function () {
        if (self.user !== undefined) return;
        self.meSettled().then(function (u) { self._setUser(u); },
          function () { self._retrySettle(); });
      }, delay);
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
      dropReturn();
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

  // The one Auth core, published under the name the Cooking
  // page's machinery has always read it by (2026-12-05): that
  // page's own inline copy is retired, so every surface on
  // every page now runs on this single core — one exchange,
  // one /me, one stored session.
  window.__jboAuth = Auth;

  // Trade a stashed return token, if one is waiting (2026-12-09,
  // session persistence): resolves true when a trade was
  // attempted, so the caller's /me reads the session it minted.
  // With no stash it is a no-op that costs no traffic.
  function tradeStashed() {
    var st = stashedReturn();
    if (!st) return Promise.resolve(false);
    return Auth.exchange(st).then(function () { return true; });
  }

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
        (Auth.user === null && (storedSession() || stashedReturn()))) {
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

  function raiseSignInBubble(owner, copy) {
    if (bubbleScrim) { bubbleOwner = owner || bubbleOwner; return; }
    injectStyle();
    bubbleOwner = owner || null;
    var scrim = el('div', 'jc-bubble-scrim');
    var bubble = el('div', 'jc-bubble');
    bubble.setAttribute('role', 'dialog');
    bubble.setAttribute('aria-modal', 'true');
    bubble.setAttribute('aria-label', (copy && copy.label) || 'Sign in to post');
    bubble.appendChild(el('p', null, (copy && copy.text) ||
      ('Sign in with Google to post — your words stay in the box, ' +
       'and your post goes up as soon as you are signed in.')));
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
    var ask = 'Delete this post by ' + c.name +
      '? It comes down for everyone.';
    // Replies were written to stand under this post, so they go
    // with it — the confirm says so before the press, in the
    // store's own count. With none, the words are exactly the
    // ones this bubble has always carried.
    if (c._replyCount) {
      ask += c._replyCount === 1
        ? ' Its 1 reply goes with it.'
        : ' Its ' + c._replyCount + ' replies go with it.';
    }
    bubble.appendChild(el('p', null, ask));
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

  // --- the member card (2026-12-06; recent posts, 2026-12-07) ---
  // On the board, a press on an author's picture or name raises
  // this card: a small glass bubble carrying the member's
  // public face — their picture, their name, their bio. The
  // read is the Worker's /member, keyed by the post alone; the
  // answer holds those three fields and nothing else about the
  // member. A member with no bio shows no bio line — no filler
  // stands in its place. Under the face, the card now carries
  // the member's recent posts (2026-12-07, the next tier):
  // their own public words from the one stream, read from
  // /member/posts, newest first — and a press on one closes
  // the card and stands the reader at that post on the board.
  // The card stops being a bare bio; the privacy shape does
  // not move — the posts are the square's public record, and
  // nothing private rides along. Exits: the ×, Esc, or a press on the scrim, and
  // every exit returns the reader to the exact place they were
  // reading (S180): the scroll position recorded at the press
  // is restored and focus returns to the name or picture that
  // was pressed.
  var memberScrim = null;
  var memberReturn = null;

  function closeMemberCard() {
    if (!memberScrim) return;
    var scrim = memberScrim;
    memberScrim = null;
    if (scrim.parentNode) scrim.parentNode.removeChild(scrim);
    var r = memberReturn;
    memberReturn = null;
    if (r) {
      if (typeof r.y === 'number' &&
          (window.scrollY || window.pageYOffset || 0) !== r.y) {
        window.scrollTo(0, r.y);
      }
      if (r.el && document.contains(r.el) && r.el.focus) {
        try { r.el.focus({ preventScroll: true }); }
        catch (e) { try { r.el.focus(); } catch (e2) {} }
      }
    }
  }

  function paintMemberCard(bubble, m) {
    // The × is the card's own furniture and survives the paint.
    var x = bubble.querySelector('.jc-member-x');
    bubble.textContent = '';
    if (x) bubble.appendChild(x);
    if (m.picture) {
      var img = document.createElement('img');
      img.className = 'jc-member-ava';
      img.src = m.picture;
      img.alt = '';
      bubble.appendChild(img);
    } else {
      var fb = el('div', 'jc-member-ava-fallback',
        (m.name || '?').charAt(0));
      bubble.appendChild(fb);
    }
    bubble.appendChild(el('div', 'jc-member-name', m.name || ''));
    if (m.bio) bubble.appendChild(el('p', 'jc-member-bio', m.bio));
  }

  function raiseMemberCard(owner, c, trigger) {
    closeMemberCard();
    injectStyle();
    memberReturn = {
      el: trigger || null,
      y: window.scrollY || window.pageYOffset || 0,
    };
    var scrim = el('div', 'jc-bubble-scrim');
    var bubble = el('div', 'jc-bubble jc-member');
    bubble.setAttribute('role', 'dialog');
    bubble.setAttribute('aria-modal', 'true');
    bubble.setAttribute('aria-label', 'About ' + (c.name || 'a member'));
    var x = el('button', 'jc-member-x', '\u2715');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closeMemberCard);
    bubble.appendChild(x);
    // The post itself already carries the name and picture the
    // board renders: the card opens on them, and the read then
    // confirms them and brings the bio.
    paintMemberCard(bubble, {
      name: c.name, picture: c.avatar, bio: null,
    });
    var note = el('p', 'jc-member-note', 'One moment\u2026');
    bubble.appendChild(note);
    scrim.appendChild(bubble);
    scrim.addEventListener('pointerdown', function (ev) {
      if (ev.target === scrim) closeMemberCard();
    });
    document.body.appendChild(scrim);
    memberScrim = scrim;
    if (x.focus) {
      try { x.focus({ preventScroll: true }); } catch (e) {}
    }
    var loadPosts = function () {
      owner.call('/member/posts?post=' +
          encodeURIComponent(c.id))
        .then(function (res) {
          if (!memberScrim || memberScrim !== scrim) return;
          if (res.status === 200 && res.body &&
              res.body.posts && res.body.posts.length) {
            paintMemberPosts(owner, bubble, res.body.posts);
          }
        }).catch(function () { /* the face stands alone */ });
    };
    owner.call('/member?post=' + encodeURIComponent(c.id))
      .then(function (res) {
        if (!memberScrim || memberScrim !== scrim) return;
        if (res.status === 200 && res.body && res.body.name) {
          paintMemberCard(bubble, {
            name: res.body.name,
            picture: res.body.picture,
            bio: typeof res.body.bio === 'string' && res.body.bio
              ? res.body.bio : null,
          });
        } else if (note.parentNode) {
          note.parentNode.removeChild(note);
        }
        loadPosts();
      }).catch(function () {
        if (note.parentNode) note.parentNode.removeChild(note);
        loadPosts();
      });
  }

  // The member's recent posts, painted under the face when the
  // read lands: each row is the post's own words (three lines
  // at most) and its moment — and its page, when it stands on
  // one. A press closes the card, which restores the reader's
  // place by its own rule, and then stands them at the post
  // itself.
  function paintMemberPosts(owner, bubble, posts) {
    var wrap = el('div', 'jc-member-posts');
    wrap.appendChild(el('p', 'jc-member-posts-title',
      'Recent posts'));
    posts.forEach(function (p) {
      var b = el('button', 'jc-member-post');
      b.type = 'button';
      b.appendChild(el('span', 'jc-member-post-body',
        p.body || ''));
      var meta = whenFull(p.created_at);
      if (p.tag && p.tag !== 'Message Board') {
        meta += ' · ' + p.tag;
      }
      if (p.board_parent) meta += ' · an answer';
      b.appendChild(el('span', 'jc-member-post-meta', meta));
      b.addEventListener('click', function () {
        closeMemberCard();
        if (owner.goToPost) owner.goToPost(p.id);
      });
      wrap.appendChild(b);
    });
    bubble.appendChild(wrap);
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' || ev.keyCode === 27) {
      closeMemberCard();
    }
  });

  // --- the item photo, expanded (2026-12-07) -------------------
  // A press on a board entry's item photo raises the picture in
  // the glass bubble: expanded enough to look closely, never
  // fullscreen, its true aspect kept. The item's full name
  // travels with the picture, and the door onward — View in
  // View the World — stands under it: the deep link the
  // thumbnail press used to perform, now a deliberate second
  // step. The entry's own thread behaviour is untouched. Exits
  // are the site law: the ×, Esc, or a press on the scrim, and
  // every exit returns the reader to the exact place they were
  // reading (S180) — the scroll position recorded at the press
  // is restored and focus returns to the photo that was pressed.
  var photoScrim = null;
  var photoReturn = null;

  function closePhotoBubble() {
    if (!photoScrim) return;
    var scrim = photoScrim;
    photoScrim = null;
    if (scrim.parentNode) scrim.parentNode.removeChild(scrim);
    var r = photoReturn;
    photoReturn = null;
    if (r) {
      if (typeof r.y === 'number' &&
          (window.scrollY || window.pageYOffset || 0) !== r.y) {
        window.scrollTo(0, r.y);
      }
      if (r.el && document.contains(r.el) && r.el.focus) {
        try { r.el.focus({ preventScroll: true }); }
        catch (e) { try { r.el.focus(); } catch (e2) {} }
      }
    }
  }

  function raisePhotoBubble(found, link, trigger, doorLabel) {
    closePhotoBubble();
    injectStyle();
    photoReturn = {
      el: trigger || null,
      y: window.scrollY || window.pageYOffset || 0,
    };
    var scrim = el('div', 'jc-bubble-scrim');
    var bubble = el('div', 'jc-bubble jc-photo');
    bubble.setAttribute('role', 'dialog');
    bubble.setAttribute('aria-modal', 'true');
    bubble.setAttribute('aria-label', found.name || 'Photo');
    var x = el('button', 'jc-member-x', '✕');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closePhotoBubble);
    bubble.appendChild(x);
    // The stub's og:image exactly as published — the full
    // picture, not the thumbnail's crop of it. The bubble's CSS
    // caps the picture at the frame and never stretches it past
    // its own size, so a small source stands at its honest size.
    var img = document.createElement('img');
    img.className = 'jc-photo-img';
    img.src = found.img;
    img.alt = '';
    bubble.appendChild(img);
    bubble.appendChild(el('div', 'jc-photo-name', found.name));
    var door = el('a', 'jc-gbtn jc-photo-door',
      doorLabel || 'View in View the World');
    door.href = link;
    bubble.appendChild(door);
    scrim.appendChild(bubble);
    scrim.addEventListener('pointerdown', function (ev) {
      if (ev.target === scrim) closePhotoBubble();
    });
    document.body.appendChild(scrim);
    photoScrim = scrim;
    if (x.focus) {
      try { x.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' || ev.keyCode === 27) {
      closePhotoBubble();
    }
  });

  // --- the evidence bubble (2026-12-11) ------------------------
  // The impact-graphs programme: wherever a page makes a claim,
  // the strongest published graph that proves it stands one tap
  // behind the claim's own line. One shared component serves
  // every page — the glass bubble carrying, in fixed order: the
  // graph (redrawn from the published numbers, never a lifted
  // chart image), one sentence of verdict, and the study named
  // with its caveat. Every number below traces to the verified
  // values in ~/workspace/impact-graphs/REPORT-IMPACT-GRAPHS.md.
  // Exits are the site law: the ×, Esc, or a press on the scrim,
  // and every exit returns the reader to the exact place they
  // were reading (S180).
  var EVIDENCE = {
    fitness: {
      title: 'The fitness ladder',
      chart: {
        kind: 'bars', max: 5.3,
        bars: [
          { v: 5.04, lab: '5.04\u00d7', name: ['Least', 'fit'] },
          { v: 2.58, lab: '2.58\u00d7', name: ['Below', 'average'] },
          { v: 1.83, lab: '1.83\u00d7', name: ['Above', 'average'] },
          { v: 1.29, lab: '1.29\u00d7', name: ['High', ''] },
          { v: 1.00, lab: '1\u00d7', name: ['Elite', ''], mut: true },
        ],
        cap: 'Risk of death by measured fitness group \u2014 ' +
          'the fittest group counts as 1.',
      },
      verdict: 'The least-fit group died at five times the rate ' +
        'of the fittest \u2014 a wider gap than smoking (1.41\u00d7) ' +
        'or diabetes (1.40\u00d7) in the same study \u2014 and no ' +
        'ceiling on the benefit was found.',
      source: 'Mandsager et al., JAMA Network Open 2018 \u2014 ' +
        '122,007 adults treadmill-tested at the Cleveland Clinic; ' +
        'group risks recomputed against the fittest group from ' +
        'the paper\u2019s published ratios. Observational: it ' +
        'shows association, not proof of cause.',
    },
    solar: {
      title: 'The solar cost curve',
      chart: {
        kind: 'line',
        points: [
          [2010, 0.460], [2011, 0.343], [2012, 0.256],
          [2013, 0.197], [2014, 0.177], [2015, 0.132],
          [2016, 0.116], [2017, 0.091], [2018, 0.077],
          [2019, 0.067], [2020, 0.060], [2021, 0.052],
          [2022, 0.050], [2023, 0.044],
        ],
        yMax: 0.48,
        yTicks: [0, 0.15, 0.30, 0.45],
        firstLab: '$0.460', lastLab: '$0.044',
        cap: 'US dollars per kWh \u2014 the global weighted-average ' +
          'cost of electricity from new utility-scale solar.',
      },
      verdict: 'Solar electricity cost 90% less in 2023 than in ' +
        '2010 \u2014 from 414% more expensive than fossil ' +
        'generation to 56% cheaper.',
      source: 'IRENA, Renewable Power Generation Costs in 2023 ' +
        '(2024) \u2014 global weighted-average LCOE for ' +
        'utility-scale solar PV, in 2023 US dollars.',
    },
    food: {
      title: 'The ultra-processed trial',
      big: {
        num: '+508 kcal',
        lab: 'more eaten per day on the ultra-processed menu',
      },
      chart: {
        kind: 'diverge', max: 1.05,
        bars: [
          { v: 0.9, lab: '+0.9 kg', name: ['Ultra-processed', 'menu'] },
          { v: -0.9, lab: '\u22120.9 kg', name: ['Whole-food', 'menu'], mut: true },
        ],
        cap: 'Weight change over two weeks on each menu, ' +
          'in kilograms.',
      },
      verdict: 'On the ultra-processed menu, people ate 508 ' +
        'more calories a day without noticing and gained 0.9 kg ' +
        'in two weeks; on the whole-food menu, they lost 0.9 kg.',
      source: 'Hall et al., Cell Metabolism 2019 \u2014 20 adults ' +
        'living in a metabolic ward; a randomised controlled ' +
        'trial. The menus were matched for calories offered, ' +
        'sugar, fat, fibre and protein, so the processing ' +
        'itself drove the difference.',
    },
  };

  function evEsc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  }

  function evSvgBars(d) {
    var W = 360, yB = 176, yT = 30, plotH = yB - yT;
    var slot = 326 / d.bars.length, barW = 44;
    var s = '<svg class="jc-ev-chart" viewBox="0 0 360 212" ' +
      'role="img" aria-label="' + evEsc(d.cap) + '">';
    d.bars.forEach(function (b, i) {
      var h = b.v / d.max * plotH;
      var x = 30 + i * slot + (slot - barW) / 2;
      var cx = x + barW / 2;
      s += '<rect class="' + (b.mut ? 'ev-bar-mut' : 'ev-bar') +
        '" x="' + x.toFixed(1) + '" y="' + (yB - h).toFixed(1) +
        '" width="' + barW + '" height="' + h.toFixed(1) +
        '" rx="3"/>';
      s += '<text x="' + cx + '" y="' + (yB - h - 7).toFixed(1) +
        '" text-anchor="middle" font-size="12.5" ' +
        'font-weight="700">' + evEsc(b.lab) + '</text>';
      s += '<text class="ev-sub" x="' + cx + '" y="192" ' +
        'text-anchor="middle" font-size="9.5">' +
        evEsc(b.name[0]) + '</text>';
      if (b.name[1]) {
        s += '<text class="ev-sub" x="' + cx + '" y="205" ' +
          'text-anchor="middle" font-size="9.5">' +
          evEsc(b.name[1]) + '</text>';
      }
    });
    s += '<line class="ev-axis" x1="24" y1="' + yB + '" x2="356" ' +
      'y2="' + yB + '"/></svg>';
    return s;
  }

  function evSvgDiverge(d) {
    var W = 360, y0 = 92, scale = 58 / 0.9;
    var s = '<svg class="jc-ev-chart" viewBox="0 0 360 202" ' +
      'role="img" aria-label="' + evEsc(d.cap) + '">';
    d.bars.forEach(function (b, i) {
      var cx = i === 0 ? 95 : 265, barW = 96, x = cx - barW / 2;
      var h = Math.abs(b.v) * scale;
      var y = b.v >= 0 ? y0 - h : y0;
      s += '<rect class="' + (b.mut ? 'ev-bar-mut' : 'ev-bar') +
        '" x="' + x + '" y="' + y.toFixed(1) + '" width="' + barW +
        '" height="' + h.toFixed(1) + '" rx="3"/>';
      var ly = b.v >= 0 ? y - 7 : y + h + 16;
      s += '<text x="' + cx + '" y="' + ly.toFixed(1) +
        '" text-anchor="middle" font-size="12.5" ' +
        'font-weight="700">' + evEsc(b.lab) + '</text>';
      s += '<text class="ev-sub" x="' + cx + '" y="180" ' +
        'text-anchor="middle" font-size="9.5">' +
        evEsc(b.name[0]) + '</text>';
      s += '<text class="ev-sub" x="' + cx + '" y="193" ' +
        'text-anchor="middle" font-size="9.5">' +
        evEsc(b.name[1]) + '</text>';
    });
    s += '<line class="ev-axis" x1="24" y1="' + y0 + '" x2="356" ' +
      'y2="' + y0 + '"/></svg>';
    return s;
  }

  function evSvgLine(d) {
    var x0 = 38, x1 = 350, yB = 184, yT = 24;
    function X(yr) { return x0 + (yr - 2010) * (x1 - x0) / 13; }
    function Y(v) { return yB - v / d.yMax * (yB - yT); }
    var s = '<svg class="jc-ev-chart" viewBox="0 0 360 212" ' +
      'role="img" aria-label="' + evEsc(d.cap) + '">';
    d.yTicks.forEach(function (t) {
      var y = Y(t);
      if (t > 0) {
        s += '<line class="ev-grid" x1="' + x0 + '" y1="' +
          y.toFixed(1) + '" x2="' + x1 + '" y2="' + y.toFixed(1) +
          '"/>';
      }
      s += '<text class="ev-sub" x="' + (x0 - 5) + '" y="' +
        (y + 3).toFixed(1) + '" text-anchor="end" ' +
        'font-size="9.5">' + t.toFixed(2) + '</text>';
    });
    var pts = d.points.map(function (p) {
      return X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1);
    }).join(' ');
    s += '<polyline class="ev-line" points="' + pts + '"/>';
    d.points.forEach(function (p) {
      s += '<circle class="ev-dot" cx="' + X(p[0]).toFixed(1) +
        '" cy="' + Y(p[1]).toFixed(1) + '" r="2.6"/>';
    });
    var f = d.points[0], l = d.points[d.points.length - 1];
    s += '<text x="' + (X(f[0]) + 4) + '" y="' + (Y(f[1]) - 9) +
      '" font-size="12.5" font-weight="700">' +
      evEsc(d.firstLab) + '</text>';
    s += '<text x="' + (X(l[0]) - 4) + '" y="' + (Y(l[1]) - 9) +
      '" text-anchor="end" font-size="12.5" font-weight="700">' +
      evEsc(d.lastLab) + '</text>';
    [2010, 2013, 2016, 2019, 2023].forEach(function (yr) {
      var anch = yr === 2023 ? 'end' : 'middle';
      s += '<text class="ev-sub" x="' + X(yr).toFixed(1) +
        '" y="202" text-anchor="' + anch + '" font-size="9.5">' +
        yr + '</text>';
    });
    s += '<line class="ev-axis" x1="' + x0 + '" y1="' + yB +
      '" x2="' + x1 + '" y2="' + yB + '"/></svg>';
    return s;
  }

  var evScrim = null;
  var evReturn = null;

  function closeEvidence() {
    if (!evScrim) return;
    var scrim = evScrim;
    evScrim = null;
    if (scrim.parentNode) scrim.parentNode.removeChild(scrim);
    var r = evReturn;
    evReturn = null;
    if (r) {
      if (typeof r.y === 'number' &&
          (window.scrollY || window.pageYOffset || 0) !== r.y) {
        window.scrollTo(0, r.y);
      }
      if (r.el && document.contains(r.el) && r.el.focus) {
        try { r.el.focus({ preventScroll: true }); }
        catch (e) { try { r.el.focus(); } catch (e2) {} }
      }
    }
  }

  function openEvidence(id, opener) {
    var d = EVIDENCE[id];
    if (!d) return;
    closeEvidence();
    injectStyle();
    evReturn = {
      el: opener || null,
      y: window.scrollY || window.pageYOffset || 0,
    };
    var scrim = el('div', 'jc-bubble-scrim');
    var bubble = el('div', 'jc-bubble jc-ev');
    bubble.setAttribute('role', 'dialog');
    bubble.setAttribute('aria-modal', 'true');
    bubble.setAttribute('aria-label', d.title);
    var x = el('button', 'jc-member-x', '\u2715');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closeEvidence);
    bubble.appendChild(x);
    bubble.appendChild(el('p', 'jc-ev-kicker', 'The evidence'));
    bubble.appendChild(el('div', 'jc-ev-title', d.title));
    if (d.big) {
      var big = el('div', 'jc-ev-big');
      big.appendChild(el('span', 'jc-ev-bignum', d.big.num));
      big.appendChild(el('span', 'jc-ev-biglab', d.big.lab));
      bubble.appendChild(big);
    }
    var holder = el('div', null);
    holder.innerHTML = d.chart.kind === 'line'
      ? evSvgLine(d.chart)
      : d.chart.kind === 'diverge'
        ? evSvgDiverge(d.chart)
        : evSvgBars(d.chart);
    bubble.appendChild(holder);
    bubble.appendChild(el('p', 'jc-ev-cap', d.chart.cap));
    bubble.appendChild(el('p', 'jc-ev-verdict', d.verdict));
    bubble.appendChild(el('p', 'jc-ev-source', d.source));
    scrim.appendChild(bubble);
    scrim.addEventListener('pointerdown', function (ev) {
      if (ev.target === scrim) closeEvidence();
    });
    document.body.appendChild(scrim);
    evScrim = scrim;
    if (x.focus) {
      try { x.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    var b = t && t.closest ? t.closest('[data-evidence]') : null;
    if (!b) return;
    openEvidence(b.getAttribute('data-evidence'), b);
  });

  // Esc is handled in the capture phase: the evidence bubble can
  // stand over another bubble (Healthy Living's tier bubble), and
  // one Esc must close only the topmost — so while the evidence
  // bubble stands, the event stops here and never reaches the
  // bubble underneath.
  document.addEventListener('keydown', function (ev) {
    if (!evScrim) return;
    if (ev.key === 'Escape' || ev.keyCode === 27) {
      ev.stopPropagation();
      closeEvidence();
    }
  }, true);

  // The affordance pills carry no other widget surface on some
  // pages, so make sure the shared style stands wherever a
  // [data-evidence] button exists.
  if (document.querySelector('[data-evidence]')) injectStyle();

  // The pressable identity on a board post: the picture and the
  // name both raise the member card, by click or by keyboard.
  function wireAuthor(node, owner, c) {
    node.classList.add('jc-author');
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
    node.setAttribute('aria-label', 'About ' + (c.name || 'a member'));
    node.addEventListener('click', function () {
      raiseMemberCard(owner, c, node);
    });
    node.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        raiseMemberCard(owner, c, node);
      }
    });
  }

  // --- mentions (2026-12-07) ------------------------------------
  // Tag by name and photo — no usernames (Johnny's ruling): a
  // mention binds to the member's ACCOUNT. Typing @ in a
  // composer opens the picker: the member directory the Worker
  // keeps (GET /members — accounts that exist because their
  // owner signed in at least once; the reader is never in it,
  // so a writer is never offered themselves). A tap records the
  // account id on the field beside the words it inserted; at
  // posting, only the ids whose "@Name" still stands in the
  // words are sent — a tag the writer deleted is not sent, and
  // the Worker validates every id against the store regardless.
  // In a post, a mention renders from the account's CURRENT
  // name (the read carries it), located in the words by the
  // name snapshot the store kept, and pressing it raises the
  // member card by account. At rest nothing changes: no picker
  // stands open, no chip asks for attention beyond the Mentions
  // count, and that only while a tag is unseen.
  var memberDirectory = null;
  var memberDirectoryAt = 0;

  function fetchMembers(owner) {
    var now = Date.now();
    if (memberDirectory && now - memberDirectoryAt < 60000) {
      return Promise.resolve(memberDirectory);
    }
    return owner.call('/members').then(function (res) {
      if (res.status === 200 && res.body &&
          Array.isArray(res.body.members)) {
        memberDirectory = res.body.members;
        memberDirectoryAt = Date.now();
      }
      return memberDirectory || [];
    }).catch(function () { return memberDirectory || []; });
  }

  // The @ token at the caret: an @ that starts a word (the
  // start of the field or after whitespace) and everything
  // after it up to the caret. Names carry spaces, so the token
  // may too; a second @ or a newline ends it.
  function mentionToken(ta) {
    var pos = ta.selectionStart;
    if (pos == null) return null;
    var upto = ta.value.slice(0, pos);
    var at = upto.lastIndexOf('@');
    if (at === -1) return null;
    if (at > 0 && !/\s/.test(upto.charAt(at - 1))) return null;
    var query = upto.slice(at + 1);
    if (query.length > 40 || query.indexOf('\n') !== -1 ||
        query.indexOf('@') !== -1) return null;
    return { at: at, query: query };
  }

  // The ids this field will send: the tags it recorded whose
  // words still stand.
  function mentionIdsFor(ta) {
    var picked = ta._mentions || {};
    var text = ta.value || '';
    var ids = [];
    Object.keys(picked).forEach(function (k) {
      if (text.indexOf('@' + picked[k]) !== -1) {
        ids.push(Number(k));
      }
    });
    return ids;
  }

  function attachMentionPicker(owner, ta) {
    if (!ta || ta._mentionPicker) return;
    ta._mentionPicker = true;
    if (!ta._mentions) ta._mentions = {};
    var picker = null;
    var currentList = [];
    var activeIdx = 0;

    function closePicker() {
      if (picker && picker.parentNode) {
        picker.parentNode.removeChild(picker);
      }
      picker = null;
      currentList = [];
    }
    ta._closeMentionPicker = closePicker;

    function paintRows() {
      if (!picker) return;
      picker.textContent = '';
      currentList.forEach(function (m, i) {
        var row = el('button', 'jc-pickrow' +
          (i === activeIdx ? ' on' : ''));
        row.type = 'button';
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected',
          i === activeIdx ? 'true' : 'false');
        if (m.avatar) {
          var img = document.createElement('img');
          img.src = m.avatar;
          img.alt = '';
          row.appendChild(img);
        } else {
          row.appendChild(el('span', 'jc-pickinit',
            (m.name || '?').charAt(0)));
        }
        row.appendChild(el('span', 'jc-pickname', m.name));
        row.addEventListener('pointerdown', function (ev) {
          ev.preventDefault();
          choose(m);
        });
        row.addEventListener('click', function (ev) {
          ev.preventDefault();
        });
        picker.appendChild(row);
      });
    }

    function openPicker(list) {
      currentList = list;
      activeIdx = 0;
      if (!picker) {
        picker = el('div', 'jc-picker');
        picker.setAttribute('role', 'listbox');
        picker.setAttribute('aria-label', 'Tag a member');
      }
      var host = ta.parentNode;
      if (host && picker.parentNode !== host) {
        host.appendChild(picker);
      }
      paintRows();
    }

    function choose(m) {
      var tok = mentionToken(ta);
      if (!tok) { closePicker(); return; }
      var pos = ta.selectionStart;
      var insert = '@' + m.name + ' ';
      ta.value = ta.value.slice(0, tok.at) + insert +
        ta.value.slice(pos);
      var caret = tok.at + insert.length;
      ta._mentions[m.id] = m.name;
      closePicker();
      ta.focus();
      try { ta.setSelectionRange(caret, caret); } catch (e) {}
      // The field's own input listeners (grow, draft, the
      // suggestion) hear the insertion as typing. The picker
      // itself sits this one out: the inserted "@Name " is a
      // standing tag, not a token being written, and offering
      // the same member again on the echo would be noise.
      ta._pickerChose = true;
      try {
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      } catch (e) { /* the words stand either way */ }
      ta._pickerChose = false;
    }

    ta.addEventListener('input', function () {
      if (ta._pickerChose) return;
      if (!Auth.user) { closePicker(); return; }
      var tok = mentionToken(ta);
      if (!tok) { closePicker(); return; }
      fetchMembers(owner).then(function (members) {
        // The words may have moved while the directory read.
        var t2 = mentionToken(ta);
        if (!t2 || t2.at !== tok.at || t2.query !== tok.query) {
          return;
        }
        var q = tok.query.trim().toLowerCase();
        var list = members.filter(function (m) {
          return !q ||
            m.name.toLowerCase().indexOf(q) !== -1;
        }).slice(0, 6);
        if (!list.length) { closePicker(); return; }
        openPicker(list);
      });
    });

    // The picker's keys are the picker's alone: Esc closes it
    // and nothing else (the answer box's own Esc stands down
    // for it), and Enter chooses instead of breaking the line.
    ta.addEventListener('keydown', function (ev) {
      if (!picker) return;
      var key = ev.key || '';
      if (key === 'Escape' || ev.keyCode === 27) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        closePicker();
      } else if (key === 'ArrowDown' || ev.keyCode === 40) {
        ev.preventDefault();
        activeIdx = Math.min(activeIdx + 1,
          currentList.length - 1);
        paintRows();
      } else if (key === 'ArrowUp' || ev.keyCode === 38) {
        ev.preventDefault();
        activeIdx = Math.max(activeIdx - 1, 0);
        paintRows();
      } else if ((key === 'Enter' || key === 'Tab') &&
          currentList.length) {
        ev.preventDefault();
        ev.stopPropagation();
        choose(currentList[activeIdx]);
      }
    }, true);

    ta.addEventListener('blur', function () {
      window.setTimeout(closePicker, 150);
    });
  }

  // A post's words with its mentions standing in them: each
  // tag is located by the name snapshot the store kept and
  // reads with the account's current name. Plain text nodes
  // carry everything else — the words are never parsed as
  // markup. On the board, cashtags stand in the plain runs
  // the same way (appendBodyText): recognition is a render
  // layer over the stored words, never a rewrite of them.
  function bodyWithMentions(owner, c) {
    var div = el('div', 'jc-body');
    var text = String(c.body || '');
    if (owner.stream && text.indexOf('$') !== -1) {
      ensureCashtagUniverse(owner);
    }
    var ms = (c.mentions || []).filter(function (m) {
      return m && m.name_snapshot &&
        text.indexOf('@' + m.name_snapshot) !== -1;
    });
    if (!ms.length) {
      appendBodyText(owner, div, text);
      return div;
    }
    // Longest names first, so a name containing another
    // matches whole.
    ms.sort(function (a, b) {
      return b.name_snapshot.length - a.name_snapshot.length;
    });
    var rest = text;
    while (rest) {
      var best = null, bestAt = -1;
      ms.forEach(function (m) {
        var i = rest.indexOf('@' + m.name_snapshot);
        if (i !== -1 && (bestAt === -1 || i < bestAt)) {
          best = m; bestAt = i;
        }
      });
      if (!best) {
        appendBodyText(owner, div, rest);
        break;
      }
      if (bestAt > 0) {
        appendBodyText(owner, div, rest.slice(0, bestAt));
      }
      var btn = el('button', 'jc-mention',
        '@' + (best.name || best.name_snapshot));
      btn.type = 'button';
      btn.setAttribute('aria-label',
        'About ' + (best.name || best.name_snapshot));
      (function (m, b) {
        b.addEventListener('click', function () {
          raiseMemberCardByUser(owner, m, b);
        });
      })(best, btn);
      div.appendChild(btn);
      rest = rest.slice(bestAt + best.name_snapshot.length + 1);
    }
    return div;
  }

  // --- cashtags (2026-12-10) ----------------------------------
  // A cashtag is a dollar sign before a covered symbol:
  // $GOOGL. Johnny's consistency rule (2026-12-10): the
  // dollar sign is required — a bare ticker in prose never
  // links, which also keeps ordinary words that happen to
  // be symbols (COST, LOW, CAT) as prose until their author
  // spends the $. Matching is case-insensitive; the link
  // shows the symbol in its official uppercase form. A
  // symbol the site does not cover stays plain text — the
  // bubble must always be able to price what it links.
  //
  // The covered universe is the site's own: the published
  // series manifest (the same file the live-quote Worker's
  // allowlist derives from, so every linked symbol is
  // quotable, by the manifest's own Yahoo symbol) union the
  // comments Worker's approved-symbols feed (the finance
  // build's other half — submissions Johnny approved). Read
  // lazily, once, and only when a board post actually
  // carries a $; until it settles, posts render exactly as
  // they always have, and the settle repaints only the body
  // nodes of the posts that carry one — the stream key, the
  // poll, and every other paint are untouched by the layer.
  var cashtagMap = null; // UPPERCASE -> {disp, yahoo, name}
  var cashtagState = 0; // 0 unread, 1 reading, 2 settled
  var cashtagWaiters = []; // stream owners painted pre-settle

  function ensureCashtagUniverse(owner) {
    if (cashtagState === 2) return;
    if (owner) {
      var seen = false;
      cashtagWaiters.forEach(function (w) {
        if (w === owner) seen = true;
      });
      if (!seen) cashtagWaiters.push(owner);
    }
    if (cashtagState !== 0) return;
    cashtagState = 1;
    var fromManifest = fetch('/finance-chart-daily-manifest.json')
      .then(function (r) {
        if (!r.ok) throw new Error('manifest ' + r.status);
        return r.json();
      })
      .catch(function () { return null; });
    var fromApproved = owner && owner.call
      ? owner.call('/tickers/approved-symbols', {
          headers: { 'X-Comments-Request': '1' },
        }).catch(function () { return null; })
      : Promise.resolve(null);
    Promise.all([fromManifest, fromApproved]).then(function (res) {
      var map = {};
      var man = res[0];
      if (man && man.symbols) {
        Object.keys(man.symbols).forEach(function (k) {
          var e = man.symbols[k] || {};
          var disp = String(k).toUpperCase();
          map[disp] = {
            disp: disp, yahoo: e.symbol || disp,
            name: e.name || '',
          };
        });
      }
      var ap = res[1] && res[1].body && res[1].body.symbols;
      if (ap && ap.length) {
        ap.forEach(function (s) {
          if (!s || !s.symbol) return;
          var disp = String(s.symbol).toUpperCase();
          if (!map[disp]) {
            map[disp] = {
              disp: disp, yahoo: disp, name: s.name || '',
            };
          }
        });
      }
      cashtagMap = map;
      cashtagState = 2;
      var ws = cashtagWaiters;
      cashtagWaiters = [];
      ws.forEach(repaintCashtagBodies);
    });
  }

  // The settle's repaint: swap only the .jc-body node of each
  // standing post whose words carry a $ — the menu, an open
  // answer box, the scroll, and the poll's bookkeeping all
  // stand exactly where they were.
  function repaintCashtagBodies(owner) {
    if (!owner || !owner.list || !owner._allComments) return;
    (owner._allComments || []).forEach(function (c) {
      if (!c.body || c.body.indexOf('$') === -1) return;
      var li = owner.list.querySelector(
        'li[data-post-id="' + c.id + '"]');
      if (!li) return;
      var main = li.querySelector(':scope > .jc-main');
      if (!main) return;
      var old = main.querySelector(':scope > .jc-body');
      if (!old || !old.parentNode) return;
      main.replaceChild(bodyWithMentions(owner, c), old);
    });
  }

  // One run of a post's plain words, with its cashtags
  // standing in it. A $ glued to a letter or digit before it
  // (a price, a word) is not a cashtag; a symbol run longer
  // than a covered symbol, or one the site does not cover,
  // stays plain — the scan steps past the $ and the words
  // stand as written.
  function appendBodyText(owner, div, text) {
    if (!owner.stream || cashtagState !== 2 || !cashtagMap ||
        text.indexOf('$') === -1) {
      div.appendChild(document.createTextNode(text));
      return;
    }
    var rest = text;
    while (rest) {
      var at = rest.indexOf('$');
      if (at === -1) {
        div.appendChild(document.createTextNode(rest));
        break;
      }
      var glued = at > 0 && /[A-Za-z0-9]/.test(rest.charAt(at - 1));
      var m = glued ? null : /^\$([A-Za-z]{1,5}(?:\.[A-Za-z]{1,2})?)(?![A-Za-z0-9])/
        .exec(rest.slice(at));
      var entry = m ? cashtagMap[m[1].toUpperCase()] : null;
      if (!entry) {
        div.appendChild(
          document.createTextNode(rest.slice(0, at + 1)));
        rest = rest.slice(at + 1);
        continue;
      }
      if (at > 0) {
        div.appendChild(
          document.createTextNode(rest.slice(0, at)));
      }
      var btn = el('button', 'jc-cashtag', '$' + entry.disp);
      btn.type = 'button';
      btn.setAttribute('aria-label',
        entry.disp + ' — price and chart');
      (function (e2, b) {
        b.addEventListener('click', function () {
          raiseCashtagBubble(owner, e2, b);
        });
      })(entry, btn);
      div.appendChild(btn);
      rest = rest.slice(at + m[0].length);
    }
  }

  // The cashtag bubble: the glance — the ticker, the live
  // price, the day's move, the quote's time standing quiet
  // under them — in the member card's glass, with the same
  // exits (the ×, Esc, a press on the scrim) returning the
  // reader to the exact place they were reading (S180). The
  // ticker line is a door, not a label: pressing it goes to
  // the Finance chart standing on that symbol, through the
  // page's own #chart= address — a navigation, so the
  // close-returns law does not apply to it. A price the
  // quote Worker cannot give is never invented and never
  // borrowed stale: the bubble says it is unavailable.
  var cashtagScrim = null;
  var cashtagReturn = null;

  function closeCashtagBubble() {
    if (!cashtagScrim) return;
    var scrim = cashtagScrim;
    cashtagScrim = null;
    if (scrim.parentNode) scrim.parentNode.removeChild(scrim);
    var r = cashtagReturn;
    cashtagReturn = null;
    if (r) {
      if (typeof r.y === 'number' &&
          (window.scrollY || window.pageYOffset || 0) !== r.y) {
        window.scrollTo(0, r.y);
      }
      if (r.el && document.contains(r.el) && r.el.focus) {
        try { r.el.focus({ preventScroll: true }); }
        catch (e) { try { r.el.focus(); } catch (e2) {} }
      }
    }
  }

  var cashtagQuotes = {}; // yahoo symbol -> {price, chg, qt, t}

  function fetchCashtagQuote(entry) {
    var hit = cashtagQuotes[entry.yahoo];
    if (hit && (Date.now() - hit.t) < 30000) {
      return Promise.resolve(hit);
    }
    var ctl = (typeof AbortController !== 'undefined')
      ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () {
      try { ctl.abort(); } catch (e) {}
    }, 6000) : null;
    return fetch('https://live-quote.johnbryantoneal.workers.dev' +
        '/quote?symbol=' + encodeURIComponent(entry.yahoo), {
        cache: 'no-store',
        signal: ctl ? ctl.signal : undefined,
      })
      .then(function (r) {
        if (timer) clearTimeout(timer);
        if (!r.ok) throw new Error('quote ' + r.status);
        return r.json();
      })
      .then(function (j) {
        if (!j || typeof j.price !== 'number' ||
            typeof j.change_pct !== 'number') {
          throw new Error('quote shape');
        }
        var q = {
          price: j.price, chg: j.change_pct,
          qt: (typeof j.quote_time === 'number'
            ? j.quote_time : null),
          t: Date.now(),
        };
        cashtagQuotes[entry.yahoo] = q;
        return q;
      });
  }

  function paintCashtagQuote(bubble, q) {
    var note = bubble.querySelector('.jc-cash-note');
    if (note && note.parentNode) {
      note.parentNode.removeChild(note);
    }
    bubble.appendChild(el('div', 'jc-cash-price',
      '$' + q.price.toFixed(2)));
    bubble.appendChild(el('div',
      'jc-cash-chg ' + (q.chg >= 0 ? 'jc-cash-up' : 'jc-cash-down'),
      (q.chg < 0 ? '\u2212' : '+') +
        Math.abs(q.chg).toFixed(1) + '% today'));
    if (q.qt) {
      var when = new Date(q.qt * 1000);
      var label = when.toLocaleTimeString('en-US', {
        hour: 'numeric', minute: '2-digit',
        timeZone: 'America/New_York',
      });
      bubble.appendChild(el('p', 'jc-cash-time',
        'As of ' + label + ' ET'));
    }
  }

  function raiseCashtagBubble(owner, entry, trigger) {
    closeCashtagBubble();
    injectStyle();
    cashtagReturn = {
      el: trigger || null,
      y: window.scrollY || window.pageYOffset || 0,
    };
    var scrim = el('div', 'jc-bubble-scrim');
    var bubble = el('div', 'jc-bubble jc-cashtag');
    bubble.setAttribute('role', 'dialog');
    bubble.setAttribute('aria-modal', 'true');
    bubble.setAttribute('aria-label', entry.disp + ' stock price');
    var x = el('button', 'jc-member-x', '\u2715');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closeCashtagBubble);
    bubble.appendChild(x);
    var door = el('a', 'jc-cash-door', '$' + entry.disp);
    // The door's address is the Finance page's own share-link
    // form — the one its Share button writes: #chart=KEY:daily
    // makes the page click that stock in its own picker, so
    // the settled on-select behaviour runs (the chart stands
    // on the stock and Johnny's Stock Checklist follows), for
    // every visitor, whatever their remembered place was —
    // the address they just chose wins. Bitcoin is the one
    // exception: it left the Finance picker (2026-12-06), so
    // its door is the Bitcoin page, where Bitcoin lives.
    door.href = entry.disp === 'BTC'
      ? '/bitcoin.html'
      : '/finance.html#chart=' +
        encodeURIComponent(entry.disp) + ':daily';
    door.setAttribute('aria-label',
      entry.disp + ' on the Finance chart');
    bubble.appendChild(door);
    if (entry.name) {
      bubble.appendChild(el('p', 'jc-cash-name', entry.name));
    }
    var note = el('p', 'jc-cash-note', 'One moment\u2026');
    bubble.appendChild(note);
    scrim.appendChild(bubble);
    scrim.addEventListener('pointerdown', function (ev) {
      if (ev.target === scrim) closeCashtagBubble();
    });
    document.body.appendChild(scrim);
    cashtagScrim = scrim;
    if (x.focus) {
      try { x.focus({ preventScroll: true }); } catch (e) {}
    }
    fetchCashtagQuote(entry).then(function (q) {
      if (!cashtagScrim || cashtagScrim !== scrim) return;
      paintCashtagQuote(bubble, q);
    }).catch(function () {
      if (!cashtagScrim || cashtagScrim !== scrim) return;
      note.textContent = 'Price unavailable right now.';
    });
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' || ev.keyCode === 27) {
      closeCashtagBubble();
    }
  });

  // The member card by account — a mention's door. The same
  // settled card as an author's press raises, fed by
  // /member?user=: the account's own public face (picture,
  // name, bio), opening on the face the mention itself renders
  // while the read confirms it.
  function raiseMemberCardByUser(owner, m, trigger) {
    closeMemberCard();
    injectStyle();
    memberReturn = {
      el: trigger || null,
      y: window.scrollY || window.pageYOffset || 0,
    };
    var scrim = el('div', 'jc-bubble-scrim');
    var bubble = el('div', 'jc-bubble jc-member');
    bubble.setAttribute('role', 'dialog');
    bubble.setAttribute('aria-modal', 'true');
    bubble.setAttribute('aria-label',
      'About ' + (m.name || 'a member'));
    var x = el('button', 'jc-member-x', '\u2715');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closeMemberCard);
    bubble.appendChild(x);
    paintMemberCard(bubble, {
      name: m.name, picture: m.avatar, bio: null,
    });
    var note = el('p', 'jc-member-note', 'One moment\u2026');
    bubble.appendChild(note);
    scrim.appendChild(bubble);
    scrim.addEventListener('pointerdown', function (ev) {
      if (ev.target === scrim) closeMemberCard();
    });
    document.body.appendChild(scrim);
    memberScrim = scrim;
    if (x.focus) {
      try { x.focus({ preventScroll: true }); } catch (e) {}
    }
    owner.call('/member?user=' + encodeURIComponent(m.id))
      .then(function (res) {
        if (!memberScrim || memberScrim !== scrim) return;
        if (res.status === 200 && res.body && res.body.name) {
          paintMemberCard(bubble, {
            name: res.body.name,
            picture: res.body.picture,
            bio: typeof res.body.bio === 'string' && res.body.bio
              ? res.body.bio : null,
          });
        } else if (note.parentNode) {
          note.parentNode.removeChild(note);
        }
      }).catch(function () {
        if (note.parentNode) note.parentNode.removeChild(note);
      });
  }

  // --- a post's actions menu (2026-12-06; the full set,
  // 2026-12-07) ---------------------------------------------------
  // One menu at a time, a small glass popover under the post's
  // "···". On the board it offers every reader Copy link and
  // Share — a post can always be pointed at — and the author
  // Edit, which opens the edit box in place. Delete stands
  // last, behind a hairline, in its red, only where the
  // Worker's canDelete stands, and it still raises the same
  // glass confirm as ever: the destructive item is never the
  // lone or the loudest thing in the menu. Off the board the
  // menu keeps its settled shape — Delete alone, where
  // canDelete stands. Exits are structural: the button again,
  // a press anywhere else, Esc (focus returns to the button),
  // a scroll, or choosing the action — the page never moves,
  // and nothing is ever trapped under it.
  var postMenu = null;

  function closePostMenu(refocus) {
    if (!postMenu) return;
    var m = postMenu;
    postMenu = null;
    if (m.pop.parentNode) m.pop.parentNode.removeChild(m.pop);
    m.btn.setAttribute('aria-expanded', 'false');
    if (refocus && m.btn.focus) m.btn.focus();
  }

  // The board's own address for one post: the deep link a
  // copied link travels by, and the one Share hands out. The
  // stream reads it on landing and stands the reader at the
  // post, marked (see goToPost). The board's home is the
  // Public section of Messages (renamed 2026-12-10).
  function postLink(c) {
    return window.location.origin +
      '/messages.html#post-' + c.id;
  }

  function copyText(text, done) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        done(true);
      }, fallback);
    } else {
      fallback();
    }
  }

  function togglePostMenu(owner, c, li, btn, opts) {
    if (postMenu && postMenu.btn === btn) {
      closePostMenu(true);
      return;
    }
    closePostMenu(false);
    injectStyle();
    var pop = el('div', 'jc-postmenu');
    pop.setAttribute('role', 'menu');
    pop.setAttribute('aria-label', 'Actions for this post');
    var first = null;
    function item(cls, label, fn) {
      var b = el('button', cls, label);
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.addEventListener('click', fn);
      pop.appendChild(b);
      if (!first) first = b;
      return b;
    }
    if (owner.stream) {
      item(null, 'Copy link', function () {
        closePostMenu(false);
        var url = postLink(c);
        copyText(url, function (ok) {
          owner.note.textContent = ok
            ? 'Link copied — it opens Messages at this post.'
            : 'Copy this link: ' + url;
          owner.note.hidden = false;
        });
      });
      item(null, 'Share', function () {
        closePostMenu(false);
        var url = postLink(c);
        if (navigator.share) {
          navigator.share({
            title: 'Messages',
            text: (c.body || '').slice(0, 140),
            url: url,
          }).catch(function () {
            /* a dismissed sheet is the reader's answer */
          });
        } else {
          copyText(url, function (ok) {
            owner.note.textContent = ok
              ? 'Link copied — share it anywhere.'
              : 'Copy this link: ' + url;
            owner.note.hidden = false;
          });
        }
      });
      if (c.mine) {
        item(null, 'Edit this post', function () {
          closePostMenu(false);
          openEditBox(owner, c, li, btn);
        });
      }
    }
    if (c.canDelete) {
      if (owner.stream) {
        var sep = el('div', 'jc-mi-sep');
        sep.setAttribute('aria-hidden', 'true');
        pop.appendChild(sep);
      }
      item('jc-mi-del', 'Delete this post', function () {
        closePostMenu(false);
        raiseDeleteConfirm(owner, c, li);
      });
    }
    document.body.appendChild(pop);
    var r = btn.getBoundingClientRect();
    var pw = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(r.right - pw,
      window.innerWidth - pw - 8)) + 'px';
    pop.style.top = (r.bottom + 6) + 'px';
    btn.setAttribute('aria-expanded', 'true');
    postMenu = { pop: pop, btn: btn };
    if (first) first.focus();
  }

  // --- hearts, saves, and the icon action row (2026-12-06) -------
  // The store keeps the heart count and each reader's own saved
  // flag; the widget asks and paints what it is told. The row
  // under a post is itself the toggles, so a press there lands
  // in the same place every time — and the page never moves for
  // it. A signed-out press reads the session fresh first: a
  // signed-in answer toggles at once, and a signed-out answer
  // arms the press and raises the sign-in bubble, so the press
  // lands by itself once the sign-in settles.
  //
  // THE READER'S OWN VIEWS (2026-12-07, Johnny's ruling): the
  // taps in this section are also the only doors into them — at
  // the head of the board a signed-in reader gets a small
  // switch, All · Saved · Liked. Saved stands the posts this
  // reader saved, newest save first; Liked the same for hearts.
  // Both views are cut from the one stream record already read
  // (the store sends the reader's own saved_at / hearted_at
  // with it), rendered by the same hand as the feed itself, and
  // visible to their owner alone: signed out, the switch is not
  // in the page at all. Tapping a post's own bookmark or heart
  // off inside its view takes the post out of that view, in the
  // board's own motion. Coming back to All restores the feed
  // and the exact scroll the reader left it at.
  //
  // THE FILTER ROW (2026-12-07, later — Johnny's GO on the
  // proposed design): the switch grew into the square's one
  // filter row. The views are its yours family now — Liked ·
  // Saved · Commented on — standing beside a source family
  // (All · General · View the World, keyed on the store's own
  // tag on every row) and a sort (Newest · Most active). The
  // families combine, every chip carries its live count off
  // the record itself, and the eviction below follows the
  // standing filter whole (rowStands), not one view.
  // (2026-12-07, latest: the families are gone — Johnny used
  // the row and ruled it one at a time: "I'm using All and
  // Saved at the same time. It should always just be one at
  // a time." One set of six cuts, exactly one standing.)
  var HEART_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.8" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 ' +
    '5.5 0 1 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 ' +
    '0-7.8z"/></svg>';
  var SAVE_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.8" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 ' +
    '1-1z"/></svg>';
  var RESPOND_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.8" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<path d="M15 10l5 5-5 5"/>' +
    '<path d="M4 4v7a4 4 0 0 0 4 4h12"/>' +
    '</svg>';

  function toggleHeart(owner, c, li, opts) {
    // The press paints at once: the lit heart and its count are
    // the reader's own act, and a board that waits for the
    // store to echo them feels a beat behind the hand. The
    // store's answer is still the truth — it reconciles the
    // record below, and a call that does not land puts the
    // row back where it was and says so.
    var prev = {
      hearts: c.hearts, hearted: c.hearted,
      hearted_at: c.hearted_at,
    };
    c.hearted = !c.hearted;
    c.hearts = Math.max(0, (c.hearts || 0) + (c.hearted ? 1 : -1));
    c.hearted_at = c.hearted ? Date.now() : null;
    syncActionRow(owner, c, li, opts);
    owner.call('/comments/heart', {
      method: 'POST',
      body: JSON.stringify({ id: c.id }),
    }).then(function (res) {
      if (res.status === 200 && res.body) {
        c.hearts = res.body.hearts;
        c.hearted = res.body.hearted;
        // The reader's own moment, kept on the record the views
        // are cut from; the store's own stamp replaces it on
        // the next read.
        c.hearted_at = c.hearted
          ? (c.hearted_at || Date.now()) : null;
        syncActionRow(owner, c, li, opts);
        if (owner.stream && !owner.rowStands(c)) {
          owner.evictFromView(li);
        }
      } else {
        c.hearts = prev.hearts;
        c.hearted = prev.hearted;
        c.hearted_at = prev.hearted_at;
        syncActionRow(owner, c, li, opts);
        owner.note.textContent = (res.body && res.body.error) ||
          'That heart did not land — try again in a moment.';
        owner.note.hidden = false;
      }
    }).catch(function () {
      c.hearts = prev.hearts;
      c.hearted = prev.hearted;
      c.hearted_at = prev.hearted_at;
      syncActionRow(owner, c, li, opts);
      owner.note.textContent =
        'The comments store could not be reached — ' +
        'try again in a moment.';
      owner.note.hidden = false;
    });
  }

  function toggleSave(owner, c, li, opts) {
    // The heart's discipline, for the bookmark: the press
    // paints at once, the store's answer reconciles, and a
    // call that does not land restores the row and says so.
    var prev = { saved: c.saved, saved_at: c.saved_at };
    c.saved = !c.saved;
    c.saved_at = c.saved ? Date.now() : null;
    syncActionRow(owner, c, li, opts);
    owner.call('/comments/save', {
      method: 'POST',
      body: JSON.stringify({ id: c.id }),
    }).then(function (res) {
      if (res.status === 200 && res.body) {
        c.saved = res.body.saved;
        c.saved_at = c.saved
          ? (c.saved_at || Date.now()) : null;
        syncActionRow(owner, c, li, opts);
        if (owner.stream && !owner.rowStands(c)) {
          owner.evictFromView(li);
        }
      } else {
        c.saved = prev.saved;
        c.saved_at = prev.saved_at;
        syncActionRow(owner, c, li, opts);
        owner.note.textContent = (res.body && res.body.error) ||
          'That save did not land — try again in a moment.';
        owner.note.hidden = false;
      }
    }).catch(function () {
      c.saved = prev.saved;
      c.saved_at = prev.saved_at;
      syncActionRow(owner, c, li, opts);
      owner.note.textContent =
        'The comments store could not be reached — ' +
        'try again in a moment.';
      owner.note.hidden = false;
    });
  }

  function pressHeart(owner, c, li, opts) {
    if (Auth.user) { toggleHeart(owner, c, li, opts); return; }
    Auth.verify().then(function (u) {
      if (u) { toggleHeart(owner, c, li, opts); return; }
      owner.armPendingAction('heart', c.id);
      raiseSignInBubble(owner, {
        label: 'Sign in to like this post',
        text: 'Sign in with Google to like this post — your ' +
          'like lands as soon as you are signed in.',
      });
    });
  }

  function pressSave(owner, c, li, opts) {
    if (Auth.user) { toggleSave(owner, c, li, opts); return; }
    Auth.verify().then(function (u) {
      if (u) { toggleSave(owner, c, li, opts); return; }
      owner.armPendingAction('save', c.id);
      raiseSignInBubble(owner, {
        label: 'Sign in to save this post',
        text: 'Sign in with Google to save this post — your ' +
          'save lands as soon as you are signed in.',
      });
    });
  }

  function syncActionRow(owner, c, li, opts) {
    if (!owner.stream) return;
    opts = opts || {};
    var main = li.querySelector('.jc-main');
    if (!main) return;
    var row = main.querySelector(':scope > .jc-actions');
    if (!row) {
      row = el('div', 'jc-actions');
      if (!opts.isReply) {
        var respond = el('button', 'jc-act jc-act-respond');
        respond.type = 'button';
        respond.innerHTML = RESPOND_SVG; // a fixed asset string
        respond.setAttribute('aria-label', 'Respond to this post');
        respond.addEventListener('click', function () {
          openReplyBox(owner, c, li, respond);
        });
        row.appendChild(respond);
      }
      var heart = el('button', 'jc-act jc-act-heart');
      heart.type = 'button';
      heart.addEventListener('click', function () {
        pressHeart(owner, c, li, opts);
      });
      row.appendChild(heart);
      var save = el('button', 'jc-act jc-act-save');
      save.type = 'button';
      save.addEventListener('click', function () {
        pressSave(owner, c, li, opts);
      });
      row.appendChild(save);
      var body = main.querySelector(':scope > .jc-body');
      if (body && body.nextSibling) {
        main.insertBefore(row, body.nextSibling);
      } else {
        main.appendChild(row);
      }
    }
    var heartBtn = row.querySelector('.jc-act-heart');
    if (heartBtn) {
      heartBtn.innerHTML = HEART_SVG; // a fixed asset string
      if (c.hearts > 0) {
        heartBtn.appendChild(document.createTextNode(String(c.hearts)));
      }
      heartBtn.classList.toggle('on', !!c.hearted);
      heartBtn.setAttribute('aria-pressed', c.hearted ? 'true' : 'false');
      heartBtn.setAttribute('aria-label', c.hearted
        ? 'You hearted this post — press to take it back'
        : 'Heart this post');
    }
    var saveBtn = row.querySelector('.jc-act-save');
    if (saveBtn) {
      saveBtn.innerHTML = SAVE_SVG; // a fixed asset string
      saveBtn.classList.toggle('on', !!c.saved);
      saveBtn.setAttribute('aria-pressed', c.saved ? 'true' : 'false');
      saveBtn.setAttribute('aria-label', c.saved
        ? 'You saved this post — press to unsave'
        : 'Save this post');
    }
    // The filter row's counts are read off these same flags:
    // a heart or a save that moves a count moves its chip in
    // the same paint as the icon's flip — the optimistic
    // paint, the store's answer, and a rollback all land
    // through here — never at the next re-read. (Johnny's
    // live audit, 2026-12-07: un-hearting left the Liked
    // chip reading 2 with the truth already at 1.)
    if (owner.paintFilterRow) owner.paintFilterRow();
  }

  // --- answering a post (2026-12-06) ------------------------------
  // Respond opens the answer box in place, under the post being
  // answered — the reader never leaves the conversation. One box
  // at a time. Cancel and Esc close it and hand the focus back
  // to the post's respond arrow: closing returns the reader to
  // exactly where they were, and the page never scrolls for it.
  var replyBox = null;

  function closeReplyBox(refocus) {
    if (!replyBox) return;
    var b = replyBox;
    replyBox = null;
    if (b.box.parentNode) b.box.parentNode.removeChild(b.box);
    if (refocus && b.btn && b.btn.focus) b.btn.focus();
  }

  function openReplyBox(owner, c, li, btn) {
    closeReplyBox(false);
    closePostMenu(false);
    closeEditBox(false);
    injectStyle();
    var main = li.querySelector('.jc-main');
    if (!main) return;
    var box = el('div', 'jc-replybox');
    var ta = el('textarea', 'jc-replyta');
    ta.setAttribute('rows', '1');
    ta.setAttribute('maxlength', '2000');
    ta.setAttribute('aria-label',
      'Your answer to the post by ' + c.name);
    ta.placeholder = 'Answer ' + c.name + '…';
    box.appendChild(ta);
    var row = el('div', 'jc-replyrow');
    var send = el('button', 'jc-postbtn', 'Post answer');
    send.type = 'button';
    var cancel = el('button', null, 'Cancel');
    cancel.type = 'button';
    row.appendChild(send);
    row.appendChild(cancel);
    box.appendChild(row);
    var replies = main.querySelector(':scope > .jc-replies');
    if (replies) main.insertBefore(box, replies);
    else main.appendChild(box);
    replyBox = { box: box, btn: btn };
    attachMentionPicker(owner, ta);
    ta.addEventListener('input', function () {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 140) + 'px';
    });
    ta.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' || ev.keyCode === 27) {
        ev.stopPropagation();
        closeReplyBox(true);
      }
    });
    cancel.addEventListener('click', function () {
      closeReplyBox(true);
    });
    send.addEventListener('click', function () {
      owner.postReply(ta, c);
    });
    ta.focus();
  }

  document.addEventListener('keydown', function (ev) {
    if ((ev.key === 'Escape' || ev.keyCode === 27) && replyBox) {
      closeReplyBox(true);
    }
  });

  // --- editing a post (2026-12-07, the next tier) ----------------
  // Edit opens the post's own words in a box where the words
  // stand — the answer box's shape, in place, the words
  // themselves set aside while the box stands. One box at a
  // time. Save sends the words to the Worker's author-only
  // edit path; the store stamps the edit's moment and every
  // read then carries it, so the head's quiet "· edited" is
  // the store's word, never the widget's guess. Cancel and
  // Esc close the box, the words stand again, and the focus
  // returns to the post's menu button: closing returns the
  // reader to exactly where they were.
  var editBox = null;

  function closeEditBox(refocus) {
    if (!editBox) return;
    var b = editBox;
    editBox = null;
    if (b.bodyEl) b.bodyEl.hidden = false;
    if (b.box.parentNode) b.box.parentNode.removeChild(b.box);
    if (refocus && b.btn && b.btn.focus) b.btn.focus();
  }

  function openEditBox(owner, c, li, btn) {
    closeEditBox(false);
    closeReplyBox(false);
    closePostMenu(false);
    injectStyle();
    var main = li.querySelector('.jc-main');
    if (!main) return;
    var bodyEl = main.querySelector(':scope > .jc-body');
    var box = el('div', 'jc-editbox');
    var ta = el('textarea', 'jc-editta');
    ta.setAttribute('rows', '3');
    ta.setAttribute('maxlength', '2000');
    ta.setAttribute('aria-label', 'Edit your post');
    ta.value = c.body || '';
    // The edit box is a composer too (2026-12-07): the picker
    // attaches to its field, and the field starts from the
    // post's standing mentions — seeded by the name snapshot
    // standing in the words, so a tag the writer leaves alone
    // is kept, and one they strike from the text is dropped,
    // by the same mentionIdsFor the composers send.
    attachMentionPicker(owner, ta);
    (c.mentions || []).forEach(function (m) {
      if (m && m.id != null && m.name_snapshot) {
        ta._mentions[m.id] = m.name_snapshot;
      }
    });
    box.appendChild(ta);
    var row = el('div', 'jc-editrow');
    var save = el('button', 'jc-postbtn', 'Save changes');
    save.type = 'button';
    var cancel = el('button', null, 'Cancel');
    cancel.type = 'button';
    row.appendChild(save);
    row.appendChild(cancel);
    box.appendChild(row);
    if (bodyEl) {
      bodyEl.hidden = true;
      main.insertBefore(box, bodyEl.nextSibling);
    } else {
      main.appendChild(box);
    }
    editBox = { box: box, btn: btn, bodyEl: bodyEl };
    var grow = function () {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 220) + 'px';
    };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' || ev.keyCode === 27) {
        ev.stopPropagation();
        closeEditBox(true);
      }
    });
    cancel.addEventListener('click', function () {
      closeEditBox(true);
    });
    save.addEventListener('click', function () {
      var text = ta.value.trim();
      if (!text) {
        owner.note.textContent =
          'A post cannot be emptied — write the new words, ' +
          'or delete the post instead.';
        owner.note.hidden = false;
        return;
      }
      if (text === (c.body || '')) { closeEditBox(true); return; }
      save.disabled = true;
      owner.call('/comments/edit', {
        method: 'POST',
        body: JSON.stringify({
          id: c.id, body: text,
          mentions: mentionIdsFor(ta),
        }),
      }).then(function (res) {
        save.disabled = false;
        if (res.status === 200 && res.body) {
          c.body = res.body.body;
          c.edited_at = res.body.edited_at;
          closeEditBox(false);
          owner.loadComments();
        } else {
          owner.note.textContent = (res.body && res.body.error) ||
            'That edit did not save — try again in a moment.';
          owner.note.hidden = false;
        }
      }).catch(function () {
        save.disabled = false;
        owner.note.textContent =
          'The comments store could not be reached — ' +
          'try again in a moment.';
        owner.note.hidden = false;
      });
    });
    grow();
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  document.addEventListener('keydown', function (ev) {
    if ((ev.key === 'Escape' || ev.keyCode === 27) && editBox) {
      closeEditBox(true);
    }
  });

  document.addEventListener('pointerdown', function (ev) {
    if (postMenu && !postMenu.pop.contains(ev.target) &&
        !postMenu.btn.contains(ev.target)) {
      closePostMenu(false);
    }
  });
  document.addEventListener('keydown', function (ev) {
    if ((ev.key === 'Escape' || ev.keyCode === 27) && postMenu) {
      closePostMenu(true);
    }
  });
  window.addEventListener('scroll', function () {
    if (postMenu) closePostMenu(false);
  }, true);
  window.addEventListener('resize', function () {
    if (postMenu) closePostMenu(false);
  });

  // ONE tag set for the whole square (2026-12-04; the rendering
  // of it changed 2026-12-06): the stream's tags — the Worker's
  // TAGS, in its order. They are no longer rendered as a row
  // anywhere: a tag reaches a post only through the composer's
  // one recognised suggestion, offered and accepted out loud —
  // never through the lens or filter the reader happens to be
  // reading under (the filing fix, 2026-12-07) — and it shows
  // on the post itself. No choice is ever required, and none
  // is ever displayed as a wall of chips again.
  var STREAM_TAGS = ['Finance', 'Health', 'Sustainability',
    'Cooking', "View the World", 'Message Board'];
  var TAG_THREADS = {
    'Finance': 'board/finance',
    'Health': 'board/health',
    'Sustainability': 'board/sustainability',
    'Cooking': 'board/cooking',
    "View the World": 'board/johnnys-view',
    'Message Board': 'board/general',
  };

  // --- the board's topics, and the row that never grows -------
  // (2026-12-09, the scaling ruling): the topic row is capped
  // at TOPIC_CAP seats beside All, forever. A topic is in the
  // universe when it is one of the board's settled cuts
  // (General · Finance · Cooking · View the World — the row
  // Johnny approved) or when the record itself holds a thread
  // under its tag (a Health thread arriving makes Health a
  // topic the day it lands, with no code change). Seats are
  // earned by life: the topics with the most conversation in
  // the recent window — the trailing thirty days ending at
  // the newest post in the record, so the window is the
  // board's own, never the calendar's accident — ranked
  // pinned first (View the World is a signature section and
  // keeps its seat regardless), then window activity, then
  // all-time threads, then this list's order. A topic that
  // loses its seat is never gone: it stands in the More menu,
  // one tap further, with its count, and the More menu's
  // search finds any topic and any post by its words.
  var TOPIC_CAP = 4;
  var BOARD_TOPICS = [
    { view: 'general', tag: 'Message Board', label: 'General',
      settled: true },
    { view: 'finance', tag: 'Finance', label: 'Finance',
      settled: true },
    { view: 'health', tag: 'Health', label: 'Health' },
    { view: 'sustainability', tag: 'Sustainability',
      label: 'Sustainability' },
    { view: 'cooking', tag: 'Cooking', label: 'Cooking',
      settled: true },
    { view: 'vtw', tag: 'View the World',
      label: 'View the World', settled: true, pinned: true },
  ];
  var TOPIC_BY_VIEW = {};
  BOARD_TOPICS.forEach(function (t) { TOPIC_BY_VIEW[t.view] = t; });

  // The mock's clock for the board (2026-12-09): a post says
  // how long ago it was, in the shortest true words — 'now',
  // '12m', '3h' — and beyond a day it names the day ('Dec 7',
  // with the year when it is not this one). The exact moment
  // stays in the head's hover title, as it always has.
  function relWhen(ts) {
    var diff = Date.now() - ts;
    if (diff < 45 * 1000) return 'now';
    if (diff < 60 * 60 * 1000) {
      return Math.max(1, Math.floor(diff / 60000)) + 'm';
    }
    if (diff < 24 * 60 * 60 * 1000) {
      return Math.floor(diff / 3600000) + 'h';
    }
    var d = new Date(ts), now = new Date();
    var s = d.toLocaleDateString(undefined,
      { month: 'short', day: 'numeric' });
    if (d.getFullYear() !== now.getFullYear()) {
      s += ', ' + d.getFullYear();
    }
    return s;
  }

  // A row's moment, read the way the record writes it:
  // epoch milliseconds as a number (the store's own form),
  // or a date string a source may carry instead. A moment
  // that cannot be read counts as the epoch, never as now.
  function tsOf(c) {
    var t = c && c.created_at;
    var n = typeof t === 'number' ? t : Date.parse(t);
    return isNaN(n) ? 0 : n;
  }

  // --- recognising a post's page from its own words -------------
  // (2026-12-06) Transparent signals only: each page's rule is a
  // list of words and phrases that mean that page on this site —
  // strong signals (a phrase that names the topic outright) count
  // two, plain words one, each distinct signal once, plus a
  // $TICKER for Finance. An offer is made only on a clear win:
  // at least three points AND strictly ahead of every other page
  // (a tie offers neither). 'Message Board' has no rule — it is
  // where a post stands when nothing is recognised, never an
  // offer. No service, no model, nothing leaves the page.
  function sugRe(signal) {
    return new RegExp('\\b' + signal.replace(
      /[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b');
  }
  var SUGGEST_RULES = [
    { tag: 'Finance',
      strong: ['bitcoin', 's&p 500', 'nasdaq', 'stock market',
        'interest rate', 'interest rates', 'federal reserve'],
      words: ['stock', 'stocks', 'shares', 'invest', 'investing',
        'investment', 'investor', 'dividend', 'dividends',
        'earnings', 'portfolio', 'market', 'etf', 'bond', 'bonds',
        'yield', 'trading', 'ticker', '401k', 'ira', 'crypto',
        'btc', 'bull', 'bear', 'price', 'prices'] },
    { tag: 'Health',
      strong: ['mental health', 'cold plunge', 'blood pressure',
        'weight loss'],
      words: ['health', 'healthy', 'workout', 'workouts',
        'exercise', 'gym', 'run', 'running', 'sleep', 'sleeping',
        'protein', 'diet', 'doctor', 'vitamin', 'vitamins',
        'sauna', 'fasting', 'cardio', 'muscle', 'muscles',
        'steps', 'walk', 'walks', 'walking', 'yoga', 'meditation',
        'sore', 'recovery'] },
    { tag: 'Sustainability',
      strong: ['solar panel', 'solar panels', 'climate change',
        'carbon emissions', 'electric vehicle', 'wind farm'],
      words: ['climate', 'carbon', 'emissions', 'solar',
        'renewable', 'renewables', 'recycle', 'recycling',
        'environment', 'sustainable', 'sustainability',
        'pollution', 'compost', 'trees', 'forest', 'energy',
        'grid', 'battery', 'drought', 'flood'] },
    { tag: 'Cooking',
      strong: ['recipe', 'recipes', 'ingredients', 'grocery list'],
      words: ['cook', 'cooking', 'cooked', 'bake', 'baking',
        'baked', 'oven', 'skillet', 'sauce', 'dinner', 'lunch',
        'breakfast', 'meal', 'meals', 'kitchen', 'flour',
        'butter', 'garlic', 'chicken', 'soup', 'salad', 'bread',
        'pasta', 'groceries', 'grocery', 'pantry', 'delicious',
        'taste', 'tastes', 'tomatoes', 'seasoning'] },
    { tag: "View the World",
      strong: ['quote', 'quotes', 'photograph'],
      words: ['photo', 'picture', 'painting', 'sunset', 'stars',
        'galaxy', 'universe', 'cosmos', 'animal', 'animals',
        'bridge', 'architecture', 'sci-fi', 'poem', 'sky'] },
  ].map(function (r) {
    return { tag: r.tag,
      strong: r.strong.map(sugRe), words: r.words.map(sugRe) };
  });
  var TICKER_RE = /\$[a-z]{1,5}\b/;

  function suggestTag(text) {
    var t = String(text || '').toLowerCase();
    if (t.trim().length < 8) return '';
    var best = '', bestScore = 0, secondScore = 0;
    SUGGEST_RULES.forEach(function (r) {
      var s = 0;
      r.strong.forEach(function (re) { if (re.test(t)) s += 2; });
      r.words.forEach(function (re) { if (re.test(t)) s += 1; });
      if (r.tag === 'Finance' && TICKER_RE.test(t)) s += 2;
      if (s > bestScore) { secondScore = bestScore; bestScore = s; best = r.tag; }
      else if (s > secondScore) { secondScore = s; }
    });
    return (bestScore >= 3 && bestScore > secondScore) ? best : '';
  }

  // A dismissed suggestion stays dismissed for the same draft:
  // the draft is the same while the words the reader dismissed
  // still stand at its head — clear the box, and it is a new
  // draft that may be offered to again.
  function sameDraft(dismissed, current) {
    var a = String(dismissed || '').trim();
    var b = String(current || '').trim();
    if (!a || !b) return false;
    if (a === b) return true;
    var headA = a.slice(0, Math.min(80, a.length));
    var headB = b.slice(0, Math.min(80, b.length));
    return b.indexOf(headA) !== -1 || a.indexOf(headB) !== -1;
  }

  function Widget(root) {
    this.root = root;
    this.thread = root.getAttribute('data-thread') || '';
    this.stream = root.getAttribute('data-stream') === 'all';
    this.tag = '';
    this.postTag = 'Message Board';
    this.postThread = 'board/general';
    this._refreshing = false;
    this._pendingPost = false;
    this._pendingAction = null;
    this._bubbleArmed = false;
    // The square's bookkeeping: the ids on screen (so an arriving
    // post is known to be new), whether the list has painted yet,
    // and how many arrivals wait on the pill. The live poll keeps
    // its own: the signature of the last unfiltered record read,
    // whether a read is in flight, and whether a change is being
    // held for an interaction to end.
    this._knownIds = null;
    this._everIds = null;
    this._listKey = null;
    this._firstRender = true;
    this._pendingNew = 0;
    this._pollKey = null;
    this._pollBusy = false;
    this._liveHeld = false;
    // The composer's suggestion (stream only): the tag currently
    // offered, the tag accepted for this draft, and the words of
    // a draft whose offer was dismissed — a dismissal holds for
    // that draft and no longer (see watchSuggest).
    this._sugOffered = null;
    this._sugAccepted = null;
    this._sugDismissedText = null;
    this.suggest = null;
    this.lens = null;
    this.tickLens = null;
    // The reader's own views (stream only): which of All /
    // Saved / Liked stands, the last full record read (the views
    // are cut from it — there is no second read and no second
    // store), and the scroll the reader left All at, so coming
    // back lands exactly where they were.
    this.view = 'all';
    this.views = null;
    this.viewEmpty = null;
    // The board redesign's standing state (2026-12-09): the
    // standing search's words, the seat set the row last
    // painted (the row rebuilds only when the seats move),
    // which of the row's menus stands open, and — on the
    // homepage — the section line the page asked this
    // surface to keep (data-line names its element).
    this.searchQuery = '';
    this._seatsKey = '';
    this._openMenu = null;
    this.lineEl = null;
    if (this.stream) {
      var lid = root.getAttribute('data-line');
      if (lid) this.lineEl = document.getElementById(lid);
    }
    this._allComments = null;
    this._viewScrollY = null;
    // The filter row's standing state (stream only): ONE
    // view — all, general, vtw, liked, saved, or commented
    // (Johnny's ruling, 2026-12-07, latest: one at a time) —
    // and the sort (newest, or most active). this.view above
    // stays as the mirror the older paths read: liked /
    // saved when that view stands, all otherwise.
    this.fView = 'all';
    this.fSort = 'new';
    // The ticker lens (stream only, 2026-12-07): the one stock
    // whose conversation the square is narrowed to, set by
    // pressing a post's ticker chip; null when no lens stands.
    this.tickerFilter = null;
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
      // The lens is a reading lens only — it never reaches
      // the composer. A post made on the board files on the
      // board itself (the standing postTag/postThread above),
      // whatever lens the reader landed under: a post's
      // category comes from where it is genuinely composed,
      // never from the view it was composed under (the
      // filing fix, 2026-12-07).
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
    // A heart or save pressed while signed out rides the same
    // round trip, stashed beside the pending post: it completes
    // when the sign-in settles, and goes stale on the same clock.
    try {
      var pact = window.sessionStorage.getItem(
        'jbo-pending-action:__stream');
      if (pact) {
        var parsed = JSON.parse(pact);
        if (parsed && parsed.kind && parsed.id != null &&
            Date.now() - (+parsed.ts) < 30 * 60 * 1000) {
          this._pendingAction = { kind: parsed.kind, id: parsed.id };
        }
      }
    } catch (e) { /* storage unavailable: no carried intent */ }
    this.render();
    var self = this;
    // The compose box follows the shared Auth state: it paints
    // once that state settles and repaints whenever it changes —
    // a sign-in or sign-out finished at the header chip settles
    // here too, and the thread's comments reload with it.
    Auth.on(function () {
      self.renderViewSwitch();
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
        self._pendingAction = null;
        self.clearPendingAction();
      }
      // A heart or save armed before the sign-in lands now.
      if (Auth.user && self._pendingAction) {
        self.completePendingAction();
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
      if (Auth.user && this._pendingAction) {
        this.completePendingAction();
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
      // keep alive instead — presence first, then the live poll.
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
        self.renderViewSwitch();
        self.renderCompose();
        self.loadComments();
      });
  };

  // One signature for a stream payload: every post's place, its
  // heart count, and this reader's own hearted/saved flags — and
  // the reader's rights on the post (mine, canDelete), because
  // the paint spends them: the menu's Edit and Delete stand on
  // those flags alone. A settle that changes only the rights —
  // the session landing after an anonymous first paint — must
  // move the signature, or the menu keeps the anonymous shape
  // for the whole visit (the missing-Delete defect, 2026-12-10).
  // loadComments paints by it; the live poll detects by it — a
  // change anywhere in the square moves it, not only a new post
  // at the top. The tap moments themselves stay out of it: they
  // are this reader's own bookkeeping (the views sort by the
  // records, not by this string), and a stamp that differs
  // between the hand and the store would repaint the square
  // under the reader's own press.
  // A short fingerprint of a post's words, for the stream
  // key: the key must cover everything the paint shows, or a
  // change it cannot see — an edit, above all — never repaints.
  function bodyHash(body) {
    var s = String(body || '');
    var h = 5381;
    for (var i = 0; i < s.length; i++) {
      h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    }
    return s.length + '.' + h;
  }

  Widget.prototype.streamKey = function (comments) {
    return comments.map(function (c) {
      return c.id + ':' + (c.board_parent || 0) + ':' +
        (c.hearts || 0) + (c.hearted ? '!' : '') +
        (c.saved ? 'v' : '') + (c.mine ? 'o' : '') +
        (c.canDelete ? 'x' : '') + ':' + (c.edited_at || 0) +
        ':' + bodyHash(c.body) +
        // A tag landing — a new post naming this reader, an
        // edit adding one, the reader's own seen state moving
        // — changes the paint (the Mentions count, the view),
        // so it is part of what a read is diffed by.
        (c.mentioned_at ? (c.mention_seen ? 'ms' : 'mu') : '') +
        ':' + ((c.mentions && c.mentions.length) || 0);
    }).join(',');
  };

  Widget.prototype.loadComments = function (done) {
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
        var key = self.streamKey(comments);
        if (key !== self._listKey) {
          self._listKey = key;
          self._allComments = comments;
          self.paintStream();
        }
        // The unfiltered read IS the whole square: presence is
        // computed from it. A lens read never shrinks presence.
        if (!self.tag) {
          self.renderPresence(comments);
          // The poll's baseline moves with any unfiltered read,
          // so a change this read already carries is not
          // detected a second time.
          self._pollKey = key;
        }
        // A tag that lands while the reader stands in Mentions
        // is being looked at: it is read by the standing there.
        if (self.fView === 'mentions') self.markMentionsSeen();
        // A copied link's landing (2026-12-07): once, on the
        // first read, stand the reader at the post the link
        // names. Later reads never pull them back to it.
        if (!self._linkedLanded) {
          self._linkedLanded = true;
          self.landOnLinkedPost();
        }
        if (done) done();
      }).catch(function () {
        /* keep what is on screen */
        if (done) done();
      });
      return;
    }
    if (!this.thread) { if (done) done(); return; }
    this.call('/comments?thread=' + encodeURIComponent(this.thread))
      .then(function (res) {
        self.renderList(res.body.comments || [], false);
        if (done) done();
      }).catch(function () {
        /* keep what is on screen */
        if (done) done();
      });
  };

  // --- presence --------------------------------------------------
  // The standing line does not survive (2026-12-06): "X posted
  // Nh ago · N posts · N voices here" restated the post standing
  // directly under it. What remains visible is the empty
  // square's invitation — with no post below, there is nothing
  // for it to repeat.
  Widget.prototype.renderPresence = function (comments) {
    if (!this.presence) return;
    this.presence.textContent = '';
    if (!comments.length) {
      this.presence.appendChild(el('span', null,
        'No posts yet — yours could be the first voice here.'));
      this.presence.hidden = false;
      return;
    }
    this.presence.hidden = true;
  };

  Widget.prototype.loadPresence = function () {
    var self = this;
    this.call('/stream').then(function (res) {
      var comments = res.body.comments || [];
      // The boot read is the poll's baseline: what the square
      // holds now is where "changed" starts from.
      self._pollKey = self.streamKey(comments);
      self.renderPresence(comments);
    }).catch(function () { /* presence waits for a read that lands */ });
  };

  // --- the live poll ----------------------------------------------
  // A visible tab re-reads the square every five seconds, and
  // the read is diffed whole — every post's place, its heart
  // count, this reader's own flags — so anything that moves out
  // there moves here within seconds: a post, an answer, another
  // reader's heart, a post leaving the square. New posts merge
  // live, marked, when the reader is at the square; when they
  // have scrolled into the stream the arrivals wait on the pill
  // instead — the page never moves under a reader. A change of
  // counts alone, or a post leaving, repaints in place with the
  // reader's scroll kept. A hidden tab polls nothing; coming
  // back to it reads at once.
  Widget.prototype.startPoll = function () {
    var self = this;
    window.setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      self.pollTick();
    }, 5000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') self.pollTick();
    });
  };

  // An interaction the poll must not paint under: words being
  // written anywhere in the board (the composer, an answer
  // box), a post's open menu, a member card or a cashtag
  // bubble standing open, or the sign-in bubble. A repaint retires the menu and the
  // answer box by construction and rebuilds the posts under
  // the card, so a change that arrives mid-interaction is
  // held, never dropped: _liveHeld stands, and the next tick
  // offers the change again once the reader's hands are free.
  Widget.prototype.interactionBusy = function () {
    if (memberScrim || bubbleScrim || cashtagScrim || postMenu ||
        replyBox || editBox) {
      return true;
    }
    var ae = document.activeElement;
    return !!(ae && this.root.contains(ae) &&
      (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT'));
  };

  Widget.prototype.pollTick = function () {
    var self = this;
    if (this._pollBusy) return;
    this._pollBusy = true;
    this.call('/stream').then(function (res) {
      self._pollBusy = false;
      var comments = res.body.comments || [];
      self.renderPresence(comments);
      var key = self.streamKey(comments);
      if (self._pollKey == null) { self._pollKey = key; return; }
      if (key === self._pollKey && !self._liveHeld) return;
      if (self.interactionBusy()) { self._liveHeld = true; return; }
      self._liveHeld = false;
      self._pollKey = key;
      if (self.filtersActive()) {
        self.loadComments(); // the cut re-cuts itself, quietly
        return;
      }
      // Arrivals that belong to the reader's current lens.
      var fresh = comments.filter(function (c) {
        return !(self._knownIds || {})[c.id] &&
          (!self.tag || c.tag === self.tag);
      });
      if (fresh.length) {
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
        return;
      }
      // No arrivals: counts moved, or a post left the square.
      // Repaint in place, and put the reader's scroll back
      // where the paint found it.
      var y = window.scrollY;
      self.loadComments(function () {
        if (window.scrollY !== y) window.scrollTo(0, y);
      });
    }).catch(function () {
      self._pollBusy = false;
      /* the next tick reads again */
    });
  };

  Widget.prototype.render = function () {
    injectStyle();
    this.root.textContent = '';
    this.list = el('ul', 'jc-list');
    this.note = el('p', 'jc-note');
    this.note.hidden = true;
    this.compose = el('div', 'jc-compose');
    if (this.stream) {
      // The global square (2026-12-06 shape): the composer is
      // the front door; under it, at most one slim line naming a
      // landed lens; then the stream itself — real posts, real
      // names — is the invitation. (2026-12-07, later: Johnny's
      // filter row stands under the composer after all — the
      // square had outgrown one stream with no way to cut it;
      // the row below is that ruling's, in the lens line's own
      // pill language, and the stream stays the front door.)
      this.root.classList.add('jc-stream');
      // The filter row (2026-12-07): one row of the board's
      // own pills and a sort. The six cuts are ONE set —
      // All · General · View the World · Liked · Saved ·
      // Commented on — exactly one standing at a time
      // (Johnny's ruling, later the same day, after using
      // the two-family row: "it should always just be one
      // at a time"). The three yours cuts stand for
      // signed-in readers alone — their wrapper hides whole
      // when signed out — and the sort (Newest · Most
      // active) stands apart at the row's end.
      // The one control row (2026-12-09, the approved mock):
      // the topic strip — All plus the seated topics, never
      // more, however many topics the board grows — then,
      // only when topics outnumber the seats, More (the full
      // list, each topic with its count, and the search that
      // reaches any topic and any post by its words); then
      // Yours, one button for the four personal cuts, wearing
      // the mentions count while anything is unseen; then the
      // sort. No counts ride the row itself: they live in the
      // menus, where a reader goes looking for them.
      this.views = el('div', 'jc-views');
      var wself = this;
      var topicsEl = el('div', 'jc-topics');
      this.topicsEl = topicsEl;
      var allBtn = el('button', null, 'All');
      allBtn.type = 'button';
      allBtn.setAttribute('data-view', 'all');
      allBtn.setAttribute('data-label', 'All');
      allBtn.setAttribute('aria-pressed', 'true');
      allBtn.addEventListener('click', function () {
        wself.setFilterView('all');
      });
      topicsEl.appendChild(allBtn);
      this.topicBtns = { all: allBtn };
      this.views.appendChild(topicsEl);
      // A row menu in the board's one menu language: a quiet
      // button wearing the standing choice's name, a glass
      // panel, a check on the standing row.
      function menuWrap(btnText) {
        var wrap = el('div', 'jc-mwrap');
        var btn = el('button', 'jc-menubtn');
        btn.type = 'button';
        var lab = el('span', null, btnText);
        btn.appendChild(lab);
        var chev = el('span', 'jc-chev', '▾');
        chev.setAttribute('aria-hidden', 'true');
        btn.appendChild(chev);
        var menu = el('div', 'jc-menu');
        menu.hidden = true;
        wrap.appendChild(btn);
        wrap.appendChild(menu);
        return { wrap: wrap, btn: btn, lab: lab, menu: menu };
      }
      function menuItem(menu, view, label) {
        var it = el('button');
        it.type = 'button';
        it.setAttribute('data-view', view);
        it.setAttribute('data-label', label);
        var chk = el('span', 'jc-check', '');
        it.appendChild(chk);
        it.appendChild(document.createTextNode(label));
        it.addEventListener('click', function () {
          wself.setFilterView(view);
          wself.closeMenus(true);
        });
        menu.appendChild(it);
        return { btn: it, chk: chk };
      }
      // More — built now, shown only when topics outnumber
      // the seats (paintFilterRow settles it; at today's
      // count it never renders).
      var mm = menuWrap('More');
      mm.menu.classList.add('jc-moremenu');
      mm.btn.setAttribute('aria-haspopup', 'true');
      mm.btn.setAttribute('aria-expanded', 'false');
      mm.btn.addEventListener('click', function () {
        wself.toggleMenu('more');
      });
      var searchIn = document.createElement('input');
      searchIn.className = 'jc-search';
      searchIn.type = 'search';
      searchIn.placeholder = 'Search posts…';
      searchIn.setAttribute('aria-label', 'Search posts');
      searchIn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          wself.setSearchView(searchIn.value);
          wself.closeMenus(true);
        }
        e.stopPropagation();
      });
      searchIn.addEventListener('click', function (e) {
        e.stopPropagation();
      });
      mm.menu.appendChild(searchIn);
      var searchGo = el('button');
      searchGo.type = 'button';
      var sgChk = el('span', 'jc-check', '');
      searchGo.appendChild(sgChk);
      searchGo.appendChild(
        document.createTextNode('Posts matching'));
      searchGo.addEventListener('click', function () {
        wself.setSearchView(searchIn.value);
        wself.closeMenus(true);
      });
      mm.menu.appendChild(searchGo);
      this.moreSearch = searchIn;
      this.moreSearchChk = sgChk;
      var moreList = el('div');
      mm.menu.appendChild(moreList);
      this.moreList = moreList;
      this.moreWrap = mm.wrap;
      this.moreBtn = mm.btn;
      this.moreLab = mm.lab;
      this.moreMenu = mm.menu;
      this.moreItems = {};
      this.views.appendChild(mm.wrap);
      // Yours — the personal cuts behind one button that
      // takes the standing cut's name (the Finance-bar
      // pattern), with the unseen-mentions count riding it.
      var ym = menuWrap('Yours');
      ym.btn.setAttribute('aria-haspopup', 'true');
      ym.btn.setAttribute('aria-expanded', 'false');
      ym.btn.addEventListener('click', function () {
        wself.toggleMenu('yours');
      });
      var yBadge = el('span', 'jc-badge', '');
      yBadge.hidden = true;
      ym.btn.appendChild(yBadge);
      this.yoursBadge = yBadge;
      this.yoursItems = {};
      [['liked', 'Liked'], ['saved', 'Saved'],
       ['commented', 'Commented on']].forEach(function (pair) {
        wself.yoursItems[pair[0]] =
          menuItem(ym.menu, pair[0], pair[1]);
      });
      var menIt = menuItem(ym.menu, 'mentions', 'Mentions');
      var menBadge = el('span', 'jc-mbadge', '');
      menBadge.hidden = true;
      menIt.btn.appendChild(menBadge);
      this.yoursItems.mentions = menIt;
      this.mentionsBadge = menBadge;
      var ySep = el('div', 'jc-sep');
      ySep.setAttribute('aria-hidden', 'true');
      ym.menu.appendChild(ySep);
      this.yoursItems.all = menuItem(ym.menu, 'all', 'All');
      this.yoursWrap = ym.wrap;
      this.yoursBtn = ym.btn;
      this.yoursLab = ym.lab;
      this.yoursMenu = ym.menu;
      this.views.appendChild(ym.wrap);
      // The sort — one quiet button, two rows.
      var sm = menuWrap('Newest');
      sm.btn.setAttribute('aria-haspopup', 'true');
      sm.btn.setAttribute('aria-expanded', 'false');
      sm.btn.addEventListener('click', function () {
        wself.toggleMenu('sort');
      });
      function sortItem(view, label) {
        var it = el('button');
        it.type = 'button';
        it.setAttribute('data-sort', view);
        var chk = el('span', 'jc-check', '');
        it.appendChild(chk);
        it.appendChild(document.createTextNode(label));
        it.addEventListener('click', function () {
          wself.setSort(view);
          wself.closeMenus(true);
        });
        sm.menu.appendChild(it);
        return { btn: it, chk: chk };
      }
      this.sortItems = {
        new: sortItem('new', 'Newest'),
        active: sortItem('active', 'Most active'),
      };
      this.sortWrap = sm.wrap;
      this.sortBtn = sm.btn;
      this.sortLab = sm.lab;
      this.sortMenu = sm.menu;
      this.views.appendChild(sm.wrap);
      // One menu open at a time; a press anywhere else, or
      // Escape, closes it — Escape hands focus back to the
      // button that opened it.
      this._menuDoc = function (e) {
        if (!wself._openMenu) return;
        if (wself.views.contains(e.target)) return;
        wself.closeMenus(false);
      };
      document.addEventListener('pointerdown', this._menuDoc);
      this._menuKey = function (e) {
        if (e.key === 'Escape' && wself._openMenu) {
          // Capture phase, and the event goes no further:
          // the page's own Escape handlers (the nav's, above
          // all) would otherwise move the focus this close
          // just restored. With no menu open the event is
          // not this handler's business and passes untouched.
          e.stopPropagation();
          wself.closeMenus(true);
        }
      };
      document.addEventListener('keydown', this._menuKey, true);
      this.views.hidden = true; // renderViewSwitch settles it
      this.viewEmpty = el('div', 'jc-viewempty');
      this.viewEmpty.hidden = true;
      this.viewLine = el('div', 'jc-viewline');
      this.viewLine.hidden = true;
      this.lens = el('div', 'jc-lens');
      this.renderLens();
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
      window.addEventListener('hashchange', function () {
        self.landOnLinkedPost();
      });
      this.root.appendChild(this.compose);
      this.root.appendChild(this.views);
      this.root.appendChild(this.lens);
      this.tickLens = el('div', 'jc-lens');
      this.renderTickerLens();
      this.root.appendChild(this.tickLens);
      this.root.appendChild(this.presence);
      this.root.appendChild(this.newPill);
      this.root.appendChild(this.note);
      this.root.appendChild(this.viewEmpty);
      this.root.appendChild(this.viewLine);
      this.root.appendChild(this.list);
      this.renderViewSwitch();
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

  // The landed lens, named once (2026-12-06): a reader who
  // arrived under ?tag= is reading one page's posts, and the
  // board says so on one slim line with its own way back —
  // "Showing Finance posts · Show everything". There is no
  // other filter control; the unfiltered board shows no line at
  // all. The lens governs reading alone; the composer never
  // took its tag, so clearing it changes nothing about posting.
  Widget.prototype.renderLens = function () {
    if (!this.lens) return;
    var self = this;
    this.lens.textContent = '';
    if (!this.tag) { this.lens.hidden = true; return; }
    var text = el('span');
    text.appendChild(document.createTextNode('Showing '));
    text.appendChild(el('b', null, this.tag));
    text.appendChild(document.createTextNode(' posts'));
    this.lens.appendChild(text);
    var all = el('button', null, 'Show everything');
    all.type = 'button';
    all.addEventListener('click', function () {
      self.tag = '';
      self.renderLens();
      self.loadComments();
    });
    this.lens.appendChild(all);
    this.lens.hidden = false;
  };

  // --- the filter row ------------------------------------------
  // The community square's one row (2026-12-07, Johnny's GO on
  // the proposed design; single-select by his ruling later the
  // same day, after he used the two-family row: "I'm using
  // All and Saved at the same time — it should always just be
  // one at a time"). ONE set of cuts over the one record
  // loadComments keeps (_allComments) — no second read, no
  // second store — and a sort. All is the whole square.
  // General is the board's own posts (the rows the store tags
  // 'Message Board'); View the World is the rows tagged 'View
  // the World' — comments on its pictures and quotes, the
  // same tag the store derives from each row's thread. Liked
  // and Saved are the reader's own flagged posts, and
  // Commented on the threads this reader has replied in —
  // a thread stands here only when one of the reader's own
  // answers stands in it; a thread the reader merely opened
  // with a post of their own does not (Johnny's ruling,
  // 2026-12-07, later the same day: the view means threads
  // replied in, not threads spoken in). It is read off the
  // rows' own mine flags on their answer rows, which the
  // store computes for the requesting reader alone.
  // Exactly one cut stands:
  // tapping a chip makes it the view and releases any other,
  // and tapping the standing chip leaves it standing — there
  // is no combined state, and no cleared state to fall into.
  // The three yours cuts stand for a signed-in reader alone:
  // signed out, the row offers All · General · View the World
  // and the sort, and no yours cut stands. Nothing here makes
  // public anything that was not: the yours cuts and their
  // counts are this reader's own flags; the other counts
  // count the square's threads.
  // The ticker lens, named once (2026-12-07): while a stock's
  // chip stands pressed, the square shows that stock's
  // conversation alone, and this slim line — the tag lens line's
  // own form — says so: "Showing NVDA · NVIDIA only" with its
  // own door back, Show all. Pressing the standing ticker chip
  // again clears it too. The lens governs reading alone; it
  // never reaches the composer and never files a post anywhere.
  Widget.prototype.renderTickerLens = function () {
    if (!this.tickLens) return;
    var self = this;
    this.tickLens.textContent = '';
    var t = this.tickerFilter;
    if (!t) { this.tickLens.hidden = true; return; }
    var text = el('span');
    text.appendChild(document.createTextNode('Showing '));
    var b = el('b', null, t);
    b.setAttribute('data-ticklens', t);
    if (tickerNames && tickerNames[t]) {
      b.textContent = t + ' \u00b7 ' + tickerNames[t];
    }
    text.appendChild(b);
    text.appendChild(document.createTextNode(' only'));
    this.tickLens.appendChild(text);
    var all = el('button', null, 'Show all');
    all.type = 'button';
    all.addEventListener('click', function () {
      self.setTickerFilter(null);
    });
    this.tickLens.appendChild(all);
    this.tickLens.hidden = false;
  };

  // The one tap the ticker chips know: a chip makes its stock
  // the lens and releases any other; pressing the standing
  // stock's chip (or Show all) clears the lens and restores the
  // scroll the reader left the plain square at — the filter
  // row's own discipline, through applyFilters.
  Widget.prototype.setTickerFilter = function (t) {
    if (!this.stream) return;
    var next = (t && t !== this.tickerFilter) ? t : null;
    if (next === this.tickerFilter) {
      this.renderTickerLens();
      return;
    }
    if (!this.filtersActive()) {
      this._viewScrollY = window.scrollY;
    }
    this.tickerFilter = next;
    this.renderTickerLens();
    this.applyFilters();
  };

  Widget.prototype.renderViewSwitch = function () {
    if (!this.views) return;
    var signed = !!Auth.user;
    if (!signed && (this.fView === 'liked' ||
        this.fView === 'saved' ||
        this.fView === 'commented' ||
        this.fView === 'mentions')) {
      // A sign-out ends a yours view where it stands; the
      // repaint keeps the board from holding a cut whose
      // owner is gone.
      this.fView = 'all';
      this._syncViewMirror();
      if (this._allComments) this.paintStream();
    }
    this.views.hidden = false;
    if (this.yoursWrap) this.yoursWrap.hidden = !signed;
    this.paintFilterRow();
  };

  // The row's pressed states and menu counts, read off the
  // record the board holds (2026-12-09, the approved mock's
  // row): the topic strip carries no counts at all — counts
  // live in the More menu, one per overflow topic, counting
  // threads (the conversations that would stand); the one
  // number on the row is the unseen-mentions count, riding
  // the Yours button. Exactly one view stands at a time —
  // a pressed pill, a named Yours or More button, or the
  // search's check — the row is the reader's answer to
  // "which view am I in?" at all times.
  Widget.prototype.paintFilterRow = function () {
    if (!this.stream || !this.views) return;
    // Before the first read lands there is nothing to count:
    // every count reads as zero, the settled topics hold the
    // seats in their standing order, and no number is
    // invented (the row's old discipline, kept).
    var counts = this.filterCounts() || { all: 0, general: 0,
      finance: 0, health: 0, sustainability: 0, vtw: 0,
      cooking: 0, liked: 0, saved: 0, commented: 0,
      mentions: 0 };
    var seats = this.topicSeats(counts);
    // The strip and the More list rebuild only when the seat
    // set itself moves — a topic arriving, a seat changing
    // hands. An ordinary repaint touches pressed states,
    // checks, counts and labels in place, so the row never
    // churns under a reader's finger.
    var key = seats.seated.map(function (t) {
      return t.view;
    }).join(',') + '|' + seats.overflow.map(function (t) {
      return t.view;
    }).join(',');
    if (key !== this._seatsKey) {
      this._seatsKey = key;
      var self = this;
      Object.keys(this.topicBtns).forEach(function (v) {
        if (v !== 'all') self.topicBtns[v].remove();
      });
      var allB = this.topicBtns.all;
      this.topicBtns = { all: allB };
      seats.seated.forEach(function (t) {
        var b = el('button', null, t.label);
        b.type = 'button';
        b.setAttribute('data-view', t.view);
        b.setAttribute('data-label', t.label);
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () {
          self.setFilterView(t.view);
        });
        self.topicsEl.appendChild(b);
        self.topicBtns[t.view] = b;
      });
      Object.keys(this.moreItems).forEach(function (v) {
        self.moreItems[v].btn.remove();
      });
      this.moreItems = {};
      seats.overflow.forEach(function (t) {
        var it = el('button');
        it.type = 'button';
        it.setAttribute('data-view', t.view);
        it.setAttribute('data-label', t.label);
        var chk = el('span', 'jc-check', '');
        it.appendChild(chk);
        it.appendChild(document.createTextNode(t.label));
        var cnt = el('span', 'jc-mcount', '');
        it.appendChild(cnt);
        it.addEventListener('click', function () {
          self.setFilterView(t.view);
          self.closeMenus(true);
        });
        self.moreList.appendChild(it);
        self.moreItems[t.view] = { btn: it, chk: chk, cnt: cnt };
      });
    }
    var view = this.fView;
    var self = this;
    Object.keys(this.topicBtns).forEach(function (v) {
      self.topicBtns[v].setAttribute('aria-pressed',
        v === view ? 'true' : 'false');
    });
    Object.keys(this.moreItems).forEach(function (v) {
      var it = self.moreItems[v];
      it.chk.textContent = v === view ? '✓' : '';
      it.cnt.textContent = counts[v] || '';
    });
    // More renders only while topics outnumber the seats;
    // while an overflow topic stands, the button wears its
    // name and the pressed weight (the pattern the Finance
    // bar set: the control names what stands).
    var over = TOPIC_BY_VIEW[view];
    var overStands = !!over &&
      seats.overflow.indexOf(over) !== -1;
    // The wrap is IN the row only while overflow stands —
    // at the settled topic count it is not in the page at
    // all, so the served row is the approved row, exactly.
    if (seats.overflow.length === 0) {
      if (this.moreWrap.parentNode) {
        this.moreWrap.parentNode.removeChild(this.moreWrap);
      }
    } else {
      if (!this.moreWrap.parentNode) {
        this.yoursWrap.parentNode.insertBefore(
          this.moreWrap, this.yoursWrap);
      }
      this.moreWrap.hidden = false;
    }
    this.moreLab.textContent = overStands ? over.label : 'More';
    this.moreBtn.setAttribute('aria-pressed',
      overStands ? 'true' : 'false');
    if (this.moreSearchChk) {
      this.moreSearchChk.textContent =
        view === 'search' ? '✓' : '';
    }
    // Yours: the button wears the standing personal cut's
    // name, plain 'Yours' at rest. The unseen-mentions count
    // rides the button and the Mentions row while anything
    // is unseen, and stands nowhere at zero.
    var yoursNames = { liked: 'Liked', saved: 'Saved',
      commented: 'Commented on', mentions: 'Mentions' };
    var yStands = !!yoursNames[view];
    this.yoursLab.textContent = yStands ? yoursNames[view]
      : 'Yours';
    this.yoursBtn.setAttribute('aria-pressed',
      yStands ? 'true' : 'false');
    Object.keys(this.yoursItems).forEach(function (v) {
      self.yoursItems[v].chk.textContent =
        v === view ? '✓' : '';
    });
    var unseen = counts.mentions || 0;
    [this.yoursBadge, this.mentionsBadge].forEach(function (b) {
      if (!b) return;
      b.hidden = unseen === 0;
      b.textContent = unseen ? String(unseen) : '';
    });
    // The sort button wears the standing order's name, and
    // the standing row carries the check.
    this.sortLab.textContent =
      this.fSort === 'active' ? 'Most active' : 'Newest';
    this.sortItems.new.chk.textContent =
      this.fSort === 'new' ? '✓' : '';
    this.sortItems.active.chk.textContent =
      this.fSort === 'active' ? '✓' : '';
    // A standing topic view keeps its tag lens, as the cuts
    // always have; every other view clears it.
    var topic = TOPIC_BY_VIEW[view];
    this.tagFilter = topic ? topic.tag : null;
    this.renderLens();
  };

  // topicSeats (2026-12-09): which topics hold the row's
  // seats, computed from the record itself. The universe is
  // the settled cuts plus any topic the record holds a
  // thread under. Seats go pinned first, then by the recent
  // window's conversation — the trailing thirty days ending
  // at the newest post in the record, replies carrying their
  // thread's tag so a busy thread counts whole — then by
  // all-time threads, then by the list's order. The row
  // shows the seated topics in the list's order; the rest
  // stand in More, one tap further, never gone.
  Widget.prototype.topicSeats = function (counts) {
    var comments = this._allComments || [];
    var byTag = {};
    BOARD_TOPICS.forEach(function (t) {
      byTag[t.tag] = { threads: counts[t.view] || 0, window: 0 };
    });
    var newest = 0;
    comments.forEach(function (c) {
      var ts = tsOf(c);
      if (ts > newest) newest = ts;
    });
    var floor = newest - 30 * 24 * 60 * 60 * 1000;
    comments.forEach(function (c) {
      var slot = byTag[c.tag];
      if (!slot) return;
      var ts = tsOf(c);
      if (ts >= floor) slot.window++;
    });
    var universe = BOARD_TOPICS.filter(function (t) {
      return t.settled || (counts[t.view] || 0) > 0;
    });
    var ranked = universe.slice().sort(function (a, b) {
      var sa = byTag[a.tag], sb = byTag[b.tag];
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
      if (sb.window !== sa.window) return sb.window - sa.window;
      if (sb.threads !== sa.threads) {
        return sb.threads - sa.threads;
      }
      return BOARD_TOPICS.indexOf(a) - BOARD_TOPICS.indexOf(b);
    });
    var inOrder = function (list) {
      return list.slice().sort(function (a, b) {
        return BOARD_TOPICS.indexOf(a) - BOARD_TOPICS.indexOf(b);
      });
    };
    return { seated: inOrder(ranked.slice(0, TOPIC_CAP)),
      overflow: inOrder(ranked.slice(TOPIC_CAP)) };
  };

  // toggleMenu / closeMenus (2026-12-09): the row's three
  // menus share one discipline — one open at a time; opening
  // one closes the others; Escape or a press outside closes;
  // a dismissal hands focus back to the button that opened
  // it, so no reader is ever trapped in a menu.
  Widget.prototype.toggleMenu = function (which) {
    var menu = which === 'more' ? this.moreMenu
      : which === 'yours' ? this.yoursMenu : this.sortMenu;
    var btn = which === 'more' ? this.moreBtn
      : which === 'yours' ? this.yoursBtn : this.sortBtn;
    var wasOpen = this._openMenu === which;
    this.closeMenus(false);
    if (wasOpen) return;
    this._openMenu = which;
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
  };

  Widget.prototype.closeMenus = function (refocus) {
    var btn = this._openMenu === 'more' ? this.moreBtn
      : this._openMenu === 'yours' ? this.yoursBtn
      : this._openMenu === 'sort' ? this.sortBtn : null;
    var self = this;
    [this.moreMenu, this.yoursMenu, this.sortMenu].forEach(
      function (m) { if (m) m.hidden = true; });
    [this.moreBtn, this.yoursBtn, this.sortBtn].forEach(
      function (b) {
        if (b) b.setAttribute('aria-expanded', 'false');
      });
    this._openMenu = null;
    if (refocus && btn) btn.focus();
  };

  // The board's search (2026-12-09, the site's deep-search
  // standard): every word in the search must stand in a
  // post — in its words, its author's name, or its topic —
  // and a thread stands whole when any post in it matches,
  // so a found conversation reads as a conversation.
  Widget.prototype.rowMatches = function (c, words) {
    var hay = ((c.body || '') + ' ' + (c.name || '') +
      ' ' + (c.tag || '')).toLowerCase();
    return words.every(function (w) {
      return hay.indexOf(w) !== -1;
    });
  };

  Widget.prototype.searchRoots = function () {
    var words = (this.searchQuery || '').toLowerCase()
      .split(/\s+/).filter(Boolean);
    var roots = {};
    if (!words.length) return roots;
    var maps = this.threadMaps();
    var self = this;
    (this._allComments || []).forEach(function (c) {
      if (self.rowMatches(c, words)) {
        roots[maps.rootOf[c.id]] = true;
      }
    });
    return roots;
  };

  Widget.prototype.setSearchView = function (q) {
    q = (q || '').trim();
    if (!q) return;
    this.searchQuery = q;
    this.fView = 'search';
    this.tagFilter = null;
    this.tickerFilter = null;
    this.applyFilters(true);
  };

  // The homepage's board line (2026-12-09): the section's
  // freshest fact, computed from the record on every paint —
  // how many posts stand, and when the newest landed. The
  // board page carries no line; its own furniture stands.
  Widget.prototype.paintBoardLine = function () {
    if (!this.lineEl) return;
    var tops = (this._allComments || []).filter(
      function (c) { return !c.board_parent; });
    if (!tops.length) {
      this.lineEl.textContent = 'No posts yet';
      return;
    }
    var newest = 0;
    tops.forEach(function (c) {
      var ts = tsOf(c);
      if (ts > newest) newest = ts;
    });
    this.lineEl.textContent = tops.length +
      (tops.length === 1 ? ' post' : ' posts') +
      ' · latest ' + relWhen(newest);
  };

  Widget.prototype._syncViewMirror = function () {
    this.view = this.fView === 'liked' ? 'liked'
      : this.fView === 'saved' ? 'saved' : 'all';
  };

  Widget.prototype.filtersActive = function () {
    return this.fView !== 'all' || this.fSort !== 'new' ||
      !!this.tickerFilter;
  };

  // The square's threads, mapped once per question: every
  // row's root, and each thread's activity — its answers
  // plus every heart on its rows — the Most active measure.
  Widget.prototype.threadMaps = function () {
    var comments = this._allComments || [];
    var byId = {};
    comments.forEach(function (c) { byId[c.id] = c; });
    var rootOf = {};
    comments.forEach(function (c) {
      var cur = c, guard = 0;
      while (cur.board_parent && byId[cur.board_parent] &&
             guard++ < 100) {
        cur = byId[cur.board_parent];
      }
      rootOf[c.id] = cur.id;
    });
    var activity = {};
    comments.forEach(function (c) {
      var r = rootOf[c.id];
      activity[r] = (activity[r] || 0) + (c.hearts || 0) +
        (c.board_parent ? 1 : 0);
    });
    return { byId: byId, rootOf: rootOf, activity: activity };
  };

  Widget.prototype.filterCounts = function () {
    if (!this._allComments) return null;
    var maps = this.threadMaps();
    var counts = { all: 0, general: 0, finance: 0, health: 0,
      sustainability: 0, vtw: 0, cooking: 0,
      liked: 0, saved: 0, commented: 0, mentions: 0 };
    var commentedRoots = {};
    this._allComments.forEach(function (c) {
      if (!c.board_parent) {
        counts.all++;
        if (c.tag === 'Message Board') counts.general++;
        else if (c.tag === 'Finance') counts.finance++;
        else if (c.tag === 'View the World') counts.vtw++;
        else if (c.tag === 'Cooking') counts.cooking++;
        else if (c.tag === 'Health') counts.health++;
        else if (c.tag === 'Sustainability') {
          counts.sustainability++;
        }
      }
      if (c.hearted) counts.liked++;
      if (c.saved) counts.saved++;
      // The Mentions chip counts what the reader has not seen
      // yet — a notification number, not a census of the view:
      // it stands only while a tag is unread, and standing in
      // the view clears it (markMentionsSeen).
      if (c.mentioned_at && !c.mention_seen) counts.mentions++;
      // Commented on counts a thread only when the reader's
      // own answer stands in it — their opening post alone
      // does not count the thread.
      if (c.mine && c.board_parent) {
        commentedRoots[maps.rootOf[c.id]] = true;
      }
    });
    counts.commented = Object.keys(commentedRoots).length;
    return counts;
  };

  // Whether one row stands under the standing filter — the
  // question the heart and the bookmark ask when a tap
  // changes a row's own flags inside its own cut.
  Widget.prototype.rowStands = function (c) {
    var view = this.fView;
    if (view === 'all') return true;
    if (view === 'general') {
      return c.tag === 'Message Board';
    }
    if (this.tickerFilter) {
      // The ticker lens narrows every standing view: a row
      // stands only inside the lensed stock's own thread
      // (replies carry their post's thread, so a conversation
      // is never split by the lens).
      return c.thread === 'finance/' + this.tickerFilter;
    }
    if (view === 'finance') return c.tag === 'Finance';
    if (view === 'vtw') return c.tag === 'View the World';
    if (view === 'cooking') return c.tag === 'Cooking';
    if (view === 'health') return c.tag === 'Health';
    if (view === 'sustainability') {
      return c.tag === 'Sustainability';
    }
    if (view === 'search') {
      var smaps = this.threadMaps();
      return !!this.searchRoots()[smaps.rootOf[c.id]];
    }
    if (view === 'liked') return !!c.hearted;
    if (view === 'saved') return !!c.saved;
    if (view === 'mentions') return !!c.mentioned_at;
    if (view === 'commented') {
      var maps = this.threadMaps();
      var root = maps.rootOf[c.id];
      return (this._allComments || []).some(function (r) {
        return r.mine && r.board_parent &&
          maps.rootOf[r.id] === root;
      });
    }
    return true;
  };

  // Every chip lands through here: the row re-settles, the
  // cut repaints, and a return to the plain square restores
  // the scroll the reader left it at — the paint is
  // synchronous but the layout is not, so the scroll is
  // named again on the next frame, once the restored feed
  // has its height (the views' own rule, kept whole).
  Widget.prototype.applyFilters = function () {
    this.renderViewSwitch();
    this.paintStream();
    if (!this.filtersActive() && this._viewScrollY != null) {
      var y = this._viewScrollY;
      this._viewScrollY = null;
      window.scrollTo(0, y);
      window.requestAnimationFrame(function () {
        window.scrollTo(0, y);
      });
    }
  };

  // The one tap the row knows: a chip makes its cut the
  // view and releases any other — the row never holds two
  // (Johnny's ruling, 2026-12-07, latest). Tapping the
  // standing chip leaves it standing. The row takes the
  // lens into its own hands, as the source cuts ruled
  // before: a landed ?tag= lens gives way to the reader's
  // own cut, and the board re-reads the whole square behind
  // it. The row is a lens for reading, never a filing
  // category: a tap changes what the reader sees and
  // nothing about where a new post belongs — a post made
  // on the board files on the board itself under every
  // standing view, this one included. (The trap this
  // replaced filed a board post under View the World
  // because that chip happened to be standing when it
  // was written — the filing fix, 2026-12-07.)
  Widget.prototype.setFilterView = function (v) {
    if (!this.stream) return;
    if ((v === 'liked' || v === 'saved' ||
        v === 'commented' || v === 'mentions') &&
        !Auth.user) return;
    if (v === this.fView) { this.renderViewSwitch(); return; }
    if (!this.filtersActive()) {
      // The reader's place in the feed is theirs to come
      // back to (the close-returns discipline, applied to
      // a filter).
      this._viewScrollY = window.scrollY;
    }
    var hadLens = !!this.tag;
    if (hadLens) {
      this.tag = '';
      this.renderLens();
    }
    this.fView = v;
    this._syncViewMirror();
    this.applyFilters();
    // Standing in Mentions is the reading of it.
    if (v === 'mentions') this.markMentionsSeen();
    if (hadLens) this.loadComments();
  };

  // Standing in the Mentions view marks the reader's tags
  // read: the local record settles at once (the count clears
  // in this paint), the store is told, and the next read
  // confirms it — if the telling failed, the store's unread
  // truth is what the next read brings back, and the count
  // returns with it. Nothing about another reader is touched:
  // the route marks the session's own mentions, only.
  Widget.prototype.markMentionsSeen = function () {
    if (!Auth.user) return;
    var any = (this._allComments || []).some(function (c) {
      return c.mentioned_at && !c.mention_seen;
    });
    if (!any) return;
    (this._allComments || []).forEach(function (c) {
      if (c.mentioned_at) c.mention_seen = true;
    });
    this.paintFilterRow();
    this.call('/mentions/seen', {
      method: 'POST', body: JSON.stringify({}),
    }).catch(function () { /* the next read restores the truth */ });
  };

  Widget.prototype.setSort = function (s) {
    if (!this.stream || s === this.fSort) {
      this.renderViewSwitch();
      return;
    }
    if (!this.filtersActive()) {
      this._viewScrollY = window.scrollY;
    }
    this.fSort = s;
    this.applyFilters();
  };

  // Kept for the paths that still speak in views: a view
  // names its one cut, and All names the whole square.
  Widget.prototype.setView = function (v) {
    if (v === 'saved' || v === 'liked') {
      this.setFilterView(v);
    } else {
      this.setFilterView('all');
    }
  };

  // The paint for the standing filter: the plain square is
  // the record as read; every other standing state is its
  // cut, painted by the same renderList hand as the feed.
  // The source cuts keep their threads whole — a tag is a
  // thread's, so cutting by tag never splits a conversation.
  // Liked and Saved stand the reader's own flagged posts,
  // newest tap first; a reply in the cut whose post is not
  // in it stands on its own for this paint (its post keeps
  // it nested in the plain square). Commented on stands
  // whole threads the reader has replied in, the thread of
  // their latest answer first. Most active reorders the
  // standing threads by their answers plus their hearts,
  // the newest first on a tie. The record itself is never
  // rearranged.
  Widget.prototype.paintStream = function () {
    var self = this;
    var comments = this._allComments || [];
    this.paintFilterRow();
    this.paintBoardLine();
    if (!this.filtersActive()) {
      if (this.viewEmpty) this.viewEmpty.hidden = true;
      if (this.viewLine) this.viewLine.hidden = true;
      this.renderList(comments, true);
      return;
    }
    var maps = this.threadMaps();
    var view = this.fView;
    // The Commented-on view names what it holds (2026-12-07):
    // one quiet line in the section line's pattern, standing
    // only while that view stands — the auditor could not tell
    // what the cut meant from its name alone. The line speaks
    // the view's own definition, tightened by Johnny's ruling
    // later that day: threads the reader has replied in — a
    // post of their own, with no answer of theirs in it, does
    // not stand here.
    if (this.viewLine) {
      if (view === 'search') {
        this.viewLine.textContent = '';
        this.viewLine.appendChild(document.createTextNode(
          'Showing posts matching "' + this.searchQuery +
          '". '));
        var showAll = el('button', null, 'Show everything');
        showAll.type = 'button';
        showAll.addEventListener('click', function () {
          self.setFilterView('all');
        });
        this.viewLine.appendChild(showAll);
        this.viewLine.hidden = false;
      } else if (view === 'commented') {
        this.viewLine.textContent =
          'Threads you have replied in.';
        this.viewLine.hidden = false;
      } else {
        this.viewLine.hidden = true;
      }
    }
    var rows = comments;
    if (this.tickerFilter) {
      var tickThread = 'finance/' + this.tickerFilter;
      rows = rows.filter(function (c) {
        return c.thread === tickThread;
      });
    }
    if (view === 'general') {
      rows = rows.filter(function (c) {
        return c.tag === 'Message Board';
      });
    } else if (view === 'finance') {
      rows = rows.filter(function (c) {
        return c.tag === 'Finance';
      });
    } else if (view === 'health') {
      rows = rows.filter(function (c) {
        return c.tag === 'Health';
      });
    } else if (view === 'sustainability') {
      rows = rows.filter(function (c) {
        return c.tag === 'Sustainability';
      });
    } else if (view === 'vtw') {
      rows = rows.filter(function (c) {
        return c.tag === 'View the World';
      });
    } else if (view === 'cooking') {
      rows = rows.filter(function (c) {
        return c.tag === 'Cooking';
      });
    }
    var list;
    var detached = [];
    var emptyText = null;
    if (view === 'search') {
      var sRoots = this.searchRoots();
      var sWords = (this.searchQuery || '').toLowerCase()
        .split(/\s+/).filter(Boolean);
      var newestMatch = {};
      (this._allComments || []).forEach(function (c) {
        var r = maps.rootOf[c.id];
        if (r === undefined || !sRoots[r]) return;
        if (!self.rowMatches(c, sWords)) return;
        var ts = tsOf(c);
        if (!newestMatch[r] || ts > newestMatch[r]) {
          newestMatch[r] = ts;
        }
      });
      var sroots = Object.keys(sRoots).map(Number);
      if (this.fSort === 'active') {
        sroots.sort(function (a, b) {
          return (activity[b] || 0) - (activity[a] || 0) ||
            (newestMatch[b] || 0) - (newestMatch[a] || 0);
        });
      } else {
        sroots.sort(function (a, b) {
          return (newestMatch[b] || 0) -
            (newestMatch[a] || 0);
        });
      }
      list = [];
      sroots.forEach(function (r) {
        rows.forEach(function (c) {
          if (maps.rootOf[c.id] === r) list.push(c);
        });
      });
      emptyText = 'Nothing matches "' + this.searchQuery +
        '" yet.';
    } else if (view === 'liked' || view === 'saved' ||
        view === 'mentions') {
      var flag = view === 'saved' ? 'saved'
        : view === 'mentions' ? 'mentioned_at' : 'hearted';
      var stamp = view === 'saved'
        ? 'saved_at'
        : view === 'mentions' ? 'mentioned_at' : 'hearted_at';
      list = rows.filter(function (c) { return !!c[flag]; });
      if (this.fSort === 'active') {
        list.sort(function (a, b) {
          return ((maps.activity[maps.rootOf[b.id]] || 0) -
                  (maps.activity[maps.rootOf[a.id]] || 0)) ||
            ((b[stamp] || 0) - (a[stamp] || 0)) ||
            (b.id - a.id);
        });
      } else {
        list.sort(function (a, b) {
          return ((b[stamp] || 0) - (a[stamp] || 0)) ||
            (b.id - a.id);
        });
      }
      var inView = {};
      list.forEach(function (c) { inView[c.id] = true; });
      list.forEach(function (c) {
        if (c.board_parent && !inView[c.board_parent]) {
          detached.push(c);
          c._viewParent = c.board_parent;
          c.board_parent = null;
        }
      });
      emptyText = view === 'mentions'
        ? 'Nothing here yet — when a member tags you in a ' +
          'post, it will stand here.'
        : view === 'saved'
        ? 'Nothing saved yet — tap the bookmark on any post ' +
          'to keep it here.'
        : 'Nothing liked yet — tap the heart on any post ' +
          'to keep it here.';
    } else if (view === 'commented') {
      var mineAt = {};
      rows.forEach(function (c) {
        if (c.mine && c.board_parent) {
          var r = maps.rootOf[c.id];
          if ((mineAt[r] || 0) < (c.created_at || 0)) {
            mineAt[r] = c.created_at || 0;
          }
        }
      });
      var croots = Object.keys(mineAt).map(Number);
      if (this.fSort === 'active') {
        croots.sort(function (a, b) {
          return ((maps.activity[b] || 0) -
                  (maps.activity[a] || 0)) ||
            ((mineAt[b] || 0) - (mineAt[a] || 0));
        });
      } else {
        croots.sort(function (a, b) {
          return (mineAt[b] || 0) - (mineAt[a] || 0);
        });
      }
      list = [];
      croots.forEach(function (r) {
        rows.forEach(function (c) {
          if (maps.rootOf[c.id] === r) list.push(c);
        });
      });
      emptyText = 'Nothing here yet — reply to a post and ' +
        'its thread will stand here.';
    } else if (this.fSort === 'active') {
      var createdOf = {};
      comments.forEach(function (c) {
        createdOf[c.id] = c.created_at || 0;
      });
      var aroots = [];
      rows.forEach(function (c) {
        if (!c.board_parent) aroots.push(c.id);
      });
      aroots.sort(function (a, b) {
        return ((maps.activity[b] || 0) -
                (maps.activity[a] || 0)) ||
          ((createdOf[b] || 0) - (createdOf[a] || 0));
      });
      list = [];
      aroots.forEach(function (r) {
        rows.forEach(function (c) {
          if (maps.rootOf[c.id] === r) list.push(c);
        });
      });
      emptyText = view === 'general'
        ? 'Nothing general yet — posts made right here on ' +
          'the board will stand here.'
        : view === 'finance'
          ? 'Nothing from Finance yet — comments on ' +
            'stocks will stand here.'
          : view === 'vtw'
            ? 'Nothing from View the World yet — comments on ' +
              'its pictures and quotes will stand here.'
          : view === 'cooking'
            ? 'Nothing from Cooking yet — comments on its ' +
              'recipes will stand here.'
          : view === 'health'
            ? 'Nothing from Health yet — comments on ' +
              'health will stand here.'
          : view === 'sustainability'
            ? 'Nothing from Sustainability yet — comments ' +
              'on sustainability will stand here.'
            : 'No posts yet — yours could be the first voice ' +
              'here.';
    } else {
      list = rows;
      emptyText = view === 'general'
        ? 'Nothing general yet — posts made right here on ' +
          'the board will stand here.'
        : view === 'finance'
          ? 'Nothing from Finance yet — comments on ' +
            'stocks will stand here.'
          : view === 'vtw'
            ? 'Nothing from View the World yet — comments on ' +
              'its pictures and quotes will stand here.'
          : view === 'cooking'
            ? 'Nothing from Cooking yet — comments on its ' +
              'recipes will stand here.'
          : view === 'health'
            ? 'Nothing from Health yet — comments on ' +
              'health will stand here.'
          : view === 'sustainability'
            ? 'Nothing from Sustainability yet — comments ' +
              'on sustainability will stand here.'
            : 'No posts yet — yours could be the first voice ' +
              'here.';
    }
    if (this.tickerFilter && !list.length) {
      // The lens's own empty words win over the view's: the
      // reader narrowed to one stock, and that stock is what
      // is empty.
      emptyText = 'Nothing said about ' + this.tickerFilter +
        ' yet.';
    }
    if (list.length) {
      if (this.viewEmpty) this.viewEmpty.hidden = true;
      this.renderList(list, true);
    } else {
      closePostMenu(false);
      closeReplyBox(false);
      closeEditBox(false);
      this.list.textContent = '';
      if (this.viewEmpty) {
        this.viewEmpty.textContent = emptyText;
        this.viewEmpty.hidden = false;
      }
    }
    detached.forEach(function (c) {
      c.board_parent = c._viewParent;
      delete c._viewParent;
    });
    // The paint's books describe the paint; the square's own
    // books always describe the whole record, so the poll's
    // arrival arithmetic never mistakes a cut for the square.
    var next = {};
    comments.forEach(function (c) { next[c.id] = true; });
    this._knownIds = next;
    var ever = {};
    if (this._everIds) {
      Object.keys(this._everIds).forEach(function (k) {
        ever[k] = true;
      });
    }
    Object.keys(next).forEach(function (k) { ever[k] = true; });
    this._everIds = ever;
    this._firstRender = false;
    this._pendingNew = 0;
    if (this.newPill) this.newPill.hidden = true;
  };

  // A post tapped off inside its own view leaves the view: the
  // row fades the way rows arrive, then the view repaints
  // without it.
  Widget.prototype.evictFromView = function (li) {
    var self = this;
    if (!li || !li.parentNode) { this.paintStream(); return; }
    li.classList.add('jc-out');
    window.setTimeout(function () { self.paintStream(); }, 260);
  };

  // --- standing at one post (2026-12-07, the next tier) ----------
  // A copied link — and a member card's recent-post row — names
  // one post: #post-<id>. Being sent to it stands the reader at
  // that post: the plain square if a standing cut hides it, a
  // scroll that centres it, and the marked wash so the eye
  // lands where the link meant. A post the record does not
  // hold (older than the stream's read, or gone) leaves the
  // square exactly as it stood — no error, no jump.
  Widget.prototype.goToPost = function (id) {
    if (!this.stream) return;
    var self = this;
    var find = function () {
      return self.list.querySelector(
        '[data-post-id="' + id + '"]');
    };
    var li = find();
    if (!li && this.filtersActive()) {
      this.fView = 'all';
      this._syncViewMirror();
      this.renderViewSwitch();
      this.paintStream();
      li = find();
    }
    if (!li) return;
    li.scrollIntoView({ block: 'center', behavior: 'smooth' });
    li.classList.remove('jc-marked');
    // Restart the wash even on a repeat trip to the same post.
    void li.offsetWidth;
    li.classList.add('jc-marked');
    window.setTimeout(function () {
      li.classList.remove('jc-marked');
    }, 3400);
  };

  Widget.prototype.landOnLinkedPost = function () {
    if (!this.stream) return;
    var m = /^#post-(\d+)$/.exec(window.location.hash || '');
    if (m) this.goToPost(parseInt(m[1], 10));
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
    this._pendingAction = null;
    this.clearPendingAction();
  };

  // --- the pending heart / save ------------------------------------
  // A heart or save pressed while signed out is an instruction
  // on the same terms as a pending post (2026-12-06): it stays
  // armed — in memory for the popup path, in sessionStorage for
  // the redirect path — until the sign-in settles and the
  // constructor's listeners complete it. Dismissing the bubble
  // without signing in disarms it (disarmPending, above); the
  // stash goes stale after 30 minutes.
  Widget.prototype.armPendingAction = function (kind, id) {
    this._pendingAction = { kind: kind, id: id };
    try {
      window.sessionStorage.setItem('jbo-pending-action:__stream',
        JSON.stringify({ kind: kind, id: id, ts: Date.now() }));
    } catch (e) { /* the in-memory arm still covers the popup path */ }
  };

  Widget.prototype.clearPendingAction = function () {
    try {
      window.sessionStorage.removeItem('jbo-pending-action:__stream');
    } catch (e) { /* already gone */ }
  };

  Widget.prototype.completePendingAction = function () {
    if (!Auth.user || !this._pendingAction) return;
    var act = this._pendingAction;
    this._pendingAction = null;
    this.clearPendingAction();
    var self = this;
    this.call(act.kind === 'heart' ? '/comments/heart' : '/comments/save', {
      method: 'POST',
      body: JSON.stringify({ id: act.id }),
    }).then(function () { self.loadComments(); })
      .catch(function () { self.loadComments(); });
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
  // out — a face, never a sign-in line. No tag row: a post
  // made here files on the board itself; the one exception
  // is the suggestion line below, which names its page out
  // loud before the reader accepts it.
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
    ta.placeholder = this.stream ? 'Say something…'
      : 'Join the conversation…';
    ta.setAttribute('aria-label', 'Write a comment');
    var grow = function () {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 220) + 'px';
    };
    ta.addEventListener('input', function () {
      grow();
      self.saveDraft(ta);
      if (self.stream) self.watchSuggest(ta);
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
    attachMentionPicker(self, ta);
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
    if (!this.stream) row.appendChild(post);
    box.appendChild(row);
    if (this.stream) {
      // The one suggestion line lives under the composer row,
      // hidden until recognition has something to offer (or an
      // accepted tag to name). Rebuilt boxes repaint it from the
      // standing state, so a sign-in settling mid-draft never
      // loses an accepted tag.
      this.suggest = el('div', 'jc-suggest');
      this.suggest.hidden = true;
      box.appendChild(this.suggest);
      this.paintSuggest();
      // The action row (2026-12-09, the approved mock): one
      // line under the field, indented to the text — Discard
      // at the left while a draft stands, the accent Post at
      // the right — standing only while something stands to
      // post or discard (paintFileline settles it). The
      // standing statement the filing line carried under the
      // field is gone: the design Johnny approved lets the
      // board speak for itself.
      var acts = el('div', 'jc-cactions');
      var dis = el('button', 'jc-discard', 'Discard');
      dis.type = 'button';
      dis.hidden = true;
      dis.setAttribute('aria-label', 'Discard this draft');
      dis.addEventListener('click', function () {
        var t = self.compose.querySelector('textarea');
        if (t) { t.value = ''; t.style.height = 'auto'; }
        self.clearDraft();
        self._sugOffered = null;
        self._sugAccepted = null;
        self._sugDismissedText = null;
        self.paintSuggest();
        self.paintFileline();
        if (t) t.focus();
      });
      acts.appendChild(dis);
      acts.appendChild(post);
      acts.hidden = true;
      box.appendChild(acts);
      this.fileline = acts;
      this.fileAs = null;
      this.discardBtn = dis;
      this.postBtn = post;
      this.paintFileline();
      // The cashtag hint (2026-12-10): one quiet line in the
      // label voice under the composer, teaching the one
      // convention — type $GOOGL and the stock becomes a door
      // in your post. It stands always and asks for nothing.
      this.cashHint = el('div', 'jc-cashhint',
        'Type $GOOGL to link a stock');
      box.appendChild(this.cashHint);
    }
    return box;
  };

  // --- the composer's suggestion (stream only) -------------------
  // watchSuggest runs on every keystroke: an emptied box is a
  // new draft (all suggestion state resets); an accepted tag
  // stands until the draft posts or empties; a dismissed draft
  // is never offered to again. Otherwise the words are scored
  // and the offer follows the score — appearing, changing, or
  // withdrawing as the words do.
  Widget.prototype.watchSuggest = function (ta) {
    var text = ta.value;
    if (!text.trim()) {
      this._sugOffered = null;
      this._sugAccepted = null;
      this._sugDismissedText = null;
      this.paintSuggest();
      return;
    }
    if (this._sugAccepted) { this.paintSuggest(); return; }
    if (this._sugDismissedText !== null &&
        sameDraft(this._sugDismissedText, text)) {
      this._sugOffered = null;
      this.paintSuggest();
      return;
    }
    this._sugOffered = suggestTag(text) || null;
    this.paintSuggest();
  };

  Widget.prototype.paintSuggest = function () {
    if (!this.suggest) return;
    var self = this;
    var box = this.suggest;
    box.textContent = '';
    if (this._sugAccepted) {
      box.appendChild(el('span', null,
        'Posting under ' + this._sugAccepted));
      var undo = el('button', 'jc-sug-no', 'Undo');
      undo.type = 'button';
      undo.setAttribute('aria-label',
        'Post on the board itself instead');
      undo.addEventListener('click', function () {
        self._sugAccepted = null;
        self.paintSuggest();
        var ta = self.compose.querySelector('textarea');
        if (ta) ta.focus();
      });
      box.appendChild(undo);
      box.hidden = false;
      this.paintFileline();
      return;
    }
    if (this._sugOffered) {
      box.appendChild(el('span', null,
        'Post under ' + this._sugOffered + '?'));
      var yes = el('button', 'jc-sug-yes', 'Yes');
      yes.type = 'button';
      yes.addEventListener('click', function () {
        self._sugAccepted = self._sugOffered;
        self._sugOffered = null;
        self.paintSuggest();
        var ta = self.compose.querySelector('textarea');
        if (ta) ta.focus();
      });
      box.appendChild(yes);
      var no = el('button', 'jc-sug-no', 'Not now');
      no.type = 'button';
      no.addEventListener('click', function () {
        var ta = self.compose.querySelector('textarea');
        self._sugDismissedText = ta ? ta.value : '';
        self._sugOffered = null;
        self.paintSuggest();
        if (ta) ta.focus();
      });
      box.appendChild(no);
      box.hidden = false;
      this.paintFileline();
      return;
    }
    box.hidden = true;
    this.paintFileline();
  };

  // paintFileline (2026-12-07; the row's shape redesigned
  // 2026-12-09 with the approved mock): the composer's
  // action row — Discard at the left, the accent Post at
  // the right — stands only while something stands to post
  // or discard: text in the field, or a topic suggestion
  // accepted (the filed-under case, where Post must stand
  // even with an empty field — the suggestion's own line
  // above the row says what the post files under). Thread
  // surfaces keep their standing composer exactly: their
  // Post rides the field's own row, no action row stands
  // there, and this function never runs on them. Called by
  // every path
  // that can change the draft: typing, a suggestion landing
  // or being dismissed, a post landing.
  Widget.prototype.paintFileline = function () {
    if (!this.fileline) return;
    // The field is read from the action row's own box, not
    // from the compose container: while a box is being built
    // the container still holds the box it replaces (or
    // nothing), and a restored draft must stand the row up
    // on the build itself, not on the reader's next
    // keystroke.
    var box = this.fileline.parentNode;
    var ta = (box && box.querySelector('textarea')) ||
      this.compose.querySelector('textarea');
    var hasDraft = !!(ta && ta.value.trim()) ||
      !!this._sugAccepted;
    if (this.discardBtn) this.discardBtn.hidden = !hasDraft;
    if (this.postBtn) this.postBtn.hidden = !hasDraft;
    this.fileline.hidden = !hasDraft;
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
        Math.min(built.scrollHeight, 220) + 'px';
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
    // An accepted suggestion files this one post under its page
    // — it was offered in the composer's own line and accepted
    // out loud. Otherwise the post files where it was composed:
    // on the board, the board itself, whatever view or lens
    // stands over the reading.
    var thread = this.stream
      ? (this._sugAccepted
          ? (TAG_THREADS[this._sugAccepted] || this.postThread)
          : this.postThread)
      : this.thread;
    this.call('/comments', {
      method: 'POST',
      body: JSON.stringify({
        thread: thread, body: text,
        mentions: mentionIdsFor(ta),
      }),
    }).then(function (res) {
      if (res.status === 201) {
        ta.value = '';
        ta._mentions = {};
        if (ta._closeMentionPicker) ta._closeMentionPicker();
        self.clearDraft();
        self.clearPending();
        if (self.stream) {
          // The draft is posted; the next one starts clean —
          // no accepted tag or dismissal carries over.
          self._sugOffered = null;
          self._sugAccepted = null;
          self._sugDismissedText = null;
          self.paintSuggest();
        }
        self.loadComments();
        // Under a standing view that excludes the new post — a
        // lens, a source cut, a yours cut — the stream correctly
        // does not show it here: say where it landed instead of
        // letting it look lost.
        if (self.stream && res.body.comment &&
            res.body.comment.tag) {
          var ptag = res.body.comment.tag;
          var vtag = self.tag ||
            (self.fView === 'vtw' ? 'View the World'
            : self.fView === 'general' ? 'Message Board' : '');
          if ((vtag && ptag !== vtag) ||
              self.fView === 'liked' || self.fView === 'saved' ||
              self.fView === 'commented') {
            self.note.textContent = 'Posted — it stands in the ' +
              'stream under ' + ptag + '.';
            self.note.hidden = false;
          }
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

  // An answer posts against its parent: the client names the
  // post it answers and the server files the reply into that
  // post's own thread (the thread named here is the parent's,
  // read off the stream — the server does not take it on trust).
  // On success the board re-reads and the answer stands nested
  // under its post.
  Widget.prototype.postReply = function (ta, parent) {
    var self = this;
    var text = ta.value.trim();
    if (!text) return;
    this.note.hidden = true;
    this.call('/comments', {
      method: 'POST',
      body: JSON.stringify({
        thread: parent.thread || this.postThread,
        body: text,
        board_parent: parent.id,
        mentions: mentionIdsFor(ta),
      }),
    }).then(function (res) {
      if (res.status === 201) {
        closeReplyBox(false);
        self.loadComments();
      } else {
        self.note.textContent = (res.body && res.body.error) ||
          'That answer did not post — try again in a moment.';
        self.note.hidden = false;
      }
    }).catch(function () {
      self.note.textContent =
        'The comments store could not be reached — ' +
        'try again in a moment.';
      self.note.hidden = false;
    });
  };

  // --- the entry behind a View the World post -------------------
  // A stream row's thread key is the only thing a post knows about
  // the entry it was made on: "<pool>/<id>" (board/* and recipe/*
  // threads are the site's other surfaces, never entries). The
  // entry's photo and name live in its share stub — the same stub
  // the share doorway keeps current as pools change — so the board
  // resolves them from there, by thread key alone. An entry whose
  // stub carries no photo of its own (a quote's stub wears the
  // site logo) resolves to nothing, and its post simply shows no
  // photo: no placeholder ever stands in for a missing picture.
  var ITEM_POOLS = ['animals', 'art', 'arch', 'space', 'quote',
    'engineering', 'websites', 'scifi', 'charts'];
  function itemThreadParts(thread) {
    if (!thread) return null;
    var slash = thread.indexOf('/');
    if (slash < 1) return null;
    var pool = thread.slice(0, slash), id = thread.slice(slash + 1);
    if (!id || ITEM_POOLS.indexOf(pool) === -1) return null;
    return { pool: pool, id: id };
  }
  function itemThreadLink(thread) {
    var p = itemThreadParts(thread);
    if (!p) return null;
    var prefix = p.pool === 'quote' ? 'quotes' : p.pool;
    return 'random.html#share/' + prefix + '/' +
      encodeURIComponent(p.id);
  }
  function itemStubUrl(p) {
    if (p.pool === 'quote') return '/s/quote/' + p.id + '.html';
    if (p.pool === 'engineering') {
      return '/s/engineering/' + p.id + '.html';
    }
    if (p.pool === 'websites') return '/s/websites/' + p.id + '.html';
    if (p.pool === 'scifi') return '/s/scifi/' + p.id + '.html';
    return '/s/random/' + p.pool + '/' + p.id + '.html';
  }
  var itemPhotoCache = {}; // thread -> {img, name} | null (settled)
  // --- the names behind the tickers (2026-12-07) --------------
  // Company names for the ticker chips and the lens line come
  // from one place only: the chart file's own .latest map
  // (finance-chart-first.json — the same published file the
  // Finance page reads). Read lazily, once, and only when a
  // finance thread stands on the board; a name the file does
  // not carry is never invented — the span stays empty and the
  // ticker stands alone.
  var tickerNames = null; // ticker -> company name, once read
  var tickerNamesState = 0; // 0 unread, 1 reading, 2 settled
  function resolveTickerChips(root) {
    if (!root || !root.querySelectorAll) return;
    if (!root.querySelector('[data-ticknm],[data-ticklens]')) {
      return;
    }
    var fill = function () {
      Array.prototype.forEach.call(
        root.querySelectorAll('[data-ticknm]'), function (span) {
          var t = span.getAttribute('data-ticknm');
          span.textContent =
            (tickerNames && tickerNames[t]) || '';
        });
      Array.prototype.forEach.call(
        root.querySelectorAll('[data-ticklens]'), function (b) {
          var t = b.getAttribute('data-ticklens');
          b.textContent = (tickerNames && tickerNames[t])
            ? t + ' \u00b7 ' + tickerNames[t] : t;
        });
    };
    if (tickerNamesState === 2) { fill(); return; }
    if (tickerNamesState === 1) return;
    tickerNamesState = 1;
    fetch('/finance-chart-first.json').then(function (res) {
      if (!res.ok) throw new Error('names ' + res.status);
      return res.json();
    }).then(function (d) {
      tickerNames = {};
      var lat = (d && d.latest) || {};
      Object.keys(lat).forEach(function (k) {
        if (lat[k] && lat[k].name) tickerNames[k] = lat[k].name;
      });
      tickerNamesState = 2;
      fill();
    }).catch(function () {
      // An unreadable file settles as no names: tickers stand
      // alone rather than beside an invented company.
      tickerNames = {};
      tickerNamesState = 2;
      fill();
    });
  }

  function resolveItemPhotos(root) {
    if (!root || !root.querySelectorAll) return;
    var slots = root.querySelectorAll(
      'a.jc-itemphoto[data-itemthread]:not([data-resolved])');
    Array.prototype.forEach.call(slots, function (slot) {
      slot.setAttribute('data-resolved', '1');
      var thread = slot.getAttribute('data-itemthread');
      var p = itemThreadParts(thread);
      if (!p) { slot.remove(); return; }
      var settle = function (found) {
        if (!slot.isConnected) return;
        if (!found) { slot.remove(); return; }
        var img = document.createElement('img');
        img.className = 'jc-itemphoto-img';
        // A photo that cannot load is no photo: the slot removes
        // itself and the thread is never offered it again, so a
        // broken image can never stand in for the item.
        img.onerror = function () {
          itemPhotoCache[thread] = null;
          if (slot.isConnected) slot.remove();
        };
        img.src = found.img;
        img.alt = '';
        img.loading = 'lazy';
        slot.appendChild(img);
        slot.appendChild(el('span', 'jc-itemphoto-name', found.name));
        // The press raises the bubble now (2026-12-07): the
        // picture opens expanded in the glass, and the deep
        // link the press used to perform stands inside the
        // bubble as the door onward. The anchor keeps its
        // href — the bubble is the press's behaviour, not a
        // change of address.
        slot.setAttribute('aria-haspopup', 'dialog');
        slot.addEventListener('click', function (ev) {
          ev.preventDefault();
          raisePhotoBubble(found, itemThreadLink(thread), slot);
        });
      };
      if (thread in itemPhotoCache) {
        settle(itemPhotoCache[thread]);
        return;
      }
      var stub = itemStubUrl(p);
      fetch(stub).then(function (res) {
        if (!res.ok) throw new Error('stub ' + res.status);
        return res.text();
      }).then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var meta = doc.querySelector('meta[property="og:image"]');
        var title = doc.querySelector('meta[property="og:title"]');
        var found = null;
        if (meta && meta.content && title && title.content) {
          // Relative og:image values (the websites stubs carry
          // them) are written against the site root — the base
          // their generator authored them for — not against the
          // stub's own folder, where they would 404.
          var abs = new URL(meta.content, location.origin + '/').href;
          // The site logo is the stubs' generic fallback (quotes
          // wear it): it is not the entry's photo, so it settles
          // as no photo — never a stand-in image.
          if (abs.indexOf('JBO') === -1 ||
              abs.indexOf('Logo') === -1) {
            // The stub's og:image is used exactly as published:
            // a rewritten width is a different URL that may not
            // exist (the fixture item's 320px variant answers a
            // Wikimedia error page; its 1280px original is the
            // real picture). Truth over thrift.
            found = { img: abs, name: title.content };
          }
        }
        itemPhotoCache[thread] = found;
        settle(found);
      }).catch(function () {
        // A stub that cannot be read settles nothing: the slot is
        // removed for this paint and a later paint may retry.
        if (slot.isConnected) slot.remove();
      });
    });
  }

  // --- the dish behind a Cooking post ----------------------------
  // A recipe thread's key is "recipe/<id>" — the same identity as
  // the dish's share doorway. Recipes get a PARALLEL resolver in
  // the item resolver's form, not an extension of it: the item
  // resolver stays scoped to the View the World pools by design.
  // The dish's photo and name live in its share stub
  // (/s/recipe/<id>.html — the same doorway the card's Share
  // button uses), resolved by thread key alone, under the same
  // truth rules: the stub's og:image exactly as published,
  // relative values resolved against the site root, the site logo
  // settling as no photo, an unloadable image removing its slot
  // and never being re-offered, an unreadable stub settling
  // nothing this paint.
  function recipeThreadParts(thread) {
    if (!thread) return null;
    var slash = thread.indexOf('/');
    if (slash < 1) return null;
    var pool = thread.slice(0, slash), id = thread.slice(slash + 1);
    if (!id || pool !== 'recipe') return null;
    return { pool: pool, id: id };
  }
  function recipeStubUrl(p) {
    return '/s/recipe/' + p.id + '.html';
  }
  function recipeThreadLink(thread) {
    var p = recipeThreadParts(thread);
    if (!p) return null;
    return 'recipes.html#' + encodeURIComponent(p.id);
  }
  var recipePhotoCache = {}; // thread -> {img, name} | null (settled)
  function resolveRecipePhotos(root) {
    if (!root || !root.querySelectorAll) return;
    var slots = root.querySelectorAll(
      'a.jc-itemphoto[data-recipethread]:not([data-resolved])');
    Array.prototype.forEach.call(slots, function (slot) {
      slot.setAttribute('data-resolved', '1');
      var thread = slot.getAttribute('data-recipethread');
      var p = recipeThreadParts(thread);
      if (!p) { slot.remove(); return; }
      var settle = function (found) {
        if (!slot.isConnected) return;
        if (!found) { slot.remove(); return; }
        var img = document.createElement('img');
        img.className = 'jc-itemphoto-img';
        // A photo that cannot load is no photo: the slot removes
        // itself and the thread is never offered it again, so a
        // broken image can never stand in for the dish.
        img.onerror = function () {
          recipePhotoCache[thread] = null;
          if (slot.isConnected) slot.remove();
        };
        img.src = found.img;
        img.alt = '';
        img.loading = 'lazy';
        slot.appendChild(img);
        slot.appendChild(el('span', 'jc-itemphoto-name', found.name));
        // The press raises the photo bubble, with the door
        // onward labelled for the recipe; the anchor keeps its
        // href — the bubble is the press's behaviour, not a
        // change of address.
        slot.setAttribute('aria-haspopup', 'dialog');
        slot.addEventListener('click', function (ev) {
          ev.preventDefault();
          raisePhotoBubble(found, recipeThreadLink(thread), slot,
            'See the recipe');
        });
      };
      if (thread in recipePhotoCache) {
        settle(recipePhotoCache[thread]);
        return;
      }
      var stub = recipeStubUrl(p);
      fetch(stub).then(function (res) {
        if (!res.ok) throw new Error('stub ' + res.status);
        return res.text();
      }).then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var meta = doc.querySelector('meta[property="og:image"]');
        var title = doc.querySelector('meta[property="og:title"]');
        var found = null;
        if (meta && meta.content && title && title.content) {
          // Relative og:image values are written against the
          // site root — the base their generator authored them
          // for — not against the stub's own folder.
          var abs = new URL(meta.content, location.origin + '/').href;
          // The site logo is the stubs' generic fallback: it is
          // not the dish's photo, so it settles as no photo —
          // never a stand-in image.
          if (abs.indexOf('JBO') === -1 ||
              abs.indexOf('Logo') === -1) {
            // The stub's og:image is used exactly as published.
            // Truth over thrift.
            found = { img: abs, name: title.content };
          }
        }
        recipePhotoCache[thread] = found;
        settle(found);
      }).catch(function () {
        // A stub that cannot be read settles nothing: the slot is
        // removed for this paint and a later paint may retry.
        if (slot.isConnected) slot.remove();
      });
    });
  }

  // One post, painted: head (the full name — wrapping on the
  // board, never truncated — the moment quiet beside it: on
  // the board the fuller clock, date and time, with a quiet
  // "· edited" after it when the store says the words were
  // edited — and the tag chip once on the board for a real
  // page tag, never for the board itself), the words, and —
  // on the board only — the icon action row under them. On
  // the board the "···" stands on every post: its menu offers
  // every reader Copy link and Share, the author Edit, and
  // Delete where the Worker's canDelete stands. Off the
  // board it stands exactly where it always did — where this
  // reader may delete, carrying Delete alone. The Worker
  // checks again on every call itself — the menu is a door,
  // not the lock.
  Widget.prototype.buildItem = function (c, withTags, opts) {
    opts = opts || {};
    var self = this;
    var li = el('li', 'jc-item');
    if (self.stream) li.setAttribute('data-post-id', c.id);
    if (opts.isReply) li.classList.add('jc-reply');
    if (self.stream && !opts.isReply) {
      if (opts.first) {
        li.classList.add('jc-in');
        li.style.animationDelay =
          Math.min(opts.index * 60, 600) + 'ms';
      } else if (opts.ever && !opts.ever[c.id]) {
        // New means new to the square this session — a post
        // returning to view when a lens lifts is not marked.
        li.classList.add('jc-new');
      }
    }
    if (c.avatar) {
      var img = document.createElement('img');
      img.src = c.avatar;
      img.alt = '';
      if (self.stream) wireAuthor(img, self, c);
      li.appendChild(img);
    }
    var main = el('div', 'jc-main');
    var head = el('div', 'jc-head');
    var nameEl = el('span', 'jc-name', c.name);
    if (self.stream) wireAuthor(nameEl, self, c);
    head.appendChild(nameEl);
    var whenEl = el('span', 'jc-when',
      self.stream ? relWhen(c.created_at) : when(c.created_at));
    whenEl.title = whenExact(c.created_at);
    head.appendChild(whenEl);
    if (c.edited_at) {
      var edEl = el('span', 'jc-when jc-edited', '· edited');
      edEl.title = 'Edited ' + whenExact(c.edited_at);
      head.appendChild(edEl);
    }
    if (withTags && c.tag && c.tag !== 'Message Board' && !opts.isReply) {
      var tagChip = null;
      // On a post made on a View the World entry, the tag chip is
      // the doorway back to that entry (2026-12-07): the chip is a
      // label everywhere else and stays one — the lens that filters
      // the square is a separate control, untouched by this.
      var itemLink = itemThreadLink(c.thread);
      var recipeLink = recipeThreadLink(c.thread);
      if (itemLink || recipeLink) {
        var tagLink = el('a', 'jc-tagchip', c.tag);
        tagLink.href = itemLink || recipeLink;
        tagLink.title = itemLink
          ? 'See it in View the World' : 'See the recipe';
        tagChip = tagLink;
      } else {
        tagChip = el('span', 'jc-tagchip', c.tag);
      }
    }
    if (self.stream || c.canDelete) {
      var menuBtn = el('button', 'jc-menu-btn', '···');
      menuBtn.type = 'button';
      menuBtn.setAttribute('aria-haspopup', 'menu');
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.setAttribute('aria-label',
        'Actions for the post by ' + c.name);
      menuBtn.addEventListener('click', function () {
        togglePostMenu(self, c, li, menuBtn, opts);
      });
      head.appendChild(menuBtn);
    }
    main.appendChild(head);
    if (tagChip) {
      if (self.stream) {
        // The board's shape (2026-12-09): the tag stands on
        // its own row under the head, never crowding the
        // name and the time.
        var tagRow = el('div', 'jc-tagrow');
        tagRow.appendChild(tagChip);
        main.appendChild(tagRow);
      } else {
        head.insertBefore(tagChip,
          head.querySelector('.jc-menu-btn'));
      }
    }
    main.appendChild(bodyWithMentions(self, c));
    // A post made on a stock names its stock here (2026-12-07):
    // one pressable chip under the words — the ticker, and the
    // company's name filled in by resolveTickerChips once the
    // chart file's names answer. Pressing it narrows the square
    // to that stock's conversation (setTickerFilter); the
    // standing chip's aria-pressed mirrors the lens.
    if (self.stream && !opts.isReply && c.thread &&
        c.thread.indexOf('finance/') === 0) {
      var ticker = c.thread.slice('finance/'.length);
      if (ticker) {
        var tickRow = el('div', 'jc-tickrow');
        var tickChip = el('button', 'jc-tickchip');
        tickChip.type = 'button';
        tickChip.setAttribute('data-ticker', ticker);
        tickChip.setAttribute('aria-pressed',
          self.tickerFilter === ticker ? 'true' : 'false');
        tickChip.setAttribute('aria-label',
          'Show only the conversation about ' + ticker);
        tickChip.appendChild(el('b', null, ticker));
        var tickName = el('span', 'jc-ticknm');
        tickName.setAttribute('data-ticknm', ticker);
        tickChip.appendChild(tickName);
        (function (tk) {
          tickChip.addEventListener('click', function () {
            self.setTickerFilter(tk);
          });
        })(ticker);
        tickRow.appendChild(tickChip);
        main.appendChild(tickRow);
      }
    }
    // A post made on a View the World entry names its entry here:
    // resolveItemPhotos fills this anchor with the entry's photo
    // and name once its share stub answers — and removes it,
    // silently, when the entry has no photo of its own.
    if (self.stream && !opts.isReply && itemThreadLink(c.thread)) {
      var photoSlot = el('a', 'jc-itemphoto');
      photoSlot.href = itemThreadLink(c.thread);
      photoSlot.setAttribute('data-itemthread', c.thread);
      main.appendChild(photoSlot);
    }
    // A post made on a recipe names its dish here:
    // resolveRecipePhotos fills this anchor with the dish's
    // photo and name once its share stub answers — and removes
    // it, silently, when the dish has no photo of its own.
    if (self.stream && !opts.isReply && recipeThreadLink(c.thread)) {
      var recipeSlot = el('a', 'jc-itemphoto');
      recipeSlot.href = recipeThreadLink(c.thread);
      recipeSlot.setAttribute('data-recipethread', c.thread);
      main.appendChild(recipeSlot);
    }
    li.appendChild(main);
    if (self.stream) syncActionRow(self, c, li, opts);
    return li;
  };

  Widget.prototype.renderList = function (comments, withTags) {
    // On the square, a render knows what is new: the first paint
    // settles its posts in with a short stagger, and a later
    // paint marks only the posts that were not on screen before.
    // Thread surfaces render exactly as they always have.
    var ever = this.stream ? (this._everIds || {}) : null;
    var first = this.stream && this._firstRender;
    closePostMenu(false); // a re-paint retires any open menu
    closeReplyBox(false); // and any open answer box
    closeEditBox(false); // and any open edit box
    this.list.textContent = '';
    var self = this;
    var next = {};
    // On the square, replies stand under their post (the
    // chat-room ruling): group first, then paint the posts in
    // the stream's own order with their answers nested beneath,
    // oldest answer first — a conversation reads downward. A
    // reply whose post is not in this read does not stand alone
    // (it is still counted as known, so the poll does not chase
    // it). Thread surfaces never group: every comment there is
    // top-level, exactly as before.
    var tops = comments;
    var repliesOf = {};
    if (this.stream) {
      var byId = {};
      comments.forEach(function (c) { byId[c.id] = c; });
      tops = [];
      comments.forEach(function (c) {
        next[c.id] = true;
        if (c.board_parent && byId[c.board_parent]) {
          (repliesOf[c.board_parent] =
            repliesOf[c.board_parent] || []).push(c);
        } else if (!c.board_parent) {
          tops.push(c);
        }
      });
      Object.keys(repliesOf).forEach(function (k) {
        repliesOf[k].sort(function (a, b) {
          return (a.created_at - b.created_at) || (a.id - b.id);
        });
      });
    }
    tops.forEach(function (c, i) {
      var li = self.buildItem(c, withTags, {
        index: i, ever: ever, first: first,
      });
      var reps = repliesOf[c.id] || [];
      c._replyCount = reps.length;
      if (reps.length) {
        var wrap = el('div', 'jc-replies');
        reps.forEach(function (r) {
          wrap.appendChild(self.buildItem(r, false, { isReply: true }));
        });
        li.querySelector('.jc-main').appendChild(wrap);
      }
      self.list.appendChild(li);
    });
    if (this.stream) {
      this._knownIds = next;
      this._everIds = Object.assign({}, this._everIds, next);
      this._firstRender = false;
      // Whatever waited on the pill is on screen now.
      this._pendingNew = 0;
      if (this.newPill) this.newPill.hidden = true;
      // Posts made on View the World entries grow their entry's
      // photo here (async; the slots settle or vanish in place).
      resolveItemPhotos(this.list);
      resolveRecipePhotos(this.list);
      // Ticker chips and the lens line take their company
      // names from the chart file, the same lazy read.
      resolveTickerChips(this.root || this.list);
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
  // #nav-menu by id).
  // Avatar press = profile sheet (Johnny, 2026-12-08): pressing
  // the signed-in picture opens Manage Your Profile directly —
  // there is no account dropdown anymore. The press inherits
  // exactly the old "Manage profile" door's behaviour: in place
  // through window.__jboOpenProfileSheet where the page exposes
  // it, otherwise navigation to recipes.html#profile, whose
  // deep-link receiver opens the same sheet on arrival. Sign out
  // lives inside the sheet, at the bottom corner of the Bio
  // view. Signed-out and unsettled presses are unchanged: the
  // sign-in bubble and the fresh /me read respectively.
  var PORTRAIT_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.7" stroke-linecap="round" aria-hidden="true" ' +
    'focusable="false"><circle cx="12" cy="8.2" r="3.6"/>' +
    '<path d="M4.9 19.3c1.3-3.1 4-4.7 7.1-4.7s5.8 1.6 7.1 4.7"/></svg>';

  // Leave-and-return, the platform pattern (Page Lifecycle API,
  // 2026-12-06): the sign-in bubble is chrome, never cargo — it
  // closes when the page is hidden, so a back/forward-cache
  // snapshot is clean, and again if the page is restored from
  // that cache with it open. The sign-in bubble is removed
  // outright by its own close, not merely hidden.
  window.addEventListener('pagehide', function () {
    closeSignInBubble(false);
  });
  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted) {
      closeSignInBubble(false);
    }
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

  // === GROCERY LIST DEEP LINK ==============================
  // The profile sheet's "Grocery List" door points at
  // recipes.html#grocery from every other page. This receiver
  // answers that hash on the Cooking page — on arrival and on
  // hashchange — by calling the page's own grocery toggle,
  // the same press the page's Grocery List button makes. The
  // toggle is defined by a page script that can run after
  // this file, so a landing is retried briefly before giving
  // up; a list already open is left open (the toggle would
  // close it).
  function groceryIsOpen() {
    var r = document.getElementById('gbRoot');
    return !!(r && !r.hidden && r.className.indexOf('gb-mode-grocery') !== -1);
  }
  function openGroceryFromHash() {
    if ((window.location.hash || '') !== '#grocery') return;
    var tries = 0;
    (function attempt() {
      if (typeof window.__jboToggleGrocery === 'function') {
        if (!groceryIsOpen()) window.__jboToggleGrocery(document.getElementById('groceryListBtn'));
        return;
      }
      if (++tries <= 10) window.setTimeout(attempt, 300);
    })();
  }
  window.addEventListener('hashchange', openGroceryFromHash);
  if (document.readyState === 'complete') openGroceryFromHash();
  else window.addEventListener('load', openGroceryFromHash);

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
    wrap.appendChild(btn);
    chip.appendChild(wrap);
    menuWrap.appendChild(chip);
    chip.appendChild(toggle);
    chip.appendChild(dropdown);

    function closePages() {
      dropdown.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }
    // The signed-in avatar press itself (Johnny, 2026-12-08):
    // it opens the page's own profile sheet — the surface that
    // carries the name, the account line, the tint, and the
    // device linking. On the Cooking page the sheet lives in
    // the page itself, so the press works in place through the
    // opener the page exposes; from any other page it carries
    // the visitor to recipes.html#profile, where the deep-link
    // receiver above opens the same sheet on arrival. This is
    // exactly the behaviour the deleted menu's "Manage profile"
    // door had; the door is gone, the behaviour is the press.
    function openProfileDoor() {
      if (typeof window.__jboOpenProfileSheet === 'function') {
        window.__jboOpenProfileSheet();
        return;
      }
      window.location.assign('recipes.html#profile');
    }

    function paint(u) {
      btn.classList.remove('jbo-acct-pending');
      btn.classList.remove('jbo-acct-out');
      document.body.classList.remove('jbo-acct-out');
      btn.textContent = '';
      if (u === undefined) {
        // The avatar's place inside the chip is reserved from
        // the moment buildChip runs (the wrap and button are in
        // the capsule); its face waits for the settled state, so
        // it never flashes the wrong one. The waiting face is
        // the portrait itself, dimmed by the pending class —
        // never a blank disc (2026-12-05, header avatar
        // repair): an unsettled chip that stays unsettled
        // through a service outage still reads as the account
        // door, and the door stays pressable (its press runs
        // the fresh read in the click handler below).
        btn.classList.add('jbo-acct-pending');
        btn.innerHTML = PORTRAIT_SVG; // a fixed asset string
        btn.disabled = false;
        btn.setAttribute('aria-label', 'Account');
        btn.removeAttribute('aria-haspopup');
        btn.removeAttribute('aria-expanded');
        return;
      }
      btn.disabled = false;
      if (!u) {
        // The settled signed-out face carries the breathing
        // glow (the CSS block above): the one state that earns
        // it. It is added only here — never in the pending
        // branch above, never on a signed-in face. The same
        // state stands on <body> in the same call, where it
        // stills the header's Bitcoin dot (one glow at a
        // time): one signal, two effects, never in conflict.
        btn.classList.add('jbo-acct-out');
        document.body.classList.add('jbo-acct-out');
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
        img.onerror = function () {
          // A photo that fails to load falls back to the
          // initial — never a broken-image disc (2026-12-05).
          btn.textContent = '';
          btn.appendChild(el('span', 'jbo-acct-initial',
            (u.name || '?').charAt(0).toUpperCase()));
        };
        btn.appendChild(img);
      } else {
        btn.appendChild(el('span', 'jbo-acct-initial',
          (u.name || '?').charAt(0).toUpperCase()));
      }
      btn.setAttribute('aria-label', 'Account — ' + u.name);
      btn.removeAttribute('aria-haspopup');
      btn.removeAttribute('aria-expanded');
    }

    btn.addEventListener('click', function () {
      // Two-doors exclusivity at press time (2026-12-05, header
      // ghost fix): EVERY avatar press closes the pages menu in
      // the same frame, before any branch runs — including the
      // unsettled branch below, whose /me read can take seconds,
      // and the sign-in bubble branches. The pages menu never
      // waits open behind an account decision, and the two
      // header surfaces never coexist.
      closePages();
      if (Auth.user === undefined) {
        // A press on the unsettled door is a decision point
        // (2026-12-05, header avatar repair): read /me fresh
        // and act on the ANSWER — the profile sheet if a
        // session answers, the sign-in bubble if it answers
        // signed-out, and the bubble carrying a plain
        // service-busy note if no read answers at all. The
        // door is never dead and never guesses.
        btn.disabled = true;
        Auth.meSettled().then(function (u) {
          Auth._setUser(u);
          btn.disabled = false;
          if (u) {
            openProfileDoor();
          } else {
            raiseSignInBubble(null, {
              label: 'Sign in',
              text: 'Sign in with Google — your account holds your ' +
                'subscriptions, your saved recipes, and your ' +
                'nutrition targets, on every device.'
            });
          }
        }, function () {
          btn.disabled = false;
          raiseSignInBubble(null, {
            label: 'Sign in',
            text: 'The account service is busy right now — give ' +
              'it a moment and try again. Nothing about your ' +
              'account has changed.'
          });
        });
        return;
      }
      if (!Auth.user) {
        // The sign-in rule (Johnny, 2026-12-04) holds inside
        // the header too: the press raises the liquid-glass
        // bubble with the real Google G, and the flow starts
        // from the bubble's own button — the same bubble the
        // comment surfaces raise, with the account's own words.
        raiseSignInBubble(null, {
          label: 'Sign in',
          text: 'Sign in with Google — your account holds your ' +
            'subscriptions, your saved recipes, and your ' +
            'nutrition targets, on every device.'
        });
        return;
      }
      openProfileDoor();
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

/* =====================================================================
   ACCOUNT PROFILE SYNC + THE PROFILE SHEET (2026-12-05) — appended
   to the comments widget: the sync engine, the sheet's styles, and
   the sheet itself, so the account follows the person and Manage
   profile opens in place on every page. The widget above is
   byte-for-byte the served build; everything below is this build.
   ===================================================================== */

/* =====================================================================
   ACCOUNT PROFILE SYNC (2026-12-05) — the account follows the person.
   Johnny's ruling: once a visitor is signed in with Google, their
   account — watchlist, nutrition targets, saved recipes, Johnny's
   View hearts — is present, current, and usable on ANY device.
   The shared profile store's namespaces (cooking · finance · jv
   · identity) live in the comments Worker's D1 keyed by the ACCOUNT
   (/profile/account); this engine is the client half:

   - on sign-in settle it pulls every namespace, unions the device
     copy with the account copy (the store's settled merge rules —
     sets union; the targets roster merges by name, nothing
     silently dropped), applies the union to the device copy, and
     writes it back when it grew: a device's first signed-in pull
     seeds the account with everything it holds;
   - while signed in, writes go to the account (version-checked;
     a 409 pulls, merges, retries) and the device copy is a cache;
   - signed out, nothing here runs: device-local behaviour is
     exactly what it was, through the device-key store;
   - on sign-out it clears the account-bound namespaces from the
     device, so the next person on the machine sees none of it.

   Consumers register as drivers when they own a namespace's merge
   (the Cooking personal layer, the Johnny's View hearts block);
   the engine drives the rest itself (finance everywhere, cooking
   on pages without the personal layer — for the profile sheet).
   The profile sheet itself lives in the next block of this file.
   ===================================================================== */
(function () {
    'use strict';
    var FIN_LS = 'jbo-finance-lists-v1';
    var ROSTER_KEY = 'jbo-nutrition-profiles-v1';
    var MIRROR_KEY = 'jbo-nutrition-profile-v1';
    var SAVED_LS = 'jbo-saved-recipes-v1';
    var UI_LS = 'jbo-profile-ui-v1';
    var OWNER_KEY = 'jbo-profile-owner-v1';
    var ID_LS = 'jbo-identity-v1';
    var HEALTH_LS = 'jbo-health-tracker-v1';
    var CLEAR_KEYS = [FIN_LS, ROSTER_KEY, MIRROR_KEY, SAVED_LS, UI_LS,
        ID_LS, HEALTH_LS, 'jbo-my-recipes-v1', 'rg-loved-v1', 'jbo-nutrition-mode-v1',
        'jbo-nutrition-mode-u-v1', 'jbo-saved-titles-v1', 'jbo-claimed-v1',
        'jbo-ts-pending', 'jbo-ts-watch',
        /* Privacy completion (2026-12-08 audit): private copies the
           clear used to leave behind on a shared device -- the
           grocery list, recipe draft text, the submitter's name,
           the recipe edit-token store (a credential: it opens
           /mine and /edit-mine at the inbox), and the Loved
           satellites. The device key is NOT here on purpose: it is
           the device's own identity, not an account copy. */
        'jbo-grocery-v1', 'jbo-grocery-count-v1',
        'jbo-health-feed-v1', 'jbo-health-guide-v1',
        'jbo-recipe-text-v1', 'jbo-recipe-text-v2',
        'jbo-recipe-owner', 'jbo-my-name-v1',
        'rg-loved-code-v1', 'rg-loved-outbox-v1',
        'rg-loved-part-v1', 'rg-loved-reconciled-v1'];
    var CLEAR_SESSION_KEYS = ['jbo-psr-resume-v1', 'jbo-cb-pending-v1',
        'jbo-ms-pending', 'jbo-jv-pending-v1', 'jbo-pending-action:__stream'];

    function lsGet(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
    function Auth() { return window.__jboAuth || null; }
    function signedIn() { var A = Auth(); return !!(A && A.user); }

    /* ---------- transport: the account endpoints, on the Auth
       core's own call (cookie + stored Bearer, the session
       repair's two presentations of the one credential) ---------- */
    function fetchAll() {
        var A = Auth();
        if (!A || !A.user) return Promise.resolve(null);
        return A.call('/profile/account').then(function (res) {
            if (res.status === 200 && res.body && res.body.ok) return res.body.namespaces || {};
            return null;
        }).catch(function () { return null; });
    }
    function syncGet(ns) {
        return fetchAll().then(function (all) {
            if (all === null) return { state: 'fail', version: 0, data: null };
            var row = all[ns];
            if (!row) return { state: 'empty', version: 0, data: null };
            return { state: 'ok', version: row.version || 0, data: row.data || null };
        });
    }
    function syncPut(ns, data, baseVersion) {
        var A = Auth();
        if (!A || !A.user) return Promise.resolve({ status: 0, body: {} });
        return A.call('/profile/account/' + encodeURIComponent(ns), {
            method: 'POST',
            body: JSON.stringify({ baseVersion: baseVersion, data: data }),
        }).catch(function () { return { status: 0, body: {} }; });
    }

    /* ---------- merges: the store's settled rules ---------- */
    function unionArr(a, b) {
        var out = [], seen = {};
        (a || []).concat(b || []).forEach(function (x) {
            if (!seen[x]) { seen[x] = true; out.push(x); }
        });
        return out;
    }
    function mergeFinance(local, remote) {
        local = local || { own: [], watch: [] };
        remote = remote || { own: [], watch: [] };
        /* The per-signal switches' state (2026-12-05) rides the
           same record: the newer change wins whole, so two
           devices never blend halves of two switch settings. */
        var ls = local.sig, rs = remote.sig;
        var sig = !ls ? (rs || null) : !rs ? ls : (((rs.t || 0) > (ls.t || 0)) ? rs : ls);
        /* The cost bases (2026-12-06) ride the same record under
           the same rule as sig: the whole object, newer stamp wins. */
        var lc = local.cost, rc = remote.cost;
        var cost = !lc ? (rc || null) : !rc ? lc : (((rc.t || 0) > (lc.t || 0)) ? rc : lc);
        /* Stamped lists (2026-12-06): each list carries the ms
           stamp of its last edit (watch: wu, own: ou; an absent
           stamp counts as 0). The last value entered wins, whole
           (Johnny's profile law, 2026-12-05): when the stamps
           differ, the newer stamp's list wins WHOLE, so a
           removal propagates instead of being resurrected by a
           union with a copy that still holds the ticker. Equal
           stamps fall back to the union ONLY when both are
           unstamped (0); at equal positive stamps the account
           copy wins whole (round-2 revision, 2026-12-06 — see
           the equal-stamp rule below). */
        /* Equal-stamp rule (revised 2026-12-06, round 2): a union
           at equal stamps can resurrect a removal — the side that
           dropped a ticker and the stale side that still holds it
           are indistinguishable to a union, and the stale side
           always wins it back. So: equal stamps with BOTH stamps
           unstamped (0) still union — that is the genuine legacy
           case, neither side carrying edit provenance, and losing
           a ticker there would be worse. Equal POSITIVE stamps
           mean both sides claim the same last edit; the account
           (remote) copy wins WHOLE, because the account record is
           the single source and a removal recorded there must
           stand. Newer stamp still wins whole, as before. */
        var lou = local.ou || 0, rou = remote.ou || 0;
        var own = lou > rou ? (local.own || []) : rou > lou ? (remote.own || []) : (lou === 0 ? unionArr(remote.own, local.own) : (remote.own || []));
        var ou = Math.max(lou, rou);
        var lwu = local.wu || 0, rwu = remote.wu || 0;
        var watch = lwu > rwu ? (local.watch || []) : rwu > lwu ? (remote.watch || []) : (lwu === 0 ? unionArr(remote.watch, local.watch) : (remote.watch || []));
        var wu = Math.max(lwu, rwu);
        return {
            v: 1,
            own: coveredOnly(own),
            watch: coveredOnly(watch),
            sig: sig,
            cost: cost,
            wu: wu,
            ou: ou,
        };
    }
    /* ---------- the covered-ticker universe (2026-12-05) ----------
       The watch list may only hold stocks the site covers: the
       Finance chart's own key set — finance-chart-first.json's
       latest map (every series the picker serves) minus the
       futures band's keys, which are instruments, not stocks
       (183 - 17 = the 166 stocks, VTI among them). Loaded once,
       cached on the device, read by the profile sheet's
       add-a-ticker check, by the sheet's prune pass, and by the
       finance merge above — so a symbol the site does not cover
       can neither be added nor ride a sync back onto the list. */
    var COVERED_BAND = { BTC: 1, SPX: 1, IXIC: 1, DOW: 1, RUT: 1, VIX: 1, TNX: 1, DOLLAR: 1, EURO: 1, GOLD: 1, SILVER: 1, COPPER: 1, OIL: 1, BRENT: 1, NATGAS: 1, CORN: 1, WHEAT: 1 };
    var COVERED_LS = 'jbo-covered-tickers-v1';
    var coveredSet = null;    // {KEY: 1} once known
    var coveredReady = null;  // Promise<boolean>: coveredSet usable
    (function coveredInit() {
        try {
            var c = lsGet(COVERED_LS);
            if (c && Array.isArray(c.keys) && c.keys.length) {
                coveredSet = {};
                c.keys.forEach(function (k) { coveredSet[k] = 1; });
            }
        } catch (e) {}
        coveredReady = fetch('/finance-chart-first.json').then(function (r) { return r.json(); }).then(function (d) {
            var ks = d && d.latest ? Object.keys(d.latest) : [];
            var set = {};
            ks.forEach(function (k) { if (!COVERED_BAND[k]) set[k] = 1; });
            if (Object.keys(set).length) {
                coveredSet = set;
                try { lsSet(COVERED_LS, { t: Date.now(), keys: Object.keys(set) }); } catch (e) {}
                return true;
            }
            return !!coveredSet;
        }).catch(function () { return !!coveredSet; });
    })();
    function coveredHas(k) {
        if (!coveredSet) return null;   // not known yet
        return !!coveredSet[k];
    }
    function coveredOnly(list) {
        if (!coveredSet) return list || [];
        /* The member's own submissions stand beside the covered
           universe (see the block below): while that set is
           unknown this filter stands down whole, exactly as it
           does while the universe itself is unknown — the merge
           runs again when the set lands. */
        if (!mineSet) { mineRefresh(); return list || []; }
        return (list || []).filter(function (k) { return !!coveredSet[k] || !!mineSet[k]; });
    }
    window.__jboCovered = {
        has: coveredHas,
        ready: function () { return coveredReady; },
        keys: function () { return coveredSet ? Object.keys(coveredSet) : []; },
    };
    /* ---------- the member's own ticker submissions (2026-12-10) ----------
       A submitted ticker is uncovered by definition until its
       add publishes — the submission door refuses symbols the
       site already carries — yet the site's promise is that it
       stands in the submitter's watch list from submit to
       publish ("when he approves it, the ticker is added with
       its full history"). So both prune paths — the merge filter
       above and the profile sheet's prune — also spare any
       symbol backed by the member's own submission in pending
       or approved-not-yet-published state, read from
       GET /tickers/mine. The set is cached on the device per
       member (the covered cache's own pattern); while it is
       unknown the prunes stand down rather than guess — a prune
       deferred still runs on the next cycle, a submission
       stripped is the promise broken. A rejected submission
       spares nothing, and a published one no longer needs to:
       publication makes it covered. */
    var MINE_LS = 'jbo-my-tickers-v1';
    var mineSet = null;      // {KEY: 1} once known for the signed-in member
    var mineUid = null;      // the member id mineSet belongs to
    var minePromise = null;  // the in-flight /tickers/mine read
    var mineFailedAt = 0;    // the last failed read (30 s backoff)
    function mineBuildSet(subs) {
        var set = {};
        (subs || []).forEach(function (s) {
            if (!s || !s.symbol) return;
            if (s.status === 'pending' ||
                (s.status === 'approved' && s.add_state !== 'published')) {
                set[s.symbol] = 1;
            }
        });
        return set;
    }
    function mineSeed(uid) {
        try {
            var c = lsGet(MINE_LS);
            if (c && String(c.uid) === String(uid) && Array.isArray(c.keys)) {
                var set = {};
                c.keys.forEach(function (k) { set[k] = 1; });
                mineSet = set; mineUid = uid;
            }
        } catch (e) {}
    }
    function mineRefresh(force) {
        var A = Auth();
        if (!A || !A.user) return Promise.resolve(false);
        var uid = A.user.id;
        if (minePromise) return minePromise;
        if (!force && mineSet && mineUid === uid) return Promise.resolve(true);
        if (!force && mineFailedAt && Date.now() - mineFailedAt < 30000) return Promise.resolve(false);
        if (mineUid !== uid) { mineSet = null; mineUid = null; mineSeed(uid); }
        var wasKnown = !!mineSet;
        var before = mineSet ? Object.keys(mineSet).sort().join(',') : null;
        minePromise = A.call('/tickers/mine').then(function (res) {
            minePromise = null;
            if (res.status === 200 && res.body && Array.isArray(res.body.submissions)) {
                var set = mineBuildSet(res.body.submissions);
                mineSet = set; mineUid = uid; mineFailedAt = 0;
                try { lsSet(MINE_LS, { uid: uid, t: Date.now(), keys: Object.keys(set) }); } catch (e) {}
                /* A set that lands — or changes — after a merge
                   ran blind re-runs the finance cycle, so the
                   deferred prune and the sparing both take
                   effect instead of waiting on some later edit. */
                if (!wasKnown || before !== Object.keys(set).sort().join(',')) changed('finance');
                return true;
            }
            mineFailedAt = Date.now();
            return false;
        }).catch(function () {
            minePromise = null;
            mineFailedAt = Date.now();
            return false;
        });
        return minePromise;
    }
    /* Sign-out: the departed member's set judges nothing more.
       The set reads as known-empty, so the prunes behave exactly
       as they did before submissions existed. */
    function mineReset() {
        mineSet = {}; mineUid = null;
        try { lsSet(MINE_LS, { uid: null, t: Date.now(), keys: [] }); } catch (e) {}
    }
    window.__jboMine = {
        has: function (k) { return !!(mineSet && mineSet[k]); },
        known: function () { return !!mineSet; },
        ready: function () { return mineRefresh(false); },
        refresh: function () { return mineRefresh(true); },
    };
    function entryName(e) { return ((e && e.name) || '').trim(); }
    function entrySig(e) { return [e && e.age, e && e.sex, e && e.weightLb, e && e.heightFt, e && e.heightIn, e && e.activity].join('|'); }
    /* The write stamp every editor puts on the entry it saves
       (u: ms epoch). A profile follows whatever was last put in,
       wherever it was put in (Johnny, 2026-12-05) — so a merge
       resolves two copies of the SAME person by the stamp, never
       by which side of the merge they sat on. An unstamped copy
       counts as oldest: it yields to any stamped edit, and the
       account's copy breaks an unstamped tie. */
    function entryU(e) { return (e && typeof e.u === 'number' && isFinite(e.u)) ? e.u : 0; }
    /* The personal layer's roster merge, carried here for pages
       that have no personal layer: named entries union by name,
       unnamed by signature; the account's active name wins the
       active slot when both sides name one. A named entry held
       on both sides is one person: the newer-stamped copy's
       fields win, in place. The two sides' active entries, when
       both are unnamed, are likewise the same person's own
       profile: newer stamp wins the slot, an older-stamped local
       copy is that person's stale copy and is not kept, and an
       equal-stamp copy with different numbers is kept in the
       list, never dropped silently. */
    function mergeRosters(local, remote) {
        if (!remote) return local || null;
        if (!local || !local.list || !local.list.length) return remote;
        var list = (remote.list || []).slice();
        var byName = {}, sigs = {};
        list.forEach(function (e, i) { var n = entryName(e); if (n && !(n in byName)) byName[n] = i; sigs[entrySig(e)] = true; });
        var activeIdx = Math.min(remote.active || 0, Math.max(0, list.length - 1));
        var localActive = (local.list || [])[Math.min(local.active || 0, Math.max(0, (local.list || []).length - 1))];
        (local.list || []).forEach(function (e) {
            var n = entryName(e);
            if (n) {
                if (n in byName) { var i = byName[n]; if (entryU(e) > entryU(list[i])) list[i] = e; }
                else { byName[n] = list.length; list.push(e); }
            } else if (e === localActive && list[activeIdx] && !entryName(list[activeIdx])) {
                var lu = entryU(e), ru = entryU(list[activeIdx]);
                if (lu > ru) list[activeIdx] = e;
                else if (lu === ru && entrySig(e) !== entrySig(list[activeIdx])) { list.push(e); sigs[entrySig(e)] = true; }
            }
            else if (!sigs[entrySig(e)]) { list.push(e); sigs[entrySig(e)] = true; }
        });
        return { list: list, active: activeIdx };
    }
    function mergeCooking(local, remote) {
        local = local || { v: 1, tint: null, roster: null, saved: [] };
        if (!remote) return local;
        return {
            v: 1,
            tint: remote.tint || local.tint || null,
            roster: mergeRosters(local.roster, remote.roster),
            saved: unionArr(remote.saved, local.saved),
        };
    }

    /* ---------- local reads + applies ---------- */
    function finLocal() {
        var m = lsGet(FIN_LS) || {};
        return { v: 1, own: m.own || [], watch: m.watch || [], sig: (m.sig && typeof m.sig === "object") ? m.sig : null, cost: (m.cost && typeof m.cost === "object") ? m.cost : null, wu: m.wu || 0, ou: m.ou || 0 };
    }
    function applyFinance(p) {
        var m = lsGet(FIN_LS) || {};
        m.own = p.own || []; m.watch = p.watch || [];
        m.wu = p.wu || 0; m.ou = p.ou || 0;
        if (p.sig) m.sig = p.sig;
        if (p.cost) m.cost = p.cost;
        lsSet(FIN_LS, m);
        document.dispatchEvent(new CustomEvent('jbo-profile', { detail: { source: 'account-sync' } }));
    }
    function cookingLocal() {
        var ui = lsGet(UI_LS) || {};
        return { v: 1, tint: ui.tint || null, roster: lsGet(ROSTER_KEY), saved: lsGet(SAVED_LS) || [] };
    }
    function writeMirrorFor(roster) {
        var e = roster && roster.list && roster.list[Math.min(roster.active || 0, roster.list.length - 1)];
        if (!e) { lsDel(MIRROR_KEY); return; }
        lsSet(MIRROR_KEY, { age: e.age, sex: e.sex, weightLb: e.weightLb, heightFt: e.heightFt, heightIn: e.heightIn, activity: e.activity });
    }
    function applyCooking(p) {
        if (p.roster) { lsSet(ROSTER_KEY, p.roster); writeMirrorFor(p.roster); }
        if (p.saved) lsSet(SAVED_LS, p.saved);
        if (p.tint) { var ui = lsGet(UI_LS) || {}; if (ui.tint !== p.tint) { ui.tint = p.tint; lsSet(UI_LS, ui); } }
        document.dispatchEvent(new CustomEvent('jbo-profile', { detail: { source: 'account-sync' } }));
    }
    /* The identity namespace (2026-12-06): the member's bio —
       the one field of the record a member publishes about
       themselves. The payload is {v:1, bio:{text, t}} and rides
       the stamp discipline of the finance record's whole-object
       fields: the newer-stamped bio wins whole, so a bio cleared
       on one device clears everywhere and an older copy can
       never resurrect it. */
    function identityShape(d) {
        var b = (d && d.bio) || {};
        return { v: 1, bio: {
            text: typeof b.text === 'string' ? b.text : '',
            t: typeof b.t === 'number' ? b.t : 0,
        } };
    }
    function identityLocal() { return identityShape(lsGet(ID_LS)); }
    function mergeIdentity(local, remote) {
        var r = identityShape(remote);
        return r.bio.t > local.bio.t ? r : local;
    }
    function applyIdentity(p) {
        lsSet(ID_LS, identityShape(p));
        document.dispatchEvent(new CustomEvent('jbo-profile', { detail: { source: 'account-sync', ns: 'identity' } }));
    }
    function identityHasContent(p) {
        return !!(p && p.bio && p.bio.text);
    }
    function cookingHasContent(p) {
        return !!((p.roster && p.roster.list && p.roster.list.length) || (p.saved && p.saved.length));
    }
    function financeHasContent(p) {
        return !!((p.own && p.own.length) || (p.watch && p.watch.length) || p.sig || (p.cost && p.cost.items && Object.keys(p.cost.items).length));
    }

    /* The health namespace (2026-12-07): the member's private
       exercise & lifestyle tracker. The payload is one stamped
       object ({v:1, u, unit, weeks, standingId, standingMonday,
       log, habits}) and rides the identity namespace's rule: the
       newer stamp wins whole, an equal stamp yields to the
       account copy — so a removed habit or a cleared tick can
       never be resurrected by a stale device copy, the failure
       the finance record's equal-stamp rule was written to end. */
    function healthShape(d) {
        d = (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
        return {
            v: 1,
            u: (typeof d.u === 'number' && isFinite(d.u)) ? d.u : 0,
            unit: d.unit === 'kg' ? 'kg' : 'lb',
            weeks: Array.isArray(d.weeks) ? d.weeks : [],
            standingId: typeof d.standingId === 'string' ? d.standingId : '',
            standingMonday: typeof d.standingMonday === 'string' ? d.standingMonday : '',
            log: (d.log && typeof d.log === 'object' && !Array.isArray(d.log)) ? d.log : {},
            habits: Array.isArray(d.habits) ? d.habits : [],
            supplements: Array.isArray(d.supplements) ? d.supplements : [],
            facts: (d.facts && typeof d.facts === 'object' && !Array.isArray(d.facts)) ? d.facts : null,
            days: (d.days && typeof d.days === 'object' && !Array.isArray(d.days)) ? d.days : {},
        };
    }
    function healthLocal() { return healthShape(lsGet(HEALTH_LS)); }
    function mergeHealth(local, remote) {
        if (!remote) return local;
        var r = healthShape(remote);
        return r.u >= local.u ? r : local;
    }
    function applyHealth(p) {
        lsSet(HEALTH_LS, healthShape(p));
        document.dispatchEvent(new CustomEvent('jbo-profile', { detail: { source: 'account-sync', ns: 'health' } }));
    }
    function healthHasContent(p) {
        return !!((p.weeks && p.weeks.length) || (p.habits && p.habits.length) || (p.log && Object.keys(p.log).length) || (p.supplements && p.supplements.length) || p.facts || (p.days && Object.keys(p.days).length));
    }

    /* ---------- the pull–merge–apply–write-back cycle ---------- */
    var ADAPTERS = {
        finance: { local: finLocal, merge: mergeFinance, apply: applyFinance, has: financeHasContent },
        cooking: { local: cookingLocal, merge: mergeCooking, apply: applyCooking, has: cookingHasContent },
        identity: { local: identityLocal, merge: mergeIdentity, apply: applyIdentity, has: identityHasContent },
        health: { local: healthLocal, merge: mergeHealth, apply: applyHealth, has: healthHasContent },
    };
    var drivers = {};   // ns -> { pull: () -> Promise<boolean> }
    var settled = {};   // ns -> Promise<boolean> of the last cycle
    function layerPresent() { return !!document.getElementById('jboProfileLayer'); }

    var lastSynced = {};   // ns -> JSON of the payload last reconciled with the account
    /* Per-namespace cycle serialization (2026-12-06): at most one
       cycle per namespace runs at a time. A call that arrives while
       a cycle for that namespace is in flight does not start a
       second, racing cycle (the source of the 409 storms the
       checker observed); it marks a pending re-run and returns the
       in-flight promise. When the running cycle settles, exactly
       one more cycle runs if a re-run is pending, and that cycle
       reads the then-current local state, so no write is lost. */
    var cycleInFlight = {};   // ns -> Promise<boolean> of the running cycle
    var cyclePending = {};    // ns -> true when a re-run is owed
    function cycle(ns) {
        if (!ADAPTERS[ns]) return Promise.resolve(true);
        if (cycleInFlight[ns]) {
            cyclePending[ns] = true;
            return cycleInFlight[ns];
        }
        var tracked = cycleOnce(ns).then(function (result) {
            delete cycleInFlight[ns];
            if (cyclePending[ns]) {
                cyclePending[ns] = false;
                return cycle(ns);
            }
            return result;
        }, function () {
            delete cycleInFlight[ns];
            if (cyclePending[ns]) {
                cyclePending[ns] = false;
                return cycle(ns);
            }
            return false;
        });
        cycleInFlight[ns] = tracked;
        return tracked;
    }
    function cycleOnce(ns) {
        var ad = ADAPTERS[ns];
        if (!ad) return Promise.resolve(true);
        return syncGet(ns).then(function (r) {
            if (r.state === 'fail') return false;
            var local = ad.local();
            if (r.state === 'empty') {
                if (!ad.has(local)) { lastSynced[ns] = JSON.stringify(local); return true; }
                /* Migration: the account holds nothing yet — the
                   device's copy seeds it, whole. */
                return syncPut(ns, local, 0).then(function (res) {
                    if (res.status === 200) lastSynced[ns] = JSON.stringify(local);
                    return res.status === 200;
                });
            }
            var merged = ad.merge(local, r.data);
            ad.apply(merged);
            /* lastSynced honesty (2026-12-06): lastSynced[ns] is
               recorded ONLY when the namespace is genuinely
               reconciled with the account — here, when the merged
               payload already equals the remote row's data (no put
               needed), and below only when a syncPut returns 200
               (including the 409-retry path's second put). On ANY
               failure return it is left at its previous value, so
               the 1.5 s mirror watcher still sees finLocal()
               differ from lastSynced and re-triggers changed(),
               retrying the write until it lands, instead of the
               write being silently dropped. */
            if (JSON.stringify(merged) === JSON.stringify(r.data)) { lastSynced[ns] = JSON.stringify(merged); return true; }
            return syncPut(ns, merged, r.version).then(function (res) {
                if (res.status === 200) { lastSynced[ns] = JSON.stringify(merged); return true; }
                if (res.status === 409) {
                    /* Someone wrote between read and write: one
                       more cycle against the fresh row. */
                    return syncGet(ns).then(function (r2) {
                        if (r2.state !== 'ok') return false;
                        var m2 = ad.merge(ad.local(), r2.data);
                        ad.apply(m2);
                        return syncPut(ns, m2, r2.version).then(function (res2) {
                            if (res2.status === 200) lastSynced[ns] = JSON.stringify(m2);
                            return res2.status === 200;
                        });
                    });
                }
                return false;
            });
        }).catch(function () { return false; });
    }

    function pullNamespace(ns) {
        if (!signedIn()) return Promise.resolve(true);
        if (drivers[ns]) return drivers[ns].pull();
        if (ns === 'cooking' && layerPresent()) {
            if (typeof window.__jboLayerAccountPull === 'function') return window.__jboLayerAccountPull();
            return Promise.resolve(true);
        }
        if (!ADAPTERS[ns]) return Promise.resolve(true);
        if (!settled[ns]) settled[ns] = cycle(ns);
        return settled[ns];
    }
    function kickPulls() {
        settled = {};
        var ps = ['finance', 'jv', 'identity', 'health'].map(pullNamespace);
        ps.push(pullNamespace('cooking'));
        ps.push(usageRestore());
        return Promise.all(ps);
    }
    var changeTimers = {};
    function changed(ns) {
        if (!signedIn()) return;
        if (drivers[ns] || (ns === 'cooking' && layerPresent())) return;
        if (!ADAPTERS[ns]) return;
        if (changeTimers[ns]) clearTimeout(changeTimers[ns]);
        changeTimers[ns] = setTimeout(function () {
            settled[ns] = cycle(ns);
        }, 600);
    }
    /* flush(ns): run a namespace's cycle NOW, cancelling its
       debounce (2026-12-07 escalation). changed() waits 600 ms
       before its cycle even starts, and the cycle's first act is
       a full account read — so a user-authored write sat in the
       device mirror alone for the better part of a second, in a
       store that an auth settle's device-clear can wipe. A Save
       press that hands its payload to flush() puts the write on
       the wire immediately; the mirror becomes a cache again,
       not the only copy. Same guards as changed(). */
    function flush(ns) {
        if (!signedIn()) return Promise.resolve(false);
        if (drivers[ns] || (ns === 'cooking' && layerPresent())) return Promise.resolve(true);
        if (!ADAPTERS[ns]) return Promise.resolve(true);
        if (changeTimers[ns]) { clearTimeout(changeTimers[ns]); delete changeTimers[ns]; }
        settled[ns] = cycle(ns);
        return settled[ns];
    }

    /* ---------- sign-out: the device keeps nothing account-bound -- */
    var prevUser; // undefined until the first settle
    function ownerId() {
        try { return localStorage.getItem(OWNER_KEY) || ''; } catch (e) { return ''; }
    }
    function setOwnerId(id) {
        try {
            if (id) localStorage.setItem(OWNER_KEY, String(id));
            else localStorage.removeItem(OWNER_KEY);
        } catch (e) {}
    }
    function clearDevice() {
        CLEAR_KEYS.forEach(lsDel);
        CLEAR_SESSION_KEYS.forEach(function (k) {
            try { sessionStorage.removeItem(k); } catch (e) {}
        });
        settled = {};
        document.dispatchEvent(new CustomEvent('jbo-profile', { detail: { source: 'account-signout' } }));
    }
    /* The local profile caches carry the id of the account they
       belong to. A settle must reconcile that provenance BEFORE
       any pull can merge the local copy: a copy stamped for one
       account is discarded whole when a different account (or no
       account) settles, so it can neither render nor seed/merge
       into the wrong record. An unstamped copy is the legacy
       device-local case and keeps the settled first-sign-in
       migration semantics; the first signed-in settle stamps it. */
    function reconcileOwner(u, wasUser) {
        var oid = ownerId();
        if (!u) {
            if (oid) { clearDevice(); setOwnerId(null); }
            return;
        }
        if ((oid && oid !== String(u.id)) ||
            (wasUser && wasUser.id != null && String(wasUser.id) !== String(u.id))) {
            clearDevice();
        }
        setOwnerId(u.id);
    }
    function watchAuth(tries) {
        var A = Auth();
        if (A && A.on) {
            A.on(function (u) {
                var was = prevUser;
                if (u) {
                    reconcileOwner(u, was);
                    prevUser = u;
                    mineRefresh();
                    kickPulls().then(function () {
                        document.dispatchEvent(new CustomEvent('jbo-identity'));
                    });
                } else if (was || ownerId()) {
                    prevUser = u;
                    mineReset();
                    /* A real sign-out (a settled user became no
                       user), or a signed-out settle on a device
                       still holding a stamped account copy (its
                       token died between visits): either way the
                       account-bound copy leaves the device, and
                       the owner stamp is consumed by the clear:
                       anything written while signed out starts
                       unstamped, as this device's own local data,
                       never as the departed account's. */
                    clearDevice();
                    setOwnerId(null);
                }
            });
            if (A.user) { prevUser = A.user; reconcileOwner(A.user); mineRefresh(); kickPulls(); }
            return;
        }
        if (tries < 50) setTimeout(function () { watchAuth(tries + 1); }, 200);
    }
    watchAuth(0);

    /* ---------- the finance mirror watcher: any surface's write
       (the Finance page's own store block included) converges to
       the account while signed in. The comparison is against the
       payload this engine last reconciled with the account, not
       against the previous raw read: the page's own boot can
       persist its device-store state AFTER the settle pull has
       applied the account union (a race a raw-transition watch
       misses once its first tick has passed), and a local copy
       that differs from the reconciled payload — in either
       direction — is exactly what a new cycle exists to merge. */
    var lastFinRaw = null;
    /* The retry watch for the engine's other namespaces
       (2026-12-07): the finance watch below exists so a write
       that fails once is retried until it lands — but it only
       ever watched finance. The identity cycle (the member's
       bio) had no watcher: one failed attempt (a dropped
       request, a 5xx) stranded the write in the device copy for
       the rest of the session — the sheet showed the bio from
       that copy while the account record, the one the member
       card reads, stayed empty, and no identity row was ever
       written. Watch the other engine-driven namespaces the
       same way: a local copy that differs from the payload
       last reconciled with the account, or that moved since
       the last tick, re-triggers its cycle until it lands. */
    var WATCH_NS = { identity: null, cooking: null, health: null };
    setInterval(function () {
        if (!signedIn()) return;
        for (var wns in WATCH_NS) {
            if (drivers[wns]) continue;
            if (wns === 'cooking' && layerPresent()) continue;
            var cur = null;
            try { cur = JSON.stringify(ADAPTERS[wns].local()); }
            catch (e) {}
            if (cur === null) continue;
            if ((lastSynced[wns] && cur !== lastSynced[wns]) ||
                (WATCH_NS[wns] !== null && cur !== WATCH_NS[wns])) {
                changed(wns);
            }
            WATCH_NS[wns] = cur;
        }
        var raw = null;
        try { raw = localStorage.getItem(FIN_LS); } catch (e) {}
        if (lastSynced.finance) {
            if (JSON.stringify(finLocal()) !== lastSynced.finance) changed('finance');
            return;
        }
        if (lastFinRaw === null) { lastFinRaw = raw; return; }
        if (raw !== lastFinRaw) { lastFinRaw = raw; changed('finance'); }
    }, 1500);

    /* ---------- the usage counting choice (2026-12-09) ----------
       The "don't count this device" choice lives on the ACCOUNT
       (the profile store's usage namespace: exactly {v:1,
       nocount, t}); the device flag (localStorage jbo-nocount-v1,
       the beacon's gate 2) is only its on-device cache — the
       cache alone did not stick (browser storage partitions and
       eviction lose it), so the account record is the durable
       copy. On every signed-in settle, kickPulls reads the record
       once: nocount true with the device flag unset restores the
       flag. Restore NEVER clears the flag — only an explicit
       toggle press in the Admin module clears it, and that press
       writes the account too. Sign-out leaves both alone: the
       flag is not in CLEAR_KEYS and the record is the account's. */
    var USAGE_FLAG = 'jbo-nocount-v1';
    var usageAcct = null; // null until read: { nocount, version }
    function usageDeviceFlag() {
        try { return localStorage.getItem(USAGE_FLAG) === '1'; } catch (e) { return false; }
    }
    function usageRestore() {
        if (!signedIn()) return Promise.resolve(false);
        return syncGet('usage').then(function (r) {
            if (r.state === 'ok' && r.data) {
                usageAcct = { nocount: r.data.nocount === true, version: r.version || 0 };
                if (usageAcct.nocount && !usageDeviceFlag()) {
                    try { localStorage.setItem(USAGE_FLAG, '1'); } catch (e) {}
                }
            } else if (r.state === 'empty') {
                usageAcct = { nocount: false, version: 0 };
            }
            return true;
        }).catch(function () { return false; });
    }
    function usageWrite(nocount) {
        var data = { v: 1, nocount: !!nocount, t: Date.now() };
        if (!signedIn()) return Promise.resolve(false);
        function put(bv) { return syncPut('usage', data, bv); }
        function adopt(res, bv) {
            if (res.status === 200) {
                usageAcct = { nocount: data.nocount,
                    version: (res.body && res.body.version) || (bv + 1) };
                return true;
            }
            if (res.status === 409 && res.body &&
                typeof res.body.version === 'number') {
                /* A press is the member's explicit word: adopt the
                   current version and write over it, once. */
                return put(res.body.version).then(function (res2) {
                    if (res2.status === 200) {
                        usageAcct = { nocount: data.nocount,
                            version: (res2.body && res2.body.version) ||
                                (res.body.version + 1) };
                        return true;
                    }
                    return false;
                });
            }
            return false;
        }
        if (usageAcct) return put(usageAcct.version).then(function (res) {
            return adopt(res, usageAcct.version);
        }).catch(function () { return false; });
        return syncGet('usage').then(function (r) {
            var bv = 0;
            if (r.state === 'ok') {
                usageAcct = { nocount: !!(r.data && r.data.nocount === true), version: r.version || 0 };
                bv = usageAcct.version;
            } else if (r.state === 'empty') {
                usageAcct = { nocount: false, version: 0 };
            } else return false;
            return put(bv).then(function (res) { return adopt(res, bv); });
        }).catch(function () { return false; });
    }
    window.__jboUsageChoice = {
        deviceFlag: usageDeviceFlag,
        /* The account's nocount value, or null while unknown. */
        account: function () { return usageAcct ? usageAcct.nocount : null; },
        /* One explicit toggle press: the device flag flips at
           once; the account write follows when a session exists
           (without one, the flag alone moves). Resolves true when
           everything the press asked for landed. */
        set: function (nocount) {
            try {
                if (nocount) localStorage.setItem(USAGE_FLAG, '1');
                else localStorage.removeItem(USAGE_FLAG);
            } catch (e) {}
            if (!signedIn()) return Promise.resolve(true);
            return usageWrite(nocount);
        },
    };

    window.__jboAccountSync = {
        get: syncGet,
        put: syncPut,
        pullNamespace: pullNamespace,
        kick: kickPulls,
        changed: changed,
        flush: flush,
        signedIn: signedIn,
        ownerId: ownerId,
        localVisible: function () {
            var A = Auth();
            if (!A || A.user === undefined || !A.user) return false;
            var oid = ownerId();
            return !oid || oid === String(A.user.id);
        },
        registerDriver: function (ns, drv) { if (ns && drv && typeof drv.pull === 'function') drivers[ns] = drv; },
    };
    window.__jboAccountPull = function (ns) { return pullNamespace(ns || 'cooking'); };
})();

/* =====================================================================
   PROFILE SHEET — shared core styles (2026-12-05). The sheet's CSS
   rides the widget so the sheet renders identically on every page.
   ===================================================================== */
(function () {
    var el = document.createElement('style');
    el.setAttribute('data-jbo-psr', '1');
    el.textContent = "/* ===== Profile sheet v2 (approved mock, 2026-12-04) ===== */\n.psr-scrim{position:fixed;inset:0;z-index:4000;display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:5vh 14px 6vh;background:rgba(4,6,10,.62);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}\n/* Scroll-smear class fix (2026-12-05): NO backdrop-filter on .psr-sheet. The sheet rides the scrim's own scroll, so on iOS every scroll frame re-blurred and re-composited the whole sheet and its sections double-painted (the ghosting in Johnny's recording) - the same engine the Finance holdings card's note documents. Since 2026-12-06 the sheet's background composites to fully opaque (the card colour layered over the page background colour), so the removal is invisible; the scrim keeps its own static blur. Glass blur stays for small transient popups only. */\n.psr-sheet{position:relative;width:min(600px,100%);border-radius:28px;padding:22px 22px 16px;color:var(--text-color);background:linear-gradient(165deg,rgba(255,255,255,.14),rgba(255,255,255,.05) 42%,rgba(255,255,255,.09)),linear-gradient(var(--card-bg),var(--card-bg)),var(--bg-color,#07090e);border:1px solid rgba(255,255,255,.28);box-shadow:0 30px 70px -18px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.35)}\nhtml.light-mode .psr-scrim{background:rgba(74,66,48,.48)}\nhtml.light-mode .psr-sheet{background:linear-gradient(165deg,rgba(255,255,255,.92),rgba(255,255,255,.78) 45%,rgba(255,255,255,.85)),linear-gradient(var(--card-bg),var(--card-bg)),var(--bg-color,#F7F1E3);border-color:rgba(20,30,40,.12);box-shadow:0 30px 70px -22px rgba(30,40,60,.35),inset 0 1px 0 rgba(255,255,255,.8)}\n.psr-head{display:flex;flex-direction:column;align-items:center;text-align:center;gap:0}.psr-head>.psr-headbar{position:relative;display:flex;flex-direction:row;align-items:center;justify-content:space-between;width:100%;min-height:36px}.psr-headbar .psr-x{margin-left:auto}.psr-head>span{display:inline-flex;flex:none}.psr-head>div{display:flex;flex-direction:column;align-items:center}\n.psr-ava{width:68px;height:68px;border-radius:50%;object-fit:cover;flex:none;border:1px solid rgba(255,255,255,.4);box-shadow:0 6px 18px -6px rgba(0,0,0,.45)}\n.psr-ava-fallback{width:68px;height:68px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-size:1.3rem;font-weight:700;background:var(--badge-bg);color:var(--subtext-color);border:1px solid var(--border-color)}\n.psr-title{font-family:inherit;font-size:.72rem;font-weight:650;letter-spacing:.22em;text-transform:uppercase;color:var(--subtext-color);margin:0;border:0;padding:0;line-height:1.25;text-align:center;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);white-space:nowrap}@media (max-width:380px){.psr-title{letter-spacing:.12em}}\n.psr-name{font-family:Georgia,'Times New Roman',serif;font-size:2.05rem;font-weight:700;letter-spacing:-.01em;line-height:1.12;margin-top:10px}\n.psr-acct{font-size:.84rem;color:var(--subtext-color);margin-top:1px}\n.psr-x{position:relative;margin:0;flex:none;width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,.30);background:linear-gradient(165deg,rgba(255,255,255,.16),rgba(255,255,255,.06) 42%,rgba(255,255,255,.10)),color-mix(in srgb,var(--card-bg) 78%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 8px 20px -10px rgba(0,0,0,.50);color:var(--text-color);font-size:1rem;cursor:pointer;touch-action:manipulation}\n.psr-x:active{transform:scale(.96)}\n.psr-groupcard{margin-top:18px;border:1px solid color-mix(in srgb,var(--text-color) 22%,transparent);border-radius:20px;background:color-mix(in srgb,var(--text-color) 6%,var(--card-bg));box-shadow:inset 0 1px 0 color-mix(in srgb,var(--text-color) 10%,transparent);overflow:hidden}\n.psr-group-head{margin:0;padding:11px 16px 9px;border-bottom:1px solid var(--border-color)}\n.psr-group-name{font-size:1.06rem;font-weight:700;letter-spacing:-.01em;margin:0}\n.psr-group-line{font-size:.86rem;color:var(--subtext-color);margin:2px 0 0}\n.psr-sec{padding:9px 16px 10px}\n.psr-sec + .psr-sec{border-top:1px solid var(--border-color)}\n.psr-card-head{display:flex;align-items:baseline;gap:10px;width:100%;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:0;touch-action:manipulation}\n.psr-card-title{font-size:.98rem;font-weight:650}\n.psr-card-state{margin-left:auto;font-size:.86rem;color:var(--subtext-color);text-align:right}\n.psr-chev{color:var(--subtext-color);font-size:.85rem;flex:none}\n.psr-body{margin-top:6px}\n.psr-groc-list{list-style:none;margin:6px 0 0;padding:0}\n.psr-groc-item{display:flex;align-items:center;gap:10px;padding:6px 2px;border-top:1px solid var(--border-color);font-size:.93rem}\n.psr-groc-item:first-child{border-top:0}\n.psr-groc-item input[type=checkbox]{width:18px;height:18px;flex:none;margin:0;accent-color:var(--link-color);cursor:pointer;touch-action:manipulation}\n.psr-groc-item.done .psr-groc-name{color:var(--subtext-color);text-decoration:line-through}\n.psr-groc-qty{color:var(--subtext-color)}\n.psr-groc-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}\n.psr-groc-chip{display:inline-flex;align-items:center;gap:4px;font-size:.8rem;font-weight:600;padding:.2rem .3rem .2rem .6rem;border-radius:999px;background:var(--badge-bg);color:var(--text-color)}\n.psr-groc-chip button{border:0;background:transparent;color:var(--subtext-color);font:inherit;cursor:pointer;padding:0 .3rem;touch-action:manipulation}\n.psr-list .psr-chev{margin-left:auto;flex:none}\n.psr-list .psr-chip + .psr-chev{margin-left:0}\n.psr-sheet #nutrition-profile #profile-activity{font-size:.92rem;padding-left:.6rem;padding-right:1.35rem}\n.psr-groc-group{margin:10px 0 2px;font-size:.78rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--subtext-color)}\n.psr-line{font-size:.92rem;line-height:1.5}\n.psr-sub{font-size:.84rem;color:var(--subtext-color);line-height:1.45;margin-top:2px}\n.psr-btn{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:.45rem .9rem;border-radius:999px;border:1px solid rgba(255,255,255,.30);background:linear-gradient(165deg,rgba(255,255,255,.16),rgba(255,255,255,.06) 42%,rgba(255,255,255,.10)),color-mix(in srgb,var(--card-bg) 78%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 8px 20px -10px rgba(0,0,0,.50);color:var(--text-color);font:inherit;font-size:.88rem;font-weight:600;cursor:pointer;touch-action:manipulation}\n.psr-btn:active{transform:scale(.96)}\n.psr-btn-main,.psr-btn-primary{background:linear-gradient(165deg,rgba(255,255,255,.24),rgba(255,255,255,.07) 45%,rgba(255,255,255,.14)),var(--text-color);color:var(--bg-color);border-color:rgba(255,255,255,.35);box-shadow:inset 0 1px 0 rgba(255,255,255,.40),0 10px 22px -10px rgba(0,0,0,.55)}\n/* Profile sheet buttons in the sheet's own glass material (2026-12-07): the 165deg sheen, bright border and inset top light of .psr-sheet/.pci-bubble, no backdrop-filter (the sheet's documented iOS scroll rule). .psr-mini had no rule at all and rendered as raw browser buttons. */\n.psr-mini{display:inline-flex;align-items:center;gap:6px;padding:.42rem .85rem;border-radius:999px;border:1px solid rgba(255,255,255,.30);background:linear-gradient(165deg,rgba(255,255,255,.16),rgba(255,255,255,.06) 42%,rgba(255,255,255,.10)),color-mix(in srgb,var(--card-bg) 78%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 8px 20px -10px rgba(0,0,0,.50);color:var(--text-color);font:inherit;font-size:.88rem;font-weight:600;cursor:pointer;touch-action:manipulation}\n.psr-mini:active{transform:scale(.96)}\nhtml.light-mode .psr-btn,html.light-mode .psr-mini,html.light-mode .psr-x,html.light-mode .pci-x{border-color:rgba(20,30,40,.14);background:linear-gradient(165deg,rgba(255,255,255,.95),rgba(255,255,255,.80) 45%,rgba(255,255,255,.88)),color-mix(in srgb,var(--card-bg) 85%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 8px 20px -12px rgba(30,40,60,.35)}\nhtml.light-mode .psr-btn-main,html.light-mode .psr-btn-primary{background:linear-gradient(165deg,rgba(255,255,255,.24),rgba(255,255,255,.07) 45%,rgba(255,255,255,.14)),var(--text-color);border-color:rgba(255,255,255,.35);box-shadow:inset 0 1px 0 rgba(255,255,255,.40),0 10px 22px -12px rgba(30,40,60,.45)}\nhtml.light-mode .psr-seg button[aria-pressed=\"true\"],html.light-mode .pci-choice button[aria-pressed=\"true\"]{box-shadow:inset 0 0 0 1px rgba(20,30,40,.14),inset 0 1px 0 rgba(255,255,255,.85),0 4px 10px -6px rgba(30,40,60,.30)}\n.psr-empty{display:flex;align-items:center;gap:10px;border:1.5px dashed color-mix(in srgb,var(--text-color) 38%,transparent);border-radius:14px;padding:8px 12px;margin-top:8px;cursor:pointer;background:none;width:100%;font:inherit;color:inherit;text-align:left;touch-action:manipulation}\n.psr-plus{width:28px;height:28px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-size:1.15rem;font-weight:400;border:1px solid var(--border-color);background:var(--badge-bg);color:var(--text-color)}\n.psr-list{list-style:none;margin:6px 0 0;padding:0}\n.psr-list li{display:flex;align-items:center;gap:10px;padding:6px 2px;border-top:1px solid var(--border-color);font-size:.93rem}\n.psr-list li:first-child{border-top:0}\n.psr-chip{margin-left:auto;flex:none;font-size:.74rem;font-weight:650;padding:.18rem .55rem;border-radius:999px;background:var(--badge-bg);color:var(--subtext-color)}\n.psr-input{flex:1;min-width:0;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-color);border-radius:12px;padding:.45rem .75rem;font:inherit;font-size:16px}\n.psr-editor{margin-top:8px;border-top:1px solid var(--border-color);padding-top:8px}\n    .psr-bindnote{margin-top:8px;border-top:1px solid var(--border-color);padding-top:8px;font-size:.88rem;line-height:1.55;color:var(--text-color)}\n    .psr-bindnote p{margin:0 0 6px}\n    .psr-bindnote p:last-child{margin-bottom:0}\n    .psr-subrow{display:flex;align-items:center;gap:12px;padding:7px 0}\n    .psr-subrow + .psr-subrow{border-top:1px solid var(--border-color)}\n    .psr-rowtext{flex:1 1 auto;min-width:0}\n    .psr-rowname{font-weight:600}\n    .psr-status{margin-top:6px;font-size:.86rem;line-height:1.55;color:var(--subtext-color)}\n    .psr-status:empty{display:none}\n    .psr-sheet .psr-switch{position:relative;display:inline-block;width:44px;height:25px;flex:0 0 auto}\n.psr-sheet .psr-switch input{opacity:0;width:0;height:0;position:absolute;margin:0}\n.psr-sheet .psr-switch .psr-slider{position:absolute;inset:0;border-radius:999px;background:color-mix(in srgb,var(--text-color) 30%,transparent);transition:background .15s ease;cursor:pointer}\n.psr-sheet .psr-switch .psr-slider:before{content:'';position:absolute;left:3px;top:3px;width:19px;height:19px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.35);transition:transform .15s ease}\n.psr-sheet .psr-switch input:checked + .psr-slider{background:var(--link-color)}\n.psr-sheet .psr-switch input:checked + .psr-slider:before{transform:translateX(19px)}\n.psr-sheet .psr-switch input:disabled + .psr-slider{opacity:.45;cursor:default}\n.psr-sheet .psr-switch input:focus-visible + .psr-slider{outline:2px solid var(--link-color);outline-offset:2px}\n.psr-peoplebar .psr-editchip{margin-left:0}\n\n.psr-sheet .switch{position:relative;display:inline-block;width:46px;height:26px;flex:0 0 auto}\n    .psr-sheet .switch input{opacity:0;width:0;height:0;position:absolute;margin:0}\n    .psr-sheet .slider{position:absolute;inset:0;border-radius:999px;background:#d0d7de;transition:background .15s ease;cursor:pointer}\n    html:not(.light-mode) .psr-sheet .slider{background:#30363d}\n    .psr-sheet .slider:before{content:\"\";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .15s ease}\n    html:not(.light-mode) .psr-sheet .slider:before{background:#0d1117}\n    .psr-sheet .switch input:checked + .slider{background:var(--link-color)}\n    .psr-sheet .switch input:checked + .slider:before{transform:translateX(20px)}\n    .psr-sheet .switch input:focus-visible + .slider{outline:2px solid var(--link-color);outline-offset:2px}\n.psr-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n.psr-field label{display:block;font-size:.76rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--subtext-color);margin-bottom:4px}\n.psr-field input,.psr-field select{width:100%;box-sizing:border-box;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-color);border-radius:12px;padding:.55rem .7rem;font:inherit;font-size:16px}\n.psr-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--border-color);border-radius:999px;background:var(--badge-bg);margin-bottom:12px}\n.psr-seg button{border:0;background:transparent;color:var(--subtext-color);font:inherit;font-size:.82rem;font-weight:600;padding:.34rem .8rem;border-radius:999px;cursor:pointer}\n.psr-seg button[aria-pressed=\"true\"]{background:linear-gradient(165deg,rgba(255,255,255,.16),rgba(255,255,255,.06) 42%,rgba(255,255,255,.10)),color-mix(in srgb,var(--card-bg) 78%,transparent);color:var(--text-color);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 4px 10px -6px rgba(0,0,0,.45)}\n.psr-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}\n@media (max-width:480px){.psr-sheet{padding:16px 14px 12px;border-radius:24px}.psr-grid{grid-template-columns:1fr 1fr}}\n\n/* Profile sheet v2 — live additions (2026-12-04): pressable list\n   rows, the watch row's remove press, the moved-in editor slot. */\n.psr-row{display:flex;align-items:center;gap:10px;width:100%;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:0;touch-action:manipulation}\n.psr-untick{border:0;background:transparent;color:var(--subtext-color);font:inherit;font-size:1rem;line-height:1;padding:.1rem .3rem;margin-right:-.3rem;border-radius:999px;cursor:pointer;touch-action:manipulation}\n.psr-untick:active{transform:scale(.96)}\n.psr-editor .nutrition-profile{margin:0}\n.psr-scrim[hidden]{display:none}\n.psr-cost-main.psr-watch-main{cursor:default}\n.psr-addnote{margin:6px 0 0;font-size:.86rem;line-height:1.45;color:var(--subtext-color)}\n.psr-addnote:empty{display:none}\n/* Profile sheet — the sign-in popup and the sheet's own targets\n   editor (2026-12-05): classes the ported sheet owns outright. */\n.psr-gpop-scrim{position:fixed;inset:0;z-index:4600;display:flex;align-items:center;justify-content:center;padding:18px 14px;background:rgba(4,6,10,.44);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}\n.psr-gpop-scrim[hidden]{display:none}\nhtml.light-mode .psr-gpop-scrim{background:rgba(74,66,48,.30)}\n.psr-gpop{width:min(400px,100%);border-radius:24px;padding:22px 22px 16px;color:var(--text-color);background:linear-gradient(165deg,rgba(255,255,255,.14),rgba(255,255,255,.05) 42%,rgba(255,255,255,.09)),color-mix(in srgb,var(--card-bg) 88%,transparent);border:1px solid rgba(255,255,255,.28);box-shadow:0 30px 70px -18px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.35);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5)}\nhtml.light-mode .psr-gpop{background:linear-gradient(165deg,rgba(255,255,255,.92),rgba(255,255,255,.78) 45%,rgba(255,255,255,.85)),color-mix(in srgb,var(--card-bg) 92%,transparent);border-color:rgba(20,30,40,.12);box-shadow:0 30px 70px -22px rgba(30,40,60,.35),inset 0 1px 0 rgba(255,255,255,.8)}\n.psr-gpop-line{font-size:.95rem;line-height:1.5;margin:0 0 14px}\n.psr-gpop-btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:.65rem 1rem;border-radius:999px;border:1px solid rgba(0,0,0,.14);background:#fff;color:#1f1f1f;font:inherit;font-size:.92rem;font-weight:600;cursor:pointer;touch-action:manipulation}\n.psr-gpop-btn:active{transform:scale(.98)}\n.psr-gpop-btn .g-badge{display:inline-flex;width:20px;height:20px;flex:none}\n.psr-gpop-btn .g-badge svg{width:100%;height:100%;display:block}\n.psr-gpop-foot{margin-top:12px;text-align:center}\n.psr-gpop-ghost{border:0;background:transparent;color:var(--subtext-color);font:inherit;font-size:.88rem;font-weight:600;cursor:pointer;padding:.3rem .6rem;touch-action:manipulation}\n.psr-ed-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}\n.psr-ed-field>span{display:block;font-size:.76rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--subtext-color);margin-bottom:4px}\n.psr-ed-field input,.psr-ed-field select{width:100%;box-sizing:border-box;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-color);border-radius:12px;padding:.55rem .7rem;font:inherit;font-size:16px}\n.psr-ed-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}\n.psr-owned-editor h5{margin:0 0 6px;font-size:1rem}\n.psr-empty .psr-sub{display:none!important}\n\n.psr-peoplebar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:0 0 8px}\n.psr-peoplebar .psr-btn{margin-top:0}\n.psr-people-list{max-height:320px;overflow-y:auto;margin-top:6px;-webkit-overflow-scrolling:touch}\n.psr-people-tools{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}\n.psr-people-tools .psr-btn{margin-top:0}\n.psr-people-q{margin-top:10px;display:flex}\n.psr-people-panel{margin:0 0 10px;padding:10px 12px 12px;border:1px solid var(--border-color);border-radius:14px;background:color-mix(in srgb,var(--text-color) 4%,var(--card-bg))}\n.psr-people-panel .psr-people-q{margin-top:8px}\n.psr-people-panel .psr-people-tools{margin-top:8px}\n\n\n.psr-cost-tick{font-weight:700;font-size:.95rem;color:var(--text-color);min-width:52px;flex:none}\n\n.psr-cost-pnl{font-weight:700;font-size:.88rem;white-space:nowrap}\n.psr-cost-gain{color:#22c55e}html.light-mode .psr-cost-gain{color:#16a34a}\n.psr-cost-loss{color:#ef4444}html.light-mode .psr-cost-loss{color:#dc2626}\n\n.psr-cost-honest{margin-top:10px;font-size:.82rem;color:var(--subtext-color)}\n.psr-cost-item{border-top:1px solid var(--border-color)}\n.psr-cost-item-first{border-top:0}\n.psr-cost-rowline{display:flex;align-items:center;gap:10px}\n.psr-cost-main{display:grid;grid-template-columns:1fr auto;grid-template-areas:\"tick live\" \"cost pnl\";column-gap:10px;row-gap:1px;align-items:center;flex:1 1 auto;min-width:0;background:none;border:0;color:inherit;font:inherit;line-height:1.25;text-align:left;cursor:pointer;padding:6px 0;touch-action:manipulation}\n.psr-cost-tick{grid-area:tick}\n.psr-cost-live{grid-area:live;font-weight:600;font-size:.92rem;color:var(--text-color);white-space:nowrap;text-align:right}\n.psr-cost-cost{grid-area:cost;font-size:.84rem;color:var(--subtext-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}\n.psr-cost-pnl{grid-area:pnl;text-align:right}\n.psr-cost-editor{margin:0 0 10px;border-top:1px dashed var(--border-color);padding-top:8px}\n.psr-cost-ed-head{display:flex;align-items:baseline;gap:8px}\n.psr-cost-ed-name{font-weight:700;font-size:.95rem}\n.psr-cost-ed-new{font-size:.8rem;color:var(--subtext-color)}\n.psr-cost-ed-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:8px}\n@media (max-width:400px){.psr-cost-ed-grid{grid-template-columns:1fr 1fr}.psr-cost-ed-grid .psr-ed-field-date{grid-column:1/-1}.psr-cost-ed-grid .psr-ed-field-date input{width:50%}}\n@media (max-width:340px){.psr-cost-rowline{gap:6px}.psr-cost-main{column-gap:8px}.psr-cost-tick{font-size:.88rem;min-width:0}.psr-cost-live{font-size:.85rem}.psr-cost-cost{font-size:.8rem}.psr-cost-pnl{font-size:.74rem}}\n.psr-cost-ed-head{line-height:1.2}\n.psr-cost-editor .psr-ed-field>span{line-height:1.2;margin-bottom:3px}\n.psr-cost-editor .psr-ed-field input{padding:.45rem .6rem;line-height:1.3}\n.psr-cost-editor .psr-ed-actions .psr-btn{padding:.38rem .8rem;line-height:1.3}\n.psr-cost-editor .psr-ed-actions{margin-top:10px}\n.psr-cost-addrow{display:flex;gap:8px;margin-top:10px}\n.psr-cost-addrow .psr-input{flex:1 1 auto;min-width:0}\n.psr-cost-addrow .psr-btn{margin-top:0;flex:none}\n.psr-seg7{display:flex;flex-wrap:wrap;max-width:100%}\n.psr-privnote{font-size:.72rem;color:var(--subtext-color);line-height:1.5;margin:0;padding-top:.3rem;text-align:right;max-width:36em}\n.psr-bio-text{white-space:pre-wrap;word-break:break-word}\n.psr-textarea{width:100%;box-sizing:border-box;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-color);border-radius:12px;padding:.55rem .7rem;font:inherit;font-size:16px;resize:vertical;min-height:66px;margin-top:8px}\n.psr-bio-count{font-size:.8rem;color:var(--subtext-color);margin-top:4px;text-align:right}\n.psr-bio-count:empty{display:none}\n/* Sign out (Johnny, 2026-12-08): the Bio view's bottom corner — small, quiet, out of the way; the sheet's subtext voice, no box, no sheen, so it never competes with Done. */\n.psr-bio-foot{display:flex;justify-content:flex-start;margin-top:10px}\n.psr-signout{border:0;background:transparent;color:var(--subtext-color);font:inherit;font-size:.82rem;font-weight:600;padding:.3rem .45rem;margin-left:-.45rem;border-radius:999px;cursor:pointer;touch-action:manipulation}\n.psr-signout:hover{color:var(--text-color);text-decoration:underline}\n.psr-signout:active{transform:scale(.96)}\n.psr-signout:focus-visible{outline:2px solid var(--link-color);outline-offset:2px}\n/* Bio header edit chip (2026-12-07): the sheet glass at chip scale: the .psr-mini material recipe (165deg sheen, bright border, inset top light; no backdrop-filter, per the sheet iOS scroll rule), sized to sit on the title row beside the group name. */\n.psr-bio-titlerow{display:flex;align-items:center;gap:10px}\n.psr-editchip{margin-left:auto;flex:none;display:inline-flex;align-items:center;padding:.22rem .65rem;border-radius:999px;border:1px solid rgba(255,255,255,.30);background:linear-gradient(165deg,rgba(255,255,255,.16),rgba(255,255,255,.06) 42%,rgba(255,255,255,.10)),color-mix(in srgb,var(--card-bg) 78%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 8px 20px -10px rgba(0,0,0,.50);color:var(--text-color);font:inherit;font-size:.78rem;font-weight:650;cursor:pointer;touch-action:manipulation}\n.psr-editchip:active{transform:scale(.96)}\nhtml.light-mode .psr-editchip{border-color:rgba(20,30,40,.14);background:linear-gradient(165deg,rgba(255,255,255,.95),rgba(255,255,255,.80) 45%,rgba(255,255,255,.88)),color-mix(in srgb,var(--card-bg) 85%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 8px 20px -12px rgba(30,40,60,.35)}\n/* Cost-basis import (2026-12-06): the liquid-glass import bubble,\n   its review list, and the portfolio colour keys — one palette,\n   four keys, shared with the Finance chart lanes. */\n.pci-scrim{position:fixed;inset:0;z-index:4700;display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:5vh 14px 6vh;background:rgba(4,6,10,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}\n.pci-scrim[hidden]{display:none}\nhtml.light-mode .pci-scrim{background:rgba(74,66,48,.40)}\n.pci-bubble{position:relative;width:min(600px,100%);border-radius:28px;padding:22px 22px 16px;color:var(--text-color);background:linear-gradient(165deg,rgba(255,255,255,.14),rgba(255,255,255,.05) 42%,rgba(255,255,255,.09)),linear-gradient(var(--card-bg),var(--card-bg)),var(--bg-color,#07090e);border:1px solid rgba(255,255,255,.28);box-shadow:0 30px 70px -18px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.35)}\nhtml.light-mode .pci-bubble{background:linear-gradient(165deg,rgba(255,255,255,.92),rgba(255,255,255,.78) 45%,rgba(255,255,255,.85)),linear-gradient(var(--card-bg),var(--card-bg)),var(--bg-color,#F7F1E3);border-color:rgba(20,30,40,.12)}\n.pci-title{font-size:1.15rem;font-weight:700;margin:0 40px 4px 0}\n.pci-privacy{font-size:.86rem;color:var(--subtext-color);line-height:1.5;margin:0 0 12px}\n.pci-drop{display:flex;flex-direction:column;align-items:center;gap:6px;border:1.5px dashed color-mix(in srgb,var(--text-color) 38%,transparent);border-radius:16px;padding:26px 16px;width:100%;font:inherit;color:inherit;background:none;cursor:pointer;text-align:center;touch-action:manipulation}\n.pci-drop-title{font-weight:650;font-size:.98rem}\n.pci-drop-sub{font-size:.84rem;color:var(--subtext-color);line-height:1.45}\n.pci-status{margin-top:12px;font-size:.9rem;line-height:1.5}\n.pci-status:empty{display:none}\n.pci-err{color:#ef4444}\n.pci-row{border-top:1px solid var(--border-color);padding:10px 0 4px}\n.pci-rowline{display:flex;gap:8px;align-items:center}\n.pci-rowline2{display:flex;gap:8px;align-items:center;margin-top:8px}\n.pci-in{flex:1 1 0;min-width:0;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-color);border-radius:12px;padding:.5rem .65rem;font:inherit;font-size:16px}\n.pci-in-tick{flex:0 1 96px;font-weight:700;text-transform:uppercase}\n.pci-in-pf{flex:1 1 auto}\n.pci-sel{flex:0 1 128px;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-color);border-radius:12px;padding:.5rem .5rem;font:inherit;font-size:16px}\n.pci-x{flex:none;width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,255,255,.30);background:linear-gradient(165deg,rgba(255,255,255,.16),rgba(255,255,255,.06) 42%,rgba(255,255,255,.10)),color-mix(in srgb,var(--card-bg) 78%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 8px 20px -10px rgba(0,0,0,.50);color:var(--subtext-color);font-size:.9rem;cursor:pointer;touch-action:manipulation}\n.pci-x:active{transform:scale(.96)}\n.pci-tag{flex:none;font-size:.74rem;font-weight:650;padding:.18rem .55rem;border-radius:999px;background:var(--badge-bg);color:var(--subtext-color)}\n.pci-flag{margin:6px 0 4px;font-size:.84rem;line-height:1.45;color:var(--subtext-color)}\n.pci-flag-warn{color:#d97706}\nhtml:not(.light-mode) .pci-flag-warn{color:#fbbf24}\n.pci-flag:empty{display:none}\n.pci-group{border:1px solid var(--border-color);border-radius:16px;padding:10px 12px 6px;margin-top:12px}\n.pci-ghead{display:flex;align-items:baseline;gap:10px}\n.pci-gtick{font-weight:700;font-size:1rem}\n.pci-gsub{font-size:.84rem;color:var(--subtext-color)}\n.pci-choice{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--border-color);border-radius:999px;background:var(--badge-bg);margin-top:10px}\n.pci-choice button{border:0;background:transparent;color:var(--subtext-color);font:inherit;font-size:.84rem;font-weight:600;padding:.36rem .85rem;border-radius:999px;cursor:pointer;touch-action:manipulation}\n.pci-choice button[aria-pressed=\"true\"]{background:linear-gradient(165deg,rgba(255,255,255,.16),rgba(255,255,255,.06) 42%,rgba(255,255,255,.10)),color-mix(in srgb,var(--card-bg) 78%,transparent);color:var(--text-color);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 4px 10px -6px rgba(0,0,0,.45)}\n.pci-choice button:disabled{opacity:.45;cursor:default}\n.pci-reason{margin:8px 0 0;font-size:.84rem;color:#d97706}\nhtml:not(.light-mode) .pci-reason{color:#fbbf24}\n.pci-combined{margin:8px 0 4px;font-size:.9rem;font-weight:600}\n.pci-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}\n.pci-actions .psr-btn{margin-top:0}\n.pci-note{margin-top:10px;font-size:.88rem;line-height:1.5}\n.pci-note:empty{display:none}\n.psr-cost-importrow{display:flex;align-items:center;gap:12px;margin-top:12px}\n.psr-cost-importrow .psr-btn{margin-top:0;flex:none}\n.psr-cost-hint{margin:0;font-size:.84rem;color:var(--subtext-color);line-height:1.45}\n.psr-cost-lotline{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:.9rem}\n.psr-cost-lotval{margin-left:auto;color:var(--subtext-color);white-space:nowrap}\n.psr-cost-dot{width:10px;height:10px;border-radius:50%;flex:none;display:inline-block}\n.psw-magenta{background:#e84393}.psw-cyan{background:#0891b2}.psw-yellow{background:#e3a008}.psw-coral{background:#ff6b57}\n.psr-cost-loteditbtn{flex:none}\n.psr-cost-lotpnlwrap{white-space:nowrap}\n.psr-cost-swatches{display:flex;gap:8px;align-items:center;margin-top:8px}\n.psr-cost-swatch{width:26px;height:26px;border-radius:50%;border:2px solid transparent;box-shadow:0 0 0 1px var(--border-color);cursor:pointer;padding:0;flex:none;touch-action:manipulation}\n.psr-cost-swatch[aria-pressed=\"true\"]{border-color:var(--text-color)}\n.psr-cost-swlabel{font-size:.76rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--subtext-color);margin-right:2px}\n.pci-dot{width:10px;height:10px;border-radius:50%;flex:none;display:inline-block}\n.pci-c-magenta{background:#e84393}\n.pci-c-cyan{background:#22b8cf}\n.pci-c-yellow{background:#fab005}\n.pci-c-coral{background:#ff6b5e}\n/* Profile sheet category chips (2026-12-07): the Finance futures\n   band’s language — a swipeable row of cells, no visible\n   scrollbar, the selected cell lit in the site’s accent with\n   white text. */\n.psr-catbar{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;padding:2px;justify-content:center}\n.psr-catbar::-webkit-scrollbar{display:none}\n.psr-cat{flex:0 0 auto;font:inherit;font-size:.84rem;font-weight:650;color:var(--subtext-color);background:color-mix(in srgb,var(--text-color) 6%,var(--card-bg));border:1px solid var(--border-color);border-radius:12px;padding:6px 12px;cursor:pointer;touch-action:manipulation;white-space:nowrap}\n.psr-cat:active{transform:scale(.96)}\n.psr-cat[aria-selected=\"true\"]{background:var(--accent-color);border-color:transparent;color:#fff}\n/* The verdict line and the group facts (2026-12-07): the day's\n   sentence under the head, one live fact in a group header —\n   the sheet's own line type. An element with nothing true\n   to say is not rendered at all. */\n.psr-verdict{margin:16px 0 0;border:1px solid color-mix(in srgb,var(--text-color) 22%,transparent);border-radius:20px;background:color-mix(in srgb,var(--text-color) 6%,var(--card-bg));box-shadow:inset 0 1px 0 color-mix(in srgb,var(--text-color) 10%,transparent);padding:2px 0;font-size:.95rem;line-height:1.4;color:var(--text-color);text-align:left;overflow:hidden}\n.psr-verdict:empty{display:none}\n.psr-factline{font-size:.86rem;color:var(--subtext-color);margin:2px 0 0}\n.psr-factline:empty{display:none}\n/* Quote of the Day (2026-12-08): the day's quote under the\n   verdict line — the sheet's own materials (the title's small\n   caps label, the name's serif, a quiet source line). Like the\n   verdict line, an element with nothing true to say is not\n   rendered at all. */\n.psr-qotd{margin:16px 6px 0;text-align:center}\n.psr-qotd[hidden]{display:none}\n.psr-qotd-label{font-size:.68rem;font-weight:600;letter-spacing:.24em;text-transform:uppercase;color:var(--subtext-color);margin:0}\n.psr-qotd-text{font-family:Georgia,'Times New Roman',serif;font-size:1.18rem;line-height:1.5;margin:7px 0 0;color:var(--text-color)}\n.psr-qotd-by{font-size:.88rem;color:var(--subtext-color);margin:5px 0 0}\n.psr-qotd-src{border:0;background:none;color:var(--subtext-color);font:inherit;font-size:.84rem;font-weight:600;cursor:pointer;padding:.2rem .4rem;touch-action:manipulation;text-decoration:underline;text-underline-offset:3px}\n.psr-qotd-deep{margin-top:8px;text-align:left;font-size:.9rem;line-height:1.55;color:var(--text-color)}\n.psr-qotd-deep p{margin:0 0 6px}\n.psr-qotd-deep p:last-child{margin-bottom:0}\n/* Health tracker (2026-12-07): the sheet's own materials only — hairlines, the seg pill, small round ticks and dots; no new chrome, no backdrop-filter (the sheet's iOS scroll rule). */\n.psr-hx-varrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}\n.psr-hx-varrow .psr-seg{margin-bottom:0}\n.psr-hx-unit{margin-left:auto}\n.psr-hx-day{border-top:1px solid var(--border-color);padding:8px 0 9px}\n.psr-hx-day:first-of-type{border-top:0}\n.psr-hx-dayhead{display:flex;align-items:center;gap:10px;width:100%;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:0;touch-action:manipulation}\n.psr-hx-dayname{font-weight:650;font-size:.95rem;flex:none;width:38px}\n.psr-hx-sess{flex:1 1 auto;min-width:0;color:var(--subtext-color);font-size:.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.psr-hx-sess-today{color:var(--text-color);font-weight:600}\n.psr-hx-dots{display:inline-flex;gap:5px;flex:none;align-items:center}\n.psr-hx-dot{width:8px;height:8px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--text-color) 40%,transparent);box-sizing:border-box;flex:none}\n.psr-hx-dot-on{background:var(--accent-color);border-color:var(--accent-color)}\n.psr-hx-body{margin-top:8px}\n.psr-hx-lift{border-top:1px dashed var(--border-color);padding:8px 0 9px}\n.psr-hx-lift:first-child{border-top:0;padding-top:2px}\n.psr-hx-liftname{font-weight:600;font-size:.95rem}\n.psr-hx-recent{font-size:.82rem;color:var(--subtext-color);margin-top:1px}\n.psr-hx-nums{display:flex;align-items:center;gap:7px;margin-top:7px;flex-wrap:wrap}\n.psr-hx-num{width:64px;box-sizing:border-box;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-color);border-radius:10px;padding:.42rem .55rem;font:inherit;font-size:16px}\n.psr-hx-num-w{width:84px}\n.psr-hx-xsign{color:var(--subtext-color);flex:none}\n.psr-hx-unitlab{color:var(--subtext-color);font-size:.88rem;flex:none}\n.psr-hx-namein{flex:1 1 auto;min-width:120px;border:1px solid var(--border-color);background:var(--card-bg);color:var(--text-color);border-radius:10px;padding:.42rem .6rem;font:inherit;font-size:16px}\n.psr-hx-donerow{display:flex;align-items:center;gap:10px;margin-top:10px;border-top:1px solid var(--border-color);padding-top:10px}\n.psr-hx-tick{flex:none;width:30px;height:30px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--text-color) 45%,transparent);background:transparent;color:#fff;font-size:1rem;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;padding:0}\n.psr-hx-tick:active{transform:scale(.96)}\n.psr-hx-tick[aria-pressed=\"true\"]{background:var(--accent-color);border-color:var(--accent-color)}\n.psr-hx-donetext{font-size:.93rem;font-weight:600}\n.psr-hx-donesub{font-size:.82rem;color:var(--subtext-color)}\n.psr-hx-editrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}\n.psr-hx-editrow .psr-btn{margin-top:0}\n.psr-hx-plain{font-size:.92rem;color:var(--subtext-color);line-height:1.5}\n.psr-hx-habit{display:flex;align-items:center;gap:10px;padding:7px 0;border-top:1px solid var(--border-color)}\n.psr-hx-habit:first-of-type{border-top:0}\n.psr-hx-habitname{flex:1 1 auto;min-width:0;font-size:.93rem}\n.psr-hx-rm{border:0;background:transparent;color:var(--subtext-color);font:inherit;font-size:1rem;line-height:1;padding:.1rem .3rem;margin-right:-.3rem;border-radius:999px;cursor:pointer;touch-action:manipulation;flex:none}\n.psr-hx-rm:active{transform:scale(.96)}\n/* Committee review (2026-12-07): the review's section heads, its attributed points, the supplement rows and the guided connect card — the sheet's own materials, no new chrome. */\n.psr-rv-h{font-size:.8rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--subtext-color);margin:12px 0 2px}\n.psr-rv-pt{padding:6px 0 7px;border-top:1px solid var(--border-color)}\n.psr-rv-h + .psr-rv-pt{border-top:0}\n.psr-rv-by{font-size:.8rem;color:var(--subtext-color);margin-top:1px}\n.psr-rv-supprow{border-top:1px solid var(--border-color);padding:2px 0 8px}\n.psr-rv-supprow:first-of-type{border-top:0}\n.psr-rv-supprow .psr-hx-habit{border-top:0;padding-bottom:0}\n.psr-rv-suppnums{margin-top:5px}\n.psr-rv-card{margin-top:8px;border:1px solid var(--border-color);border-radius:14px;padding:10px 12px 12px;background:color-mix(in srgb,var(--text-color) 4%,var(--card-bg))}\n.psr-rv-steps{margin:6px 0 0;padding-left:20px}\n.psr-rv-steps li{font-size:.92rem;line-height:1.5;margin-top:3px}\n.psr-rv-looks{margin-top:4px}\n.psr-rv-err{color:#ef4444}\nhtml.light-mode .psr-rv-err{color:#dc2626}\n.psr-dl-door{display:flex;align-items:center;gap:10px;margin:2px 0 10px}.psr-dl-dictate{display:inline-flex;align-items:center;gap:7px;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--link-color);background:var(--hover-bg);color:var(--link-color);font:inherit;font-size:.92rem;font-weight:600;cursor:pointer;flex:none}.psr-dl-dictate.psr-dl-on{background:var(--link-color);color:#fff}.psr-dl-doorline{font-size:.9rem;color:var(--subtext-color);line-height:1.45}.psr-dl-text{width:100%;box-sizing:border-box;resize:vertical;min-height:66px;font-size:16px;line-height:1.5}.psr-dl-note{margin-top:6px}.psr-dl-addrow{margin-top:8px}.psr-dl-day{margin-top:12px}.psr-dl-dayhead{display:flex;align-items:center;gap:8px;font-size:.86rem;font-weight:600;color:var(--text-color);margin-bottom:4px}.psr-dl-pasthead{width:100%;background:none;border:none;font:inherit;cursor:pointer;padding:6px 0;text-align:left}.psr-dl-count{font-weight:400;color:var(--subtext-color)}.psr-dl-line{display:block;width:100%;text-align:left;background:none;border:none;border-bottom:1px solid var(--border-color);color:var(--text-color);font:inherit;font-size:.95rem;line-height:1.45;padding:8px 2px;cursor:pointer}.psr-dl-edit{padding:6px 0 10px}.psr-dl-editrow{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}.psr-dl-pat{font-size:.95rem;line-height:1.5;padding:5px 0;border-bottom:1px solid var(--border-color)}\n.psr-rv-fresh{animation:psrRvSettle 1.8s ease}\n@keyframes psrRvSettle{0%{background:color-mix(in srgb,var(--accent-color) 14%,transparent)}100%{background:transparent}}\n@media (prefers-reduced-motion:reduce){.psr-rv-fresh{animation:none}}\n.psr-vseg{display:block;padding:13px 16px;margin:0}.psr-vseg + .psr-vseg{border-top:1px solid var(--border-color)}\n.psr-vseg-main{font-weight:600;display:block}.psr-vseg:first-child .psr-vseg-main{font-size:1.05rem}\n.psr-vseg-sub{display:block;font-size:.82rem;line-height:1.45;color:var(--subtext-color);margin:3px 0 0}\n.psr-vseg-btc-buy{background:transparent}\n.psr-vseg-btc-sell{background:transparent}\n.psr-vseg-btc-hold{background:transparent}\n.psr-vzone-buy{color:#22c55e}html.light-mode .psr-vzone-buy{color:#16a34a}\n.psr-vzone-sell{color:#ef4444}html.light-mode .psr-vzone-sell{color:#dc2626}\n.psr-vzone-hold{color:#d97706}html:not(.light-mode) .psr-vzone-hold{color:#fbbf24}\n/* Bio display beauty (2026-12-08): the saved bio is the hero of its card - large centred serif, the card hugging its content; the edit chip floats quietly on the card top-right corner, sharing the top edge, no row of its own; the two explanation lines live in the editor, behind the chip. */\n.psr-biocard{position:relative}\n.psr-biocard .psr-editchip{position:absolute;top:10px;right:12px;margin:0;z-index:1}\n.psr-bio-hero{white-space:pre-wrap;word-break:break-word;text-align:center;padding:32px 20px 24px}\n.psr-bio-main{font-family:Georgia,'Times New Roman',serif;font-size:1.3rem;line-height:1.6}\n.psr-bio-sig{font-family:Georgia,'Times New Roman',serif;font-size:.98rem;line-height:1.55;color:var(--subtext-color);font-style:italic}\n.psr-bio-notes{font-size:.84rem;color:var(--subtext-color);line-height:1.5;margin-bottom:2px}\n.psr-bio-notes p{margin:0 0 4px}\n.psr-bio-notes p:last-child{margin-bottom:0}\n/* Quote of the Day photo (Slice E, 2026-12-09): the day's photo\n   heads the Quote of the Day view, its pool title quiet beneath\n   it, the quote below — a compact daily moment, not a page. */\n.psr-qotd-photo{display:block;width:100%;max-height:300px;object-fit:cover;border-radius:14px;border:1px solid var(--border-color)}\n.psr-qotd-photoname{font-size:.82rem;color:var(--subtext-color);margin:6px 2px 0}\n.psr-qotd{margin-top:14px}.psr-qotd-actions{display:flex;align-items:center;gap:10px;margin-top:12px}.psr-qotd-share{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--border-color);background:color-mix(in srgb,var(--text-color) 6%,transparent);color:var(--text-color);font:inherit;font-size:.86rem;font-weight:600;border-radius:999px;padding:7px 15px;cursor:pointer;touch-action:manipulation}.psr-qotd-share:active{transform:scale(.96)}\n.psr-dash-foot{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;margin-top:16px;border-top:1px solid var(--border-color);padding-top:12px}\n";
    document.head.appendChild(el);
})();

(function () {
    'use strict';
    var INBOX = 'https://recipe-inbox.johnbryantoneal.workers.dev';
    var UI_LS = 'jbo-profile-ui-v1';
    var ROSTER_KEY = 'jbo-nutrition-profiles-v1';
    var SAVED_LS = 'jbo-saved-recipes-v1';
    var TINTS = {
        forest: { name: 'Forest', hex: '#2E7D4F' },
        ocean:  { name: 'Ocean',  hex: '#3E7CB1' },
        clay:   { name: 'Clay',   hex: '#AE5F38' },
        plum:   { name: 'Plum',   hex: '#77598F' },
        wine:   { name: 'Wine',   hex: '#96506B' }
    };
    var ACT = {
        sedentary: 'Sedentary — little or no exercise',
        light: 'Lightly active — 1–3 days/week',
        moderate: 'Moderately active — 3–5 days/week',
        very: 'Very active — 6–7 days/week',
        extra: 'Extra active — very hard exercise / physical job'
    };

    function lsGet(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    function ui() { return lsGet(UI_LS) || {}; }
    function setUi(patch) { var u = ui(); Object.keys(patch).forEach(function (k) { u[k] = patch[k]; }); lsSet(UI_LS, u); }
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function rgba(hex, a) {
        var n = parseInt(hex.slice(1), 16);
        return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }
    function deviceKey() { try { return (window.__jboDeviceKey && window.__jboDeviceKey()) || ''; } catch (e) { return ''; } }
    function api(path, body) {
        var opts = { headers: { 'Content-Type': 'application/json' } };
        if (body) { opts.method = 'POST'; opts.body = JSON.stringify(body); }
        return fetch(INBOX + path, opts).then(function (r) {
            return r.json().then(function (j) { return { status: r.status, data: j }; }).catch(function () { return { status: r.status, data: {} }; });
        });
    }

    /* ---------- live state ---------- */
    var bound = false;
    function profileLocalVisible() {
        var S = window.__jboAccountSync;
        if (S && S.localVisible) return S.localVisible();
        var A = window.__jboAuth;
        if (!A || A.user === undefined || !A.user) return false;
        var oid = '';
        try { oid = localStorage.getItem('jbo-profile-owner-v1') || ''; } catch (e) {}
        return !oid || oid === String(A.user.id);
    }
    function signedOut() { return !!ui().signedOut; }
    function roster() { return lsGet(ROSTER_KEY); }
    function activeEntry() {
        if (!profileLocalVisible()) return null;
        var r = roster();
        if (r && r.list && r.list.length) return r.list[Math.min(r.active || 0, r.list.length - 1)];
        return null;
    }
    function profileName() {
        if (signedOut() || !profileLocalVisible()) return '';
        var e = activeEntry();
        if (e && e.name && String(e.name).trim()) return String(e.name).trim();
        return (ui().name || '');
    }
    function savedCount() {
        if (!profileLocalVisible()) return 0;
        try { if (window.__jboSavedCount) return window.__jboSavedCount(); } catch (e) {}
        try { if (window.__jboProfileState) return window.__jboProfileState.savedCount; } catch (e) {}
        var s = lsGet(SAVED_LS);
        return Array.isArray(s) ? s.length : 0;
    }
    function hasPresence() {
        if (signedOut() || !profileLocalVisible()) return false;
        var r = roster();
        if (r && r.list && r.list.length) return true;
        if (savedCount() > 0) return true;
        if (ui().name) return true;
        return false;
    }
    function state() {
        if (signedOut()) return 'out';
        if (bound && profileName()) return 'in';
        if (hasPresence() || bound) return 'local';
        return 'out';
    }
    function figures() {
        var p = activeEntry();
        if (p && p.age) {
            var parts = [p.age, p.sex, p.weightLb + ' lb'];
            if (p.heightFt) parts.push(p.heightFt + ' ft ' + (p.heightIn || 0) + ' in');
            if (ACT[p.activity]) parts.push(ACT[p.activity]);
            return parts.join(' · ');
        }
        return null;
    }
    function refreshBound() {
        /* The account IS the bind now (2026-12-05): signed in,
           the profile follows the account to any device, and
           "bound" is simply the settled sign-in — no device call.
           A confirmed sign-in still outranks a stale local
           signed-out flag (the FIX 3 case, kept). */
        var A = window.__jboAuth;
        bound = !!(A && A.user);
        if (bound && ui().signedOut) setUi({ signedOut: false });
        renderDoor();
        if (scrim && !scrim.hidden) renderPsr();
    }

    /* ---------- tint ---------- */
    function tintName() { return ui().tint || 'forest'; }
    function strength() { return ui().strength || 'whisper'; }
    function applyTint() {
        /* The personal tint no longer paints (Johnny, 2026-12-04):
           the header band keeps the page's own neutral treatment
           in every state — the wash he never chose is gone, and
           the profile sheet carries no tint controls. */
        var root = document.documentElement.style;
        var door = document.getElementById('rcgDoor');
        if (door) door.setAttribute('data-state', state());
        root.setProperty('--rcg-wash', 'none');
        root.setProperty('--rcg-bandline', 'var(--border-color)');
        root.setProperty('--rcg-glow', 'none');
        root.setProperty('--rcg-dot', '#2E7D4F');
    }

    /* ---------- door ---------- */
    var door = document.getElementById('rcgDoor');
    function renderDoor() {
        /* The chip itself left the targets bar (Johnny, 2026-12-04 —
           the profile's one home is the header avatar now). The
           tint is not the chip's: it settles on the header while
           signed in, so it still applies with the door gone. */
        if (!door) { applyTint(); return; }
        var label = door.querySelector('.rcg-door-label');
        var st = state();
        if (st === 'in') label.textContent = profileName() || 'Profile';
        else if (st === 'local') label.textContent = 'Profile';
        else label.textContent = 'Set up profile';
        door.setAttribute('aria-label', st === 'out' ? 'Set up your profile' : 'Your profile — ' + label.textContent);
        /* FIX 3/3d: the signed-in chip carries his Google picture. */
        var av = door.querySelector('.rcg-door-avatar');
        var au = (st === 'in' && window.__jboAuth && window.__jboAuth.user) ? window.__jboAuth.user : null;
        var gsrc = au ? (au.avatar || au.picture || '') : '';
        if (gsrc) {
            if (!av) {
                av = document.createElement('img');
                av.className = 'rcg-door-avatar';
                av.alt = '';
                av.setAttribute('aria-hidden', 'true');
                door.insertBefore(av, door.firstChild);
            }
            if (av.getAttribute('src') !== gsrc) av.setAttribute('src', gsrc);
            av.hidden = false;
        } else if (av) av.hidden = true;
        var dot = door.querySelector('.rcg-door-dot');
        if (dot) dot.style.display = gsrc ? 'none' : '';
        applyTint();
    }

    /* ---------- sheet ---------- */
    var scrim = null, savedOverflow = '';
    /* ================= PROFILE SHEET v2 (approved mock, Johnny
       2026-12-04 15:49; live build) =================
       The v2 composition wired to the page's real machinery: the
       head reads the signed-in account (the Auth core in the
       account block below); Nutrition targets read the visitor's
       own profile (the localStorage mirror the targets bar reads)
       and the editor that opens inside the sheet is the page's own
       #nutrition-profile node, moved in — never a second editor;
       Saved recipes read the profile layer's saved set with titles
       resolved from the deck itself; My recipes read the visitor's
       own submissions list (jbo-my-recipes-v1, newest first); the
       Watch list is the shared profile store's finance namespace
       ({v:1, own, watch} — the same list the Finance page's
       My Stocks reads), mirrored to jbo-finance-lists-v1.
       No tint controls, no Link-another-device row. Sign out
       lives in this sheet (Johnny, 2026-12-08): a small quiet
       control at the bottom corner of the Bio view, and the
       sheet is reached by pressing the header picture itself —
       there is no avatar menu anymore. A customizing press made while signed
       out raises the sign-in popup (below) and completes itself
       after sign-in — the resume flag rides sessionStorage so the
       redirect flow completes too, the popup flow via Auth.on. */
    var MINE_KEY = 'jbo-my-recipes-v1';
    var FIN_NS = 'finance', FIN_LS = 'jbo-finance-lists-v1';
    var PSR_RESUME_KEY = 'jbo-psr-resume-v1';
    var finState = null, finVersion = 0, finStateRaw = null;
    var psrCostEdit = null, psrCostNote = '', psrCostDraft = null;
    var psrCostLotEdit = null;   /* wave 2: 'TICK:IDX' editing a lot, 'TICK:new' adding one */
    var psrEdHome = null, psrEditorOpen = false;
    var psrCollapsed = { grocery: true, saved: true, mine: true, watch: true, stocks: true };
    /* Category chips (Johnny, 2026-12-07): one category of the
       sheet shows at a time, chosen on the chip bar under the
       head. The choice is kept in memory only — reopening the
       sheet on this page returns to it; a fresh page load
       starts on Daily Quote (Johnny, 2026-12-09). */
    var psrCat = 'qotd';
    function psrSetCat(c) {
        var psrPrevCat = psrCat;
        psrCat = c;
        if (!scrim) return;
        scrim.querySelectorAll('[data-psr-cat]').forEach(function (b) {
            b.setAttribute('aria-selected', b.getAttribute('data-psr-cat') === c ? 'true' : 'false');
        });
        scrim.querySelectorAll('[data-psr-catpanel]').forEach(function (p) {
            p.hidden = p.getAttribute('data-psr-catpanel') !== c;
        });
        /* Usage Slice 2 (2026-12-10): the Health tab IS the
           committee review's door — the review has no separate
           open control, so showing the Health panel is the
           review opening. Counted on the CHANGE into Health
           only: renderPsr() re-applies the standing category on
           every repaint, and a repaint is not an opening. */
        if (c === 'health' && psrPrevCat !== 'health' &&
            window.jboUsage) {
            window.jboUsage('health_review_opened');
        }
        /* The privacy line lives inside the Dashboard panel
           (2026-12-09), so the panel show/hide above governs it;
           no per-tab handling of the line remains. */
    }
    function psrExpandList(k) {
        psrCollapsed[k] = false;
        if (!scrim) return;
        var b = scrim.querySelector('[data-psr-body="' + k + '"]');
        var ch = scrim.querySelector('[data-psr-chev="' + k + '"]');
        if (b) b.hidden = false;
        if (ch) ch.textContent = '\u25be';
    }
    var psrLastFocus = null;

    function escA(s) { return esc(s).replace(/"/g, '&quot;'); }
    function fmtNum(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

    /* ---------- nutrition targets, from the visitor's profile ---------- */
    var PSR_ACT_FACTOR = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725, extra: 1.9 };
    var PSR_ACT_LABEL = { sedentary: 'Sedentary', light: 'Lightly active', moderate: 'Moderately active', very: 'Very active', extra: 'Extra active' };
    function psrProfile() {
        if (!profileLocalVisible()) return null;
        /* The targets mirror key — the same localStorage key the
           profile layer mirrors the active entry into. */
        try { return JSON.parse(localStorage.getItem('jbo-nutrition-profile-v1') || 'null'); } catch (e) { return null; }
    }
    function psrTargetsSet(p) { return !!(p && p.age && p.sex && p.weightLb && p.activity); }
    /* The page's own day-target math (Mifflin-St Jeor, printed on
       the page in the targets explainer): the same inputs give the
       same figure the targets bar shows. */
    function psrKcal(p) {
        var kg = p.weightLb * 0.45359237, bmr;
        if (p.heightFt) {
            var cm = (p.heightFt * 12 + (p.heightIn || 0)) * 2.54;
            bmr = 10 * kg + 6.25 * cm - 5 * p.age + (p.sex === 'female' ? -161 : 5);
        } else bmr = kg * (p.sex === 'female' ? 22 : 24);
        return Math.round(bmr * (PSR_ACT_FACTOR[p.activity] || 1.55));
    }
    function psrBasis(p) {
        var parts = [];
        if (p.age) parts.push(String(p.age));
        if (p.weightLb) parts.push(p.weightLb + ' lb');
        if (p.heightFt) parts.push(p.heightFt + ' ft' + (p.heightIn ? ' ' + p.heightIn + ' in' : ''));
        if (p.sex) parts.push(p.sex.charAt(0).toUpperCase() + p.sex.slice(1));
        if (p.activity) parts.push(PSR_ACT_LABEL[p.activity] || p.activity);
        return parts.join(' · ');
    }

    /* ---------- saved recipes: the profile layer's set, titles from the deck ---------- */
    function psrCardKey(w) {
        var lid = w.getAttribute('data-live-id');
        if (lid) return 'live:' + lid;
        var c = w.querySelector('.recipe-content');
        return c && c.id ? c.id : null;
    }
    function psrCardTitle(w) {
        var t = w.querySelector('.pl-card-t');
        if (t && t.textContent.trim()) return t.textContent.trim();
        var rt = w.querySelector('.recipe-card-title');
        if (rt) {
            var badge = rt.querySelector('.standout-badge');
            var s = rt.textContent;
            if (badge) s = s.replace(badge.textContent, '');
            return s.trim().replace(/\s+/g, ' ');
        }
        var c = w.querySelector('.recipe-content');
        var h = c ? (c.querySelector('h2') || c.querySelector('h3')) : null;
        return h ? h.textContent.trim() : '';
    }
    /* ---------- the Grocery List door's count ----------
       The list lives on the Cooking page: its state (the
       picked recipes, the hand-added extras, the ticks) is
       kept in local storage by that page, and its items are
       derived from the picked recipes there. The count of
       things still to buy is computed live, never carried:
       on the Cooking page from the page's own count
       (__jboGroceryToBuy — the same derivation the bubble
       renders); on any other page from the snapshot the
       Cooking page last published, accepted only while the
       stored state it was taken from is unchanged. When no
       true count exists the row shows none — a count is
       never guessed. */
    var PSR_GROC_LS = 'jbo-grocery-v1';
    var PSR_GROC_SNAP_LS = 'jbo-grocery-count-v1';
    function psrGroceryIsOpen() {
        var r = document.getElementById('gbRoot');
        return !!(r && !r.hidden && r.className.indexOf('gb-mode-grocery') !== -1);
    }
    function psrGrocerySnapTake(res) {
        if (!res || typeof res.n !== 'number') return;
        var snap = { n: res.n, picks: res.picks || [], extra: res.extra || [], checks: res.checks || {} };
        var prevSnap = lsGet(PSR_GROC_SNAP_LS);
        if (prevSnap && Array.isArray(prevSnap.items)
            && JSON.stringify(prevSnap.picks || []) === JSON.stringify(snap.picks)
            && JSON.stringify(prevSnap.extra || []) === JSON.stringify(snap.extra)
            && JSON.stringify(prevSnap.checks || {}) === JSON.stringify(snap.checks)) {
            snap.items = prevSnap.items; snap.pickNames = prevSnap.pickNames;
        }
        lsSet(PSR_GROC_SNAP_LS, snap);
    }
    function psrGroceryToBuy() {
        if (typeof window.__jboGroceryToBuy === 'function') {
            try {
                var res = window.__jboGroceryToBuy();
                if (res && typeof res.n === 'number') { psrGrocerySnapTake(res); return res.n; }
            } catch (e) {}
        }
        var st = lsGet(PSR_GROC_LS) || {};
        var picks = st.picks || [], extra = st.extra || [], checks = st.checks || {};
        if (!picks.length) {
            /* No picked recipes: the list is the extras alone,
               and those read straight from the state. */
            var n = 0;
            extra.forEach(function (x, i) { if (!checks['extra:' + i]) n++; });
            return n;
        }
        var snap = lsGet(PSR_GROC_SNAP_LS);
        if (snap && typeof snap.n === 'number'
            && JSON.stringify(snap.picks || []) === JSON.stringify(picks)
            && JSON.stringify(snap.extra || []) === JSON.stringify(extra)
            && JSON.stringify(snap.checks || {}) === JSON.stringify(checks)) return snap.n;
        return null;
    }
    /* ---------- the Grocery List, in place ----------
       (Johnny, 2026-12-08: the sheet's Grocery List row wore a
       collapsible's form but acted as a door — pressing it left
       the sheet for the Cooking page. It now expands inside the
       sheet, in the same form as Saved recipes and Watch list.
       The list is the page's own list: the one state
       (jbo-grocery-v1 — picks, hand-added extras, ticks) that
       both surfaces read and write, its items derived from the
       picked recipes by the page's own parseQty/buildItems math
       (copied here — the page exports only its count). Off the
       Cooking page the deck is absent, so the derived items
       ride the count snapshot: published beside the count
       whenever the sheet can derive them, read back only while
       the state they were derived from is byte-for-byte the
       stored state — the snapshot's existing honesty rule,
       extended from the number to the list itself. When neither
       holds, the sheet shows the extras it can prove and says
       where the picked recipes' items live; it never invents
       an item.) */
    var PSR_GROC_FRAC = { '\u00bc': 0.25, '\u00bd': 0.5, '\u00be': 0.75, '\u2153': 1 / 3, '\u2154': 2 / 3, '\u215b': 0.125, '\u215c': 0.375, '\u215d': 0.625, '\u215e': 0.875 };
    var PSR_GROC_UNIT_RE = '(cups?|tablespoons?|tbsp|teaspoons?|tsp|ounces?|oz|pounds?|lbs?|grams?|kg|ml|liters?|litres?|cloves?|cans?|bunch(?:es)?|heads?|stalks?|slices?|pieces?|packages?|bags?|box(?:es)?|pinch(?:es)?|dash(?:es)?)';
    function psrGrocParseQty(txt) {
        var m = txt.match(new RegExp('^\\s*(?:(\\d+(?:\\.\\d+)?)\\s*)?([0-9]+\\/[0-9]+|[\u00bc\u00bd\u00be\u2153\u2154\u215b\u215c\u215d\u215e])?\\s*' + PSR_GROC_UNIT_RE + '?\\s+(.+)$', 'i'));
        var whole = 0, frac = 0, unit = '', name = txt, qty = null;
        if (m) {
            whole = m[1] ? parseFloat(m[1]) : 0;
            if (m[2]) frac = PSR_GROC_FRAC[m[2]] != null ? PSR_GROC_FRAC[m[2]] : (function () { var p = m[2].split('/'); return p.length === 2 ? (parseFloat(p[0]) / parseFloat(p[1])) : 0; })();
            if (m[1] || m[2]) { qty = whole + frac; unit = (m[3] || '').toLowerCase(); name = m[4]; }
        } else {
            var m2 = txt.match(new RegExp('^\\s*(\\d+(?:\\.\\d+)?)\\s*' + PSR_GROC_UNIT_RE + '\\s+(.+)$', 'i'));
            if (m2) { qty = parseFloat(m2[1]); unit = m2[2].toLowerCase(); name = m2[3]; }
        }
        name = name.split('(')[0].split(',')[0].replace(/\s+/g, ' ').trim();
        name = name.replace(/^(large|medium|small|fresh)\s+/i, '');
        return { qty: qty, unit: unit, name: name, key: (name.toLowerCase() + '|' + unit) };
    }
    function psrGrocFmtQty(q) {
        var whole = Math.floor(q + 1e-9);
        var rem = q - whole;
        var glyphs = [[0.25, '\u00bc'], [1 / 3, '\u2153'], [0.5, '\u00bd'], [2 / 3, '\u2154'], [0.75, '\u00be']];
        for (var i = 0; i < glyphs.length; i++) {
            if (Math.abs(rem - glyphs[i][0]) < 0.04) return (whole ? String(whole) : '') + glyphs[i][1];
        }
        if (rem < 0.04) return String(whole);
        return (Math.round(q * 10) / 10).toString();
    }
    function psrGrocState() {
        var st = lsGet(PSR_GROC_LS) || {};
        st.picks = Array.isArray(st.picks) ? st.picks : [];
        st.extra = Array.isArray(st.extra) ? st.extra : [];
        st.checks = (st.checks && typeof st.checks === 'object') ? st.checks : {};
        return st;
    }
    /* Derive the items from the deck in this document, by the
       page's own rules (live Cook picks win over stored picks;
       the cook view's servings multiplier prices each dish).
       Returns null when this page carries no deck. */
    function psrGrocDerive(st) {
        var wrappers = document.querySelectorAll('.recipe-wrapper');
        if (!wrappers.length) return null;
        var live = [];
        wrappers.forEach(function (w) {
            var tog = null;
            for (var i = 0; i < w.children.length; i++) {
                if (w.children[i].classList && w.children[i].classList.contains('cook-toggle')) { tog = w.children[i]; break; }
            }
            if (tog && tog.classList.contains('selected')) {
                var c = w.querySelector('.recipe-content');
                if (c && c.id) live.push(c.id);
            }
        });
        var picks = live.length ? live : st.picks;
        var byKey = {}, order = [];
        picks.forEach(function (id) {
            var c = document.getElementById(id);
            var w = c && c.closest ? c.closest('.recipe-wrapper') : null;
            if (!w) return;
            var mult = (window.__jboServGet ? window.__jboServGet(id) : 1) || 1;
            w.querySelectorAll('.recipe-content .recipe-list li').forEach(function (li) {
                var txt = li.textContent.replace(/\s+/g, ' ').trim();
                if (!txt) return;
                var p = psrGrocParseQty(txt);
                if (!p.name) return;
                if (!byKey[p.key]) { byKey[p.key] = { key: p.key, name: p.name, unit: p.unit, qty: 0, hasQty: false, count: 0 }; order.push(p.key); }
                var it = byKey[p.key];
                it.count++;
                if (p.qty != null) { it.qty += p.qty * mult; it.hasQty = true; }
            });
        });
        var items = order.map(function (k) {
            var it = byKey[k];
            return { key: it.key, name: it.name, qty: it.hasQty ? (psrGrocFmtQty(it.qty) + (it.unit ? ' ' + it.unit : '')) : (it.count > 1 ? '\u00d7' + it.count : '') };
        });
        var pickNames = picks.map(function (id) {
            var c = document.getElementById(id);
            var w = c && c.closest ? c.closest('.recipe-wrapper') : null;
            return { id: id, name: w ? (psrCardTitle(w) || id) : id };
        });
        return { items: items, pickNames: pickNames, picks: picks };
    }
    function psrGrocPublish(st, items, pickNames) {
        var n = 0;
        items.forEach(function (it) { if (!st.checks[it.key]) n++; });
        st.extra.forEach(function (x, i) { if (!st.checks['extra:' + i]) n++; });
        lsSet(PSR_GROC_SNAP_LS, { n: n, picks: st.picks, extra: st.extra, checks: st.checks, items: items, pickNames: pickNames });
        return n;
    }
    function psrGrocView() {
        var st = psrGrocState();
        var d = psrGrocDerive(st);
        if (d) {
            st.picks = d.picks;
            psrGrocPublish(st, d.items, d.pickNames);
            return { st: st, items: d.items, pickNames: d.pickNames, picks: d.picks };
        }
        var snap = lsGet(PSR_GROC_SNAP_LS);
        if (snap && Array.isArray(snap.items)
            && JSON.stringify(snap.picks || []) === JSON.stringify(st.picks)
            && JSON.stringify(snap.extra || []) === JSON.stringify(st.extra)
            && JSON.stringify(snap.checks || {}) === JSON.stringify(st.checks)) {
            return { st: st, items: snap.items, pickNames: Array.isArray(snap.pickNames) ? snap.pickNames : st.picks.map(function (id) { return { id: id, name: id }; }), picks: st.picks };
        }
        return { st: st, items: null, pickNames: st.picks.map(function (id) { return { id: id, name: id }; }), picks: st.picks };
    }
    /* One write path for every grocery edit in the sheet: the
       state goes to the one key, the snapshot is refreshed from
       whatever items are provably known (a fresh derivation, or
       the view the edit was made from — a pick removal passes
       no view, because its items are exactly what changed),
       and the sheet re-renders so the header count, the Cooking
       group fact and the verdict clause move together. */
    function psrGrocCommit(st, view) {
        lsSet(PSR_GROC_LS, st);
        var d = psrGrocDerive(st);
        if (d) psrGrocPublish(st, d.items, d.pickNames);
        else if (view && view.items) psrGrocPublish(st, view.items, view.pickNames);
        renderPsr();
    }
    var PSR_GROC_ORDER = ['Produce', 'Bakery', 'Meat & Seafood', 'Dairy & Eggs', 'Pantry', 'Spices & Seasonings', 'Frozen', 'Other'];
    var PSR_GROC_RULES = [
        ['Meat & Seafood', /\bsalt pork\b/],
        ['Bakery', /\btortillas?\b/],
        ['Dairy & Eggs', /\bpepper jack\b/],
        ['Produce', /\b(bell peppers?|jalapeños?|jalapenos?|poblanos?|serranos?|habaneros?|anaheim|fresno|green beans?|snap peas?|snow peas?|sugar snap peas?|garlic cloves?|butter lettuce|butterhead)\b/],
        ['Pantry', /\b(canned|broth|stock|bouillon|fish sauce|oyster sauce|coconut milk|peanut butter|almond butter|cashew butter|tahini|sardines?|anchov\w*|lemon juice|lime juice|orange juice|pineapple juice|tomato juice|apple juice|apple butter|condensed soup|cream of (chicken|mushroom|celery) soup)\b/],
        ['Frozen', /\b(frozen|puff pastry|phyllo|filo|ice cream|sorbet|gelato|whipped topping)\b/],
        ['Spices & Seasonings', /\b(dried (oregano|basil|thyme|rosemary|sage|dill|marjoram|tarragon|parsley|chives|cilantro)|garlic powder|onion powder|chili powder|curry powder|chipotle powder|ancho powder|mustard powder|mustard seeds?|dry mustard|dry rub|ground (ginger|mustard|coriander|cumin|turmeric|cinnamon|cloves|nutmeg|allspice|cardamom|pepper)|smoked paprika|paprika|cayenne|cumin|turmeric|cinnamon|nutmeg|allspice|cardamom|cloves|fenugreek|fennel seeds?|caraway|anise|garam masala|five[- ]spice|italian seasoning|cajun seasoning|taco seasoning|poultry seasoning|pumpkin pie spice|apple pie spice|seasoning (blend|salt|mix)|seasoned salt|old bay|za'?atar|sumac|saffron|cream of tartar|bay (leaf|leaves)|peppercorns?|black pepper|white pepper|red pepper flakes|crushed red pepper|celery (seed|salt)|garlic salt|onion flakes|herbes de provence|kosher salt|sea salt|table salt|salt|pepper|coriander)\b/],
        ['Meat & Seafood', /\b(beef|pork|chicken|turkey|lamb|veal|duck|bacon|pancetta|prosciutto|ham|sausage|kielbasa|chorizo|andouille|bratwurst|pepperoni|salami|capicola|mortadella|hot dogs?|steaks?|chuck|brisket|short ribs|ribs|tenderloin|meatballs?|shrimp|prawns?|salmon|cod|haddock|halibut|sea bass|trout|tilapia|catfish|swordfish|mahi|snapper|flounder|sole|tuna|crab|lobster|scallops?|clams?|mussels?|oysters?|squid|calamari|octopus|fish)\b/],
        ['Pantry', /\b(canned|tomato sauce|tomato paste|tomato purée|tomato puree|crushed tomatoes|diced tomatoes|stewed tomatoes|sun-dried tomatoes|sundried tomatoes|marinara|pasta sauce|pizza sauce|enchilada sauce|alfredo sauce|pesto|soy sauce|tamari|hoisin sauce|worcestershire|hot sauce|tabasco|sriracha|chili crisp|sambal|gochujang|bbq sauce|barbecue sauce|ketchup|mayonnaise|mayo|mustard|salad dressing|ranch dressing|honey|maple syrup|agave|molasses|corn syrup|brown sugar|granulated sugar|powdered sugar|confectioners|raw sugar|cane sugar|coconut sugar|sugar|flour|cornstarch|cornmeal|polenta|grits|baking powder|baking soda|yeast|gelatin|cocoa|chocolate chips|baking chocolate|dark chocolate|milk chocolate|white chocolate|bittersweet chocolate|chocolate|vanilla extract|almond extract|extract|breadcrumbs|panko|crackers|graham crackers|tortilla chips|potato chips|olive oil|vegetable oil|canola oil|avocado oil|sesame oil|grapeseed oil|peanut oil|sunflower oil|safflower oil|coconut oil|cooking spray|shortening|lard|vinegar|miso|curry paste|harissa|tapenade|olives|capers|pickles|pickled|pepperoncini|sauerkraut|kimchi|jam|jelly|preserves|marmalade|nutella|hazelnut spread|rice paper|spring roll wrappers?|wonton wrappers?|egg roll wrappers?|dumpling wrappers?|gyoza wrappers?|noodles?|spaghetti|penne|rigatoni|ziti|fusilli|rotini|farfalle|orecchiette|gemelli|macaroni|elbow|fettuccine|linguine|angel hair|lasagna|manicotti|shells|orzo|ramen|udon|soba|couscous|quinoa|bulgur|farro|barley|millet|oats|oatmeal|wild rice|rice|beans|chickpeas|garbanzo|lentils|split peas|black-eyed peas|refried beans|almonds|walnuts|pecans|cashews|pistachios|hazelnuts|macadamia|pine nuts|peanuts|chestnuts|sesame seeds|sunflower seeds|pumpkin seeds|pepitas|poppy seeds|flax ?seeds?|chia seeds|hemp seeds|raisins|currants|dried cranberries|dried apricots|dried cherries|dried figs|dried mango|prunes|coconut flakes|shredded coconut|desiccated coconut|wine|beer|bourbon|marsala|espresso|matcha|coffee|soy)\b/],
        ['Dairy & Eggs', /\b(buttermilk|half-and-half|heavy cream|whipping cream|sour cream|cream cheese|cottage cheese|ricotta|mascarpone|crème fraîche|creme fraiche|yogurt|milk|cream|butter|ghee|eggs?|egg yolks?|egg whites?|cheese|cheddar|mozzarella|parmesan|parmigiano|pecorino|romano|gruyère|gruyere|provolone|fontina|gouda|brie|camembert|feta|halloumi|manchego|asiago|monterey jack|colby|muenster|havarti|burrata|gorgonzola|stilton|emmental|swiss)\b/],
        ['Bakery', /\b(bread|baguette|ciabatta|sourdough|brioche|challah|focaccia|pita|naan|flatbread|lavash|bagels?|croissants?|buns?|rolls?|english muffins?|pizza dough|pizza crust|pie crust|pie dough|ladyfingers|biscuits?|cornbread)\b/],
        ['Produce', /\b(onions?|shallots?|garlic|scallions?|green onions?|leeks?|chives|celery|carrots?|potato(?:es)?|sweet potato(?:es)?|yams?|parsnips?|turnips?|rutabaga|beets?|radish|daikon|fennel|cabbage|bok choy|broccoli|broccolini|cauliflower|romanesco|brussels sprouts?|kale|chard|spinach|lettuce|romaine|arugula|endive|radicchio|watercress|mixed greens|spring mix|cucumbers?|zucchini|yellow squash|butternut squash|acorn squash|spaghetti squash|delicata|squash|eggplant|mushrooms?|portobello|cremini|shiitake|tomato(?:es)?|tomatillos?|okra|plantains?|yuca|cassava|jicama|kohlrabi|celeriac|sunchokes?|ginger|lemongrass|tofu|tempeh|edamame|asparagus|artichokes?|avocados?|corn|peas|bean sprouts|sprouts|basil|cilantro|parsley|mint|dill|rosemary|thyme|sage|oregano|tarragon|marjoram|chervil|sorrel|apples?|bananas?|lemons?|limes?|oranges?|grapefruit|tangerines?|clementines?|mandarins?|mangoes|mango|papaya|pineapple|coconut|peaches|nectarines?|plums?|pears?|grapes|strawberr\w+|blueberr\w+|raspberr\w+|blackberr\w+|cranberr\w+|cherries|cherry|melon|watermelon|cantaloupe|honeydew|kiwi|figs?|dates|pomegranate|persimmon|rhubarb|quince)\b/]
    ];
    function psrGrocSection(name) {
        var low = ' ' + String(name || '').toLowerCase().replace(/\s+/g, ' ') + ' ';
        for (var i = 0; i < PSR_GROC_RULES.length; i++) {
            if (PSR_GROC_RULES[i][1].test(low)) return PSR_GROC_RULES[i][0];
        }
        return 'Other';
    }
    function psrGrocBodyHTML() {
        var v = psrGrocView();
        var st = v.st, checks = st.checks;
        var h = '';
        if (!v.picks.length && !st.extra.length) {
            h += '<p class="psr-sub">Nothing on the list yet. Tap Cook on two or three recipe cards and the list builds itself from their ingredients.</p>';
        } else {
            if (v.pickNames.length) {
                h += '<div class="psr-groc-chips">' + v.pickNames.map(function (pn) {
                    return '<span class="psr-groc-chip">' + esc(pn.name) + '<button type="button" data-psr-groc-rmpick="' + escA(pn.id) + '" aria-label="Remove ' + escA(pn.name) + ' from the list">×</button></span>';
                }).join('') + '</div>';
            }
            var entries = [];
            if (v.items) {
                v.items.forEach(function (it) {
                    var done = !!checks[it.key];
                    entries.push({ sec: psrGrocSection(it.name), html: '<li class="psr-groc-item' + (done ? ' done' : '') + '"><input type="checkbox" data-psr-groc-check="' + escA(it.key) + '"' + (done ? ' checked' : '') + ' aria-label="Got ' + escA(it.name) + '"><span class="psr-groc-name">' + (it.qty ? '<span class="psr-groc-qty">' + esc(it.qty) + '</span> ' : '') + esc(it.name) + '</span></li>' });
                });
            } else if (v.picks.length) {
                h += '<p class="psr-sub">The items from your picked recipes are listed on the Cooking page — open the list there once and they will show here too.</p>';
            }
            st.extra.forEach(function (x, i) {
                var key = 'extra:' + i, done = !!checks[key];
                entries.push({ sec: psrGrocSection(psrGrocParseQty(x).name || x), html: '<li class="psr-groc-item' + (done ? ' done' : '') + '"><input type="checkbox" data-psr-groc-check="' + key + '"' + (done ? ' checked' : '') + ' aria-label="Got ' + escA(x) + '"><span class="psr-groc-name">' + esc(x) + '</span><button type="button" class="psr-untick" data-psr-groc-rmextra="' + i + '" aria-label="Remove ' + escA(x) + '">×</button></li>' });
            });
            PSR_GROC_ORDER.forEach(function (sec) {
                var rows = entries.filter(function (e) { return e.sec === sec; });
                if (!rows.length) return;
                h += '<div class="psr-groc-group">' + esc(sec) + ' · ' + rows.length + '</div><ul class="psr-groc-list">' + rows.map(function (e) { return e.html; }).join('') + '</ul>';
            });
        }
        h += '<div class="psr-cost-addrow"><input class="psr-input" data-psr-groc-in placeholder="Add an item…" aria-label="Add an item to the grocery list" autocomplete="off"><button type="button" class="psr-btn" data-psr-groc-add>Add</button></div>';
        if (Object.keys(checks).length) h += '<div><button type="button" class="psr-btn" data-psr-groc-clear>Clear ticked</button></div>';
        return h;
    }
    var SAVED_TITLES_LS = 'jbo-saved-titles-v1';
    function psrSavedItems() {
        if (!profileLocalVisible()) return [];
        var keys = lsGet(SAVED_LS) || [];
        var titles = {};
        document.querySelectorAll('.recipe-wrapper').forEach(function (w) {
            var k = psrCardKey(w);
            if (k) titles[k] = psrCardTitle(w);
        });
        /* The deck teaches the titles; the cache remembers them.
           The sheet opens on pages with no deck in the document —
           there the rows still carry the dishes' names, learned
           the last time the deck was on the page (Johnny's
           screenshot, 2026-12-06: two rows reading "Saved
           recipe"). Deck-resolved titles win and refresh the
           cache; the generic label is the last resort, for a key
           whose card has never been seen. */
        var cache = lsGet(SAVED_TITLES_LS) || {};
        var dirty = false;
        Object.keys(titles).forEach(function (k) {
            if (titles[k] && cache[k] !== titles[k]) { cache[k] = titles[k]; dirty = true; }
        });
        if (dirty) lsSet(SAVED_TITLES_LS, cache);
        var pub = psrPublished ? psrPublished.titles : {};
        var missing = false;
        var items = keys.map(function (k) {
            var t = titles[k] || pub[k] || cache[k] || '';
            if (!t) missing = true;
            return { key: k, t: t || 'Saved recipe', slug: (psrPublished && psrPublished.slugs[k]) || null };
        });
        /* A title the deck on this page and the cache between
           them cannot supply is fetched from the published deck
           data itself (psrPublishedLoad) — the cache alone was
           the 2026-12-06 00:39 defect: a phone that had never
           rendered the deck had no cache, so its rows read
           "Saved recipe" even though the dishes exist. */
        if (missing) psrPublishedLoad();
        return items;
    }

    /* ---------- saved recipes: the published deck data ----------
       The deck's canonical published form is recipes.html
       itself — its static cards are in that file, and its live
       cards come from the recipe inbox's public /approved list
       (the same call the recipes page makes). The sheet reads
       both, once per page load, so a saved row can carry its
       dish's real name on any page, first visit, with no deck
       in the document and no cache entry. The localStorage
       cache above stays as an accelerator (it paints instantly
       and is refreshed from this data); it is never the only
       source. Slugs for live recipes ride along: they are the
       hash the recipes page opens from (Defect 3's doorway). */
    var psrPublished = null;        // { titles: {}, slugs: {}, deckOk, liveOk }
    var psrPublishedState = 'idle'; // idle | loading | ready
    var psrPendingCard = null;      // a row press waiting on this data
    function psrPublishedLoad() {
        if (psrPublishedState !== 'idle') return;
        psrPublishedState = 'loading';
        var titles = {}, slugs = {}, settled = 0, deckOk = false, liveOk = false;
        function finish() {
            settled++;
            if (settled < 2) return;
            psrPublished = { titles: titles, slugs: slugs, deckOk: deckOk, liveOk: liveOk };
            psrPublishedState = 'ready';
            var cache = lsGet(SAVED_TITLES_LS) || {};
            var dirty = false;
            Object.keys(titles).forEach(function (k) {
                if (cache[k] !== titles[k]) { cache[k] = titles[k]; dirty = true; }
            });
            if (dirty) lsSet(SAVED_TITLES_LS, cache);
            if (psrPendingCard) {
                var p = psrPendingCard; psrPendingCard = null;
                psrOpenCard(p.key, p.slug, p.kind);
                return;
            }
            if (scrim && !scrim.hidden) renderPsr();
        }
        try {
            fetch('recipes.html').then(function (r) { return r.text(); }).then(function (html) {
                var doc = new DOMParser().parseFromString(html, 'text/html');
                doc.querySelectorAll('.recipe-wrapper').forEach(function (w) {
                    var k = psrCardKey(w);
                    if (k) { var t = psrCardTitle(w); if (t) titles[k] = t; }
                });
                deckOk = true;
            }).catch(function () {}).then(finish);
        } catch (e) { finish(); }
        try {
            fetch(INBOX + '/approved').then(function (r) { return r.json(); }).then(function (d) {
                ((d && d.recipes) || []).forEach(function (rec) {
                    if (!rec || !rec.id) return;
                    var t = rec.title || rec.name;
                    if (t) titles['live:' + rec.id] = t;
                    if (rec.slug) slugs['live:' + rec.id] = rec.slug;
                });
                liveOk = true;
            }).catch(function () {}).then(finish);
        } catch (e) { finish(); }
    }

    /* ---------- my recipes: the visitor's own submissions ---------- */
    function psrMineItems() {
        if (!profileLocalVisible()) return [];
        var list = lsGet(MINE_KEY) || [];
        return list.map(function (r) {
            var chip;
            if (r.unsent) chip = 'Not sent yet';
            else if (!r.workup || r.workup.stage !== 'done') chip = 'Building';
            else chip = 'In review';
            return { id: r.id, t: r.title || 'Untitled recipe', chip: chip, slug: r.slug || null };
        });
    }

    /* ---------- the watch list: shared store, finance namespace ---------- */
    function finMirror() {
        /* No forever cache (2026-12-06): the mirror is rebuilt
           whenever the stored record's raw string no longer
           matches the one finState was built (or last persisted)
           from, so a write by another surface — the Finance
           page's own store, the account sync engine — is seen
           on the next read instead of being masked by the copy
           this sheet first read. */
        var raw = null;
        try { raw = localStorage.getItem(FIN_LS); } catch (e) {}
        if (finState && raw === finStateRaw) return finState;
        var m = null;
        try { m = raw ? JSON.parse(raw) : null; } catch (e) { m = null; }
        finState = { own: (m && m.own) || [], watch: (m && m.watch) || [], sig: (m && m.sig) || null, cost: (m && m.cost) || null, wu: (m && m.wu) || 0, ou: (m && m.ou) || 0 };
        finStateRaw = raw;
        return finState;
    }
    function finPersistMirror() {
        var st = finMirror();
        lsSet(FIN_LS, st);
        try { finStateRaw = JSON.stringify(st); } catch (e) {}
    }
    /* Direct adoption signal (2026-12-06, round 2): a sheet write
       updates the mirror synchronously (finPersistMirror), and this
       event tells the Finance page's picker to re-read that mirror
       NOW — the same jbo-profile signal applyFinance dispatches —
       instead of the picker learning of a sheet edit only through
       the sync engine's 1.5 s mirror watcher cycle. */
    function finSignalPicker() {
        try { document.dispatchEvent(new CustomEvent('jbo-profile', { detail: { source: 'sheet-watch' } })); } catch (e) {}
    }
    function finSignedIn() { var S = window.__jboAccountSync; return !!(S && S.signedIn()); }
    function finVisible() { return profileLocalVisible(); }
    /* The finance namespace's transport: the ACCOUNT store while
       signed in (the sync engine in this file's earlier block),
       the device-key inbox exactly as before while signed out.
       Both answer in the inbox's own shape ({status, data:{ok,
       version, data}}) so the logic below never knows which
       carried the call. */
    function finApi(path, body) {
        var S = window.__jboAccountSync;
        if (S && S.signedIn()) {
            if (path === '/profile-get') {
                return S.get(FIN_NS).then(function (r) {
                    if (r.state === 'ok') return { status: 200, data: { ok: true, version: r.version, data: r.data } };
                    if (r.state === 'empty') return { status: 200, data: { ok: true, version: 0, data: null } };
                    return { status: 0, data: {} };
                });
            }
            return S.put(FIN_NS, body.data, body.baseVersion).then(function (res) {
                return { status: res.status, data: res.body || {} };
            });
        }
        return api(path, body);
    }
    function finFetch() {
        var dk = deviceKey();
        if (!dk && !finSignedIn()) return Promise.resolve(false);
        return finApi('/profile-get', { deviceKey: dk, ns: FIN_NS }).then(function (r) {
            if (r && r.status === 200 && r.data && r.data.data) {
                var d = r.data.data;
                var local = finMirror();
                var keepSig = local.sig;
                /* Stamp-aware adoption (2026-12-06): per list,
                   a local stamp newer than the server's means
                   this device holds the last value entered — it
                   is kept whole (removals included) and a push
                   back to the account is owed; otherwise the
                   server's list and stamp are adopted. */
                var pushOwed = false;
                var own, ou, watch, wu;
                if ((local.ou || 0) > (d.ou || 0)) { own = local.own; ou = local.ou || 0; pushOwed = true; }
                else { own = d.own || []; ou = d.ou || 0; }
                if ((local.wu || 0) > (d.wu || 0)) { watch = local.watch; wu = local.wu || 0; pushOwed = true; }
                else { watch = d.watch || []; wu = d.wu || 0; }
                /* Read the local cost bases FRESH at resolution
                   time, not from the snapshot taken when this
                   fetch started: a save made in the sheet while
                   the fetch was in flight carries the newest
                   stamp and must never be reverted by the fetch
                   landing late (found by the cost-basis gate,
                   2026-12-06). */
                var keepCost = (finLocal() || {}).cost || null;
                var cost = (d.cost && (!keepCost || (d.cost.t || 0) > (keepCost.t || 0))) ? d.cost : keepCost;
                if (keepCost && (keepCost.t || 0) > ((d.cost && d.cost.t) || 0)) pushOwed = true;
                finState = { own: own, watch: watch, sig: (d.sig && (!keepSig || (d.sig.t || 0) > (keepSig.t || 0))) ? d.sig : keepSig, cost: cost, wu: wu, ou: ou };
                finVersion = r.data.version || 0;
                finPersistMirror();
                if (pushOwed) return finPut().then(function () { return true; });
                return true;
            }
            return false;
        }).catch(function () { return false; });
    }
    function finPut() {
        var dk = deviceKey();
        if (!dk && !finSignedIn()) return Promise.resolve(false);
        var st = finMirror();
        var wantWatch = st.watch.slice();
        var wantWu = st.wu || 0;
        return finApi('/profile-put', { deviceKey: dk, ns: FIN_NS, baseVersion: finVersion, data: { v: 1, own: st.own, watch: st.watch, sig: st.sig || null, cost: st.cost || null, wu: st.wu || 0, ou: st.ou || 0 } }).then(function (r) {
            if (r && r.status === 200 && r.data && r.data.ok) { finVersion = r.data.version || finVersion; finSignalPicker(); return true; }
            if (r && r.status === 409) {
                /* Someone else wrote first: pull their state, keep
                   the list this sheet just set, write on top. */
                return finFetch().then(function (ok) {
                    if (!ok) return false;
                    finState.watch = wantWatch;
                    finState.wu = wantWu;
                    finPersistMirror();
                    return finApi('/profile-put', { deviceKey: dk, ns: FIN_NS, baseVersion: finVersion, data: { v: 1, own: finState.own, watch: finState.watch, sig: finState.sig || null, cost: finState.cost || null, wu: finState.wu || 0, ou: finState.ou || 0 } }).then(function (r2) {
                        if (r2 && r2.status === 200 && r2.data && r2.data.ok) { finVersion = r2.data.version || finVersion; return true; }
                        return false;
                    });
                });
            }
            return false;
        }).catch(function () { return false; });
    }

    /* ---------- the sign-in gate for customizing presses ---------- */
    function psrResumeWrite(obj) {
        try {
            if (obj) { obj.ts = Date.now(); sessionStorage.setItem(PSR_RESUME_KEY, JSON.stringify(obj)); }
            else sessionStorage.removeItem(PSR_RESUME_KEY);
        } catch (e) {}
    }
    function psrResumeTake() {
        try {
            var raw = sessionStorage.getItem(PSR_RESUME_KEY);
            if (!raw) return null;
            var o = JSON.parse(raw);
            if (o && (Date.now() - (o.ts || 0)) < 30 * 60 * 1000) return o;
            sessionStorage.removeItem(PSR_RESUME_KEY);
        } catch (e) {}
        return null;
    }
    /* Run a customizing action now if signed in; otherwise raise
       the sign-in popup and let the resume flag complete the press
       after sign-in. Never a quiet device-only write. */
    function psrGate(resume, fn) {
        var A = window.__jboAuth;
        if (A && A.user) { fn(); return; }
        if (A && A.user === undefined) { A.ensure().then(function () { psrGate(resume, fn); }); return; }
        psrResumeWrite(resume);
        openGooglePopup();
    }
    function psrResumeRun() {
        var A = window.__jboAuth;
        if (!A || !A.user) return;
        var o = psrResumeTake();
        if (!o) return;
        psrResumeWrite(null);
        if (o.action === 'open') openSheet();
        else if (o.action === 'targets') { openSheet(); psrOpenEditor(); }
        else if (o.action === 'watch-add' && o.tick) { openSheet(); psrSetCat('finance'); psrWatchAdd(o.tick); }
        else if (o.action === 'watch-remove' && o.tick) { openSheet(); psrSetCat('finance'); psrWatchRemove(o.tick); }
        else if (o.action === 'mystocks') { openSheet(); psrOpenMyStocks(o.tick || null); }
        else if (o.action === 'cost-import') { pciOpen(); }
        else if (o.action === 'cost-set' && o.tick && o.entry) { openSheet(); psrCostSet(o.tick, o.entry); psrOpenMyStocks(); }
        else if (o.action === 'cost-remove' && o.tick) { openSheet(); psrCostRemove(o.tick); psrOpenMyStocks(); }
        else if (o.action === 'cost-toggle' && o.tick) { openSheet(); psrCostToggle(o.tick, !!o.on); psrOpenMyStocks(); }
    }

    /* ---------- the targets editor, moved in — the page's own node ---------- */
    function psrPrefillName(ed) {
        if (!ed) return;
        var nameInput = ed.querySelector('#profile-name');
        if (!nameInput || String(nameInput.value || '').trim()) return;
        var acctName = psrAccountName();
        if (!acctName) return;
        nameInput.value = acctName;
        try {
            nameInput.dispatchEvent(new Event('input', { bubbles: true }));
            nameInput.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (e2) {}
    }
    function psrOpenEditor() {
        psrSetCat('cooking');
        psrAttachEditor();
    }
    function psrAttachEditor() {
        if (!scrim) return;
        var slot = scrim.querySelector('[data-psr-editor]');
        if (!slot) return;
        var ed = document.getElementById('nutrition-profile');
        slot.hidden = false;
        if (ed) {
            if (!psrEdHome) psrEdHome = { p: ed.parentNode, n: ed.nextSibling, hidden: ed.hidden };
            if (ed.parentNode !== slot) slot.appendChild(ed);
            ed.hidden = false; /* the page keeps the node hidden at rest; its openers unhide it, and so does the sheet */
            /* A signed-in visitor's name arrives already filled
               from the account identity when the form's name
               field is empty (Johnny, 2026-12-05). The page layer
               re-fills the form from its roster entry whenever
               the node is unhidden (its MutationObserver), so the
               fill is asserted again after that pass settles. */
            psrPrefillName(ed);
            setTimeout(function () { psrPrefillName(ed); }, 80);
        } else {
            psrBuildOwnEditor(slot);
        }
        psrEditorOpen = true;
    }
    function psrRestoreEditor() {
        var ed = document.getElementById('nutrition-profile');
        if (ed && psrEdHome && psrEdHome.p) {
            if (ed.parentNode !== psrEdHome.p) {
                if (psrEdHome.n && psrEdHome.n.parentNode === psrEdHome.p) psrEdHome.p.insertBefore(ed, psrEdHome.n);
                else psrEdHome.p.appendChild(ed);
            }
            ed.hidden = psrEdHome.hidden;
        }
        if (!ed && scrim) {
            var slot = scrim.querySelector('[data-psr-editor]');
            if (slot) { slot.innerHTML = ''; slot.hidden = true; }
        }
        psrEditorOpen = false;
    }

    /* ---------- the sheet's own targets editor ----------
       On pages without the Cooking page's #nutrition-profile
       node, the sheet carries its own editor: the same fields,
       the same validation, the same writes (the roster key and
       its mirror, in the page's own shapes), so targets can be
       set from any page and the account sync carries them. Its
       state rides a plain object, so the sheet's re-renders
       never lose a half-typed form. */
    var psrOwnEd = null;
    /* The signed-in account's name, as stored on the account —
       the targets form arrives with it already filled when the
       roster entry carries no name of its own (Johnny,
       2026-12-05). */
    function psrAccountName() {
        var A = window.__jboAuth;
        var u = A ? A.user : null;
        if (u) {
            var n = String(u.name || u.profile_name || '').trim();
            if (n) return n;
        }
        return profileName() || '';
    }
    function psrOwnEdSeed() {
        var e = activeEntry();
        psrOwnEd = {
            name: e ? (e.name || psrAccountName()) : psrAccountName(),
            age: e && e.age ? String(e.age) : '',
            sex: e ? (e.sex || '') : '',
            weightLb: e && e.weightLb ? String(e.weightLb) : '',
            heightFt: e && e.heightFt ? String(e.heightFt) : '',
            heightIn: e ? String(e.heightIn || 0) : '',
            activity: e ? (e.activity || '') : '',
        };
    }
    function psrOwnEdField(label, inner) {
        return '<label class="psr-ed-field"><span>' + label + '</span>' + inner + '</label>';
    }
    function psrBuildOwnEditor(slot) {
        if (!psrOwnEd) psrOwnEdSeed();
        var s = psrOwnEd;
        var actOpts = '<option value="">Select</option>' + Object.keys(ACT).map(function (k) {
            return '<option value="' + k + '"' + (s.activity === k ? ' selected' : '') + '>' + esc(ACT[k]) + '</option>';
        }).join('');
        slot.innerHTML = '<div class="nutrition-profile psr-owned-editor">'
            + '<h5>Your daily targets</h5>'
            + '<p class="psr-sub">By default, scores use FDA Daily Values (2,000 kcal). Enter your details for targets matched to you \u2014 they\u2019ll update everywhere you are signed in.</p>'
            + '<div class="psr-ed-grid">'
            + psrOwnEdField('Your name', '<input type="text" data-psr-ed="name" autocomplete="name" value="' + escA(s.name) + '">')
            + psrOwnEdField('Age', '<input type="number" data-psr-ed="age" min="14" max="99" inputmode="numeric" placeholder="e.g. 33" value="' + escA(s.age) + '">')
            + psrOwnEdField('Sex', '<select data-psr-ed="sex"><option value="">Select</option><option value="female"' + (s.sex === 'female' ? ' selected' : '') + '>Female</option><option value="male"' + (s.sex === 'male' ? ' selected' : '') + '>Male</option></select>')
            + psrOwnEdField('Weight (lb)', '<input type="number" data-psr-ed="weightLb" min="60" max="600" inputmode="decimal" placeholder="e.g. 200" value="' + escA(s.weightLb) + '">')
            + psrOwnEdField('Height (ft)', '<input type="number" data-psr-ed="heightFt" min="3" max="8" inputmode="numeric" placeholder="5" value="' + escA(s.heightFt) + '">')
            + psrOwnEdField('Height (in)', '<input type="number" data-psr-ed="heightIn" min="0" max="11" inputmode="numeric" placeholder="0" value="' + escA(s.heightIn) + '">')
            + psrOwnEdField('Activity', '<select data-psr-ed="activity">' + actOpts + '</select>')
            + '</div>'
            + '<p class="psr-sub">Height is needed for the most accurate calorie estimate (Mifflin-St Jeor). Leave it blank for a rougher weight-only estimate.</p>'
            + '<div class="psr-ed-actions"><button type="button" class="psr-btn psr-btn-main" data-psr-ed-apply>Use my targets</button>'
            + '<button type="button" class="psr-btn" data-psr-ed-reset>Reset to FDA values</button></div>'
            + '<p class="psr-status" data-psr-ed-status role="status"></p>'
            + '</div>';
        slot.querySelectorAll('[data-psr-ed]').forEach(function (inp) {
            inp.addEventListener('input', function () { psrOwnEd[inp.getAttribute('data-psr-ed')] = inp.value; });
            inp.addEventListener('change', function () { psrOwnEd[inp.getAttribute('data-psr-ed')] = inp.value; });
        });
        var st = slot.querySelector('[data-psr-ed-status]');
        slot.querySelector('[data-psr-ed-apply]').addEventListener('click', function () { psrOwnEdApply(st); });
        slot.querySelector('[data-psr-ed-reset]').addEventListener('click', function () { psrOwnEdReset(st); });
    }
    function psrOwnEdWriteMirror(r) {
        var e = r && r.list && r.list[Math.min(r.active || 0, r.list.length - 1)];
        if (!e) { try { localStorage.removeItem('jbo-nutrition-profile-v1'); } catch (err) {} return; }
        lsSet('jbo-nutrition-profile-v1', { age: e.age, sex: e.sex, weightLb: e.weightLb, heightFt: e.heightFt, heightIn: e.heightIn, activity: e.activity });
    }
    function psrOwnEdApply(statusEl) {
        var s = psrOwnEd || {};
        var age = parseInt(s.age, 10), wt = parseFloat(s.weightLb);
        var miss = [];
        if (!age || age < 14 || age > 99) miss.push('age (14\u201399)');
        if (!s.sex) miss.push('sex');
        if (!wt || wt < 60 || wt > 600) miss.push('weight (60\u2013600 lb)');
        if (!s.activity || !PSR_ACT_FACTOR[s.activity]) miss.push('activity level');
        if (miss.length) {
            var words = miss.length > 1 ? miss.slice(0, -1).join(', ') + ' and ' + miss[miss.length - 1] : miss[0];
            if (statusEl) statusEl.textContent = 'Add your ' + words + ' to personalize.';
            return;
        }
        var ft = parseInt(s.heightFt, 10), inch = parseInt(s.heightIn, 10);
        var entry = {
            name: String(s.name || '').trim(), age: age, sex: s.sex, weightLb: wt,
            heightFt: isNaN(ft) ? null : ft, heightIn: isNaN(inch) ? 0 : inch,
            activity: s.activity,
        };
        var r = roster();
        var prevE = (r && r.list && r.list.length) ? r.list[Math.min(r.active || 0, r.list.length - 1)] : null;
        /* The write stamp the merges resolve by: a save that
           changes a field is the newest entry; a save that changes
           nothing keeps the previous stamp — re-saving is not a
           newer entry. */
        entry.u = (prevE && typeof prevE.u === 'number'
            && prevE.age === entry.age && prevE.sex === entry.sex
            && prevE.weightLb === entry.weightLb && prevE.heightFt === entry.heightFt
            && (prevE.heightIn || 0) === entry.heightIn && prevE.activity === entry.activity)
            ? prevE.u : Date.now();
        if (!r || !r.list || !r.list.length) r = { list: [entry], active: 0 };
        else r.list[Math.min(r.active || 0, r.list.length - 1)] = entry;
        lsSet(ROSTER_KEY, r);
        psrOwnEdWriteMirror(r);
        document.dispatchEvent(new CustomEvent('jbo-profile', { detail: { source: 'sheet-editor' } }));
        if (window.__jboAccountSync) window.__jboAccountSync.changed('cooking');
        if (statusEl) statusEl.textContent = 'Your targets are set \u2014 about ' + fmtNum(psrKcal(entry)) + ' kcal a day.';
        /* Saved: the editor closes and the section rests on its
           summary line (Johnny, 2026-12-05). */
        setTimeout(function () { if (scrim && !scrim.hidden) { psrRestoreEditor(); renderPsr(); } }, 600);
    }
    function psrOwnEdReset(statusEl) {
        var r = roster();
        if (r && r.list && r.list.length) {
            var i = Math.min(r.active || 0, r.list.length - 1);
            r.list.splice(i, 1);
            if (!r.list.length) {
                lsSet(ROSTER_KEY, { list: [], active: 0 });
                try { localStorage.removeItem('jbo-nutrition-profile-v1'); } catch (e) {}
            } else {
                r.active = Math.min(i, r.list.length - 1);
                lsSet(ROSTER_KEY, r);
                psrOwnEdWriteMirror(r);
            }
        } else {
            try { localStorage.removeItem('jbo-nutrition-profile-v1'); } catch (e) {}
        }
        psrOwnEd = null; psrOwnEdSeed();
        document.dispatchEvent(new CustomEvent('jbo-profile', { detail: { source: 'sheet-editor' } }));
        if (window.__jboAccountSync) window.__jboAccountSync.changed('cooking');
        if (statusEl) statusEl.textContent = 'Using FDA Daily Values (2,000 kcal reference).';
        /* Reset: the editor closes; the section rests on its
           set-targets door (Johnny, 2026-12-05). */
        setTimeout(function () { if (scrim && !scrim.hidden) { psrRestoreEditor(); renderPsr(); } }, 600);
    }

    /* ---------- watch list edits ---------- */
    /* ---------- the add-a-ticker check (2026-12-05) ----------
       Johnny's ruling, from his own live test: the field typed
       "LL" and the list took it. Only a stock the site covers may
       join — the universe the sync engine loads
       (window.__jboCovered). Anything else earns one plain line
       in place and adds nothing. */
    var psrTickNote = '';
    function psrSetTickNote(msg) {
        psrTickNote = msg || '';
        if (scrim) {
            var n = scrim.querySelector('[data-psr-ticknote]');
            if (n) n.textContent = psrTickNote;
        }
    }
    function psrTickOptions() {
        var C = window.__jboCovered;
        if (!C) return '';
        return C.keys().sort().map(function (k) { return '<option value="' + k + '"></option>'; }).join('');
    }
    function psrWatchValidate(v, done) {
        var C = window.__jboCovered;
        var unknown = 'Couldn\u2019t check that ticker just now \u2014 nothing was added. Try again in a moment.';
        if (!C) { done(false, unknown); return; }
        var decide = function () {
            var has = C.has(v);
            if (has === true) done(true);
            else if (has === false) done(false, 'Not a stock this site covers.');
            else done(false, unknown);
        };
        if (C.has(v) === null) C.ready().then(decide);
        else decide();
    }
    /* The prune: a symbol the site does not cover leaves the list
       wherever it stands — the self-heal for anything added before
       this check existed. Runs when the sheet opens, once the
       universe is known; a list already clean is untouched. One
       exception (2026-12-10): a symbol backed by the member's own
       ticker submission — pending, or approved and not yet
       published — stands, because the site promised it would;
       while that set is still being read the prune stands down
       whole and runs again when the set lands. */
    function psrPruneWatch() {
        if (!finVisible()) return;
        var C = window.__jboCovered;
        if (!C || !C.keys().length) return;
        var M = window.__jboMine;
        if (M && !M.known()) {
            M.ready().then(function () { if (M.known()) psrPruneWatch(); });
            return;
        }
        var st = finMirror();
        var clean = (st.watch || []).filter(function (t) { return C.has(t) === true || (M && M.has(t)); });
        if (clean.length === (st.watch || []).length) return;
        st.watch = clean;
        st.wu = Date.now();
        finPersistMirror();
        finSignalPicker();
        finPut();
        if (scrim && !scrim.hidden) renderPsr();
    }
    /* ---------- the watch rows' live prices ----------
       The site's own quote route (the Finance rows' source), one
       fetch per listed ticker, repainted in place; while the
       sheet stands open the beat is the site's quote beat (30
       seconds live). A symbol the route does not know keeps its
       row bare — no invented price. */
    var psrQuotes = {};
    var psrQuoteTimer = null;
    /* The snapshot fallback's loader (dual-source quotes,
       2026-12-08): one cached promise for
       quotes-snapshot.json, fetched relative — the same way
       this widget already fetches btc-state.json. */
    function psrQuoteSnapshot() {
        if (!psrQuoteSnapshot.p) {
            psrQuoteSnapshot.p = fetch('quotes-snapshot.json', { cache: 'no-store' })
                .then(function (r) { if (!r.ok) throw new Error('snapshot ' + r.status); return r.json(); })
                .catch(function () { return null; });
        }
        return psrQuoteSnapshot.p;
    }
    function psrSnapshotQuote(k, syms) {
        return psrQuoteSnapshot().then(function (snap) {
            if (!snap || !snap.quotes) return null;
            var sym = (snap.keys && snap.keys[k]) || null;
            var q = sym ? snap.quotes[sym] : null;
            if (!q) {
                for (var i = 0; i < syms.length; i++) {
                    if (snap.quotes[syms[i]]) { q = snap.quotes[syms[i]]; break; }
                }
            }
            if (!q || typeof q.price !== 'number') return null;
            return { price: q.price, change_pct: q.change_pct, quote_time: q.quote_time, from_snapshot: true };
        });
    }
    function psrFetchQuote(k) {
        if (k === 'BTC') {
            /* Bitcoin's live price is the Bitcoin block's own
               source — Coinbase spot, the feed the block's live
               registry reads — with the published btc-state.json
               price behind it. The quote Worker's universe is
               stocks; it does not carry BTC. */
            return fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot', { cache: 'no-store' })
                .then(function (r) { return r.json(); })
                .then(function (j) {
                    var v = parseFloat(j && j.data && j.data.amount);
                    if (v > 0) return { price: v };
                    throw new Error('spot');
                })
                .catch(function () {
                    return fetch('btc-state.json', { cache: 'no-store' })
                        .then(function (r) { return r.json(); })
                        .then(function (d) { return (d && typeof d.price === 'number' && d.price > 0) ? { price: d.price } : null; })
                        .catch(function () { return null; });
                });
        }
        var syms = [k];
        if (k.indexOf('.') >= 0) syms.push(k.replace('.', '-'));
        var attempt = function (i) {
            if (i >= syms.length) return psrSnapshotQuote(k, syms);
            return fetch('https://live-quote.johnbryantoneal.workers.dev/quote?symbol=' + encodeURIComponent(syms[i]), { cache: 'no-store' })
                .then(function (r) { return r.json(); })
                .then(function (j) {
                    if (j && typeof j.price === 'number') return j;
                    return attempt(i + 1);
                })
                .catch(function () { return attempt(i + 1); });
        };
        return attempt(0);
    }
    function psrPaintPrices() {
        if (!scrim || scrim.hidden) return;
        var lives = scrim.querySelectorAll('[data-psr-cost-live]');
        for (var m = 0; m < lives.length; m++) {
            var lk = lives[m].getAttribute('data-psr-cost-live');
            var lq = psrQuotes[lk];
            lives[m].textContent = lq ? '$' + lq.price.toFixed(2) : '';
        }
        /* The My Stocks gain/loss: computed from the same quote
           the row's price span paints, so the two never disagree.
           With shares it is the position's dollars; without, the
           per-share dollars. The % is the same either way. */
        var pnls = scrim.querySelectorAll('[data-psr-cost-pnl]');
        for (var j = 0; j < pnls.length; j++) {
            var pk = pnls[j].getAttribute('data-psr-cost-pnl');
            var pq = psrQuotes[pk];
            if (!pq) { pnls[j].textContent = ''; continue; }
            var pp = parseFloat(pnls[j].getAttribute('data-psr-cost-p'));
            var ps = parseFloat(pnls[j].getAttribute('data-psr-cost-s'));
            if (!isFinite(pp) || !(pp > 0)) { pnls[j].textContent = ''; continue; }
            var pct = (pq.price / pp - 1) * 100;
            var dol = (ps > 0 ? ps : 1) * (pq.price - pp);
            var sgn = function (n) { return n < 0 ? '\u2212' : '+'; };
            pnls[j].textContent = sgn(dol) + '$' + psrCostMoney(Math.abs(dol)) + ' (' + sgn(pct) + Math.abs(pct).toFixed(1) + '%)';
            pnls[j].className = 'psr-cost-pnl ' + (pct >= 0 ? 'psr-cost-gain' : 'psr-cost-loss');
        }
        /* The Watch list's second line: today's change, from the
           same quote cache (the route's own change_pct, held as
           q.chg), in the pnl slot's colour language. No quote or
           no change figure: the slot stays empty — the sheet never
           paints a number it does not hold. */
        var wchs = scrim.querySelectorAll('[data-psr-watch-chg]');
        for (var w = 0; w < wchs.length; w++) {
            var wq = psrQuotes[wchs[w].getAttribute('data-psr-watch-chg')];
            if (!wq || typeof wq.chg !== 'number' || !isFinite(wq.chg)) { wchs[w].textContent = ''; continue; }
            wchs[w].textContent = (wq.chg < 0 ? '\u2212' : '+') + Math.abs(wq.chg).toFixed(1) + '%';
            wchs[w].className = 'psr-cost-pnl ' + (wq.chg >= 0 ? 'psr-cost-gain' : 'psr-cost-loss');
        }
    }
    function psrRefreshQuotes() {
        if (!scrim || scrim.hidden) return;
        var qkeys = {};
        (finVisible() ? (finMirror().watch || []) : []).forEach(function (k) { qkeys[k] = 1; });
        Object.keys(psrCostItems()).forEach(function (k) { qkeys[k] = 1; });
        qkeys['BTC'] = 1;   /* the pinned Bitcoin row always shows its live price */
        Object.keys(qkeys).forEach(function (k) {
            var q = psrQuotes[k];
            if (q && (Date.now() - q.t) < 25000) return;
            psrFetchQuote(k).then(function (j) {
                if (j) { psrQuotes[k] = { price: j.price, chg: (typeof j.change_pct === 'number' ? j.change_pct : null), t: Date.now() }; psrPaintPrices(); psrPaintVerdict(); }
            });
        });
    }
    function psrQuoteBeatStart() {
        psrRefreshQuotes();
        if (psrQuoteTimer) return;
        psrQuoteTimer = setInterval(function () {
            if (!scrim || scrim.hidden) {
                clearInterval(psrQuoteTimer);
                psrQuoteTimer = null;
                return;
            }
            psrRefreshQuotes();
        }, 30000);
    }

    /* ---------- the verdict strip + the Finance fact (2026-12-07;
       v2 2026-12-08) ----------
       A segmented strip under the head — the person's day, one
       thought per segment, composed only of segments whose data
       is real and current: Bitcoin's reading (zone, score, day,
       and its standing in the indicator's whole published
       history), the person's own stocks' day move with its
       biggest movers as perspective, today's health fact (the
       day's log once any exists, else today's plan) with the
       Health Committee review's first next step riding quietly
       when the review itself produces one, and the groceries
       still to buy. A segment whose source is stale, absent, or
       uncomputable drops out silently; the strip never carries
       a guessed or placeholder figure. */
    var psrBtcDay = null;      // { zone, day } once proven fresh
    var psrBtcLoading = false;
    function psrBtcLoad() {
        if (psrBtcDay || psrBtcLoading) return;
        psrBtcLoading = true;
        try {
            fetch('btc-state.json', { cache: 'no-store' })
                .then(function (r) { return r.json(); })
                .then(function (d) {
                    psrBtcLoading = false;
                    var day = psrBtcDayOf(d);
                    if (day) { psrBtcDay = day; psrPaintVerdict(); }
                })
                .catch(function () { psrBtcLoading = false; });
        } catch (e) { psrBtcLoading = false; }
    }
    /* The published indicator state, read the way the site
       itself reads it: the zone is the live score against the
       settled bounds (buy at 7.79 or lower, sell at 92.91 or
       higher), and the day count is the completed days in that
       zone at the end of the published score series, plus
       today. The state must be current — a publish stamp older
       than 36 hours, or a series whose last day is more than
       two days behind today (ET), is a stopped source, and a
       stopped source says nothing. */
    function psrBtcDayOf(d) {
        if (!d || !d.score || typeof d.score.value !== 'number') return null;
        var asOf = Date.parse(d.as_of || '');
        if (!isFinite(asOf) || (Date.now() - asOf) > 36 * 3600 * 1000) return null;
        var bandOf = function (v) { return v <= 7.79 ? 'buy' : (v >= 92.91 ? 'sell' : 'hold'); };
        var band = bandOf(d.score.value);
        var ss = d.score_series;
        if (!ss || !ss.length) return null;
        var last = ss[ss.length - 1];
        if (!last || typeof last[0] !== 'string' || typeof last[1] !== 'number') return null;
        var todayET = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
        var ageDays = Math.round((Date.parse(todayET + 'T12:00:00Z') - Date.parse(last[0] + 'T12:00:00Z')) / 86400000);
        if (!(ageDays >= 0 && ageDays <= 2)) return null;
        var n = 0;
        for (var i = ss.length - 1; i >= 0; i--) {
            if (bandOf(ss[i][1]) === band) n++; else break;
        }
        var zone = band === 'buy' ? 'Buy zone' : (band === 'sell' ? 'Sell zone' : 'Hold zone');
        /* The reading's standing in the score's whole published
           history, from the same score_series the day count
           walks — the count the indicator face sentence itself
           makes ("only N of the closes stand below this
           reading"): the rank is 1 + the closes strictly on the
           cheaper side (buy) or the dearer side (sell); closes
           exactly equal to today's score count on neither side,
           so tied closes share the standing. Today's live
           reading is ranked against the published closes; it is
           not itself a close in the series. Hold readings carry
           no standing: the zone itself says the reading is
           unremarkable, and a rank there would dress an ordinary
           reading in extreme language. A series too short to
           rank against (under 100 closes) or holding a
           non-numeric value yields no standing — the segment
           falls back to zone, score and day, never a guess. */
        var tail = null;
        if (ss.length >= 100) {
            var below = 0, above = 0, ok = true;
            for (var j = 0; j < ss.length; j++) {
                var v = ss[j] && ss[j][1];
                if (typeof v !== 'number' || !isFinite(v)) { ok = false; break; }
                if (v < d.score.value) below++; else if (v > d.score.value) above++;
            }
            if (ok && band === 'buy') tail = psrRankWords(below + 1, 'cheapest');
            else if (ok && band === 'sell') tail = psrRankWords(above + 1, 'most expensive');
        }
        return { zone: zone, band: band, day: n + 1, score: d.score.value, tail: tail };
    }
    function psrOrdinal(n) {
        var v = n % 100;
        if (v >= 11 && v <= 13) return n + 'th';
        switch (n % 10) { case 1: return n + 'st'; case 2: return n + 'nd'; case 3: return n + 'rd'; default: return n + 'th'; }
    }
    function psrRankWords(rank, kind) {
        if (rank === 1) return 'The ' + kind + ' reading in the indicator\u2019s history.';
        return 'The ' + psrOrdinal(rank) + ' ' + kind + ' reading in the indicator\u2019s history.';
    }
    /* The day move of the person's own list: the equal-weight
       average of the day changes the quote route already
       returns for the My Stocks names (Bitcoin rides its own
       clause — its quote source carries no day change). At
       least half the names must answer before the average is
       spoken; fewer, and the move is not computed. */
    function psrDayMove() {
        if (!finVisible()) return null;
        var keys = Object.keys(psrCostItems()).filter(function (k) { return k !== 'BTC'; });
        if (!keys.length) return null;
        var sum = 0, got = 0;
        keys.forEach(function (k) {
            var q = psrQuotes[k];
            if (q && typeof q.chg === 'number' && isFinite(q.chg)) { sum += q.chg; got++; }
        });
        if (!got || got * 2 < keys.length) return null;
        return sum / got;
    }
    function psrMoveWords(mv) {
        var a = Math.abs(mv);
        if (a < 0.05) return 'flat today';
        return (mv > 0 ? 'up ' : 'down ') + a.toFixed(1) + '% today';
    }
    /* The stocks segment's one thought is the day's move; the
       biggest movers are perspective on that thought, from the
       same answered quotes the average is computed over (the
       same at-least-half rule governs the whole segment — a thin
       day drops the segment, movers and all). A mover must move
       enough to print at one decimal (0.05% or more); exactly
       flat names are not movers. Ties keep the order the names
       stand in the My Stocks record — the order their quotes
       were requested in — because the sort is stable. */
    function psrMovers() {
        if (!finVisible()) return null;
        var keys = Object.keys(psrCostItems()).filter(function (k) { return k !== 'BTC'; });
        if (!keys.length) return null;
        var rows = [];
        keys.forEach(function (k) {
            var q = psrQuotes[k];
            if (q && typeof q.chg === 'number' && isFinite(q.chg)) rows.push({ k: k, chg: q.chg });
        });
        if (!rows.length || rows.length * 2 < keys.length) return null;
        var sum = 0;
        rows.forEach(function (r) { sum += r.chg; });
        var gains = rows.filter(function (r) { return r.chg >= 0.05; }).sort(function (a, b) { return b.chg - a.chg; }).slice(0, 2);
        var falls = rows.filter(function (r) { return r.chg <= -0.05; }).sort(function (a, b) { return a.chg - b.chg; }).slice(0, 2);
        return { avg: sum / rows.length, gains: gains, falls: falls };
    }
    function psrMoverSide(list, noun, cls) {
        if (!list.length) return '';
        var names = list.map(function (r) {
            return esc(r.k) + ' <span class="' + cls + '">' + (r.chg < 0 ? '\u2212' : '+') + Math.abs(r.chg).toFixed(1) + '%</span>';
        });
        var joined = names.length === 2 ? (names[0] + ' and ' + names[1]) : names[0];
        return joined + (list.length === 2 ? ' lead the ' : ' leads the ') + noun;
    }
    /* The health segment: one thought — today. The day's log
       wins once any of it exists (the dictated daily log's
       entries for today on the health record, read from the raw
       record so this segment stands whether or not that field's
       own build has landed; else a session logged in the
       tracker), else today's plan from the standing week. The
       advice line is the Health Committee review's own first
       Next step, verbatim from psrRvCompute — never re-derived
       here — and it rides only under a fact, and only when the
       fact is short: the fact outranks the advice, and when the
       two compete the advice goes. Anything unreadable drops
       the segment silently, like every other segment. */
    function psrHealthSegment() {
        try {
            if (!profileLocalVisible()) return null;
            var p = psrHxState();
            var tk = psrHxKey(new Date());
            var sIdx = psrHxStandingIdx(p, new Date());
            var day = sIdx >= 0 ? p.weeks[sIdx].days[psrHxTodayIdx()] : null;
            var fact = null;
            var raw = lsGet(HX_LS);
            var entries = (raw && raw.days && typeof raw.days === 'object' && raw.days[tk] && Array.isArray(raw.days[tk].entries)) ? raw.days[tk].entries : null;
            if (entries && entries.length) {
                var KIND = { activity: 'Activity', lift: 'Workout', sauna: 'Sauna', supplement: 'Supplement', meal: 'Meal' };
                var labels = [], seenL = {};
                entries.forEach(function (e) {
                    if (!e || typeof e !== 'object' || e.kind === 'note') return;
                    var named = (typeof e.name === 'string' && e.name.trim()) ? e.name.trim() : null;
                    var lb = named || KIND[e.kind] || null;
                    if (!lb || seenL[lb]) return;
                    seenL[lb] = 1;
                    labels.push({ t: lb, kind: !named });
                });
                if (labels.length) {
                    var parts = labels.slice(0, 3).map(function (l, i) {
                        return (i > 0 && l.kind) ? l.t.charAt(0).toLowerCase() + l.t.slice(1) : l.t;
                    });
                    fact = (parts.length === 1 ? parts[0]
                        : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]) + ' logged today';
                } else fact = 'Day logged today';
            } else if (p.log && p.log[tk]) {
                fact = (day && day.rest !== true && day.name) ? (day.name + ' logged today') : 'Workout logged today';
            } else if (day) {
                if (day.rest === true) fact = 'Today: rest day.';
                else {
                    var nm = day.name || (day.lifts || []).slice(0, 2).map(function (l) { return l.name; }).filter(Boolean).join(' and ');
                    if (nm) fact = 'Today: ' + nm + '.';
                }
            }
            if (!fact) return null;
            var advice = null;
            if (fact.length <= 56 && typeof psrRvCompute === 'function') {
                var r = psrRvCompute(p);
                if (r && !r.empty && r.steps && r.steps.length && typeof r.steps[0].t === 'string' && r.steps[0].t) advice = r.steps[0].t;
            }
            return { fact: fact, advice: advice };
        } catch (e) { return null; }
    }
    function psrPaintVerdict() {
        if (!scrim || scrim.hidden) return;
        var mv = psrDayMove();
        var segs = [];
        if (psrBtcDay) {
            segs.push('<div class="psr-vseg psr-vseg-btc-' + psrBtcDay.band + '"><span class="psr-vseg-main">Bitcoin is in the <span class="psr-vzone-' + psrBtcDay.band + '">' + psrBtcDay.zone + '</span> at ' + psrBtcDay.score.toFixed(1) + ', day ' + psrBtcDay.day + '</span>'
                + (psrBtcDay.tail ? '<div class="psr-vseg-sub">' + psrBtcDay.tail + '</div>' : '') + '</div>');
        }
        var mv2 = psrMovers();
        if (mv2) {
            var w = psrMoveWords(mv2.avg);
            var dirCls = mv2.avg >= 0.05 ? 'psr-cost-gain' : (mv2.avg <= -0.05 ? 'psr-cost-loss' : '');
            var sub = [psrMoverSide(mv2.gains, 'gains', 'psr-cost-gain'), psrMoverSide(mv2.falls, 'falls', 'psr-cost-loss')].filter(Boolean).join(' \u00b7 ');
            segs.push('<div class="psr-vseg"><span class="psr-vseg-main">Your stocks are ' + (dirCls ? '<span class="' + dirCls + '">' + w + '</span>' : w) + '</span>'
                + (sub ? '<div class="psr-vseg-sub">' + sub + '</div>' : '') + '</div>');
        }
        var hs = psrHealthSegment();
        if (hs) {
            segs.push('<div class="psr-vseg"><span class="psr-vseg-main">' + esc(hs.fact) + '</span>'
                + (hs.advice ? '<div class="psr-vseg-sub">' + esc(hs.advice) + '</div>' : '') + '</div>');
        }
        var g = psrGroceryToBuy();
        if (g) segs.push('<div class="psr-vseg"><span class="psr-vseg-main">' + (g + (g === 1 ? ' grocery' : ' groceries') + ' to buy') + '</span></div>');
        var vEl = scrim.querySelector('[data-psr-verdict]');
        if (vEl) { vEl.innerHTML = segs.join(''); vEl.hidden = !segs.length; }
        /* The Finance group fact: the My Stocks count in the
           section header's own words, plus the day's move —
           painted only when the move itself is computed. */
        var fEl = scrim.querySelector('[data-psr-fact-finance]');
        if (fEl) {
            var n = finVisible() ? Object.keys(psrCostItems()).length : 0;
            fEl.textContent = (n && mv !== null)
                ? (n + (n === 1 ? ' stock' : ' stocks') + ' \u00b7 ' + psrMoveWords(mv))
                : '';
        }
    }

    /* ---------- Quote of the Day (2026-12-08) ----------
       One quote a day from the verified Quotes pool, dealt
       like a deck: a shuffled order worked through one card
       a day, no repeats until the pool is dealt through,
       then a fresh shuffle. The cycle state (seed, dealt
       set, current quote, day) lives on the member's
       ACCOUNT record — the qotd namespace of the profile
       store — so the same quote meets the member on every
       device. The deal itself is deterministic from that
       state plus the public pool (the rank is a hash of the
       stored seed and the quote's id), so two devices that
       open on the same morning compute the same card, and
       the version-checked write reconciles them: the loser
       adopts the winner's card from the 409. The dealt set
       holds ids, never positions, so quotes added to the
       pool later join the undealt portion by their own rank
       — no reshuffle, no reset. Only the pool's glance
       classes are dealt (the deck's own sizing, qlen-1..3:
       quote text of 155 characters or fewer); the long
       class is the deck's reading size, not a dashboard
       line. Signed out, none of this exists: the loader
       runs only inside the sheet (which opens only for a
       settled sign-in) and every paint re-checks the live
       session verdict — the gate-everything rule. */
    var QOTD_MAXLEN = 155;
    var psrQotdEntry = null;   // today's resolved pool entry
    var psrQotdDay = null;     // the ET day that entry is for
    var psrQotdLoading = false;
    var psrQotdDeep = false;
    var psrQotdPoolP = null;
    /* Slice E (2026-12-09): the day's photo, dealt alongside
       the quote from the View the World pool's cosmos (the
       pool's "space" class), architecture, paintings and
       animals classes — the class-filtered index in
       qotd-photos.js (1,454 entries at build time), loaded
       lazily exactly like the quotes pool, only for a settled
       signed-in member with the sheet open. */
    var psrQotdPhotoEntry = null;  // today's resolved photo entry
    var psrQotdPhotosP = null;
    var QOTD_PAIRS_CAP = 3000;
    function psrQotdPhotos() {
        if (window.QOTD_PHOTOS) return Promise.resolve(window.QOTD_PHOTOS);
        if (!psrQotdPhotosP) {
            psrQotdPhotosP = new Promise(function (resolve) {
                var sc = document.createElement('script');
                sc.src = 'qotd-photos.js';
                sc.onload = function () { resolve(window.QOTD_PHOTOS || null); };
                sc.onerror = function () { psrQotdPhotosP = null; resolve(null); };
                document.head.appendChild(sc);
            });
        }
        return psrQotdPhotosP;
    }
    /* The photo side of a stored state, with defaults for a
       pre-E record: the photo seed derives deterministically
       from the quote seed, so a legacy record gains a photo
       side without touching the quote side at all. */
    function psrQotdPhotoSide(st) {
        if (st && typeof st.pseed === 'number' &&
            Array.isArray(st.pdealt) && Array.isArray(st.pairs)) {
            return { pseed: st.pseed, pcycle: st.pcycle || 1,
                pcur: st.pcur || null, pdealt: st.pdealt.slice(),
                pairs: st.pairs.slice(), pepoch: st.pepoch || 1 };
        }
        return { pseed: ((st && typeof st.seed === 'number' ? st.seed : 0) ^ 2654435769) >>> 0,
            pcycle: 1, pcur: null, pdealt: [], pairs: [], pepoch: 1 };
    }
    /* Deal the day's photo for the day's quote (st.cur must be
       set). Mirrors the quote deal: deterministic rank from the
       photo seed, dealt set holds ids, no repeat until the
       class-filtered pool is dealt through, pool growth joins
       the undealt portion by rank. PAIR GUARANTEE: a photo
       already paired with THIS quote in the current pair epoch
       is excluded from the candidates, so the same combination
       cannot be dealt twice until every combination has been
       used. Epoch rollover (pairs cleared, pepoch + 1) happens
       when the pairs list reaches QOTD_PAIRS_CAP (the profile
       payload cap makes a full combinatorial epoch — 1,104 x
       1,454 = 1,605,216 days at build-time pool sizes —
       unstorable; the cap roll is the honest, reachable one),
       when pair-exclusion would otherwise leave no candidate
       at all for today's quote (whether the undealt photos are
       all pair-excluded, or the photo pool is dealt through and
       every photo in it is pair-excluded after the cycle roll),
       or if the serialized state would outgrow the payload
       budget. The photo cycle's own rollover never bypasses
       pair-exclusion: there is no unfiltered fallback pick. */
    function psrQotdDealPhoto(st, photos) {
        if (!photos || !photos.length) { st.pcur = null; return; }
        if (st.pairs.length >= QOTD_PAIRS_CAP) {
            st.pairs = []; st.pepoch += 1;
        }
        var pairSet = {};
        st.pairs.forEach(function (p) { pairSet[p] = true; });
        var dealtSet = {};
        st.pdealt.forEach(function (id) { dealtSet[id] = true; });
        function pick(excludePaired) {
            var best = null, bestRank = null;
            photos.forEach(function (p) {
                if (dealtSet[p.id]) return;
                if (excludePaired && pairSet[st.cur + '|' + p.id]) return;
                var r = psrQotdHash(st.pseed, p.id);
                if (!best || r < bestRank ||
                    (r === bestRank && p.id < best.id)) {
                    best = p; bestRank = r;
                }
            });
            return best;
        }
        var best = pick(true);
        if (!best) {
            var anyUndealt = photos.some(function (p) { return !dealtSet[p.id]; });
            if (anyUndealt) {
                // Every undealt photo is already paired with
                // today's quote in this epoch: roll the epoch.
                st.pairs = []; st.pepoch += 1; pairSet = {};
                best = pick(true);
            }
        }
        if (!best) {
            // The photo pool is dealt through: a fresh shuffle.
            // Pair-exclusion still applies after the roll — the
            // cycle rollover never falls back to an unfiltered
            // pick.
            st.pseed = Math.floor(Math.random() * 4294967296);
            st.pcycle += 1;
            st.pdealt = [];
            dealtSet = {};
            best = pick(true);
            if (!best) {
                // Every photo in the pool is already paired
                // with today's quote in this epoch, so
                // pair-exclusion leaves no candidate at all:
                // roll the pair epoch (the defined epoch
                // boundary) and deal from the cleared epoch.
                st.pairs = []; st.pepoch += 1; pairSet = {};
                best = pick(true);
            }
        }
        if (!best) return;
        st.pcur = best.id;
        st.pdealt.push(best.id);
        st.pairs.push(st.cur + '|' + best.id);
        if (JSON.stringify(st).length > 240000) {
            st.pairs = [st.cur + '|' + best.id];
            st.pepoch += 1;
        }
    }
    function psrQotdToday() {
        return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    }
    function psrQotdHash(seed, id) {
        // FNV-1a over seed + id: the same rank on every device.
        var h = 2166136261 >>> 0;
        var s = seed + ':' + id;
        for (var i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }
    function psrQotdPool() {
        if (window.QUOTES_DATA) return Promise.resolve(window.QUOTES_DATA);
        if (!psrQotdPoolP) {
            psrQotdPoolP = new Promise(function (resolve) {
                var sc = document.createElement('script');
                sc.src = 'quotes-data.js';
                sc.onload = function () { resolve(window.QUOTES_DATA || null); };
                sc.onerror = function () { psrQotdPoolP = null; resolve(null); };
                document.head.appendChild(sc);
            });
        }
        return psrQotdPoolP;
    }
    function psrQotdEligible(pool) {
        return (pool || []).filter(function (e) {
            return e && typeof e.id === 'string' &&
                typeof e.quote === 'string' &&
                e.quote.length <= QOTD_MAXLEN;
        });
    }
    /* The deal, pure: given the stored state (or null), the
       eligible pool and today's ET date, answer the state to
       store — or null when the stored state already names
       today's quote. */
    function psrQotdDeal(state, eligible, today, photos) {
        var st = state && typeof state === 'object' ? state : null;
        var photo = psrQotdPhotoSide(st);
        if (st && st.day === today && st.cur &&
            (photo.pcur || !photos || !photos.length)) return null;
        if (!st || typeof st.seed !== 'number' ||
            !Array.isArray(st.dealt)) {
            st = { v: 1, seed: Math.floor(Math.random() * 4294967296),
                cycle: 1, day: null, cur: null, dealt: [] };
            photo = { pseed: Math.floor(Math.random() * 4294967296),
                pcycle: 1, pcur: null, pdealt: [], pairs: [], pepoch: 1 };
        } else {
            st = { v: 1, seed: st.seed, cycle: st.cycle || 1,
                day: st.day, cur: st.cur, dealt: st.dealt.slice() };
        }
        if (!(st.day === today && st.cur)) {
            st.day = null; st.cur = null;
            var dealtSet = {};
            st.dealt.forEach(function (id) { dealtSet[id] = true; });
            var best = null, bestRank = null;
            eligible.forEach(function (e) {
                if (dealtSet[e.id]) return;
                var r = psrQotdHash(st.seed, e.id);
                if (!best || r < bestRank ||
                    (r === bestRank && e.id < best.id)) {
                    best = e; bestRank = r;
                }
            });
            if (!best) {
                // The pool is dealt through: a fresh shuffle.
                st.seed = Math.floor(Math.random() * 4294967296);
                st.cycle = (st.cycle || 1) + 1;
                st.dealt = [];
                var fresh = psrQotdDeal(
                    { v: 1, seed: st.seed, cycle: st.cycle, day: null,
                      cur: null, dealt: [],
                      pseed: photo.pseed, pcycle: photo.pcycle,
                      pcur: null, pdealt: photo.pdealt,
                      pairs: photo.pairs, pepoch: photo.pepoch },
                    eligible, today, photos);
                return fresh;
            }
            st.cur = best.id;
            st.day = today;
            st.dealt.push(best.id);
        }
        st.pseed = photo.pseed; st.pcycle = photo.pcycle;
        st.pcur = null; st.pdealt = photo.pdealt;
        st.pairs = photo.pairs; st.pepoch = photo.pepoch;
        psrQotdDealPhoto(st, photos || []);
        return st;
    }
    function psrQotdLoad() {
        if (!scrim || scrim.hidden) return;
        var S = window.__jboAccountSync;
        if (!S || !S.signedIn() || !profileLocalVisible()) {
            psrPaintQotd();
            return;
        }
        var today = psrQotdToday();
        if (psrQotdEntry && psrQotdDay === today) {
            psrPaintQotd();
            return;
        }
        if (psrQotdLoading) return;
        psrQotdLoading = true;
        Promise.all([S.get('qotd'), psrQotdPool(), psrQotdPhotos()]).then(function (rs) {
            psrQotdLoading = false;
            var got = rs[0], pool = rs[1], photos = rs[2] || [];
            if (!pool || !got || got.state === 'fail') return;
            var eligible = psrQotdEligible(pool);
            if (!eligible.length) return;
            var state = got.state === 'ok' ? got.data : null;
            var version = got.version || 0;
            var show = function (st) {
                if (!st || !st.cur) return;
                var entry = null;
                eligible.forEach(function (e) {
                    if (e.id === st.cur) entry = e;
                });
                if (entry) {
                    if (psrQotdDay !== today) psrQotdDeep = false;
                    psrQotdEntry = entry;
                    psrQotdDay = today;
                    psrQotdPhotoEntry = null;
                    if (st.pcur) {
                        photos.forEach(function (p) {
                            if (p.id === st.pcur) psrQotdPhotoEntry = p;
                        });
                    }
                }
                psrPaintQotd();
            };
            var next = psrQotdDeal(state, eligible, today, photos);
            if (!next) { show(state); return; }
            S.put('qotd', next, version).then(function (res) {
                if (res.status === 200) { show(next); return; }
                if (res.status === 409 && res.body && res.body.data) {
                    // Another device dealt first: adopt its card.
                    var adopted = res.body.data;
                    if (adopted.day === today) { show(adopted); return; }
                    var again = psrQotdDeal(adopted, eligible, today, photos);
                    if (!again) { show(adopted); return; }
                    S.put('qotd', again, res.body.version || 0)
                        .then(function (res2) {
                            if (res2.status === 200) show(again);
                            else if (res2.status === 409 &&
                                res2.body && res2.body.data) {
                                show(res2.body.data);
                            }
                        });
                    return;
                }
                // The write failed (offline, most likely): the
                // card is deterministic from the stored state,
                // so show it — the next open re-deals the same
                // card and stores it then.
                show(next);
            });
        }).catch(function () { psrQotdLoading = false; });
    }
    function psrPaintQotd() {
        if (!scrim) return;
        var el = scrim.querySelector('[data-psr-qotd]');
        if (!el) return;
        var S = window.__jboAccountSync;
        var vis = !!(S && S.signedIn() && profileLocalVisible());
        var e = vis ? psrQotdEntry : null;
        if (!e || psrQotdDay !== psrQotdToday()) {
            el.hidden = true;
            el.innerHTML = '';
            if (!vis) { psrQotdEntry = null; psrQotdDay = null; psrQotdPhotoEntry = null; }
            return;
        }
        var h = '';
        var ph = vis ? psrQotdPhotoEntry : null;
        if (ph && ph.img) {
            h += '<img class="psr-qotd-photo" src="' + escA(ph.img)
                + '" alt="">'
                + '<p class="psr-qotd-photoname">' + esc(ph.name || '')
                + '</p>';
        }
        h += '<p class="psr-qotd-label">Daily Quote</p>'
            + '<p class="psr-qotd-text">' + esc(e.quote) + '</p>'
            + '<p class="psr-qotd-by">— ' + esc(e.name || '')
            + (e.credit ? ' · ' + esc(e.credit) : '') + '</p>';
        h += '<div class="psr-qotd-actions">'
            + '<button type="button" class="psr-qotd-share" '
            + 'data-psr-qotd-share aria-label="Share this quote">'
            + '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" '
            + 'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" '
            + 'stroke-linejoin="round" aria-hidden="true" focusable="false">'
            + '<path d="M12 14.2V2.8"/><path d="M7.2 5.8 12 1.4l4.8 4.4"/>'
            + '<path d="M9.9 10H5.6a1.1 1.1 0 0 0-1.1 1.1v9.3a1.1 1.1 0 0 0 1.1 1.1h12.8a1.1 1.1 0 0 0 1.1 1.1v-9.3a1.1 1.1 0 0 0-1.1-1.1h-4.3"/>'
            + '</svg><span>Share</span></button></div>';
        if (e.deep) {
            h += '<button type="button" class="psr-qotd-src" '
                + 'data-psr-qotd-src aria-expanded="'
                + (psrQotdDeep ? 'true' : 'false') + '">'
                + (psrQotdDeep ? 'Hide the source' : 'The source')
                + '</button>'
                + (psrQotdDeep
                    ? '<div class="psr-qotd-deep">' + e.deep + '</div>'
                    : '');
        }
        el.innerHTML = h;
        el.hidden = false;
    }
    /* The Sharing Principle (Johnny's ruling, 2026-12-10): the
       Daily Quote's Share sends the day's pairing itself — the
       photo and the quote composed into a share card by
       share-card.js — with the quote's own stub as the link.
       Never the logo with a bare link. The engine loads lazily,
       exactly like the photo index above. */
    var psrShareCardP = null;
    function psrShareCard() {
        if (window.jboShareCard) return Promise.resolve(window.jboShareCard);
        if (!psrShareCardP) {
            psrShareCardP = new Promise(function (resolve) {
                var sc = document.createElement('script');
                sc.src = 'share-card.js';
                sc.onload = function () { resolve(window.jboShareCard || null); };
                sc.onerror = function () { psrShareCardP = null; resolve(null); };
                document.head.appendChild(sc);
            });
        }
        return psrShareCardP;
    }
    function psrQotdShare() {
        var e = psrQotdEntry;
        if (!e || psrQotdDay !== psrQotdToday()) return;
        if (window.jboUsage) {
            try { window.jboUsage('share_tapped'); } catch (err) {}
        }
        var ph = psrQotdPhotoEntry;
        var url = location.origin + '/s/quote/' +
            encodeURIComponent(e.id) + '.html';
        psrShareCard().then(function (shareCard) {
            if (!shareCard) {
                /* Engine unreachable: the link itself, whose stub
                   carries the quote's own words — a link is better
                   than a dead button. */
                if (navigator.share) {
                    navigator.share({
                        title: 'Daily Quote',
                        text: '“' + e.quote + '” — ' + (e.name || ''),
                        url: url
                    }).catch(function () {});
                }
                return;
            }
            shareCard({
                kicker: 'Daily Quote',
                text: e.quote,
                byline: e.name || '',
                credit: e.credit || '',
                photoUrl: ph && ph.img ? ph.img : null,
                photoName: ph && ph.name ? ph.name : '',
                url: url,
                title: 'Daily Quote — ' + (e.name || ''),
                fileName: 'daily-quote-' + e.id + '.jpg'
            });
        });
    }
    function psrWatchAdd(tick) {
        if (!finVisible()) return;
        var C = window.__jboCovered;
        if (C && C.has(tick) === false) { psrSetTickNote('Not a stock this site covers.'); return; }
        psrSetTickNote('');
        var st = finMirror();
        if (st.watch.indexOf(tick) === -1) { st.watch.push(tick); st.wu = Date.now(); finPersistMirror(); finSignalPicker(); }
        renderPsr();
        finPut().then(function () { if (scrim && !scrim.hidden) renderPsr(); });
    }
    function psrWatchRemove(tick) {
        if (!finVisible()) return;
        var st = finMirror();
        st.watch = st.watch.filter(function (t) { return t !== tick; });
        st.wu = Date.now();
        finPersistMirror();
        finSignalPicker();
        renderPsr();
        finPut().then(function () { if (scrim && !scrim.hidden) renderPsr(); });
    }

    /* ---------- My Stocks: the cost bases (2026-12-06) ----------
       A basis is one entry in the finance record's "cost" object
       ({t, items: {KEY: {p, s, d, on}}}) — the same record the
       Watch list rides, so the profile sheet, the account sync
       and the Finance chart all read and write ONE record: an
       edit here moves the chart's line the moment it lands, and
       the chart's own toggle writes the same entry this section
       shows. p = price paid per share; s = shares (optional);
       d = date bought (optional); on = the line shows. */
    function psrCostMoney(n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function psrCostItems() { if (!finVisible()) return {}; var c = finMirror().cost; return (c && c.items) || {}; }
    function psrCostWrite(items) {
        if (!finVisible()) return;
        var st = finMirror();
        st.cost = { t: Date.now(), items: items };
        finPersistMirror();
        finSignalPicker();
        psrCostEdit = null; psrCostDraft = null; psrCostNote = ''; psrCostLotEdit = null;
        renderPsr();
        psrRefreshQuotes();
        finPut().then(function () { if (scrim && !scrim.hidden) renderPsr(); });
    }
    function psrCostSet(tick, entry) {
        var cur = psrCostItems(), items = {};
        Object.keys(cur).forEach(function (k) { items[k] = cur[k]; });
        /* The record is lot-shaped (2026-12-06): the single
           editor saves ONE lot, so it mirrors into lots[0] —
           keeping the lot's portfolio name and colour when the
           entry had exactly one. A multi-lot entry never reaches
           this path (its editor is read-only; lots change
           through the import review). */
        var old = cur[tick];
        if (entry.lots && entry.lots.length) {
            /* Wave 2: the caller built the lots (a lot save, a lot
               toggle, an add-as-separate-lot) — write the entry as
               built. The sign-in resume path replays cost-set
               through this same function, so the two paths can
               never disagree about the lots. */
        } else if (!old || !old.lots || old.lots.length <= 1) {
            var keep = (old && old.lots && old.lots[0]) || {};
            entry.lots = [{ p: entry.p, s: entry.s, d: entry.d, pf: keep.pf || '', c: keep.c || 'magenta' }];
            if (keep.on != null) entry.lots[0].on = keep.on;
        }
        items[tick] = entry;
        psrCostWrite(items);
    }
    /* Wave 2: every lot-level write builds the entry whole from
       its lots (pciEntry maintains the aggregate the shipped
       readers use) and rides the same cost-set gate as a plain
       save, so the resume-after-sign-in path replays it exactly. */
    function psrCostWriteLots(tick, lots) {
        var old = psrCostItems()[tick];
        var on = old && old.on != null ? old.on : 1;
        var entry = pciEntry(lots, on);
        psrGate({ action: 'cost-set', tick: tick, entry: entry }, function () { psrCostSet(tick, entry); });
    }
    function psrCostLotToggle(tick, idx, on) {
        var cur = psrCostItems();
        var old = cur[tick];
        if (!old) return;
        var lots = pciLotsOf(old);
        if (!lots[idx]) return;
        lots[idx].on = on ? 1 : 0;
        var entry = {};
        Object.keys(old).forEach(function (f) { entry[f] = old[f]; });
        entry.lots = lots;
        /* The master rule (2026-12-07): a multi-lot entry's own
           flag mirrors its lots — on while any lot is on, off
           when every lot is off — so the row switch, the Finance
           chip and the chart never disagree with the lot
           switches. */
        entry.on = lots.some(function (L) { return L.on !== 0; }) ? 1 : 0;
        psrGate({ action: 'cost-set', tick: tick, entry: entry }, function () { psrCostSet(tick, entry); });
    }
    function psrCostRemove(tick) {
        var cur = psrCostItems(), items = {};
        Object.keys(cur).forEach(function (k) { if (k !== tick) items[k] = cur[k]; });
        psrCostWrite(items);
    }
    function psrCostToggle(tick, on) {
        var cur = psrCostItems();
        if (!cur[tick]) return;
        var items = {};
        Object.keys(cur).forEach(function (k) { items[k] = cur[k]; });
        items[tick] = { p: cur[tick].p, s: cur[tick].s, d: cur[tick].d, on: on ? 1 : 0 };
        if (cur[tick].lots) {
            items[tick].lots = cur[tick].lots;
            /* The master rule (2026-12-07): the row switch on a
               multi-lot entry moves every lot's own switch with
               it. A single lot keeps the shipped semantics — the
               entry flag alone moves. */
            if (cur[tick].lots.length > 1) {
                items[tick].lots = cur[tick].lots.map(function (L) {
                    var o = {};
                    Object.keys(L).forEach(function (f) { o[f] = L[f]; });
                    o.on = on ? 1 : 0;
                    return o;
                });
            }
        }
        if (cur[tick].aggApprox) items[tick].aggApprox = 1;
        psrCostWrite(items);
    }
    var PSR_COST_COLORS = [['magenta', '#e84393'], ['cyan', '#0891b2'], ['yellow', '#e3a008'], ['coral', '#ff6b57']];
    function psrCostPfCFields(pf, c) {
        var cur = PSR_COST_COLORS.some(function (x) { return x[0] === c; }) ? c : 'magenta';
        var h = '<label class="psr-ed-field"><span>Portfolio name (optional)</span><input data-psr-cost-pf type="text" placeholder="e.g. Roth IRA" value="' + escA(pf || '') + '"></label>'
            + '<input type="hidden" data-psr-cost-color value="' + escA(cur) + '">'
            + '<div class="psr-cost-swatches"><span class="psr-cost-swlabel">Colour</span>';
        PSR_COST_COLORS.forEach(function (x) {
            h += '<button type="button" class="psr-cost-swatch psw-' + x[0] + '" data-psr-cost-swatch="' + x[0] + '" aria-pressed="' + (x[0] === cur ? 'true' : 'false') + '" aria-label="Portfolio colour ' + x[0] + '" title="' + x[0] + '"></button>';
        });
        return h + '</div>';
    }
    function psrCostHarvest(ed, draft) {
        var q = function (sel) { return ed.querySelector(sel); };
        var pfIn = q('[data-psr-cost-pf]'), cIn = q('[data-psr-cost-color]');
        var priceIn = q('[data-psr-cost-price]'), sharesIn = q('[data-psr-cost-shares]'), dateIn = q('[data-psr-cost-date]');
        draft.p = priceIn ? priceIn.value : '';
        draft.s = sharesIn ? sharesIn.value : '';
        draft.d = dateIn ? dateIn.value : '';
        draft.pf = pfIn ? pfIn.value : '';
        draft.c = cIn ? cIn.value : 'magenta';
        return draft;
    }
    function psrCostParseLot(ed, tick, draft) {
        /* Shared validation for every lot save: returns the lot,
           or null with the note set and the draft kept. */
        var pv = parseFloat(String(draft.p || '').replace(/[$,]/g, ''));
        var svRaw = String(draft.s || '').replace(/,/g, '').trim();
        var sv = svRaw ? parseFloat(svRaw) : null;
        if (!isFinite(pv) || pv <= 0) { psrCostNote = tick === 'BTC' ? 'Enter the price you paid per coin.' : 'Enter the price you paid per share.'; return null; }
        if (svRaw && (!isFinite(sv) || sv <= 0)) { psrCostNote = tick === 'BTC' ? 'Amount must be a number above zero \u2014 or leave it empty.' : 'Shares must be a number above zero \u2014 or leave it empty.'; return null; }
        return { p: pv, s: (sv && isFinite(sv)) ? sv : null, d: String(draft.d || '').trim() || null, pf: String(draft.pf || '').trim(), c: PSR_COST_COLORS.some(function (x) { return x[0] === draft.c; }) ? draft.c : 'magenta' };
    }
    function psrCostEditorHTML(k, r) {
        var d = psrCostDraft || {};
        var price = d.p != null ? d.p : (r ? String(r.p) : '');
        var shares = d.s != null ? d.s : (r && r.s ? String(r.s) : '');
        var date = d.d != null ? d.d : (r && r.d ? r.d : '');
        var tick = k || d.tick || '';
        var btc = tick === 'BTC';
        var h = '<div class="psr-cost-editor" data-psr-cost-editor>'
            + '<div class="psr-cost-ed-head"><span class="psr-cost-ed-name">' + esc(tick) + '</span>' + (k ? '' : '<span class="psr-cost-ed-new">New cost basis</span>') + '</div>'
            + '<input type="hidden" data-psr-cost-tick value="' + escA(tick) + '">'
            + '<div class="psr-cost-ed-grid">'
            + '<label class="psr-ed-field"><span>' + (btc ? 'Price per coin' : 'Price per share') + '</span><input data-psr-cost-price type="text" inputmode="decimal" placeholder="' + (btc ? 'e.g. 50000.00' : 'e.g. 100.00') + '" value="' + escA(price) + '"></label>'
            + '<label class="psr-ed-field"><span>' + (btc ? 'Amount in BTC (optional)' : 'Shares (optional)') + '</span><input data-psr-cost-shares type="text" inputmode="decimal" placeholder="' + (btc ? 'e.g. 0.5' : 'e.g. 100') + '" value="' + escA(shares) + '"></label>'
            + '<label class="psr-ed-field psr-ed-field-date"><span>Date bought (optional)</span><input data-psr-cost-date type="date" value="' + escA(date) + '"></label>'
            + psrCostPfCFields(d.pf != null ? d.pf : ((r && r.lots && r.lots[0] && r.lots[0].pf) || ''), d.c != null ? d.c : ((r && r.lots && r.lots[0] && r.lots[0].c) || 'magenta'))
            + '</div>'
            + '<div class="psr-ed-actions"><button type="button" class="psr-btn psr-btn-main" data-psr-cost-save="' + escA(k || 'add') + '">Save</button>'
            + ((k && r) ? '<button type="button" class="psr-btn" data-psr-cost-saveas="' + escA(k) + '">Add as a separate lot</button>' : '')
            + ((k && r) ? '<button type="button" class="psr-btn" data-psr-cost-remove="' + escA(k) + '">Delete</button>' : '')
            + '<button type="button" class="psr-btn" data-psr-cost-cancel>Cancel</button></div></div>';
        return h;
    }
    function psrCostRowHTML(k, r, first) {
        var h = '<div class="psr-cost-item' + (first ? ' psr-cost-item-first' : '') + '">'
            + '<div class="psr-cost-rowline">'
            + '<button type="button" class="psr-cost-main" data-psr-cost-edit="' + escA(k) + '" aria-expanded="' + (psrCostEdit === k ? 'true' : 'false') + '" aria-label="Edit the cost basis for ' + escA(k) + '">'
            + '<span class="psr-cost-tick">' + esc(k) + '</span>'
            + '<span class="psr-cost-live" data-psr-cost-live="' + escA(k) + '"></span>'
            + '<span class="psr-cost-cost">' + ((r.lots && r.lots.length > 1) ? (r.lots.length + ' lots \u00b7 avg $' + psrCostMoney(r.p)) : ('Cost $' + psrCostMoney(r.p))) + '</span>'
            + '<span class="psr-cost-pnl" data-psr-cost-pnl="' + escA(k) + '" data-psr-cost-p="' + (r.p || 0) + '" data-psr-cost-s="' + (r.s || 0) + '"></span>'
            + '</button>'
            + '<label class="psr-switch"><input type="checkbox" data-psr-cost-tog="' + escA(k) + '"' + (r.on ? ' checked' : '') + ' aria-label="Show the cost line for ' + escA(k) + '"><span class="psr-slider"></span></label>'
            + '</div>';
        if (psrCostEdit === k) h += (r.lots && r.lots.length > 1) ? psrCostLotsHTML(k, r) : psrCostEditorHTML(k, r);
        return h + '</div>';
    }

    /* A multi-lot entry's editor (wave 2): one row per lot, each
       with its colour, name, cost, gain/loss, its own Show on
       graph switch and its own editor; a further lot can be
       added here. The import review still births and combines
       lots in bulk; this is where a person tends them one by
       one. */
    function psrCostLotEditorHTML(k, r, idx) {
        var L = idx >= 0 ? (r.lots[idx] || {}) : {};
        var d = (psrCostDraft && psrCostDraft.lotTick === k && psrCostDraft.lotIdx === idx) ? psrCostDraft : null;
        var price = d && d.p != null ? d.p : (idx >= 0 && L.p != null ? String(L.p) : '');
        var shares = d && d.s != null ? d.s : (idx >= 0 && L.s ? String(L.s) : '');
        var date = d && d.d != null ? d.d : (idx >= 0 && L.d ? L.d : '');
        var pf = d && d.pf != null ? d.pf : (idx >= 0 ? (L.pf || '') : '');
        var c = d && d.c != null ? d.c : (idx >= 0 ? (L.c || 'magenta') : 'magenta');
        var btc = k === 'BTC';
        return '<div class="psr-cost-editor" data-psr-cost-editor>'
            + '<div class="psr-cost-ed-head"><span class="psr-cost-ed-name">' + esc(k) + '</span><span class="psr-cost-ed-new">' + (idx >= 0 ? 'Lot ' + (idx + 1) : 'New lot') + '</span></div>'
            + '<div class="psr-cost-ed-grid">'
            + '<label class="psr-ed-field"><span>' + (btc ? 'Price per coin' : 'Price per share') + '</span><input data-psr-cost-price type="text" inputmode="decimal" placeholder="' + (btc ? 'e.g. 50000.00' : 'e.g. 100.00') + '" value="' + escA(price) + '"></label>'
            + '<label class="psr-ed-field"><span>' + (btc ? 'Amount in BTC (optional)' : 'Shares (optional)') + '</span><input data-psr-cost-shares type="text" inputmode="decimal" placeholder="' + (btc ? 'e.g. 0.5' : 'e.g. 100') + '" value="' + escA(shares) + '"></label>'
            + '<label class="psr-ed-field psr-ed-field-date"><span>Date bought (optional)</span><input data-psr-cost-date type="date" value="' + escA(date) + '"></label>'
            + psrCostPfCFields(pf, c)
            + '</div>'
            + '<div class="psr-ed-actions"><button type="button" class="psr-btn psr-btn-main" data-psr-cost-lotsave="' + escA(k) + ':' + idx + '">Save lot</button>'
            + (idx >= 0 ? '<button type="button" class="psr-btn" data-psr-cost-lotremove="' + escA(k) + ':' + idx + '">Remove lot</button>' : '')
            + '<button type="button" class="psr-btn" data-psr-cost-lotcancel>Cancel</button></div></div>';
    }
    function psrCostLotsHTML(k, r) {
        var h = '<div class="psr-cost-editor" data-psr-cost-editor><div class="psr-cost-ed-head"><span class="psr-cost-ed-name">' + esc(k) + '</span><span class="psr-cost-ed-new">' + r.lots.length + ' lots</span></div>';
        r.lots.forEach(function (L, i) {
            h += '<div class="psr-cost-lotline"><span class="psr-cost-dot psw-' + escA(L.c || 'magenta') + '"></span><span>' + esc(L.pf || ('Lot ' + (i + 1))) + '</span>'
                + '<span class="psr-cost-lotval">$' + psrCostMoney(L.p) + (L.s ? ' \u00b7 ' + L.s + ' shares' : '') + '</span>'
                + '<span class="psr-cost-lotpnlwrap"><span class="psr-cost-pnl" data-psr-cost-pnl="' + escA(k) + '" data-psr-cost-p="' + (L.p || 0) + '" data-psr-cost-s="' + (L.s || 0) + '"></span></span>'
                + '<button type="button" class="psr-btn psr-cost-loteditbtn" data-psr-cost-lotedit="' + escA(k) + ':' + i + '">Edit</button>'
                + '<label class="psr-switch"><input type="checkbox" data-psr-cost-lottog="' + escA(k) + ':' + i + '"' + (L.on === 0 ? '' : ' checked') + ' aria-label="Show the ' + escA(L.pf || ('Lot ' + (i + 1))) + ' line for ' + escA(k) + '"><span class="psr-slider"></span></label></div>';
            if (psrCostLotEdit === k + ':' + i) h += psrCostLotEditorHTML(k, r, i);
        });
        if (psrCostLotEdit === k + ':new') h += psrCostLotEditorHTML(k, r, -1);
        h += '<div class="psr-ed-actions"><button type="button" class="psr-btn" data-psr-cost-lotadd="' + escA(k) + '">Add a lot</button>'
            + '<button type="button" class="psr-btn" data-psr-cost-remove="' + escA(k) + '">Delete</button><button type="button" class="psr-btn" data-psr-cost-cancel>Cancel</button></div></div>';
        return h;
    }
    function psrCostHTML() {
        var items = psrCostItems();
        var keys = Object.keys(items).sort();
        var state = keys.length ? (keys.length + (keys.length === 1 ? ' stock' : ' stocks')) : 'None yet';
        var h = '<div class="psr-sec" data-psr-mystocks><button type="button" class="psr-card-head" data-psr-collapse="stocks"><span class="psr-card-title">My Stocks</span><span class="psr-card-state">' + state + '</span><span class="psr-chev" data-psr-chev="stocks">' + (psrCollapsed.stocks ? '\u25b8' : '\u25be') + '</span></button>'
        + '<div class="psr-body" data-psr-body="stocks"' + (psrCollapsed.stocks ? ' hidden' : '') + '>';
        /* Bitcoin is pinned first (2026-12-06): its basis is the
           same record's "BTC" entry, edited with the BTC field
           set. With no basis yet the row still stands first,
           carrying its live price and an invitation in the cost
           slot; pressing it opens the BTC editor. */
        if (items.BTC) {
            h += psrCostRowHTML('BTC', items.BTC, true);
        } else {
            h += '<div class="psr-cost-item psr-cost-item-first">'
                + '<div class="psr-cost-rowline">'
                + '<button type="button" class="psr-cost-main" data-psr-cost-edit="BTC" aria-expanded="' + (psrCostEdit === 'BTC' ? 'true' : 'false') + '" aria-label="Add the cost basis for BTC">'
                + '<span class="psr-cost-tick">BTC</span>'
                + '<span class="psr-cost-live" data-psr-cost-live="BTC"></span>'
                + '<span class="psr-cost-cost">No cost basis</span>'
                + '<span class="psr-cost-pnl"></span>'
                + '</button>'
                + '</div>';
            if (psrCostEdit === 'BTC') h += psrCostEditorHTML('BTC', null);
            h += '</div>';
        }
        keys = keys.filter(function (k) { return k !== 'BTC'; });
        keys.forEach(function (k, i) {
            var r = items[k] || {};
            h += psrCostRowHTML(k, r, false);
        });
        if (psrCostEdit === 'add') h += psrCostEditorHTML('', null);
        else h += '<div class="psr-cost-addrow"><input class="psr-input" data-psr-cost-addtick list="psrTickList" placeholder="Add a ticker \u2014 e.g. NVDA" autocomplete="off" autocapitalize="characters" aria-label="Add a ticker to My Stocks"><button type="button" class="psr-btn" data-psr-cost-addgo>Add</button></div>';
        h += '<div class="psr-cost-importrow"><button type="button" class="psr-btn" data-psr-cost-import>Import</button><p class="psr-cost-hint">Import a screenshot, file, or video to add many at once \u2014 or edit each one here.</p></div>';
        h += '<p class="psr-addnote" data-psr-costnote role="status">' + esc(psrCostNote) + '</p>';
        h += '<p class="psr-cost-honest">For reference \u2014 not your tax cost basis.</p>';
        return h + '</div></div>';
    }
    function psrCostSave(btn) {
        var ed = btn.closest ? btn.closest('[data-psr-cost-editor]') : null;
        if (!ed) return;
        var mode = btn.getAttribute('data-psr-cost-save');
        var tickIn = ed.querySelector('[data-psr-cost-tick]');
        var tick = mode === 'add' ? ((tickIn && tickIn.value) || '').trim().toUpperCase() : mode;
        var priceIn = ed.querySelector('[data-psr-cost-price]');
        var sharesIn = ed.querySelector('[data-psr-cost-shares]');
        var dateIn = ed.querySelector('[data-psr-cost-date]');
        var pv = parseFloat(((priceIn && priceIn.value) || '').replace(/[$,]/g, ''));
        var svRaw = ((sharesIn && sharesIn.value) || '').replace(/,/g, '').trim();
        var sv = svRaw ? parseFloat(svRaw) : null;
        var dv = ((dateIn && dateIn.value) || '').trim();
        var draft = { tick: tick, p: (priceIn && priceIn.value) || '', s: svRaw, d: dv };
        var pfIn0 = ed.querySelector('[data-psr-cost-pf]'), cIn0 = ed.querySelector('[data-psr-cost-color]');
        if (pfIn0) draft.pf = pfIn0.value;
        if (cIn0) draft.c = cIn0.value;
        if (!tick) { psrCostDraft = draft; psrCostNote = 'Type the ticker first \u2014 for example NVDA.'; renderPsr(); return; }
        if (!isFinite(pv) || pv <= 0) { psrCostDraft = draft; psrCostNote = tick === 'BTC' ? 'Enter the price you paid per coin.' : 'Enter the price you paid per share.'; renderPsr(); return; }
        if (svRaw && (!isFinite(sv) || sv <= 0)) { psrCostDraft = draft; psrCostNote = tick === 'BTC' ? 'Amount must be a number above zero \u2014 or leave it empty.' : 'Shares must be a number above zero \u2014 or leave it empty.'; renderPsr(); return; }
        var existing = psrCostItems()[tick];
        var entry = { p: pv, s: (sv && isFinite(sv)) ? sv : null, d: dv || null, on: existing && existing.on != null ? existing.on : 1 };
        var pfIn = ed.querySelector('[data-psr-cost-pf]'), cIn = ed.querySelector('[data-psr-cost-color]');
        if (pfIn || cIn) {
            var keepLot = (existing && existing.lots && existing.lots[0]) || {};
            var oneLot = { p: entry.p, s: entry.s, d: entry.d, pf: pfIn ? pfIn.value.trim() : (keepLot.pf || ''), c: cIn ? cIn.value : (keepLot.c || 'magenta') };
            if (keepLot.on != null) oneLot.on = keepLot.on;
            entry.lots = [oneLot];
        }
        var finish = function () {
            psrGate({ action: 'cost-set', tick: tick, entry: entry }, function () { psrCostSet(tick, entry); });
        };
        if (mode === 'add' && !existing) {
            psrWatchValidate(tick, function (ok, msg) {
                if (!ok) { psrCostDraft = draft; psrCostNote = msg; renderPsr(); return; }
                finish();
            });
        } else finish();
    }
    function psrCostSaveAs(btn) {
        /* "Add as a separate lot" (wave 2): the editor's values
           become a NEW lot on the existing entry — the old basis
           is never silently overwritten. */
        var ed = btn.closest ? btn.closest('[data-psr-cost-editor]') : null;
        if (!ed) return;
        var tick = btn.getAttribute('data-psr-cost-saveas');
        var existing = psrCostItems()[tick];
        if (!existing) { psrCostSave(btn); return; }
        var draft = psrCostHarvest(ed, { tick: tick });
        var lot = psrCostParseLot(ed, tick, draft);
        if (!lot) { psrCostDraft = draft; renderPsr(); return; }
        var lots = pciLotsOf(existing);
        lots.push(lot);
        psrCostWriteLots(tick, lots);
    }
    function psrCostSaveLot(btn) {
        var ed = btn.closest ? btn.closest('[data-psr-cost-editor]') : null;
        if (!ed) return;
        var parts = (btn.getAttribute('data-psr-cost-lotsave') || '').split(':');
        var tick = parts[0], idx = parseInt(parts[1], 10);
        var existing = psrCostItems()[tick];
        if (!existing) return;
        var draft = psrCostHarvest(ed, { tick: tick, lotTick: tick, lotIdx: idx });
        var lot = psrCostParseLot(ed, tick, draft);
        if (!lot) { psrCostDraft = draft; renderPsr(); return; }
        var lots = pciLotsOf(existing);
        if (idx >= 0) { if (lots[idx] && lots[idx].on != null) lot.on = lots[idx].on; lots[idx] = lot; }
        else lots.push(lot);
        psrCostLotEdit = null;
        psrCostWriteLots(tick, lots);
    }
    function psrCostRemoveLot(btn) {
        /* Per-lot delete (2026-12-07): the lot editor's own
           Remove — only that lot goes. The rest keep their
           values, colours and switches; the aggregate follows
           pciEntry, as on every lot write, and the entry flag
           follows the master rule. Removing the last lot
           removes the basis itself, through the same
           cost-remove gate as the row's Delete. */
        var parts = (btn.getAttribute('data-psr-cost-lotremove') || '').split(':');
        var tick = parts[0], idx = parseInt(parts[1], 10);
        var existing = psrCostItems()[tick];
        if (!existing) return;
        var lots = pciLotsOf(existing);
        if (!lots[idx]) return;
        lots.splice(idx, 1);
        psrCostLotEdit = null; psrCostDraft = null; psrCostNote = '';
        if (!lots.length) {
            psrGate({ action: 'cost-remove', tick: tick }, function () { psrCostRemove(tick); });
            return;
        }
        var entry = pciEntry(lots, lots.some(function (L) { return L.on !== 0; }) ? 1 : 0);
        psrGate({ action: 'cost-set', tick: tick, entry: entry }, function () { psrCostSet(tick, entry); });
    }
    function psrOpenMyStocks(tick) {
        if (!scrim || scrim.hidden) return;
        psrSetCat('finance');
        psrExpandList('stocks');
        if (tick) {
            /* The stock face's CB chip names its stock: land with
               that stock's editor open — the add editor, ticker
               filled, when it has no basis yet; its edit editor
               when it has one. */
            if (psrCostItems()[tick]) { psrCostEdit = tick; psrCostDraft = null; }
            else { psrCostEdit = 'add'; psrCostDraft = { tick: tick, p: '', s: '', d: '' }; }
            psrCostNote = '';
            renderPsr();
        }
        var sec = scrim.querySelector('[data-psr-mystocks]');
        if (sec) sec.scrollIntoView({ block: 'start' });
        if (tick) {
            var pin = scrim.querySelector('[data-psr-cost-price]');
            if (pin) pin.focus();
        }
    }
    /* The Finance chart's CB chip lands here: the sheet opens
       with My Stocks in view, through the same sign-in gate as
       every customizing press. */
    window.__jboOpenMyStocks = function (tick) {
        psrGate({ action: 'mystocks', tick: tick || null }, function () { openSheet(); psrOpenMyStocks(tick); });
    };


    /* ---------- Cost-basis bulk import (2026-12-06) ----------
       Johnny's flow: one drop place in a liquid-glass bubble —
       a screenshot, a file (CSV or statement picture), or a
       video — read into PROPOSED lots, reviewed line by line,
       and written ONCE on Confirm into the person's one cost
       record. Nothing writes before Confirm; Cancel writes
       nothing. The record is lot-shaped: items[TICK] carries
       lots: [{p, s, d, pf, c}] — p cost per share, s shares or
       null, d date bought or null, pf portfolio name ('' =
       unnamed, shown "Lot N"), c the portfolio colour key, one
       of magenta / cyan / yellow / coral (magenta the default
       and the unnamed-lot colour). The top-level p/s/d stay as
       the maintained aggregate the shipped readers already use:
       the exact share-weighted average when every lot has
       shares, else the weighted average over the lots that do,
       flagged aggApprox: 1 — never presented in the review as a
       combination, only the review's own Combine makes one lot.
       Pictures are read by the comments Worker's
       /cost-import/read (the account's Workers AI vision model);
       a CSV is parsed here, deterministically, no model. The
       same opener serves both doors: the My Stocks Import
       control and window.__jboOpenCostImport, which the Finance
       chart's CB bubble link calls. */
    var PCI_COLORS = ['magenta', 'cyan', 'yellow', 'coral'];
    var pci = null;
    var pciRoot = null, pciLastFocus = null, pciSeq = 0;

    function pciLotsOf(entry) {
        if (!entry) return [];
        if (entry.lots && entry.lots.length) return entry.lots.map(function (L) { var o = { p: L.p, s: (L.s == null ? null : L.s), d: L.d || null, pf: L.pf || '', c: PCI_COLORS.indexOf(L.c) !== -1 ? L.c : 'magenta' }; if (L.on != null) o.on = L.on ? 1 : 0; return o; });
        return [{ p: entry.p, s: (entry.s == null ? null : entry.s), d: entry.d || null, pf: '', c: 'magenta' }];
    }
    function pciRound4(n) { return Math.round(n * 10000) / 10000; }
    function pciAgg(lots) {
        var d = null;
        lots.forEach(function (L) { if (L.d && (!d || L.d < d)) d = L.d; });
        if (lots.length === 1) return { p: lots[0].p, s: lots[0].s, d: lots[0].d, approx: 0 };
        var ts = 0, tv = 0, all = true;
        lots.forEach(function (L) { if (L.s != null && L.s > 0) { ts += L.s; tv += L.p * L.s; } else all = false; });
        if (all && ts > 0) return { p: tv / ts, s: ts, d: d, approx: 0 };
        if (ts > 0) return { p: tv / ts, s: ts, d: d, approx: 1 };
        return { p: lots[0].p, s: null, d: d, approx: 1 };
    }
    function pciEntry(lots, on) {
        var a = pciAgg(lots);
        var e = { p: pciRound4(a.p), s: a.s, d: a.d, on: on, lots: lots };
        if (a.approx) e.aggApprox = 1;
        return e;
    }
    function pciCombineDrafts(drafts) {
        var ts = 0, tv = 0, d = null, pf = drafts[0].pf, c = drafts[0].c, samePf = true, sameC = true;
        drafts.forEach(function (dr) {
            ts += dr.s; tv += dr.p * dr.s;
            if (dr.d && (!d || dr.d < d)) d = dr.d;
            if (dr.pf !== pf) samePf = false;
            if (dr.c !== c) sameC = false;
        });
        return { p: pciRound4(tv / ts), s: ts, d: d, pf: samePf ? pf : '', c: sameC ? c : 'magenta' };
    }

    /* ----- observations -> proposed rows ----- */
    function pciDerive(o) {
        var row = { id: 'r' + (++pciSeq), tick: o.ticker || '', p: null, s: (o.shares > 0 ? o.shares : null), d: o.date || null, pf: o.account || '', c: 'magenta', computed: false, uncertain: false, reason: '', totalCost: null, invalid: false, removed: false };
        if (o.avgCost != null && o.avgCost > 0) row.p = o.avgCost;
        else if (o.totalCost != null && o.shares > 0) { row.p = pciRound4(o.totalCost / o.shares); row.computed = true; }
        else if (o.totalCost != null) { row.uncertain = true; row.totalCost = o.totalCost; row.reason = 'The source shows a total of $' + psrCostMoney(o.totalCost) + ' but no share count, so the cost per share can\u2019t be worked out. Add the shares here and it will be, or type the cost per share.'; }
        else { row.uncertain = true; row.reason = 'No cost was read for this row. Type the cost per share, or remove the row.'; }
        return row;
    }
    function pciMergeSets(sets) {
        var byKey = {}, order = [];
        sets.forEach(function (obs) {
            obs.forEach(function (o) {
                var r = pciDerive(o);
                var key = r.tick + '|' + (r.s == null ? '' : r.s);
                var ex = byKey[key];
                if (!ex) { byKey[key] = r; order.push(r); return; }
                if (ex.p != null && r.p != null) {
                    if (Math.abs(ex.p - r.p) > 0.005) {
                        ex.reason = 'Two frames read different costs for ' + r.tick + ' \u2014 $' + psrCostMoney(ex.p) + ' and $' + psrCostMoney(r.p) + '. Type the right cost per share.';
                        ex.uncertain = true; ex.conflict = true; ex.p = null;
                    } else ex.computed = ex.computed || r.computed;
                } else if (ex.p == null && r.p != null && !ex.conflict) {
                    ex.p = r.p; ex.computed = ex.computed || r.computed; ex.uncertain = false; ex.reason = ''; ex.totalCost = null;
                }
                if (!ex.d && r.d) ex.d = r.d;
                if (!ex.pf && r.pf) ex.pf = r.pf;
            });
        });
        return order;
    }

    /* ----- CSV: deterministic, no model ----- */
    function pciCsvRows(text) {
        var lines = text.split(/\r?\n/).filter(function (l) { return l.trim(); });
        if (!lines.length) return [];
        function cells(line) {
            var out = [], cur = '', q = false;
            for (var i = 0; i < line.length; i++) {
                var ch = line[i];
                if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
                else if (ch === '"') q = true;
                else if (ch === ',') { out.push(cur); cur = ''; }
                else cur += ch;
            }
            out.push(cur);
            return out.map(function (c) { return c.trim(); });
        }
        var head = cells(lines[0]).map(function (h) { return h.toLowerCase(); });
        function col() { for (var i = 0; i < head.length; i++) { for (var j = 0; j < arguments.length; j++) { if (head[i].indexOf(arguments[j]) !== -1) return i; } } return -1; }
        var ci = { tick: col('symbol', 'ticker'), s: col('quantity', 'shares', 'qty'), avg: col('average cost', 'avg cost', 'cost per share', 'price per share'), tot: col('cost basis', 'total cost', 'total'), d: col('date', 'acquired'), pf: col('account', 'portfolio') };
        var num = function (v) { if (v == null) return null; var n = parseFloat(String(v).replace(/[$,]/g, '')); return isFinite(n) && n >= 0 ? n : null; };
        var date = function (v) {
            if (!v) return null;
            var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (m) return m[0];
            m = String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
            if (m) return m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
            return null;
        };
        var obs = [];
        for (var li = 1; li < lines.length; li++) {
            var c = cells(lines[li]);
            var tick = ci.tick >= 0 ? (c[ci.tick] || '').toUpperCase() : '';
            if (!tick) continue;
            obs.push({ ticker: tick, avgCost: ci.avg >= 0 ? num(c[ci.avg]) : null, totalCost: ci.tot >= 0 ? num(c[ci.tot]) : null, shares: ci.s >= 0 ? num(c[ci.s]) : null, date: ci.d >= 0 ? date(c[ci.d]) : null, account: ci.pf >= 0 ? (c[ci.pf] || null) : null });
        }
        return obs.map(pciDerive);
    }

    /* ----- the read call (pictures only) ----- */
    function pciReadB64(b64, ok, err) {
        var token = '';
        try { token = window.localStorage.getItem('jbo-session') || ''; } catch (e) {}
        var headers = { 'Content-Type': 'application/json', 'X-Comments-Request': '1' };
        if (token) headers['Authorization'] = 'Bearer ' + token;
        fetch(subsApiBase() + '/cost-import/read', { method: 'POST', credentials: 'include', headers: headers, body: JSON.stringify({ image: b64 }) })
            .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) { if (res.status === 200 && res.data && res.data.rows) ok(res.data.rows); else err(res.status); })
            .catch(function () { err(0); });
    }
    function pciBlobB64(blob, ok) {
        var fr = new FileReader();
        fr.onload = function () { ok(String(fr.result).split(',')[1] || ''); };
        fr.onerror = function () { ok(''); };
        fr.readAsDataURL(blob);
    }
    function pciImageB64(file, ok) {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
            var sc = Math.min(1, 1568 / Math.max(img.naturalWidth, img.naturalHeight));
            var cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(img.naturalWidth * sc));
            cv.height = Math.max(1, Math.round(img.naturalHeight * sc));
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            URL.revokeObjectURL(url);
            cv.toBlob(function (b) { if (b) pciBlobB64(b, ok); else ok(''); }, 'image/jpeg', 0.85);
        };
        img.onerror = function () { URL.revokeObjectURL(url); ok(''); };
        img.src = url;
    }
    function pciReadVideo(file, done) {
        var url = URL.createObjectURL(file);
        var v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
        var failed = false;
        v.addEventListener('error', function () { if (!failed) { failed = true; URL.revokeObjectURL(url); done(null); } });
        v.addEventListener('loadedmetadata', function () {
            var dur = v.duration || 0;
            var n = Math.max(2, Math.min(8, Math.round(dur) || 2));
            var times = [];
            for (var i = 0; i < n; i++) times.push(dur ? dur * (i + 0.5) / n : 0);
            var sets = [], idx = 0;
            var cv = document.createElement('canvas');
            function next() {
                if (idx >= times.length) { URL.revokeObjectURL(url); done(sets); return; }
                pciSetStatus('Reading frame ' + (idx + 1) + ' of ' + times.length + '\u2026');
                try { v.currentTime = times[idx]; } catch (e) { idx++; next(); }
            }
            v.addEventListener('seeked', function () {
                var sc = Math.min(1, 1568 / Math.max(v.videoWidth || 1, v.videoHeight || 1));
                cv.width = Math.max(1, Math.round((v.videoWidth || 1) * sc));
                cv.height = Math.max(1, Math.round((v.videoHeight || 1) * sc));
                cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
                cv.toBlob(function (b) {
                    if (!b) { idx++; next(); return; }
                    pciBlobB64(b, function (b64) {
                        if (!b64) { idx++; next(); return; }
                        pciReadB64(b64, function (rows) { sets.push(rows); idx++; next(); }, function () { idx++; next(); });
                    });
                }, 'image/jpeg', 0.85);
            });
            next();
        });
    }

    /* ----- grouping: merges, choice sets, singles ----- */
    function pciRowById(id) { for (var i = 0; i < pci.rows.length; i++) if (pci.rows[i].id === id) return pci.rows[i]; return null; }
    function pciBuildGroups() {
        var items = psrCostItems();
        var prevGroups = pci.groups;
        pci.groups = {}; pci.order = [];
        var byTick = {};
        pci.rows.forEach(function (r) { r.merges = false; });
        pci.rows.forEach(function (r) {
            if (r.removed || r.invalid || !r.tick) return;
            if (!byTick[r.tick]) { byTick[r.tick] = []; pci.order.push(r.tick); }
            byTick[r.tick].push(r);
        });
        Object.keys(byTick).forEach(function (tick) {
            var existing = pciLotsOf(items[tick]);
            var matched = {}, merges = [], drafts = [];
            byTick[tick].forEach(function (r) {
                var hit = -1;
                if (r.p != null) { for (var i = 0; i < existing.length; i++) { if (!matched[i] && Math.abs(existing[i].p - r.p) < 0.0001) { hit = i; break; } } }
                if (hit !== -1) { matched[hit] = 1; r.merges = true; merges.push({ rowId: r.id, lotIdx: hit }); }
                else drafts.push({ origin: 'new', row: r });
            });
            existing.forEach(function (L, i) {
                if (matched[i]) return;
                var key = tick + ':' + i;
                if (!pci.existingEdits[key]) { var xd = { origin: 'existing', lotIdx: i, p: L.p, s: L.s, d: L.d, pf: L.pf, c: L.c }; if (L.on != null) xd.on = L.on ? 1 : 0; pci.existingEdits[key] = xd; }
                drafts.push(pci.existingEdits[key]);
            });
            var g = prevGroups[tick];
            pci.groups[tick] = { mode: (g && g.mode) || 'separate', drafts: drafts, merges: merges };
        });
    }
    function pciDraftVal(dr, f) { return dr.origin === 'new' ? dr.row[f] : dr[f]; }
    function pciSetDraft(dr, f, v) { if (dr.origin === 'new') dr.row[f] = v; else dr[f] = v; }

    /* ----- the bubble ----- */
    function pciEnsureRoot() {
        if (pciRoot) return pciRoot;
        var wrap = document.createElement('div');
        wrap.className = 'pci-scrim';
        wrap.setAttribute('data-pci-scrim', '');
        wrap.hidden = true;
        wrap.innerHTML = '<div class="pci-bubble" role="dialog" aria-modal="true" aria-label="Import cost basis">'
            + '<button type="button" class="psr-x" data-pci-close aria-label="Close">\u2715</button>'
            + '<h3 class="pci-title">Import cost basis</h3>'
            + '<p class="pci-privacy">Imports go only into your own account record \u2014 and nothing is saved until you confirm the list.</p>'
            + '<div data-pci-body></div></div>';
        document.body.appendChild(wrap);
        pciRoot = wrap;
        wrap.addEventListener('click', function (e) {
            if (e.target === wrap || e.target.closest('[data-pci-close]')) { pciClose(); return; }
            pciClick(e);
        });
        wrap.addEventListener('input', pciInput);
        wrap.addEventListener('change', pciChange);
        var dz = function () { return wrap.querySelector('[data-pci-drop]'); };
        wrap.addEventListener('dragover', function (e) { if (dz()) { e.preventDefault(); } });
        wrap.addEventListener('drop', function (e) { var d = dz(); if (d) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) pciHandleFile(e.dataTransfer.files[0]); } });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && pciRoot && !pciRoot.hidden) pciClose();
        });
        document.addEventListener('paste', function (e) {
            if (!pciRoot || pciRoot.hidden || !pci || pci.phase !== 'drop') return;
            var items = (e.clipboardData && e.clipboardData.items) || [];
            for (var i = 0; i < items.length; i++) { if (items[i].type && items[i].type.indexOf('image/') === 0) { var f = items[i].getAsFile(); if (f) { pciHandleFile(f); e.preventDefault(); } return; } }
        });
        return wrap;
    }
    function pciOpen() {
        var A = window.__jboAuth;
        if (!A || !A.user) { psrGate({ action: 'cost-import' }, function () { pciOpen(); }); return; }
        pci = { phase: 'drop', rows: [], groups: {}, order: [], existingEdits: {}, note: '', status: '' };
        pciLastFocus = document.activeElement;
        var root = pciEnsureRoot();
        root.hidden = false;
        pciRender();
    }
    /* The second door: the Finance chart's CB bubble calls this
       exact opener, so both entrances run the identical flow. */
    window.__jboOpenCostImport = function () { pciOpen(); };
    function pciClose() {
        if (pciRoot) pciRoot.hidden = true;
        pci = null;
        if (pciLastFocus && pciLastFocus.focus) { try { pciLastFocus.focus(); } catch (e) {} }
    }
    function pciSetStatus(t) {
        if (!pci) return;
        pci.status = t;
        var el = pciRoot ? pciRoot.querySelector('[data-pci-status]') : null;
        if (el) el.textContent = t;
    }
    function pciFail(msg) {
        if (!pci) return;
        pci.phase = 'error'; pci.note = msg; pciRender();
    }
    function pciHandleFile(file) {
        if (!pci) return;
        var name = (file.name || '').toLowerCase();
        var type = file.type || '';
        pci.phase = 'reading'; pci.note = ''; pciRender();
        if (type === 'text/csv' || /\.csv$/.test(name)) {
            pciSetStatus('Reading the file\u2026');
            file.text().then(function (text) {
                if (!pci) return;
                var rows = pciCsvRows(text);
                if (!rows.length) { pciFail('No positions were found in that file. Check it has a Symbol column, or add the rows by hand.'); return; }
                pciOpenReview(rows);
            }).catch(function () { pciFail('That file could not be read.'); });
            return;
        }
        if (type.indexOf('video/') === 0 || /\.(mp4|mov|webm|m4v)$/.test(name)) {
            pciSetStatus('Reading the video\u2026');
            pciReadVideo(file, function (sets) {
                if (!pci) return;
                if (!sets) { pciFail('That video could not be read. Try a screenshot of the positions instead.'); return; }
                var rows = pciMergeSets(sets);
                if (!rows.length) { pciFail('No positions were read from that video. Try a screenshot, or add the rows by hand.'); return; }
                pciOpenReview(rows);
            });
            return;
        }
        pciSetStatus('Reading the picture\u2026');
        pciImageB64(file, function (b64) {
            if (!pci) return;
            if (!b64) { pciFail('That picture could not be read.'); return; }
            pciReadB64(b64, function (obs) {
                if (!pci) return;
                var rows = obs.map(pciDerive);
                if (!rows.length) { pciFail('No positions were read from that picture. Try a clearer screenshot, or add the rows by hand.'); return; }
                pciOpenReview(rows);
            }, function (status) {
                if (!pci) return;
                if (status === 401) pciFail('Your sign-in has lapsed. Close this, sign in again, and the import will pick up from here.');
                else pciFail('The read didn\u2019t go through. Try again in a bit, or add the rows by hand.');
            });
        });
    }
    function pciOpenReview(rows) {
        pci.rows = rows; pci.phase = 'review'; pci.note = '';
        pciBuildGroups(); pciRender();
        var items = psrCostItems(), seen = {};
        rows.forEach(function (r) {
            if (!r.tick || seen[r.tick]) return;
            seen[r.tick] = 1;
            if (r.tick === 'BTC' || items[r.tick]) return;
            var tick = r.tick;
            psrWatchValidate(tick, function (ok, msg) {
                if (ok || !pci || pci.phase !== 'review') return;
                pci.rows.forEach(function (r2) { if (r2.tick === tick) { r2.invalid = true; r2.reason = msg; } });
                pciBuildGroups(); pciRender();
            });
        });
    }

    /* ----- rendering ----- */
    function pciColorOptions(sel) {
        var h = '';
        PCI_COLORS.forEach(function (c) { h += '<option value="' + c + '"' + (sel === c ? ' selected' : '') + '>' + c.charAt(0).toUpperCase() + c.slice(1) + '</option>'; });
        return h;
    }
    function pciFlagHTML(o) {
        var bits = [];
        if (o.invalid) bits.push('<span class="pci-flag-warn">' + esc(o.reason || 'Not a stock this site covers.') + ' This row won\u2019t be imported.</span>');
        else {
            if (o.computed) bits.push('Cost per share worked out from the total.');
            if (o.uncertain) bits.push('<span class="pci-flag-warn">' + esc(o.reason) + '</span>');
            if (o.merges) bits.push('Adds to your current lot at the same price \u2014 the shares combine.');
        }
        return bits.join(' ');
    }
    function pciRowHTML(r, opts) {
        opts = opts || {};
        var h = '<div class="pci-row" data-pci-rowwrap="' + r.id + '"><div class="pci-rowline">';
        if (!opts.noTick) h += '<input class="pci-in pci-in-tick" data-pci-row="' + r.id + '" data-pci-f="tick" value="' + escA(r.tick) + '" placeholder="Ticker" autocapitalize="characters" aria-label="Ticker">';
        h += '<input class="pci-in" data-pci-row="' + r.id + '" data-pci-f="p" type="text" inputmode="decimal" value="' + (r.p != null ? r.p : '') + '" placeholder="Cost / share" aria-label="Cost per share">'
            + '<input class="pci-in" data-pci-row="' + r.id + '" data-pci-f="s" type="text" inputmode="decimal" value="' + (r.s != null ? r.s : '') + '" placeholder="Shares" aria-label="Shares">'
            + '<button type="button" class="pci-x" data-pci-remove="' + r.id + '" aria-label="Remove this row">\u2715</button></div>'
            + '<div class="pci-rowline2">'
            + '<input class="pci-in" data-pci-row="' + r.id + '" data-pci-f="d" type="date" value="' + (r.d || '') + '" aria-label="Date bought">'
            + '<input class="pci-in pci-in-pf" data-pci-row="' + r.id + '" data-pci-f="pf" value="' + escA(r.pf || '') + '" placeholder="' + escA(opts.pfHint || 'Portfolio (optional)') + '" aria-label="Portfolio name">'
            + '<span class="pci-dot pci-c-' + escA(r.c || 'magenta') + '" data-pci-dot="' + r.id + '"></span>'
            + '<select class="pci-sel" data-pci-row="' + r.id + '" data-pci-f="c" aria-label="Portfolio colour">' + pciColorOptions(r.c || 'magenta') + '</select></div>';
        if (opts.tag) h += '<div class="pci-rowline2"><span class="pci-tag">' + esc(opts.tag) + '</span></div>';
        h += '<p class="pci-flag" data-pci-flag="' + r.id + '">' + pciFlagHTML(r) + '</p></div>';
        return h;
    }
    function pciDraftRowHTML(tick, dr, idx, total, standalone) {
        if (dr.origin === 'new') {
            var r = dr.row;
            /* Inside a group the ticker is the group's header; a
               row standing alone carries its own ticker field. */
            return pciRowHTML(r, { noTick: !standalone, pfHint: standalone ? 'Portfolio (optional)' : 'Lot ' + (idx + 1), tag: '' });
        }
        var id = 'ex:' + tick + ':' + dr.lotIdx;
        var h = '<div class="pci-row" data-pci-rowwrap="' + id + '"><div class="pci-rowline">'
            + '<input class="pci-in" data-pci-draft="' + escA(tick) + ':' + dr.lotIdx + '" data-pci-f="p" type="text" inputmode="decimal" value="' + (dr.p != null ? dr.p : '') + '" placeholder="Cost / share" aria-label="Cost per share">'
            + '<input class="pci-in" data-pci-draft="' + escA(tick) + ':' + dr.lotIdx + '" data-pci-f="s" type="text" inputmode="decimal" value="' + (dr.s != null ? dr.s : '') + '" placeholder="Shares" aria-label="Shares">'
            + '<span class="pci-tag">Your current lot</span></div>'
            + '<div class="pci-rowline2">'
            + '<input class="pci-in" data-pci-draft="' + escA(tick) + ':' + dr.lotIdx + '" data-pci-f="d" type="date" value="' + (dr.d || '') + '" aria-label="Date bought">'
            + '<input class="pci-in pci-in-pf" data-pci-draft="' + escA(tick) + ':' + dr.lotIdx + '" data-pci-f="pf" value="' + escA(dr.pf || '') + '" placeholder="Lot ' + (idx + 1) + '" aria-label="Portfolio name">'
            + '<span class="pci-dot pci-c-' + escA(dr.c || 'magenta') + '"></span>'
            + '<select class="pci-sel" data-pci-draft="' + escA(tick) + ':' + dr.lotIdx + '" data-pci-f="c" aria-label="Portfolio colour">' + pciColorOptions(dr.c || 'magenta') + '</select></div>'
            + '<p class="pci-flag" data-pci-flag="' + id + '"></p></div>';
        return h;
    }
    function pciGroupHTML(tick) {
        var g = pci.groups[tick];
        var lotsCount = g.drafts.length + g.merges.length;
        var h = '<div class="pci-group" data-pci-group="' + escA(tick) + '">'
            + '<div class="pci-ghead"><span class="pci-gtick">' + esc(tick) + '</span><span class="pci-gsub">' + lotsCount + (lotsCount === 1 ? ' lot' : ' lots') + '</span></div>';
        g.merges.forEach(function (m) {
            var r = pciRowById(m.rowId);
            if (r) h += pciRowHTML(r, { noTick: true, pfHint: 'Portfolio (optional)' });
        });
        if (g.drafts.length > 1) {
            var can = g.drafts.every(function (dr) { var sv = pciDraftVal(dr, 's'); return sv != null && sv > 0; });
            h += '<div class="pci-choice" role="group" aria-label="How to save ' + escA(tick) + '">'
                + '<button type="button" data-pci-mode="' + escA(tick) + ':separate" aria-pressed="' + (g.mode === 'separate') + '">Keep separate</button>'
                + '<button type="button" data-pci-mode="' + escA(tick) + ':combine" aria-pressed="' + (g.mode === 'combine') + '"' + (can ? '' : ' disabled') + '>Combine into one</button></div>'
                + '<p class="pci-reason" data-pci-reason="' + escA(tick) + '"' + (can ? ' hidden' : '') + '>Add share counts to combine</p>';
            g.drafts.forEach(function (dr, i) { h += pciDraftRowHTML(tick, dr, i, g.drafts.length); });
            h += '<p class="pci-combined" data-pci-combined="' + escA(tick) + '" hidden></p>';
        } else if (g.drafts.length === 1) {
            h += pciDraftRowHTML(tick, g.drafts[0], 0, 1);
        }
        return h + '</div>';
    }
    function pciRender() {
        if (!pciRoot || !pci) return;
        var body = pciRoot.querySelector('[data-pci-body]');
        if (pci.phase === 'drop' || pci.phase === 'reading') {
            body.innerHTML = '<button type="button" class="pci-drop" data-pci-drop>'
                + '<span class="pci-drop-title">Drop a screenshot, file, or video</span>'
                + '<span class="pci-drop-sub">A picture of your positions, a CSV or statement file, or a short video scrolling through them. Or tap to pick a file, or paste a picture.</span></button>'
                + '<input type="file" data-pci-file accept="image/*,video/*,.csv,text/csv" hidden>'
                + '<p class="pci-status" data-pci-status role="status">' + esc(pci.status || '') + '</p>';
            return;
        }
        if (pci.phase === 'error') {
            body.innerHTML = '<p class="pci-status pci-err">' + esc(pci.note) + '</p>'
                + '<div class="pci-actions"><button type="button" class="psr-btn psr-btn-main" data-pci-again>Try again</button>'
                + '<button type="button" class="psr-btn" data-pci-manual>Add rows by hand</button>'
                + '<button type="button" class="psr-btn" data-pci-cancel>Cancel</button></div>';
            return;
        }
        /* review */
        var h = '';
        var rendered = {};
        pci.order.forEach(function (tick) {
            var g = pci.groups[tick];
            if (!g) return;
            var total = g.drafts.length + g.merges.length;
            if (total > 1) {
                h += pciGroupHTML(tick);
                g.drafts.forEach(function (dr) { if (dr.origin === 'new') rendered[dr.row.id] = 1; });
                g.merges.forEach(function (m) { rendered[m.rowId] = 1; });
            } else if (g.drafts.length === 1) {
                h += pciDraftRowHTML(tick, g.drafts[0], 0, 1, true);
                if (g.drafts[0].origin === 'new') rendered[g.drafts[0].row.id] = 1;
            } else if (g.merges.length === 1) {
                var mr = pciRowById(g.merges[0].rowId);
                if (mr) { h += pciRowHTML(mr, { noTick: true, pfHint: 'Portfolio (optional)' }); rendered[mr.id] = 1; }
            }
        });
        pci.rows.forEach(function (r) {
            if (r.removed || rendered[r.id]) return;
            h += pciRowHTML(r, {});
        });
        var held = pci.rows.filter(function (r) { return r.invalid && !r.removed; }).length;
        h += '<div class="pci-actions"><button type="button" class="psr-btn" data-pci-addrow>Add a row</button>'
            + '<button type="button" class="psr-btn" data-pci-cancel>Cancel</button>'
            + '<button type="button" class="psr-btn psr-btn-main" data-pci-confirm>Confirm import</button></div>'
            + '<p class="pci-note" data-pci-note role="status">' + esc(pci.note || '') + '</p>'
            + (held ? '<p class="pci-note">' + held + (held === 1 ? ' row is' : ' rows are') + ' held back above \u2014 not a stock this site covers.</p>' : '');
        body.innerHTML = h;
        pci.order.forEach(function (tick) { pciSyncCombine(tick); });
    }
    function pciSyncCombine(tick) {
        if (!pci || !pci.groups[tick] || !pciRoot) return;
        var g = pci.groups[tick];
        var can = g.drafts.length > 1 && g.drafts.every(function (dr) { var sv = pciDraftVal(dr, 's'); return sv != null && sv > 0; });
        var btn = pciRoot.querySelector('[data-pci-mode="' + tick + ':combine"]');
        if (btn) btn.disabled = !can;
        var rs = pciRoot.querySelector('[data-pci-reason="' + tick + '"]');
        if (rs) rs.hidden = can;
        var pv = pciRoot.querySelector('[data-pci-combined="' + tick + '"]');
        if (pv) {
            if (g.mode === 'combine' && can) { var c = pciCombineDrafts(g.drafts.map(function (dr) { return { p: pciDraftVal(dr, 'p'), s: pciDraftVal(dr, 's'), d: pciDraftVal(dr, 'd'), pf: pciDraftVal(dr, 'pf'), c: pciDraftVal(dr, 'c') }; })); pv.textContent = 'Combined: $' + psrCostMoney(c.p) + ' per share \u00b7 ' + c.s + ' shares in all'; pv.hidden = false; }
            else pv.hidden = true;
        }
    }

    /* ----- review events ----- */
    function pciParseNum(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(n) && n > 0 ? n : null; }
    function pciApplyField(target, structural) {
        var f = target.getAttribute('data-pci-f');
        if (!f) return;
        var rowId = target.getAttribute('data-pci-row');
        var draftKey = target.getAttribute('data-pci-draft');
        var obj = null, tick = null;
        if (rowId) { obj = pciRowById(rowId); }
        else if (draftKey) {
            var parts = draftKey.split(':'); tick = parts[0];
            obj = pci.existingEdits[tick + ':' + parts[1]];
        }
        if (!obj) return;
        if (f === 'tick') { obj.tick = (target.value || '').trim().toUpperCase(); return; }
        if (f === 'p' || f === 's') {
            var n = pciParseNum(target.value);
            if (obj === pciRowById(rowId) || rowId) {
                obj[f] = n;
                if (f === 's' && obj.totalCost != null && obj.p == null && n) { obj.p = pciRound4(obj.totalCost / n); obj.computed = true; obj.uncertain = false; obj.reason = ''; obj.totalCost = null; var pin = pciRoot.querySelector('[data-pci-row="' + obj.id + '"][data-pci-f="p"]'); if (pin) pin.value = obj.p; }
                if (f === 'p' && n) { obj.uncertain = false; obj.reason = ''; obj.conflict = false; }
                var fl = pciRoot.querySelector('[data-pci-flag="' + obj.id + '"]');
                if (fl) fl.innerHTML = pciFlagHTML(obj);
            } else if (obj) { obj[f] = n; }
        }
        else if (f === 'd') { var dv = (target.value || '').trim(); if (obj.row) obj.row.d = dv || null; else obj.d = dv || null; }
        else if (f === 'pf') { if (obj.row) obj.row.pf = target.value; else if ('pf' in obj) obj.pf = target.value; }
        else if (f === 'c') { if (obj.row) obj.row.c = target.value; else if ('c' in obj) obj.c = target.value; var dot = target.parentNode ? target.parentNode.querySelector('.pci-dot') : null; if (dot) dot.className = 'pci-dot pci-c-' + target.value; }
        /* combine availability follows the share counts live */
        var gtick = tick || (obj && obj.tick);
        if (gtick && pci.groups[gtick]) pciSyncCombine(gtick);
        pci.rows.forEach(function (r) { if (pci.groups[r.tick]) pciSyncCombine(r.tick); });
    }
    function pciInput(e) {
        if (!pci || pci.phase !== 'review') return;
        pciApplyField(e.target, false);
    }
    function pciChange(e) {
        if (!pci) return;
        if (e.target.hasAttribute && e.target.hasAttribute('data-pci-file')) {
            var f = e.target.files && e.target.files[0];
            if (f) pciHandleFile(f);
            return;
        }
        if (pci.phase !== 'review') return;
        pciApplyField(e.target, true);
        /* A committed edit can move a row between groups (a price
           typed over a merge match, a ticker corrected): regroup
           the MODEL on commit, and refresh the flag lines in
           place. Never a full re-render here — this event fires
           on blur, mid-click on the next control, and replacing
           the DOM then would swallow that click. Confirm regroups
           from the same model, so the write is always exact. */
        pciBuildGroups();
        pci.rows.forEach(function (r) {
            var fl = pciRoot.querySelector('[data-pci-flag="' + r.id + '"]');
            if (fl) fl.innerHTML = pciFlagHTML(r);
            if (pci.groups[r.tick]) pciSyncCombine(r.tick);
        });
    }
    function pciClick(e) {
        if (!pci) return;
        var t = e.target;
        if (t.closest('[data-pci-drop]')) { var fi = pciRoot.querySelector('[data-pci-file]'); if (fi) fi.click(); return; }
        if (pci.phase === 'error') {
            if (t.closest('[data-pci-again]')) { pci.phase = 'drop'; pci.status = ''; pci.note = ''; pciRender(); return; }
            if (t.closest('[data-pci-manual]')) { var br = pciDerive({}); br.uncertain = false; br.reason = ''; pciOpenReview([br]); return; }
            if (t.closest('[data-pci-cancel]')) { pciClose(); return; }
            return;
        }
        if (pci.phase !== 'review') return;
        var modeBtn = t.closest('[data-pci-mode]');
        if (modeBtn) {
            var parts = modeBtn.getAttribute('data-pci-mode').split(':');
            var g = pci.groups[parts[0]];
            if (g && !modeBtn.disabled) { g.mode = parts[1]; pciRender(); }
            return;
        }
        var rm = t.closest('[data-pci-remove]');
        if (rm) {
            var r = pciRowById(rm.getAttribute('data-pci-remove'));
            if (r) { r.removed = true; pciBuildGroups(); pciRender(); }
            return;
        }
        if (t.closest('[data-pci-addrow]')) { var nr = pciDerive({}); nr.uncertain = false; pci.rows.push(nr); pciBuildGroups(); pciRender(); return; }
        if (t.closest('[data-pci-cancel]')) { pciClose(); return; }
        if (t.closest('[data-pci-confirm]')) { pciConfirm(); return; }
    }

    /* ----- confirm: ONE bulk write of exactly the reviewed lots ----- */
    function pciConfirm() {
        pciBuildGroups();
        var bad = 0;
        pci.rows.forEach(function (r) { if (!r.removed && !r.invalid && (r.p == null || !(r.p > 0) || !r.tick)) bad++; });
        Object.keys(pci.existingEdits).forEach(function (k) {
            var tick = k.split(':')[0];
            var g = pci.groups[tick];
            if (!g) return;
            var inSet = g.drafts.some(function (dr) { return dr.origin === 'existing' && (tick + ':' + dr.lotIdx) === k; });
            if (inSet) { var dr = pci.existingEdits[k]; if (dr.p == null || !(dr.p > 0)) bad++; }
        });
        if (bad) { pci.note = 'Add a cost per share for ' + bad + (bad === 1 ? ' row' : ' rows') + ', or remove ' + (bad === 1 ? 'it' : 'them') + ' \u2014 nothing is imported until every row has one.'; pciRender(); return; }
        var cur = psrCostItems(), items = {};
        Object.keys(cur).forEach(function (k) { items[k] = cur[k]; });
        var touched = {}, count = 0;
        pci.rows.forEach(function (r) { if (!r.removed && !r.invalid && r.tick) touched[r.tick] = 1; });
        Object.keys(touched).forEach(function (tick) {
            var g = pci.groups[tick];
            var existing = pciLotsOf(cur[tick]);
            var lots = existing.map(function (L) { var o = { p: L.p, s: L.s, d: L.d, pf: L.pf, c: L.c }; if (L.on != null) o.on = L.on; return o; });
            g.merges.forEach(function (m) {
                var r = pciRowById(m.rowId);
                var L = lots[m.lotIdx];
                if (!r || !L) return;
                if (r.s != null && L.s != null) L.s = pciRound4(L.s + r.s);
                else if (L.s == null) L.s = r.s;
                if (!L.d && r.d) L.d = r.d;
                count++;
            });
            if (g.mode === 'combine' && g.drafts.length > 1) {
                var kept = [];
                lots.forEach(function (L, i) { if (g.merges.some(function (m) { return m.lotIdx === i; })) kept.push(L); });
                var c = pciCombineDrafts(g.drafts.map(function (dr) { return { p: pciDraftVal(dr, 'p'), s: pciDraftVal(dr, 's'), d: pciDraftVal(dr, 'd'), pf: pciDraftVal(dr, 'pf'), c: pciDraftVal(dr, 'c') }; }));
                kept.push(c); lots = kept; count += g.drafts.length;
            } else {
                var replaced = {};
                g.drafts.forEach(function (dr) {
                    if (dr.origin === 'existing') { var nl = { p: dr.p, s: dr.s, d: dr.d, pf: dr.pf, c: dr.c }; if (dr.on != null) nl.on = dr.on; lots[dr.lotIdx] = nl; replaced[dr.lotIdx] = 1; }
                });
                g.drafts.forEach(function (dr) {
                    if (dr.origin === 'new') { lots.push({ p: dr.row.p, s: dr.row.s, d: dr.row.d, pf: dr.row.pf || '', c: dr.row.c || 'magenta' }); count++; }
                });
            }
            lots = lots.filter(function (L) { return L && L.p != null && L.p > 0; });
            if (lots.length) items[tick] = pciEntry(lots, cur[tick] && cur[tick].on != null ? cur[tick].on : 1);
        });
        pciClose();
        psrCostWrite(items);
        psrCostNote = 'Imported ' + count + (count === 1 ? ' position' : ' positions') + ' into My Stocks.';
        renderPsr();
    }

    /* ---------- Subscriptions: the manage page's controls, in the sheet ----------
       The third group (2026-12-05). Same machinery as the
       standalone subscriptions page — the signed-in account
       asserts who it is at the comments service, the prefs
       service resolves that assertion to the subscription, and
       every write returns the full state — carried in the
       sheet's composition. The standalone page remains only as
       the landing for email-confirmation links. The assertion
       presents the stored session token as a Bearer as well as
       the cookie: one credential, both presentations, so the
       resolve does not depend on the cookie jar alone. */
    var PREFS_API = 'https://alert-prefs.johnbryantoneal.workers.dev';
    var SUBS_DEFS = [
        { key: 'bitcoin', name: 'Bitcoin alerts', desc: 'Buy and sell signals from Johnny\u2019s \u20bf Indicator.' },
        { key: 'finance', name: 'Johnny\u2019s indicator alerts', desc: 'Buy and sell signals from Johnny\u2019s indicator on the Investing page.' },
        { key: 'politicians', name: 'Politicians\u2019 trades alerts', desc: 'New trades disclosed by members of Congress.' },
        { key: 'insiders', name: 'Insiders\u2019 trades alerts', desc: 'New open-market buys and sells by company insiders, from SEC Form 4 filings.' }
    ];
    var SUBS_INITIAL = { phase: 'idle', s: '', t: '', email: '', alerts: null, unsubscribed_all: false, status: '', formOpen: false, emailNote: '', emailErr: '', emailDraft: '', confirmOpen: false, mutes: null, peopleOpen: '', people: {}, peopleStatus: '', peopleQuery: {}, peopleScroll: 0, finScope: null, scopeOpen: false, stocks: { phase: 'idle', list: [] }, scopeStatus: '', scopeQuery: '', scopeScroll: 0 };
    var subsState = JSON.parse(JSON.stringify(SUBS_INITIAL));
    var subsIdentityKey = '__unset';
    var subsGeneration = 0;
    function subsCapture() { return { g: subsGeneration, s: subsState.s, t: subsState.t }; }
    function subsCurrent(cap) { return !!cap && cap.g === subsGeneration && cap.s === subsState.s && cap.t === subsState.t; }
    /* The subscription state is account data held only in this
       block's memory: it must follow the settled identity, never
       the last identity the sheet happened to load. Any identity
       change — sign-out, or a different account — retires the
       whole state (tokens, picks, mutes, scope, people lists)
       and the sheet's other account-bound drafts with it, so a
       reopened sheet loads the current account from scratch. */
    function resetIdentityState() {
        var A = window.__jboAuth;
        var key = (A && A.user) ? String(A.user.id) : 'signed-out';
        if (key === subsIdentityKey) return;
        subsIdentityKey = key;
        subsGeneration++;
        subsState = JSON.parse(JSON.stringify(SUBS_INITIAL));
        psrOwnEd = null;
        psrCostEdit = null;
        psrCostDraft = null;
        psrCostNote = '';
        psrTickNote = '';
        psrCardNote = null;
    }
    function subsApiBase() {
        var tag = document.querySelector('script[data-api]');
        return (tag && tag.getAttribute('data-api')) || 'https://comments.johnbryantoneal.workers.dev';
    }
    function subsLine() {
        var st = subsState;
        if (st.phase === 'loading') return 'Loading your alerts\u2026';
        if (st.phase === 'signedout') return 'Sign in to see your alerts';
        if (st.phase === 'error') return 'Your alerts could not be loaded';
        if (st.phase === 'linked') return 'Managed from a link in your alert emails';
        if (st.phase === 'nosub') return 'No subscription at your account\u2019s email yet';
        if (st.unsubscribed_all) return 'Unsubscribed from everything';
        if (st.phase === 'ready' && st.alerts) {
            var n = 0; SUBS_DEFS.forEach(function (d) { if (st.alerts[d.key]) n++; });
            return n + ' of 4 alerts on';
        }
        return '';
    }
    function subsLoad() {
        resetIdentityState();
        if (subsState.phase !== 'idle' && subsState.phase !== 'error') return;
        var A = window.__jboAuth;
        if (!A || !A.user) { subsState.phase = 'signedout'; renderPsr(); return; }
        subsState.phase = 'loading'; renderPsr();
        var loadIdentity = subsIdentityKey;
        var token = '';
        try { token = window.localStorage.getItem('jbo-session') || ''; } catch (e) {}
        var headers = { 'Content-Type': 'application/json', 'X-Comments-Request': '1' };
        if (token) headers['Authorization'] = 'Bearer ' + token;
        fetch(subsApiBase() + '/account-assertion', { method: 'POST', credentials: 'include', headers: headers, body: '{}' })
            .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!(res.status === 200 && res.data && res.data.assertion)) throw new Error('assertion');
                return fetch(PREFS_API + '/account/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Prefs-Request': '1' }, body: JSON.stringify({ assertion: res.data.assertion }) })
                    .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); });
            })
            .then(function (res) {
                resetIdentityState();
                if (loadIdentity !== subsIdentityKey) return;
                var d = res.data;
                /* The resolve contract (alert-prefs Worker): a
                   found subscription answers the state itself —
                   {alerts, unsubscribed_all, email, s, t} — and
                   "no subscription" is an explicit
                   {subscription: null}. Anything else (a non-200,
                   an error body) is a failed load, never an empty
                   record: the section says it could not load. */
                if (!d || res.status !== 200) throw new Error('resolve');
                if (d.linked_elsewhere) { subsState.phase = 'linked'; }
                else if (d.subscription === null) { subsState.phase = 'nosub'; subsState.email = d.email || ''; }
                else if (d.alerts) {
                    subsState.phase = 'ready';
                    subsState.s = d.s; subsState.t = d.t; subsState.email = d.email || '';
                    subsState.alerts = d.alerts; subsState.unsubscribed_all = !!d.unsubscribed_all;
                    subsState.mutes = (d.mutes && typeof d.mutes === 'object')
                        ? { politicians: d.mutes.politicians || [], insiders: d.mutes.insiders || [] }
                        : null;
                    subsState.finScope = (d.fin_scope && typeof d.fin_scope === 'object')
                        ? { mode: d.fin_scope.mode || 'johnnys', tickers: d.fin_scope.tickers || [] }
                        : null;
                }
                else throw new Error('resolve');
                renderPsr();
            })
            .catch(function () {
                resetIdentityState();
                if (loadIdentity !== subsIdentityKey) return;
                subsState.phase = 'error'; renderPsr();
            });
    }
    function subsToggle(key, input) {
        var on = input.checked;
        var name = key;
        SUBS_DEFS.forEach(function (d) { if (d.key === key) name = d.name; });
        subsState.status = '';
        var cap = subsCapture();
        fetch(PREFS_API + '/prefs?s=' + encodeURIComponent(subsState.s) + '&t=' + encodeURIComponent(subsState.t), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Prefs-Request': '1' }, body: JSON.stringify({ alert: key, on: on }) })
            .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!subsCurrent(cap)) return;
                if (res.status === 200 && res.data) {
                    subsState.alerts = res.data.alerts; subsState.unsubscribed_all = !!res.data.unsubscribed_all;
                    if (res.data.mutes) subsState.mutes = res.data.mutes;
                    if (res.data.fin_scope) subsState.finScope = res.data.fin_scope;
                    subsState.status = name + (on ? ' on.' : ' off.');
                } else {
                    subsState.status = 'That didn\u2019t save \u2014 your ' + name + ' are still ' + (on ? 'off' : 'on') + '. Try again.';
                }
                renderPsr();
            })
            .catch(function () {
                if (!subsCurrent(cap)) return;
                subsState.status = 'That didn\u2019t save \u2014 your ' + name + ' are still ' + (on ? 'off' : 'on') + '. Try again.';
                renderPsr();
            });
    }
    function subsSendChange() {
        var input = document.querySelector('[data-psr-subs-email]');
        var v = input ? input.value.trim() : '';
        subsState.emailDraft = v; subsState.emailErr = ''; subsState.emailNote = '';
        if (!v || v.indexOf('@') < 1) { subsState.emailErr = 'Enter the new email address first.'; renderPsr(); return; }
        var cap = subsCapture();
        fetch(PREFS_API + '/email/change?s=' + encodeURIComponent(subsState.s) + '&t=' + encodeURIComponent(subsState.t), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Prefs-Request': '1' }, body: JSON.stringify({ new_email: v }) })
            .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!subsCurrent(cap)) return;
                if (res.status === 200 && res.data && res.data.ok) {
                    subsState.formOpen = false; subsState.emailDraft = '';
                    var note = 'Confirmation sent to <b>' + esc(v) + '</b>. Nothing changes until you press the confirmation link in that email \u2014 this address keeps receiving your alerts until then.';
                    note += '<br><br>If it is not in your inbox within a few minutes, check your spam or junk folder \u2014 and add alerts@johnny-oneal.com to your contacts so the confirmation (and your alerts) land in your inbox.';
                    if (res.data.conflict) note += '<br><br>That address already has its own subscription. The confirmation email explains how the two combine \u2014 nothing merges until you choose it there.';
                    subsState.emailNote = note;
                } else {
                    subsState.emailErr = (res.data && res.data.error) || 'That didn\u2019t go through \u2014 check the address and try again.';
                }
                renderPsr();
            })
            .catch(function () { if (!subsCurrent(cap)) return; subsState.emailErr = 'That didn\u2019t go through \u2014 check the address and try again.'; renderPsr(); });
    }
    function subsUnsubAll() {
        var cap = subsCapture();
        fetch(PREFS_API + '/unsubscribe-all?s=' + encodeURIComponent(subsState.s) + '&t=' + encodeURIComponent(subsState.t), { method: 'POST', headers: { 'X-Prefs-Request': '1' } })
            .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!subsCurrent(cap)) return;
                if (res.status === 200 && res.data) {
                    subsState.alerts = res.data.alerts; subsState.unsubscribed_all = true; subsState.confirmOpen = false;
                    if (res.data.mutes) subsState.mutes = res.data.mutes;
                    if (res.data.fin_scope) subsState.finScope = res.data.fin_scope;
                    subsState.status = 'Unsubscribed from everything.';
                } else {
                    subsState.status = 'That didn\u2019t go through \u2014 your alerts are unchanged. Try again.';
                }
                renderPsr();
            })
            .catch(function () { if (!subsCurrent(cap)) return; subsState.status = 'That didn\u2019t go through \u2014 your alerts are unchanged. Try again.'; renderPsr(); });
    }

    /* ---------- Subscriptions: per-person mutes ----------
       Johnny, 2026-12-05 23:51 ET: pick and choose who you
       get alerts from. The model is exclusion — everyone in a
       feed arrives unless muted here. The mute set lives with
       the subscription (the alert-prefs service) and is read
       in exactly two places: this manager, and the email
       composer. The website itself never reads it (Johnny's
       boundary, 23:56 ET): every page always shows everyone;
       only this subscriber's emails change. Bulk presses —
       Mute all, Mute none (23:55 ET) — write the whole set in
       one press through the same store. */
    function subsMutedCount(feed) {
        var m = subsState.mutes;
        return (m && m[feed]) ? m[feed].length : 0;
    }
    function subsPeopleScrollSave() {
        var el = scrim ? scrim.querySelector('[data-psr-people-list]') : null;
        if (el) subsState.peopleScroll = el.scrollTop;
    }
    function subsRestorePeopleScroll() {
        var el = scrim ? scrim.querySelector('[data-psr-people-list]') : null;
        if (el && subsState.peopleScroll) el.scrollTop = subsState.peopleScroll;
    }
    function subsPeopleLoad(feed) {
        var P = subsState.people[feed] || (subsState.people[feed] = { phase: 'idle', list: [] });
        P.phase = 'loading'; renderPsr();
        var cap = subsCapture();
        fetch(PREFS_API + '/people?s=' + encodeURIComponent(subsState.s) + '&t=' + encodeURIComponent(subsState.t) + '&feed=' + encodeURIComponent(feed), { headers: { 'X-Prefs-Request': '1' } })
            .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!subsCurrent(cap)) return;
                if (res.status === 200 && res.data && res.data.people) { P.list = res.data.people; P.phase = 'ready'; }
                else { P.phase = 'error'; }
                renderPsr(); subsRestorePeopleScroll();
            })
            .catch(function () { if (!subsCurrent(cap)) return; P.phase = 'error'; renderPsr(); });
    }
    function subsMutesPost(body, okStatus, failStatus) {
        var cap = subsCapture();
        fetch(PREFS_API + '/mutes?s=' + encodeURIComponent(subsState.s) + '&t=' + encodeURIComponent(subsState.t), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Prefs-Request': '1' }, body: JSON.stringify(body) })
            .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!subsCurrent(cap)) return;
                if (res.status === 200 && res.data && res.data.mutes) {
                    subsState.mutes = res.data.mutes;
                    subsState.peopleStatus = okStatus;
                } else {
                    subsState.peopleStatus = failStatus;
                }
                renderPsr(); subsRestorePeopleScroll();
            })
            .catch(function () {
                if (!subsCurrent(cap)) return;
                subsState.peopleStatus = failStatus;
                renderPsr(); subsRestorePeopleScroll();
            });
    }
    function subsPersonToggle(feed, input) {
        var id = input.getAttribute('data-psr-person-id');
        var name = input.getAttribute('data-psr-person-name');
        var muted = !input.checked;
        subsPeopleScrollSave();
        subsState.peopleStatus = '';
        subsMutesPost({ feed: feed, id: id, name: name, muted: muted },
            name + (muted ? ' is muted \u2014 their trades will not appear in your emails.' : ' is back on.'),
            'That didn\u2019t save \u2014 ' + name + ' is still ' + (muted ? 'on' : 'muted') + '. Try again.');
    }
    function subsPeopleBulk(feed, action) {
        subsPeopleScrollSave();
        subsState.peopleStatus = '';
        subsMutesPost({ feed: feed, action: action },
            action === 'all' ? 'Everyone in this list is muted.' : 'Nobody is muted \u2014 you hear from everyone in this list.',
            'That didn\u2019t save \u2014 your list is unchanged. Try again.');
    }
    function subsPeopleLine(feed) {
        var n = subsMutedCount(feed);
        if (!n) return 'You hear from everyone in this list.';
        return n + (n === 1 ? ' person is' : ' people are') + ' muted \u2014 their trades will not appear in your emails.';
    }
    /* The people chooser opens INLINE, directly under its own
       pick's bar (Johnny, 2026-12-06 00:39): the Subscriptions
       block grows in place and the content below moves down.
       The first build appended the panel as a separate section
       at the foot of the card — the press landed far from where
       the list appeared, and the sheet repainted around it.
       One panel exists at a time: peopleOpen holds a single
       feed, so opening Insiders closes Politicians. */
    function psrPeoplePanelHTML(feed) {
        var st = subsState;
        if (!feed || !st.mutes) return '';
        var P = st.people[feed] || { phase: 'idle', list: [] };
        var out = '<div class="psr-people-panel" data-psr-people-panel="' + feed + '">'
            + '<div class="psr-sub">Everyone is on. Turn someone off and their trades stop appearing in your emails. Only your emails change \u2014 the website always shows everyone.</div>';
        if (P.phase === 'loading' || P.phase === 'idle') {
            out += '<div class="psr-sub" style="margin-top:10px">Loading the list\u2026</div>';
        } else if (P.phase === 'error') {
            out += '<div class="psr-sub" style="margin-top:10px">The people list could not be loaded.</div><button type="button" class="psr-btn" data-psr-people-retry="' + feed + '">Try again</button>';
        } else {
            out += '<div class="psr-people-q"><input class="psr-input" type="search" data-psr-people-q="' + feed + '" placeholder="Search names" value="' + escA(st.peopleQuery[feed] || '') + '" autocomplete="off" aria-label="Search names"></div>';
            out += '<div class="psr-people-tools"><button type="button" class="psr-btn" data-psr-people-bulk="all" data-psr-feed="' + feed + '">Mute all</button><button type="button" class="psr-btn" data-psr-people-bulk="none" data-psr-feed="' + feed + '">Mute none</button></div>';
            var q = (st.peopleQuery[feed] || '').trim().toLowerCase();
            var mutedIds = {};
            (st.mutes[feed] || []).forEach(function (e) { mutedIds[e.id] = true; });
            var rowsHtml = '';
            P.list.forEach(function (person) {
                var show = !q || person.name.toLowerCase().indexOf(q) !== -1;
                rowsHtml += '<div class="psr-subrow" data-psr-person-row' + (show ? '' : ' style="display:none"') + '><div class="psr-rowtext"><div class="psr-rowname">' + esc(person.name) + '</div>' + (person.meta ? '<div class="psr-sub">' + esc(person.meta) + '</div>' : '') + '</div>'
                    + '<label class="psr-switch"><input type="checkbox" data-psr-person-toggle="' + feed + '" data-psr-person-id="' + escA(person.id) + '" data-psr-person-name="' + escA(person.name) + '"' + (mutedIds[person.id] ? '' : ' checked') + (st.unsubscribed_all ? ' disabled' : '') + '><span class="psr-slider"></span></label></div>';
            });
            out += '<div class="psr-people-list" data-psr-people-list="' + feed + '">' + rowsHtml + '</div>';
            out += '<div class="psr-sub" style="margin-top:8px">' + esc(subsPeopleLine(feed)) + '</div>';
        }
        out += '<div class="psr-status" role="status">' + esc(st.peopleStatus) + '</div></div>';
        return out;
    }

    /* ---------- Subscriptions: the Finance scope ----------
       Johnny settled the choice 2026-11-23 and approved the
       surface 2026-12-06: which stocks a subscriber's
       Johnny's indicator emails cover. The full list
       taxonomy (approved the same evening) — PUBLIC lists,
       the same for every viewer: Johnny's stocks (the
       default; nothing changes for anyone who never
       chooses), all stocks the site covers, the Nasdaq 100,
       and Politicians' stocks (the tickers in the published
       Politicians trades data). PERSONAL lists, the viewer's
       own record only: My Stocks (their cost-basis stocks),
       My Watchlist, and your own stocks, picked from the
       covered universe only — with one-press fills at its
       head that tick a whole kept list into the checklist.
       The public list scopes resolve from their sources at
       send time and the personal ones from the subscriber's
       own profile record; this panel stores only the choice.
       The scope lives with the subscription (the alert-prefs
       service, beside the mutes) and is read in exactly two
       places: this manager, and the email composer. The
       website itself never reads it: every page always shows
       every stock. The panel opens INLINE under the Finance
       pick's bar, like the people chooser above. The market
       benchmarks ride with every choice — they are the
       section's context, not stocks being chosen. */
    function subsScopeLine() {
        var sc = subsState.finScope;
        if (!sc) return '';
        if (sc.mode === 'all') return 'All stocks';
        if (sc.mode === 'nasdaq') return 'Nasdaq 100';
        if (sc.mode === 'politicians') return 'Politicians\u2019 stocks';
        if (sc.mode === 'mystocks') return 'My Stocks';
        if (sc.mode === 'watchlist') return 'My Watchlist';
        if (sc.mode === 'own') {
            var n = (sc.tickers || []).length;
            return n ? (n + (n === 1 ? ' stock' : ' stocks') + ' of your own') : 'None chosen yet';
        }
        return 'Johnny\u2019s stocks';
    }
    /* A personal list as this sheet knows it, from the
       viewer's own finance mirror — the same record the
       composer resolves at send time. */
    function subsScopePersonalList(kind) {
        if (kind === 'mystocks') return Object.keys(psrCostItems());
        return (finMirror().watch || []).slice();
    }
    /* The list the checklist starts from before a person has
       a stored own list: their own stocks as the sheet already
       knows them — the My Stocks cost-basis items and the
       watch list — cut to the covered universe. */
    function subsScopePretick(covered) {
        var set = {};
        Object.keys(psrCostItems()).forEach(function (t) { set[t] = true; });
        (finVisible() ? (finMirror().watch || []) : []).forEach(function (t) { set[t] = true; });
        return covered.filter(function (t) { return set[t]; });
    }
    function subsScopeOwnSet() {
        var st = subsState;
        if (st.finScope && st.finScope.mode === 'own') return (st.finScope.tickers || []).slice();
        if (st.stocks.phase === 'ready') return subsScopePretick(st.stocks.list);
        return [];
    }
    function subsScopeScrollSave() {
        var el = scrim ? scrim.querySelector('[data-psr-scope-list]') : null;
        if (el) subsState.scopeScroll = el.scrollTop;
    }
    function subsRestoreScopeScroll() {
        var el = scrim ? scrim.querySelector('[data-psr-scope-list]') : null;
        if (el && subsState.scopeScroll) el.scrollTop = subsState.scopeScroll;
    }
    function subsStocksLoad() {
        var S = subsState.stocks;
        S.phase = 'loading'; renderPsr();
        var cap = subsCapture();
        fetch(PREFS_API + '/stocks?s=' + encodeURIComponent(subsState.s) + '&t=' + encodeURIComponent(subsState.t), { headers: { 'X-Prefs-Request': '1' } })
            .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!subsCurrent(cap)) return;
                if (res.status === 200 && res.data && res.data.stocks) {
                    S.list = res.data.stocks; S.phase = 'ready';
                    if (res.data.fin_scope) subsState.finScope = res.data.fin_scope;
                } else { S.phase = 'error'; }
                renderPsr(); subsRestoreScopeScroll();
            })
            .catch(function () { if (!subsCurrent(cap)) return; S.phase = 'error'; renderPsr(); });
    }
    function subsScopePost(body, okStatus, failStatus) {
        var cap = subsCapture();
        fetch(PREFS_API + '/scope?s=' + encodeURIComponent(subsState.s) + '&t=' + encodeURIComponent(subsState.t), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Prefs-Request': '1' }, body: JSON.stringify(body) })
            .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!subsCurrent(cap)) return;
                if (res.status === 200 && res.data && res.data.fin_scope) {
                    subsState.finScope = res.data.fin_scope;
                    if (res.data.mutes) subsState.mutes = res.data.mutes;
                    subsState.scopeStatus = okStatus;
                } else {
                    subsState.scopeStatus = failStatus;
                }
                renderPsr(); subsRestoreScopeScroll();
            })
            .catch(function () {
                if (!subsCurrent(cap)) return;
                subsState.scopeStatus = failStatus;
                renderPsr(); subsRestoreScopeScroll();
            });
    }
    function subsScopeSetMode(mode) {
        subsScopeScrollSave();
        subsState.scopeStatus = '';
        if (mode === 'own') {
            subsScopePost({ mode: 'own', tickers: subsScopeOwnSet() },
                'Your indicator emails now cover your own stocks.',
                'That didn\u2019t save \u2014 your stock choice is unchanged. Try again.');
        } else {
            var OK = {
                johnnys: 'Your indicator emails now cover Johnny\u2019s stocks.',
                all: 'Your indicator emails now cover all stocks.',
                nasdaq: 'Your indicator emails now cover the Nasdaq 100.',
                politicians: 'Your indicator emails now cover Politicians\u2019 stocks.',
                mystocks: 'Your indicator emails now cover your My Stocks list.',
                watchlist: 'Your indicator emails now cover your My Watchlist.'
            };
            subsScopePost({ mode: mode },
                OK[mode] || OK.johnnys,
                'That didn\u2019t save \u2014 your stock choice is unchanged. Try again.');
        }
    }
    /* A one-press fill at the checklist's head: tick a whole
       list the person already keeps — My Stocks or My
       Watchlist — into their own stocks, for adjustment. The
       whole set posts in one press, like every checklist
       change here. An empty source list says so plainly and
       posts nothing. */
    function subsScopeFill(kind) {
        subsScopeScrollSave();
        subsState.scopeStatus = '';
        var label = kind === 'mystocks' ? 'My Stocks' : 'My Watchlist';
        var covered = {};
        (subsState.stocks.list || []).forEach(function (t) { covered[t] = true; });
        var add = subsScopePersonalList(kind).filter(function (t) { return covered[t]; });
        if (!add.length) {
            subsState.scopeStatus = 'Your ' + label + ' list is empty \u2014 nothing to add.';
            renderPsr(); subsRestoreScopeScroll();
            return;
        }
        var set = {};
        subsScopeOwnSet().forEach(function (t) { set[t] = true; });
        add.forEach(function (t) { set[t] = true; });
        subsScopePost({ mode: 'own', tickers: Object.keys(set).sort() },
            'Your ' + label + ' list is ticked into your stocks.',
            'That didn\u2019t save \u2014 your stock choice is unchanged. Try again.');
    }
    function subsScopeToggle(input) {
        var tick = input.getAttribute('data-psr-scope-toggle');
        var on = input.checked;
        subsScopeScrollSave();
        subsState.scopeStatus = '';
        var set = {};
        subsScopeOwnSet().forEach(function (t) { set[t] = true; });
        if (on) set[tick] = true; else delete set[tick];
        var tickers = Object.keys(set).sort();
        subsScopePost({ mode: 'own', tickers: tickers },
            tick + (on ? ' is in your stocks.' : ' is out of your stocks.'),
            'That didn\u2019t save \u2014 ' + tick + ' is still ' + (on ? 'out' : 'in') + '. Try again.');
    }
    function psrScopePanelHTML() {
        var st = subsState;
        if (!st.finScope) return '';
        var mode = st.finScope.mode || 'johnnys';
        var MODES = [
            ['johnnys', 'Johnny\u2019s stocks'],
            ['all', 'All stocks'],
            ['nasdaq', 'Nasdaq 100'],
            ['politicians', 'Politicians\u2019 stocks'],
            ['mystocks', 'My Stocks'],
            ['watchlist', 'My Watchlist'],
            ['own', 'Your own stocks']
        ];
        var seg = '';
        MODES.forEach(function (m) {
            seg += '<button type="button" data-psr-scope-mode="' + m[0] + '" aria-pressed="' + (mode === m[0]) + '">' + m[1] + '</button>';
        });
        var desc;
        if (mode === 'johnnys') desc = 'Johnny\u2019s stocks \u2014 the stocks Johnny follows himself.';
        else if (mode === 'all') desc = 'All stocks \u2014 every stock this site covers.';
        else if (mode === 'nasdaq') desc = 'Nasdaq 100 \u2014 the stocks in the Nasdaq 100 index.';
        else if (mode === 'politicians') desc = 'Politicians\u2019 stocks \u2014 the stocks in the published Politicians trades.';
        else if (mode === 'mystocks') desc = subsScopePersonalList('mystocks').length ? 'My Stocks \u2014 the stocks on your My Stocks list.' : 'Your My Stocks list is empty.';
        else if (mode === 'watchlist') desc = subsScopePersonalList('watchlist').length ? 'My Watchlist \u2014 the stocks on your My Watchlist.' : 'Your My Watchlist list is empty.';
        else desc = 'Your own stocks \u2014 only the ones switched on below.';
        var out = '<div class="psr-people-panel" data-psr-scope-panel>'
            + '<div class="psr-sub">Choose which stocks your Johnny\u2019s indicator emails cover. The market benchmarks \u2014 the S&amp;P 500, Nasdaq, gold and Bitcoin \u2014 come with every choice: they are the section\u2019s market readings, not stocks. Only your emails change \u2014 the website always shows every stock.</div>'
            + '<div class="psr-seg psr-seg7" role="group" aria-label="Which stocks" style="margin-top:10px">'
            + seg + '</div>'
            + '<div class="psr-sub">' + desc + '</div>';
        if (mode === 'own') {
            var S = st.stocks;
            if (S.phase === 'loading' || S.phase === 'idle') {
                out += '<div class="psr-sub" style="margin-top:10px">Loading the stock list\u2026</div>';
            } else if (S.phase === 'error') {
                out += '<div class="psr-sub" style="margin-top:10px">The stock list could not be loaded.</div><button type="button" class="psr-btn" data-psr-scope-retry>Try again</button>';
            } else {
                out += '<div class="psr-sub" style="margin-top:10px">Start from a list you already keep \u2014 one press ticks the whole list in:</div>'
                    + '<div class="psr-people-tools"><button type="button" class="psr-btn" data-psr-scope-fill="mystocks"' + (st.unsubscribed_all ? ' disabled' : '') + '>My Stocks</button><button type="button" class="psr-btn" data-psr-scope-fill="watchlist"' + (st.unsubscribed_all ? ' disabled' : '') + '>My Watchlist</button></div>';
                out += '<div class="psr-people-q"><input class="psr-input" type="search" data-psr-scope-q placeholder="Search tickers" value="' + escA(st.scopeQuery || '') + '" autocomplete="off" aria-label="Search tickers"></div>';
                var chosen = {};
                subsScopeOwnSet().forEach(function (t) { chosen[t] = true; });
                var q = (st.scopeQuery || '').trim().toLowerCase();
                var rowsHtml = '';
                S.list.forEach(function (tick) {
                    var show = !q || tick.toLowerCase().indexOf(q) !== -1;
                    rowsHtml += '<div class="psr-subrow" data-psr-scope-row' + (show ? '' : ' style="display:none"') + '><div class="psr-rowtext"><div class="psr-rowname">' + esc(tick) + '</div></div>'
                        + '<label class="psr-switch"><input type="checkbox" data-psr-scope-toggle="' + escA(tick) + '"' + (chosen[tick] ? ' checked' : '') + (st.unsubscribed_all ? ' disabled' : '') + '><span class="psr-slider"></span></label></div>';
                });
                out += '<div class="psr-people-list" data-psr-scope-list>' + rowsHtml + '</div>';
                var n = subsScopeOwnSet().length;
                out += '<div class="psr-sub" style="margin-top:8px">' + (n ? (n + (n === 1 ? ' stock' : ' stocks') + ' in your list.') : 'No stocks chosen yet \u2014 switch on the ones you want to hear about.') + '</div>';
            }
        }
        out += '<div class="psr-status" role="status">' + esc(st.scopeStatus) + '</div></div>';
        return out;
    }
    /* ---------- BIO (2026-12-06) ----------
       The member's bio: a short plain-text line about
       themselves, edited here in their own sheet and nowhere
       else. It lives in the one account record (the identity
       namespace) under the stamp discipline — every save stamps
       it fresh, so a bio cleared here clears everywhere and no
       older copy can bring it back. It is the one field of the
       record the member publishes: it appears on their member
       card on the board, beside their picture and name.
       Owner-only by construction: the sheet exists only signed
       in, the record is read only with the account's own
       session, and the mirror in this device's storage is wiped
       on sign-out with the rest. */
    var ID_LS = 'jbo-identity-v1';
    function psrBioLocal() {
        try {
            var d = JSON.parse(localStorage.getItem(ID_LS) || 'null');
            var b = (d && d.bio) || {};
            return {
                text: typeof b.text === 'string' ? b.text : '',
                t: typeof b.t === 'number' ? b.t : 0
            };
        } catch (e) { return { text: '', t: 0 }; }
    }
    /* psrBioWrite returns whether the device copy actually
       holds the payload afterwards (2026-12-07 escalation): the
       setItem was swallowed whole, so a refused write (storage
       full, storage denied) looked exactly like a saved bio —
       the sheet re-rendered from the same empty mirror and the
       sync cycle reconciled nothing, silently. Now the write is
       read back, the account cycle is flushed immediately (no
       600 ms debounce for a Save press), and a write that did
       not stick is reported to the caller so the editor can keep
       the member's words in front of them instead of dropping
       them. */
    function psrBioWrite(text) {
        var payload = { v: 1, bio: { text: text, t: Date.now() } };
        var raw = JSON.stringify(payload);
        try { localStorage.setItem(ID_LS, raw); } catch (e) {}
        var stuck = false;
        try { stuck = localStorage.getItem(ID_LS) === raw; } catch (e) {}
        if (window.__jboAccountSync) {
            if (window.__jboAccountSync.flush) window.__jboAccountSync.flush('identity');
            else window.__jboAccountSync.changed('identity');
        }
        try { document.dispatchEvent(new CustomEvent('jbo-profile', { detail: { source: 'sheet-bio' } })); } catch (e) {}
        return stuck;
    }
    /* psrBioCommitOnClose (REPRO-2, 2026-12-07): closing the
       sheet with the bio editor open commits the editor's
       current text through the Save press's own path. Johnny's
       sequence — type a bio, press the sheet's Done — used to
       lose the words whole: closeSheet reset the edit state
       with the draft uncommitted, no mirror write, no POST,
       and the sheet reopened on "No bio yet", on the pre-fix
       build and the fixed one alike. Done is the press a
       member naturally makes after typing; it must mean
       "keep this". Returns true when the edit state may be
       cleared (nothing new to commit, or the write stuck);
       returns false only when the device refused the write —
       the draft and the failure flag are then kept, so the
       next open presents the member's words with the failure
       line instead of dropping them. */
    function psrBioCommitOnClose() {
        if (!psrBioEdit) return true;
        var bin = scrim ? scrim.querySelector('[data-psr-bio-in]') : null;
        var bv = bin ? bin.value : (psrBioDraft || '');
        bv = bv.replace(/\s+$/g, '').slice(0, 160);
        if (bv === psrBioLocal().text) return true;
        if (psrBioWrite(bv)) return true;
        psrBioDraft = bv; psrBioFailed = true;
        return false;
    }
    var psrBioEdit = false;
    var psrBioDraft = null;
    var psrBioFailed = false;
    function psrBioHTML() {
        var b = psrBioLocal();
        var rows = '';
        if (psrBioEdit) {
            var draft = psrBioDraft !== null ? psrBioDraft : b.text;
            rows += '<div class="psr-bio-notes"><p>Only you can ' +
                'see your lists, saves, likes, and targets. Hearts ' +
                'around the site show counts, never names.</p>' +
                '<p>Shown on the message board with your picture ' +
                'and name \u2014 everything else in your profile ' +
                'stays private.</p></div>';
            rows += '<textarea class="psr-textarea" data-psr-bio-in ' +
                'maxlength="160" rows="3" aria-label="Your bio" ' +
                'placeholder="A line or two about you">' +
                esc(draft) + '</textarea>';
            rows += '<div class="psr-bio-count" data-psr-bio-count>' +
                draft.length + ' / 160</div>';
            if (psrBioFailed) {
                rows += '<div class="psr-status" role="alert">' +
                    'That didn\u2019t save on this device \u2014 your ' +
                    'words are still here. Try saving again.</div>';
            }
            rows += '<div class="psr-row"><button type="button" ' +
                'class="psr-mini" data-psr-bio-save>Save bio</button>' +
                '<button type="button" class="psr-mini" ' +
                'data-psr-bio-cancel>Cancel</button></div>';
        } else if (b.text) {
            /* The bio as hero (2026-12-08): the first paragraph in
               the large display serif, any later paragraph as a
               quieter signature line; the raw separator rides
               between the spans as a text node, so the hero's
               text content stays byte-identical to the saved bio. */
            var pm = b.text.match(/\n\s*\n/);
            if (pm) {
                rows += '<div class="psr-bio-hero">' +
                    '<span class="psr-bio-main psr-bio-text">' +
                    esc(b.text.slice(0, pm.index)) + '</span>' +
                    esc(pm[0]) +
                    '<span class="psr-bio-sig">' +
                    esc(b.text.slice(pm.index + pm[0].length)) +
                    '</span></div>';
            } else {
                rows += '<div class="psr-bio-hero">' +
                    '<span class="psr-bio-main psr-bio-text">' +
                    esc(b.text) + '</span></div>';
            }
        } else {
            rows += '<div class="psr-bio-hero"><span class="psr-hint">' +
                'No bio yet \u2014 a line or two about you.</span></div>';
        }
        /* The edit door lives in the header (Johnny, 2026-12-07):
           a little chip beside the word Bio, above the group
           line; the button that sat below the bio is gone. The
           chip carries the same data-psr-bio-edit hook, so the
           editor it opens (Save, Cancel, the close-commit) is
           the same one, unchanged. While the editor is open the
           chip is not rendered: Save and Cancel are the
           controls then. */
        var chip = psrBioEdit ? '' :
            '<button type="button" class="psr-editchip" ' +
            'data-psr-bio-edit aria-label="' +
            (b.text ? 'Edit bio' : 'Add a bio') + '">' +
            (b.text ? 'Edit' : 'Add') + '</button>';
        return '<section class="psr-groupcard psr-biocard">' +
            chip + '<div class="psr-sec">' + rows +
            '</div></section>';
    }

    function psrSubsHTML() {
        var st = subsState;
        var body = '';
        if (st.phase === 'idle' || st.phase === 'loading') {
            body = '<div class="psr-sec"><div class="psr-sub">Loading your alerts\u2026</div></div>';
        } else if (st.phase === 'signedout') {
            body = '<div class="psr-sec"><div class="psr-sub">Sign in and your subscriptions will appear here.</div></div>';
        } else if (st.phase === 'error') {
            body = '<div class="psr-sec"><div class="psr-sub">Your subscriptions could not be loaded. Check your connection and try again.</div><div style="margin-top:10px"><button type="button" class="psr-btn" data-psr-subs-retry>Try again</button></div></div>';
        } else if (st.phase === 'linked') {
            body = '<div class="psr-sec"><div class="psr-sub">This account\u2019s email belongs to a subscription that is managed from a footer link in its emails. Use the \u201cUpdate your subscriptions\u201d link in any alert email to manage it.</div></div>';
        } else if (st.phase === 'nosub') {
            body = '<div class="psr-sec"><div class="psr-sub">There is no subscription at <b>' + esc(st.email) + '</b> yet. Subscribe from the Bitcoin or Investing page and your alerts will show up here.</div></div>';
        } else if (st.phase === 'ready') {
            var form = '';
            if (st.formOpen) {
                form = '<div style="margin-top:8px"><input class="psr-input" type="email" data-psr-subs-email placeholder="New email address" autocomplete="email" value="' + esc(st.emailDraft) + '">'
                    + '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" class="psr-btn psr-btn-primary" data-psr-subs-send>Send the confirmation</button><button type="button" class="psr-btn" data-psr-subs-cancel>Cancel</button></div>'
                    + (st.emailErr ? '<div class="psr-status" role="alert">' + esc(st.emailErr) + '</div>' : '') + '</div>';
            }
            body = '<div class="psr-sec"><div class="psr-card-head"><span class="psr-card-title">Email</span><button type="button" class="psr-editchip" data-psr-subs-change>Change</button></div>'
                + form
                + (st.emailNote ? '<div class="psr-status">' + st.emailNote + '</div>' : '') + '</div>';
            var rows = '';
            SUBS_DEFS.forEach(function (d) {
                rows += '<div class="psr-subrow"><div class="psr-rowtext"><div class="psr-rowname">' + d.name + '</div><div class="psr-sub">' + d.desc + '</div></div>'
                    + '<label class="psr-switch"><input type="checkbox" data-psr-subs-toggle="' + d.key + '"' + (st.alerts && st.alerts[d.key] ? ' checked' : '') + (st.unsubscribed_all ? ' disabled' : '') + '><span class="psr-slider"></span></label></div>';
                if ((d.key === 'politicians' || d.key === 'insiders') && st.mutes) {
                    var mc = subsMutedCount(d.key);
                    rows += '<div class="psr-peoplebar"><button type="button" class="psr-editchip" data-psr-people-open="' + d.key + '">' + (st.peopleOpen === d.key ? 'Close the list' : 'Choose who you hear from') + '</button><span class="psr-sub">' + (mc ? (mc + ' muted') : 'Everyone on') + '</span></div>';
                    if (st.peopleOpen === d.key) rows += psrPeoplePanelHTML(d.key);
                }
                if (d.key === 'finance' && st.finScope) {
                    rows += '<div class="psr-peoplebar"><button type="button" class="psr-editchip" data-psr-scope-open>' + (st.scopeOpen ? 'Close the list' : 'Choose your stocks') + '</button><span class="psr-sub">' + esc(subsScopeLine()) + '</span></div>';
                    if (st.scopeOpen) rows += psrScopePanelHTML();
                }
            });
            body += '<div class="psr-sec">' + rows + '<div class="psr-status" role="status">' + esc(st.status) + '</div></div>';
            if (st.unsubscribed_all) {
                body += '<div class="psr-sec"><div class="psr-sub">You are unsubscribed from everything. Turn any alert back on above and emails resume.</div></div>';
            } else if (st.confirmOpen) {
                body += '<div class="psr-sec"><div class="psr-sub">Unsubscribe from all four alerts? You\u2019ll stop receiving Bitcoin, Johnny\u2019s indicator, Politicians\u2019 trades, and Insiders\u2019 trades emails. You can subscribe again any time from the site.</div>'
                    + '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" class="psr-btn" data-psr-subs-unsubyes>Yes, unsubscribe</button><button type="button" class="psr-btn psr-btn-primary" data-psr-subs-unsubno>Keep my alerts</button></div></div>';
            } else {
                body += '<div class="psr-sec"><button type="button" class="psr-btn" data-psr-subs-unsub>Unsubscribe from everything</button></div>';
            }
        }
        return '<section class="psr-groupcard"><header class="psr-group-head"><h3 class="psr-group-name">Subscriptions</h3><p class="psr-group-line">' + esc(subsLine()) + '</p></header>' + body + '</section>';
    }

    /* ---------- render: the v2 composition from real state ---------- */
    function psrListHTML(items, kind) {
        if (!items.length) return '';
        return '<ul class="psr-list">' + items.map(function (it) {
            var key = kind === 'saved' ? it.key : ('live:' + it.id);
            return '<li><button type="button" class="psr-row" data-psr-open-card="' + escA(key) + '"' + (it.slug ? ' data-psr-slug="' + escA(it.slug) + '"' : '') + '><span>' + esc(it.t) + '</span>'
                + (it.chip ? '<span class="psr-chip">' + esc(it.chip) + '</span>' : '') + '<span class="psr-chev" aria-hidden="true">›</span></button></li>';
        }).join('') + '</ul>';
    }
    /* A saved-row press that cannot land anywhere says so in
       place, under the list it was pressed in — the sheet never
       just closes on a row (Johnny, 2026-12-06 00:39). */
    var psrCardNote = null; // { kind: 'saved'|'mine', text }
    function psrCardNoteHTML(kind) {
        if (!psrCardNote || psrCardNote.kind !== kind) return '';
        return '<div class="psr-status" role="alert">' + esc(psrCardNote.text) + '</div>';
    }
    /* ---------- repaint protection: a repaint never eats typing ----------
       (2026-12-07, the bio-editor freeze). renderPsr rebuilds the
       sheet's groups from state strings, and before this fix EVERY
       repaint replaced the focused field's node wholesale — a sync
       apply landing while the member types in the bio editor
       destroyed the textarea node; the draft survived in
       psrBioDraft but focus died with the node and every later
       keystroke was lost (the freeze the member-card-note gate
       caught at varying lengths). Two mechanisms at the one
       destructive point:
       1. Panel reconciliation: a panel whose canonical form (live
          field values written in; the price / verdict paint spans
          blanked — the post-render paints refill them) equals the
          freshly rendered panel keeps its live nodes. A repaint
          that changes nothing on a panel cannot disturb the
          typing inside it: a sync repaint never replaces the bio
          editor's nodes while the editor stands as rendered.
       2. Live-field carry: when a panel genuinely changes, the
          focused field's value, focus and caret are carried to
          its counterpart inside the same synchronous repaint, so
          no keystroke can fall between the old node and the new.
       The carry is keyed on the field itself, so it covers every
       editor the sheet holds — the cost-basis editor and its lots
       (whose fields are harvested only at a press), the targets
       editors, the health fields (committed on change), the add
       boxes and the searches — not only the bio editor that was
       caught. */
    var psrLiveField = null;
    function psrFieldKey(el) {
        var sel = el.tagName.toLowerCase(), n = 0;
        for (var i = 0; i < el.attributes.length; i++) {
            var a = el.attributes[i];
            if (a.name.indexOf('data-psr') === 0) {
                sel += '[' + a.name + '="' + a.value.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]';
                n++;
            }
        }
        if (n) return sel;
        return el.id ? '#' + el.id : null;
    }
    function psrCaptureLiveField(groups) {
        psrLiveField = null;
        var ae = document.activeElement;
        if (!ae || !groups.contains(ae)) return;
        var tag = ae.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
        if (tag === 'INPUT' && (ae.type === 'checkbox' || ae.type === 'radio')) return;
        var sel = psrFieldKey(ae);
        if (!sel) return;
        var all = groups.querySelectorAll(sel), idx = -1;
        for (var i = 0; i < all.length; i++) if (all[i] === ae) idx = i;
        if (idx < 0) return;
        var cap = { sel: sel, idx: idx, el: ae, value: ae.value };
        try { cap.s = ae.selectionStart; cap.e = ae.selectionEnd; } catch (e) {}
        psrLiveField = cap;
    }
    function psrRestoreLiveField() {
        var cap = psrLiveField; psrLiveField = null;
        if (!cap || !scrim) return;
        if (document.activeElement === cap.el && scrim.contains(cap.el)) return;
        var groups = scrim.querySelector('[data-psr-groups]');
        if (!groups) return;
        var all = groups.querySelectorAll(cap.sel);
        var n = all[cap.idx] || all[0];
        if (!n) return;
        if (n.value !== cap.value) n.value = cap.value;
        n.focus();
        if (cap.s != null) { try { n.setSelectionRange(cap.s, cap.e); } catch (e) {} }
    }
    function psrCanonPanel(node) {
        var c = node.cloneNode(true);
        var lf = node.querySelectorAll('input, textarea, select');
        var cf = c.querySelectorAll('input, textarea, select');
        for (var i = 0; i < lf.length && i < cf.length; i++) {
            var L = lf[i], C = cf[i];
            if (L.tagName === 'TEXTAREA') C.textContent = L.value;
            else if (L.tagName === 'SELECT') {
                for (var j = 0; j < C.options.length; j++) {
                    if (j === L.selectedIndex) C.options[j].setAttribute('selected', '');
                    else C.options[j].removeAttribute('selected');
                }
            } else if (L.type === 'checkbox' || L.type === 'radio') {
                if (L.checked) C.setAttribute('checked', ''); else C.removeAttribute('checked');
            } else if (L.value) C.setAttribute('value', L.value);
            else C.removeAttribute('value');
        }
        var paints = c.querySelectorAll('[data-psr-cost-live], [data-psr-cost-pnl], [data-psr-watch-chg], [data-psr-fact-finance]');
        for (var k = 0; k < paints.length; k++) {
            paints[k].textContent = '';
            if (paints[k].hasAttribute('data-psr-cost-pnl') || paints[k].hasAttribute('data-psr-watch-chg')) paints[k].className = 'psr-cost-pnl';
        }
        var rows = c.querySelectorAll('[data-psr-person-row], [data-psr-scope-row]');
        for (var r = 0; r < rows.length; r++) rows[r].removeAttribute('style');
        c.removeAttribute('hidden');
        return c.outerHTML;
    }
    function psrPanelKey(node) {
        var p = node.getAttribute && node.getAttribute('data-psr-catpanel');
        if (p) return 'cat:' + p;
        if (node.className && (' ' + node.className + ' ').indexOf(' psr-privnote ') >= 0) return 'privnote';
        return null;
    }
    function psrRepaintGroups(groups, h) {
        var holder = document.createElement('div');
        holder.innerHTML = h;
        var fresh = [], liveByKey = {}, ok = true, i;
        while (holder.firstChild) fresh.push(holder.removeChild(holder.firstChild));
        var liveKids = groups.children;
        for (i = 0; i < liveKids.length; i++) {
            var lk = psrPanelKey(liveKids[i]);
            if (!lk || liveByKey[lk]) { ok = false; break; }
            liveByKey[lk] = liveKids[i];
        }
        if (ok) {
            var seen = {};
            for (i = 0; i < fresh.length; i++) {
                var fk = psrPanelKey(fresh[i]);
                if (!fk || seen[fk] || !liveByKey[fk]) { ok = false; break; }
                seen[fk] = true;
            }
            if (ok && fresh.length !== liveKids.length) ok = false;
        }
        if (!ok) { groups.innerHTML = h; return; }
        for (i = 0; i < fresh.length; i++) {
            var live = liveByKey[psrPanelKey(fresh[i])];
            if (psrCanonPanel(live) === psrCanonPanel(fresh[i])) continue;
            groups.replaceChild(fresh[i], live);
        }
    }
    function renderPsr() {
        if (!scrim) return;
        resetIdentityState();
        var A = window.__jboAuth;
        var u = A ? A.user : null;
        var nm = profileName() || (u && u.name) || 'Your profile';
        var avaEl = scrim.querySelector('[data-psr-ava]');
        if (avaEl) avaEl.innerHTML = (u && u.avatar)
            ? '<img class="psr-ava" src="' + escA(u.avatar) + '" alt="">'
            : '<span class="psr-ava-fallback">' + esc((nm || 'Y').charAt(0)) + '</span>';
        var nameEl = scrim.querySelector('[data-psr-name]');
        if (nameEl) nameEl.textContent = nm;

        var prof = psrProfile();
        var tSet = psrTargetsSet(prof);
        var tLine = tSet ? ('About ' + fmtNum(psrKcal(prof)) + ' kcal a day') : 'No target set yet';
        var saved = psrSavedItems();
        var mine = psrMineItems();
        var watch = finVisible() ? finMirror().watch : [];
        var savedState = saved.length ? (saved.length + (saved.length === 1 ? ' recipe' : ' recipes')) : 'None yet';
        var grocN = psrGroceryToBuy();
        var grocState = grocN === null ? '' : (grocN === 0 ? 'Nothing to buy' : (grocN + (grocN === 1 ? ' thing to buy' : ' things to buy')));
        var mineState = mine.length ? (mine.length + (mine.length === 1 ? ' recipe' : ' recipes')) : 'None yet';
        var watchState = watch.length ? (watch.length + (watch.length === 1 ? ' stock' : ' stocks')) : 'None yet';
        /* The Cooking group fact: the section's own two live
           numbers — groceries still to buy, and the target
           where the record carries one — in the sheet's own
           words. A part that cannot be computed is left out;
           with neither, the line does not render. */
        var cookFactParts = [];
        if (grocState) cookFactParts.push(grocState);
        if (tSet) cookFactParts.push('Target: about ' + fmtNum(psrKcal(prof)) + ' kcal a day');
        var cookFact = cookFactParts.join(' \u00b7 ');

        var h = '';
        /* The privacy statement (Johnny's ruling, 2026-12-06;
           placement changed 2026-12-09): it no longer heads the
           sheet \u2014 it sits once, as a quiet disclaimer at the foot
           of the Dashboard beside Sign out (in the dashboard
           panel's markup below), so it tops no tab and is there
           when the owner is about to sign out. */
        /* Slice E (2026-12-09): the Dashboard is the sheet's
           home view — the verdict strip (verdict-line v2's
           settled form) leads it, and Sign out sits quietly at
           its bottom-left corner (moved from the Bio view as a
           consequence of the restructure: the Dec 8 ruling put
           it in the home view, and the home view is now the
           Dashboard; the draft-edge rule is unchanged — it keys
           off the sign-out action, not the view). */
        h += '<div data-psr-catpanel="dashboard">'
            + '<div class="psr-verdict" data-psr-verdict hidden></div>'
            + '<div class="psr-dash-foot"><button type="button" '
            + 'class="psr-signout" data-psr-signout>Sign out</button>'
            + '<p class="psr-privnote">Only you can see your lists, '
            + 'saves, likes, and targets. Hearts around the site show '
            + 'counts, never names.</p></div></div>';
        h += '<div data-psr-catpanel="bio">' + psrBioHTML() + '</div>';
        h += '<div data-psr-catpanel="qotd"><div class="psr-qotd" '
            + 'data-psr-qotd hidden></div></div>';
        h += '<div data-psr-catpanel="health">' + psrHealthHTML() + '</div>';
        /* The Cooking section's order (Johnny, 2026-12-07):
           Nutrition targets at the top, then Grocery List,
           Saved recipes, My recipes. */
        h += '<div data-psr-catpanel="cooking"><section class="psr-groupcard"><header class="psr-group-head"><h3 class="psr-group-name">Cooking</h3>' + (cookFact ? '<p class="psr-factline">' + esc(cookFact) + '</p>' : '') + '</header>'
            + '<div class="psr-sec"><div class="psr-card-head"><span class="psr-card-title">Nutrition targets</span><span class="psr-card-state">' + (tSet ? '' : esc(tLine)) + '</span>' + (tSet ? '<button type="button" class="psr-editchip" data-psr-toggle-editor>Edit targets</button>' : '') + '</div>'
            + (tSet
                ? '<div class="psr-sub">' + esc(psrBasis(prof)) + '</div>'
                    + '<div class="psr-sub">Target: about ' + fmtNum(psrKcal(prof)) + ' kcal a day</div>'
                : '<button type="button" class="psr-empty" data-psr-toggle-editor><span class="psr-plus">+</span><span><span class="psr-line">Set your nutrition targets</span><span class="psr-sub" style="display:block">Set your age, weight, height and activity once — every scorecard reads from it.</span></span></button>')
            + '<div class="psr-editor" data-psr-editor hidden></div>' + psrBindNoteHTML() + '</div>'
            + '<div class="psr-sec"><button type="button" class="psr-card-head" data-psr-collapse="grocery"><span class="psr-card-title">Grocery List</span><span class="psr-card-state">' + grocState + '</span><span class="psr-chev" data-psr-chev="grocery">' + (psrCollapsed.grocery ? '▸' : '▾') + '</span></button>'
            + '<div class="psr-body" data-psr-body="grocery"' + (psrCollapsed.grocery ? ' hidden' : '') + '>' + psrGrocBodyHTML() + '</div></div>'
            + '<div class="psr-sec"><button type="button" class="psr-card-head" data-psr-collapse="saved"><span class="psr-card-title">Saved recipes</span><span class="psr-card-state">' + savedState + '</span><span class="psr-chev" data-psr-chev="saved">' + (psrCollapsed.saved ? '▸' : '▾') + '</span></button>'
            + '<div class="psr-body" data-psr-body="saved"' + (psrCollapsed.saved ? ' hidden' : '') + '>'
            + (saved.length
                ? psrListHTML(saved, 'saved') + psrCardNoteHTML('saved') + '<button type="button" class="psr-empty" data-psr-door="deck"><span class="psr-plus">+</span><span><span class="psr-line">Save more recipes</span><span class="psr-sub" style="display:block">Browse the recipes and save the ones you love.</span></span></button>'
                : '<button type="button" class="psr-empty" data-psr-door="deck"><span class="psr-plus">+</span><span><span class="psr-line">No saved recipes yet</span><span class="psr-sub" style="display:block">Browse the recipes and save the ones you love — they will live here.</span></span></button>')
            + '</div></div>'
            + '<div class="psr-sec"><button type="button" class="psr-card-head" data-psr-collapse="mine"><span class="psr-card-title">My recipes</span><span class="psr-card-state">' + mineState + '</span><span class="psr-chev" data-psr-chev="mine">' + (psrCollapsed.mine ? '▸' : '▾') + '</span></button>'
            + '<div class="psr-body" data-psr-body="mine"' + (psrCollapsed.mine ? ' hidden' : '') + '>'
            + (mine.length
                ? psrListHTML(mine, 'mine') + psrCardNoteHTML('mine') + '<button type="button" class="psr-empty" data-psr-door="submit"><span class="psr-plus">+</span><span><span class="psr-line">Submit a recipe</span><span class="psr-sub" style="display:block">Watch its card get built — it will live here.</span></span></button>'
                : '<button type="button" class="psr-empty" data-psr-door="submit"><span class="psr-plus">+</span><span><span class="psr-line">Submit a recipe</span><span class="psr-sub" style="display:block">Submit a recipe and watch its card get built — it will live here.</span></span></button>')
            + '</div></div></section></div>';
        h += '<div data-psr-catpanel="finance"><section class="psr-groupcard"><header class="psr-group-head"><h3 class="psr-group-name">Finance</h3><p class="psr-factline" data-psr-fact-finance></p></header>'
            + '<div class="psr-sec"><button type="button" class="psr-card-head" data-psr-collapse="watch"><span class="psr-card-title">Watch list</span><span class="psr-card-state">' + watchState + '</span><span class="psr-chev" data-psr-chev="watch">' + (psrCollapsed.watch ? '\u25b8' : '\u25be') + '</span></button>'
            + '<div class="psr-body" data-psr-body="watch"' + (psrCollapsed.watch ? ' hidden' : '') + '>'
            + (watch.length
                ? watch.map(function (t, i) { return '<div class="psr-cost-item' + (i === 0 ? ' psr-cost-item-first' : '') + '"><div class="psr-cost-rowline"><div class="psr-cost-main psr-watch-main"><span class="psr-cost-tick">' + esc(t) + '</span><span class="psr-cost-live" data-psr-cost-live="' + escA(t) + '"></span><span class="psr-cost-cost">Today</span><span class="psr-cost-pnl" data-psr-watch-chg="' + escA(t) + '"></span></div><button type="button" class="psr-untick" data-psr-untick="' + escA(t) + '" aria-label="Remove ' + escA(t) + '">×</button></div></div>'; }).join('')
                : '')
            + '<div class="psr-cost-addrow"><input class="psr-input" data-psr-tickin list="psrTickList" placeholder="Add a ticker — e.g. NVDA" aria-label="Add a ticker" autocomplete="off"><button type="button" class="psr-btn" data-psr-addtick>Add</button></div>'
            + '<datalist id="psrTickList">' + psrTickOptions() + '</datalist>'
            + '<p class="psr-addnote" data-psr-ticknote role="status">' + esc(psrTickNote) + '</p>'
            + '</div></div>'
            + psrCostHTML()
            + '</section></div>';
        h += '<div data-psr-catpanel="subs">' + psrSubsHTML() + '</div>';
        var groups = scrim.querySelector('[data-psr-groups]');
        if (groups) {
            psrCaptureLiveField(groups);
            /* The repaint below rebuilds the groups' panels —
               which would DESTROY the moved-in page editor node
               sitting in the editor slot. Park it back at its
               page home first; psrOpenEditor below moves it in
               again when the editor is open. If the page hid the
               node itself (its own close after a successful
               apply), the sheet honours that close: the editor
               stays closed and the section rests on its summary
               line (Johnny, 2026-12-05). */
            var edPre = document.getElementById('nutrition-profile');
            var slotPre = scrim.querySelector('[data-psr-editor]');
            if (edPre && slotPre && edPre.parentNode === slotPre && psrEdHome && psrEdHome.p) {
                if (psrEdHome.n && psrEdHome.n.parentNode === psrEdHome.p) psrEdHome.p.insertBefore(edPre, psrEdHome.n);
                else psrEdHome.p.appendChild(edPre);
                if (edPre.hidden) psrEditorOpen = false;
            }
            psrRepaintGroups(groups, h);
        }
        psrSetCat(psrCat);
        psrPaintPrices();
        psrPaintVerdict();
        psrBtcLoad();
        psrQotdLoad();
        psrRefreshQuotes();
        psrFeedMaybeLoad();
        if (subsState.phase === 'idle') subsLoad();
        if (psrEditorOpen) psrAttachEditor();
        psrRestoreLiveField();
    }

    /* ---------- Health: the exercise & lifestyle tracker ----------
       (2026-12-07, Johnny's request; his privacy ruling the same
       minute: a personal tool, private for anyone signed in.)
       Exercise is a Monday-first weekly plan that rotates week
       variants by calendar week (Boostcamp's rotation), its days
       printed with Rest as a first-class row (JEFIT's grid), and
       today's session logged in the leaders' table form — sets x
       reps, the weight editable in place, the lift's recent
       recorded weights on its row (Strong's and Hevy's "Previous"
       pattern; health-tracker/RESEARCH.md). Lifestyle is the
       Grocery List's mechanics on daily habits. Everything lives
       on the account record's health namespace (the sync engine
       above); this block is its only surface. */
    var HX_LS = 'jbo-health-tracker-v1';
    var HX_DAYS_S = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var psrHxView = null;     // variant id being viewed; null = the standing one
    var psrHxOpen = {};       // weekday idx -> day body open (today starts open)
    var psrHxEditDay = -1;    // weekday idx whose plan editor is open
    var psrHxDraft = null;    // {date, lifts:[...]} — today's unlogged working numbers
    var psrHxStash = {};      // variantId:idx -> a session set aside by a mode switch
    var psrHxSeq = 0;

    function psrHxNewId(pfx) { psrHxSeq += 1; return pfx + Date.now().toString(36) + psrHxSeq.toString(36); }
    function psrHxKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    function psrHxParse(k) { var p = String(k || '').split('-'); if (p.length !== 3) return null; var d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d.getTime()) ? null : d; }
    function psrHxMonday(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
    function psrHxTodayIdx() { return (new Date().getDay() + 6) % 7; }
    function psrHxShape(d) {
        d = (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
        return {
            v: 1,
            u: (typeof d.u === 'number' && isFinite(d.u)) ? d.u : 0,
            unit: d.unit === 'kg' ? 'kg' : 'lb',
            weeks: Array.isArray(d.weeks) ? d.weeks : [],
            standingId: typeof d.standingId === 'string' ? d.standingId : '',
            standingMonday: typeof d.standingMonday === 'string' ? d.standingMonday : '',
            log: (d.log && typeof d.log === 'object' && !Array.isArray(d.log)) ? d.log : {},
            habits: Array.isArray(d.habits) ? d.habits : [],
            supplements: Array.isArray(d.supplements) ? d.supplements : [],
            facts: (d.facts && typeof d.facts === 'object' && !Array.isArray(d.facts)) ? d.facts : null,
            days: (d.days && typeof d.days === 'object' && !Array.isArray(d.days)) ? d.days : {},
        };
    }
    function psrHxState() {
        if (!profileLocalVisible()) return psrHxShape(null);
        return psrHxShape(lsGet(HX_LS));
    }
    /* The working copy: a record with no rotation yet reads as
       one empty Week A — a display default only; the account
       holds nothing until the member's first edit saves it. */
    function psrHxWorking() {
        var p = psrHxState();
        if (!p.weeks.length) {
            var id = psrHxNewId('w');
            p.weeks = [{ id: id, name: 'Week A', days: [null, null, null, null, null, null, null] }];
            p.standingId = id;
            p.standingMonday = psrHxKey(psrHxMonday(new Date()));
        }
        return p;
    }
    /* The standing variant for a date: the anchored variant,
       advanced one step per whole calendar week between the
       anchor Monday and the date's Monday, around the cycle. */
    function psrHxStandingIdx(p, date) {
        var n = p.weeks.length;
        if (!n) return -1;
        var idx = 0, i;
        for (i = 0; i < n; i++) if (p.weeks[i].id === p.standingId) { idx = i; break; }
        var a = psrHxParse(p.standingMonday) || psrHxMonday(date);
        var w = Math.round((psrHxMonday(date) - a) / 604800000);
        return ((idx + w) % n + n) % n;
    }
    function psrHxSave(p) {
        p.u = Date.now();
        var now = new Date();
        var c35 = psrHxKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 35));
        var c70 = psrHxKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 70));
        p.habits.forEach(function (h) { h.ticks = h.ticks.filter(function (t) { return t >= c35; }); });
        Object.keys(p.log).forEach(function (k) { if (k < c70) delete p.log[k]; });
        var c56 = psrHxKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 55));
        Object.keys(p.days || {}).forEach(function (k) { if (k < c56) delete p.days[k]; });
        lsSet(HX_LS, p);
        var S = window.__jboAccountSync;
        if (S && S.flush) S.flush('health');
        /* Usage Slice 2 (2026-12-10): every tracker write
           funnels through this one save (psrHxMutate), so one
           count here is one saved tracker entry — a habit tick,
           a logged day, a plan edit. */
        if (window.jboUsage) window.jboUsage('health_tracker_used');
    }
    /* Every write goes through here: the rotation is re-anchored
       on the variant standing today, so no edit — to a habit, a
       day, or the rotation itself — can move which week stands. */
    function psrHxMutate(fn) {
        var p = psrHxWorking();
        var sIdx = psrHxStandingIdx(p, new Date());
        var sId = sIdx >= 0 ? p.weeks[sIdx].id : null;
        fn(p);
        if (!p.weeks.length) {
            var id = psrHxNewId('w');
            p.weeks = [{ id: id, name: 'Week A', days: [null, null, null, null, null, null, null] }];
            sId = id;
        }
        var ni = -1, i;
        for (i = 0; i < p.weeks.length; i++) if (p.weeks[i].id === sId) ni = i;
        if (ni < 0) ni = Math.min(Math.max(sIdx, 0), p.weeks.length - 1);
        p.standingId = p.weeks[ni].id;
        p.standingMonday = psrHxKey(psrHxMonday(new Date()));
        psrHxSave(p);
        return p;
    }
    function psrHxCloneLifts(lifts) {
        return (lifts || []).map(function (l) { return { id: l.id, name: l.name, sets: l.sets, reps: l.reps, weight: l.weight }; });
    }
    function psrHxSetWeight(p, liftId, w) {
        p.weeks.forEach(function (wk) {
            wk.days.forEach(function (d) {
                if (d && d.rest !== true && d.lifts) d.lifts.forEach(function (l) { if (l.id === liftId) l.weight = w; });
            });
        });
    }
    /* A logged session's weights become the plan's standing
       weights for those lifts, in every week that carries them:
       the plan's number for a lift is its last recorded one. */
    function psrHxFollowWeights(p, lifts) {
        lifts.forEach(function (l) { psrHxSetWeight(p, l.id, l.weight); });
    }
    /* A lift's recent recorded weights, oldest first, up to the
       last three sessions — the progression trail, no chart. */
    function psrHxRecent(p, liftId, skipDate) {
        var dates = Object.keys(p.log).sort(), out = [], i, j;
        for (i = dates.length - 1; i >= 0 && out.length < 3; i--) {
            if (dates[i] === skipDate) continue;
            var lifts = (p.log[dates[i]] || {}).lifts || [];
            for (j = 0; j < lifts.length; j++) if (lifts[j].id === liftId) { out.push(lifts[j].weight); break; }
        }
        return out.reverse();
    }
    /* A weekday's record: its last four occurrences, oldest
       first, filled where the log holds that date. */
    function psrHxDots(p, wIdx) {
        var today = new Date(), back = (psrHxTodayIdx() - wIdx + 7) % 7, out = [], i, d;
        for (i = 3; i >= 0; i--) {
            d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back - i * 7);
            out.push(!!p.log[psrHxKey(d)]);
        }
        return out;
    }
    /* The header fact, computed at read time: today's session
       (when the standing plan has one — a Rest or no-plan day
       counts neither for nor against) plus the habits. */
    function psrHxFact(p) {
        var tk = psrHxKey(new Date()), sIdx = psrHxStandingIdx(p, new Date());
        var day = sIdx >= 0 ? p.weeks[sIdx].days[psrHxTodayIdx()] : null;
        var m = 0, n = 0;
        if (day && day.rest !== true) { m += 1; if (p.log[tk]) n += 1; }
        p.habits.forEach(function (h) { m += 1; if (h.ticks.indexOf(tk) !== -1) n += 1; });
        return { n: n, m: m };
    }
    function psrHxDraftGet(p) {
        var tk = psrHxKey(new Date());
        if (psrHxDraft && psrHxDraft.date === tk) return psrHxDraft;
        var sIdx = psrHxStandingIdx(p, new Date());
        var day = sIdx >= 0 ? p.weeks[sIdx].days[psrHxTodayIdx()] : null;
        var src = p.log[tk] ? p.log[tk].lifts : (day && day.rest !== true ? day.lifts : []);
        psrHxDraft = { date: tk, lifts: psrHxCloneLifts(src) };
        return psrHxDraft;
    }
    function psrHxViewedWeek(p) {
        if (psrHxView) {
            for (var i = 0; i < p.weeks.length; i++) if (p.weeks[i].id === psrHxView) return p.weeks[i];
        }
        return p.weeks[psrHxStandingIdx(p, new Date())];
    }
    function psrHxNum(w) { return (typeof w === 'number' && isFinite(w)) ? String(w) : '0'; }
    function psrHxDotsHTML(dots) {
        return '<span class="psr-hx-dots" aria-hidden="true">' + dots.map(function (on) {
            return '<span class="psr-hx-dot' + (on ? ' psr-hx-dot-on' : '') + '"></span>';
        }).join('') + '</span>';
    }
    function psrHxRecentHTML(p, liftId, skipDate) {
        var r = psrHxRecent(p, liftId, skipDate);
        if (!r.length) return '';
        return '<div class="psr-hx-recent">Recent: ' + r.map(function (w) { return esc(psrHxNum(w)); }).join(' \u00b7 ') + '</div>';
    }
    function psrHxNumInputs(kind, lift, unit) {
        var a = kind === 't' ? 'data-psr-hx-tfield' : 'data-psr-hx-efield';
        var b = kind === 't' ? 'data-psr-hx-tlift' : 'data-psr-hx-elift';
        return '<input class="psr-hx-num" type="number" inputmode="numeric" min="0" step="1" value="' + lift.sets + '" ' + a + '="sets" ' + b + '="' + escA(lift.id) + '" aria-label="Sets">'
            + '<span class="psr-hx-xsign">\u00d7</span>'
            + '<input class="psr-hx-num" type="number" inputmode="numeric" min="0" step="1" value="' + lift.reps + '" ' + a + '="reps" ' + b + '="' + escA(lift.id) + '" aria-label="Reps">'
            + '<span class="psr-hx-xsign">\u00b7</span>'
            + '<input class="psr-hx-num psr-hx-num-w" type="number" inputmode="decimal" min="0" step="any" value="' + escA(psrHxNum(lift.weight)) + '" ' + a + '="weight" ' + b + '="' + escA(lift.id) + '" aria-label="Weight">'
            + '<span class="psr-hx-unitlab">' + unit + '</span>';
    }
    function psrHxTodayLiftHTML(p, l) {
        return '<div class="psr-hx-lift"><div class="psr-hx-liftname">' + esc(l.name) + '</div>'
            + psrHxRecentHTML(p, l.id, psrHxKey(new Date()))
            + '<div class="psr-hx-nums">' + psrHxNumInputs('t', l, p.unit) + '</div></div>';
    }
    function psrHxPlanLiftHTML(p, l) {
        return '<div class="psr-hx-lift"><div class="psr-hx-liftname">' + esc(l.name) + '</div>'
            + '<div class="psr-line">' + l.sets + ' \u00d7 ' + l.reps + ' \u00b7 ' + esc(psrHxNum(l.weight)) + ' ' + p.unit + '</div>'
            + psrHxRecentHTML(p, l.id, null) + '</div>';
    }
    function psrHxEditLiftHTML(p, l) {
        return '<div class="psr-hx-lift">'
            + '<div class="psr-hx-nums"><input class="psr-hx-namein" type="text" value="' + escA(l.name) + '" data-psr-hx-efield="name" data-psr-hx-elift="' + escA(l.id) + '" aria-label="Lift name">'
            + '<button type="button" class="psr-hx-rm" data-psr-hx-liftrm="' + escA(l.id) + '" aria-label="Remove ' + escA(l.name) + '">\u00d7</button></div>'
            + '<div class="psr-hx-nums">' + psrHxNumInputs('e', l, p.unit) + '</div></div>';
    }
    function psrHxEditBtnHTML(wIdx) {
        return '<div class="psr-hx-editrow"><button type="button" class="psr-btn" data-psr-hx-edit="' + wIdx + '">Edit plan</button></div>';
    }
    function psrHxEditorHTML(p, wk, wIdx) {
        var day = wk.days[wIdx];
        var mode = !day ? 'none' : (day.rest === true ? 'rest' : 'session');
        var h = '<div class="psr-seg" role="group" aria-label="Day kind">'
            + [['session', 'Session'], ['rest', 'Rest'], ['none', 'No plan']].map(function (m) {
                return '<button type="button" data-psr-hx-daymode="' + m[0] + '" aria-pressed="' + (mode === m[0] ? 'true' : 'false') + '">' + m[1] + '</button>';
            }).join('') + '</div>';
        if (mode === 'session') {
            h += '<div class="psr-hx-nums"><input class="psr-hx-namein" type="text" value="' + escA(day.name || '') + '" data-psr-hx-dayname placeholder="Session name \u2014 e.g. Upper A" aria-label="Session name"></div>';
            h += (day.lifts || []).map(function (l) { return psrHxEditLiftHTML(p, l); }).join('');
            if ((day.lifts || []).length < 24) h += '<div class="psr-hx-nums"><input class="psr-hx-namein" type="text" value="" data-psr-hx-liftname placeholder="Add a lift \u2014 e.g. Bench press" aria-label="New lift name"><button type="button" class="psr-btn" data-psr-hx-liftadd>Add</button></div>';
        } else if (mode === 'rest') {
            h += '<p class="psr-hx-plain">A rest day: in the plan on purpose, and it takes no tick.</p>';
        } else {
            h += '<p class="psr-hx-plain">Nothing planned for this day.</p>';
        }
        h += '<div class="psr-hx-editrow"><button type="button" class="psr-btn" data-psr-hx-editdone>Done editing</button></div>';
        return h;
    }
    function psrHxDayBodyHTML(p, wk, wIdx, isStanding) {
        var day = wk.days[wIdx];
        var isToday = isStanding && wIdx === psrHxTodayIdx();
        if (psrHxEditDay === wIdx) return psrHxEditorHTML(p, wk, wIdx);
        if (!day) return '<p class="psr-hx-plain">No plan for this day.</p>' + psrHxEditBtnHTML(wIdx);
        if (day.rest === true) return '<p class="psr-hx-plain">Rest day.</p>' + psrHxEditBtnHTML(wIdx);
        var h = '';
        if (isToday) {
            var draft = psrHxDraftGet(p);
            var tk = psrHxKey(new Date());
            var logged = !!p.log[tk];
            if (draft.lifts.length) h += draft.lifts.map(function (l) { return psrHxTodayLiftHTML(p, l); }).join('');
            else h += '<p class="psr-hx-plain">No lifts in today\u2019s session yet.</p>';
            h += '<div class="psr-hx-donerow"><button type="button" class="psr-hx-tick" data-psr-hx-tick aria-pressed="' + (logged ? 'true' : 'false') + '" aria-label="Mark today\u2019s session done">' + (logged ? '\u2713' : '') + '</button>'
                + '<div><div class="psr-hx-donetext">' + (logged ? 'Done' : 'Mark done') + '</div>'
                + '<div class="psr-hx-donesub">' + (logged ? 'Logged for today \u2014 tap the tick to undo.' : 'Logs today\u2019s weight for each lift.') + '</div></div></div>';
            h += psrHxEditBtnHTML(wIdx);
        } else {
            if (day.lifts && day.lifts.length) h += day.lifts.map(function (l) { return psrHxPlanLiftHTML(p, l); }).join('');
            else h += '<p class="psr-hx-plain">No lifts yet.</p>';
            h += psrHxEditBtnHTML(wIdx);
        }
        return h;
    }
    function psrHxDayHTML(p, wk, wIdx, isStanding) {
        var day = wk.days[wIdx];
        var isToday = isStanding && wIdx === psrHxTodayIdx();
        var label = !day ? 'No plan' : (day.rest === true ? 'Rest' : (day.name || 'Session'));
        var open = psrHxEditDay === wIdx || (wIdx in psrHxOpen ? !!psrHxOpen[wIdx] : isToday);
        var h = '<div class="psr-hx-day"><button type="button" class="psr-hx-dayhead" data-psr-hx-day="' + wIdx + '" aria-expanded="' + (open ? 'true' : 'false') + '">'
            + '<span class="psr-hx-dayname">' + HX_DAYS_S[wIdx] + '</span>'
            + '<span class="psr-hx-sess' + (isToday ? ' psr-hx-sess-today' : '') + '">' + esc(label) + (isToday ? ' \u00b7 today' : '') + '</span>'
            + psrHxDotsHTML(psrHxDots(p, wIdx))
            + '<span class="psr-chev">' + (open ? '\u25be' : '\u25b8') + '</span></button>';
        if (open) h += '<div class="psr-hx-body">' + psrHxDayBodyHTML(p, wk, wIdx, isStanding) + '</div>';
        return h + '</div>';
    }
    function psrHxExerciseHTML(p) {
        var sIdx = psrHxStandingIdx(p, new Date());
        var standing = p.weeks[sIdx];
        var wk = psrHxViewedWeek(p);
        var viewIdx = p.weeks.indexOf(wk);
        var h = '<div class="psr-sec"><div class="psr-card-head"><span class="psr-card-title">Exercise</span><span class="psr-card-state">' + esc(standing.name) + ' stands</span></div>';
        h += '<div class="psr-hx-varrow"><span class="psr-seg" role="group" aria-label="Weeks in the rotation">'
            + p.weeks.map(function (w, i) {
                return '<button type="button" data-psr-hx-view="' + escA(w.id) + '" aria-pressed="' + (i === viewIdx ? 'true' : 'false') + '">' + esc(w.name) + '</button>';
            }).join('')
            + (p.weeks.length < 12 ? '<button type="button" data-psr-hx-addweek aria-label="Add a week to the rotation">+</button>' : '') + '</span>'
            + '<span class="psr-seg psr-hx-unit" role="group" aria-label="Weight unit">'
            + ['lb', 'kg'].map(function (u) { return '<button type="button" data-psr-hx-unit="' + u + '" aria-pressed="' + (p.unit === u ? 'true' : 'false') + '">' + u + '</button>'; }).join('') + '</span></div>';
        if (viewIdx !== sIdx) h += '<p class="psr-hx-plain" style="margin-top:6px">Viewing ' + esc(wk.name) + ' \u2014 ' + esc(standing.name) + ' is this week\u2019s.</p>';
        for (var d = 0; d < 7; d++) h += psrHxDayHTML(p, wk, d, viewIdx === sIdx);
        if (p.weeks.length > 1) h += '<div class="psr-hx-editrow"><button type="button" class="psr-btn" data-psr-hx-delweek>Remove ' + esc(wk.name) + ' from the rotation</button></div>';
        return h + '</div>';
    }
    function psrHxHabitHTML(p, hb) {
        var today = new Date(), out = [], i, d;
        for (i = 6; i >= 0; i--) {
            d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
            out.push(hb.ticks.indexOf(psrHxKey(d)) !== -1);
        }
        var on = hb.ticks.indexOf(psrHxKey(today)) !== -1;
        return '<div class="psr-hx-habit"><button type="button" class="psr-hx-tick" data-psr-hx-habit-tick="' + escA(hb.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="Mark ' + escA(hb.name) + ' done today">' + (on ? '\u2713' : '') + '</button>'
            + '<span class="psr-hx-habitname">' + esc(hb.name) + '</span>'
            + psrHxDotsHTML(out)
            + '<button type="button" class="psr-hx-rm" data-psr-hx-habit-rm="' + escA(hb.id) + '" aria-label="Remove ' + escA(hb.name) + '">\u00d7</button></div>';
    }
    function psrHxLifestyleHTML(p) {
        var tk = psrHxKey(new Date()), done = 0;
        p.habits.forEach(function (h) { if (h.ticks.indexOf(tk) !== -1) done += 1; });
        var h = '<div class="psr-sec"><div class="psr-card-head"><span class="psr-card-title">Lifestyle</span><span class="psr-card-state">' + (p.habits.length ? (done + ' of ' + p.habits.length + ' today') : '') + '</span></div>';
        if (!p.habits.length) h += '<p class="psr-hx-plain" style="margin-top:6px">No habits yet \u2014 add the ones you keep daily.</p>';
        h += p.habits.map(function (hb) { return psrHxHabitHTML(p, hb); }).join('');
        if (p.habits.length < 60) h += '<div class="psr-cost-addrow"><input class="psr-input" data-psr-hx-habit-in placeholder="Add a habit \u2014 e.g. Sauna" aria-label="Add a habit" autocomplete="off"><button type="button" class="psr-btn" data-psr-hx-habit-add>Add</button></div>';
        return h + '</div>';
    }

    /* ================================================================
       The health Shortcut feed (2026-12-10): a member's iPhone
       Shortcut sends a small daily summary to their account on
       this site (POST /health/upload under a dedicated key — see
       the comments Worker's health-feed block), and the Health
       tab reads it here: the Sunlight section computes from its
       spans with the proven computation (SunlightC, the sunlight
       build's module inlined verbatim below), and its day
       records feed the same facts summarizer the export feeds,
       so the Health app rows and the committee review read the
       fresher of the two sources, block by block. The guided
       setup at the foot of the Health app section walks the
       member through making the key, building the Shortcut, and
       setting the daily automation — and its test step watches
       for the first real upload and says so, with the numbers.
       ================================================================ */

    /* ---------- the sunlight computation, verbatim ----------
       build/sunlight.js from the sunlight build, inlined: the
       same pure functions the mock rendered and the harness
       checks (68/68), so the live reading and the checked
       reading are one computation. */
var SunlightC = (function () {
    'use strict';

    var TZ = 'America/New_York';
    var LAT = 35.7796, LNG = -78.6382; /* Raleigh, NC (longitude east-positive) */
    var ANCHOR_DOSE = 10;              /* minutes that count as an anchor */
    var FIXED_WAKE_MIN = 6 * 60 + 30;  /* the fixed fallback window opens 6:30 am */

    /* ---------- timezone: wall clock <-> instant, via Intl ---------- */
    var dtf = new Intl.DateTimeFormat('en-US', {
        timeZone: TZ, hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    function parts(ms) {
        var o = {};
        dtf.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
        return {
            y: +o.year, mo: +o.month, d: +o.day,
            h: +o.hour % 24, mi: +o.minute, s: +o.second
        };
    }
    function offsetMs(ms) {
        var p = parts(ms);
        return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
    }
    /* A wall time in TZ -> its instant. Two passes settle the
       offset; on the fall-back morning an ambiguous wall time
       resolves to its first occurrence. */
    function localMs(y, mo, d, h, mi) {
        var guess = Date.UTC(y, mo - 1, d, h || 0, mi || 0, 0);
        var ms = guess - offsetMs(guess);
        return guess - offsetMs(ms);
    }
    function localMinMs(dateKey, minOfDay) {
        var a = dateKey.split('-').map(Number);
        return localMs(a[0], a[1], a[2], Math.floor(minOfDay / 60), minOfDay % 60);
    }
    function dateKeyOf(ms) {
        var p = parts(ms);
        return p.y + '-' + ('0' + p.mo).slice(-2) + '-' + ('0' + p.d).slice(-2);
    }
    function minutesOfDay(ms) {
        var p = parts(ms);
        return p.h * 60 + p.mi + p.s / 60;
    }

    /* ---------- sunset: the NOAA solar calculator ----------
       Fractional-year series for the equation of time and the
       sun's declination; hour angle at the 90.833° zenith.
       Checked against sunrise-sunset.org for Raleigh on five
       dates in the fixture week: a steady +72 seconds, inside
       the harness's 90-second bound. */
    function sunsetMs(y, mo, d) {
        var n = Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(y, 0, 0)) / 86400000);
        var g = 2 * Math.PI / 365 * (n - 1);
        var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
            - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
        var decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
            - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
            - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
        var lat = LAT * Math.PI / 180;
        var cosHa = Math.cos(90.833 * Math.PI / 180) / (Math.cos(lat) * Math.cos(decl))
            - Math.tan(lat) * Math.tan(decl);
        var ha = Math.acos(cosHa) * 180 / Math.PI;
        var utcMin = 720 - 4 * LNG + 4 * ha - eq;
        return Date.UTC(y, mo - 1, d) + utcMin * 60000;
    }

    /* ---------- the usual sleep: median start across the record ---------- */
    function typicalSleepMin(sleep) {
        var starts = (sleep || []).map(function (s) { return minutesOfDay(s.start); })
            .filter(function (m) { return m >= 17 * 60 || m < 4 * 60; })
            .map(function (m) { return m < 4 * 60 ? m + 1440 : m; })
            .sort(function (a, b) { return a - b; });
        if (!starts.length) return null;
        return starts[Math.floor(starts.length / 2)] % 1440;
    }

    function overlapMin(a0, a1, b0, b1) {
        var s = Math.max(a0, b0), e = Math.min(a1, b1);
        return e > s ? (e - s) / 60000 : 0;
    }

    /* ---------- one day ----------
       input: { dateKey, samples: [{start, end}] (instants, ms),
                sleep: [{start, end}], activity: [ms], typicalSleepMin } */
    function computeDay(input) {
        var a = input.dateKey.split('-').map(Number);
        var y = a[0], mo = a[1], d = a[2];
        var day0 = localMs(y, mo, d, 0, 0);
        var day1 = localMs(y, mo, d + 1, 0, 0);
        var clipped = [];
        (input.samples || []).forEach(function (s) {
            var lo = Math.max(s.start, day0), hi = Math.min(s.end, day1);
            if (hi > lo) clipped.push([lo, hi]);
        });
        var total = clipped.reduce(function (t, c) { return t + (c[1] - c[0]) / 60000; }, 0);
        var base = { dateKey: input.dateKey, daySpanHours: (day1 - day0) / 3600000 };
        if (!(total > 0)) {
            base.status = 'no-reading';
            return base;
        }
        /* waking: the night's sleep first (two hours or more,
           ending this morning; the latest such end is when he
           got up), then the day's first movement, then 6:30. */
        var wakeMs = null, wakeSource = null;
        var ends = (input.sleep || []).filter(function (s) {
            return dateKeyOf(s.end) === input.dateKey
                && minutesOfDay(s.end) < 720
                && (s.end - s.start) >= 120 * 60000;
        }).map(function (s) { return s.end; });
        if (ends.length) {
            wakeMs = Math.max.apply(null, ends);
            wakeSource = 'sleep';
        } else {
            var acts = (input.activity || []).filter(function (t) { return t >= day0 && t < day1; })
                .sort(function (x, z) { return x - z; });
            if (acts.length) {
                wakeMs = acts[0];
                wakeSource = 'activity';
            } else {
                wakeMs = localMinMs(input.dateKey, FIXED_WAKE_MIN);
                wakeSource = 'fixed';
            }
        }
        var ss = sunsetMs(y, mo, d);
        var mid0 = localMs(y, mo, d, 11, 0), mid1 = localMs(y, mo, d, 14, 0);
        function band(b0, b1) {
            return clipped.reduce(function (t, c) { return t + overlapMin(c[0], c[1], b0, b1); }, 0);
        }
        var out = {
            dateKey: input.dateKey, status: 'ok',
            daySpanHours: base.daySpanHours,
            total: total,
            anchor: band(wakeMs, wakeMs + 120 * 60000),
            midday: band(mid0, mid1),
            afternoon: band(mid1, ss),
            evening: band(ss, day1),
            late: null,
            wakeMs: wakeMs, wakeSource: wakeSource,
            sunsetMs: ss,
            typicalSleepMin: (input.typicalSleepMin == null ? null : input.typicalSleepMin)
        };
        if (out.typicalSleepMin != null) {
            out.late = band(localMinMs(input.dateKey, out.typicalSleepMin - 120),
                            localMinMs(input.dateKey, out.typicalSleepMin));
        }
        out.anchorHit = out.anchor >= ANCHOR_DOSE;
        return out;
    }

    /* ---------- a week of days -> the pattern ---------- */
    function computeWeek(dayInputs) {
        var days = dayInputs.map(computeDay);
        var w = { days: days, hits: 0, misses: 0, noReading: 0 };
        days.forEach(function (r) {
            if (r.status !== 'ok') w.noReading++;
            else if (r.anchorHit) w.hits++;
            else w.misses++;
        });
        return w;
    }

    /* ---------- plain-words formatting ---------- */
    function fmtMin(m) {
        var r = Math.round(m);
        if (r < 60) return r + (r === 1 ? ' minute' : ' minutes');
        var h = Math.floor(r / 60), rem = r % 60;
        return h + (h === 1 ? ' hour' : ' hours') + (rem ? ' ' + rem + (rem === 1 ? ' minute' : ' minutes') : '');
    }
    function dose(m) { return Math.round(m) > 0 ? fmtMin(m) : 'no daylight'; }
    function fmtClock(ms) {
        var p = parts(ms);
        var h12 = ((p.h + 11) % 12) + 1;
        return h12 + ':' + ('0' + p.mi).slice(-2) + (p.h < 12 ? ' am' : ' pm');
    }
    var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function dayLabel(dateKey) {
        var a = dateKey.split('-').map(Number);
        var dow = DOW[new Date(Date.UTC(a[0], a[1] - 1, a[2])).getUTCDay()];
        return dow + ' ' + a[2] + ' ' + MON[a[1] - 1];
    }

    /* ---------- the reading's sentences ----------
       The voice: the Health page's no-shame register. Minutes
       are stated; verdicts the data can't carry are not. A
       quiet band is information, never a failing grade. */
    function dayLines(r) {
        if (r.status !== 'ok') {
            return {
                lines: [],
                notes: ['No reading for today — the watch may not have been worn. A day with no reading is not a day with no light.']
            };
        }
        var lines = [];
        var anchor = 'Morning anchor — ' + fmtMin(r.anchor) + ' of daylight in the two hours after you woke';
        if (r.wakeSource === 'sleep') anchor += ' (up at ' + fmtClock(r.wakeMs) + ', from your sleep record).';
        else if (r.wakeSource === 'activity') anchor += ' (up at ' + fmtClock(r.wakeMs) + ', from your first movement — no sleep record for last night).';
        else anchor += ' (counted from 6:30 am — no sleep or movement record for today).';
        lines.push(anchor);
        lines.push('Daylight today — ' + fmtMin(r.total) + ' in all.');
        lines.push('Midday brought ' + dose(r.midday) + '; the afternoon brought ' + dose(r.afternoon) + '.');
        if (Math.round(r.evening) > 0) lines.push('After sunset — ' + fmtMin(r.evening) + ' of bright light.');
        if (r.late != null && Math.round(r.late) > 0) {
            lines.push(fmtMin(r.late) + ' fell inside the two hours before your usual sleep (about '
                + fmtClock(localMinMs(r.dateKey, r.typicalSleepMin)) + ') — light that late works against the wind-down.');
        }
        return {
            lines: lines,
            notes: ['The anchor is the day’s most important light — about 10 minutes on a bright morning, nearer 30 under cloud. The watch counts minutes in daylight and can’t see the cloud, so this reading counts the minutes and leaves the sky to you.']
        };
    }

    function weekLines(w) {
        var lines = ['Morning anchors on ' + w.hits + ' of the last ' + w.days.length + ' days.'];
        w.days.slice().reverse().forEach(function (r) {
            if (r.status !== 'ok') lines.push(dayLabel(r.dateKey) + ' — no reading');
            else lines.push(dayLabel(r.dateKey) + ' — anchor ' + fmtMin(r.anchor) + ' · ' + fmtMin(r.total) + ' of daylight');
        });
        var notes = [];
        if (w.noReading) notes.push('A day with no reading is not a day with no light — it only says the watch wasn’t there to see it.');
        notes.push('One limit, in plain words: the watch reads brightness, not ultraviolet. This reading judges the light your body clock runs on; vitamin D is a looser estimate, and it doesn’t pretend to make it.');
        return { lines: lines, notes: notes };
    }

    var SL = {
        TZ: TZ, LAT: LAT, LNG: LNG,
        parts: parts, localMs: localMs, localMinMs: localMinMs,
        dateKeyOf: dateKeyOf, minutesOfDay: minutesOfDay,
        sunsetMs: sunsetMs, typicalSleepMin: typicalSleepMin,
        computeDay: computeDay, computeWeek: computeWeek,
        fmtMin: fmtMin, fmtClock: fmtClock, dayLabel: dayLabel,
        dayLines: dayLines, weekLines: weekLines
    };
    return SL;
})();

    /* ---------- the feed: state, load, freshness ---------- */
    var FEED_LS = 'jbo-health-feed-v1';
    var GUIDE_LS = 'jbo-health-guide-v1';
    var FEED_UPLOAD_URL = 'https://comments.johnbryantoneal.workers.dev/health/upload';
    var psrFeed = null;         // the member's stored feed, or null
    var psrFeedUid = null;      // the account that feed belongs to
    var psrFeedStatus = null;   // the /health/status body
    var psrFeedBusy = false;
    var psrFeedStamp = 0;       // ms of the last successful load
    function psrAuthUser() {
        var A = window.__jboAuth;
        return (A && A.user) || null;
    }
    /* The feed on screen is always the signed-in member's own:
       the mirror is keyed by account, and a different account
       on this device sees nothing until its own load lands. */
    function psrFeedCurrent() {
        var u = psrAuthUser();
        if (!u) return null;
        if (psrFeedUid === u.id) return psrFeed;
        var m = lsGet(FEED_LS);
        if (m && m.uid === u.id) {
            psrFeed = m.feed || null;
            psrFeedUid = u.id;
            return psrFeed;
        }
        return null;
    }
    function psrFeedMaybeLoad(force) {
        var u = psrAuthUser();
        if (!u || psrFeedBusy) return;
        if (!force && psrFeedStamp &&
            Date.now() - psrFeedStamp < 60000) return;
        psrFeedBusy = true;
        var A = window.__jboAuth;
        Promise.all([
            A.call('/health/feed'),
            A.call('/health/status'),
        ]).then(function (rs) {
            psrFeedBusy = false;
            psrFeedStamp = Date.now();
            var statusChanged = false;
            if (rs[1].status === 200 && rs[1].body) {
                statusChanged = JSON.stringify(rs[1].body)
                    !== JSON.stringify(psrFeedStatus);
                psrFeedStatus = rs[1].body;
            }
            var feedChanged = false;
            if (rs[0].status === 200 && rs[0].body &&
                'feed' in rs[0].body) {
                var f = rs[0].body.feed || null;
                feedChanged = JSON.stringify(f)
                    !== JSON.stringify(psrFeedCurrent());
                psrFeed = f;
                psrFeedUid = u.id;
                lsSet(FEED_LS, { uid: u.id, feed: f });
            }
            if ((feedChanged || statusChanged) && scrim &&
                !scrim.hidden) {
                psrGuideArriveCheck();
                renderPsr();
            }
        }).catch(function () { psrFeedBusy = false; });
    }

    /* ---------- Sunlight, live on the feed ---------- */
    function psrSunWeek() {
        var feed = psrFeedCurrent();
        if (!feed || !feed.daylight || !feed.daylight.length) {
            return null;
        }
        var sleepAll = (feed.sleep || []).map(function (sg) {
            return { start: sg.s, end: sg.e };
        });
        var typical = SunlightC.typicalSleepMin(sleepAll);
        var samplesAll = feed.daylight.map(function (p) {
            return { start: p[0], end: p[1] };
        });
        var days = [];
        for (var off = -6; off <= 0; off++) {
            var d = new Date();
            d.setDate(d.getDate() + off);
            var key = psrHxKey(d);
            var rec = (feed.days || {})[key] || {};
            days.push({
                dateKey: key,
                samples: samplesAll,
                sleep: sleepAll,
                activity: rec.firstStep ? [rec.firstStep] : [],
                typicalSleepMin: typical,
            });
        }
        return SunlightC.computeWeek(days);
    }
    function psrSunHTML() {
        var feed = psrFeedCurrent();
        var week = psrSunWeek();
        var state = 'From your daylight record';
        if (!week) state = '';
        else if (feed && feed.lastUploadAt) {
            var upKey = psrHxKey(new Date(feed.lastUploadAt));
            var todayK = psrHxKey(new Date());
            var ydayK = psrHxKey(new Date(Date.now() - 86400000));
            if (upKey !== todayK && upKey !== ydayK) {
                state = 'Last sent ' + psrHfFmtDay(upKey);
            }
        }
        var h = '<div class="psr-sec"><div class="psr-card-head">'
            + '<span class="psr-card-title">Sunlight</span>'
            + (state ? '<span class="psr-card-state">' + esc(state)
                + '</span>' : '')
            + '</div>';
        if (!week) {
            h += '<div class="psr-dl-pat">No reading yet — once '
                + 'your phone sends your first day (see Automatic '
                + 'updates, in Health app below), your sunlight '
                + 'will read here.</div>';
        } else {
            var today = week.days[week.days.length - 1];
            var dl = SunlightC.dayLines(today);
            var wl = SunlightC.weekLines(week);
            if (dl.lines.length) {
                h += '<div class="psr-dl-pat">' + esc(dl.lines[0])
                    + '</div>';
                h += '<div class="psr-dl-pat">' + esc(dl.lines[1])
                    + '</div>';
            } else {
                h += '<div class="psr-dl-pat">' + esc(dl.notes[0])
                    + '</div>';
            }
            h += '<div class="psr-dl-pat">' + esc(wl.lines[0])
                + '</div>';
        }
        h += '<p class="psr-sub">This reading lives in your '
            + 'account on this site — uploaded to your account '
            + 'when you sign in, and visible only to you.</p>';
        return h + '</div>';
    }

    /* ---------- the feed as facts: the export's own summarizer,
       fed from the day records, so the Health app rows and the
       committee review read one shape from either source ------ */
    function psrFeedFacts() {
        var feed = psrFeedCurrent();
        if (!feed) return null;
        var col = psrHfNewCollect();
        (feed.workouts || []).forEach(function (p) {
            var d = psrHxKey(new Date(p[0]));
            col.workouts[d] = (col.workouts[d] || 0) + 1;
            col.recognized++;
        });
        (feed.sleep || []).forEach(function (sg) {
            // Asleep stages count toward the night; Awake and
            // In Bed do not — the export parser's own rule.
            if (/awake|in ?bed/i.test(String(sg.v || ''))) return;
            var mins = (sg.e - sg.s) / 60000;
            if (!(mins > 0)) return;
            var st = new Date(sg.s);
            var str = psrHxKey(st) + ' '
                + ('0' + st.getHours()).slice(-2) + ':'
                + ('0' + st.getMinutes()).slice(-2) + ':'
                + ('0' + st.getSeconds()).slice(-2);
            var night = psrHfNightKey(str);
            if (night) {
                col.sleepMin[night] =
                    (col.sleepMin[night] || 0) + mins;
                col.recognized++;
            }
        });
        var days = feed.days || {};
        Object.keys(days).forEach(function (k) {
            var rec = days[k];
            if (rec.steps !== null && rec.steps !== undefined) {
                var sd = col.stepsDay[k] ||
                    (col.stepsDay[k] = { w: 0, o: 0, hasW: false });
                sd.o += rec.steps;
                col.recognized++;
            }
            if (rec.restingHr !== null &&
                rec.restingHr !== undefined) {
                var rd = col.rhrDay[k] ||
                    (col.rhrDay[k] = { sum: 0, n: 0 });
                rd.sum += rec.restingHr;
                rd.n += 1;
                col.recognized++;
            }
            if (rec.weightKg !== null &&
                rec.weightKg !== undefined) {
                col.weights.push({ d: k, kg: rec.weightKg });
                col.recognized++;
            }
        });
        var facts = psrHfSummarize(col, 'shortcut');
        if (facts && feed.lastUploadAt) {
            facts.syncedAt =
                psrHxKey(new Date(feed.lastUploadAt));
        }
        return facts;
    }
    /* The facts the surfaces read: the export's and the feed's,
       merged block by block — each block is whichever source
       describes the later date — with each block's origin kept
       for the source line. Render-time only; never stored. */
    function psrEffFacts(p) {
        var ef = p.facts || null;
        var ff = psrFeedFacts();
        if (!ff) return ef;
        if (!ef) {
            ff._from = {
                workouts: 'feed', sleep: 'feed', steps: 'feed',
                restingHr: 'feed', weight: 'feed',
            };
            ff._ffSynced = ff.syncedAt;
            return ff;
        }
        var out = {
            source: ef.source, syncedAt: ef.syncedAt,
            workouts: null, sleep: null, steps: null,
            restingHr: null, weight: null,
            _from: {}, _efSynced: ef.syncedAt,
            _ffSynced: ff.syncedAt,
        };
        ['workouts', 'sleep', 'steps', 'restingHr', 'weight']
            .forEach(function (k) {
                var a = ef[k], b = ff[k];
                if (a && b) {
                    if (b.asOf >= a.asOf) {
                        out[k] = b; out._from[k] = 'feed';
                    } else {
                        out[k] = a; out._from[k] = 'export';
                    }
                } else if (b) {
                    out[k] = b; out._from[k] = 'feed';
                } else if (a) {
                    out[k] = a; out._from[k] = 'export';
                }
            });
        if (ff.syncedAt > ef.syncedAt) {
            out.syncedAt = ff.syncedAt;
            out.source = 'shortcut';
        }
        return out;
    }
    function psrHfSrcLine(f) {
        if (f._from) {
            var anyFeed = false, anyExp = false;
            Object.keys(f._from).forEach(function (k) {
                if (f._from[k] === 'feed') anyFeed = true;
                else anyExp = true;
            });
            if (anyFeed && anyExp) {
                return 'From your health app export · last synced '
                    + psrHfFmtDay(f._efSynced)
                    + ' — and your Shortcut · last sent '
                    + psrHfFmtDay(f._ffSynced);
            }
            if (anyFeed) {
                return 'From your Shortcut · last sent '
                    + psrHfFmtDay(f.syncedAt);
            }
        }
        return (f.source === 'apple' ? 'From Apple Health'
            : f.source === 'shortcut' ? 'From your Shortcut'
            : 'From Health Connect')
            + ' · last synced ' + psrHfFmtDay(f.syncedAt);
    }

    /* ---------- the guided setup ---------- */
    var psrGuide = null;        // {open, step, done}, persisted
    var psrGuideToken = null;   // a just-made key: memory only,
                                // shown this once, never stored
    var psrGuideNote = null;    // {kind:'err'|'ok', text}
    var psrGuidePoll = null;    // the test step's watch timer
    var psrGuideBase = false;   // lastUploadAt when the test began (false = not watching)
    var psrGuideJustArrived = false; // arrival line shows once
    function psrGuideState() {
        if (psrGuide) return psrGuide;
        var g = lsGet(GUIDE_LS);
        psrGuide = {
            open: false,   // a new visit always meets the door, never the
                   // wizard standing open (Johnny, 2026-12-11:
                   // "Instructions take over the dashboard"). The
                   // step below is what "this card remembers" means.
            step: (g && g.step) || 1,
            done: !!(g && g.done),
        };
        return psrGuide;
    }
    function psrGuideSave() {
        var g = psrGuideState();
        lsSet(GUIDE_LS, {
            open: g.open, step: g.step, done: g.done,
        });
    }
    function psrGuideArriveCheck() {
        var g = psrGuideState();
        if (g.done || !g.open || psrGuideBase === false) return;
        var st = psrFeedStatus;
        if (st && st.lastUploadAt &&
            st.lastUploadAt !== psrGuideBase) {
            g.done = true;
            g.step = 5;
            psrGuideSave();
            psrGuideNote = null;
            psrGuideJustArrived = true;
            psrGuidePollStop();
        }
    }
    function psrGuidePollStart() {
        if (psrGuidePoll) return;
        psrGuideBase = psrFeedStatus
            ? psrFeedStatus.lastUploadAt : null;
        psrGuidePoll = setInterval(function () {
            if (!scrim || scrim.hidden ||
                !psrGuideState().open) {
                psrGuidePollStop();
                return;
            }
            psrFeedMaybeLoad(true);
        }, 5000);
    }
    function psrGuidePollStop() {
        if (psrGuidePoll) {
            clearInterval(psrGuidePoll);
            psrGuidePoll = null;
        }
    }
    function psrGuideCopy(text, btn) {
        function done() {
            if (btn) {
                var old = btn.textContent;
                btn.textContent = 'Copied';
                setTimeout(function () {
                    btn.textContent = old;
                }, 1600);
            }
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
                .then(done).catch(function () { done(); });
        } else { done(); }
    }
    function psrGuideArrivalLine() {
        var feed = psrFeedCurrent();
        if (!feed) return '';
        var keys = Object.keys(feed.days || {}).sort();
        if (!keys.length) return '';
        var key = keys[keys.length - 1];
        var rec = feed.days[key];
        var day = null;
        var week = psrSunWeek();
        if (week) {
            week.days.forEach(function (d) {
                if (d.dateKey === key) day = d;
            });
        }
        var parts = [];
        if (day && day.status === 'ok') {
            parts.push(SunlightC.fmtMin(day.total)
                + ' of daylight');
        }
        if (rec.steps !== null && rec.steps !== undefined) {
            parts.push(rec.steps.toLocaleString('en-US')
                + ' steps');
        }
        if (!parts.length) return '';
        return 'Your first data just arrived — '
            + SunlightC.dayLabel(key) + ': '
            + parts.join(' · ') + '.';
    }
    // The message template, one source for the words on the
    // card and the words the Copy button hands over.
    var PSR_MSG_TEMPLATE = '{"v":1,"source":"apple-shortcut",'
        + '"sentAt":"(Current Date, ISO 8601)",'
        + '"daylight":[(DaylightList)],'
        + '"sleep":[(SleepList)],'
        + '"workouts":[(WorkoutList)],'
        + '"days":{'
        + '"(Yesterday, yyyy-MM-dd)":{'
        + '"steps":(Steps — Yesterday),'
        + '"activeKcal":(Active — Yesterday),'
        + '"firstStep":"(First step — Yesterday, '
        + 'ISO 8601)",'
        + '"restingHr":(Resting heart rate — '
        + 'Yesterday)},'
        + '"(Today, yyyy-MM-dd)":{'
        + '"steps":(Steps — Today),'
        + '"activeKcal":(Active — Today),'
        + '"firstStep":"(First step — Today, '
        + 'ISO 8601)",'
        + '"restingHr":(Resting heart rate — Today)}},'
        + '"weight":{"kg":(Weight),'
        + '"date":"(Weight date, yyyy-MM-dd)"}}';
    var PSR_PAIR = '["",""]';
    var PSR_SLEEP = '{"s":"","e":"","v":""}';
    function psrGuideStepsList() {
        // The Shortcut, cut to the bone (2026-12-10): one line
        // per action, no prose between steps, and every value
        // the member would have to type is a Copy button. The
        // full spec stays in the build report.
        function cp(attr) {
            return ' <button type="button" class="psr-btn" '
                + attr + '>Copy</button>';
        }
        return '<ol class="psr-rv-steps">'
            + '<li>Open Shortcuts. Tap +. Name it '
            + '“Health to My Site”.</li>'
            + '<li>Add “Find Health Samples” — Type: '
            + '<i>Time in Daylight</i> · Start Date: <i>is in '
            + 'the last 3 days</i>.</li>'
            + '<li>Add “Repeat With Each” — it runs the '
            + 'actions inside it once per result of the '
            + 'search above. Inside, add “Text” and paste '
            + 'this: ' + PSR_PAIR
            + cp('data-psr-guide-copypair') + '</li>'
            + '<li>Tap the first empty space, between the '
            + 'quotes: the <i>Repeat Item</i>’s <i>Start '
            + 'Date</i>. Tap it again: format '
            + '<i>ISO 8601</i>.</li>'
            + '<li>Second space: the Repeat Item’s '
            + '<i>End Date</i>, format <i>ISO 8601</i>.</li>'
            + '<li>After the “End Repeat” line, add '
            + '“Combine Text” — separator: commas.</li>'
            + '<li>Add “Set Variable” — name: '
            + '<i>DaylightList</i>. It stores the combined '
            + 'text.</li>'
            + '<li>Again: “Find Health Samples” — Type: '
            + '<i>Sleep</i> · Start Date: <i>is in the last '
            + '3 days</i>.</li>'
            + '<li>“Repeat With Each”, with a “Text” inside '
            + 'holding this: ' + PSR_SLEEP
            + cp('data-psr-guide-copysleep') + '</li>'
            + '<li>Its spaces: the Repeat Item’s <i>Start '
            + 'Date</i> (ISO 8601), <i>End Date</i> '
            + '(ISO 8601), <i>Value</i> (no format).</li>'
            + '<li>After it: “Combine Text” (commas), then '
            + '“Set Variable” — name: <i>SleepList</i>.</li>'
            + '<li>Add “Find Workouts” — Start Date: <i>is '
            + 'in the last 3 days</i>.</li>'
            + '<li>“Repeat With Each”, with a “Text” inside '
            + 'holding this: '
            + PSR_PAIR + cp('data-psr-guide-copypair') + '</li>'
            + '<li>Its spaces: the Repeat Item’s <i>Start '
            + 'Date</i> and <i>End Date</i>, format '
            + '<i>ISO 8601</i>.</li>'
            + '<li>After it: “Combine Text” (commas), then '
            + '“Set Variable” — name: <i>WorkoutList</i>.</li>'
            + '<li>Add “Date” — leave it on '
            + '<i>Current Date</i>.</li>'
            + '<li>Add “Adjust Date” — subtract 1 day. That '
            + 'Adjusted Date is yesterday.</li>'
            + '<li>“Find Health Samples” — Type: <i>Steps</i> '
            + '· Start Date: <i>is</i> that Adjusted Date.</li>'
            + '<li>“Calculate Statistics” — <i>Sum</i>: '
            + 'yesterday’s steps.</li>'
            + '<li>“Find Health Samples” — Type: '
            + '<i>Active Calories</i> · Start Date: <i>is</i> '
            + 'that Adjusted Date.</li>'
            + '<li>“Calculate Statistics” — <i>Sum</i>: '
            + 'yesterday’s active calories.</li>'
            + '<li>“Find Health Samples” — <i>Steps</i>, '
            + 'that day, oldest first, limit 1.</li>'
            + '<li>“Get Details of Health Sample” — '
            + '<i>Start Date</i>: yesterday’s first step.</li>'
            + '<li>“Find Health Samples” — <i>Resting Heart '
            + 'Rate</i>, that day.</li>'
            + '<li>“Calculate Statistics” — <i>Average</i>: '
            + 'yesterday’s resting heart rate. A day with '
            + 'no samples sends 0 — read by the site as '
            + '“not sent”.</li>'
            + '<li>Watch and phone both counting steps? Add '
            + 'a filter to each Steps search: <i>Source</i> '
            + 'is your watch.</li>'
            + '<li>Duplicate the actions from “Date” to the '
            + 'resting heart rate (long-press each → '
            + 'Duplicate). In the copies, delete “Adjust '
            + 'Date”; each search points at the Date '
            + 'itself — today.</li>'
            + '<li>“Find Health Samples” — Type: <i>Weight</i> '
            + '· latest first · limit 1.</li>'
            + '<li>“Get Details” — its <i>Value</i> (pick '
            + 'kilograms if it asks) and its '
            + '<i>Start Date</i>.</li>'
            + '<li>Add “Text”. Paste the template below.</li>'
            + '<li>Tap each gap and pick the output it '
            + 'names — the picker lists your actions in '
            + 'order. “(Current Date, ISO 8601)” is the '
            + 'first “Date” with its format set to '
            + 'ISO 8601; “(Steps — Yesterday)” is the '
            + 'first <i>Sum</i>; the lists are the three '
            + 'variables.</li>'
            + '<li>Never weigh in? Delete the part '
            + 'starting ,"weight", just before the '
            + 'final }.</li>'
            + '<li>Add “Get Contents of URL”. URL: paste '
            + 'the address above. Method: '
            + '<i>POST</i>.</li>'
            + '<li>Its Headers: <i>Authorization</i> — paste '
            + 'the key line. <i>Content-Type</i> — '
            + '<i>application/json</i>.</li>'
            + '<li>Request Body: <i>File</i> — tap its '
            + 'field and pick the message Text.</li>'
            + '</ol>';
    }
    function psrGuideHTML() {
        var st = psrFeedStatus;
        var g = psrGuideState();
        var live = !!(st && st.lastUploadAt && st.hasToken);
        var h = '<div style="margin-top:12px;border-top:1px '
            + 'solid var(--border-color);padding-top:10px">'
            + '<div class="psr-card-head"><span '
            + 'class="psr-card-title">Automatic updates</span>'
            + (live ? '<span class="psr-card-state">On</span>'
                : '') + '</div>';
        if (!g.open) {
            if (live) {
                h += '<p class="psr-hx-plain">Your phone sends a '
                    + 'small summary of each day on its own — '
                    + 'last sent '
                    + psrHfFmtDay(psrHxKey(
                        new Date(st.lastUploadAt)))
                    + '. This page reads from it, so it stays '
                    + 'current by itself.</p>'
                    + '<div class="psr-hx-editrow"><button '
                    + 'type="button" class="psr-btn" '
                    + 'data-psr-guide-open>How it works</button>'
                    + '<button type="button" class="psr-btn" '
                    + 'data-psr-guide-revoke>Turn off</button>'
                    + '</div>';
            } else {
                h += '<p class="psr-hx-plain">Skip the export '
                    + 'file. A free Shortcut on your phone can '
                    + 'send a small summary of each day to your '
                    + 'account here — on its own, every morning. '
                    + 'You set it up once, with the steps '
                    + 'below.</p>'
                    + '<div class="psr-hx-editrow"><button '
                    + 'type="button" class="psr-btn psr-btn-main" '
                    + 'data-psr-guide-open>Set up automatic '
                    + 'updates</button></div>';
            }
            return h + '</div>';
        }
        /* The open guide: one step at a time, each step a card. */
        var step = g.done ? 5 : g.step;
        h += '<p class="psr-sub">Five short steps, once. You can '
            + 'stop anywhere and pick up where you left off — '
            + 'this card remembers.</p>';
        if (psrGuideNote) {
            h += '<p class="psr-hx-plain'
                + (psrGuideNote.kind === 'err'
                    ? ' psr-rv-err' : '')
                + '" style="margin-top:8px">'
                + esc(psrGuideNote.text) + '</p>';
        }
        function stepHead(n, title) {
            return '<div class="psr-rv-card" style="margin-top:'
                + '10px"><p class="psr-line">Step ' + n
                + ' of 5 — ' + title + '</p>';
        }
        if (step === 1) {
            h += stepHead(1, 'Your personal key');
            h += '<p class="psr-sub" style="margin-top:6px">Your '
                + 'Shortcut sends with a key made only for you. '
                + 'The key opens one door only: sending your '
                + 'daily summary. It is not your sign-in, and '
                + 'it reads nothing.</p>';
            if (psrGuideToken) {
                h += '<p class="psr-sub" style="margin-top:8px">'
                    + 'Your key — shown in full this one time '
                    + 'only:</p>'
                    + '<input class="psr-input" readonly '
                    + 'value="' + escA(psrGuideToken) + '" '
                    + 'data-psr-guide-keyin aria-label="Your '
                    + 'health key">'
                    + '<div class="psr-hx-editrow"><button '
                    + 'type="button" class="psr-btn" '
                    + 'data-psr-guide-copykey>Copy the '
                    + 'key</button></div>'
                    + '<p class="psr-sub" style="margin-top:6px">'
                    + 'You paste this into the Shortcut in '
                    + 'step 2. If you lose it, make a new one '
                    + 'here — the old one stops working at '
                    + 'once.</p>';
            } else if (st && st.hasToken) {
                h += '<p class="psr-sub" style="margin-top:8px">'
                    + 'Your key is made. It lives in your '
                    + 'Shortcut — this page keeps only the '
                    + 'fact that it exists.</p>';
            } else {
                h += '<div class="psr-hx-editrow"><button '
                    + 'type="button" class="psr-btn psr-btn-main" '
                    + 'data-psr-guide-makekey>Create my '
                    + 'key</button></div>';
            }
            h += '<div class="psr-hx-editrow"><button '
                + 'type="button" class="psr-btn" '
                + 'data-psr-guide-next="2">Continue</button>'
                + '<button type="button" class="psr-btn" '
                + 'data-psr-guide-close>Not now</button></div>'
                + '</div>';
        } else if (step === 2) {
            h += stepHead(2, 'Build the Shortcut');
            h += '<p class="psr-sub" style="margin-top:6px">'
                + 'One line per action. Where a Copy button '
                + 'sits, paste — never type.</p>'
                + '<p class="psr-sub" style="margin-top:8px">'
                + 'The address it sends to:</p>'
                + '<input class="psr-input" readonly value="'
                + FEED_UPLOAD_URL + '" aria-label="The address '
                + 'the Shortcut sends to">'
                + '<div class="psr-hx-editrow"><button '
                + 'type="button" class="psr-btn" '
                + 'data-psr-guide-copyurl>Copy the '
                + 'address</button>'
                + (psrGuideToken
                    ? '<button type="button" class="psr-btn" '
                        + 'data-psr-guide-copyhdr>Copy the '
                        + 'key line</button>' : '')
                + '</div>'
                + '<p class="psr-sub" style="margin-top:6px">'
                + 'One header, named <i>Authorization</i>, '
                + 'holds the key line: <i>Bearer</i>, a space, '
                + 'and your key.</p>'
                + psrGuideStepsList()
                + '<p class="psr-sub" style="margin-top:8px">'
                + 'The message template:</p>'
                + '<p class="psr-sub" style="margin-top:6px;'
                + 'white-space:pre-wrap;word-break:break-word">'
                + esc(PSR_MSG_TEMPLATE)
                + '</p>'
                + '<div class="psr-hx-editrow"><button '
                + 'type="button" class="psr-btn" '
                + 'data-psr-guide-copytmpl>Copy the '
                + 'template</button></div>'
                + '<div class="psr-hx-editrow"><button '
                + 'type="button" class="psr-btn" '
                + 'data-psr-guide-next="1">Back</button>'
                + '<button type="button" class="psr-btn '
                + 'psr-btn-main" data-psr-guide-next="3">The '
                + 'Shortcut is built</button></div></div>';
        } else if (step === 3) {
            h += stepHead(3, 'Make it daily');
            h += '<ol class="psr-rv-steps">'
                + '<li>In the Shortcuts app, tap '
                + '<i>Automation</i> at the bottom, then +.</li>'
                + '<li>Choose <i>Time of Day</i>: 6:00 am, '
                + '<i>Daily</i>.</li>'
                + '<li>Choose <i>Run Immediately</i> (on older '
                + 'phones: turn off <i>Ask Before Running</i> '
                + 'and tap <i>Don’t Ask</i>).</li>'
                + '<li>Pick your “Health to My Site” shortcut '
                + 'and tap Done.</li></ol>'
                + '<p class="psr-sub" style="margin-top:8px">'
                + 'One honest limit: if your phone restarts '
                + 'overnight, iOS keeps your health record '
                + 'sealed until you unlock the phone once — '
                + 'that morning’s send happens after your '
                + 'first unlock instead. Nothing is lost: '
                + 'every send covers the last three days.</p>'
                + '<div class="psr-hx-editrow"><button '
                + 'type="button" class="psr-btn" '
                + 'data-psr-guide-next="2">Back</button>'
                + '<button type="button" class="psr-btn '
                + 'psr-btn-main" data-psr-guide-next="4">It '
                + 'runs every morning</button></div></div>';
        } else if (step === 4) {
            h += stepHead(4, 'Try it once');
            h += '<p class="psr-sub" style="margin-top:6px">'
                + 'Open your Shortcut and tap its play button '
                + 'once. The first time, your phone asks '
                + 'permission to read each kind of health data '
                + '— allow them; it asks once. If it stops '
                + 'with an error, the error names the action '
                + 'that failed — recheck that line in step 2. '
                + 'Then watch here:</p>';
            if (g.done || live) {
                h += '<p class="psr-hx-plain" '
                    + 'style="margin-top:8px">'
                    + esc(psrGuideArrivalLine()
                        || 'Your data has arrived.')
                    + '</p>';
            } else {
                h += '<p class="psr-hx-plain" '
                    + 'style="margin-top:8px" '
                    + 'data-psr-guide-wait>Waiting for your '
                    + 'first day to arrive…</p>'
                    + '<div class="psr-hx-editrow"><button '
                    + 'type="button" class="psr-btn" '
                    + 'data-psr-guide-check>Check now</button>'
                    + '</div>';
            }
            h += '<div class="psr-hx-editrow"><button '
                + 'type="button" class="psr-btn" '
                + 'data-psr-guide-next="3">Back</button>'
                + '<button type="button" class="psr-btn" '
                + 'data-psr-guide-close>Close</button></div>'
                + '</div>';
        } else {
            /* Step 5: done — the management seat. */
            h += '<div class="psr-rv-card" style="margin-top:'
                + '10px"><p class="psr-line">It runs itself '
                + 'now</p>'
                + (psrGuideJustArrived && psrGuideArrivalLine()
                    ? '<p class="psr-hx-plain" '
                        + 'style="margin-top:6px">'
                        + esc(psrGuideArrivalLine()) + '</p>'
                    : '')
                + '<p class="psr-sub" style="margin-top:6px">'
                + (live
                    ? 'Last sent '
                        + psrHfFmtDay(psrHxKey(new Date(
                            st.lastUploadAt)))
                        + ' · ' + st.days
                        + (st.days === 1 ? ' day' : ' days')
                        + ' held. '
                    : '')
                + 'Your sunlight, your facts and the committee '
                + 'review read from what your phone sends.</p>'
                + '<div class="psr-hx-editrow"><button '
                + 'type="button" class="psr-btn" '
                + 'data-psr-guide-next="4">Run the test '
                + 'again</button>'
                + '<button type="button" class="psr-btn" '
                + 'data-psr-guide-makekey>Make a new '
                + 'key</button></div>'
                + '<div class="psr-hx-editrow"><button '
                + 'type="button" class="psr-btn" '
                + 'data-psr-guide-revoke>Turn off automatic '
                + 'updates</button>'
                + '<button type="button" class="psr-btn" '
                + 'data-psr-guide-rmfeed>Remove the data my '
                + 'Shortcut sent</button>'
                + '<button type="button" class="psr-btn" '
                + 'data-psr-guide-close>Close</button></div>'
                + '</div>';
        }
        return h + '</div>';
    }
    function psrGuideMakeKey() {
        var A = window.__jboAuth;
        if (!A || !A.user) return;
        A.call('/health/token', {
            method: 'POST', body: JSON.stringify({}),
        }).then(function (res) {
            if (res.status === 200 && res.body &&
                res.body.token) {
                psrGuideToken = res.body.token;
                psrGuideNote = {
                    kind: 'ok',
                    text: 'Your key is made. Copy it into the '
                        + 'Shortcut in step 2.',
                };
                var g = psrGuideState();
                g.step = 1;
                g.done = false;
                psrGuideSave();
                psrFeedMaybeLoad(true);
            } else {
                psrGuideNote = {
                    kind: 'err',
                    text: 'The key could not be made just '
                        + 'now — try again in a moment.',
                };
            }
            renderPsr();
        }).catch(function () {
            psrGuideNote = {
                kind: 'err',
                text: 'The key could not be made just now — '
                    + 'try again in a moment.',
            };
            renderPsr();
        });
    }
    function psrGuideRevoke() {
        var A = window.__jboAuth;
        if (!A || !A.user) return;
        A.call('/health/token', {
            method: 'DELETE', body: JSON.stringify({}),
        }).then(function () {
            psrGuideToken = null;
            psrGuideBase = false;
            psrGuideJustArrived = false;
            var g = psrGuideState();
            g.done = false;
            g.step = 1;
            psrGuideSave();
            psrGuideNote = {
                kind: 'ok',
                text: 'Turned off — your Shortcut can no '
                    + 'longer send. The data it already sent '
                    + 'stays until you remove it.',
            };
            psrFeedMaybeLoad(true);
            renderPsr();
        }).catch(function () { renderPsr(); });
    }
    function psrGuideRemoveFeed() {
        var A = window.__jboAuth;
        if (!A || !A.user) return;
        A.call('/health/feed/remove', {
            method: 'POST', body: JSON.stringify({}),
        }).then(function () {
            psrFeed = null;
            psrGuideBase = false;
            lsSet(FEED_LS, { uid: psrFeedUid, feed: null });
            psrGuideNote = {
                kind: 'ok',
                text: 'Removed — the data your Shortcut sent '
                    + 'is gone from your account.',
            };
            psrFeedMaybeLoad(true);
            renderPsr();
        }).catch(function () { renderPsr(); });
    }

    function psrHealthHTML() {
        var p = psrHxWorking();
        var f = psrHxFact(p);
        /* The facts surfaces (Health app, committee review)
           read the effective facts — the export's and the
           Shortcut feed's, merged block by block — on a shallow
           clone, so the stored record is never touched by a
           render. Sunlight stands after Your patterns (the
           settled order), live on the feed. */
        var pF = {};
        for (var k in p) pF[k] = p[k];
        pF.facts = psrEffFacts(p);
        return '<section class="psr-groupcard"><header class="psr-group-head"><h3 class="psr-group-name">Health</h3>'
            + (f.m ? '<p class="psr-factline">' + f.n + ' of ' + f.m + ' today</p>' : '')
            + '</header>'
            + psrDlHTML(p)
            + psrPtHTML(p)
            + psrSunHTML()
            + psrHxExerciseHTML(p)
            + psrHxLifestyleHTML(p)
            + psrHxSuppHTML(p)
            + psrHfHTML(pF)
            + psrRvHTML(pF)
            + '</section>';
    }

    /* ================================================================
       Committee review (2026-12-07): the Health section's second
       half — the member's vitamins & supplements, the health
       facts imported from their own health app, and My Health
       Committee's review of the whole picture. The import is
       read in the member's browser; only the summary facts
       below ever reach the store. Every evaluative rule in the
       review cites its recorded source in the build record's
       grounding table — no invented positions, no diagnosis, no
       treatment claims, and an input the member has not given
       is named as missing, never filled in.
       ================================================================ */

    /* ---------- vitamins & supplements ---------- */
    function psrHxSuppHTML(p) {
        var rows = (p.supplements || []).map(function (s) {
            return '<div class="psr-rv-supprow">'
                + '<div class="psr-hx-habit"><span class="psr-hx-habitname">' + esc(s.name) + '</span>'
                + '<button type="button" class="psr-hx-rm" data-psr-hx-supp-rm="' + escA(s.id) + '" aria-label="Remove ' + escA(s.name) + '">×</button></div>'
                + '<div class="psr-hx-nums psr-rv-suppnums">'
                + '<input class="psr-hx-namein" type="text" value="' + escA(s.dose) + '" placeholder="Dose — e.g. 5 g" data-psr-hx-supp-field="dose" data-psr-hx-supp="' + escA(s.id) + '" aria-label="Dose for ' + escA(s.name) + '" autocomplete="off">'
                + '<input class="psr-hx-namein" type="text" value="' + escA(s.when) + '" placeholder="When — e.g. Morning" data-psr-hx-supp-field="when" data-psr-hx-supp="' + escA(s.id) + '" aria-label="When for ' + escA(s.name) + '" autocomplete="off">'
                + '</div></div>';
        }).join('');
        var h = '<div class="psr-sec"><div class="psr-card-head"><span class="psr-card-title">Vitamins &amp; supplements</span>'
            + (p.supplements.length ? '<span class="psr-card-state">' + p.supplements.length + ' listed</span>' : '')
            + '</div>'
            + (rows || '<p class="psr-hx-plain">Nothing listed yet. Add what you take — the committee reads the list as part of the picture.</p>');
        /* The account validator's caps are the client's own
           (40 items, names 80, dose and when 40): the add
           slices to them and stands down at the item cap, so a
           payload the store would refuse can never be built. */
        if (p.supplements.length < 40) h += '<div class="psr-cost-addrow"><input class="psr-input" data-psr-hx-supp-name placeholder="Add a supplement — e.g. Creatine" aria-label="Add a supplement" autocomplete="off"><button type="button" class="psr-btn" data-psr-hx-supp-add>Add</button></div>';
        return h + '</div>';
    }

    /* ---------- imported health facts ---------- */
    var psrHfCard = false;   // the guided connect card stands open
    var psrHfNote = null;    // {kind:'busy'|'err'|'ok', text}
    var psrRvFresh = false;  // the review settles visibly after a sync
    function psrHfPlatform() {
        var ua = navigator.userAgent || '';
        if (/iPhone|iPad|iPod/.test(ua)) return 'apple';
        if (/Android/.test(ua)) return 'android';
        return 'both';
    }
    function psrHfCardHTML() {
        var plat = psrHfPlatform();
        var appleSteps = '<ol class="psr-rv-steps"><li>Open the Health app and tap your picture at the top.</li><li>Scroll down and tap “Export All Health Data”, then save the file.</li><li>Come back here and choose that file below.</li></ol>';
        var androidSteps = '<ol class="psr-rv-steps"><li>Health Connect holds your data but has no export of its own — a free exporter app (for example “Health Data Export” in the Play Store) reads it and writes it as a file.</li><li>In the app, export your records as a JSON file.</li><li>Come back here and choose that file below.</li></ol>';
        var steps = plat === 'apple' ? appleSteps
            : plat === 'android' ? androidSteps
            : '<p class="psr-line" style="margin-top:8px">On iPhone:</p>' + appleSteps + '<p class="psr-line" style="margin-top:8px">On Android:</p>' + androidSteps;
        return '<div class="psr-rv-card">'
            + '<p class="psr-line">Three steps, in your health app:</p>'
            + steps
            + '<p class="psr-sub" style="margin-top:8px">Your export is read here, on this device. Only the summary — workouts, sleep, steps, weight, resting heart rate — is kept on your profile. The raw export never leaves your phone or computer.</p>'
            + '<div class="psr-hx-editrow"><button type="button" class="psr-btn psr-btn-main" data-psr-hf-pick>Choose the export file</button><button type="button" class="psr-btn" data-psr-hf-close>Not now</button></div>'
            + '</div>';
    }
    function psrHfRow(label, value) {
        return '<div class="psr-subrow"><div class="psr-rowtext"><div class="psr-rowname">' + label + '</div><div class="psr-hx-donesub">' + esc(value) + '</div></div></div>';
    }
    function psrHfDur(min) {
        var h = Math.floor(min / 60), m = min % 60;
        return m ? h + ' h ' + m + ' min' : h + ' h';
    }
    function psrHfHTML(p) {
        var f = p.facts;
        var note = '';
        if (psrHfNote) note = '<p class="psr-hx-plain' + (psrHfNote.kind === 'err' ? ' psr-rv-err' : '') + '" style="margin-top:8px">' + esc(psrHfNote.text) + '</p>';
        var h = '<div class="psr-sec"><div class="psr-card-head"><span class="psr-card-title">Health app</span>'
            + (f ? '<span class="psr-card-state">Synced ' + psrHfFmtDay(f.syncedAt) + '</span>' : '')
            + '</div>';
        if (!f) {
            h += '<p class="psr-hx-plain">Your health app holds the other half of the picture — sleep, daily movement, and workouts as they happened. Bring it in and the committee reads it too.</p>'
                + (psrHfCard ? psrHfCardHTML()
                    : '<button type="button" class="psr-btn" data-psr-hf-connect>Connect your health app</button>')
                + note
                + psrGuideHTML();
            return h + '</div>';
        }
        var rows = '';
        if (f.workouts) rows += psrHfRow('Workouts', f.workouts.perWeek.toFixed(1) + ' a week over the last ' + f.workouts.weeks + (f.workouts.weeks === 1 ? ' week' : ' weeks') + ' · as of ' + psrHfFmtDay(f.workouts.asOf));
        if (f.sleep) rows += psrHfRow('Sleep', psrHfDur(f.sleep.avgMin) + ' a night over ' + f.sleep.nights + (f.sleep.nights === 1 ? ' night' : ' nights') + ' · as of ' + psrHfFmtDay(f.sleep.asOf));
        if (f.steps) rows += psrHfRow('Steps', f.steps.avg.toLocaleString('en-US') + ' a day · as of ' + psrHfFmtDay(f.steps.asOf));
        if (f.restingHr) rows += psrHfRow('Resting heart rate', f.restingHr.bpm + ' bpm · as of ' + psrHfFmtDay(f.restingHr.asOf));
        if (f.weight) {
            var wv = p.unit === 'kg' ? f.weight.latestKg.toFixed(1) + ' kg'
                : (f.weight.latestKg * 2.20462).toFixed(1) + ' lb';
            if (f.weight.deltaKg !== null && f.weight.deltaKg !== undefined && f.weight.deltaKg !== 0) {
                var dv = p.unit === 'kg' ? Math.abs(f.weight.deltaKg).toFixed(1) + ' kg'
                    : Math.abs(f.weight.deltaKg * 2.20462).toFixed(1) + ' lb';
                wv += ' · ' + (f.weight.deltaKg > 0 ? '+' : '−') + dv + ' over the last 3 months';
            }
            rows += psrHfRow('Weight', wv + ' · as of ' + psrHfFmtDay(f.weight.asOf));
        }
        h += (rows || '<p class="psr-hx-plain">The last export carried no facts the committee reads.</p>')
            + '<p class="psr-sub" style="margin-top:6px">' + psrHfSrcLine(f) + '</p>'
            + note
            + '<div class="psr-hx-editrow"><button type="button" class="psr-btn" data-psr-hf-sync>Sync</button><button type="button" class="psr-btn" data-psr-hf-remove>Remove imported facts</button></div>'
            + psrGuideHTML();
        return h + '</div>';
    }

    /* The file door: on desktop Chromium a remembered file
       handle (kept in this browser only, with the member's
       permission) makes Sync one press; everywhere else the
       press opens the picker. The copy never claims the press
       is the whole trip where it is not. */
    var psrHfInput = null;
    function psrHfInputEl() {
        if (!psrHfInput) {
            psrHfInput = document.createElement('input');
            psrHfInput.type = 'file';
            psrHfInput.setAttribute('data-psr-hf-file', '');
            psrHfInput.accept = '.zip,.xml,.json,application/zip,application/json,text/xml';
            psrHfInput.style.display = 'none';
            psrHfInput.addEventListener('change', function () {
                var file = psrHfInput.files && psrHfInput.files[0];
                psrHfInput.value = '';
                if (file) psrHfHandleFile(file);
            });
            document.body.appendChild(psrHfInput);
        }
        return psrHfInput;
    }
    function psrHfIdb() {
        return new Promise(function (res, rej) {
            var rq = indexedDB.open('jbo-hf-handles', 1);
            rq.onupgradeneeded = function () { rq.result.createObjectStore('h'); };
            rq.onsuccess = function () { res(rq.result); };
            rq.onerror = function () { rej(rq.error); };
        });
    }
    function psrHfHandleGet() {
        return psrHfIdb().then(function (db) {
            return new Promise(function (res) {
                var rq = db.transaction('h').objectStore('h').get('export');
                rq.onsuccess = function () { res(rq.result || null); };
                rq.onerror = function () { res(null); };
            });
        }).catch(function () { return null; });
    }
    function psrHfHandlePut(handle) {
        psrHfIdb().then(function (db) {
            db.transaction('h', 'readwrite').objectStore('h').put(handle, 'export');
        }).catch(function () { });
    }
    function psrHfPickFresh() {
        if (window.showOpenFilePicker) {
            window.showOpenFilePicker({
                types: [{ description: 'Health export', accept: { 'application/zip': ['.zip'], 'application/json': ['.json'], 'text/xml': ['.xml'], 'application/xml': ['.xml'] } }],
                multiple: false,
            }).then(function (hs) {
                if (hs && hs[0]) {
                    psrHfHandlePut(hs[0]);
                    return hs[0].getFile().then(psrHfHandleFile);
                }
            }).catch(function () { /* the member closed the picker */ });
            return;
        }
        psrHfInputEl().click();
    }
    function psrHfPick() {
        if (window.showOpenFilePicker) {
            psrHfHandleGet().then(function (h) {
                if (!h) { psrHfPickFresh(); return; }
                h.queryPermission({ mode: 'read' }).then(function (perm) {
                    if (perm === 'granted') return h.getFile().then(psrHfHandleFile);
                    return h.requestPermission({ mode: 'read' }).then(function (p2) {
                        if (p2 === 'granted') return h.getFile().then(psrHfHandleFile);
                        psrHfPickFresh();
                    });
                }).catch(function () { psrHfPickFresh(); });
            });
            return;
        }
        psrHfInputEl().click();
    }
    function psrHfHandleFile(file) {
        if (!file) return;
        if (file.size > 2147483648) {
            psrHfNote = { kind: 'err', text: 'That file is over 2 GB — too large for this page to read on a phone or a computer. Nothing was stored.' };
            renderPsr();
            return;
        }
        psrHfNote = { kind: 'busy', text: 'Reading your export on this device…' };
        renderPsr();
        psrHfParseFile(file).then(function (facts) {
            if (!facts) {
                psrHfNote = { kind: 'err', text: "That file isn't a health export." };
                renderPsr();
                return;
            }
            var prev = psrHxState().facts;
            var same = !!prev && ['workouts', 'sleep', 'weight', 'restingHr', 'steps'].every(function (k) {
                return JSON.stringify(prev[k] || null) === JSON.stringify(facts[k] || null);
            }) && prev.source === facts.source;
            psrHxMutate(function (p) { p.facts = facts; });
            psrHfCard = false;
            psrHfNote = same
                ? { kind: 'ok', text: 'Already up to date — nothing new in that export.' }
                : { kind: 'ok', text: 'Synced — your facts and the committee review below are current.' };
            if (!same) psrRvFresh = true;
            renderPsr();
        }).catch(function () {
            psrHfNote = { kind: 'err', text: "That file isn't a health export." };
            renderPsr();
        });
    }

    /* ---------- the parsers: summaries only, in the browser --- */
    function psrHfDateOk(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
    /* A night is keyed by the evening it began: a segment or
       session starting before noon belongs to the night that
       began the evening before; one starting later belongs to
       that day's evening. The fact's as-of date is the morning
       the latest night ended — the evening key plus one day. */
    function psrHfNightKey(dt) {
        var s = String(dt || '');
        var d = s.slice(0, 10), hr = parseInt(s.slice(11, 13), 10);
        if (!psrHfDateOk(d) || isNaN(hr)) return null;
        if (hr < 12) return psrHxKey(psrHfAddDays(psrHxParse(d), -1));
        return d;
    }
    function psrHfDayDiff(a, b) { return Math.round((psrHxParse(a) - psrHxParse(b)) / 86400000); }
    function psrHfAddDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
    function psrHfFmtDay(k) {
        var d = psrHxParse(k);
        if (!d) return '';
        return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getDate();
    }
    function psrHfNewCollect() {
        return { recognized: 0, workouts: {}, sleepMin: {}, stepsDay: {}, rhrDay: {}, weights: [] };
    }
    function psrHfAttrs(tag) {
        var out = {}, m, re = /([A-Za-z0-9_]+)="([^"]*)"/g;
        while ((m = re.exec(tag))) out[m[1]] = m[2];
        return out;
    }
    function psrHfLocalMs(s) {
        // "2026-12-05 22:41:00 -0500" — read as written (the
        // device's own local time); durations stay true.
        var p = String(s || '').split(' ');
        var d = (p[0] || '').split('-'), t = (p[1] || '00:00:00').split(':');
        return new Date(+d[0] || 1970, (+d[1] || 1) - 1, +d[2] || 1, +t[0] || 0, +t[1] || 0, +t[2] || 0).getTime();
    }
    function psrHfToKg(v, unit) {
        if (!isFinite(v)) return null;
        if (unit === 'lb') return v * 0.45359237;
        if (unit === 'g') return v / 1000;
        return v; // kg, or the unit the record itself carries
    }
    /* Apple Health: a streaming scan of export.xml — records
       are reduced as they pass, so a multi-gigabyte export
       never sits in memory whole. */
    function psrHfAppleScanner(col) {
        var buf = '';
        function handle(tag) {
            var a, d, day, v;
            if (tag.indexOf('<Record') === 0) {
                a = psrHfAttrs(tag);
                d = (a.startDate || '').slice(0, 10);
                if (!psrHfDateOk(d)) return;
                if (a.type === 'HKQuantityTypeIdentifierStepCount') {
                    v = parseFloat(a.value) || 0;
                    day = col.stepsDay[d] || (col.stepsDay[d] = { w: 0, o: 0, hasW: false });
                    if ((a.sourceName || '').indexOf('Watch') !== -1) { day.w += v; day.hasW = true; }
                    else day.o += v;
                    col.recognized++;
                } else if (a.type === 'HKQuantityTypeIdentifierBodyMass') {
                    v = psrHfToKg(parseFloat(a.value), a.unit);
                    if (v !== null) { col.weights.push({ d: d, kg: v }); col.recognized++; }
                } else if (a.type === 'HKQuantityTypeIdentifierRestingHeartRate') {
                    day = col.rhrDay[d] || (col.rhrDay[d] = { sum: 0, n: 0 });
                    day.sum += parseFloat(a.value) || 0; day.n++;
                    col.recognized++;
                } else if (a.type === 'HKCategoryTypeIdentifierSleepAnalysis') {
                    // Asleep, AsleepCore, AsleepDeep, AsleepREM
                    // carry "Asleep"; InBed and Awake do not.
                    // Every segment counts toward its night —
                    // real exports split a night into stage
                    // segments, many of them short.
                    if ((a.value || '').indexOf('Asleep') !== -1) {
                        var mins = (psrHfLocalMs(a.endDate) - psrHfLocalMs(a.startDate)) / 60000;
                        var night = psrHfNightKey(a.startDate);
                        if (mins > 0 && night) {
                            col.sleepMin[night] = (col.sleepMin[night] || 0) + mins;
                            col.recognized++;
                        }
                    }
                }
            } else if (tag.indexOf('<Workout') === 0) {
                a = psrHfAttrs(tag);
                d = (a.startDate || '').slice(0, 10);
                if (psrHfDateOk(d)) { col.workouts[d] = (col.workouts[d] || 0) + 1; col.recognized++; }
            }
        }
        return {
            feed: function (text) {
                buf += text;
                var i, j;
                while ((i = buf.indexOf('<')) !== -1) {
                    j = buf.indexOf('>', i);
                    if (j === -1) break;
                    handle(buf.slice(i, j + 1));
                    buf = buf.slice(j + 1);
                }
                if (buf.length > 4194304) buf = buf.slice(buf.lastIndexOf('<'));
            },
        };
    }
    /* Health Connect, as the exporter apps write it: a JSON
       array of records (or {records: [...]}) keyed by
       recordType, in the API's own field names. */
    function psrHfHealthConnect(col, text) {
        var data;
        try { data = JSON.parse(text); } catch (e) { return; }
        var recs = Array.isArray(data) ? data : (data && Array.isArray(data.records) ? data.records : null);
        if (!recs) return;
        function num(x) { return typeof x === 'number' ? x : (x && typeof x === 'object' ? (typeof x.count === 'number' ? x.count : (typeof x.beatsPerMinute === 'number' ? x.beatsPerMinute : NaN)) : NaN); }
        recs.forEach(function (rec) {
            if (!rec || typeof rec !== 'object') return;
            var d, v;
            if (rec.recordType === 'ExerciseSessionRecord') {
                d = String(rec.startTime || '').slice(0, 10);
                if (psrHfDateOk(d)) { col.workouts[d] = (col.workouts[d] || 0) + 1; col.recognized++; }
            } else if (rec.recordType === 'SleepSessionRecord') {
                var start = Date.parse(rec.startTime), end = Date.parse(rec.endTime);
                if (!isFinite(start) || !isFinite(end) || end <= start) return;
                var awake = 0;
                if (Array.isArray(rec.stages)) rec.stages.forEach(function (st) {
                    var t = st && (st.stageType !== undefined ? st.stageType : st.type);
                    var isAwake = t === 1 || t === 3 || (typeof t === 'string' && /awake|out.of.bed/i.test(t));
                    var ss = Date.parse(st && st.startTime), se = Date.parse(st && st.endTime);
                    if (isAwake && isFinite(ss) && isFinite(se) && se > ss) awake += se - ss;
                });
                var mins = Math.max(0, (end - start - awake) / 60000);
                var night = psrHfNightKey(rec.startTime);
                if (mins > 0 && night) {
                    col.sleepMin[night] = (col.sleepMin[night] || 0) + mins;
                    col.recognized++;
                }
            } else if (rec.recordType === 'WeightRecord') {
                d = String(rec.time || rec.startTime || '').slice(0, 10);
                var w = rec.weight, kg = NaN;
                if (typeof w === 'number') kg = w;
                else if (w && typeof w === 'object') {
                    if (typeof w.inKilograms === 'number') kg = w.inKilograms;
                    else if (typeof w.inGrams === 'number') kg = w.inGrams / 1000;
                    else if (typeof w.inPounds === 'number') kg = w.inPounds * 0.45359237;
                }
                if (psrHfDateOk(d) && isFinite(kg)) { col.weights.push({ d: d, kg: kg }); col.recognized++; }
            } else if (rec.recordType === 'RestingHeartRateRecord') {
                d = String(rec.time || rec.startTime || '').slice(0, 10);
                v = num(rec.beatsPerMinute);
                if (psrHfDateOk(d) && isFinite(v)) {
                    var day = col.rhrDay[d] || (col.rhrDay[d] = { sum: 0, n: 0 });
                    day.sum += v; day.n++;
                    col.recognized++;
                }
            } else if (rec.recordType === 'StepsRecord') {
                d = String(rec.startTime || '').slice(0, 10);
                v = num(rec.count);
                if (psrHfDateOk(d) && isFinite(v)) {
                    var sday = col.stepsDay[d] || (col.stepsDay[d] = { w: 0, o: 0, hasW: false });
                    sday.o += v;
                    col.recognized++;
                }
            }
        });
    }
    /* The windows are the export's own: recent means its
       latest days, and every fact carries the last date it
       describes. A fact the export does not contain stays
       null — absent, never zero. Numbers are clamped to the
       store's own bounds before they can be stored. */
    function psrHfSummarize(col, source) {
        if (!col.recognized) return null;
        var facts = { source: source, syncedAt: psrHxKey(new Date()), workouts: null, sleep: null, weight: null, restingHr: null, steps: null };
        var wdates = Object.keys(col.workouts).sort();
        if (wdates.length) {
            var anchor = wdates[wdates.length - 1];
            var spanDays = Math.min(28, psrHfDayDiff(anchor, wdates[0]) + 1);
            var from = psrHxKey(psrHfAddDays(psrHxParse(anchor), -(spanDays - 1)));
            var count = 0;
            wdates.forEach(function (d) { if (d >= from) count += col.workouts[d]; });
            facts.workouts = {
                perWeek: Math.min(50, Math.round(count / (spanDays / 7) * 10) / 10),
                weeks: Math.max(1, Math.round(spanDays / 7)),
                asOf: anchor,
            };
        }
        // A night counts when its segments add to a night
        // (two hours or more — a stray segment is not a night);
        // a night is capped at sixteen hours, so two sources
        // logging the same night cannot double it whole.
        var nights = Object.keys(col.sleepMin).filter(function (d) { return col.sleepMin[d] >= 120; }).sort();
        if (nights.length) {
            var take = nights.slice(-14), sum = 0;
            take.forEach(function (d) { sum += Math.min(col.sleepMin[d], 960); });
            facts.sleep = {
                avgMin: Math.min(1440, Math.round(sum / take.length)),
                nights: take.length,
                asOf: psrHxKey(psrHfAddDays(psrHxParse(take[take.length - 1]), 1)),
            };
        }
        var sdates = Object.keys(col.stepsDay).sort();
        if (sdates.length) {
            var stake = sdates.slice(-14), ssum = 0;
            stake.forEach(function (d) { var day = col.stepsDay[d]; ssum += day.hasW ? day.w : day.o; });
            facts.steps = { avg: Math.min(100000, Math.round(ssum / stake.length)), asOf: stake[stake.length - 1] };
        }
        var rdates = Object.keys(col.rhrDay).sort();
        if (rdates.length) {
            var rtake = rdates.slice(-14), rsum = 0, rn = 0;
            rtake.forEach(function (d) { rsum += col.rhrDay[d].sum; rn += col.rhrDay[d].n; });
            var bpm = Math.round(rsum / rn);
            if (bpm >= 25 && bpm <= 220) facts.restingHr = { bpm: bpm, asOf: rtake[rtake.length - 1] };
        }
        if (col.weights.length) {
            var ws = col.weights.slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; });
            var latest = ws[ws.length - 1];
            if (latest.kg >= 20 && latest.kg <= 500) {
                var target = psrHxKey(psrHfAddDays(psrHxParse(latest.d), -90));
                var base = null, best = 1e9;
                ws.forEach(function (w) {
                    if (w.d === latest.d) return;
                    var dd = Math.abs(psrHfDayDiff(w.d, target));
                    if (dd < best) { best = dd; base = w; }
                });
                var delta = (base && best <= 45) ? Math.round((latest.kg - base.kg) * 10) / 10 : null;
                if (delta !== null && (delta < -100 || delta > 100)) delta = null;
                facts.weight = { latestKg: Math.round(latest.kg * 10) / 10, deltaKg: delta, asOf: latest.d };
            }
        }
        return (facts.workouts || facts.sleep || facts.weight || facts.restingHr || facts.steps) ? facts : null;
    }
    /* A minimal zip reader, read off the file in slices: the
       end-of-central-directory record and the central directory
       come from the file's tail, and the one entry the parse
       needs is streamed out of the file in bounded pulls
       through the decompressor. (2026-12-08: the first build
       read the whole file with arrayBuffer() and enqueued the
       entry's compressed bytes as one chunk — a real multi-year
       export killed the tab on Johnny's iPhone. The parse is
       now bounded-chunk end to end: peak memory is roughly the
       chunk, whatever the export's size.) */
    var HF_CHUNK = 262144;        // 256 KB pulls off the file
    var HF_MAX_CD = 16777216;     // a central directory past 16 MB is not read
    var HF_MAX_TEXT = 134217728;  // a JSON text past 128 MB is not accumulated
    function psrHfZipIndex(file) {
        var size = file.size;
        var tailLen = Math.min(size, 65558);
        return file.slice(size - tailLen, size).arrayBuffer().then(function (tail) {
            var dv = new DataView(tail), len = tail.byteLength, eocd = -1, i;
            for (i = len - 22; i >= 0; i--) {
                if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
            }
            if (eocd < 0) return null;
            var cdSize = dv.getUint32(eocd + 12, true), cdOff = dv.getUint32(eocd + 16, true);
            if (cdSize > HF_MAX_CD || cdOff + cdSize > size
                || cdSize === 0xFFFFFFFF || cdOff === 0xFFFFFFFF) return null;
            return file.slice(cdOff, cdOff + cdSize).arrayBuffer().then(function (cd) {
                var c = new DataView(cd), off = 0, out = [];
                while (off + 46 <= cd.byteLength && c.getUint32(off, true) === 0x02014b50) {
                    var nlen = c.getUint16(off + 28, true), elen = c.getUint16(off + 30, true), clen = c.getUint16(off + 32, true);
                    out.push({
                        name: new TextDecoder().decode(new Uint8Array(cd, off + 46, nlen)),
                        method: c.getUint16(off + 10, true),
                        csize: c.getUint32(off + 20, true),
                        lho: c.getUint32(off + 42, true),
                    });
                    off += 46 + nlen + elen + clen;
                }
                return out.length ? out : null;
            });
        });
    }
    function psrHfEntryStream(file, e) {
        return file.slice(e.lho, e.lho + 30).arrayBuffer().then(function (lh) {
            var dv = new DataView(lh);
            if (lh.byteLength < 30 || dv.getUint32(0, true) !== 0x04034b50) return null;
            var nlen = dv.getUint16(26, true), elen = dv.getUint16(28, true);
            var start = e.lho + 30 + nlen + elen, end = start + e.csize, pos = start;
            if (e.csize === 0xFFFFFFFF) return null;
            var rs = new ReadableStream({
                pull: function (ctl) {
                    if (pos >= end) { ctl.close(); return undefined; }
                    var nxt = Math.min(end, pos + HF_CHUNK);
                    return file.slice(pos, nxt).arrayBuffer().then(function (b) {
                        pos = nxt;
                        ctl.enqueue(new Uint8Array(b));
                    }).catch(function (err) { ctl.error(err); });
                },
            });
            if (e.method === 8) return rs.pipeThrough(new DecompressionStream('deflate-raw'));
            if (e.method === 0) return rs;
            return null;
        });
    }
    /* Read a stream as text in bounded chunks, yielding to the
       page every 16 chunks so the sheet stays alive on a long
       export. Resolves true when a byte cap was hit (the caller
       treats that as an unreadable file, in the open). */
    function psrHfReadStream(stream, onText, maxBytes) {
        var reader = stream.getReader(), dec = new TextDecoder();
        var seen = 0, chunks = 0;
        function pump() {
            return reader.read().then(function (r) {
                if (r.done) { onText(dec.decode()); return false; }
                seen += r.value ? r.value.byteLength : 0;
                if (maxBytes && seen > maxBytes) {
                    return reader.cancel().then(function () { return true; });
                }
                onText(dec.decode(r.value, { stream: true }));
                chunks++;
                if (chunks % 16 === 0) return new Promise(function (res) { setTimeout(res, 0); }).then(pump);
                return pump();
            });
        }
        return pump();
    }
    function psrHfParseFile(file) {
        var col = psrHfNewCollect();
        return file.slice(0, 4).arrayBuffer().then(function (headBuf) {
            var head = new Uint8Array(headBuf);
            var isZip = head.length >= 2 && head[0] === 0x50 && head[1] === 0x4B;
            if (isZip) {
                return psrHfZipIndex(file).then(function (entries) {
                    if (!entries) return null;
                    var xml = null, json = null;
                    entries.forEach(function (e) {
                        if (!xml && /(^|\/)export\.xml$/i.test(e.name)) xml = e;
                        if (!json && /\.json$/i.test(e.name)) json = e;
                    });
                    if (xml) {
                        return psrHfEntryStream(file, xml).then(function (xs) {
                            if (!xs) return null;
                            var scanner = psrHfAppleScanner(col);
                            return psrHfReadStream(xs, function (t) { scanner.feed(t); })
                                .then(function () { return psrHfSummarize(col, 'apple'); });
                        });
                    }
                    if (json) {
                        return psrHfEntryStream(file, json).then(function (js) {
                            if (!js) return null;
                            var text = '';
                            return psrHfReadStream(js, function (t) { text += t; }, HF_MAX_TEXT)
                                .then(function (over) {
                                    if (over) return null;
                                    psrHfHealthConnect(col, text);
                                    return psrHfSummarize(col, 'healthconnect');
                                });
                        });
                    }
                    return null;
                });
            }
            var name = (file.name || '').toLowerCase();
            if (name.slice(-5) === '.json') {
                var text2 = '';
                return psrHfReadStream(file.stream(), function (t) { text2 += t; }, HF_MAX_TEXT)
                    .then(function (over) {
                        if (over) return null;
                        psrHfHealthConnect(col, text2);
                        return psrHfSummarize(col, 'healthconnect');
                    });
            }
            // A loose export.xml (or any XML the member picked):
            // the Apple scanner decides whether it is one, and it
            // reads the file as a stream — never whole.
            var scanner2 = psrHfAppleScanner(col);
            return psrHfReadStream(file.stream(), function (t) { scanner2.feed(t); })
                .then(function () { return psrHfSummarize(col, 'apple'); });
        });
    }

    /* ---------- the committee review ---------- */
    function psrRvDoseG(s) {
        var m = /([0-9]+(?:\.[0-9]+)?)\s*(mg|g)\b/i.exec(s.dose || '');
        if (!m) return null;
        var v = parseFloat(m[1]);
        return m[2].toLowerCase() === 'mg' ? v / 1000 : v;
    }
    function psrRvDayLifted(p, key) {
        var d = p.days && p.days[key];
        return !!d && (d.entries || []).some(function (e) { return e.kind === 'lift'; });
    }
    function psrRvCompute(p) {
        var today = new Date(), todayKey = psrHxKey(today);
        var well = [], needs = [], steps = [];
        function W(ord, t, by) { well.push({ ord: ord, t: t, by: by }); }
        function C(ord, t, by) { needs.push({ ord: ord, t: t, by: by }); }
        function S(ord, t, by) { steps.push({ ord: ord, t: t, by: by }); }
        var PG = 'Physical Health guidance', TOP = 'The top advice all four committees back';
        var wk = p.weeks[psrHxStandingIdx(p, today)] || { days: [] };
        var sessDays = 0, liftDays = 0, rests = 0, cardio = false;
        (wk.days || []).forEach(function (d) {
            if (!d) return;
            if (d.rest === true) { rests++; return; }
            sessDays++;
            if ((d.lifts || []).length) liftDays++;
            if (/zone\s*2|cardio|run|ride|cycl|bike|swim|row|walk/i.test(d.name || '')) cardio = true;
        });
        var habits = p.habits || [], supps = p.supplements || [], f = p.facts || null;
        var prof = psrProfile(), targetsSet = psrTargetsSet(prof);
        function age(dk) { return psrHfDayDiff(todayKey, dk); }
        function fresh(block) { return !!block && age(block.asOf) <= 30; }
        var staleDate = null;
        if (f) {
            if (age(f.syncedAt) > 30) staleDate = f.syncedAt;
            ['sleep', 'steps', 'restingHr'].forEach(function (k) {
                if (f[k] && age(f[k].asOf) > 30 && (!staleDate || f[k].asOf < staleDate)) staleDate = f[k].asOf;
            });
        }
        var empty = sessDays === 0 && liftDays === 0 && !habits.length && !supps.length && !targetsSet && !f && !(p.days && Object.keys(p.days).length);
        if (empty) return { empty: true, well: [], needs: [], steps: [] };
        /* Movement first — the Physical line's own order. */
        if (liftDays >= 2) W(10, 'Lifting stands in the week — ' + liftDays + ' session days with lifts in the standing week.', PG);
        if (cardio) W(11, 'Cardio stands in the week, beside the lifting.', PG);
        if (liftDays === 0) {
            C(10, 'No lifting in the standing week.', PG);
            S(10, 'Put the first lifting session in the week — the committee’s first line is daily movement and lifting, 2–3 times a week.', PG);
        }
        /* The process: a written plan, kept. Adherence is
           judged only over the days the tracker has actually
           seen the plan stand — from the earliest dated trace
           on the record (a log entry or a habit tick), at most
           four weeks back — and only once that window holds a
           full week: a plan made today has failed nothing yet. */
        var seen = null;
        Object.keys(p.log || {}).forEach(function (k) { if (!seen || k < seen) seen = k; });
        Object.keys(p.days || {}).forEach(function (k) { if (!seen || k < seen) seen = k; });
        habits.forEach(function (hb) { (hb.ticks || []).forEach(function (t) { if (!seen || t < seen) seen = t; }); });
        var planned = 0, logged = 0, fromKey = null;
        if (seen) {
            var floorKey = psrHxKey(psrHfAddDays(today, -27));
            fromKey = seen > floorKey ? seen : floorKey;
            if (psrHfDayDiff(todayKey, fromKey) >= 6) {
                for (var di = psrHfDayDiff(todayKey, fromKey); di >= 0; di--) {
                    var d = psrHfAddDays(today, -di), key = psrHxKey(d);
                    var wkk = p.weeks[psrHxStandingIdx(p, d)];
                    if (!wkk) continue;
                    var day = (wkk.days || [])[(d.getDay() + 6) % 7];
                    if (day && day.rest !== true) { planned++; if (p.log[key] || psrRvDayLifted(p, key)) logged++; }
                }
            }
        }
        /* Movement as told: the dictation log is evidence of
           what he actually did, read beside the plan. Three or
           more of the last 7 days carrying an activity, a lift
           or the sauna is daily movement standing in the record
           itself. [PG "Move daily"] */
        var actDays = 0;
        for (var ai = 0; ai < 7; ai++) {
            var ak = psrHxKey(psrHfAddDays(today, -ai));
            var ae = (p.days && p.days[ak] && p.days[ak].entries) || [];
            if (ae.some(function (e) { return e.kind === 'activity' || e.kind === 'lift' || e.kind === 'sauna'; })) actDays++;
        }
        if (actDays >= 3) W(12, 'Movement stands in what you told — activity, lifting or sauna on ' + actDays + ' of the last 7 days, in your own told record.', PG);
        if (planned >= 4 && logged / planned >= 0.75) W(40, 'The written process is being kept — ' + logged + ' of ' + planned + ' planned sessions logged since ' + psrHfFmtDay(fromKey) + '.', TOP);
        if (planned >= 4 && logged / planned < 0.5) {
            C(40, 'The plan is written but not kept — ' + logged + ' of ' + planned + ' planned sessions logged since ' + psrHfFmtDay(fromKey) + '.', 'BJ Fogg');
            S(40, 'Make the next step tiny, and anchor it to something already done — his recorded form: “After I pour my coffee, I will…”', 'BJ Fogg');
        }
        /* Rotation and recovery. */
        if (p.weeks.length >= 2) W(45, 'The plan rotates — ' + p.weeks.length + ' week variants in the rotation.', PG);
        else if (sessDays > 0) S(45, 'Add a Week B to the rotation — a second week is how the periodize line takes shape: base, build, peak, recover; rotate focus.', PG);
        if (rests >= 1) W(50, 'Rest is in the plan — ' + rests + (rests === 1 ? ' rest day' : ' rest days') + ' in the standing week.', PG);
        if (sessDays >= 5 && rests === 0) {
            C(50, 'No rest in a full week — ' + sessDays + ' session days and no rest day.', PG);
            S(50, 'Give the week a rest day — recovery is part of the plan, not a break from it.', PG);
        }
        /* Food: protein in the committee's numbers, and the
           supplement list read against what is recorded. */
        if (targetsSet) {
            var kg = (prof.weightLb || 0) * 0.45359237;
            if (kg > 0) S(20, 'Protein, in the committee’s numbers: at ' + prof.weightLb + ' lb, about ' + Math.round(1.2 * kg) + '–' + Math.round(1.6 * kg) + ' g a day — enough protein, spread across the day.', 'Dr. Stuart Phillips · Physical Health guidance');
        }
        supps.forEach(function (s) {
            var nm = (s.name || '').toLowerCase();
            if (nm.indexOf('creatine') !== -1) {
                var g = psrRvDoseG(s);
                if (g !== null && g >= 3 && g <= 5) W(20, 'Creatine at the committee’s amount — about 3–5 g a day is the recorded range, for muscle and strength.', 'My Health Committee — where they agree');
                else S(20, g === null
                    ? 'Creatine’s recorded amount is about 3–5 g a day — this listing gives no dose.'
                    : 'Creatine’s recorded amount is about 3–5 g a day — this listing reads ' + g + ' g.', 'My Health Committee — where they agree');
            }
            if (nm.indexOf('vitamin d') !== -1 || nm === 'd3' || nm.indexOf('cholecalciferol') !== -1) {
                S(21, 'Vitamin D: the guidance is to supplement only when the level is low — know the number from bloodwork, not guesswork.', PG);
            }
            if ((nm.indexOf('multivitamin') !== -1 || nm.indexOf('multi-vitamin') !== -1 || nm.indexOf('multi vitamin') !== -1)
                && !/week|month|needed|occasion/i.test(s.when || '')) {
                S(22, 'On “' + s.name + '”, the committee does not agree — a daily multivitamin stays a split question, so this reads as information, not approval.', 'My Health Committee — where they disagree');
            }
            if (nm.indexOf('magnesium') !== -1 && nm.indexOf('glycinate') !== -1) {
                S(23, 'On “' + s.name + '”, the committee does not agree — magnesium glycinate for sleep stays a split question, so this reads as information, not approval.', 'My Health Committee — where they disagree');
            }
        });
        /* Sleep and daily movement — from the import, and only
           while the import is fresh enough to speak of now. */
        if (f && f.sleep && fresh(f.sleep)) {
            if (f.sleep.avgMin >= 420 && f.sleep.avgMin <= 480) W(60, 'Sleep is in the committee’s range — ' + psrHfDur(f.sleep.avgMin) + ' a night over the last ' + f.sleep.nights + ' nights.', PG);
            else if (f.sleep.avgMin < 420) {
                C(60, 'Sleep runs short — ' + psrHfDur(f.sleep.avgMin) + ' a night over the last ' + f.sleep.nights + ' nights, under the committee’s 7–8 hours.', PG);
                S(60, 'Guard the night first — 7–8 hours on a consistent schedule is the committee’s foundation.' + (sessDays >= 4 ? ' In heavy training blocks, Dr. Cheri Mah’s recorded standard is 8–10 hours in bed.' : ''), sessDays >= 4 ? PG + ' · Dr. Cheri Mah' : PG);
            }
        }
        if (f && f.steps && fresh(f.steps)) {
            if (f.steps.avg >= 7000) W(70, 'Daily movement is up where it counts — ' + f.steps.avg.toLocaleString('en-US') + ' steps a day, in the 7,000–8,000 range where the benefit flattens.', 'Dr. I-Min Lee');
            else S(70, 'Add 1,000–2,000 steps to the current baseline first — from ' + f.steps.avg.toLocaleString('en-US') + ' a day, any increase helps.', 'Dr. I-Min Lee');
        }
        /* Connection and stillness — the member's own habit
           words are what is read. */
        var connDone = false, stillDone = false;
        habits.forEach(function (hb) {
            var nm = (hb.name || '');
            if (!connDone && /\b(friends?|family|call|calling|visit|visiting|club|community|church|volunteer|volunteering|social)\b/i.test(nm)) { W(30, 'Connection stands in the plan — a habit keeps people in the week.', PG); connDone = true; }
            if (!stillDone && /meditat|prayer|pray|stillness|breath|journal|gratitude|mindful/i.test(nm)) { W(80, 'A daily stillness practice stands in the plan.', 'Spiritual Health guidance'); stillDone = true; }
        });
        /* The numbers worth knowing. */
        if (f && f.restingHr && fresh(f.restingHr)) {
            W(90, 'The numbers are being tracked — resting heart rate comes in with the import.', PG);
        }
        /* What is missing is named, never filled. */
        if (!targetsSet) S(100, 'Set your nutrition targets in Cooking — the committee reads the plan against them.', 'My Health Committee');
        if (!f) S(101, 'Connect your health app — sleep and daily movement are lines the committee cannot read from the plan alone.', 'My Health Committee');
        if (f && staleDate) S(102, 'Sync again — the imported facts date from ' + psrHfFmtDay(staleDate) + ', and the committee reads them as of that date.', 'My Health Committee');
        function byOrd(a, b) { return a.ord - b.ord; }
        well.sort(byOrd); needs.sort(byOrd); steps.sort(byOrd);
        return { empty: false, well: well, needs: needs, steps: steps };
    }
    function psrRvSection(title, pts) {
        var h = '<div class="psr-rv-h">' + title + '</div>';
        if (!pts.length) return h + '<p class="psr-hx-plain">Nothing here yet.</p>';
        return h + pts.map(function (pt) {
            return '<div class="psr-rv-pt"><div class="psr-line">' + esc(pt.t) + '</div><div class="psr-rv-by">' + esc(pt.by) + '</div></div>';
        }).join('');
    }
    function psrRvHTML(p) {
        var r = psrRvCompute(p);
        var cls = 'psr-sec' + (psrRvFresh ? ' psr-rv-fresh' : '');
        psrRvFresh = false;
        var h = '<div class="' + cls + '"><div class="psr-card-head"><span class="psr-card-title">Committee review</span><span class="psr-card-state">My Health Committee</span></div>';
        if (r.empty) {
            return h + '<p class="psr-hx-plain">The committee reads the whole picture, in its own order:</p>'
                + '<div class="psr-rv-looks">'
                + '<div class="psr-line">· The week’s movement and lifting</div>'
                + '<div class="psr-line">· Food — mostly whole, minimally processed; enough protein, spread across the day</div>'
                + '<div class="psr-line">· Sleep and recovery</div>'
                + '<div class="psr-line">· Daily movement</div>'
                + '<div class="psr-line">· Connection and stillness</div>'
                + '<div class="psr-line">· The numbers worth knowing — blood pressure, blood sugar, cholesterol, vitamin D</div>'
                + '</div>'
                + '<p class="psr-line" style="margin-top:8px">First step: put this week’s sessions in the plan above — the committee’s first line is daily movement and lifting.</p></div>';
        }
        return h + psrRvSection('What’s going well', r.well)
            + psrRvSection('What needs work', r.needs)
            + psrRvSection('Next steps', r.steps)
            + '</div>';
    }

    /* ================================================================
       Dictation log (2026-12-08): the Health tab's front door.
       Johnny does not keep a weekly plan and will not manage
       forms — he tells the day ("I played 30 minutes of
       basketball, I lifted chest, triceps, legs, core, and then
       did the sauna. I had my creatine…") and it becomes a clean
       structured record for that day, stored on the same health
       payload as a new optional field:

         days: { 'YYYY-MM-DD': { entries: [entry, …] } }
         entry: { id, kind, text, min?, name?, sets?, reps?,
                  weight? }   kind: activity | lift | sauna |
                  supplement | meal | note

       The parser below is deterministic and runs on this device
       only — no service is called. It is conservative on
       purpose: a detail he did not state stays ABSENT (never
       estimated, never filled), and a phrase it cannot place
       becomes a note line in his own words rather than a guess
       in a wrong bucket. Caps are the Worker's own (the Probe 4
       discipline): 56 day keys kept, 24 entries a day, a line's
       text 120 chars, a name 80 — the client slices and stops
       at them, so a payload the store would refuse can never
       be built. Days older than the 56-day window are pruned
       at every save, beside the tracker's own pruning.
       ================================================================ */
    var psrDlOpen = {};       // dateKey -> a past day's lines stand open
    var psrDlEdit = null;     // 'dateKey:entryId' whose line is being edited
    var psrDlText = '';       // the dictate box's unsaved words
    var psrDlRecog = null;    // the live recognition, when listening
    var psrDlBase = '', psrDlFinals = '', psrDlListening = false;

    var DL_GROUPS = ['chest', 'triceps', 'biceps', 'back', 'legs', 'leg', 'core', 'shoulders', 'shoulder', 'glutes', 'arms', 'upper body', 'lower body', 'full body', 'push', 'pull', 'abs', 'calves', 'quads', 'hamstrings'];
    var DL_LIFTS = ['romanian deadlift', 'incline bench', 'leg press', 'lat pulldown', 'overhead press', 'shoulder press', 'bench press', 'barbell row', 'hip thrust', 'leg extension', 'leg curl', 'tricep extension', 'kettlebell swings', 'cable fly', 'pull ups', 'pull-ups', 'pullups', 'chin ups', 'push ups', 'push-ups', 'pushups', 'deadlift', 'deadlifts', 'bench', 'squat', 'squats', 'lunges', 'lunge', 'curls', 'curl', 'dips', 'plank', 'flyes', 'rows', 'pulldown'];
    var DL_ACTS = [['basketball', 'Basketball'], ['soccer', 'Soccer'], ['pickleball', 'Pickleball'], ['tennis', 'Tennis'], ['golf', 'Golf'], ['yoga', 'Yoga'], ['pilates', 'Pilates'], ['swimming', 'Swimming'], ['swam', 'Swimming'], ['swim', 'Swimming'], ['hiking', 'Hiking'], ['hike', 'Hiking'], ['running', 'Running'], ['ran', 'Running'], ['run', 'Running'], ['jogging', 'Running'], ['jog', 'Running'], ['cycling', 'Cycling'], ['biking', 'Cycling'], ['bike', 'Cycling'], ['walking', 'Walking'], ['walked', 'Walking'], ['walk', 'Walking'], ['rowing', 'Rowing'], ['kayaking', 'Kayaking'], ['climbing', 'Climbing'], ['stretching', 'Stretching'], ['stretched', 'Stretching'], ['mobility', 'Mobility'], ['dancing', 'Dancing'], ['gardening', 'Gardening']];
    var DL_SUPPS = [['magnesium glycinate', 'Magnesium glycinate'], ['vitamin d3', 'Vitamin D3'], ['vitamin d', 'Vitamin D'], ['vitamin c', 'Vitamin C'], ['vitamin b12', 'Vitamin B12'], ['fish oil', 'Fish oil'], ['omega-3', 'Omega-3'], ['omega 3', 'Omega-3'], ['protein powder', 'Protein powder'], ['protein shake', 'Protein shake'], ['multivitamin', 'Multivitamin'], ['multi-vitamin', 'Multivitamin'], ['creatine', 'Creatine'], ['magnesium', 'Magnesium'], ['collagen', 'Collagen'], ['electrolytes', 'Electrolytes'], ['probiotic', 'Probiotic'], ['ashwagandha', 'Ashwagandha'], ['turmeric', 'Turmeric'], ['whey', 'Whey protein'], ['zinc', 'Zinc'], ['b12', 'Vitamin B12'], ['iron', 'Iron']];
    /* Form words: the second half of a spoken compound
       supplement name ("zinc picolinate", "creatine
       monohydrate"). A recognised supplement name may extend
       over a bounded run of these (up to three) so the spoken
       compound is ONE entry under its full spoken name, and a
       dose stated after the form word still stands beside the
       name it belongs to. (Fix round 2, 2026-12-08.) */
    var DL_FORM_WORDS = ['citrate', 'glycinate', 'bisglycinate', 'picolinate', 'monohydrate', 'hydrochloride', 'oxide', 'sulfate', 'sulphate', 'chloride', 'taurate', 'malate', 'chelate', 'chelated', 'threonate', 'carbonate', 'gluconate', 'ascorbate', 'phosphate', 'fumarate', 'orotate', 'glycerophosphate', 'liposomal', 'phytosome'];
    function psrDlDoseUnit(u) { return u === 'iu' ? 'IU' : u; }

    function psrDlTitle(s) {
        return String(s || '').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }
    function psrDlCap1(s) {
        s = String(s || '');
        return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
    }
    function psrDlWord(low, kw) {
        return new RegExp('\\b' + kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(low);
    }
    /* Strip the speaking verbs and filler from a phrase's head,
       twice over ("I lifted…", "did the…"), leaving the thing
       itself. Used only to NAME an entry — the words he said
       are never rewritten anywhere else. */
    function psrDlCleanName(s) {
        var out = String(s || '').replace(/\s+/g, ' ').trim(), i;
        for (i = 0; i < 2; i++) {
            var nxt = out.replace(/^(i\s+)?(did|do|done|lifted|lift|played|play|went|got|took|take|taken|had|ate|eat|performed|hit|used|use)\s+/i, '')
                .replace(/^(the|a|an|my|some|on)\s+/i, '');
            if (nxt === out) break;
            out = nxt;
        }
        return out.trim();
    }
    function psrDlEntry(kind, text, extra) {
        var e = { id: psrHxNewId('e'), kind: kind, text: String(text || '').slice(0, 120) };
        if (extra) {
            if (typeof extra.min === 'number') e.min = extra.min;
            if (extra.name) e.name = String(extra.name).slice(0, 80);
            if (typeof extra.sets === 'number') e.sets = extra.sets;
            if (typeof extra.reps === 'number') e.reps = extra.reps;
            if (typeof extra.weight === 'number') e.weight = extra.weight;
        }
        return e;
    }
    function psrDlLiftText(name, sets, reps, weight, unit) {
        var t = name;
        if (typeof sets === 'number' && typeof reps === 'number') t += ' · ' + sets + ' × ' + reps;
        if (typeof weight === 'number') t += ' · ' + psrHxNum(weight) + ' ' + unit;
        return t;
    }
    /* A duration is read once, off the words that state it
       ("30 minutes", "an hour", "half an hour"); the words come
       out of the phrase so the rest can be read clean. */
    function psrDlDuration(s) {
        var m = /(\d+(?:\.\d+)?)\s*(hours?|hrs?)\b/i.exec(s);
        if (m) return { min: Math.min(1440, Math.max(1, Math.round(parseFloat(m[1]) * 60))), rest: s.replace(m[0], ' ') };
        m = /(\d+(?:\.\d+)?)\s*(minutes?|mins?)\b/i.exec(s);
        if (m) return { min: Math.min(1440, Math.max(1, Math.round(parseFloat(m[1])))), rest: s.replace(m[0], ' ') };
        if (/\bhalf an hour\b/i.test(s)) return { min: 30, rest: s.replace(/\bhalf an hour\b/i, ' ') };
        if (/\ban hour\b/i.test(s)) return { min: 60, rest: s.replace(/\ban hour\b/i, ' ') };
        return { min: null, rest: s };
    }
    function psrDlClassify(s, unit, inList) {
        var low = ' ' + s.toLowerCase() + ' ';
        var hasComma = s.indexOf(',') !== -1;
        /* What the phrase names, found once and used by several
           rules below — each with the place it was spoken, so
           the record keeps his order. */
        var saunaHit = /\bsauna\b/i.test(s);
        var actHits = [];
        DL_ACTS.forEach(function (a) {
            if (psrDlWord(low, a[0]) && !actHits.some(function (h) { return h[1] === a[1]; })) {
                actHits.push([low.indexOf(a[0]), a[1]]);
            }
        });
        /* Supplement matches carry their spans, and matching is
           longest-match / non-overlapping across the whole
           vocabulary: "magnesium glycinate" is ONE stated
           supplement — its substring "magnesium" does not mint
           a second entry from the same words, and "vitamin b12"
           likewise swallows its own "b12". One stated name,
           exactly one entry. (Fix round, 2026-12-08.) */
        var suppCand = [];
        DL_SUPPS.forEach(function (a) {
            var mm = new RegExp('\\b' + a[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').exec(low);
            if (mm) suppCand.push([mm.index - 1, a[1], mm.index - 1 + mm[0].length]);
        });
        suppCand.sort(function (x, y) { return (y[2] - y[0]) - (x[2] - x[0]) || x[0] - y[0]; });
        var suppSpans = [];
        suppCand.forEach(function (c) {
            if (!suppSpans.some(function (sp) { return c[0] < sp[2] && sp[0] < c[2]; })
                && !suppSpans.some(function (sp) { return sp[1] === c[1]; })) suppSpans.push(c);
        });
        suppSpans.sort(function (x, y) { return x[0] - y[0]; });
        /* Extend each span over a bounded run of form words
           that follows it, so the span covers the whole spoken
           compound ("creatine monohydrate"), not only the
           vocabulary head. The entry then carries the full
           spoken name, and the dose search below measures
           adjacency from the end of the spoken phrase. Form
           words past the bound are kept on the span (index 3)
           so the caller can land them as a note rather than
           lose them. (Fix round 2, 2026-12-08.) */
        suppSpans.forEach(function (sp) {
            var ext = sp[2], nForm = 0, fm;
            while (nForm < 3 && (fm = /^\s+([a-z][a-z-]*)\b/i.exec(s.slice(ext)))) {
                if (DL_FORM_WORDS.indexOf(fm[1].toLowerCase()) === -1) break;
                ext += fm[0].length; nForm++;
            }
            sp[3] = '';
            if (nForm) {
                sp[1] = psrDlCap1(s.slice(sp[0], ext));
                sp[2] = ext;
                var left = [], lf;
                var scan = ext;
                while ((lf = /^\s+([a-z][a-z-]*)\b/i.exec(s.slice(scan)))) {
                    if (DL_FORM_WORDS.indexOf(lf[1].toLowerCase()) === -1) break;
                    left.push(lf[1]); scan += lf[0].length;
                }
                if (left.length) sp[3] = left.join(' ');
            }
        });
        var suppHits = suppSpans.map(function (sp) { return [sp[0], sp[1]]; });
        var liftHit = null;
        for (var li = 0; li < DL_LIFTS.length; li++) {
            if (psrDlWord(low, DL_LIFTS[li])) { liftHit = DL_LIFTS[li]; break; }
        }
        /* Lifts with their numbers, exactly as stated — a number
           he did not say is never supplied. */
        if (!hasComma) {
            var m1 = /^(.+?)\s+(\d+(?:\.\d+)?)\s*(?:lbs?|kg)?\s+for\s+(\d+)\s+sets?\s+of\s+(\d+)(?:\s+reps?)?$/i.exec(s);
            if (m1) {
                var n1 = psrDlCleanName(m1[1]);
                if (n1 && n1.split(' ').length <= 5) {
                    return [psrDlEntry('lift', psrDlLiftText(psrDlTitle(n1), parseInt(m1[3], 10), parseInt(m1[4], 10), parseFloat(m1[2]), unit),
                        { name: psrDlTitle(n1), sets: Math.min(50, parseInt(m1[3], 10)), reps: Math.min(1000, parseInt(m1[4], 10)), weight: Math.min(100000, parseFloat(m1[2])) })];
                }
            }
            var m2 = /^(.+?)\s+(\d+)\s+sets?\s+of\s+(\d+)(?:\s+reps?)?(?:\s+(?:at|@)\s*(\d+(?:\.\d+)?)\s*(?:lbs?|kg)?)?$/i.exec(s);
            if (m2) {
                var n2 = psrDlCleanName(m2[1]);
                if (n2 && n2.split(' ').length <= 5) {
                    var w2 = m2[4] !== undefined ? Math.min(100000, parseFloat(m2[4])) : undefined;
                    return [psrDlEntry('lift', psrDlLiftText(psrDlTitle(n2), parseInt(m2[2], 10), parseInt(m2[3], 10), w2, unit),
                        { name: psrDlTitle(n2), sets: Math.min(50, parseInt(m2[2], 10)), reps: Math.min(1000, parseInt(m2[3], 10)), weight: w2 })];
                }
            }
            var m3 = /^(.+?)\s+(\d+(?:\.\d+)?)\s*(lbs?|kg)?$/i.exec(s);
            if (m3) {
                var n3 = psrDlCleanName(m3[1]);
                var nl3 = ' ' + n3.toLowerCase() + ' ';
                var known = DL_LIFTS.some(function (kw) { return psrDlWord(nl3, kw); })
                    || DL_GROUPS.indexOf(n3.toLowerCase()) !== -1
                    || /\bmachine$/i.test(n3) || !!m3[3];
                if (n3 && n3.split(' ').length <= 5 && known) {
                    var w3 = Math.min(100000, parseFloat(m3[2]));
                    return [psrDlEntry('lift', psrDlLiftText(psrDlTitle(n3), undefined, undefined, w3, unit),
                        { name: psrDlTitle(n3), weight: w3 })];
                }
            }
        }
        /* Lift groups, as he groups them ("chest, triceps, legs,
           core") — every item in the list a group word, or the
           whole list is not read as groups at all. A lone group
           word inside a list reads as a group too. */
        var items = s.split(/\s*,\s*|\s+and\s+/).map(function (x) { return psrDlCleanName(x).toLowerCase(); })
            .filter(function (x) { return !!x; });
        if (items.length >= 2 && items.every(function (x) { return DL_GROUPS.indexOf(x) !== -1; })) {
            return items.map(function (x) { return psrDlEntry('lift', psrDlTitle(x), { name: psrDlTitle(x) }); });
        }
        if (items.length === 1) {
            var hadDay = /\sday$/.test(items[0]);
            var g1 = items[0].replace(/\s+day$/, '');
            if (DL_GROUPS.indexOf(g1) !== -1 && (inList || hadDay || /lift|did|train|work/i.test(s))) {
                var gn = hadDay ? psrDlTitle(items[0]) : psrDlTitle(g1);
                return [psrDlEntry('lift', gn, { name: gn })];
            }
        }
        /* A meal, when it is named: an occasion or a had/ate
           lead, an actual item after it, and nothing else the
           phrase names (a supplement or an activity in the same
           phrase is read as itself, below or by parts). A
           mention of meals with nothing named ("a couple
           meals") is not a meal — it stays a note, in his words. */
        var occ = /\b(breakfast|lunch|dinner|supper|snack)\b/i.exec(s);
        if ((occ || /^\s*(i\s+)?(had|ate|eat|eaten)\b/i.test(s))
            && !saunaHit && !actHits.length && !suppHits.length && !liftHit) {
            var rest = ' ' + s + ' ';
            rest = rest.replace(/^\s*for\s+/i, ' ');
            rest = rest.replace(/\b(breakfast|lunch|dinner|supper|snack)\b/i, ' ');
            rest = rest.replace(/^\s*(i\s+)?(had|ate|eat|eaten)\s+/i, ' ');
            rest = rest.replace(/^\s*was\s+/i, ' ').replace(/\s+for\s*$/i, ' ');
            rest = rest.replace(/\s+/g, ' ').trim();
            if (rest && !/^(a couple( of)?|some|a few)?\s*(meals?|food|things?|stuff)$/i.test(rest)) {
                var oName = occ ? psrDlTitle(occ[1].toLowerCase()) : null;
                return [psrDlEntry('meal', (oName ? oName + ' — ' : '') + psrDlCap1(rest), { name: oName || psrDlCap1(rest) })];
            }
            return [psrDlEntry('note', psrDlCap1(s), {})];
        }
        /* A comma list that is none of the above: read its parts
           one by one (each part reads its own duration). A part
           that is only a dose ("5 g") belongs to the supplement
           line just before it. If no part places, the whole
           phrase stays together as one note. */
        if (hasComma) {
            var parts = s.split(/\s*,\s*/), sub = [], anyPlaced = false;
            parts.forEach(function (pt) {
                if (!pt.trim()) return;
                var dm = /^(\d+(?:\.\d+)?)\s*(mg|mcg|g|iu)$/i.exec(pt.trim());
                var last = sub[sub.length - 1];
                if (dm && last && last.kind === 'supplement') {
                    last.text = (last.text + ' · ' + dm[1] + ' ' + psrDlDoseUnit(dm[2].toLowerCase())).slice(0, 120);
                    anyPlaced = true;
                    return;
                }
                var r = psrDlSegment(pt, unit, true);
                r.forEach(function (e) { if (e.kind !== 'note') anyPlaced = true; });
                sub = sub.concat(r);
            });
            if (anyPlaced) return sub;
            return [psrDlEntry('note', psrDlCap1(s), {})];
        }
        /* An "and" list inside one phrase ("squats and
           deadlifts", "creatine and 2 eggs"): every part is
           read on its own, so every named thing lands with
           only its own numbers — bench's 225 never bleeds
           onto squats — and a part that places nothing stands
           as a note line in his words for that part, never
           dropped. A dose-only part joins the supplement line
           just before it, as in the comma rule above. If no
           part places at all, the phrase is not split — it
           stays one note, whole, below. (Fix round,
           2026-12-08: this closes the silent-drop class for
           list parts — the single-lift and word-hit rules
           under it return only the first or placed hits of
           the whole phrase and used to swallow the rest.) */
        if (/\s+and\s+/i.test(s)) {
            var aParts = s.split(/\s+and\s+/i), aOut = [], aPlaced = false;
            aParts.forEach(function (pt) {
                pt = pt.trim();
                if (!pt) return;
                var dmA = /^(\d+(?:\.\d+)?)\s*(mg|mcg|g|iu)$/i.exec(pt);
                var lastA = aOut[aOut.length - 1];
                if (dmA && lastA && lastA.kind === 'supplement') {
                    lastA.text = (lastA.text + ' · ' + dmA[1] + ' ' + psrDlDoseUnit(dmA[2].toLowerCase())).slice(0, 120);
                    aPlaced = true;
                    return;
                }
                var rA = psrDlClassify(pt, unit, true);
                rA.forEach(function (e) { if (e.kind !== 'note') aPlaced = true; });
                aOut = aOut.concat(rA);
            });
            if (aPlaced) return aOut;
        }
        /* Sauna, activities and supplements — the words he used
           are the record, in the order he said them; several
           can share one phrase. */
        if (saunaHit || actHits.length || suppHits.length) {
            var timed = [];
            if (saunaHit) timed.push([low.indexOf('sauna'), psrDlEntry('sauna', 'Sauna', { name: 'Sauna' })]);
            actHits.forEach(function (h) { timed.push([h[0], psrDlEntry('activity', h[1], { name: h[1] })]); });
            timed.sort(function (a, b) { return a[0] - b[0]; });
            var outA = timed.map(function (x) { return x[1]; });
            /* A stated dose joins the supplement it stands
               beside — directly before or after its spoken
               name (span already extended over any form words),
               with only space between — for mg as for g, and
               IU alongside them (the dose units are mg|mcg|g|iu
               everywhere in this parser; lb/kg are weights and
               min/hr are durations, not doses). Each dose joins
               one supplement, the one it touches. A dose that
               still cannot join — words it does not recognise
               stand between it and the name — lands as a note
               line carrying those words and the dose in his
               words, so a stated dose never vanishes. Form
               words past the extension bound note-land the
               same way. (Fix round 2, 2026-12-08.) */
            var doseList = [], dmD, doseRe = /(\d+(?:\.\d+)?)\s*(mg|mcg|g|iu)\b/gi;
            while ((dmD = doseRe.exec(s)) !== null) doseList.push([dmD.index, dmD.index + dmD[0].length, dmD[1], psrDlDoseUnit(dmD[2].toLowerCase()), false]);
            suppSpans.forEach(function (sp) {
                var dTxt = '';
                doseList.forEach(function (dz) {
                    if (dTxt || dz[4]) return;
                    var gap = dz[0] >= sp[2] ? s.slice(sp[2], dz[0]) : (dz[1] <= sp[0] ? s.slice(dz[1], sp[0]) : null);
                    if (gap !== null && !gap.trim()) { dTxt = ' · ' + dz[2] + ' ' + dz[3]; dz[4] = true; }
                });
                outA.push(psrDlEntry('supplement', sp[1] + dTxt, { name: sp[1] }));
            });
            doseList.forEach(function (dz) {
                if (dz[4]) return;
                var prev = null, next = null;
                suppSpans.forEach(function (sp) {
                    if (sp[2] <= dz[0]) prev = sp;
                    if (!next && sp[0] >= dz[1]) next = sp;
                });
                if (prev && dz[0] - prev[2] <= 48) {
                    var remA = s.slice(prev[2], dz[1]).trim();
                    if (remA && !/[,:;]/.test(remA) && /\s/.test(remA)) { outA.push(psrDlEntry('note', psrDlCap1(remA), {})); prev[5] = true; }
                } else if (!prev && next && next[0] - dz[1] <= 24) {
                    var remB = s.slice(dz[0], next[0]).trim();
                    if (remB && !/[,:;]/.test(remB) && /\s/.test(remB)) outA.push(psrDlEntry('note', psrDlCap1(remB), {}));
                }
            });
            /* Form words past the extension bound land as a
               note unless the dose salvage above already
               carried them (its remainder starts at the
               extended span's end, so it includes them). */
            suppSpans.forEach(function (sp) {
                if (sp[3] && !sp[5]) outA.push(psrDlEntry('note', psrDlCap1(sp[3]), {}));
            });
            return outA;
        }
        /* One named lift with no numbers ("bench press"). */
        if (liftHit) {
            var ln = psrDlTitle(liftHit);
            return [psrDlEntry('lift', ln, { name: ln })];
        }
        return [psrDlEntry('note', psrDlCap1(s), {})];
    }
    function psrDlSegment(raw, unit, inList) {
        var orig = String(raw || '').replace(/\s+/g, ' ').trim();
        if (!orig) return [];
        /* With commas, each part reads its own duration; without,
           the phrase's duration is read here and belongs to its
           one timed thing. With two timed things and one
           duration, which one it timed is not stated — so it
           stays off both. */
        var dur = { min: null, rest: orig };
        if (orig.indexOf(',') === -1) dur = psrDlDuration(orig);
        var s = dur.rest.replace(/\s+/g, ' ').replace(/^\s*for\s+(?=(a|the|my)\b)/i, '').trim();
        var out = psrDlClassify(s, unit, inList);
        if (dur.min !== null) {
            var timed = out.filter(function (e) { return (e.kind === 'activity' || e.kind === 'sauna') && typeof e.min !== 'number'; });
            if (timed.length === 1) {
                timed[0].min = dur.min;
                timed[0].text = timed[0].text + ' · ' + dur.min + ' min';
            }
        }
        return out;
    }
    /* The whole telling -> the day's new entries. Sentences,
       then "and then" / "then" turns, are the seams he speaks
       in. Nothing here calls out; the same words always parse
       to the same record. */
    function psrDlParse(text) {
        var unit = psrHxState().unit;
        var out = [];
        String(text || '').split(/(?:[.!?](?=\s|$)|[;\n])+/).forEach(function (sent) {
            sent.split(/\s+and then\s+|\s+then\s+/i).forEach(function (q) {
                out = out.concat(psrDlSegment(q, unit));
            });
        });
        return out.slice(0, 24);
    }

    /* ---------- patterns: the layout of how he runs his life ----------
       Read from the dictation log alone — the plan log's weights
       already stand in Exercise's Recent trail, and one source
       keeps every count below honest to what it says. Window:
       the last 28 days. A line stands only when the thing it
       describes was told at least 3 times AND at least 3 days
       in the window carry entries: nothing is read from a day
       or two. Descriptive only — what happened, counted. */
    function psrPtRate(n) {
        var r = Math.round((n / 4) * 10) / 10;
        return (r % 1 === 0) ? String(r) : r.toFixed(1);
    }
    function psrPtCompute(p) {
        var days = p.days || {}, today = new Date(), tk = psrHxKey(today);
        var floor = psrHxKey(psrHfAddDays(today, -27));
        var keys = Object.keys(days).filter(function (k) { return k >= floor && k <= tk; }).sort();
        var D = keys.length;
        var acts = {}, lifts = {}, suppDays = {}, mealDays = 0, mealCount = 0, meals = {};
        var saunaN = 0, saunaMins = [];
        keys.forEach(function (k) {
            var seenMeal = false;
            (days[k].entries || []).forEach(function (e) {
                if (e.kind === 'activity' && e.name) acts[e.name] = (acts[e.name] || 0) + 1;
                if (e.kind === 'lift' && e.name) {
                    var L = lifts[e.name] || (lifts[e.name] = { n: 0, ws: [] });
                    L.n++;
                    if (typeof e.weight === 'number') L.ws.push(e.weight);
                }
                if (e.kind === 'sauna') { saunaN++; if (typeof e.min === 'number') saunaMins.push(e.min); }
                if (e.kind === 'supplement' && e.name) {
                    var sd = suppDays[e.name] || (suppDays[e.name] = {});
                    sd[k] = 1;
                }
                if (e.kind === 'meal') {
                    mealCount++; seenMeal = true;
                    var mk = (e.text || '').toLowerCase();
                    var M = meals[mk] || (meals[mk] = { n: 0, text: e.text });
                    M.n++;
                }
            });
            if (seenMeal) mealDays++;
        });
        var lines = [];
        if (D >= 3) {
            function byCount(a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); }
            Object.keys(acts).map(function (k) { return [k, acts[k]]; }).filter(function (x) { return x[1] >= 3; }).sort(byCount)
                .forEach(function (x) { lines.push(x[0] + ' — ' + x[1] + ' times in the last 4 weeks · about ' + psrPtRate(x[1]) + '× a week'); });
            Object.keys(lifts).map(function (k) { return [k, lifts[k]]; }).filter(function (x) { return x[1].n >= 3; })
                .sort(function (a, b) { return b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1); })
                .forEach(function (x) {
                    var t = x[0] + ' — ' + x[1].n + ' times in the last 4 weeks';
                    var ws = x[1].ws;
                    if (ws.length) {
                        var lo = Math.min.apply(null, ws), hi = Math.max.apply(null, ws);
                        t += ' · last ' + psrHxNum(ws[ws.length - 1]) + ' ' + p.unit;
                        if (ws.length > 1 && lo !== hi) t += ', range ' + psrHxNum(lo) + '–' + psrHxNum(hi) + ' ' + p.unit;
                    }
                    lines.push(t);
                });
            if (saunaN >= 3) {
                var st = 'Sauna — ' + saunaN + ' times in the last 4 weeks';
                if (saunaMins.length >= 3) {
                    var sm = saunaMins.slice().sort(function (a, b) { return a - b; });
                    st += ' · usually ' + sm[Math.floor(sm.length / 2)] + ' min';
                }
                lines.push(st);
            }
            Object.keys(suppDays).map(function (k) { return [k, Object.keys(suppDays[k]).length]; })
                .filter(function (x) { return x[1] >= 3; }).sort(byCount)
                .forEach(function (x) { lines.push(x[0] + ' — taken on ' + x[1] + ' of the last ' + D + ' days with entries'); });
            if (mealCount >= 3) lines.push('Meals — named on ' + mealDays + ' of the last ' + D + ' days with entries');
            Object.keys(meals).map(function (k) { return [meals[k].text, meals[k].n]; })
                .filter(function (x) { return x[1] >= 3; }).sort(byCount)
                .forEach(function (x) { lines.push(x[0] + ' — named ' + x[1] + ' times in the last 4 weeks'); });
        }
        return { days: D, lines: lines };
    }
    function psrPtHTML(p) {
        var r = psrPtCompute(p);
        var h = '<div class="psr-sec"><div class="psr-card-head"><span class="psr-card-title">Your patterns</span>'
            + (r.days ? '<span class="psr-card-state">From your last ' + r.days + (r.days === 1 ? ' day' : ' days') + ' of entries</span>' : '')
            + '</div>';
        if (!r.lines.length) {
            return h + '<p class="psr-hx-plain">Tell me a few days and your patterns will show here — they come only from what you tell me.</p></div>';
        }
        return h + r.lines.map(function (t) { return '<div class="psr-dl-pat">' + esc(t) + '</div>'; }).join('') + '</div>';
    }

    /* ---------- the dictate door and the days' records ---------- */
    var DL_MIC_SVG = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>';
    function psrDlLineHTML(dateKey, e) {
        if (psrDlEdit === dateKey + ':' + e.id) {
            return '<div class="psr-dl-edit">'
                + '<input class="psr-input" data-psr-dl-editin value="' + escA(e.text) + '" aria-label="Edit this line" autocomplete="off">'
                + '<div class="psr-dl-editrow"><button type="button" class="psr-btn psr-btn-main" data-psr-dl-save="' + escA(dateKey + ':' + e.id) + '">Save</button>'
                + '<button type="button" class="psr-btn" data-psr-dl-rm="' + escA(dateKey + ':' + e.id) + '">Remove</button>'
                + '<button type="button" class="psr-btn" data-psr-dl-cancel>Cancel</button></div></div>';
        }
        return '<button type="button" class="psr-dl-line" data-psr-dl-line="' + escA(dateKey + ':' + e.id) + '">' + esc(e.text) + '</button>';
    }
    function psrDlDayLinesHTML(p, dateKey) {
        var day = p.days[dateKey];
        if (!day || !day.entries.length) return '';
        return day.entries.map(function (e) { return psrDlLineHTML(dateKey, e); }).join('');
    }
    function psrDlHTML(p) {
        var tk = psrHxKey(new Date());
        var todayEntries = (p.days[tk] && p.days[tk].entries) || [];
        var full = todayEntries.length >= 24;
        var h = '<div class="psr-sec"><div class="psr-card-head"><span class="psr-card-title">Tell me your day</span>'
            + '<span class="psr-card-state">' + psrHfFmtDay(tk) + '</span></div>';
        if (full) {
            h += '<p class="psr-hx-plain">Today’s record holds 24 entries — the day’s full count. Tap a line below to edit or remove one.</p>';
        } else {
            h += '<div class="psr-dl-door"><button type="button" class="psr-dl-dictate' + (psrDlListening ? ' psr-dl-on' : '') + '" data-psr-dl-dictate aria-pressed="' + (psrDlListening ? 'true' : 'false') + '">' + DL_MIC_SVG + '<span>' + (psrDlListening ? 'Listening…' : 'Dictate') + '</span></button>'
                + '<span class="psr-dl-doorline">Say what you did — or type it in the box. It lands as today’s clean record.</span></div>'
                + '<textarea class="psr-input psr-dl-text" data-psr-dl-text rows="3" placeholder="I played 30 minutes of basketball, lifted chest and legs, did the sauna, had my creatine…" aria-label="Tell me what you did today">' + esc(psrDlText) + '</textarea>'
                + '<p class="psr-hx-plain psr-dl-note" data-psr-dl-note role="status" hidden></p>'
                + '<div class="psr-dl-addrow"><button type="button" class="psr-btn psr-btn-main" data-psr-dl-add>Add to today</button></div>';
        }
        h += '<div class="psr-dl-day"><div class="psr-dl-dayhead"><span>Today</span><span class="psr-dl-count">' + (todayEntries.length ? todayEntries.length + (todayEntries.length === 1 ? ' entry' : ' entries') : '') + '</span></div>';
        if (todayEntries.length) h += psrDlDayLinesHTML(p, tk);
        else h += '<p class="psr-hx-plain">Nothing told for today yet.</p>';
        h += '</div>';
        /* The recent days, under today: tap a day to see its
           lines, and any line to edit it. */
        var past = Object.keys(p.days).filter(function (k) { return k < tk && (p.days[k].entries || []).length; }).sort().reverse().slice(0, 6);
        past.forEach(function (k) {
            var open = !!psrDlOpen[k];
            h += '<div class="psr-dl-day"><button type="button" class="psr-dl-dayhead psr-dl-pasthead" data-psr-dl-day="' + escA(k) + '" aria-expanded="' + (open ? 'true' : 'false') + '">'
                + '<span>' + psrHfFmtDay(k) + '</span><span class="psr-dl-count">' + p.days[k].entries.length + (p.days[k].entries.length === 1 ? ' entry' : ' entries') + '</span>'
                + '<span class="psr-chev">' + (open ? '▾' : '▸') + '</span></button>';
            if (open) h += psrDlDayLinesHTML(p, k);
            h += '</div>';
        });
        return h + '</div>';
    }
    /* Dictation, in the recipe bubbles' own pattern: the
       browser's speech recognition, interim words written live
       into the box, and plain-words notes when the microphone
       cannot be used — typing in the box is always an equal
       path, and nothing is added until his own Add press. */
    function psrDlNoteShow(msg) {
        var n = scrim ? scrim.querySelector('[data-psr-dl-note]') : null;
        if (!n) return;
        n.textContent = msg || '';
        n.hidden = !msg;
    }
    function psrDlDictateUi(on) {
        psrDlListening = on;
        if (!scrim) return;
        var b = scrim.querySelector('[data-psr-dl-dictate]');
        if (!b) return;
        b.classList.toggle('psr-dl-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        var lab = b.querySelector('span');
        if (lab) lab.textContent = on ? 'Listening…' : 'Dictate';
    }
    function psrDlDictateToggle() {
        if (psrDlListening) { if (psrDlRecog) { try { psrDlRecog.stop(); } catch (e) {} } return; }
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
        if (!SR) {
            psrDlNoteShow('This browser can’t take dictation here — typing in the box works the same way.');
            return;
        }
        psrDlNoteShow('');
        var ta = scrim.querySelector('[data-psr-dl-text]');
        psrDlBase = ta ? (ta.value || '') : psrDlText;
        psrDlFinals = '';
        var r = null;
        try { r = new SR(); } catch (e) { r = null; }
        if (!r) { psrDlNoteShow('Dictation couldn’t start here — typing in the box works the same way.'); return; }
        psrDlRecog = r;
        r.interimResults = true;
        r.continuous = true;
        try { r.lang = document.documentElement.lang || 'en-US'; } catch (e) {}
        function glue(a, b) { a = a || ''; b = (b || '').trim(); if (!b) return a; return a ? a.replace(/\s+$/, '') + ' ' + b : b; }
        function joinAll(base, words) { if (!words) return base; return base ? base.replace(/\s+$/, '') + ' ' + words : words; }
        r.onresult = function (ev) {
            if (psrDlRecog !== r) return;
            var finals = '', interim = '', i, res;
            for (i = 0; i < ev.results.length; i++) {
                res = ev.results[i];
                if (!res || !res[0]) continue;
                if (res.isFinal) finals = glue(finals, res[0].transcript); else interim = glue(interim, res[0].transcript);
            }
            psrDlFinals = finals;
            var v = joinAll(psrDlBase, glue(finals, interim));
            psrDlText = v;
            var t2 = scrim.querySelector('[data-psr-dl-text]');
            if (t2) t2.value = v;
        };
        r.onerror = function (ev) {
            var err = (ev && ev.error) || '';
            if (err === 'not-allowed' || err === 'service-not-allowed') psrDlNoteShow('The microphone is blocked for this page — allow it in your browser’s site settings, or type in the box instead.');
            else if (err === 'audio-capture') psrDlNoteShow('No microphone is available on this device — type in the box instead.');
        };
        r.onend = function () {
            if (psrDlRecog !== r) return;
            psrDlRecog = null;
            if (psrDlListening) {
                var v = joinAll(psrDlBase, psrDlFinals);
                psrDlText = v;
                var t2 = scrim.querySelector('[data-psr-dl-text]');
                if (t2) t2.value = v;
                psrDlDictateUi(false);
            }
        };
        try { r.start(); psrDlDictateUi(true); } catch (e) {
            if (psrDlRecog === r) psrDlRecog = null;
            psrDlNoteShow('Dictation couldn’t start here — typing in the box works the same way.');
        }
    }
    function psrDlAdd() {
        var ta = scrim ? scrim.querySelector('[data-psr-dl-text]') : null;
        var raw = ta ? ta.value : psrDlText;
        var ents = psrDlParse(raw);
        if (!ents.length) return;
        var tk = psrHxKey(new Date());
        psrHxMutate(function (p) {
            var day = p.days[tk] || { entries: [] };
            day.entries = (day.entries || []).concat(ents).slice(0, 24);
            p.days[tk] = day;
        });
        psrDlText = '';
        psrDlEdit = null;
        renderPsr();
    }
    function psrDlSaveEdit(key) {
        var parts = String(key || '').split(':'), dk = parts[0], eid = parts.slice(1).join(':');
        var inp = scrim ? scrim.querySelector('[data-psr-dl-editin]') : null;
        var v = inp ? (inp.value || '').trim() : '';
        if (!v) return;
        var parsed = psrDlParse(v);
        psrHxMutate(function (p) {
            var day = p.days[dk];
            if (!day) return;
            day.entries = (day.entries || []).map(function (e) {
                if (e.id !== eid) return e;
                if (parsed.length === 1) { var ne = parsed[0]; ne.id = eid; return ne; }
                return { id: eid, kind: 'note', text: v.slice(0, 120) };
            });
        });
        psrDlEdit = null;
        renderPsr();
    }
    function psrDlRemove(key) {
        var parts = String(key || '').split(':'), dk = parts[0], eid = parts.slice(1).join(':');
        psrHxMutate(function (p) {
            var day = p.days[dk];
            if (!day) return;
            day.entries = (day.entries || []).filter(function (e) { return e.id !== eid; });
            if (!day.entries.length) delete p.days[dk];
        });
        psrDlEdit = null;
        renderPsr();
    }
    /* Test seams, in the harness's own pattern: the gate drives
       the parser and the patterns directly, on TEST records. */
    window.__jboParseDayLog = psrDlParse;
    window.__jboDayPatterns = psrPtCompute;

    /* ---------- tracker actions ---------- */
    function psrHxTickSession() {
        var tk = psrHxKey(new Date());
        psrHxMutate(function (p) {
            if (p.log[tk]) {
                var gone = (p.log[tk].lifts || []).slice();
                delete p.log[tk];
                /* Unlogged: each lift's plan weight falls back to
                   its newest remaining record, if it has one. */
                gone.forEach(function (gl) {
                    var r = psrHxRecent(p, gl.id, null);
                    if (r.length) psrHxSetWeight(p, gl.id, r[r.length - 1]);
                });
            } else {
                var draft = psrHxDraftGet(p);
                var lifts = psrHxCloneLifts(draft.lifts);
                p.log[tk] = { lifts: lifts };
                psrHxFollowWeights(p, lifts);
            }
        });
        renderPsr();
    }
    function psrHxDraftSet(liftId, field, val) {
        var p = psrHxWorking();
        var draft = psrHxDraftGet(p);
        draft.lifts.forEach(function (l) { if (l.id === liftId) l[field] = val; });
        if (p.log[draft.date]) {
            /* Today is already logged: the edit amends the
               record itself, and the plan follows it. */
            var lifts = psrHxCloneLifts(draft.lifts);
            psrHxMutate(function (pp) {
                if (pp.log[draft.date]) pp.log[draft.date].lifts = lifts;
                psrHxFollowWeights(pp, lifts);
            });
            renderPsr();
        }
    }
    function psrHxEditField(liftId, field, val) {
        var dayIdx = psrHxEditDay;
        psrHxMutate(function (p) {
            var wk = psrHxViewedWeek(p);
            var day = wk.days[dayIdx];
            if (!day || day.rest === true) return;
            (day.lifts || []).forEach(function (l) { if (l.id === liftId) l[field] = val; });
        });
        if (field === 'name') renderPsr();
    }
    function psrHxSetDayMode(mode) {
        var dayIdx = psrHxEditDay;
        psrHxMutate(function (p) {
            var wk = psrHxViewedWeek(p);
            var key = wk.id + ':' + dayIdx;
            var cur = wk.days[dayIdx];
            if (cur && cur.rest !== true) psrHxStash[key] = cur;
            if (mode === 'rest') wk.days[dayIdx] = { rest: true };
            else if (mode === 'none') wk.days[dayIdx] = null;
            else wk.days[dayIdx] = psrHxStash[key] || { name: '', lifts: [] };
        });
        renderPsr();
    }
    function psrHxNumFrom(el, field) {
        var v = field === 'weight' ? parseFloat(el.value) : parseInt(el.value, 10);
        if (typeof v !== 'number' || !isFinite(v) || v < 0) return null;
        if (field === 'sets') return Math.min(Math.round(v), 50);
        if (field === 'reps') return Math.min(Math.round(v), 1000);
        return Math.min(v, 100000);
    }

    /* ---------- the targets door's bind, answered in the sheet ----------
       The sheet's Nutrition targets card is the only door to the
       editor (2026-12-05). A signed-in press with nothing pulled
       onto this device drives the account link and lets its
       outcome decide: the editor opens on the pulled profile, or
       the sheet itself says the link did not go through — in its
       own words, with a working retry, inside the sheet. The
       standalone binding dialog never answers this door. */
    var psrBindNote = null; // null | 'working' | 'failed'
    function psrBindNoteHTML() {
        if (!psrBindNote) return '';
        if (psrBindNote === 'working') return '<div class="psr-bindnote" role="status"><p>Linking this device to your account\u2026</p></div>';
        var words = 'The link did not go through \u2014 the linking service is busy right now. Your targets are safe on this device; nothing was changed.';
        return '<div class="psr-bindnote" role="alert"><p>' + words + '</p><p><button type="button" class="psr-btn" data-psr-bind-retry>Try linking again</button></p></div>';
    }
    function psrBindThenEditor() {
        /* The "link" is now a plain account read (2026-12-05):
           the account pull settles the profile onto this device;
           its outcome decides — the editor on the pulled profile,
           or the sheet's own failure words with a retry. A pull
           that settles with no profile anywhere opens the editor
           blank: that is a first setup, not a failure. */
        psrBindNote = 'working'; renderPsr();
        var pull = window.__jboAccountPull ? window.__jboAccountPull('cooking') : Promise.resolve(true);
        pull.then(function (ok) {
            if (ok) { psrBindNote = null; renderPsr(); psrOpenEditor(); }
            else { psrBindNote = 'failed'; renderPsr(); }
        });
    }
    /* The targets bar's own gate lands its refused/failed link
       here too: the profile sheet opens and the note is set. */
    window.__jboPsrBindFail = function (state) {
        psrBindNote = 'failed';
        if (scrim && !scrim.hidden) renderPsr();
    };

    /* A saved (or own) recipe row press goes TO that recipe.
       On the recipes page the card is in the document: close
       the sheet and open it in place. On any other page, ride
       the recipes page's own deep link — recipes.html#<the
       card's content id> is the doorway its share buttons
       already use; the page opens the named card and lands on
       it. For a live recipe the doorway is its slug, carried
       by the published data (or the row's own record). A press
       that cannot resolve its recipe says so in the sheet,
       in place — it never just closes (Johnny, 2026-12-06
       00:39: "it just closed out the page… it's gotta be
       real, it can't just be a fake thing"). */
    function psrOpenCard(key, slug, kind) {
        var wrap = null;
        document.querySelectorAll('.recipe-wrapper').forEach(function (w) {
            if (!wrap && psrCardKey(w) === key) wrap = w;
        });
        if (wrap) {
            psrCardNote = null;
            closeSheet();
            wrap.scrollIntoView({ block: 'center' });
            var t = wrap.querySelector('.pl-card-t') || wrap.querySelector('.recipe-card-title');
            if (!t) { var c = wrap.querySelector('.recipe-content'); t = c ? (c.querySelector('h2') || c.querySelector('h3')) : null; }
            if (t) setTimeout(function () { t.click(); }, 60);
            return;
        }
        var target = null, failText = '';
        if (key.indexOf('live:') === 0) {
            target = slug || (psrPublished && psrPublished.slugs[key]) || null;
            if (!target && psrPublishedState !== 'ready') {
                /* The slug lives in the published data, which
                   has not landed yet: wait for it, then decide
                   with the data in hand — never close on a guess. */
                psrPendingCard = { key: key, slug: slug || null, kind: kind || 'saved' };
                psrPublishedLoad();
                return;
            }
            if (!target) failText = (psrPublished && psrPublished.liveOk)
                ? 'That recipe could not be found — it may have been removed from the recipes page.'
                : 'That recipe could not be loaded just now — check your connection and try again.';
        } else if (psrPublishedState === 'loading') {
            /* The published data is on its way (a cold profile
               asked for the titles): wait for it so a dead id is
               caught here, in place, instead of landing nowhere. */
            psrPendingCard = { key: key, slug: slug || null, kind: kind || 'saved' };
            return;
        } else if (psrPublishedState === 'ready' && psrPublished && psrPublished.deckOk
            && !Object.prototype.hasOwnProperty.call(psrPublished.titles, key)) {
            failText = 'That recipe could not be found — it may have been removed from the recipes page.';
        } else {
            /* Ready and present, or never loaded because every
               title already resolved on this device (the cache
               proved these ids against the deck before): the
               deep link is the page's own contract — ride it. */
            target = key;
        }
        if (target) {
            psrCardNote = null;
            location.href = 'recipes.html#' + encodeURIComponent(target);
            return;
        }
        psrCardNote = { kind: kind || 'saved', text: failText };
        renderPsr();
    }

    function buildSheet() {
        if (scrim) return scrim;
        scrim = document.createElement('div');
        scrim.className = 'psr-scrim';
        scrim.hidden = true;
        scrim.innerHTML = '<div class="psr-sheet" role="dialog" aria-modal="true" aria-label="Manage your profile">'
            + '<div class="psr-head"><div class="psr-headbar"><h2 class="psr-title">Manage your profile</h2><button type="button" class="psr-x" data-psr-done aria-label="Close">✕</button></div><span data-psr-ava></span><div><div class="psr-name" data-psr-name></div></div></div>'
            + '<div class="psr-catbar" role="tablist" aria-label="Profile categories">'
            + '<button type="button" class="psr-cat" role="tab" data-psr-cat="dashboard" aria-selected="false">Dashboard</button>'
            + '<button type="button" class="psr-cat" role="tab" data-psr-cat="qotd" aria-selected="true">Daily Quote</button>'
            + '<button type="button" class="psr-cat" role="tab" data-psr-cat="bio" aria-selected="false">Bio</button>'
            + '<button type="button" class="psr-cat" role="tab" data-psr-cat="health" aria-selected="false">Health</button>'
            + '<button type="button" class="psr-cat" role="tab" data-psr-cat="cooking" aria-selected="false">Cooking</button>'
            + '<button type="button" class="psr-cat" role="tab" data-psr-cat="finance" aria-selected="false">Finance</button>'
            + '<button type="button" class="psr-cat" role="tab" data-psr-cat="subs" aria-selected="false">Subscriptions</button>'
            + '</div>'
            + '<div data-psr-groups></div>'
            + '<div class="psr-foot"><button type="button" class="psr-btn psr-btn-main" data-psr-done>Done</button></div>'
            + '</div>';
        document.body.appendChild(scrim);
        scrim.addEventListener('click', function (e) { if (e.target === scrim) closeSheet(); });
        scrim.addEventListener('click', function (e) {
            if (!e.target.closest) return;
            if (e.target.closest('[data-psr-qotd-src]')) { psrQotdDeep = !psrQotdDeep; psrPaintQotd(); }
            if (e.target.closest('[data-psr-qotd-share]')) { psrQotdShare(); }
        });
        scrim.addEventListener('click', function (e) {
            var chip = e.target.closest ? e.target.closest('[data-psr-cat]') : null;
            if (!chip) return;
            psrSetCat(chip.getAttribute('data-psr-cat'));
            scrim.scrollTop = 0;
        });
        scrim.addEventListener('click', function (e) {
            if (!e.target.closest) return;
            var view = e.target.closest('[data-psr-hx-view]');
            if (view) { psrHxView = view.getAttribute('data-psr-hx-view'); psrHxEditDay = -1; renderPsr(); return; }
            if (e.target.closest('[data-psr-hx-addweek]')) {
                psrHxMutate(function (p) {
                    if (p.weeks.length >= 12) return;
                    var wk = psrHxViewedWeek(p);
                    var nid = psrHxNewId('w');
                    var nm = p.weeks.length < 26 ? 'Week ' + String.fromCharCode(65 + p.weeks.length) : 'Week ' + (p.weeks.length + 1);
                    p.weeks.push({ id: nid, name: nm, days: wk.days.map(function (d) {
                        if (!d) return null;
                        if (d.rest === true) return { rest: true };
                        return { name: d.name, lifts: psrHxCloneLifts(d.lifts) };
                    }) });
                    psrHxView = nid;
                });
                psrHxEditDay = -1;
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-hx-delweek]')) {
                var vid = psrHxView;
                psrHxMutate(function (p) {
                    var wk = psrHxViewedWeek(p);
                    if (p.weeks.length > 1) p.weeks = p.weeks.filter(function (w) { return w.id !== wk.id; });
                });
                if (vid) psrHxView = null;
                psrHxEditDay = -1;
                renderPsr();
                return;
            }
            var unit = e.target.closest('[data-psr-hx-unit]');
            if (unit) {
                var u = unit.getAttribute('data-psr-hx-unit');
                psrHxMutate(function (p) { p.unit = u; });
                renderPsr();
                return;
            }
            var dayHead = e.target.closest('[data-psr-hx-day]');
            if (dayHead) {
                var di = parseInt(dayHead.getAttribute('data-psr-hx-day'), 10);
                var isTodayRow = di === psrHxTodayIdx();
                var cur = di in psrHxOpen ? !!psrHxOpen[di] : isTodayRow;
                psrHxOpen[di] = !cur;
                if (!psrHxOpen[di] && psrHxEditDay === di) psrHxEditDay = -1;
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-hx-tick]')) { psrHxTickSession(); return; }
            var ed = e.target.closest('[data-psr-hx-edit]');
            if (ed) { psrHxEditDay = parseInt(ed.getAttribute('data-psr-hx-edit'), 10); psrHxOpen[psrHxEditDay] = true; renderPsr(); return; }
            if (e.target.closest('[data-psr-hx-editdone]')) { psrHxEditDay = -1; renderPsr(); return; }
            var dm = e.target.closest('[data-psr-hx-daymode]');
            if (dm) { psrHxSetDayMode(dm.getAttribute('data-psr-hx-daymode')); return; }
            var lrm = e.target.closest('[data-psr-hx-liftrm]');
            if (lrm) {
                var lid = lrm.getAttribute('data-psr-hx-liftrm'), dIdx = psrHxEditDay;
                psrHxMutate(function (p) {
                    var wk = psrHxViewedWeek(p);
                    var day = wk.days[dIdx];
                    if (day && day.rest !== true) day.lifts = (day.lifts || []).filter(function (l) { return l.id !== lid; });
                });
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-hx-liftadd]')) {
                var inp = scrim.querySelector('[data-psr-hx-liftname]');
                var nm2 = inp ? (inp.value || '').trim().slice(0, 80) : '';
                if (!nm2) return;
                var dIdx2 = psrHxEditDay;
                psrHxMutate(function (p) {
                    var wk = psrHxViewedWeek(p);
                    var day = wk.days[dIdx2];
                    if (day && day.rest !== true) { day.lifts = day.lifts || []; if (day.lifts.length < 24) day.lifts.push({ id: psrHxNewId('l'), name: nm2, sets: 3, reps: 8, weight: 0 }); }
                });
                renderPsr();
                return;
            }
            var ht = e.target.closest('[data-psr-hx-habit-tick]');
            if (ht) {
                var hid = ht.getAttribute('data-psr-hx-habit-tick'), tk = psrHxKey(new Date());
                psrHxMutate(function (p) {
                    p.habits.forEach(function (h) {
                        if (h.id !== hid) return;
                        var i = h.ticks.indexOf(tk);
                        if (i === -1) { h.ticks.push(tk); h.ticks.sort(); }
                        else h.ticks.splice(i, 1);
                    });
                });
                renderPsr();
                return;
            }
            var hrm = e.target.closest('[data-psr-hx-habit-rm]');
            if (hrm) {
                var hid2 = hrm.getAttribute('data-psr-hx-habit-rm');
                psrHxMutate(function (p) { p.habits = p.habits.filter(function (h) { return h.id !== hid2; }); });
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-hx-habit-add]')) {
                var hin = scrim.querySelector('[data-psr-hx-habit-in]');
                var hn = hin ? (hin.value || '').trim().slice(0, 80) : '';
                if (!hn) return;
                /* The account validator's caps are the client's
                   own (names 80, habits 60, lifts 24, weeks 12):
                   the adds slice and stop at them, so a payload
                   the store would refuse can never be built. */
                psrHxMutate(function (p) { if (p.habits.length < 60) p.habits.push({ id: psrHxNewId('h'), name: hn, ticks: [] }); });
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-hx-supp-add]')) {
                var snm = scrim.querySelector('[data-psr-hx-supp-name]');
                var sm = snm ? (snm.value || '').trim().slice(0, 80) : '';
                if (!sm) return;
                psrHxMutate(function (p) { if (p.supplements.length < 40) p.supplements.push({ id: psrHxNewId('s'), name: sm, dose: '', when: '' }); });
                renderPsr();
                return;
            }
            var sx = e.target.closest('[data-psr-hx-supp-rm]');
            if (sx) {
                var sxid = sx.getAttribute('data-psr-hx-supp-rm');
                psrHxMutate(function (p) { p.supplements = p.supplements.filter(function (s) { return s.id !== sxid; }); });
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-dl-dictate]')) { psrDlDictateToggle(); return; }
            if (e.target.closest('[data-psr-dl-add]')) { psrDlAdd(); return; }
            var dll = e.target.closest('[data-psr-dl-line]');
            if (dll) { psrDlEdit = dll.getAttribute('data-psr-dl-line'); renderPsr(); return; }
            var dld = e.target.closest('[data-psr-dl-day]');
            if (dld) { var dk2 = dld.getAttribute('data-psr-dl-day'); psrDlOpen[dk2] = !psrDlOpen[dk2]; renderPsr(); return; }
            var dls = e.target.closest('[data-psr-dl-save]');
            if (dls) { psrDlSaveEdit(dls.getAttribute('data-psr-dl-save')); return; }
            var dlr = e.target.closest('[data-psr-dl-rm]');
            if (dlr) { psrDlRemove(dlr.getAttribute('data-psr-dl-rm')); return; }
            if (e.target.closest('[data-psr-dl-cancel]')) { psrDlEdit = null; renderPsr(); return; }
            if (e.target.closest('[data-psr-hf-connect]')) { psrHfCard = true; psrHfNote = null; renderPsr(); return; }
            if (e.target.closest('[data-psr-hf-close]')) { psrHfCard = false; renderPsr(); return; }
            if (e.target.closest('[data-psr-hf-pick]') || e.target.closest('[data-psr-hf-sync]')) { psrHfPick(); return; }
            if (e.target.closest('[data-psr-hf-remove]')) {
                psrHxMutate(function (p) { p.facts = null; });
                psrHfNote = null;
                renderPsr();
                return;
            }
            /* The guided setup's controls (2026-12-10). */
            var gOpen = e.target.closest('[data-psr-guide-open]');
            if (gOpen) {
                var g1 = psrGuideState();
                g1.open = true;
                if (g1.done) g1.step = 5;
                else if (psrFeedStatus && psrFeedStatus.hasToken && g1.step === 1 && !psrGuideToken) g1.step = 2;
                if (g1.step === 4) psrGuidePollStart();
                psrGuideSave();
                psrFeedMaybeLoad(true);
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-guide-close]')) {
                var g2 = psrGuideState();
                g2.open = false;
                psrGuideSave();
                psrGuidePollStop();
                psrGuideNote = null;
                psrGuideJustArrived = false;
                renderPsr();
                return;
            }
            var gNext = e.target.closest('[data-psr-guide-next]');
            if (gNext) {
                var g3 = psrGuideState();
                g3.step = parseInt(gNext.getAttribute('data-psr-guide-next'), 10) || 1;
                if (g3.step === 4) psrGuidePollStart();
                else psrGuidePollStop();
                psrGuideSave();
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-guide-makekey]')) { psrGuideMakeKey(); return; }
            if (e.target.closest('[data-psr-guide-revoke]')) { psrGuideRevoke(); return; }
            if (e.target.closest('[data-psr-guide-rmfeed]')) { psrGuideRemoveFeed(); return; }
            if (e.target.closest('[data-psr-guide-check]')) { psrFeedMaybeLoad(true); return; }
            var gCopyKey = e.target.closest('[data-psr-guide-copykey]');
            if (gCopyKey) { if (psrGuideToken) psrGuideCopy(psrGuideToken, gCopyKey); return; }
            var gCopyUrl = e.target.closest('[data-psr-guide-copyurl]');
            if (gCopyUrl) { psrGuideCopy(FEED_UPLOAD_URL, gCopyUrl); return; }
            var gCopyHdr = e.target.closest('[data-psr-guide-copyhdr]');
            if (gCopyHdr) { if (psrGuideToken) psrGuideCopy('Bearer ' + psrGuideToken, gCopyHdr); return; }
            var gCopyPair = e.target.closest('[data-psr-guide-copypair]');
            if (gCopyPair) { psrGuideCopy(PSR_PAIR, gCopyPair); return; }
            var gCopySleep = e.target.closest('[data-psr-guide-copysleep]');
            if (gCopySleep) { psrGuideCopy(PSR_SLEEP, gCopySleep); return; }
            var gCopyTmpl = e.target.closest('[data-psr-guide-copytmpl]');
            if (gCopyTmpl) { psrGuideCopy(PSR_MSG_TEMPLATE, gCopyTmpl); return; }
        });
        scrim.addEventListener('change', function (e) {
            var el = e.target;
            if (!el || !el.getAttribute) return;
            var tf = el.getAttribute('data-psr-hx-tfield');
            if (tf) {
                var tv = psrHxNumFrom(el, tf);
                if (tv === null) { renderPsr(); return; }
                psrHxDraftSet(el.getAttribute('data-psr-hx-tlift'), tf, tv);
                return;
            }
            var sf = el.getAttribute('data-psr-hx-supp-field');
            if (sf) {
                var sfid = el.getAttribute('data-psr-hx-supp');
                var sfv = (el.value || '').trim().slice(0, 40);
                psrHxMutate(function (p) {
                    p.supplements.forEach(function (s) { if (s.id === sfid) s[sf] = sfv; });
                });
                return;
            }
            var ef = el.getAttribute('data-psr-hx-efield');
            if (ef) {
                if (ef === 'name') {
                    psrHxEditField(el.getAttribute('data-psr-hx-elift'), 'name', (el.value || '').slice(0, 80));
                    return;
                }
                var ev = psrHxNumFrom(el, ef);
                if (ev === null) { renderPsr(); return; }
                psrHxEditField(el.getAttribute('data-psr-hx-elift'), ef, ev);
                return;
            }
            if (el.hasAttribute('data-psr-hx-dayname')) {
                var dn = (el.value || '').slice(0, 60), dIdx3 = psrHxEditDay;
                psrHxMutate(function (p) {
                    var wk = psrHxViewedWeek(p);
                    var day = wk.days[dIdx3];
                    if (day && day.rest !== true) day.name = dn;
                });
                return;
            }
        });
        scrim.addEventListener('change', function (e) {
            var tgl = e.target.closest ? e.target.closest('[data-psr-subs-toggle]') : null;
            if (tgl) subsToggle(tgl.getAttribute('data-psr-subs-toggle'), tgl);
            var ptgl = e.target.closest ? e.target.closest('[data-psr-person-toggle]') : null;
            if (ptgl) subsPersonToggle(ptgl.getAttribute('data-psr-person-toggle'), ptgl);
            var stgl = e.target.closest ? e.target.closest('[data-psr-scope-toggle]') : null;
            if (stgl) subsScopeToggle(stgl);
            var ctgl = e.target.closest ? e.target.closest('[data-psr-cost-tog]') : null;
            if (ctgl) {
                var ctk = ctgl.getAttribute('data-psr-cost-tog');
                var con = ctgl.checked ? 1 : 0;
                psrGate({ action: 'cost-toggle', tick: ctk, on: con }, function () { psrCostToggle(ctk, !!con); });
            }
            var cltg = e.target.closest ? e.target.closest('[data-psr-cost-lottog]') : null;
            if (cltg) {
                var lp = (cltg.getAttribute('data-psr-cost-lottog') || '').split(':');
                psrCostLotToggle(lp[0], parseInt(lp[1], 10), cltg.checked ? 1 : 0);
            }
        });
        scrim.addEventListener('input', function (e) {
            var dlIn = e.target.closest ? e.target.closest('[data-psr-dl-text]') : null;
            if (dlIn) { psrDlText = dlIn.value; return; }
            var bioIn = e.target.closest ? e.target.closest('[data-psr-bio-in]') : null;
            if (bioIn) {
                psrBioDraft = bioIn.value;
                var bc = scrim.querySelector('[data-psr-bio-count]');
                if (bc) bc.textContent = bioIn.value.length + ' / 160';
                return;
            }
            var q = e.target.closest ? e.target.closest('[data-psr-people-q]') : null;
            if (q) {
                var feed = q.getAttribute('data-psr-people-q');
                subsState.peopleQuery[feed] = q.value || '';
                var needle = (q.value || '').trim().toLowerCase();
                var list = scrim.querySelector('[data-psr-people-list="' + feed + '"]');
                if (!list) return;
                list.querySelectorAll('[data-psr-person-row]').forEach(function (row) {
                    var nm = row.querySelector('.psr-rowname');
                    var show = !needle || (nm && nm.textContent.toLowerCase().indexOf(needle) !== -1);
                    row.style.display = show ? '' : 'none';
                });
                return;
            }
            var sq = e.target.closest ? e.target.closest('[data-psr-scope-q]') : null;
            if (!sq) return;
            subsState.scopeQuery = sq.value || '';
            var sNeedle = (sq.value || '').trim().toLowerCase();
            var sList = scrim.querySelector('[data-psr-scope-list]');
            if (!sList) return;
            sList.querySelectorAll('[data-psr-scope-row]').forEach(function (row) {
                var nm = row.querySelector('.psr-rowname');
                var show = !sNeedle || (nm && nm.textContent.toLowerCase().indexOf(sNeedle) !== -1);
                row.style.display = show ? '' : 'none';
            });
        });
        scrim.addEventListener('click', function (e) {
            if (e.target.closest('[data-psr-signout]')) {
                /* Sign out from the sheet (Johnny, 2026-12-08).
                   Ordering is the rule: an open bio editor's
                   draft commits FIRST through the settled
                   commit-on-close path, and its account flush
                   is awaited, before sign-out is invoked — the
                   sign-out device clear wipes the device copy,
                   so the member's words must already be the
                   saved profile, never a draft the clear eats.
                   A commit the device refused aborts the
                   sign-out: the editor stays open on the words
                   with its failure line, and nothing is signed
                   out from under an unsaved draft. A flush that
                   does not resolve true aborts it the same way
                   (checker veto fix, 2026-12-08). */
                if (!psrBioCommitOnClose()) { renderPsr(); return; }
                var hadBioEdit = psrBioEdit;
                var bioDraftText = psrBioLocal().text;
                psrBioEdit = false; psrBioDraft = null; psrBioFailed = false;
                var finishSignOut = function () {
                    closeSheet();
                    var Aout = window.__jboAuth;
                    if (Aout && Aout.signOut) Aout.signOut();
                };
                var abortSignOut = function () {
                    /* The flush did not land: the sync cycle
                       RESOLVES false on failure rather than
                       rejecting, so a failed flush must be read
                       off the resolved value. Sign-out must NOT
                       proceed — its device clear would wipe the
                       device copy, the only other home of the
                       draft, and the words would exist nowhere.
                       The sheet stays open, the editor comes back
                       on the member's words (still held in the
                       device copy) with its failure line, and
                       nothing is signed out. */
                    if (hadBioEdit) {
                        psrBioEdit = true;
                        psrBioDraft = bioDraftText;
                        psrBioFailed = true;
                    }
                    renderPsr();
                };
                var syncOut = window.__jboAccountSync;
                var flushP = null;
                if (syncOut && syncOut.flush) {
                    try { flushP = syncOut.flush('identity'); } catch (e) {}
                }
                if (flushP && flushP.then) flushP.then(function (ok) {
                    if (ok === true) finishSignOut(); else abortSignOut();
                }, abortSignOut);
                else finishSignOut();
                return;
            }
            if (e.target.closest('[data-psr-done]')) { closeSheet(); return; }
            if (e.target.closest('[data-psr-toggle-editor]')) {
                if (psrEditorOpen) { psrRestoreEditor(); renderPsr(); return; }
                psrGate({ action: 'targets' }, function () {
                    /* Signed in, nothing pulled onto this device,
                       and the account link has not landed: drive
                       the link and let its outcome decide — the
                       editor on the pulled profile, or the sheet's
                       own failure words with a retry (2026-12-05).
                       The standalone binding dialog never answers
                       this door. */
                    var A = window.__jboAuth;
                    if (A && A.user && !psrProfile()) { psrBindThenEditor(); return; }
                    psrOpenEditor();
                });
                return;
            }
            if (e.target.closest('[data-psr-bind-retry]')) { psrBindThenEditor(); return; }
            if (e.target.closest('[data-psr-subs-retry]')) { subsState.phase = 'idle'; subsLoad(); return; }
            if (e.target.closest('[data-psr-subs-change]')) { subsState.formOpen = true; subsState.emailNote = ''; subsState.emailErr = ''; renderPsr(); return; }
            if (e.target.closest('[data-psr-subs-cancel]')) { subsState.formOpen = false; subsState.emailErr = ''; renderPsr(); return; }
            if (e.target.closest('[data-psr-subs-send]')) { subsSendChange(); return; }
            if (e.target.closest('[data-psr-subs-unsub]')) { subsState.confirmOpen = true; renderPsr(); return; }
            if (e.target.closest('[data-psr-subs-unsubno]')) { subsState.confirmOpen = false; renderPsr(); return; }
            if (e.target.closest('[data-psr-subs-unsubyes]')) { subsUnsubAll(); return; }
            var po = e.target.closest('[data-psr-people-open]');
            if (po) {
                var pf = po.getAttribute('data-psr-people-open');
                subsState.peopleStatus = '';
                if (subsState.peopleOpen === pf) { subsState.peopleOpen = ''; renderPsr(); return; }
                subsState.peopleOpen = pf;
                var pp = subsState.people[pf];
                if (!pp || pp.phase === 'idle' || pp.phase === 'error') { subsPeopleLoad(pf); }
                else { renderPsr(); subsRestorePeopleScroll(); }
                return;
            }
            var pb = e.target.closest('[data-psr-people-bulk]');
            if (pb) { subsPeopleBulk(pb.getAttribute('data-psr-feed'), pb.getAttribute('data-psr-people-bulk')); return; }
            var pr = e.target.closest('[data-psr-people-retry]');
            if (pr) { subsPeopleLoad(pr.getAttribute('data-psr-people-retry')); return; }
            if (e.target.closest('[data-psr-scope-open]')) {
                subsState.scopeStatus = '';
                if (subsState.scopeOpen) { subsState.scopeOpen = false; renderPsr(); return; }
                subsState.scopeOpen = true;
                if (subsState.stocks.phase === 'idle' || subsState.stocks.phase === 'error') { subsStocksLoad(); }
                else { renderPsr(); subsRestoreScopeScroll(); }
                return;
            }
            var sm = e.target.closest('[data-psr-scope-mode]');
            if (sm) { subsScopeSetMode(sm.getAttribute('data-psr-scope-mode')); return; }
            var sf = e.target.closest('[data-psr-scope-fill]');
            if (sf) { subsScopeFill(sf.getAttribute('data-psr-scope-fill')); return; }
            if (e.target.closest('[data-psr-scope-retry]')) { subsStocksLoad(); return; }
            var col = e.target.closest('[data-psr-collapse]');
            if (col) {
                var k = col.getAttribute('data-psr-collapse');
                psrCollapsed[k] = !psrCollapsed[k];
                var b = scrim.querySelector('[data-psr-body="' + k + '"]');
                var c = scrim.querySelector('[data-psr-chev="' + k + '"]');
                if (b) b.hidden = !!psrCollapsed[k];
                if (c) c.textContent = psrCollapsed[k] ? '▸' : '▾';
                return;
            }
            var gc = e.target.closest('[data-psr-groc-check]');
            if (gc) {
                var gv = psrGrocView(); var gst = gv.st; gst.picks = gv.picks;
                var gk = gc.getAttribute('data-psr-groc-check');
                if (gc.checked) gst.checks[gk] = 1; else delete gst.checks[gk];
                psrGrocCommit(gst, gv);
                return;
            }
            var gx = e.target.closest('[data-psr-groc-rmextra]');
            if (gx) {
                var gv2 = psrGrocView(); var gst2 = gv2.st; gst2.picks = gv2.picks;
                var gi = parseInt(gx.getAttribute('data-psr-groc-rmextra'), 10);
                gst2.extra = gst2.extra.filter(function (x, i) { return i !== gi; });
                var nc = {};
                Object.keys(gst2.checks).forEach(function (k) {
                    if (k.indexOf('extra:') === 0) { var n2 = parseInt(k.slice(6), 10); if (n2 < gi) nc[k] = 1; else if (n2 > gi) nc['extra:' + (n2 - 1)] = 1; }
                    else nc[k] = 1;
                });
                gst2.checks = nc;
                psrGrocCommit(gst2, gv2);
                return;
            }
            var gp = e.target.closest('[data-psr-groc-rmpick]');
            if (gp) {
                var gst3 = psrGrocState();
                var gid = gp.getAttribute('data-psr-groc-rmpick');
                gst3.picks = gst3.picks.filter(function (p) { return p !== gid; });
                var gc2 = document.getElementById(gid);
                var gw = gc2 && gc2.closest ? gc2.closest('.recipe-wrapper') : null;
                if (gw) {
                    for (var gi2 = 0; gi2 < gw.children.length; gi2++) {
                        if (gw.children[gi2].classList && gw.children[gi2].classList.contains('cook-toggle') && gw.children[gi2].classList.contains('selected')) gw.children[gi2].click();
                    }
                }
                psrGrocCommit(gst3, null);
                return;
            }
            if (e.target.closest('[data-psr-groc-add]')) {
                var gin = scrim.querySelector('[data-psr-groc-in]');
                var gval = gin ? (gin.value || '').trim() : '';
                if (!gval) { if (gin) gin.focus(); return; }
                var gv3 = psrGrocView(); var gst4 = gv3.st; gst4.picks = gv3.picks;
                gst4.extra.push(gval);
                psrGrocCommit(gst4, gv3);
                return;
            }
            if (e.target.closest('[data-psr-groc-clear]')) {
                var gv4 = psrGrocView(); var gst5 = gv4.st; gst5.picks = gv4.picks;
                var gch = gst5.checks;
                gst5.extra = gst5.extra.filter(function (x, i) { return !gch['extra:' + i]; });
                gst5.checks = {};
                psrGrocCommit(gst5, gv4);
                return;
            }
            var row = e.target.closest('[data-psr-open-card]');
            if (row) {
                var rBody = row.closest('[data-psr-body]');
                psrOpenCard(row.getAttribute('data-psr-open-card'), row.getAttribute('data-psr-slug'), rBody ? rBody.getAttribute('data-psr-body') : 'saved');
                return;
            }
            var doorEl = e.target.closest('[data-psr-door]');
            if (doorEl) {
                var which = doorEl.getAttribute('data-psr-door');
                closeSheet();
                if (which === 'submit') { var sb = document.getElementById('submitRecipeBtn'); if (sb) sb.click(); }
                else if (which === 'grocery') {
                    /* The Grocery List door (Johnny, 2026-12-07):
                       on the Cooking page the page's own toggle
                       opens the list in place (a list already
                       open is left open — the toggle would
                       close it); from any other page the door
                       travels to recipes.html#grocery, whose
                       receiver below opens the list on arrival. */
                    if (typeof window.__jboToggleGrocery === 'function') {
                        if (!psrGroceryIsOpen()) window.__jboToggleGrocery(document.getElementById('groceryListBtn'));
                    } else {
                        window.location.href = 'recipes.html#grocery';
                    }
                }
                else { var f = document.querySelector('.recipe-filters'); if (f) f.scrollIntoView({ block: 'start' }); }
                return;
            }
            var un = e.target.closest('[data-psr-untick]');
            if (un) {
                var tick = un.getAttribute('data-psr-untick');
                psrGate({ action: 'watch-remove', tick: tick }, function () { psrWatchRemove(tick); });
                return;
            }
            if (e.target.closest('[data-psr-bio-edit]')) {
                psrBioEdit = true; psrBioDraft = null; psrBioFailed = false;
                renderPsr();
                var bin = scrim.querySelector('[data-psr-bio-in]');
                if (bin) { bin.focus(); bin.setSelectionRange(bin.value.length, bin.value.length); }
                return;
            }
            if (e.target.closest('[data-psr-bio-cancel]')) {
                psrBioEdit = false; psrBioDraft = null; psrBioFailed = false;
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-bio-save]')) {
                var bin2 = scrim.querySelector('[data-psr-bio-in]');
                var bv = bin2 ? bin2.value : (psrBioDraft || '');
                bv = bv.replace(/\s+$/g, '').slice(0, 160);
                if (!psrBioWrite(bv)) {
                    /* The device refused the write: keep the
                       editor open on the member's own words with
                       the failure stated — never drop the text
                       and show "No bio yet" as if it saved. */
                    psrBioEdit = true; psrBioDraft = bv; psrBioFailed = true;
                    renderPsr();
                    return;
                }
                psrBioEdit = false; psrBioDraft = null; psrBioFailed = false;
                renderPsr();
                return;
            }
            if (e.target.closest('[data-psr-addtick]')) {
                var inp2 = scrim.querySelector('[data-psr-tickin]');
                var v = inp2 ? (inp2.value || '').trim().toUpperCase() : '';
                if (!v) { psrSetTickNote('Type a ticker first \u2014 for example NVDA.'); if (inp2) inp2.focus(); return; }
                if (finMirror().watch.indexOf(v) !== -1) { psrSetTickNote(v + ' is already on your watch list.'); if (inp2) inp2.focus(); return; }
                psrWatchValidate(v, function (ok, msg) {
                    if (!ok) { psrSetTickNote(msg); if (inp2) inp2.focus(); return; }
                    psrGate({ action: 'watch-add', tick: v }, function () { psrWatchAdd(v); });
                });
                return;
            }
            if (e.target.closest('[data-psr-cost-import]')) { pciOpen(); return; }
            var cgo = e.target.closest('[data-psr-cost-addgo]');
            if (cgo) {
                var ain = scrim.querySelector('[data-psr-cost-addtick]');
                var av = ain ? (ain.value || '').trim().toUpperCase() : '';
                var refocusAdd = function () {
                    var ai2 = scrim.querySelector('[data-psr-cost-addtick]');
                    if (ai2) { ai2.value = av; ai2.focus(); }
                };
                if (!av) { psrCostNote = 'Type the ticker first \u2014 for example NVDA.'; renderPsr(); refocusAdd(); return; }
                if (psrCostItems()[av]) {
                    psrCostEdit = av; psrCostDraft = null; psrCostNote = '';
                    renderPsr();
                    return;
                }
                if (av === 'BTC') {
                    /* Bitcoin is not a covered stock — it is the
                       pinned row; its editor is the BTC editor. */
                    psrCostEdit = 'BTC'; psrCostDraft = null; psrCostNote = '';
                    renderPsr();
                    return;
                }
                psrWatchValidate(av, function (ok, msg) {
                    if (!ok) { psrCostNote = msg; renderPsr(); refocusAdd(); return; }
                    psrCostEdit = 'add'; psrCostDraft = { tick: av, p: '', s: '', d: '' }; psrCostNote = '';
                    renderPsr();
                    var pin = scrim.querySelector('[data-psr-cost-price]');
                    if (pin) pin.focus();
                });
                return;
            }
            var cedit = e.target.closest('[data-psr-cost-edit]');
            if (cedit) {
                psrCostEdit = cedit.getAttribute('data-psr-cost-edit'); psrCostDraft = null; psrCostNote = ''; psrCostLotEdit = null;
                renderPsr();
                return;
            }
            var swb = e.target.closest('[data-psr-cost-swatch]');
            if (swb) {
                var sed = swb.closest('[data-psr-cost-editor]');
                if (sed) {
                    sed.querySelectorAll('[data-psr-cost-swatch]').forEach(function (b) { b.setAttribute('aria-pressed', b === swb ? 'true' : 'false'); });
                    var cin2 = sed.querySelector('[data-psr-cost-color]');
                    if (cin2) cin2.value = swb.getAttribute('data-psr-cost-swatch');
                }
                return;
            }
            var cle = e.target.closest('[data-psr-cost-lotedit]');
            if (cle) { psrCostLotEdit = cle.getAttribute('data-psr-cost-lotedit'); psrCostDraft = null; psrCostNote = ''; renderPsr(); return; }
            var cla = e.target.closest('[data-psr-cost-lotadd]');
            if (cla) { psrCostLotEdit = cla.getAttribute('data-psr-cost-lotadd') + ':new'; psrCostDraft = null; psrCostNote = ''; renderPsr(); return; }
            var clc = e.target.closest('[data-psr-cost-lotcancel]');
            if (clc) { psrCostLotEdit = null; psrCostDraft = null; psrCostNote = ''; renderPsr(); return; }
            var clsv = e.target.closest('[data-psr-cost-lotsave]');
            if (clsv) { psrCostSaveLot(clsv); return; }
            var clrm = e.target.closest('[data-psr-cost-lotremove]');
            if (clrm) { psrCostRemoveLot(clrm); return; }
            var csva = e.target.closest('[data-psr-cost-saveas]');
            if (csva) { psrCostSaveAs(csva); return; }
            if (e.target.closest('[data-psr-cost-cancel]')) {
                psrCostEdit = null; psrCostDraft = null; psrCostNote = ''; psrCostLotEdit = null;
                renderPsr();
                return;
            }
            var crm = e.target.closest('[data-psr-cost-remove]');
            if (crm) {
                var rtk = crm.getAttribute('data-psr-cost-remove');
                psrGate({ action: 'cost-remove', tick: rtk }, function () { psrCostRemove(rtk); });
                return;
            }
            var csv = e.target.closest('[data-psr-cost-save]');
            if (csv) { psrCostSave(csv); return; }
            /* A press on one of the moved-in editor's own buttons:
               let its machinery write, then re-read the targets
               line so the sheet never disagrees with the page. */
            if (psrEditorOpen && e.target.closest('[data-psr-editor]') && e.target.closest('button')) {
                setTimeout(function () { if (scrim && !scrim.hidden) renderPsr(); }, 400);
            }
        });
        scrim.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && e.target.hasAttribute && e.target.hasAttribute('data-psr-groc-in')) {
                e.preventDefault();
                var gb = scrim.querySelector('[data-psr-groc-add]');
                if (gb) gb.click();
            }
            if (e.key === 'Enter' && e.target.hasAttribute && e.target.hasAttribute('data-psr-tickin')) {
                e.preventDefault();
                var b = scrim.querySelector('[data-psr-addtick]');
                if (b) b.click();
            }
            if (e.key === 'Enter' && e.target.hasAttribute && e.target.hasAttribute('data-psr-cost-addtick')) {
                e.preventDefault();
                var cb = scrim.querySelector('[data-psr-cost-addgo]');
                if (cb) cb.click();
            }
        });
        return scrim;
    }
    /* (The tint controls that lived here left with the v2
       sheet: Johnny ruled 2026-12-04 that visitors get no tint
       choice. The header tint itself — applyTint above — is
       untouched.) */
    /* (renderMain / showView left with the old sheet: the v2
       sheet renders through renderPsr above, and it has no
       link view — the account doors live in the avatar menu
       and the bind sheet keeps its own face.) */

    /* The link view's face (Google linking build, 2026-12-03):
       the account state, painted from the Google linking block —
       one door in, the settled fact once linked. */
    /* BIND-FIX (2026-12-03): the Google door carries Google's official
       multicolor "G" — the published sign-in asset, its four paths
       unmodified — on a white disc beside the label. Painters set the
       label through gBtn so the mark survives every repaint; a bare
       text label or a redrawn mark is the defect Johnny recorded. */
    var GOOGLE_G = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 10 20 20" aria-hidden="true" focusable="false"><path d="M29.6 20.2273C29.6 19.5182 29.5364 18.8364 29.4182 18.1818H20V22.05H25.3818C25.15 23.3 24.4455 24.3591 23.3864 25.0682V27.5773H26.6182C28.5091 25.8364 29.6 23.2727 29.6 20.2273Z" fill="#4285F4"/><path d="M20 30C22.7 30 24.9636 29.1045 26.6181 27.5773L23.3863 25.0682C22.4909 25.6682 21.3454 26.0227 20 26.0227C17.3954 26.0227 15.1909 24.2636 14.4045 21.9H11.0636V24.4909C12.7091 27.7591 16.0909 30 20 30Z" fill="#34A853"/><path d="M14.4045 21.9C14.2045 21.3 14.0909 20.6591 14.0909 20C14.0909 19.3409 14.2045 18.7 14.4045 18.1V15.5091H11.0636C10.3864 16.8591 10 18.3864 10 20C10 21.6136 10.3864 23.1409 11.0636 24.4909L14.4045 21.9Z" fill="#FBBC04"/><path d="M20 13.9773C21.4681 13.9773 22.7863 14.4818 23.8227 15.4727L26.6909 12.6045C24.9591 10.9909 22.6954 10 20 10C16.0909 10 12.7091 12.2409 11.0636 15.5091L14.4045 18.1C15.1909 15.7364 17.3954 13.9773 20 13.9773Z" fill="#E94235"/></svg>';
    function gBtn(btn, label) {
        btn.innerHTML = '<span class="g-badge" aria-hidden="true">' + GOOGLE_G + '</span><span class="g-label"></span>';
        btn.querySelector('.g-label').textContent = label;
    }
    /* The link state still paints its surfaces (the account block
       calls this on every link change): the bind sheet keeps its
       own painter; the profile sheet re-reads its state. */
    function paintRcgLink() {
        if (scrim && !scrim.hidden) renderPsr();
    }
    window.__jboPaintRcgLink = paintRcgLink;
    function openSheet() {
        var A = window.__jboAuth;
        /* The sheet is an account surface (the sign-in rule,
           2026-12-04): a settled signed-out press raises the small
           sign-in popup and the sheet opens itself once the
           account settles — it never opens as a device-only sheet. */
        if (A && A.user === null) {
            psrResumeWrite({ action: 'open' });
            openGooglePopup();
            return;
        }
        if (A && A.user === undefined) {
            A.ensure().then(function () { openSheet(); });
            return;
        }
        buildSheet();
        psrCardNote = null;
        renderPsr();
        psrLastFocus = document.activeElement;
        savedOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        scrim.hidden = false;
        if (door) door.setAttribute('aria-expanded', 'true');
        refreshBound();
        if (window.__jboAccountSync) window.__jboAccountSync.kick();
        finFetch().then(function () { psrPruneWatch(); if (scrim && !scrim.hidden) renderPsr(); });
        if (window.__jboCovered) window.__jboCovered.ready().then(function () { psrPruneWatch(); });
        if (window.__jboMine) window.__jboMine.refresh();
        psrQuoteBeatStart();
        psrQotdLoad();
    }
    function closeSheet() {
        /* The moved-in editor goes home first, wherever the sheet
           closes from, so the page's own surfaces keep their node. */
        psrRestoreEditor();
        /* An open bio editor commits on the way out (REPRO-2,
           2026-12-07): every exit from this sheet — Done, the
           ×, the scrim, Esc, pagehide — funnels through here,
           and a member's typed words must never vanish on any
           of them. The edit state clears only when the commit
           says it may. */
        if (psrBioCommitOnClose()) {
            psrBioEdit = false; psrBioDraft = null; psrBioFailed = false;
        }
        /* The cost editor's typed numbers get the same
           protection in its own terms (REPRO-2): harvest the
           open editor's fields into its draft slot before the
           sheet's DOM goes away, so Done never silently
           empties a half-typed cost basis. The numbers stay
           uncommitted — validation still belongs to the
           editor's own Save. */
        var ced = scrim ? scrim.querySelector('[data-psr-cost-editor]') : null;
        if (ced) {
            var cdraft = { tick: '' };
            var ctickIn = ced.querySelector('[data-psr-cost-tick]');
            if (ctickIn) cdraft.tick = ctickIn.value || '';
            if (psrCostLotEdit) {
                var lp = String(psrCostLotEdit).split(':');
                cdraft.tick = lp[0];
                cdraft.lotTick = lp[0];
                cdraft.lotIdx = lp[1] === 'new' ? -1 : parseInt(lp[1], 10);
            }
            psrCostDraft = psrCostHarvest(ced, cdraft);
        }
        if (scrim) {
            scrim.hidden = true;
            document.body.style.overflow = savedOverflow;
        }
        if (door) door.setAttribute('aria-expanded', 'false');
        if (psrLastFocus && psrLastFocus.focus && document.contains(psrLastFocus)) {
            try { psrLastFocus.focus({ preventScroll: true }); } catch (e) { try { psrLastFocus.focus(); } catch (e2) {} }
        }
        psrLastFocus = null;
    }
    /* FIX 3c \u2014 the small sign-in popup: one door (the official
       G), one short line, a Not-now. Nothing else lives here; the
       full profile sheet is never the sign-in door. */
    var gpop = null;
    function closeGooglePopup() {
        if (gpop) gpop.hidden = true;
        if (door) door.setAttribute('aria-expanded', 'false');
    }
    function openGooglePopup() {
        if (!gpop) {
            gpop = document.createElement('div');
            gpop.className = 'psr-gpop-scrim';
            gpop.hidden = true;
            gpop.innerHTML = '<div class="psr-gpop" role="dialog" aria-modal="true" aria-label="Sign in">'
                + '<p class="psr-gpop-line">Sign in and your profile follows you to every device.</p>'
                + '<button type="button" class="psr-gpop-btn rcg-gpop-btn"></button>'
                + '<div class="psr-gpop-foot"><button type="button" class="psr-gpop-ghost rcg-gpop-done">Not now</button></div></div>';
            document.body.appendChild(gpop);
            var gbtn = gpop.querySelector('.rcg-gpop-btn');
            gBtn(gbtn, 'Continue with Google');
            gbtn.addEventListener('click', function () {
                var A3 = window.__jboAuth;
                if (A3 && A3.user) { if (window.__jboLinkAccount) window.__jboLinkAccount(true); closeGooglePopup(); }
                else if (window.__jboGoogleDoor) window.__jboGoogleDoor('rcg');
                else if (A3 && A3.signIn) A3.signIn('google');
            });
            gpop.querySelector('.rcg-gpop-done').addEventListener('click', closeGooglePopup);
            gpop.addEventListener('click', function (e) { if (e.target === gpop) closeGooglePopup(); });
        }
        gpop.hidden = false;
        if (door) door.setAttribute('aria-expanded', 'true');
    }
    window.__jboOpenGooglePopup = openGooglePopup;
    window.__jboCloseGooglePopup = closeGooglePopup;
    /* The header avatar's own press (Johnny, 2026-12-04 door;
       2026-12-08 direct press): the profile sheet's opener,
       exposed for the comments widget — pressing the picture
       in the header opens this sheet; there is no menu. */
    window.__jboOpenProfileSheet = openSheet;
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && scrim && !scrim.hidden) closeSheet();
        if (e.key === 'Escape' && gpop && !gpop.hidden) closeGooglePopup();
    });
    /* Leave-and-return, the platform pattern (Page Lifecycle API,
       2026-12-06): the sheet and the sign-in popup are chrome,
       never cargo — they close when the page is hidden, so the
       frozen back/forward snapshot is clean, and again if the
       page is restored from that cache with one open. */
    function closeSheetChrome() {
        if (scrim && !scrim.hidden) closeSheet();
        if (gpop && !gpop.hidden) closeGooglePopup();
    }
    window.addEventListener('pagehide', closeSheetChrome);
    /* The Grocery List count's snapshot is refreshed as the
       Cooking page is left, so the sheet's row stays true on
       every other page (see psrGroceryToBuy). */
    window.addEventListener('pagehide', function () {
        if (typeof window.__jboGroceryToBuy === 'function') { try { psrGroceryToBuy(); } catch (e) {} }
    });
    window.addEventListener('pageshow', function (e) {
        if (e.persisted) closeSheetChrome();
    });
    if (door) door.addEventListener('click', function () {
        /* FIX 3c: the signed-out chip opens the small sign-in popup
           (the Google door only). The full profile sheet is never
           the sign-in door; it opens from the signed-in state. */
        if (state() === 'out' && window.__jboOpenGooglePopup) { window.__jboOpenGooglePopup(); return; }
        openSheet();
    });

    /* ---------- live seams: the profile module's event, identity changes,
       and cross-tab store changes all re-render the door ---------- */
    document.addEventListener('jbo-profile', function () {
        renderDoor();
        if (scrim && !scrim.hidden) renderPsr();
    });
    document.addEventListener('jbo-identity', function () { refreshBound(); });
    window.addEventListener('storage', function (e) {
        if (e.key === ROSTER_KEY || e.key === UI_LS) renderDoor();
    });

    renderDoor();
    /* FIX 3: when the account settles \u2014 in or out \u2014 the door
       re-reads the bind and repaints in place, no reload. The Auth
       core loads after this block, so the subscription retries
       until it exists. */
    (function watchAuth(tries) {
        var A = window.__jboAuth;
        if (A && A.on) { A.on(function () { refreshBound(); renderDoor(); psrResumeRun(); if (scrim && !scrim.hidden) renderPsr(); }); return; }
        if (tries < 50) setTimeout(function () { watchAuth(tries + 1); }, 200);
    })(0);
    /* A press that left for sign-in (the redirect flow) completes
       itself on the return: its resume flag is in sessionStorage. */
    (function psrResumeBoot(tries) {
        var A = window.__jboAuth;
        if (A && A.ensure) { A.ensure().then(function () { psrResumeRun(); }); return; }
        if (tries < 25) setTimeout(function () { psrResumeBoot(tries + 1); }, 200);
    })(0);
})();

  // === ADMIN — the owner's queues, in the Explore menu =======
  // (2026-12-07, Johnny's ruling): no separate admin page and
  // nothing on the avatar — Admin is one more row inside the
  // Explore pages menu, and the waiting count rides the Explore
  // toggle itself, app-badge style, so he can see he has
  // something without opening the menu. Both counts and the row
  // exist ONLY for the owner: the gate is the data, exactly as
  // the ticker queue gates itself — the module asks the comments
  // Worker for GET /owner/counts on the owner's session, and
  // only a 200 (user 1, answered server-side) ever renders a
  // thing. Every other visitor's page never carries the row,
  // the badges, or this bubble's contents.
  //
  // The counts are the Worker's, counted live from the three
  // sets at the moment of the call (S164: a count is computed
  // from the set itself, never stored). Pressing Admin opens a
  // liquid-glass bubble — the site's glass pattern, the
  // .jc-bubble family widened for queue work — holding the
  // three queues with their own decisions in place:
  //   · stock tickers — /tickers/pending + /tickers/approve /
  //     /tickers/reject on the owner's session (the Finance
  //     queue's own routes, unchanged);
  //   · recipes held — the inbox's /owner/held (the publication
  //     gate's holds only, review.held), decided through the
  //     inbox's /owner/approve and /owner/delete on the owner's
  //     session: the module presents the Auth core's stored
  //     session token as a Bearer, and the inbox has it verified
  //     by the comments Worker server-to-server. No owner key
  //     exists anywhere in Admin (Johnny's ruling, 2026-12-07) —
  //     the session is the only credential; the Cooking page's
  //     own key-gated queue is a different surface, untouched;
  //   · comments held — /owner/held + /owner/approve /
  //     /owner/reject on the owner's session, calling the same
  //     handlers the admin-token routes call.
  //   · cover photos held — /owner/cover-held +
  //     /owner/cover-approve / /owner/cover-reject on the
  //     owner's session (2026-12-07, the recipe cover
  //     competition): a member's photo for a dish's cover,
  //     held until the owner decides; approved takes stand
  //     in the dish's gallery on the Cooking page, ranked by
  //     hearts, and the owner crowns the winner there.
  //   · usage counting — (2026-12-08, analytics Slice 1): a
  //     small section holding one control, the device flag
  //     behind the usage counter's gate 2 (jbo-nocount-v1 in
  //     this browser's storage): while it stands, usage.js
  //     never counts this device. It is the cover for Johnny
  //     signed OUT on his own machines — signed in, the
  //     session gate already excludes him server-side. The
  //     button flips the flag on THIS device only.
  //   · subscribers — (2026-12-08, Johnny's ask): the live
  //     subscriber counts for the four alert picks, read from
  //     the subscriber-count Worker's /count and shown as a
  //     counts row with the total set apart — no queue, no
  //     decisions. The comments Worker remembers the baseline
  //     the owner last acknowledged (/owner/subscribers) and
  //     the changes seen against it (/owner/subscribers/
  //     observe on every read, /owner/subscribers/ack on the
  //     banner's Acknowledge button): an unacknowledged change
  //     raises a banner naming the pick, the move, and when the
  //     change was first seen, and the section keeps a short
  //     history under it. While the bubble stays open the
  //     counts re-read once a minute; closing the bubble stops
  //     the poll. The session is the only credential here too,
  //     and no Buttondown key exists anywhere in this section.
  //   · usage — (2026-12-09, analytics Slice 2 Slice B): the
  //     Usage dashboard (DESIGN §4) directly below Subscribers,
  //     read from the comments Worker's owner-gated
  //     GET /owner/usage?range=today|7d|30d — verdict sentence
  //     first, four KPI cards, top pages, and the filter-health
  //     footer. It re-reads on open and on the same one-minute
  //     poll as Subscribers while the bubble stays open. Below
  //     the cards sits the audience funnel (2026-12-09):
  //     Visitors (split new/returning by first sighting) →
  //     Signed in (real accounts, all time, owner never
  //     counted) → Subscribed (the Subscribers section's own
  //     total, shared state — never a second read).
  // A decision re-reads the counts, so the badges move with the
  // queues and disappear at zero without a reload. Closing the
  // bubble returns the page to exactly where it was (the
  // close-returns rule): the scroll recorded at open is the
  // scroll at close.
  //   · the dashboard shell — (2026-12-09, Johnny's ruling):
  //     the bubble opens on a glance (what's waiting, in
  //     numbers, one quiet line when nothing waits) with the
  //     sections behind a tab row in the profile sheet's own
  //     language — Dashboard · Recipes · Comments · Covers ·
  //     Tickers · Subscribers · Changes · Usage ·
  //     Notifications — each work queue's pending count
  //     riding its tab from the same /owner/counts legs the
  //     badges read (subsChanges included), so the glance,
  //     the tabs and the badges are three views of one count
  //     and can never disagree. The Subscribers section
  //     splits in two: the counts live on Subscribers; the
  //     change banner and history live on Changes, fed by
  //     the same observe read. Usage counting rides the
  //     foot of the Usage panel; Notifications keeps its
  //     own tab with its device controls.
  (function () {
    'use strict';
    if (window.__jboAdmin) return;
    window.__jboAdmin = true;

    var INBOX = 'https://recipe-inbox.johnbryantoneal.workers.dev';
    var SUBS_COUNT_URL =
      'https://subscriber-count.johnbryantoneal.workers.dev/count';
    var SUBS_PICKS = [
      { key: 'bitcoin', name: 'Bitcoin alerts' },
      { key: 'finance', name: 'Johnny’s indicator alerts' },
      { key: 'politicians', name: 'Politicians’ trades alerts' },
      { key: 'insiders', name: 'Insiders’ trades alerts' },
    ];
    var subsTimer = null;   // the 60s re-read while the bubble is open
    var subsInFlight = false;
    var subsShown = null;   // the counts on screen right now
    var subsGood = null;    // last good {counts, body} for the failure path
    var usageRange = 'today'; // the Usage section's range control
    var usageInFlight = false;
    var usageGood = null;   // last good /owner/usage body
    var usageSec = null;    // the open Usage section, for the poll
    var counts = null;      // {tickers, recipes, comments, covers,
    //   subsChanges, total} — the one counts read (badge lane)
    var countsState = 'loading'; // the glance's read state
    var tabBtns = null;     // tab key -> {btn, badge} while open
    var tabPanels = null;   // tab key -> panel element while open
    var glanceList = null;  // the Dashboard panel's rows
    var adminBody = null;   // the open bubble's scrolling body
    var subsSec = null;     // the open Subscribers section
    var changesSec = null;  // the open Changes section
    var ownerKnown = false; // a 200 from /owner/counts this view
    var rowEl = null, rowBadge = null, toggleBadge = null;
    var wireRowEl = null;   // the Wire Editor row (Slice F, below)
    var recipesSecRef = null; // the open Admin's Recipes section
    var adminCardOpen = null; // the in-place held card, when one
                              // stands: {id, box, slot, iframe,
                              // btn, savedScroll}
    var adminCardMsgBound = false;
    var scrim = null, subEl = null, bubbleScrollY = 0, savedOverflow = '';

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    }

    function injectAdminStyle() {
      if (document.getElementById('jbo-admin-style')) return;
      var css =
        '.jbo-admin-badge{display:inline-flex;align-items:center;' +
        'justify-content:center;min-width:18px;height:18px;' +
        'padding:0 5px;border-radius:999px;background:#ff3b30;' +
        'color:#fff;font-size:11px;font-weight:700;line-height:1;' +
        'font-style:normal;flex:none}' +
        '.jbo-admin-badge[hidden]{display:none}' +
        '.jbo-admin-toggle-badge{margin-left:6px;vertical-align:2px}' +
        '.jbo-admin-row{display:flex;align-items:center;' +
        'justify-content:space-between;gap:.6rem;width:100%;' +
        'box-sizing:border-box;padding:8px 12px;border:none;' +
        'border-radius:8px;background:none;cursor:pointer;' +
        'color:var(--text-color,#e8e4da);font:inherit;' +
        'font-size:.9rem;font-weight:500;text-align:left;' +
        'white-space:nowrap}' +
        '.jbo-admin-row:hover{background:var(--hover-bg,' +
        'rgba(140,135,120,.16))}' +
        // The bubble: the .jc-bubble glass, widened for queues —
        // same scrim, same material, same blur; the interior
        // scrolls under a fixed head so a long queue never pushes
        // the panel off the screen (one-screen discipline).
        '.jc-bubble.jc-admin{max-width:560px;text-align:left;' +
        'display:flex;flex-direction:column;' +
        'max-height:min(720px,calc(100dvh - 36px));padding:0;' +
        'overflow:hidden}' +
        '.jc-admin-head{display:flex;align-items:center;gap:.6rem;' +
        'padding:1rem 1.15rem .7rem;flex:none}' +
        '.jc-admin-title{font-size:1.05rem;font-weight:700;flex:1;' +
        'min-width:0}' +
        '.jc-admin-sub{color:var(--subtext-color,#9a958a);' +
        'font-size:.85rem;padding:0 1.15rem .6rem;flex:none}' +
        '.jc-admin-x{flex:none;width:32px;height:32px;' +
        'border-radius:50%;border:1px solid var(--border-color,' +
        'rgba(140,135,120,.4));background:none;cursor:pointer;' +
        'color:var(--text-color,#e8e4da);font-size:1rem;' +
        'line-height:1;padding:0}' +
        '.jc-admin-body{overflow-y:auto;padding:0 1.15rem 1.1rem;' +
        '-webkit-overflow-scrolling:touch}' +
        '.jc-admin-sec{margin-top:.6rem;border:1px solid ' +
        'var(--border-color,rgba(140,135,120,.35));' +
        'border-radius:14px;padding:.65rem .7rem .7rem;' +
        'background:var(--card-bg,rgba(38,36,31,.6))}' +
        '.jc-admin-sec:first-child{margin-top:.1rem}' +
        '.jc-admin-sec h3{margin:0 0 .3rem;font-size:.8rem;' +
        'font-weight:700;letter-spacing:.06em;text-transform:' +
        'uppercase;color:var(--text-color,#e8e4da)}' +
        '.jc-admin-sec-line{color:var(--subtext-color,#9a958a);' +
        'font-size:.85rem;line-height:1.4;margin:0 0 .5rem}' +
        '.jc-algo-h{font-weight:700;font-size:.92rem;' +
        'margin:.85rem 0 .3rem;color:var(--text-color,#e8e4da)}' +
        '.jc-algo-h:first-child{margin-top:.1rem}' +
        '.jc-algo-p{font-size:.9rem;line-height:1.5;' +
        'margin:0 0 .45rem;color:var(--text-color,#e8e4da)}' +
        '.jc-algo-list{margin:0 0 .45rem;padding-left:1.3rem;' +
        'font-size:.9rem;line-height:1.5;' +
        'color:var(--text-color,#e8e4da)}' +
        '.jc-algo-list li{margin-bottom:.2rem}' +
        '.jc-admin-empty{color:var(--subtext-color,#9a958a);' +
        'font-size:.9rem;margin:.1rem 0 .2rem}' +
        '.jc-admin-item{border:1px solid var(--border-color,' +
        'rgba(140,135,120,.35));border-radius:14px;' +
        'padding:.65rem .75rem;margin-bottom:.55rem;' +
        'background:var(--card-bg,rgba(38,36,31,.6))}' +
        '.jc-admin-item-head{display:flex;align-items:baseline;' +
        'gap:.5rem;flex-wrap:wrap}' +
        '.jc-admin-item-title{font-weight:700;font-size:.95rem;' +
        'color:var(--text-color,#e8e4da)}' +
        '.jc-admin-item-meta{color:var(--subtext-color,#9a958a);' +
        'font-size:.8rem}' +
        '.jc-admin-item-body{font-size:.9rem;line-height:1.4;' +
        'margin-top:.3rem;white-space:pre-wrap;' +
        'word-break:break-word}' +
        '.jc-admin-btns{display:flex;gap:.5rem;margin-top:.6rem}' +
        '.jc-admin-btns button{font:inherit;font-weight:600;' +
        'cursor:pointer;border-radius:999px;padding:.42rem .95rem;' +
        'border:1px solid var(--border-color,' +
        'rgba(140,135,120,.4));background:var(--glass-bg,' +
        'rgba(60,58,50,.35));color:var(--text-color,#e8e4da)}' +
        '.jc-admin-btns button:hover{border-color:var(--link-color,' +
        '#7db4e8)}' +
        '.jc-admin-btns button[disabled]{opacity:.5;cursor:default}' +
        '.jc-admin-btns .jc-admin-approve{' +
        'border-color:var(--link-color,#7db4e8);' +
        'color:var(--link-color,#7db4e8)}' +
        '.jc-admin-err{color:#ff8a75;font-size:.85rem;' +
        'margin-top:.45rem}' +
        '.jc-admin-thumb{display:block;width:100%;' +
        'aspect-ratio:6/5;object-fit:cover;border-radius:10px;' +
        'margin-bottom:.5rem;outline:1px solid ' +
        'rgba(0,0,0,.1);outline-offset:-1px}' +
        // The Subscribers section: a plain counts row (name
        // left, count right, numbers tabular so they line up),
        // the total set apart by a rule, a change banner on the
        // queue item's frame with the accent border, and small
        // history lines in the subtext voice.
        '.jc-sub-row{display:flex;align-items:baseline;' +
        'justify-content:space-between;gap:.6rem;padding:.35rem 0}' +
        '.jc-sub-name{font-size:.92rem;' +
        'color:var(--subtext-color,#9a958a)}' +
        '.jc-sub-count{font-variant-numeric:tabular-nums;' +
        'font-weight:700;color:var(--text-color,#e8e4da)}' +
        '.jc-sub-total{border-top:1px solid var(--border-color,' +
        'rgba(140,135,120,.35));margin-top:.35rem;' +
        'padding-top:.55rem;font-weight:700}' +
        '.jc-sub-banner{border-color:var(--link-color,#7db4e8)}' +
        '.jc-sub-label{font-weight:700;font-size:.85rem;' +
        'color:var(--text-color,#e8e4da);' +
        'margin:.65rem 0 .25rem}' +
        '.jc-sub-line{color:var(--subtext-color,#9a958a);' +
        'font-size:.85rem;padding:.15rem 0}' +
        // The Usage section (2026-12-09, analytics Slice 2
        // Slice B): the standing line in small type, the verdict
        // sentence leading, one segmented range control, four
        // KPI cards in the Stripe shape (label, big number,
        // delta, sparkline, period label) on the queue item's
        // frame, ranked page rows with a thin share bar, and
        // the filter-health footer in the subtext voice.
        '.jc-use-stand{color:var(--subtext-color,#9a958a);' +
        'font-size:.82rem;line-height:1.45;margin:.1rem 0 .55rem}' +
        '.jc-use-verdict{font-size:1rem;font-weight:600;' +
        'color:var(--text-color,#e8e4da);' +
        'line-height:1.45;margin:.1rem 0 .6rem}' +
        '.jc-use-prefix{color:var(--subtext-color,#9a958a);' +
        'font-size:.85rem;line-height:1.45;margin:.1rem 0 .35rem}' +
        '.jc-use-seg{display:flex;gap:0;border:1px solid ' +
        'var(--border-color,rgba(140,135,120,.4));' +
        'border-radius:999px;padding:2px;margin-bottom:.65rem;' +
        'background:var(--glass-bg,rgba(60,58,50,.35))}' +
        '.jc-use-seg button{flex:1;font:inherit;font-size:.78rem;' +
        'font-weight:600;cursor:pointer;border:none;' +
        'white-space:nowrap;' +
        'border-radius:999px;padding:.34rem .2rem;background:none;' +
        'color:var(--subtext-color,#9a958a)}' +
        '.jc-use-seg button[aria-pressed="true"]{' +
        'background:var(--card-bg,rgba(38,36,31,.85));' +
        'color:var(--text-color,#e8e4da)}' +
        '.jc-use-kpis{display:grid;' +
        'grid-template-columns:1fr 1fr;gap:.55rem;' +
        'margin-bottom:.65rem}' +
        '.jc-use-kpi{border:1px solid var(--border-color,' +
        'rgba(140,135,120,.35));border-radius:14px;' +
        'padding:.6rem .7rem;background:var(--card-bg,' +
        'rgba(38,36,31,.6))}' +
        '.jc-use-kpi-label{font-size:.72rem;font-weight:700;' +
        'letter-spacing:.06em;text-transform:uppercase;' +
        'color:var(--subtext-color,#9a958a)}' +
        '.jc-use-big{font-size:1.55rem;font-weight:700;' +
        'color:var(--text-color,#e8e4da);' +
        'font-variant-numeric:tabular-nums;line-height:1.15;' +
        'margin:.15rem 0 .1rem}' +
        '.jc-use-big-split{font-size:1.05rem;padding-top:.3rem}' +
        '.jc-use-delta{font-size:.8rem;color:var(--subtext-color,' +
        '#9a958a);font-variant-numeric:tabular-nums}' +
        '.jc-use-note{font-size:.78rem;color:var(--subtext-color,' +
        '#9a958a);line-height:1.4;margin-top:.2rem}' +
        '.jc-use-spark{display:block;margin-top:.35rem}' +
        '.jc-use-bar{height:3px;border-radius:2px;' +
        'background:var(--hover-bg,rgba(140,135,120,.25));' +
        'margin:.1rem 0 .3rem;overflow:hidden}' +
        '.jc-use-bar i{display:block;height:100%;border-radius:2px;' +
        'background:var(--link-color,#7db4e8)}' +
        '.jc-use-foot{color:var(--subtext-color,#9a958a);' +
        'font-size:.82rem;line-height:1.5;margin-top:.6rem}' +
        '.jc-use-group{font-size:.78rem;font-weight:700;' +
        'letter-spacing:.05em;text-transform:uppercase;' +
        'color:var(--subtext-color,#9a958a);margin:.55rem 0 .1rem}' +
        '.jc-use-group-note{text-transform:none;letter-spacing:0;' +
        'font-weight:400}' +
        '.jc-use-feat{display:flex;align-items:center;gap:.6rem;' +
        'padding:.16rem 0}' +
        '.jc-use-feat-name{flex:1;font-size:.92rem;' +
        'color:var(--text-color,#e8e4da)}' +
        '.jc-use-feat-count{font-weight:700;' +
        'font-variant-numeric:tabular-nums;' +
        'color:var(--text-color,#e8e4da)}' +
        '.jc-use-feat .jc-use-spark{margin-top:0;flex:none}' +
        '.jc-use-dims{font-size:.8rem;' +
        'color:var(--subtext-color,#9a958a);margin:-.02rem 0 .22rem}' +
        '.jc-use-journey{font-size:.92rem;line-height:1.55;' +
        'color:var(--text-color,#e8e4da);margin:.05rem 0 .3rem}' +
        // The day-by-day table + CSV export (2026-12-14).
        '.jc-use-tablewrap{max-height:240px;overflow-y:auto;' +
        'margin-bottom:.5rem;border:1px solid ' +
        'var(--border-color,rgba(140,135,120,.35));' +
        'border-radius:14px;background:var(--card-bg,' +
        'rgba(38,36,31,.6))}' +
        '.jc-use-table{width:100%;border-collapse:collapse;' +
        'font-size:.85rem;font-variant-numeric:tabular-nums;' +
        'color:var(--text-color,#e8e4da)}' +
        '.jc-use-table th{position:sticky;top:0;text-align:right;' +
        'font-size:.7rem;letter-spacing:.05em;' +
        'text-transform:uppercase;' +
        'color:var(--subtext-color,#9a958a);' +
        'background:var(--card-bg,rgba(38,36,31,.6));' +
        'padding:.45rem .6rem}' +
        '.jc-use-table th:first-child{text-align:left}' +
        '.jc-use-table td{text-align:right;padding:.32rem .6rem;' +
        'border-top:1px solid ' +
        'var(--border-color,rgba(140,135,120,.18))}' +
        '.jc-use-table td:first-child{text-align:left}' +
        '.jc-use-csv{font:inherit;font-size:.85rem;font-weight:600;' +
        'cursor:pointer;border:1px solid ' +
        'var(--border-color,rgba(140,135,120,.4));' +
        'border-radius:999px;padding:.34rem .8rem;' +
        'background:var(--glass-bg,rgba(60,58,50,.35));' +
        'color:var(--text-color,#e8e4da);margin-bottom:.65rem}' +
        '.jc-use-csv:active{transform:scale(.96)}' +
        // The dashboard shell (2026-12-09): the tab row in the
        // profile sheet's .psr-cat language, one panel per
        // destination, a status line that renders only when
        // it has a fact (:empty hides it), and the glance's
        // tappable queue rows in the counts-row language.
        '.jc-admin-tabbar{display:flex;flex-wrap:wrap;gap:8px;' +
        'justify-content:center;padding:.1rem 1.15rem .65rem;' +
        'flex:none}' +
        '.jc-admin-tab{flex:0 0 auto;font:inherit;' +
        'font-size:.84rem;font-weight:650;' +
        'color:var(--subtext-color,#9a958a);' +
        'background:color-mix(in srgb,' +
        'var(--text-color,#e8e4da) 6%,' +
        'var(--card-bg,rgba(38,36,31,.6)));' +
        'border:1px solid var(--border-color,' +
        'rgba(140,135,120,.4));border-radius:12px;' +
        'padding:6px 12px;cursor:pointer;' +
        'touch-action:manipulation;white-space:nowrap;' +
        'display:inline-flex;align-items:center;gap:.45rem}' +
        '.jc-admin-tab:active{transform:scale(.96)}' +
        '.jc-admin-tab[aria-selected="true"]{' +
        'background:var(--accent-color,#7db4e8);' +
        'border-color:transparent;color:#fff}' +
        '.jc-admin-panel{padding-top:.15rem}' +
        '.jc-admin-status{font-size:.85rem;' +
        'color:var(--subtext-color,#9a958a);margin:0 0 .5rem}' +
        '.jc-admin-status:empty{display:none}' +
        '.jc-admin-glance-row{display:flex;align-items:center;' +
        'justify-content:space-between;gap:.6rem;width:100%;' +
        'box-sizing:border-box;font:inherit;text-align:left;' +
        'background:none;border:none;border-bottom:1px solid ' +
        'var(--border-color,rgba(140,135,120,.35));' +
        'padding:.6rem .1rem;cursor:pointer;' +
        'color:var(--text-color,#e8e4da)}' +
        '.jc-admin-glance-name{font-size:.95rem;font-weight:600}' +
        '.jc-admin-glance-right{display:inline-flex;' +
        'align-items:center;gap:.5rem}' +
        '.jc-admin-glance-chev{color:var(--subtext-color,' +
        '#9a958a);font-size:1rem}' +
        '.jc-admin-subby{font-size:.82rem;margin-top:.25rem;' +
        'color:var(--subtext-color,#9a958a)}' +
        // The in-place held card (2026-12-10): the slot under
        // a Recipes row, holding the frame the deck's own page
        // renders the card in. The frame is borderless and
        // transparent — the card reads as part of the sheet —
        // and its height is set from the card's own report, so
        // the sheet's scroll stays the one scroll.
        '.jc-admin-card-slot{margin-top:.6rem}' +
        '.jc-admin-card-frame{display:block;width:100%;' +
        'border:0;border-radius:12px;background:transparent;' +
        'min-height:430px}' +
        '.jc-admin-more{cursor:pointer}' +
        '.jc-admin-more-hint{color:var(--link-color,#7db4e8);' +
        'font-size:.8rem;font-weight:600;margin-left:.35rem}';
      var st = el('style');
      st.id = 'jbo-admin-style';
      st.textContent = css;
      document.head.appendChild(st);
    }

    function when(ms) {
      if (!ms) return '';
      try {
        return new Date(ms).toLocaleString(undefined, {
          month: 'short', day: 'numeric',
          hour: 'numeric', minute: '2-digit',
        });
      } catch (e) { return ''; }
    }

    // --- the counts ------------------------------------------------
    function fetchCounts() {
      var A = window.__jboAuth;
      if (!A || !A.call) return Promise.resolve(null);
      return A.call('/owner/counts', {
        headers: { 'X-Comments-Request': '1' },
      }).then(function (res) {
        if (res.status === 200 && res.body &&
            typeof res.body.total === 'number') {
          ownerKnown = true;
          counts = res.body;
          renderChrome();
          countsState = 'ok';
          paintTabBadges();
          paintGlance();
          if (scrim && subEl) {
            subEl.textContent = counts.total > 0
              ? counts.total + ' waiting on you'
              : 'Nothing waiting on you.';
          }
          return counts;
        }
        if (res.status === 401 || res.status === 403) {
          ownerKnown = false;
          counts = null;
          teardownChrome();
        }
        if (!counts && ownerKnown) {
          countsState = 'failed';
          paintGlance();
        }
        return null;
      }).catch(function () {
        if (!counts && ownerKnown) {
          countsState = 'failed';
          paintGlance();
        }
        return null;
      });
    }

    // --- The Wire Editor door (2026-12-09, analytics Slice F) -----
    // One more row beside Admin in the Explore pages menu, under
    // the SAME gate: this module renders nothing until the
    // comments Worker's GET /owner/counts answers 200 on the
    // signed-in session (ownerKnown), and teardownChrome() takes
    // both rows back down together — so the Wire Editor row
    // exists for the owner alone, exactly as Admin does. No new
    // gate, no new credential: the session is the only credential
    // here too, and no Wire key exists anywhere in this module.
    //
    // The target mirrors the proof page's "Open The Wire Editor"
    // door on the Wire Worker (wire-worker-build/worker/index.js,
    // proofPage): that door is an anchor to /editor/<date> on the
    // Wire Worker's own base, where <date> is the date of the
    // draft the page is for. The living draft is the NEXT send
    // day's draft, and the machinery that builds it
    // (wire-draft.service) assembles TOMORROW's draft — the
    // America/New_York calendar date plus one day, every day,
    // with no weekday or holiday skip: on a Friday the living
    // draft is Saturday's, on the day before a market holiday it
    // is the holiday's. This row resolves its date the same way
    // at press time, so the entry always lands on the draft the
    // system is actually building. The Editor page itself stays
    // behind the Wire Worker's own key gate — the press reaches
    // it through the session bridge (openWireEditor, below): a
    // five-minute pass minted on this same owner session, never
    // a key of its own.
    var WIRE_BASE = 'https://wire.johnbryantoneal.workers.dev';
    function wireEditorDate(now) {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(now || new Date());
      var y = 0, m = 0, d = 0;
      parts.forEach(function (p) {
        if (p.type === 'year') y = Number(p.value);
        else if (p.type === 'month') m = Number(p.value);
        else if (p.type === 'day') d = Number(p.value);
      });
      var t = new Date(Date.UTC(y, m - 1, d + 1));
      function pad(n) { return (n < 10 ? '0' : '') + n; }
      return t.getUTCFullYear() + '-' +
        pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
    }
    function wireEditorUrl(now) {
      return WIRE_BASE + '/editor/' + wireEditorDate(now);
    }
    // The press (2026-12-09, the session bridge): mint a
    // five-minute Editor pass at the comments Worker's
    // POST /owner/editor-pass on this same owner session and land
    // on the Editor with the pass in hand; the Wire Worker trades
    // it for the keyed Editor page of the date it names. If the
    // mint cannot be answered, the press falls back to the bare
    // door — the same landing this row had before the bridge.
    function openWireEditor() {
      var A = window.__jboAuth;
      var date = wireEditorDate();
      if (!A || !A.call) {
        window.location.assign(wireEditorUrl());
        return;
      }
      A.call('/owner/editor-pass', {
        method: 'POST',
        headers: { 'X-Comments-Request': '1' },
        body: JSON.stringify({ date: date }),
      }).then(function (res) {
        if (res.status === 200 && res.body && res.body.pass) {
          window.location.assign(WIRE_BASE + '/editor/' + date +
            '?p=' + encodeURIComponent(res.body.pass));
        } else {
          window.location.assign(wireEditorUrl());
        }
      }).catch(function () {
        window.location.assign(wireEditorUrl());
      });
    }
    // The gate harness reads the resolution through this hook;
    // the row's own press resolves through the same function.
    window.__jboWireDoor = wireEditorUrl;

    function makeBadge(cls) {
      var b = el('span', 'jbo-admin-badge ' + (cls || ''));
      b.hidden = true;
      return b;
    }

    function paintBadges() {
      var total = counts ? counts.total : 0;
      [rowBadge, toggleBadge].forEach(function (b) {
        if (!b) return;
        b.hidden = !(total > 0);
        b.textContent = total > 0 ? String(total) : '';
      });
      paintAppBadge();
    }

    // The app-icon badge (2026-12-09, Tier 1 of Johnny's
    // home-screen ruling): the SAME total the pills show, set
    // on the installed app's icon through the Badging API
    // whenever the count settles in a running app — cleared at
    // zero, and cleared when the owner signs out (the queues
    // are no longer this device's to announce). Capability-
    // detected: where the API does not exist (a browser tab, an
    // older OS) it silently does nothing and the pills above
    // still carry the number.
    function paintAppBadge() {
      try {
        if (!('setAppBadge' in navigator)) return;
        var p = null;
        if (ownerKnown && counts && counts.total > 0) {
          p = navigator.setAppBadge(counts.total);
        } else if ('clearAppBadge' in navigator) {
          p = navigator.clearAppBadge();
        }
        if (p && p.catch) p.catch(function () {});
      } catch (e) { /* the icon is a courtesy, never a failure */ }
    }

    function renderChrome() {
      if (!ownerKnown) return;
      var menu = document.getElementById('nav-menu');
      var toggle = document.getElementById('nav-toggle');
      if (!menu || !toggle) return;
      injectAdminStyle();
      if (!rowEl) {
        rowEl = el('button', 'jbo-admin-row');
        rowEl.type = 'button';
        rowEl.setAttribute('role', 'menuitem');
        var label = el('span', null, 'Admin');
        rowBadge = makeBadge('');
        rowEl.appendChild(label);
        rowEl.appendChild(rowBadge);
        rowEl.addEventListener('click', function () {
          closePagesMenu();
          openAdmin();
        });
        menu.appendChild(rowEl);
      }
      if (!wireRowEl) {
        wireRowEl = el('button', 'jbo-admin-row');
        wireRowEl.type = 'button';
        wireRowEl.setAttribute('role', 'menuitem');
        wireRowEl.appendChild(el('span', null, 'The Wire Editor'));
        wireRowEl.addEventListener('click', function () {
          closePagesMenu();
          openWireEditor();
        });
        // Beside Admin: directly after the Admin row in the menu.
        if (rowEl && rowEl.nextSibling) {
          menu.insertBefore(wireRowEl, rowEl.nextSibling);
        } else {
          menu.appendChild(wireRowEl);
        }
      }
      if (!toggleBadge) {
        toggleBadge = makeBadge('jbo-admin-toggle-badge');
        toggle.appendChild(toggleBadge);
      }
      adminReturnRun();
      paintBadges();
    }

    function teardownChrome() {
      if (wireRowEl) { wireRowEl.remove(); wireRowEl = null; }
      if (rowEl) { rowEl.remove(); rowEl = null; rowBadge = null; }
      if (toggleBadge) {
        toggleBadge.remove();
        toggleBadge = null;
      }
      paintAppBadge();
      closeAdmin();
    }

    function closePagesMenu() {
      var menu = document.getElementById('nav-menu');
      var toggle = document.getElementById('nav-toggle');
      if (menu) menu.classList.remove('open');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }

    // --- the dashboard shell ------------------------------------
    // Every count in the shell is painted from the ONE counts
    // read (/owner/counts — the legs the badges ride, the
    // subscriber-changes leg included): the glance's rows, the
    // tab badges and the queues' own lists are three views of
    // one set, never three counts.
    var ADMIN_TABS = [
      { key: 'dash', label: 'Dashboard' },
      { key: 'recipes', label: 'Recipes', leg: 'recipes',
        gname: 'Recipes held' },
      { key: 'comments', label: 'Comments', leg: 'comments',
        gname: 'Comments held' },
      { key: 'covers', label: 'Covers', leg: 'covers',
        gname: 'Cover photos held' },
      { key: 'tickers', label: 'Tickers', leg: 'tickers',
        gname: 'Stock tickers' },
      { key: 'subs', label: 'Subscribers' },
      { key: 'changes', label: 'Changes', leg: 'subsChanges',
        gname: 'Changes' },
      { key: 'usage', label: 'Usage' },
      { key: 'notif', label: 'Notifications' },
      { key: 'algo', label: "Johnny's Indicator — Algorithm" },
    ];

    function paintTabBadges() {
      if (!tabBtns) return;
      ADMIN_TABS.forEach(function (t) {
        if (!t.leg) return;
        var rec = tabBtns[t.key];
        if (!rec || !rec.badge) return;
        var n = counts ? (counts[t.leg] || 0) : 0;
        rec.badge.hidden = !(n > 0);
        rec.badge.textContent = n > 0 ? String(n) : '';
      });
    }

    function paintGlance() {
      if (!glanceList) return;
      glanceList.textContent = '';
      if (countsState === 'loading') {
        glanceList.appendChild(el('p', 'jc-admin-empty',
          'Loading…'));
        return;
      }
      if (countsState === 'failed' || !counts) {
        glanceList.appendChild(el('p', 'jc-admin-empty',
          'Couldn’t load.'));
        return;
      }
      if (!(counts.total > 0)) {
        glanceList.appendChild(el('p', 'jc-admin-empty',
          'Nothing waiting on you.'));
        return;
      }
      ADMIN_TABS.forEach(function (t) {
        if (!t.leg) return;
        var n = counts[t.leg] || 0;
        if (!(n > 0)) return;
        var row = el('button', 'jc-admin-glance-row');
        row.type = 'button';
        row.appendChild(el('span', 'jc-admin-glance-name',
          t.gname));
        var right = el('span', 'jc-admin-glance-right');
        right.appendChild(el('span', 'jc-sub-count', String(n)));
        right.appendChild(el('span', 'jc-admin-glance-chev',
          '›'));
        row.appendChild(right);
        row.addEventListener('click', function () {
          activateTab(t.key);
        });
        glanceList.appendChild(row);
      });
    }

    function activateTab(key) {
      if (!tabBtns || !tabPanels) return;
      ADMIN_TABS.forEach(function (t) {
        var rec = tabBtns[t.key];
        if (rec) {
          rec.btn.setAttribute('aria-selected',
            t.key === key ? 'true' : 'false');
        }
        var p = tabPanels[t.key];
        if (p) p.hidden = t.key !== key;
      });
      if (adminBody) adminBody.scrollTop = 0;
    }

    // --- the bubble --------------------------------------------------
    function closeAdmin() {
      if (subsTimer) {
        clearInterval(subsTimer);
        subsTimer = null;
      }
      adminCardOpen = null;
      recipesSecRef = null;
      usageSec = null;
      tabBtns = null;
      tabPanels = null;
      glanceList = null;
      adminBody = null;
      subsSec = null;
      changesSec = null;
      if (!scrim) return;
      scrim.remove();
      scrim = null;
      subEl = null;
      document.documentElement.style.overflow = savedOverflow;
      if (window.scrollY !== bubbleScrollY) {
        window.scrollTo(0, bubbleScrollY);
      }
    }

    function itemShell(title, meta) {
      var box = el('div', 'jc-admin-item');
      var head = el('div', 'jc-admin-item-head');
      head.appendChild(el('span', 'jc-admin-item-title', title));
      if (meta) head.appendChild(el('span', 'jc-admin-item-meta', meta));
      box.appendChild(head);
      return box;
    }

    function btnRow(buttons) {
      var row = el('div', 'jc-admin-btns');
      buttons.forEach(function (b) { row.appendChild(b); });
      return row;
    }

    function mkBtn(label, cls, fn) {
      var b = el('button', cls || '', label);
      b.type = 'button';
      b.addEventListener('click', function () { fn(b); });
      return b;
    }

    // One decision's whole life: lock the row's buttons, run the
    // queue's own call, and on success take the row out and
    // re-read the counts so every number on the page — the
    // section heading, the row badge, the Explore badge — is the
    // queues' own truth again. A refusal leaves the row standing
    // with the reason under it.
    function decide(box, sec, callFn) {
      var btns = box.querySelectorAll('button');
      btns.forEach(function (b) { b.disabled = true; });
      var old = box.querySelector('.jc-admin-err');
      if (old) old.remove();
      return callFn().then(function (ok) {
        if (ok) {
          box.remove();
          sec.count--;
          paintSecHead(sec);
          return fetchCounts();
        }
        btns.forEach(function (b) { b.disabled = false; });
        box.appendChild(el('div', 'jc-admin-err',
          'Didn’t go through.'));
        return null;
      });
    }

    function paintSecHead(sec) {
      // The count rides the section's tab now, painted from
      // the one counts read; a decision's fetchCounts repaints
      // the glance and the badges from the queues' own answer.
      paintTabBadges();
      paintGlance();
      if (sec.count === 0 && !sec.list.firstChild) {
        sec.list.appendChild(
          el('p', 'jc-admin-empty', 'Nothing waiting.'));
      }
    }

    function section(panel, name, line) {
      var sec = { name: name, count: 0 };
      sec.head = el('div', 'jc-admin-status');
      sec.list = el('div');
      panel.appendChild(sec.head);
      if (line) {
        panel.appendChild(el('p', 'jc-admin-sec-line', line));
      }
      panel.appendChild(sec.list);
      return sec;
    }

    function authCall(path, opts) {
      opts = opts || {};
      opts.headers = opts.headers || { 'X-Comments-Request': '1' };
      return window.__jboAuth.call(path, opts);
    }

    function fillFailed(sec) {
      sec.count = 0;
      sec.head.textContent = '';
      sec.list.textContent = '';
      sec.list.appendChild(el('p', 'jc-admin-empty',
        'Couldn’t load.'));
    }

    function fillUsageToggle(sec) {
      sec.count = 0;
      sec.head.textContent = sec.name;
      sec.list.textContent = '';
      /* The displayed state is the EFFECTIVE state (2026-12-09):
         the device flag set, or the account record's nocount true
         (the choice lives on the account — the usage namespace —
         and the device flag is its cache, restored on sign-in). */
      var UC = window.__jboUsageChoice;
      var device = false;
      try { device = window.localStorage.getItem('jbo-nocount-v1') === '1'; } catch (e) {}
      var acct = UC ? UC.account() : null;
      var on = device || acct === true;
      sec.list.appendChild(el('p', 'jc-admin-empty', on
        ? 'This device: not counted'
        : 'This device: counted'));
      var btns = el('div', 'jc-admin-btns');
      btns.appendChild(mkBtn(
        on ? 'Count this device again' : 'Don’t count this device',
        'jc-admin-approve', function () {
          var target = !on;
          if (UC) {
            /* Sets the device flag at once and writes the account
               record through the profile store; repaint when the
               press has landed so the panel shows the true state. */
            UC.set(target).then(function () { fillUsageToggle(sec); },
              function () { fillUsageToggle(sec); });
          } else {
            try {
              if (target) window.localStorage.setItem('jbo-nocount-v1', '1');
              else window.localStorage.removeItem('jbo-nocount-v1');
            } catch (e) {}
            fillUsageToggle(sec);
          }
        }));
      sec.list.appendChild(btns);
    }

    function u8FromB64Url(s) {
      var pad = '='.repeat((4 - (s.length % 4)) % 4);
      var b64 = (s + pad).replace(/-/g, '+').replace(/_/g, '/');
      var raw = atob(b64);
      var out = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) {
        out[i] = raw.charCodeAt(i);
      }
      return out;
    }

    // --- device notifications (the app-icon badge, Tier 2) -----
    // One opt-in section of the bubble: the owner's own tap asks
    // the browser's permission — never an auto-prompt, never on
    // page load — and registers this device's push subscription
    // with the comments Worker. From then on, a queue change
    // pushes the new total to this device and the service worker
    // sets the icon badge from it. The state shown is this
    // device's own: the browser's permission and its live
    // subscription, read fresh on every open.
    // The Algorithm panel: a static reference — the adopted
    // indicator, written once, read whenever. No fetch, no
    // counts; the copy is the commissioned text verbatim.
    function fillAlgorithm(sec) {
      sec.count = 0;
      sec.head.textContent = sec.name;
      sec.list.textContent = '';
      function h(text) {
        sec.list.appendChild(el('div', 'jc-algo-h', text));
      }
      function p(text) {
        sec.list.appendChild(el('p', 'jc-algo-p', text));
      }
      function list(ordered, items) {
        var ul = el(ordered ? 'ol' : 'ul', 'jc-algo-list');
        items.forEach(function (t) {
          ul.appendChild(el('li', null, t));
        });
        sec.list.appendChild(ul);
      }
      p('Idea: Buy only when a stock has been beaten down hard ' +
        'and the whole market is frightened at the same time. ' +
        'Sell only when a stock has run up to double its ' +
        'long-term average and then cracks.');
      h('The buy signal — a solid green dot');
      p('All four true on the same day:');
      list(true, [
        'Sold off hard — RSI (a 0–100 gauge of the last two ' +
          'weeks’ selling) at or below 30.',
        'Fallen far — price at least 30% below its highest ' +
          'close of the last two years.',
        'Cheap for its growth — PEG (the price-to-earnings ' +
          'ratio divided by the earnings growth rate) at or ' +
          'below 1.',
        'The market is frightened — the VIX (the market’s ' +
          'fear gauge) at or above 30.'
      ]);
      p('Two side doors, same fear and selling legs, ' +
        'lighter fall:');
      list(false, [
        'Quality door — down 20%, trading below its 200-week ' +
          'average (its average price over roughly four ' +
          'years), PEG at or below 2.',
        'Earnings door — 22 studied names: down 20%, and a ' +
          'company report inside the last 90 trading days ' +
          'showing earnings and sales both growing.'
      ]);
      p('Indexes need a 25% fall instead of 30%. A stock with ' +
        'no earnings record needs 40%.');
      p('Where the dot sits — for stocks and commodities, the ' +
        'dot settles onto the lowest close of the first 10 ' +
        'trading days of the buy run. It prints on the day the ' +
        'signal fires, then moves to that lowest close as the ' +
        'days complete. Indexes and Bitcoin keep their dots on ' +
        'the firing day.');
      h('The sell signal — a solid red dot');
      p('Two steps. Never on strength.');
      list(true, [
        'Arm — the price reaches at least double its 200-week ' +
          'average. The rule starts watching. Nothing prints.',
        'Fire — within the next 63 trading days, the first ' +
          'close below the lowest point of the prior 10 days ' +
          'prints the dot. One dot per run-up. If the price ' +
          'cools below 1.3 times the average first, the watch ' +
          'cancels.'
      ]);
      h('Also on the charts');
      list(false, [
        'Hollow rings — days scoring 85 or more of 100 on the ' +
          'cheapness score. Very cheap. A reading to watch, ' +
          'not the buy signal.',
        'STRC and SATS — buy on their discounts under $100 ' +
          'stated value.',
        'MicroStrategy and Strive — follow their ' +
          'Bitcoin-score and value rules.'
      ]);
      h('How to follow it');
      p('Each green dot: put $1,000 in. Each red dot: take ' +
        '$1,000 worth off. Every other day: nothing.');
      p('The record: +$2,162 for every $100 put in across the ' +
        'full history — +286% in the first half, +314% in ' +
        'the second — from 2,502 buy dots and 657 sell dots. ' +
        'Worst fall along the way: about 40%.');
    }

    function fillNotifications(sec) {
      sec.count = 0;
      sec.head.textContent = '';
      sec.list.textContent = '';
      var supported = ('serviceWorker' in navigator) &&
        ('PushManager' in window) && ('Notification' in window);
      if (!supported) {
        sec.list.appendChild(el('p', 'jc-admin-empty',
          'Not supported on this device'));
        return;
      }
      if (Notification.permission === 'denied') {
        sec.list.appendChild(el('p', 'jc-admin-empty',
          'Blocked in browser settings'));
        return;
      }
      navigator.serviceWorker.getRegistration()
        .then(function (reg) {
          if (!reg) {
            sec.list.appendChild(el('p', 'jc-admin-empty',
              'Not supported on this page'));
            return null;
          }
          return reg.pushManager.getSubscription()
            .then(function (sub) {
              paintNotifState(sec, reg, sub);
              // Self-heal: a live subscription re-registers with
              // the Worker on open, so an endpoint rotation
              // never silently orphans this device.
              if (sub) {
                authCall('/owner/push-subscribe', {
                  method: 'POST',
                  body: JSON.stringify(sub.toJSON()),
                }).catch(function () {});
              }
            });
        })
        .catch(function () {
          sec.list.appendChild(el('p', 'jc-admin-empty',
            'Couldn’t load.'));
        });
    }

    function paintNotifState(sec, reg, sub) {
      sec.list.textContent = '';
      sec.list.appendChild(el('p', 'jc-admin-empty', sub
        ? 'On · the count rides this device’s icon'
        : 'Off on this device'));
      var btns = el('div', 'jc-admin-btns');
      if (sub) {
        btns.appendChild(mkBtn('Turn off', '', function (btn) {
          btn.disabled = true;
          var endpoint = sub.endpoint;
          sub.unsubscribe().catch(function () {})
            .then(function () {
              return authCall('/owner/push-unsubscribe', {
                method: 'POST',
                body: JSON.stringify({ endpoint: endpoint }),
              }).catch(function () {});
            })
            .then(function () { fillNotifications(sec); });
        }));
      } else {
        btns.appendChild(mkBtn('Get notified on this device',
          'jc-admin-approve', function (btn) {
            btn.disabled = true;
            Notification.requestPermission()
              .then(function (perm) {
                if (perm !== 'granted') {
                  fillNotifications(sec);
                  return null;
                }
                return authCall('/push/vapid-public-key')
                  .then(function (r) {
                    if (r.status !== 200 || !r.body ||
                        !r.body.key) {
                      throw new Error('no key');
                    }
                    return reg.pushManager.subscribe({
                      userVisibleOnly: true,
                      applicationServerKey:
                        u8FromB64Url(r.body.key),
                    });
                  })
                  .then(function (fresh) {
                    return authCall('/owner/push-subscribe', {
                      method: 'POST',
                      body: JSON.stringify(fresh.toJSON()),
                    });
                  })
                  .then(function () { fillNotifications(sec); });
              })
              .catch(function () { fillNotifications(sec); });
          }));
      }
      sec.list.appendChild(btns);
    }

    function fillTickers(sec, items) {
      sec.count = items.length;
      sec.list.textContent = '';
      if (!items.length) {
        sec.list.appendChild(
          el('p', 'jc-admin-empty', 'Nothing waiting.'));
      }
      items.forEach(function (t) {
        var meta = [t.exchange || '', t.submitter ? 'from ' + t.submitter : '',
          when(t.created_at)].filter(Boolean).join(' · ');
        var box = itemShell(t.symbol || '', meta);
        if (t.name) {
          box.appendChild(el('div', 'jc-admin-item-body', t.name));
        }
        if (t.note) {
          box.appendChild(el('div', 'jc-admin-item-body', t.note));
        }
        box.appendChild(btnRow([
          mkBtn('Approve', 'jc-admin-approve', function () {
            decide(box, sec, function () {
              return authCall('/tickers/approve', {
                method: 'POST', body: JSON.stringify({ id: t.id }),
              }).then(function (r) { return r.status === 200; })
                .catch(function () { return false; });
            });
          }),
          mkBtn('Reject', '', function () {
            decide(box, sec, function () {
              return authCall('/tickers/reject', {
                method: 'POST', body: JSON.stringify({ id: t.id }),
              }).then(function (r) { return r.status === 200; })
                .catch(function () { return false; });
            });
          }),
        ]));
        sec.list.appendChild(box);
      });
      paintSecHead(sec);
    }

    function fillComments(sec, items) {
      sec.count = items.length;
      sec.list.textContent = '';
      if (!items.length) {
        sec.list.appendChild(
          el('p', 'jc-admin-empty', 'Nothing waiting.'));
      }
      items.forEach(function (c) {
        var meta = [c.thread || '', when(c.created_at)]
          .filter(Boolean).join(' · ');
        var box = itemShell(c.name || 'A visitor', meta);
        var full = String(c.body || '');
        var bodyEl = el('div', 'jc-admin-item-body',
          full.length > 220 ? full.slice(0, 220) + '…' : full);
        if (full.length > 220) {
          // A long comment is read whole HERE (2026-12-10):
          // the press unfolds it in place — judging a comment
          // never means going to the board to read its end.
          var shortText = bodyEl.textContent;
          var hint = el('span', 'jc-admin-more-hint',
            'Read it all');
          bodyEl.appendChild(hint);
          bodyEl.classList.add('jc-admin-more');
          bodyEl.setAttribute('role', 'button');
          bodyEl.setAttribute('tabindex', '0');
          bodyEl.setAttribute('aria-expanded', 'false');
          var toggleBody = function () {
            var open = bodyEl.getAttribute('aria-expanded') ===
              'true';
            bodyEl.textContent = open ? shortText : full;
            if (open) {
              bodyEl.appendChild(hint);
            }
            bodyEl.setAttribute('aria-expanded',
              open ? 'false' : 'true');
          };
          bodyEl.addEventListener('click', toggleBody);
          bodyEl.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggleBody();
            }
          });
        }
        box.appendChild(bodyEl);
        box.appendChild(btnRow([
          mkBtn('Approve', 'jc-admin-approve', function () {
            decide(box, sec, function () {
              return authCall('/owner/approve', {
                method: 'POST', body: JSON.stringify({ id: c.id }),
              }).then(function (r) { return r.status === 200; })
                .catch(function () { return false; });
            });
          }),
          mkBtn('Reject', '', function () {
            decide(box, sec, function () {
              return authCall('/owner/reject', {
                method: 'POST', body: JSON.stringify({ id: c.id }),
              }).then(function (r) { return r.status === 200; })
                .catch(function () { return false; });
            });
          }),
        ]));
        sec.list.appendChild(box);
      });
      paintSecHead(sec);
    }

    // The inbox's session-gated owner routes take the same
    // credential the Auth core presents to the comments Worker:
    // the session token's first-party stored copy, as a Bearer —
    // plus the session system's cross-site request header. The
    // inbox verifies the token with the comments Worker
    // server-to-server; nothing else is asked for or sent.
    function sessionToken() {
      try { return localStorage.getItem('jbo-session') || ''; }
      catch (e) { return ''; }
    }

    function inboxCall(path, opts) {
      opts = opts || {};
      opts.headers = opts.headers || {};
      opts.headers['X-Comments-Request'] = '1';
      var tok = sessionToken();
      if (tok) opts.headers['Authorization'] = 'Bearer ' + tok;
      if (opts.body) opts.headers['Content-Type'] = 'application/json';
      return fetch(INBOX + path, opts).then(function (r) {
        return r.json().catch(function () { return {}; })
          .then(function (body) { return { status: r.status, body: body }; });
      });
    }

    /* The Recipes workspace (2026-12-10): the row carries the
       record's name and its submitter — nothing else. The
       review's flags are machinery: they hold the record in
       this queue, and they are never reading material here.
       The approval itself is the record's real card, opened
       in place under its row (toggleAdminCard, below): the
       deck's own machinery renders it in the Cooking page's
       held view, and Approve / Edit / Delete act from the
       card itself, without the owner leaving Admin. An
       owner-placed draft (the inbox's /owner/draft door,
       2026-12-14) carries its provenance on the same line
       instead of a submitter: it was never submitted, and
       the row says so plainly. */

    function fillRecipes(sec, items) {
      sec.count = items.length;
      sec.list.textContent = '';
      if (!items.length) {
        sec.list.appendChild(
          el('p', 'jc-admin-empty', 'Nothing waiting.'));
      }
      items.forEach(function (rec) {
        var box = itemShell(rec.title || 'Untitled recipe',
          when(rec.ts));
        if (rec.origin && rec.origin.kind === 'admin-draft') {
          box.appendChild(el('div', 'jc-admin-subby',
            'Your draft — placed here for your approval'));
        } else if (rec.name) {
          box.appendChild(el('div', 'jc-admin-subby',
            'Submitted by ' + rec.name));
        }
        if (rec.incomplete && rec.incomplete.missing &&
            rec.incomplete.missing.length) {
          /* The completeness marker (Johnny's ruling,
             2026-12-14): a draft missing a required element
             says so on its face, naming what is missing —
             it never stands in this list as a finished
             draft. */
          box.appendChild(el('div', 'jc-admin-subby',
            'Incomplete — missing: ' +
            rec.incomplete.missing.join(', ')));
        }
        var clearCard = function () {
          if (adminCardOpen && adminCardOpen.box === box) {
            adminCardOpen = null;
          }
        };
        var approve = function () {
          clearCard();
          decide(box, sec, function () {
            return inboxCall('/owner/approve', {
              method: 'POST',
              body: JSON.stringify({ id: rec.id }),
            }).then(function (r) {
              return r.status === 200 && r.body && r.body.ok;
            }).catch(function () { return false; });
          });
        };
        var del = function () {
          if (!window.confirm('Delete this pending recipe?')) {
            return;
          }
          clearCard();
          decide(box, sec, function () {
            return inboxCall('/owner/delete', {
              method: 'POST',
              body: JSON.stringify({ id: rec.id }),
            }).then(function (r) {
              return r.status === 200 && r.body && r.body.ok;
            }).catch(function () { return false; });
          });
        };
        var viewBtn = mkBtn('View card', '', function (btn) {
          toggleAdminCard(rec, box, btn);
        });
        viewBtn.setAttribute('aria-expanded', 'false');
        box.appendChild(btnRow([
          mkBtn('Approve', 'jc-admin-approve', approve),
          mkBtn('Delete', '', del),
          viewBtn,
        ]));
        sec.list.appendChild(box);
      });
      paintSecHead(sec);
    }


    function loadRecipes(sec) {
      // The route itself answers with the held set only — the
      // gate is the session, verified by the inbox with the
      // comments Worker before any record is read.
      inboxCall('/owner/held').then(function (r) {
        if (r.status !== 200 || !r.body || !r.body.recipes) {
          fillFailed(sec);
          return;
        }
        fillRecipes(sec, r.body.recipes);
      }).catch(function () { fillFailed(sec); });
    }
    // The return marker: a held card reached in the deck by
    // any other road (a shared #held- link, the deck's own
    // standing card) can still offer its way back here; the
    // landing below reads the marker the deck's bar leaves.
    var ADMIN_RETURN_KEY = 'jbo-admin-return-v1';

    // The in-place held card (2026-12-10): View card opens the
    // card HERE, in a slot under its row — a frame on the
    // Cooking page's own held view (recipes.html?embed=held),
    // where the deck's own machinery renders the record's real
    // card. Admin renders no card and copies no card code. The
    // frame reports its height, so the sheet grows it to fit,
    // and its decisions, so this list and the counts re-read
    // the queues' own truth. Closing the card returns the list
    // to the exact scroll it stood at. One card stands at a
    // time; opening a second folds the first.
    function bindAdminCardMsgs() {
      if (adminCardMsgBound) return;
      adminCardMsgBound = true;
      window.addEventListener('message', function (ev) {
        if (ev.origin !== location.origin) return;
        var d = ev.data;
        if (!d || !d.jboAdminCard) return;
        var open = adminCardOpen;
        if (!open || !open.iframe ||
            ev.source !== open.iframe.contentWindow) return;
        if (d.type === 'height') {
          var h = Math.max(240, Math.min(6000, d.h | 0));
          open.iframe.style.height = h + 'px';
        } else if (d.type === 'decided') {
          var saved = open.savedScroll;
          closeAdminCard(false);
          if (recipesSecRef) loadRecipes(recipesSecRef);
          fetchCounts();
          requestAnimationFrame(function () {
            if (adminBody) adminBody.scrollTop = saved;
          });
        } else if (d.type === 'close') {
          closeAdminCard(true);
          // A close can follow an edit inside the card: the
          // queue re-reads so the rows speak the records'
          // current truth.
          if (recipesSecRef) loadRecipes(recipesSecRef);
        }
      });
    }

    function toggleAdminCard(rec, box, btn) {
      bindAdminCardMsgs();
      if (adminCardOpen && adminCardOpen.id === rec.id) {
        closeAdminCard(true);
        return;
      }
      if (adminCardOpen) closeAdminCard(false);
      var saved = adminBody ? adminBody.scrollTop : 0;
      var slot = el('div', 'jc-admin-card-slot');
      var fr = document.createElement('iframe');
      fr.className = 'jc-admin-card-frame';
      fr.title = 'The recipe card — ' +
        (rec.title || 'held recipe');
      fr.src = 'recipes.html?embed=held#held-' +
        encodeURIComponent(rec.id);
      slot.appendChild(fr);
      box.appendChild(slot);
      adminCardOpen = { id: rec.id, box: box, slot: slot,
        iframe: fr, btn: btn, savedScroll: saved };
      btn.textContent = 'Close card';
      btn.setAttribute('aria-expanded', 'true');
    }

    function closeAdminCard(restore) {
      var open = adminCardOpen;
      if (!open) return;
      adminCardOpen = null;
      if (open.slot) open.slot.remove();
      if (open.btn) {
        open.btn.textContent = 'View card';
        open.btn.setAttribute('aria-expanded', 'false');
      }
      if (restore && adminBody) {
        adminBody.scrollTop = open.savedScroll;
      }
    }

    // The return landing: a fresh marker left from the page he
    // came from, read once the owner chrome stands, reopens
    // Admin where he stood. At the card itself (the #held-
    // link) the marker waits for the trip back.
    function adminReturnRun() {
      var raw = null;
      try { raw = sessionStorage.getItem(ADMIN_RETURN_KEY); }
      catch (e) {}
      if (!raw) return;
      var o = null;
      try { o = JSON.parse(raw); } catch (e) {}
      if (!o || !o.from) return;
      if (Date.now() - (o.ts || 0) > 30 * 60 * 1000) {
        try { sessionStorage.removeItem(ADMIN_RETURN_KEY); }
        catch (e) {}
        return;
      }
      if ((location.hash || '').indexOf('#held-') === 0) return;
      if (o.from.split('#')[0] !==
          location.href.split('#')[0]) return;
      try { sessionStorage.removeItem(ADMIN_RETURN_KEY); }
      catch (e) {}
      openAdmin();
      activateTab(o.tab || 'recipes');
    }

    window.__jboOpenAdminAt = function (tabKey) {
      openAdmin();
      if (tabKey) activateTab(tabKey);
    };


    // The cover queue: the photo itself leads the item — the
    // owner judges a photo by looking at it. The bytes ride the
    // session's own credential (the inboxCall presentation: the
    // stored token as a Bearer plus the cross-site header), so
    // the thumbnail answers whether or not the browser carries
    // the session cookie cross-site.
    function coverApiBase() {
      var tag = document.querySelector('script[data-api]');
      return (tag && tag.getAttribute('data-api')) ||
        'https://comments.johnbryantoneal.workers.dev';
    }

    function paintCoverThumb(img, id) {
      var headers = { 'X-Comments-Request': '1' };
      var tok = sessionToken();
      if (tok) headers['Authorization'] = 'Bearer ' + tok;
      fetch(coverApiBase() + '/cover-photo/' + id, {
        headers: headers, credentials: 'include',
      }).then(function (r) {
        if (!r.ok) throw new Error('thumb');
        return r.blob();
      }).then(function (b) {
        img.src = URL.createObjectURL(b);
      }).catch(function () {
        img.alt = 'Photo unavailable';
      });
    }

    function fillCovers(sec, items) {
      sec.count = items.length;
      sec.list.textContent = '';
      if (!items.length) {
        sec.list.appendChild(
          el('p', 'jc-admin-empty', 'Nothing waiting.'));
      }
      items.forEach(function (p) {
        var meta = [p.user_name ? 'from ' + p.user_name : '',
          when(p.created_at)].filter(Boolean).join(' · ');
        var box = itemShell(p.dish_name || 'A dish', meta);
        var img = el('img', 'jc-admin-thumb');
        img.alt = 'Submitted cover photo for ' +
          (p.dish_name || 'a dish');
        box.appendChild(img);
        paintCoverThumb(img, p.id);
        box.appendChild(btnRow([
          mkBtn('Approve', 'jc-admin-approve', function () {
            decide(box, sec, function () {
              return authCall('/owner/cover-approve', {
                method: 'POST', body: JSON.stringify({ id: p.id }),
              }).then(function (r) { return r.status === 200; })
                .catch(function () { return false; });
            });
          }),
          mkBtn('Reject', '', function () {
            decide(box, sec, function () {
              return authCall('/owner/cover-reject', {
                method: 'POST', body: JSON.stringify({ id: p.id }),
              }).then(function (r) { return r.status === 200; })
                .catch(function () { return false; });
            });
          }),
        ]));
        sec.list.appendChild(box);
      });
      paintSecHead(sec);
    }

    function loadCovers(sec) {
      authCall('/owner/cover-held').then(function (r) {
        if (r.status === 200 && r.body && r.body.held) {
          fillCovers(sec, r.body.held);
        } else fillFailed(sec);
      }).catch(function () { fillFailed(sec); });
    }

    // --- subscribers ----------------------------------------------
    // The counts come from the subscriber-count Worker's /count
    // alone; the comments Worker only remembers the baseline and
    // the changes (see the header). A failed read never throws
    // and never blanks a good read: the last good counts stay on
    // screen with a line saying so.
    function subPickName(key) {
      for (var i = 0; i < SUBS_PICKS.length; i++) {
        if (SUBS_PICKS[i].key === key) return SUBS_PICKS[i].name;
      }
      return key;
    }

    function subDelta(e) {
      var d = e.to - e.from;
      return (d > 0 ? '+' : '') + d;
    }

    function renderSubscribers(counts, body) {
      subsShown = counts;
      var sec = subsSec, chg = changesSec;
      var events = (body && body.events) || [];
      var unacked = events.filter(function (e) {
        return !e.acknowledged;
      });
      if (sec) {
        sec.count = unacked.length;
        // The badge lane's header, kept verbatim as this
        // panel's status line: the unacknowledged changes are
        // a queue state, and the total keeps its place beside
        // them.
        sec.head.textContent = unacked.length
          ? 'Subscribers · ' + unacked.length + ' new · ' +
            counts.total + ' total'
          : 'Subscribers · ' + counts.total + ' total';
        sec.list.textContent = '';
        SUBS_PICKS.forEach(function (p) {
          var row = el('div', 'jc-sub-row');
          row.appendChild(el('span', 'jc-sub-name', p.name));
          row.appendChild(el('span', 'jc-sub-count',
            String(counts[p.key])));
          sec.list.appendChild(row);
        });
        var totalRow = el('div', 'jc-sub-row jc-sub-total');
        totalRow.appendChild(el('span', 'jc-sub-name',
          'Subscribers in total'));
        totalRow.appendChild(el('span', 'jc-sub-count',
          String(counts.total)));
        sec.list.appendChild(totalRow);
      }
      if (chg) {
        chg.count = unacked.length;
        chg.head.textContent = '';
        chg.list.textContent = '';
        if (unacked.length) {
          var banner = el('div', 'jc-admin-item jc-sub-banner');
          unacked.forEach(function (e) {
            banner.appendChild(el('div', 'jc-admin-item-body',
              subPickName(e.pick) + ': ' + e.from + ' → ' + e.to +
              ' · ' + subDelta(e) + ' · first seen ' +
              when(e.first_seen_at)));
          });
          banner.appendChild(btnRow([
            mkBtn('Acknowledge', 'jc-admin-approve',
              function (btn) {
                btn.disabled = true;
                var old = banner.querySelector('.jc-admin-err');
                if (old) old.remove();
                authCall('/owner/subscribers/ack', {
                  method: 'POST',
                  body: JSON.stringify({ counts: subsShown }),
                }).then(function (r) {
                  if (r.status === 200 && r.body) {
                    subsGood = { counts: subsShown, body: r.body };
                    renderSubscribers(subsShown, r.body);
                    // The acknowledgment emptied this queue:
                    // every badge re-reads the total.
                    fetchCounts();
                  } else {
                    btn.disabled = false;
                    banner.appendChild(el('div', 'jc-admin-err',
                      'Didn’t go through.'));
                  }
                }).catch(function () {
                  btn.disabled = false;
                  banner.appendChild(el('div', 'jc-admin-err',
                    'Didn’t go through.'));
                });
              }),
          ]));
          chg.list.appendChild(banner);
        }
        if (!events.length) {
          chg.list.appendChild(el('p', 'jc-admin-empty',
            'No changes yet.'));
        }
        events.forEach(function (e) {
          chg.list.appendChild(el('div', 'jc-sub-line',
            subPickName(e.pick) + ' · ' + e.from + ' → ' + e.to +
            ' · ' + subDelta(e) + ' · first seen ' +
            when(e.first_seen_at)));
        });
      }

      // The Usage funnel's third level is THIS section's total:
      // when the counts land (or move), repaint the funnel from
      // its last good read so the two sections can never show
      // different subscriber numbers at the same moment.
      if (usageSec && usageGood) renderUsage(usageSec, usageGood);
    }

    function subsRefreshFailed() {
      if (subsGood) {
        renderSubscribers(subsGood.counts, subsGood.body);
        if (subsSec) {
          subsSec.list.appendChild(el('p', 'jc-admin-empty',
            'Couldn’t refresh · showing last counts'));
        }
        return;
      }
      if (subsSec) {
        subsSec.count = 0;
        subsSec.head.textContent = '';
        subsSec.list.textContent = '';
        subsSec.list.appendChild(el('p', 'jc-admin-empty',
          'Couldn’t load subscriber counts.'));
      }
      if (changesSec) {
        changesSec.count = 0;
        changesSec.head.textContent = '';
        changesSec.list.textContent = '';
        changesSec.list.appendChild(el('p', 'jc-admin-empty',
          'Couldn’t load.'));
      }
    }

    function refreshSubscribers() {
      if (subsInFlight) return;
      subsInFlight = true;
      var fetched = null;
      fetch(SUBS_COUNT_URL).then(function (r) {
        if (!r.ok) throw new Error('count read failed');
        return r.json();
      }).then(function (data) {
        if (!data || typeof data.count !== 'number' ||
            !data.tags || typeof data.tags !== 'object') {
          throw new Error('count shape');
        }
        var counts = {};
        SUBS_PICKS.forEach(function (p) {
          if (typeof data.tags[p.key] !== 'number') {
            throw new Error('count shape');
          }
          counts[p.key] = data.tags[p.key];
        });
        counts.total = data.count;
        fetched = counts;
        return authCall('/owner/subscribers/observe', {
          method: 'POST', body: JSON.stringify({ counts: counts }),
        });
      }).then(function (res) {
        subsInFlight = false;
        if (res && res.status === 200 && res.body &&
            res.body.baseline !== undefined) {
          subsGood = { counts: fetched, body: res.body };
          renderSubscribers(fetched, res.body);
          // An observe can raise or clear an unacknowledged
          // change: the badges re-read the queues' own total.
          fetchCounts();
        } else subsRefreshFailed();
      }).catch(function () {
        subsInFlight = false;
        subsRefreshFailed();
      });
    }

    // --- usage --------------------------------------------------
    // The Usage section (2026-12-09, analytics Slice 2 Slice B):
    // the dashboard of DESIGN §4, read from the comments Worker's
    // owner-gated GET /owner/usage. Every number on it is the
    // route's own exact count — the section composes sentences
    // from those numbers by fixed rules and invents nothing.
    var USAGE_PAGE_LABELS = {
      home: 'Home', finance: 'Investing', bitcoin: 'Bitcoin',
      cooking: 'Cooking', board: 'Message Board', health: 'Healthy Living',
      world: 'View the World', games: 'Game House', books: 'Books',
      podcasts: 'Podcasts', media: 'Books & Podcasts',
      sustainability: 'Sustainable Abundance',
      about: 'About', other: 'Other',
    };
    var USAGE_RANGES = [
      { key: 'today', label: 'Today' },
      { key: '7d', label: '7 days' },
      { key: '30d', label: '30 days' },
      { key: '90d', label: '90 days' },
      { key: '365d', label: '12 months' },
    ];

    function usagePageLabel(key) {
      return USAGE_PAGE_LABELS[key] || key;
    }

    function usageDayLabel(dayStr) {
      if (!dayStr) return '';
      try {
        return new Date(dayStr + 'T12:00:00')
          .toLocaleDateString(undefined, {
            month: 'short', day: 'numeric', year: 'numeric',
          });
      } catch (e) { return dayStr; }
    }

    // The verdict's feature clause (DESIGN §4.1): the most-used
    // feature in range, named as a thing, never a raw event key.
    var USAGE_FEATURE_NOUN = {
      checklist_run: "Johnny's Stock Checklist",
      guided_review_opened: 'the Guided Review',
      guided_review_completed: 'the Guided Review',
      chart_fullscreen_opened: 'full-screen charts',
      people_bubble_opened: 'the Politicians / Insiders bubbles',
      indicator_explainer_opened: '"How the indicator works"',
      recipe_opened: 'recipes',
      recipe_submit_opened: 'Submit a recipe',
      recipe_submitted: 'recipe submissions',
      grocery_list_opened: 'the Grocery List',
      board_post_created: 'board posts',
      board_comment_created: 'comments',
      photo_fullscreen_opened: 'full-screen photos',
      health_review_opened: 'the Health Committee review',
      health_tracker_used: 'the Health tracker',
      game_started: 'games',
      search_run: 'Books / Podcasts search',
      share_tapped: 'sharing',
      app_download_tapped: 'the Download app door',
      signin_card_tapped: 'the sign-in card',
    };

    function usageTopFeature(b) {
      var best = null;
      (b.features || []).forEach(function (f) {
        // Sign-ins are arrivals, not a feature used — they
        // never headline the verdict's "used most" clause.
        if (f.event === 'signed_in') return;
        if (f.total > 0 && (!best || f.total > best.total)) best = f;
      });
      return best
        ? (USAGE_FEATURE_NOUN[best.event] || best.event) : null;
    }

    function usageVerdict(b) {
      var n = b.current.visitors;
      var when = b.range === 'today' ? 'today'
        : b.range === '7d' ? 'in the last 7 days'
        : b.range === '90d' ? 'in the last 90 days'
        : b.range === '365d' ? 'in the last 12 months'
        : 'in the last 30 days';
      if (!n) {
        return b.range === 'today' ? 'No visitors yet today.'
          : 'No visitors ' + when + '.';
      }
      var s = n + (n === 1 ? ' visitor ' : ' visitors ') + when;
      var top = b.top_pages && b.top_pages[0];
      var feat = usageTopFeature(b);
      if (top) {
        s += ' — ' + usagePageLabel(top.page) + ' is where they ' +
          (b.range === 'today' ? 'go' : 'went');
        if (feat) s += ', and ' + feat + ' is what they used most.';
        else s += '.';
      } else if (feat) {
        s += ' — ' + feat + ' is what they used most.';
      } else s += '.';
      return s;
    }

    function usageSpark(vals, w, h) {
      var svg = document.createElementNS(
        'http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'jc-use-spark');
      svg.setAttribute('width', String(w));
      svg.setAttribute('height', String(h));
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      svg.setAttribute('aria-hidden', 'true');
      var max = 0;
      vals.forEach(function (v) { if (v > max) max = v; });
      var pts = vals.map(function (v, i) {
        var x = vals.length > 1
          ? (i / (vals.length - 1)) * (w - 4) + 2 : w / 2;
        var y = max > 0 ? h - 3 - (v / max) * (h - 6) : h - 3;
        return x.toFixed(1) + ',' + y.toFixed(1);
      }).join(' ');
      var line = document.createElementNS(
        'http://www.w3.org/2000/svg', 'polyline');
      line.setAttribute('points', pts);
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', 'var(--link-color,#7db4e8)');
      line.setAttribute('stroke-width', '1.5');
      line.setAttribute('stroke-linejoin', 'round');
      line.setAttribute('stroke-linecap', 'round');
      svg.appendChild(line);
      return svg;
    }

    function usageKpi(label, bigText, bigCls, deltaText, noteText,
                      sparkVals) {
      var card = el('div', 'jc-use-kpi');
      card.appendChild(el('div', 'jc-use-kpi-label', label));
      card.appendChild(el('div',
        'jc-use-big' + (bigCls ? ' ' + bigCls : ''), bigText));
      if (deltaText != null) {
        card.appendChild(el('div', 'jc-use-delta', deltaText));
      }
      if (sparkVals) card.appendChild(usageSpark(sparkVals, 120, 26));
      if (noteText) {
        card.appendChild(el('div', 'jc-use-note', noteText));
      }
      return card;
    }

    // The CSV export (2026-12-14): exactly what is on screen —
    // the range header, the day-by-day rows, and the feature
    // totals — built from the payload the section is already
    // showing, downloaded inside Admin. Nothing is re-read and
    // nothing is derived that the screen does not show.
    function usageCsvCell(s) {
      s = String(s == null ? '' : s);
      return /[",\n]/.test(s)
        ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    function usageDownloadCsv(b, rangeDays) {
      var lines = [];
      lines.push('Range,From,To');
      lines.push([b.range, b.from_day, b.to_day]
        .map(usageCsvCell).join(','));
      lines.push('');
      lines.push('Day,Visitors,Visits,Page views');
      rangeDays.forEach(function (d) {
        lines.push([d.day, d.visitors, d.visits, d.page_views]
          .map(usageCsvCell).join(','));
      });
      lines.push('');
      lines.push('What they used,Count in range');
      (b.features || []).forEach(function (f) {
        lines.push([
          USAGE_FEATURE_LABELS[f.event] || f.event, f.total,
        ].map(usageCsvCell).join(','));
      });
      var blob = new Blob([lines.join('\n') + '\n'],
        { type: 'text/csv' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'usage-' + b.range + '-' + b.to_day + '.csv';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(a.href);
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 400);
    }

    // Delta line for a plain count card: shown only on the
    // multi-day ranges, and suppressed to "—" when the previous
    // period is under 10 (DESIGN §4.7 — no honest comparison
    // exists on a handful of people).
    function usageDelta(cur, prev, range) {
      if (range === 'today') return null;
      if (prev < 10) return '— · too few to compare';
      var d = cur - prev;
      var pct = Math.round((d / prev) * 100);
      return (d > 0 ? '+' : '') + d + ' (' +
        (pct > 0 ? '+' : '') + pct + '%) vs the period before';
    }

    // The feature taxonomy on the dashboard's face (DESIGN §2's
    // labels verbatim), grouped by area per §4.4. wire_subscribed
    // and photo_hearted are read from their home systems since
    // 2026-12-14; they render from the route's unwired list only
    // when a read fails — they are in the groups so an absence
    // is visible, never silent.
    var USAGE_FEATURE_LABELS = {
      checklist_run: "Ran Johnny's Stock Checklist",
      guided_review_opened: 'Opened the Guided Review',
      guided_review_completed: 'Finished the Guided Review',
      chart_fullscreen_opened: 'Opened a chart full screen',
      people_bubble_opened: 'Opened Politicians / Insiders',
      wire_subscribed: 'Subscribed to The Wire',
      indicator_explainer_opened: 'Opened "How the indicator works"',
      recipe_opened: 'Opened a recipe',
      recipe_submit_opened: 'Opened Submit a recipe',
      recipe_submitted: 'Submitted a recipe',
      grocery_list_opened: 'Opened the Grocery List',
      board_post_created: 'Posted on the board',
      board_comment_created: 'Commented',
      photo_hearted: 'Hearted a photo',
      photo_fullscreen_opened: 'Viewed a photo full screen',
      health_review_opened: 'Opened the Committee review',
      health_tracker_used: 'Used the Health tracker',
      game_started: 'Started a game',
      search_run: 'Searched Books / Podcasts',
      share_tapped: 'Shared the site or a page',
      app_download_tapped: 'Tapped Download app',
      signed_in: 'Signed in',
      signin_card_shown: 'Saw the sign-in card',
      signin_card_tapped: 'Tapped Sign in on the card',
      signin_card_dismissed: 'Dismissed the sign-in card',
    };
    var USAGE_FEATURE_GROUPS = [
      { name: 'Investing', events: [
        'checklist_run', 'guided_review_opened',
        'guided_review_completed', 'chart_fullscreen_opened',
        'people_bubble_opened', 'indicator_explainer_opened',
        'wire_subscribed'] },
      { name: 'Cooking', events: [
        'recipe_opened', 'recipe_submit_opened', 'recipe_submitted',
        'grocery_list_opened'] },
      { name: 'Board', events: [
        'board_post_created', 'board_comment_created'] },
      { name: 'View the World', events: [
        'photo_hearted', 'photo_fullscreen_opened'] },
      { name: 'Healthy Living', events: [
        'health_review_opened', 'health_tracker_used'] },
      { name: 'Game House', events: ['game_started'] },
      { name: 'Search', events: ['search_run'] },
      { name: 'Sign in', events: ['signed_in'] },
      { name: 'Site-wide', events: [
        'share_tapped', 'app_download_tapped',
        'signin_card_shown', 'signin_card_tapped',
        'signin_card_dismissed'] },
    ];

    function renderUsage(sec, b) {
      usageGood = b;
      sec.count = b.current.visitors;
      sec.head.textContent = '';
      sec.list.textContent = '';
      sec.list.appendChild(el('p', 'jc-use-stand',
        'You + Muse: not counted · Exact counts'));
      var fh = b.filter_health || {};
      if (fh.counting_since) {
        var ageDays = Math.round(
          (new Date(b.to_day + 'T12:00:00') -
           new Date(fh.counting_since + 'T12:00:00')) / 86400000);
        if (ageDays < 14) {
          sec.list.appendChild(el('p', 'jc-use-prefix',
            'Since ' + usageDayLabel(fh.counting_since) +
            ' · Baseline period'));
        }
      }
      sec.list.appendChild(el('p', 'jc-use-verdict', usageVerdict(b)));

      var seg = el('div', 'jc-use-seg');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', 'Usage range');
      USAGE_RANGES.forEach(function (r) {
        var btn = el('button', null, r.label);
        btn.type = 'button';
        btn.setAttribute('aria-pressed',
          r.key === b.range ? 'true' : 'false');
        btn.addEventListener('click', function () {
          if (usageRange === r.key) return;
          usageRange = r.key;
          refreshUsage(sec);
        });
        seg.appendChild(btn);
      });
      sec.list.appendChild(seg);

      var periodLabel = b.range === 'today' ? 'today so far'
        : b.range === '7d' ? 'last 7 days'
        : b.range === '90d' ? 'last 90 days'
        : b.range === '365d' ? 'last 12 months' : 'last 30 days';
      var daily = b.daily || [];
      var series = function (key) {
        return daily.map(function (d) { return d[key]; });
      };
      var kpis = el('div', 'jc-use-kpis');
      kpis.appendChild(usageKpi('Visitors',
        String(b.current.visitors), '',
        usageDelta(b.current.visitors, b.previous.visitors, b.range),
        (b.range === 'today' ? periodLabel
          : 'visitor-days'),
        series('visitors')));
      kpis.appendChild(usageKpi('Visits',
        String(b.current.visits), '',
        usageDelta(b.current.visits, b.previous.visits, b.range),
        periodLabel, series('visits')));
      kpis.appendChild(usageKpi('Page views',
        String(b.current.page_views), '',
        usageDelta(b.current.page_views, b.previous.page_views,
          b.range),
        periodLabel, series('page_views')));
      var bc = b.current.by_class, bp = b.previous.by_class;
      var split = bc.new + ' new · ' + bc.returning + ' returning';
      if (bc.unknown > 0) split += ' · ' + bc.unknown + ' unknown';
      var prevSplit = null;
      if (b.range !== 'today') {
        prevSplit = 'before: ' + bp.new + ' new · ' + bp.returning +
          ' returning' + (bp.unknown > 0
            ? ' · ' + bp.unknown + ' unknown' : '');
      }
      kpis.appendChild(usageKpi('New–returning', split,
        'jc-use-big-split', prevSplit, periodLabel,
        series('page_views')));
      sec.list.appendChild(kpis);

      // Day by day (2026-12-14): the chosen range's own days,
      // newest first, out of the payload's daily series — the
      // same numbers the cards above sum, one row per day.
      var rangeLen = b.range === 'today' ? 1
        : b.range === '7d' ? 7
        : b.range === '90d' ? 90
        : b.range === '365d' ? 365 : 30;
      var rangeDays = daily.slice(-rangeLen);
      var tableWrap = el('div', 'jc-use-tablewrap');
      var table = el('table', 'jc-use-table');
      var thead = el('thead');
      var thr = el('tr');
      ['Day', 'Visitors', 'Visits', 'Views'].forEach(function (h) {
        thr.appendChild(el('th', null, h));
      });
      thead.appendChild(thr);
      table.appendChild(thead);
      var tbody = el('tbody');
      rangeDays.slice().reverse().forEach(function (d) {
        var tr = el('tr');
        tr.appendChild(el('td', null, usageDayLabel(d.day)));
        tr.appendChild(el('td', null, String(d.visitors)));
        tr.appendChild(el('td', null, String(d.visits)));
        tr.appendChild(el('td', null, String(d.page_views)));
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      sec.list.appendChild(tableWrap);
      var csvBtn = el('button', 'jc-use-csv', 'Download CSV');
      csvBtn.type = 'button';
      csvBtn.addEventListener('click', function () {
        usageDownloadCsv(b, rangeDays);
      });
      sec.list.appendChild(csvBtn);

      // The audience funnel (2026-12-09, Johnny's approval):
      // the section's three levels as one story. Level 1 is
      // the period's visitors — the Visitors card's own number
      // — split new / returning by the class each visitor-day
      // was counted with (the route computes it; nothing is
      // derived here). Level 2 is the
      // people who have signed in: an all-time count of real
      // accounts, the owner never counted, with the period's
      // new sign-ins beneath it. Level 3 is the Subscribers
      // section's own total, read from the same counts that
      // section displays — the two can never disagree.
      sec.list.appendChild(el('div', 'jc-sub-label', 'The funnel'));
      var fn = b.funnel || null;
      var funnelRow = function (name, countText, lineText) {
        var row = el('div', 'jc-sub-row');
        row.appendChild(el('span', 'jc-sub-name', name));
        row.appendChild(el('span', 'jc-sub-count', countText));
        sec.list.appendChild(row);
        if (lineText) {
          sec.list.appendChild(el('div', 'jc-sub-line', lineText));
        }
      };
      if (fn) {
        var splitLine = fn.visitors_new + ' new · ' +
          fn.visitors_returning + ' returning';
        if (fn.visitors_unsplit > 0) {
          // Visitor-days counted before the class record
          // existed (2026-12-14) cannot be split — carried as
          // their own number, never guessed into either side.
          splitLine += ' · ' + fn.visitors_unsplit + ' not split';
        }
        funnelRow('Visitors', String(fn.visitors), splitLine);
        funnelRow('Signed in', String(fn.members_total),
          'All time · ' + fn.members_new + ' new ' +
          (b.range === 'today' ? 'today'
            : b.range === '7d' ? 'in the last 7 days'
            : b.range === '90d' ? 'in the last 90 days'
            : b.range === '365d' ? 'in the last 12 months'
            : 'in the last 30 days'));
      } else {
        sec.list.appendChild(el('p', 'jc-admin-empty',
          'Couldn’t read funnel counts.'));
      }
      var subTotal = subsShown ? subsShown.total
        : (subsGood ? subsGood.counts.total : null);
      funnelRow('Subscribed',
        subTotal == null ? '—' : String(subTotal),
        'All four picks');

      sec.list.appendChild(el('div', 'jc-sub-label', 'Top pages'));
      var totalViews = b.current.page_views;
      if (!b.top_pages || !b.top_pages.length) {
        sec.list.appendChild(el('p', 'jc-admin-empty',
          'No page views in this range.'));
      }
      (b.top_pages || []).forEach(function (tp) {
        var row = el('div', 'jc-sub-row');
        row.appendChild(el('span', 'jc-sub-name',
          usagePageLabel(tp.page)));
        row.appendChild(el('span', 'jc-sub-count',
          String(tp.views)));
        sec.list.appendChild(row);
        var bar = el('div', 'jc-use-bar');
        var fill = el('i');
        fill.style.width = totalViews > 0
          ? Math.max(2, Math.round((tp.views / totalViews) * 100)) + '%'
          : '0%';
        bar.appendChild(fill);
        sec.list.appendChild(bar);
      });

      // Which pages 'Other' was (2026-12-14): the raw paths the
      // beacon recorded for the views that bucket into Other —
      // the block appears only when there are any to show.
      if (b.other_paths && b.other_paths.length) {
        sec.list.appendChild(el('div', 'jc-sub-label',
          'Other pages'));
        (b.other_paths || []).forEach(function (op) {
          var row = el('div', 'jc-sub-row');
          row.appendChild(el('span', 'jc-sub-name', op.path));
          row.appendChild(el('span', 'jc-sub-count',
            String(op.views)));
          sec.list.appendChild(row);
          var bar = el('div', 'jc-use-bar');
          var fill = el('i');
          fill.style.width = b.other_views > 0
            ? Math.max(2, Math.round(
                (op.views / b.other_views) * 100)) + '%'
            : '0%';
          bar.appendChild(fill);
          sec.list.appendChild(bar);
        });
      }

      // Top sources (2026-12-14): where visits came from — the
      // session-entry referrer's hostname, mapped to a source
      // name and counted once per visit, the same exact way as
      // everything else here. Counting started the day this
      // shipped; the boundary is labelled under the block,
      // never backfilled.
      sec.list.appendChild(el('div', 'jc-sub-label', 'Top sources'));
      if (!b.top_sources || !b.top_sources.length) {
        sec.list.appendChild(el('p', 'jc-admin-empty',
          'No sources counted yet.'));
      }
      (b.top_sources || []).forEach(function (ts) {
        var row = el('div', 'jc-sub-row');
        row.appendChild(el('span', 'jc-sub-name', ts.source));
        row.appendChild(el('span', 'jc-sub-count',
          String(ts.visits)));
        sec.list.appendChild(row);
        var bar = el('div', 'jc-use-bar');
        var fill = el('i');
        fill.style.width = b.sources_total > 0
          ? Math.max(2, Math.round(
              (ts.visits / b.sources_total) * 100)) + '%'
          : '0%';
        bar.appendChild(fill);
        sec.list.appendChild(bar);
      });
      if (b.sources_since && b.from_day < b.sources_since) {
        sec.list.appendChild(el('div', 'jc-use-dims',
          'Counting sources since ' +
          usageDayLabel(b.sources_since) +
          ' — earlier visits have no source recorded.'));
      }

      // What they used (DESIGN §4.4): the §2 feature events,
      // grouped by area, each row its label, its exact count in
      // range, and its 30-day sparkline. Server-sourced rows are
      // counted by the feature itself — the group header says
      // so. A feature nobody used shows 0: that is information,
      // not a gap. An event whose home records this dashboard
      // cannot read yet (the route's unwired list) shows '—'
      // and joins the honest footnote — never a dressed-up 0.
      sec.list.appendChild(el('div', 'jc-sub-label', 'What they used'));
      var featByEvent = {};
      (b.features || []).forEach(function (f) {
        featByEvent[f.event] = f;
      });
      var unwiredSet = {};
      (b.unwired || []).forEach(function (e) { unwiredSet[e] = 1; });
      var unwiredLabels = [];
      USAGE_FEATURE_GROUPS.forEach(function (g) {
        var head = el('div', 'jc-use-group', g.name);
        var hasServer = g.events.some(function (e) {
          return featByEvent[e] && featByEvent[e].source === 'server';
        });
        if (hasServer) {
          head.appendChild(el('span', 'jc-use-group-note',
            ' · counted by the feature itself'));
        }
        sec.list.appendChild(head);
        g.events.forEach(function (e) {
          var f = featByEvent[e];
          // Sign-ins render as the two provider rows (2026-12-10):
          // each provider its own exact count and its own 30-day
          // sparkline, from the route's per-provider series. The
          // event's combined row never shows — Google and X are
          // the rows.
          if (e === 'signed_in' && f && f.dim_daily) {
            var byDim = {};
            (f.dims || []).forEach(function (d) {
              byDim[d.d] = d.n;
            });
            [['google', 'Signed in with Google'],
             ['x', 'Signed in with X']].forEach(function (pr) {
              var prow = el('div', 'jc-use-feat');
              prow.appendChild(el('span', 'jc-use-feat-name',
                pr[1]));
              prow.appendChild(usageSpark(
                f.dim_daily[pr[0]] || [], 84, 16));
              prow.appendChild(el('span', 'jc-use-feat-count',
                String(byDim[pr[0]] || 0)));
              sec.list.appendChild(prow);
            });
            return;
          }
          var row = el('div', 'jc-use-feat');
          row.appendChild(el('span', 'jc-use-feat-name',
            USAGE_FEATURE_LABELS[e] || e));
          if (f) {
            row.appendChild(usageSpark(f.daily || [], 84, 16));
            row.appendChild(el('span', 'jc-use-feat-count',
              String(f.total)));
            sec.list.appendChild(row);
            if (f.dims && f.dims.length) {
              sec.list.appendChild(el('div', 'jc-use-dims',
                f.dims.map(function (d) {
                  return d.d + ' ' + d.n;
                }).join(' · ')));
            }
          } else {
            row.appendChild(el('span', 'jc-use-feat-count', '—'));
            sec.list.appendChild(row);
            if (unwiredSet[e]) {
              unwiredLabels.push(USAGE_FEATURE_LABELS[e] || e);
            }
          }
        });
      });
      if (unwiredLabels.length) {
        sec.list.appendChild(el('p', 'jc-admin-empty',
          'Not counted yet: ' + unwiredLabels.join(' · ') +
          ' — their records live in their own systems.'));
      }

      // The two journeys (DESIGN §4.5): step counts in words,
      // no funnel graphic. Percentages only once a journey's
      // first step reaches 20 in range; below that, counts
      // alone under the standing note. Steps are counted
      // independently, so a later step can stand higher than
      // an earlier one — shown as-is, with its note.
      sec.list.appendChild(el('div', 'jc-sub-label', 'Journeys'));
      var jn = b.funnels || {};
      var journey = function (name, steps, phrases) {
        sec.list.appendChild(el('div', 'jc-use-group', name));
        var parts = [], inverted = false;
        steps.forEach(function (n, i) {
          if (n == null) {
            parts.push('not counted yet');
            return;
          }
          parts.push(n + ' ' + phrases[i]);
          if (i > 0 && steps[i - 1] != null && n > steps[i - 1]) {
            inverted = true;
          }
        });
        var line = parts.join(' · ');
        if (steps[0] >= 20) {
          line += ' (' + steps.map(function (n) {
            return n == null ? '—'
              : Math.round((n / steps[0]) * 100) + '%';
          }).join(' · ') + ')';
        }
        sec.list.appendChild(el('div', 'jc-use-journey', line));
        if (inverted) {
          sec.list.appendChild(el('div', 'jc-use-dims',
            'Each step counts everyone who reached it in this ' +
            'range, so a later step can stand higher.'));
        }
        return steps[0];
      };
      var jFirst = [
        journey('Investing', jn.finance || [],
          ['visited Investing', 'ran the checklist',
           'opened the Guided Review', 'finished it']),
        journey('Cooking', jn.cooking || [],
          ['visited Cooking', 'opened a recipe',
           'opened Submit', 'submitted']),
      ];
      if (jFirst.some(function (n) { return n != null && n < 20; })) {
        sec.list.appendChild(el('div', 'jc-use-dims',
          'Counts only — too few people yet for honest percentages.'));
      }

      var foot = el('div', 'jc-use-foot');
      foot.appendChild(el('div', null,
        'Filtered today: ' + (fh.dropped_automation || 0) +
        ' automated · ' + (fh.dropped_bot || 0) + ' bots'));
      if (fh.proof_sessions > 0) {
        foot.appendChild(el('div', null,
          fh.proof_sessions + (fh.proof_sessions === 1
            ? ' proof session' : ' proof sessions') +
          ' today — counted separately, in no number above'));
      }
      if (fh.counting_since) {
        foot.appendChild(el('div', null,
          'Counting since ' + usageDayLabel(fh.counting_since) +
          ' · Updated ' + (fh.updated_et || '') + ' ET'));
      }
      sec.list.appendChild(foot);
    }

    function usageRefreshFailed(sec) {
      if (usageGood) {
        renderUsage(sec, usageGood);
        sec.list.appendChild(el('p', 'jc-admin-empty',
          'Couldn’t refresh · showing last numbers'));
        return;
      }
      sec.count = 0;
      sec.head.textContent = '';
      sec.list.textContent = '';
      sec.list.appendChild(el('p', 'jc-admin-empty',
        'Couldn’t load usage numbers.'));
    }

    function refreshUsage(sec) {
      usageSec = sec;
      if (usageInFlight) return;
      usageInFlight = true;
      authCall('/owner/usage?range=' + usageRange)
        .then(function (r) {
          usageInFlight = false;
          if (r.status === 200 && r.body && r.body.current) {
            renderUsage(sec, r.body);
          } else usageRefreshFailed(sec);
        }).catch(function () {
          usageInFlight = false;
          usageRefreshFailed(sec);
        });
    }

    function openAdmin() {
      if (scrim) return;
      injectAdminStyle();
      bubbleScrollY = window.scrollY || 0;
      savedOverflow = document.documentElement.style.overflow || '';
      document.documentElement.style.overflow = 'hidden';
      var scr = el('div', 'jc-bubble-scrim');
      var bubble = el('div', 'jc-bubble jc-admin');
      bubble.setAttribute('role', 'dialog');
      bubble.setAttribute('aria-modal', 'true');
      bubble.setAttribute('aria-label', 'Admin — what’s waiting on you');
      var head = el('div', 'jc-admin-head');
      head.appendChild(el('div', 'jc-admin-title', 'Admin'));
      var x = el('button', 'jc-admin-x', '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'Close');
      x.addEventListener('click', closeAdmin);
      head.appendChild(x);
      bubble.appendChild(head);
      var sub = el('div', 'jc-admin-sub', 'Loading…');
      subEl = sub;
      bubble.appendChild(sub);
      var body = el('div', 'jc-admin-body');
      bubble.appendChild(body);
      scr.appendChild(bubble);
      scr.addEventListener('pointerdown', function (ev) {
        if (ev.target === scr) closeAdmin();
      });
      document.body.appendChild(scr);
      scrim = scr;

      // The dashboard shell: the tab row under the head, one
      // panel per destination, and the Dashboard panel — the
      // glance — in front. The bubble opens on the glance
      // every time; each queue's work lives behind its tab,
      // one tap away, its pending count on the tab itself.
      var tabbar = el('div', 'jc-admin-tabbar');
      tabbar.setAttribute('role', 'tablist');
      tabbar.setAttribute('aria-label', 'Admin sections');
      tabBtns = {};
      tabPanels = {};
      ADMIN_TABS.forEach(function (t) {
        var b = el('button', 'jc-admin-tab');
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected',
          t.key === 'dash' ? 'true' : 'false');
        b.appendChild(el('span', null, t.label));
        var badge = null;
        if (t.leg) {
          badge = makeBadge('');
          b.appendChild(badge);
        }
        b.addEventListener('click', function () {
          activateTab(t.key);
        });
        tabbar.appendChild(b);
        tabBtns[t.key] = { btn: b, badge: badge };
        var p = el('div', 'jc-admin-panel');
        p.setAttribute('role', 'tabpanel');
        p.hidden = t.key !== 'dash';
        body.appendChild(p);
        tabPanels[t.key] = p;
      });
      bubble.insertBefore(tabbar, body);
      adminBody = body;
      paintTabBadges();

      glanceList = el('div');
      tabPanels.dash.appendChild(glanceList);
      countsState = counts ? 'ok' : 'loading';
      paintGlance();

      var secR = section(tabPanels.recipes, 'Recipes held',
        'Submitted · awaiting approval');
      recipesSecRef = secR;
      var secC = section(tabPanels.comments, 'Comments held',
        'Awaiting approval');
      var secV = section(tabPanels.covers, 'Cover photos held',
        'Photos for recipe covers');
      var secT = section(tabPanels.tickers, 'Stock tickers',
        'Requested for Finance');
      var secS = section(tabPanels.subs, 'Subscribers',
        'Subscribers per Wire alert');
      subsSec = secS;
      changesSec = section(tabPanels.changes, 'Changes');
      var secG = section(tabPanels.usage, 'Usage',
        'Visitors and page views');
      // Usage counting rides the foot of the Usage panel (the
      // copy pass folded its descriptor into Usage's own): its
      // label in the panel's label language, then the state
      // line and the one button, exactly as the section ran.
      var secU = { name: 'Usage counting', count: 0 };
      secU.head = el('div', 'jc-sub-label', 'Usage counting');
      secU.list = el('div');
      tabPanels.usage.appendChild(secU.head);
      tabPanels.usage.appendChild(secU.list);
      var secN = section(tabPanels.notif, 'Notifications');
      var secA = section(tabPanels.algo,
        "Johnny's Indicator — Algorithm", 'Adopted Dec 11, 2026 · Buy placement updated Dec 17, 2026.');
      // A fresh counts read on every open: the badges and the
      // subline repaint from the queues' own answer, and
      // fetchCounts writes the subline the moment it lands.
      if (counts) {
        sub.textContent = counts.total > 0
          ? counts.total + ' waiting on you'
          : 'Nothing waiting on you.';
      }
      fetchCounts();
      authCall('/tickers/pending').then(function (r) {
        if (r.status === 200 && r.body && r.body.pending) {
          fillTickers(secT, r.body.pending);
        } else fillFailed(secT);
      }).catch(function () { fillFailed(secT); });
      loadRecipes(secR);
      authCall('/owner/held').then(function (r) {
        if (r.status === 200 && r.body && r.body.held) {
          fillComments(secC, r.body.held);
        } else fillFailed(secC);
      }).catch(function () { fillFailed(secC); });
      loadCovers(secV);
      refreshSubscribers();
      refreshUsage(secG);
      fillUsageToggle(secU);
      fillNotifications(secN);
      fillAlgorithm(secA);
      if (subsTimer) clearInterval(subsTimer);
      subsTimer = setInterval(function () {
        refreshSubscribers();
        if (usageSec) refreshUsage(usageSec);
      }, 60000);
    }

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' || ev.keyCode === 27) closeAdmin();
    });
    window.addEventListener('pagehide', closeAdmin);

    // --- boot ---------------------------------------------------------
    // Settle with the one Auth core: when it settles on a signed-in
    // visitor, ask the counts route who this is. Only the owner's
    // 200 renders anything; a sign-out tears it back down.
    (function boot(tries) {
      var A = window.__jboAuth;
      if (A && A.on) {
        A.on(function (u) {
          if (u) fetchCounts();
          else { ownerKnown = false; counts = null; teardownChrome(); }
        });
        if (A.user) fetchCounts();
        else if (A.user === null) { /* signed out: nothing to show */ }
        return;
      }
      if (tries < 25) {
        window.setTimeout(function () { boot(tries + 1); }, 200);
      }
    })(0);
  })();

/* =====================================================================
   THE PROACTIVE SIGN-IN CARD (2026-12-10) — appended to the
   comments widget: the invitation for the pure reader.

   Johnny's ruling, settled in conversation: the reactive prompts
   (the sign-in bubble at a post, a heart, a submit, the avatar
   press) stay exactly as they are — they are the site's best
   sign-in surface. What they never meet is the visitor who only
   reads. This card is for that reader, and it is deliberately NOT
   the timed popup Johnny asked about and turned down: no cold
   timer, nothing blocking, nothing modal. It becomes eligible
   only at a value moment — a second page opened on the site, or
   about thirty seconds of active reading on one page (tab
   visible, some scrolling) — and then it stands quietly in the
   bottom-right corner, in the sign-in bubble's own glass, with
   two doors: the same Google sign-in every other door starts,
   and a quiet way out (the ×, or "Not now") that costs nothing
   and asks nothing.

   Its memory is device-local, in the analytics first-seen
   pattern: shown once, and that showing — or a dismissal —
   silences it for 30 days; signing in, by any door anywhere,
   retires it for good. A visitor who met it on one page is never
   re-asked on another. Where storage fails (private browsing)
   the record falls back to session storage, then to memory, so
   it can never appear more than once a visit. It never stands
   over an open bubble or sheet — it waits for a clear moment,
   and steps aside while one is open — and it yields its corner
   when the footer app card scrolls into view.

   Three usage events ride the beacon — signin_card_shown,
   signin_card_tapped, signin_card_dismissed, aggregates only —
   so the Admin Usage section can judge whether the card earns
   its place. The widget above is byte-for-byte the served
   build; everything below is this build.
   ===================================================================== */
(function () {
  'use strict';
  // Mock pages are copies of real pages, not visits (the
  // analytics rule): the card never stands on one.
  if (/^mock-/.test(location.pathname.split('/').pop() || '')) return;

  var REC_KEY = 'jbo-signin-card-v1';
  var PAGES_KEY = 'jbo-signin-card-pages-v1';
  var SILENCE_MS = 30 * 24 * 60 * 60 * 1000;
  var READ_SECONDS = 30;

  // --- the device-local record --------------------------------
  // {r:1} retired by a sign-in; {t:<ms>} last shown or
  // dismissed. localStorage first, session storage behind it,
  // memory last — each layer only where the one above refuses.
  var memRec = null;
  function recRead() {
    try {
      var v = window.localStorage.getItem(REC_KEY);
      if (v) return JSON.parse(v);
    } catch (e) {}
    try {
      var s = window.sessionStorage.getItem(REC_KEY);
      if (s) return JSON.parse(s);
    } catch (e) {}
    return memRec;
  }
  function recWrite(rec) {
    memRec = rec;
    try {
      window.localStorage.setItem(REC_KEY, JSON.stringify(rec));
    } catch (e) {}
    try {
      window.sessionStorage.setItem(REC_KEY, JSON.stringify(rec));
    } catch (e) {}
  }
  function retired() {
    var rec = recRead();
    return !!(rec && rec.r);
  }
  function silenced() {
    var rec = recRead();
    if (!rec) return false;
    if (rec.r) return true;
    return !!rec.t && (Date.now() - rec.t) < SILENCE_MS;
  }
  if (retired()) return;

  // --- this visit's page count --------------------------------
  var pages = 1;
  try {
    pages = (parseInt(window.sessionStorage.getItem(PAGES_KEY) ||
      '0', 10) || 0) + 1;
    window.sessionStorage.setItem(PAGES_KEY, String(pages));
  } catch (e) {}

  // --- helpers --------------------------------------------------
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function usage(key) {
    try { if (window.jboUsage) window.jboUsage(key); } catch (e) {}
  }
  // The real Google "G", the same fixed asset string the R1
  // sign-in bubble carries.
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

  var styled = false;
  function injectStyle() {
    if (styled) return;
    styled = true;
    var st = document.createElement('style');
    st.id = 'jbo-sic-style';
    st.textContent =
      '.jbo-sic{position:fixed;right:14px;bottom:14px;z-index:900;' +
      'width:min(320px,calc(100vw - 28px));box-sizing:border-box;' +
      'border-radius:26px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(46,44,38,.92));' +
      'backdrop-filter:blur(14px) saturate(1.5);' +
      '-webkit-backdrop-filter:blur(14px) saturate(1.5);' +
      'box-shadow:0 18px 48px rgba(0,0,0,.4);' +
      'padding:1rem 1.1rem .9rem;color:var(--text-color,#e8e4da);' +
      'font-family:-apple-system,BlinkMacSystemFont,"Inter",sans-serif;' +
      'animation:jbo-sic-in .45s ease both}' +
      '.jbo-sic-away{display:none}' +
      '@keyframes jbo-sic-in{from{opacity:0;transform:translateY(10px)}' +
      'to{opacity:1;transform:none}}' +
      '@media (prefers-reduced-motion: reduce){' +
      '.jbo-sic{animation:none}}' +
      '.jbo-sic-title{font-family:Georgia,"Times New Roman",serif;' +
      'font-size:1.04rem;font-weight:700;line-height:1.3;' +
      'padding-right:26px}' +
      '.jbo-sic-line{margin:.35rem 0 .8rem;font-size:.9rem;' +
      'line-height:1.45;color:var(--subtext-color,#9a958a)}' +
      '.jbo-sic-row{display:flex;align-items:center;gap:.3rem;' +
      'flex-wrap:wrap}' +
      '.jbo-sic-gbtn{display:inline-flex;align-items:center;' +
      'gap:.55rem;font:inherit;font-weight:600;cursor:pointer;' +
      'border-radius:999px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--card-bg,#26241f);' +
      'color:var(--text-color,#e8e4da);padding:.55rem 1rem}' +
      '.jbo-sic-gbtn:hover{border-color:var(--link-color,#7db4e8)}' +
      '.jbo-sic-gbtn svg{width:18px;height:18px;display:block;flex:none}' +
      '.jbo-sic-notnow{background:none;border:none;font:inherit;' +
      'font-size:.88rem;cursor:pointer;' +
      'color:var(--subtext-color,#9a958a);padding:.55rem .45rem}' +
      '.jbo-sic-notnow:hover{color:var(--text-color,#e8e4da)}' +
      '.jbo-sic-x{position:absolute;top:7px;right:7px;width:30px;' +
      'height:30px;border-radius:50%;border:none;background:none;' +
      'color:var(--subtext-color,#9a958a);font-size:19px;' +
      'line-height:1;cursor:pointer;display:flex;' +
      'align-items:center;justify-content:center;padding:0}' +
      '.jbo-sic-x:hover{color:var(--text-color,#e8e4da)}';
    document.head.appendChild(st);
  }

  // --- the clear-moment checks ----------------------------------
  // An open bubble or sheet anywhere on the page is a fixed,
  // visible scrim or a modal dialog in the site's grammar; while
  // one stands, the card waits (before showing) or steps aside
  // (while standing). Decorative scrims inside page sections
  // are not fixed, so they never read as overlays here.
  function overlayOpen() {
    var scrims = document.querySelectorAll('[class*="scrim"]');
    for (var i = 0; i < scrims.length; i++) {
      var s = scrims[i];
      var cs = window.getComputedStyle(s);
      if (cs.position !== 'fixed') continue;
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (cs.pointerEvents === 'none') continue;
      if (parseFloat(cs.opacity) === 0) continue;
      if (s.getBoundingClientRect().height > 0) return true;
    }
    var modals = document.querySelectorAll('[aria-modal="true"]');
    for (var j = 0; j < modals.length; j++) {
      var m = modals[j];
      if (m.getBoundingClientRect().height > 0 &&
          window.getComputedStyle(m).display !== 'none') return true;
    }
    return false;
  }
  // The footer app card is in the page's flow at its foot; when
  // it is on screen, the corner belongs to it.
  function footerInView() {
    var g = document.getElementById('pwaGuide');
    if (!g) return false;
    var r = g.getBoundingClientRect();
    if (!r.height) return false;
    return r.top < window.innerHeight && r.bottom > 0;
  }

  // --- state ------------------------------------------------------
  var eligible = pages >= 2;
  var signedOut = false;
  var dead = false;
  var card = null;
  var readSecs = 0;
  var scrolled = false;
  var lastY = window.scrollY || 0;
  window.addEventListener('scroll', function () {
    var y = window.scrollY || 0;
    if (y !== lastY) { scrolled = true; lastY = y; }
  }, { passive: true });

  function teardown() {
    if (card && card.parentNode) card.parentNode.removeChild(card);
    card = null;
    window.clearInterval(timer);
  }
  function dismiss() {
    usage('signin_card_dismissed');
    recWrite({ t: Date.now() });
    dead = true;
    teardown();
  }
  function tap() {
    usage('signin_card_tapped');
    var A = window.__jboAuth;
    dead = true;
    teardown();
    // The same flow every other sign-in door starts: the Auth
    // core's own signIn, on the site's one provider.
    if (A && A.signIn) A.signIn('google');
  }
  function show() {
    injectStyle();
    card = el('div', 'jbo-sic');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Sign in for the best experience');
    var x = el('button', 'jbo-sic-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Not now');
    x.addEventListener('click', dismiss);
    card.appendChild(x);
    card.appendChild(el('div', 'jbo-sic-title',
      'Sign in for the best experience'));
    card.appendChild(el('p', 'jbo-sic-line',
      'Your lists, saves, and stocks follow you on every device.'));
    var row = el('div', 'jbo-sic-row');
    var g = el('button', 'jbo-sic-gbtn');
    g.type = 'button';
    g.innerHTML = GOOGLE_G; // a fixed asset string
    g.appendChild(el('span', null, 'Sign in with Google'));
    g.addEventListener('click', tap);
    row.appendChild(g);
    var nn = el('button', 'jbo-sic-notnow', 'Not now');
    nn.type = 'button';
    nn.addEventListener('click', dismiss);
    row.appendChild(nn);
    card.appendChild(row);
    document.body.appendChild(card);
    recWrite({ t: Date.now() });
    usage('signin_card_shown');
  }
  function tryShow() {
    if (card || dead || !signedOut) return;
    if (document.visibilityState !== 'visible') return;
    if (overlayOpen() || footerInView()) return;
    show();
  }

  // The shepherd: one tick a second — it ripens the reading
  // trigger, attempts the show at a clear moment, and steps the
  // standing card aside while a bubble, a sheet, or the footer
  // app card owns the screen.
  var timer = window.setInterval(function () {
    if (dead) { window.clearInterval(timer); return; }
    if (!eligible && document.visibilityState === 'visible') {
      readSecs++;
      if (readSecs >= READ_SECONDS && scrolled) eligible = true;
    }
    if (card) {
      card.classList.toggle('jbo-sic-away',
        overlayOpen() || footerInView());
      return;
    }
    if (eligible && !silenced()) tryShow();
  }, 1000);

  // The Auth core settles the question the card turns on: a
  // signed-in settle retires the card for good, wherever the
  // sign-in happened; a signed-out settle arms the triggers.
  function onUser(u) {
    if (u) {
      recWrite({ r: 1 });
      dead = true;
      teardown();
    } else if (u === null) {
      signedOut = true;
    }
  }
  (function watchAuth(tries) {
    var A = window.__jboAuth;
    if (A && A.on) {
      A.on(onUser);
      if (A.user !== undefined) onUser(A.user);
      return;
    }
    if (tries < 50) {
      window.setTimeout(function () { watchAuth(tries + 1); }, 200);
    }
  })(0);
})();

/* Messages automatic setup (Johnny's ruling, 2026-12-10): signing
   in sets up Private on this device — a member never has to open
   Private first, so everyone who has signed in stands in the
   person-picker. The first time a page settles with a member
   signed in, this hook loads the small registration bundle once;
   the bundle makes this device's keys and publishes the public
   bundle to the relay, silently. Signed out, nothing loads. The
   bundle itself is idempotent and holds the rest of the rules. */
(function () {
  var kicked = false;
  function onUser(u) {
    if (!u || kicked) return;
    kicked = true;
    var base = '/';
    try {
      var tags = document.getElementsByTagName('script');
      for (var i = 0; i < tags.length; i++) {
        var src = tags[i].getAttribute('src') || '';
        if (src.indexOf('comments-widget.js') !== -1) { base = src.split('comments-widget.js')[0] || '/'; break; }
      }
    } catch (e) {}
    var s = document.createElement('script');
    s.src = base + 'messages-register.js';
    s.async = true;
    s.onload = function () {
      if (window.__msgRegister) {
        try { window.__msgRegister(); } catch (e) {}
      }
    };
    (document.head || document.documentElement).appendChild(s);
  }
  (function watchAuth(tries) {
    var A = window.__jboAuth;
    if (A && A.on) {
      A.on(onUser);
      if (A.user !== undefined) onUser(A.user);
      return;
    }
    if (tries < 50) {
      window.setTimeout(function () { watchAuth(tries + 1); }, 200);
    }
  })(0);
})();
