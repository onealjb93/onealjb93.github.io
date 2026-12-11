// The Big One — johnny-oneal.com
// One Large widget, three blocks: the Bitcoin indicator on its true
// scale, your watchlist led by its biggest mover, and the Daily Quote
// with the day's photo — the same deal your Dashboard makes each
// morning, computed here read-only from the same account state, the
// same pools and the same FNV-1a rank, so the widget and the Dashboard
// can never disagree about today's quote or today's photo.
// Needs your sign-in token below (the same key as Daily Quote and
// My Stocks) for the stocks and quote blocks; Bitcoin needs no key.
// Set PERCENT_ONLY to true and stock prices hide, leaving the moves.
// Taps: each block opens its own page — Bitcoin, Finance, View the World.

const OWNER_KEY = "PASTE-YOURS-HERE"; // widget key — baked in at download from the setup page, never pasted.
const PERCENT_ONLY = false;

const SITE = "https://johnny-oneal.com";
const ACCOUNT_URL = "https://comments.johnbryantoneal.workers.dev/profile/account";
const BTC_URL = SITE + "/btc-state.json";
const SNAP_URL = SITE + "/quotes-snapshot.json";
const QUOTES_URL = SITE + "/quotes-data.js";
const PHOTOS_URL = SITE + "/qotd-photos.js";
const BUY_MAX = 7.79, SELL_MIN = 92.91; // the scale's own zone edges — never repainted
const MAXLEN = 155; // the pool's glance class — the Dashboard deals only these
const PAIRS_CAP = 3000; // the Dashboard's pair-epoch cap

// ---------- palette (the site's own tokens, both appearances) ----------
function pal() {
  const dark = Device.isUsingDarkAppearance();
  return dark ? {
    bg: new Color("#07090E"), ink: new Color("#F2EFE6"), mut: new Color("#9AA7B8"),
    green: new Color("#22C55E"), red: new Color("#EF4444"), amber: new Color("#F5B83D"),
    track: new Color("#2A3242")
  } : {
    bg: new Color("#F7F1E3"), ink: new Color("#17222E"), mut: new Color("#57687F"),
    green: new Color("#18753A"), red: new Color("#B3352B"), amber: new Color("#9A6A00"),
    track: new Color("#D9D2BE")
  };
}
const SERIF = n => new Font("Georgia", n);
const SERIF_B = n => new Font("Georgia-Bold", n);
const SERIF_I = n => new Font("Georgia-Italic", n);

// ---------- time (America/New_York) ----------
function etParts(d) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" });
  const p = {}; for (const x of f.formatToParts(d)) p[x.type] = x.value;
  p.hour = String(parseInt(p.hour, 10) % 24).padStart(2, "0");
  return p;
}
function etToday() { const p = etParts(new Date()); return `${p.year}-${p.month}-${p.day}`; }
function fmtTimeET(iso) {
  const p = etParts(new Date(iso));
  let h = parseInt(p.hour, 10); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
  return `${h}:${p.minute} ${ap} ET`;
}
// Time alone while the reading is from today; date + time once it is older,
// so a stale reading can never dress itself as this morning's.
function fmtWhenET(iso) {
  const d = new Date(iso);
  const sameDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d) === etToday();
  if (sameDay) return fmtTimeET(iso);
  const md = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(d);
  return `${md} · ${fmtTimeET(iso)}`;
}
const money = n => "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const pct = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1) + "%";
const num = (v, d) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

