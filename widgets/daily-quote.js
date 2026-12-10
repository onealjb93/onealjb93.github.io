// Daily Quote — johnny-oneal.com
// The same quote your profile sheet deals you each morning — dealt from
// your own deck state (stored in your account), ranked by the site's own
// FNV-1a deal, from the pool of verified quotes. This script only reads:
// it computes the deal exactly as the sheet does and never writes back.
// Medium pairs the quote with the day's photo, dealt read-only from the
// same state exactly as the sheet deals it — so the pairing shows every
// morning, sheet opened or not, and the two can never disagree.
// Needs your sign-in token below (the same key as My Stocks).
// Tap → View the World.

const OWNER_KEY = "PASTE-YOURS-HERE"; // widget key — baked in at download from the setup page, never pasted.

const SITE = "https://johnny-oneal.com";
const ACCOUNT_URL = "https://comments.johnbryantoneal.workers.dev/profile/account";
const QUOTES_URL = SITE + "/quotes-data.js";
const PHOTOS_URL = SITE + "/qotd-photos.js";
const MAXLEN = 155; // the pool's glance class — the sheet deals only these
const PAIRS_CAP = 3000; // the Dashboard's pair-epoch cap

function pal() {
  const dark = Device.isUsingDarkAppearance();
  return dark ? {
    bg: new Color("#07090E"), ink: new Color("#F2EFE6"), mut: new Color("#9AA7B8")
  } : {
    bg: new Color("#F7F1E3"), ink: new Color("#17222E"), mut: new Color("#57687F")
  };
}
const SERIF = n => new Font("Georgia", n);
const SERIF_I = n => new Font("Georgia-Italic", n);

function etToday() {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit" });
  return f.format(new Date()); // en-CA gives YYYY-MM-DD
}