// ---------- cache (last good data, always marked) ----------
const FM = FileManager.local();
const DIR = FM.joinPath(FM.documentsDirectory(), "jbo-widgets");
if (!FM.fileExists(DIR)) FM.createDirectory(DIR, true);
function saveCache(name, obj) { try { FM.writeString(FM.joinPath(DIR, name), JSON.stringify(obj)); } catch (e) {} }
function loadCache(name) { try { return JSON.parse(FM.readString(FM.joinPath(DIR, name))); } catch (e) { return null; } }
async function fetchJSON(url, headers) {
  const r = new Request(url); r.timeoutInterval = 15;
  if (headers) r.headers = headers;
  return await r.loadJSON();
}
async function fetchPool(url) {
  const r = new Request(url); r.timeoutInterval = 20;
  const txt = await r.loadString();
  const a = txt.indexOf("["), b = txt.lastIndexOf("]");
  return JSON.parse(txt.slice(a, b + 1));
}
// One transient failure must not become the widget's face for hours:
// iOS decides when this script next runs, so a read that fails once
// is retried inside the same run before anything falls back to cache.
async function tryThrice(fn) {
  let err = null;
  for (let i = 0; i < 3; i++) { try { return await fn(); } catch (e) { err = e; } }
  throw err;
}
// The honest name of a cached day: "Yesterday's" when it is literally
// yesterday (ET), else "Last good · <Mon D>". It never promises the
// quote deals some other way — this widget deals the quote itself,
// read-only, and a stale showing means a read failed, nothing more.
function staleDayLabel(dayStr, todayStr) {
  if (!dayStr) return "Last good";
  const [y, m, d] = todayStr.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d) - 86400000).toISOString().slice(0, 10);
  if (dayStr === prev) return "Yesterday's";
  const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const parts = dayStr.split("-").map(Number);
  return "Last good · " + MN[parts[1] - 1] + " " + parts[2];
}

// ---------- the gauge: the score on its true scale ----------
function gaugeImage(score, width, P) {
  const H = 30, ctx = new DrawContext();
  ctx.size = new Size(width, H); ctx.opaque = false; ctx.respectScreenScale = true;
  const y = 12, h = 7, x = v => (v / 100) * width;
  ctx.setFillColor(P.track); ctx.fillRect(new Rect(0, y, width, h));
  ctx.setFillColor(P.green); ctx.fillRect(new Rect(0, y, x(BUY_MAX), h));
  ctx.setFillColor(P.red); ctx.fillRect(new Rect(x(SELL_MIN), y, width - x(SELL_MIN), h));
  ctx.setFont(Font.systemFont(8)); ctx.setTextColor(P.mut);
  ctx.drawText("7.79", new Point(Math.max(0, x(BUY_MAX) - 8), y + h + 3));
  ctx.drawText("92.91", new Point(Math.min(width - 26, x(SELL_MIN) - 10), y + h + 3));
  const nx = Math.min(width - 1.5, Math.max(1.5, x(score)));
  ctx.setFillColor(P.ink); ctx.fillRect(new Rect(nx - 1.5, 2, 3, H - 12));
  ctx.fillEllipse(new Rect(nx - 3.5, 0, 7, 7));
  return ctx.getImage();
}
function zoneOf(v) { return v <= BUY_MAX ? "buy" : v >= SELL_MIN ? "sell" : "hold"; }
function zoneWord(z) { return z === "buy" ? "Buy zone" : z === "sell" ? "Sell zone" : "Hold"; }
function zoneDays(state) {
  const z = zoneOf(state.score.value), s = state.score_series || [];
  let n = 0;
  for (let i = s.length - 1; i >= 0; i--) { if (zoneOf(s[i][1]) === z) n++; else break; }
  const lastDate = s.length ? s[s.length - 1][0] : null;
  if (lastDate !== etToday()) n += 1; // today's live reading extends the run
  return n;
}

// ---------- the Daily Quote deal, mirrored read-only ----------
// The Dashboard's own deal (psrQotdDeal + psrQotdDealPhoto +
// psrQotdPhotoSide in comments-widget.js), computed without writing:
// same account state in, same quote and same photo out. The two paths
// the sheet answers with fresh random seeds — a pool dealt through —
// belong to the sheet; this mirror returns null there and the block
// falls back to its last good deal, marked.
function fnv(seed, id) {
  let h = 2166136261 >>> 0; const s = seed + ":" + id;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function photoSideOf(st) {
  if (st && typeof st.pseed === "number" && Array.isArray(st.pdealt) && Array.isArray(st.pairs)) {
    return { pseed: st.pseed, pcycle: st.pcycle || 1, pcur: st.pcur || null,
      pdealt: st.pdealt.slice(), pairs: st.pairs.slice(), pepoch: st.pepoch || 1 };
  }
  // a pre-photo record: the photo seed derives from the quote seed,
  // exactly as the Dashboard derives it
  return { pseed: ((st && typeof st.seed === "number" ? st.seed : 0) ^ 2654435769) >>> 0,
    pcycle: 1, pcur: null, pdealt: [], pairs: [], pepoch: 1 };
}
function pickPhoto(ps, curId, photos) {
  const pairs = ps.pairs.length >= PAIRS_CAP ? [] : ps.pairs;
  const dealtSet = new Set(ps.pdealt);
  const pick = pairList => {
    const pairSet = new Set(pairList);
    let best = null, bestRank = null;
    for (const p of photos) {
      if (dealtSet.has(p.id)) continue;
      if (pairSet.has(curId + "|" + p.id)) continue;
      const r = fnv(ps.pseed, p.id);
      if (!best || r < bestRank || (r === bestRank && p.id < best.id)) { best = p; bestRank = r; }
    }
    return best;
  };
  let best = pick(pairs);
  if (!best && photos.some(p => !dealtSet.has(p.id))) best = pick([]); // pair epoch rolled
  return best; // null only where the sheet would re-seed at random
}
function dealReadOnly(state, eligible, photos, today) {
  if (!state || typeof state.seed !== "number" || !Array.isArray(state.dealt)) return null;
  const byId = id => eligible.find(e => e.id === id) || null;
  const photoById = id => (photos || []).find(p => p.id === id) || null;
  const ps = photoSideOf(state);
  if (state.day === today && state.cur) {
    if (ps.pcur || !photos || !photos.length)
      return { entry: byId(state.cur), photo: ps.pcur ? photoById(ps.pcur) : null };
    // today's quote is dealt and its photo is still pending: the sheet
    // deals the photo when it opens — deal the identical one here
    return { entry: byId(state.cur), photo: pickPhoto(ps, state.cur, photos) };
  }
  const dealt = new Set(state.dealt);
  let best = null, bestRank = null;
  for (const e of eligible) {
    if (dealt.has(e.id)) continue;
    const r = fnv(state.seed, e.id);
    if (!best || r < bestRank || (r === bestRank && e.id < best.id)) { best = e; bestRank = r; }
  }
  if (!best) return null; // pool dealt through — the sheet owns the reshuffle
  const photo = photos && photos.length ? pickPhoto(ps, best.id, photos) : null;
  return { entry: best, photo };
}
// The photo loads from the pool's own URL, exactly as the Dashboard
// serves it and the Daily Quote widget loads it. (A width rewrite was
// tried and rejected on evidence: Wikimedia's thumbnailer answers
// only its pre-rendered widths for these files — 1280/1920/3840
// return 200, 1024/800/512 return 400 — so a rewritten URL can 400
// and the photo would silently vanish. The family's cost stands.)

// ---------- build ----------
async function build() {
  const P = pal(), w = new ListWidget();
  w.backgroundColor = P.bg; w.url = SITE + "/bitcoin.html";
  w.setPadding(14, 16, 12, 16);
  const cache = loadCache("big-one.json") || {};
  const hasKey = !!OWNER_KEY && OWNER_KEY.indexOf("PASTE-") !== 0;
  // any block that had to fall back marks the run degraded, and a
  // degraded run asks iOS for the soonest refresh instead of the
  // usual one — a fallback is a state to leave, not to rest in
  let degraded = false;

  // ----- data: one account read serves the stocks and quote blocks -----
  let acct = null;
  if (hasKey) {
    try { acct = await tryThrice(() => fetchJSON(ACCOUNT_URL, { "Authorization": "Bearer " + OWNER_KEY, "X-Comments-Request": "1" })); }
    catch (e) { acct = null; }
  }
  const ns = (acct && acct.namespaces) || {};

  // ----- BITCOIN -----
  const btcBlock = w.addStack(); btcBlock.layoutVertically(); btcBlock.url = SITE + "/bitcoin.html";
  {
    let state = null, stale = false;
    try {
      state = await fetchJSON(BTC_URL);
      cache.btc = { at: Date.now(), state }; saveCache("big-one.json", cache);
    } catch (e) {
      if (cache.btc && cache.btc.state) { state = cache.btc.state; stale = true; }
    }
    if (stale || !state) degraded = true;
    const top = btcBlock.addStack(); top.layoutHorizontally(); top.centerAlignContent();
    const lab = top.addText("BITCOIN — JOHNNY'S INDICATOR"); lab.font = Font.semiboldSystemFont(10); lab.textColor = P.mut;
    top.addSpacer();
    const as = top.addText(state ? (stale ? "last good · " + fmtWhenET(state.as_of) : fmtWhenET(state.as_of)) : "");
    as.font = Font.systemFont(9); as.textColor = P.mut;
    if (!state) {
      btcBlock.addSpacer(4);
      const m = btcBlock.addText("The indicator couldn't be reached — open the Bitcoin page.");
      m.font = Font.systemFont(12); m.textColor = P.mut; m.lineLimit = 2;
    } else {
      const v = state.score.value, z = zoneOf(v), days = zoneDays(state);
      const zc = z === "buy" ? P.green : z === "sell" ? P.red : P.amber;
      btcBlock.addSpacer(4);
      const row = btcBlock.addStack(); row.layoutHorizontally(); row.centerAlignContent();
      const sc = row.addText(v.toFixed(1)); sc.font = SERIF_B(42); sc.textColor = P.ink;
      row.addSpacer(10);
      const zl = row.addText(`${zoneWord(z)} · Day ${days}`); zl.font = Font.semiboldSystemFont(14); zl.textColor = zc;
      row.addSpacer();
      const pr = row.addText(money(state.price)); pr.font = SERIF_B(17); pr.textColor = P.ink;
      btcBlock.addSpacer(4);
      const g = btcBlock.addImage(gaugeImage(v, 306, P)); g.imageSize = new Size(306, 30);
      // No models line in the Big One: the Large canvas is budgeted
      // across three blocks, and this block's brief is the verdict —
      // score, zone, day count, price, the true-scale gauge. The
      // models line lives on the medium Bitcoin widget.
    }
  }

  w.addSpacer();

  // ----- MY STOCKS -----
  const stBlock = w.addStack(); stBlock.layoutVertically(); stBlock.url = SITE + "/finance.html";
  {
    const head = note => {
      const row = stBlock.addStack(); row.layoutHorizontally(); row.centerAlignContent();
      const t = row.addText("MY STOCKS"); t.font = Font.semiboldSystemFont(10); t.textColor = P.mut;
      if (note) { row.addSpacer(); const n = row.addText(note); n.font = Font.systemFont(9); n.textColor = P.mut; }
    };
    if (!hasKey) {
      head(null);
      stBlock.addSpacer(4);
      const t = stBlock.addText("Your watchlist, led by the day's biggest move.");
      t.font = SERIF(14); t.textColor = P.ink; t.lineLimit = 1;
      const m = stBlock.addText("Paste your sign-in token at the top of this script and it reads your account's watchlist.");
      m.font = Font.systemFont(11); m.textColor = P.mut; m.lineLimit = 2;
    } else {
      let watch = null, snap = null, stale = false;
      const fin = ns.finance;
      if (fin && fin.data && Array.isArray(fin.data.watch)) watch = fin.data.watch;
      if (watch) {
        try { snap = await fetchJSON(SNAP_URL); cache.stocks = { at: Date.now(), watch, snap }; saveCache("big-one.json", cache); }
        catch (e) { if (cache.stocks && cache.stocks.snap) { snap = cache.stocks.snap; stale = true; } }
      } else if (cache.stocks && cache.stocks.watch) { watch = cache.stocks.watch; snap = cache.stocks.snap; stale = true; }
      if (stale || !watch) degraded = true;
      if (!watch) {
        head(null);
        stBlock.addSpacer(4);
        const m = stBlock.addText("Your watchlist couldn't be reached — open the Finance page.");
        m.font = Font.systemFont(12); m.textColor = P.mut; m.lineLimit = 2;
      } else {
        const quotes = (snap && snap.quotes) || {};
        const withQ = watch.filter(t => quotes[t]).map(t => ({ t, q: quotes[t] }));
        const pending = watch.filter(t => !quotes[t]);
        withQ.sort((a, b) => Math.abs(b.q.change_pct) - Math.abs(a.q.change_pct));
        head(stale ? "last good" : null);
        stBlock.addSpacer(4);
        if (!withQ.length) {
          const m = stBlock.addText("Nothing on your watchlist has data yet today.");
          m.font = Font.systemFont(12); m.textColor = P.mut; m.lineLimit = 1;
        } else {
          const top = withQ[0];
          const lead = stBlock.addText(`${top.t} ${pct(top.q.change_pct)} — your biggest move today`);
          lead.font = Font.semiboldSystemFont(14); lead.textColor = P.ink; lead.lineLimit = 1;
          stBlock.addSpacer(4);
          for (const { t, q } of withQ.slice(0, 4)) {
            const row = stBlock.addStack(); row.layoutHorizontally(); row.centerAlignContent();
            const tk = row.addText(t); tk.font = Font.semiboldSystemFont(12); tk.textColor = P.ink;
            tk.size = new Size(58, 0); tk.lineLimit = 1;
            if (!PERCENT_ONLY) {
              const pr = row.addText(num(q.price, 2));
              pr.font = Font.systemFont(12); pr.textColor = P.mut; pr.lineLimit = 1;
            }
            row.addSpacer();
            const ch = row.addText(pct(q.change_pct));
            ch.font = Font.semiboldSystemFont(12);
            ch.textColor = q.change_pct >= 0 ? P.green : P.red; ch.lineLimit = 1;
            stBlock.addSpacer(2);
          }
        }
        if (pending.length) {
          const p = stBlock.addText("+ " + pending.join(", ") + " — first data pending");
          p.font = Font.systemFont(9); p.textColor = P.mut; p.lineLimit = 1;
        }
      }
    }
  }

  w.addSpacer();

  // ----- DAILY QUOTE, with the day's photo -----
  const qBlock = w.addStack(); qBlock.layoutVertically(); qBlock.url = SITE + "/random.html";
  {
    const head = parent => { const t = parent.addText("DAILY QUOTE"); t.font = Font.semiboldSystemFont(10); t.textColor = P.mut; };
    if (!hasKey) {
      head(qBlock);
      qBlock.addSpacer(4);
      const t = qBlock.addText("Your quote is dealt from your own deck each morning — with the day's photo, as your Dashboard shows it.");
      t.font = SERIF(14); t.textColor = P.ink; t.lineLimit = 3;
      const m = qBlock.addText("Paste your sign-in token at the top of this script and it reads the same deal.");
      m.font = Font.systemFont(11); m.textColor = P.mut; m.lineLimit = 2;
    } else {
      let entry = null, photo = null, staleDay = false, failed = false;
      const st = ns.qotd && ns.qotd.data ? ns.qotd.data : null;
      const today = etToday();
      try {
        if (!st) throw new Error("no qotd state");
        const pool = await tryThrice(() => fetchPool(QUOTES_URL));
        const eligible = pool.filter(e => e && typeof e.id === "string" &&
          typeof e.quote === "string" && e.quote.length <= MAXLEN);
        // the photo index is fetched only when a photo must be resolved
        // or dealt — the dealt-today fast path needs it for its pairing
        let photos = null;
        try { photos = await tryThrice(() => fetchPool(PHOTOS_URL)); } catch (e) { photos = null; }
        const dealt = dealReadOnly(st, eligible, photos, today);
        if (dealt && dealt.entry) { entry = dealt.entry; photo = dealt.photo; }
        if (entry) { cache.quote = { day: today, entry, photo }; saveCache("big-one.json", cache); }
        else if (cache.quote && cache.quote.entry) { entry = cache.quote.entry; photo = cache.quote.photo; staleDay = cache.quote.day !== today; }
      } catch (e) {
        failed = true;
        if (cache.quote && cache.quote.entry) { entry = cache.quote.entry; photo = cache.quote.photo; staleDay = cache.quote.day !== today; }
      }
      if (failed || staleDay || !entry) degraded = true;
      if (!entry) {
        head(qBlock);
        qBlock.addSpacer(4);
        const t = qBlock.addText(failed ? "Today's quote couldn't be reached." : "Your deck is dealt through — open your profile and the sheet deals a fresh one.");
        t.font = SERIF(14); t.textColor = P.ink; t.lineLimit = 3;
      } else {
        // the photo loads before layout, so the frame never jumps
        let photoImg = null;
        if (photo && photo.img) {
          try { const ir = new Request(photo.img); ir.timeoutInterval = 20; photoImg = await ir.loadImage(); }
          catch (e) { photoImg = null; }
        }
        const quoteStack = parent => {
          head(parent);
          parent.addSpacer(4);
          const q = parent.addText("“" + entry.quote + "”");
          q.font = SERIF_I(15); q.textColor = P.ink; q.lineLimit = 5;
          parent.addSpacer(4);
          const a = parent.addText("— " + (entry.name || "") + (entry.credit ? " · " + entry.credit : ""));
          a.font = Font.semiboldSystemFont(11); a.textColor = P.mut; a.lineLimit = 1;
          if (staleDay) {
            parent.addSpacer(2);
            const s = parent.addText(staleDayLabel(cache.quote && cache.quote.day, today));
            s.font = Font.systemFont(9); s.textColor = P.mut; s.lineLimit = 1;
          }
        };
        if (photoImg) {
          const row = qBlock.addStack(); row.layoutHorizontally(); row.topAlignContent();
          const left = row.addStack(); left.layoutVertically(); left.size = new Size(182, 0);
          quoteStack(left);
          row.addSpacer();
          const right = row.addStack(); right.layoutVertically();
          const im = right.addImage(photoImg); im.imageSize = new Size(112, 112); im.cornerRadius = 14;
          if (photo.name) {
            right.addSpacer(3);
            const cap = right.addText(photo.name); cap.font = Font.systemFont(9); cap.textColor = P.mut; cap.lineLimit = 1;
            cap.size = new Size(112, 0);
          }
        } else {
          quoteStack(qBlock);
        }
      }
    }
  }

  // refresh: 30 minutes, or just after the ET midnight deal turns over,
  // whichever comes first (floored at 15 minutes; iOS owns the cadence).
  // A run that fell back anywhere asks for the 15-minute floor instead:
  // the fallback is retried at the first chance iOS allows, not rested in.
  const p = etParts(new Date());
  const secsToday = (parseInt(p.hour, 10) % 24) * 3600 + parseInt(p.minute, 10) * 60;
  const untilMidnight = (86400 - secsToday + 300) * 1000;
  w.refreshAfterDate = new Date(Date.now() + (degraded ? 15 * 60000
    : Math.min(30 * 60000, Math.max(untilMidnight, 15 * 60000))));
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