// the site's own rank: FNV-1a over "seed:id"
function fnv(seed, id) {
  let h = 2166136261 >>> 0; const s = seed + ":" + id;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const FM = FileManager.local();
const DIR = FM.joinPath(FM.documentsDirectory(), "jbo-widgets");
if (!FM.fileExists(DIR)) FM.createDirectory(DIR, true);
function saveCache(name, obj) { try { FM.writeString(FM.joinPath(DIR, name), JSON.stringify(obj)); } catch (e) {} }
function loadCache(name) { try { return JSON.parse(FM.readString(FM.joinPath(DIR, name))); } catch (e) { return null; } }

async function fetchText(url) { const r = new Request(url); r.timeoutInterval = 20; return await r.loadString(); }
async function fetchPool(url) {
  const txt = await fetchText(url);
  const a = txt.indexOf("["), b = txt.lastIndexOf("]");
  return JSON.parse(txt.slice(a, b + 1));
}

// ---------- the deal, mirrored read-only ----------
// The Dashboard's own deal (psrQotdDeal + psrQotdDealPhoto +
// psrQotdPhotoSide in comments-widget.js), computed without writing:
// same account state in, same quote and same photo out — the mirror
// The Big One's quote block already ships. The two paths the sheet
// answers with fresh random seeds — a pool dealt through — belong
// to the sheet; this mirror returns null there and the widget falls
// back to its last good deal, marked.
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

async function build() {
  const P = pal(), w = new ListWidget();
  w.backgroundColor = P.bg; w.url = SITE + "/random.html";
  w.setPadding(14, 16, 12, 16);
  const family = config.family || "systemMedium";
  const cache = loadCache("quote.json");

  const head = st => { const t = st.addText("DAILY QUOTE"); t.font = Font.semiboldSystemFont(10); t.textColor = P.mut; };

  if (!OWNER_KEY || OWNER_KEY.indexOf("PASTE-") === 0) {
    head(w); w.addSpacer(6);
    const t = w.addText("Your quote is dealt from your own deck each morning.");
    t.font = SERIF(15); t.textColor = P.ink; t.lineLimit = 3;
    const m = w.addText("Paste your sign-in token at the top of this script and it will read the same deal your profile sheet makes.");
    m.font = Font.systemFont(11); m.textColor = P.mut; m.lineLimit = 3;
    return w;
  }

  let entry = null, photo = null, staleDay = false, failed = false;
  try {
    const r = new Request(ACCOUNT_URL); r.timeoutInterval = 15;
    r.headers = { "Authorization": "Bearer " + OWNER_KEY, "X-Comments-Request": "1" };
    const acct = await r.loadJSON();
    const ns = (acct && acct.namespaces) || {};
    const st = ns.qotd && ns.qotd.data ? ns.qotd.data : null;
    const pool = await fetchPool(QUOTES_URL);
    const eligible = pool.filter(e => e && typeof e.id === "string" &&
      typeof e.quote === "string" && e.quote.length <= MAXLEN);
    const today = etToday();
    let photos = null;
    try { photos = await fetchPool(PHOTOS_URL); } catch (e) { photos = null; }
    const dealtPair = dealReadOnly(st, eligible, photos, today);
    entry = dealtPair ? dealtPair.entry : null;
    photo = dealtPair ? dealtPair.photo : null;
    if (entry) saveCache("quote.json", { day: today, entry, photo });
    else if (cache && cache.entry) { entry = cache.entry; photo = cache.photo; staleDay = true; }
  } catch (e) {
    failed = true;
    if (cache && cache.entry) { entry = cache.entry; photo = cache.photo; staleDay = cache.day !== etToday(); }
  }

  if (!entry) {
    head(w); w.addSpacer(6);
    const t = w.addText(failed ? "Today's quote couldn't be reached." : "Your deck is dealt through — open your profile and the sheet deals a fresh one.");
    t.font = SERIF(15); t.textColor = P.ink; t.lineLimit = 3;
    return w;
  }

  let photoImg = null;
  if (family === "systemMedium" && photo && photo.img) {
    try {
      const ir = new Request(photo.img); ir.timeoutInterval = 15;
      photoImg = await ir.loadImage();
    } catch (e) { photoImg = null; }
  }
  const withPhoto = family === "systemMedium" && !!photoImg;

  const quoteStack = (parent) => {
    head(parent);
    parent.addSpacer(5);
    const q = parent.addText("“" + entry.quote + "”");
    // beside the photo the column narrows to 196pt: at 14pt with five
    // lines even the pool's longest glance-class quote (155 chars)
    // fits whole — measured, not guessed; at 15pt it needed six
    q.font = SERIF_I(withPhoto ? 14 : 15); q.textColor = P.ink;
    q.lineLimit = family === "systemSmall" ? 5 : (withPhoto ? 5 : 4);
    parent.addSpacer(4);
    const a = parent.addText("— " + (entry.name || ""));
    a.font = Font.semiboldSystemFont(11); a.textColor = P.mut; a.lineLimit = 1;
    if (staleDay) {
      const s = parent.addText("Yesterday's — today's deals when your profile opens");
      s.font = Font.systemFont(9); s.textColor = P.mut; s.lineLimit = 2;
    }
  };

  if (withPhoto) {
    const row = w.addStack(); row.layoutHorizontally(); row.topAlignContent();
    const left = row.addStack(); left.layoutVertically(); left.size = new Size(196, 0);
    quoteStack(left);
    row.addSpacer();
    const right = row.addStack(); right.layoutVertically();
    const im = right.addImage(photoImg); im.imageSize = new Size(118, 118); im.cornerRadius = 14;
    if (photo.name) {
      right.addSpacer(3);
      const cap = right.addText(photo.name); cap.font = Font.systemFont(9); cap.textColor = P.mut; cap.lineLimit = 1;
    }
  } else {
    quoteStack(w);
  }

  // refresh just after the ET midnight deal turns over (+5 min, floored at
  // 15 min; iOS treats this as the earliest refresh, never a promise — the
  // deal itself is recomputed from the ET date on every render)
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York",
    hour: "numeric", minute: "numeric", second: "numeric", hour12: false }).formatToParts(new Date());
  const part = t => parseInt((p.find(x => x.type === t) || {}).value || "0", 10);
  const secsToday = (part("hour") % 24) * 3600 + part("minute") * 60 + part("second");
  const untilMidnight = (86400 - secsToday + 300) * 1000;
  w.refreshAfterDate = new Date(Date.now() + Math.max(untilMidnight, 15 * 60000));
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else if ((config.family || "") === "systemSmall") await widget.presentSmall();
else await widget.presentMedium();
Script.complete();
