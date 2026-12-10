// Bitcoin + The Wire — johnny-oneal.com
// The indicator's verdict at a glance: score on its true 0–100 scale,
// the zone, the day count, the price — and today's Wire subject beneath.
// Data: btc-state.json (the Bitcoin page's own state file) + the Wire
// Worker's widget door — a scoped, read-only surface that answers
// only this widget: today's subject, approval, send state, and the
// sections' states. The key is baked in when the script is fetched
// from the site's setup page; there is nothing to paste.
// Tap → the Bitcoin page.

const OWNER_KEY = "PASTE-YOURS-HERE"; // Wire read key — baked in at download, never pasted.

const SITE = "https://johnny-oneal.com";
const BTC_URL = SITE + "/btc-state.json";
const WIRE_URL = "https://wire.johnbryantoneal.workers.dev/widget/";
const BUY_MAX = 7.79, SELL_MIN = 92.91; // the scale's own zone edges — never repainted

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

// ---------- the gauge: the score on its true scale ----------
function gaugeImage(score, width, P) {
  const H = 30, ctx = new DrawContext();
  ctx.size = new Size(width, H); ctx.opaque = false; ctx.respectScreenScale = true;
  const y = 12, h = 7, x = v => (v / 100) * width;
  ctx.setFillColor(P.track); ctx.fillRect(new Rect(0, y, width, h));
  ctx.setFillColor(P.green); ctx.fillRect(new Rect(0, y, x(BUY_MAX), h));
  ctx.setFillColor(P.red); ctx.fillRect(new Rect(x(SELL_MIN), y, width - x(SELL_MIN), h));
  // zone edge ticks + labels
  ctx.setFont(Font.systemFont(8)); ctx.setTextColor(P.mut);
  ctx.drawText("7.79", new Point(Math.max(0, x(BUY_MAX) - 8), y + h + 3));
  ctx.drawText("92.91", new Point(Math.min(width - 26, x(SELL_MIN) - 10), y + h + 3));
  // the needle — the score's true position
  const nx = Math.min(width - 1.5, Math.max(1.5, x(score)));
  ctx.setFillColor(P.ink); ctx.fillRect(new Rect(nx - 1.5, 2, 3, H - 12));
  ctx.fillEllipse(new Rect(nx - 3.5, 0, 7, 7));
  return ctx.getImage();
}

function zoneOf(v) { return v <= BUY_MAX ? "buy" : v >= SELL_MIN ? "sell" : "hold"; }
function zoneWord(z) { return z === "buy" ? "Buy zone" : z === "sell" ? "Sell zone" : "Hold"; }
function zoneDays(state) {
  // consecutive closes in today's zone, from the state's own series + today
  const z = zoneOf(state.score.value), s = state.score_series || [];
  let n = 0;
  for (let i = s.length - 1; i >= 0; i--) { if (zoneOf(s[i][1]) === z) n++; else break; }
  const lastDate = s.length ? s[s.length - 1][0] : null;
  if (lastDate !== etToday()) n += 1; // today's live reading extends the run
  return n;
}

async function getWireLine(cache) {
  if (!OWNER_KEY || OWNER_KEY.indexOf("PASTE-") === 0) return null;
  try {
    const j = await fetchJSON(WIRE_URL + etToday(), { "Authorization": "Bearer " + OWNER_KEY });
    // The widget door answers for the owner alone: the subject is
    // his, or null before the day's email is assembled.
    if (j && j.subject) return { text: j.subject, sent: !!j.sent };
    const secs = Array.isArray(j.sections) ? j.sections : [];
    const live = secs.filter(s => s.state && s.state.indexOf("signal") >= 0)
      .map(s => s.section === "bitcoin" ? "Bitcoin" : s.section.charAt(0).toUpperCase() + s.section.slice(1));
    if (live.length) return { text: live.join(" + ") + " in today's Wire", sent: false };
    return null;
  } catch (e) { return cache && cache.wire ? cache.wire : null; }
}

async function build() {
  const P = pal(), w = new ListWidget();
  w.backgroundColor = P.bg; w.url = SITE + "/bitcoin.html";
  w.setPadding(14, 16, 12, 16);
  let state = null, stale = false, cache = loadCache("btc.json");
  try {
    state = await fetchJSON(BTC_URL);
    saveCache("btc.json", { at: Date.now(), state, wire: cache ? cache.wire : null });
  } catch (e) {
    if (cache && cache.state) { state = cache.state; stale = true; }
  }
  const family = config.family || "systemMedium";

  if (family === "accessoryRectangular") {
    if (!state) { const t = w.addText("Bitcoin — open the site"); t.font = Font.systemFont(13); return w; }
    const v = state.score.value, z = zoneOf(v);
    const t = w.addText(`BTC ${v.toFixed(1)} · ${zoneWord(z)} · Day ${zoneDays(state)}`);
    t.font = Font.semiboldSystemFont(14);
    const t2 = w.addText(money(state.price) + (stale ? " · earlier reading" : ""));
    t2.font = Font.systemFont(12);
    w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
    return w;
  }

  if (!state) {
    const t = w.addText("Bitcoin"); t.font = SERIF_B(17); t.textColor = P.ink;
    const m = w.addText("The indicator couldn't be reached — open the Bitcoin page.");
    m.font = Font.systemFont(12); m.textColor = P.mut;
    return w;
  }

  const v = state.score.value, z = zoneOf(v), days = zoneDays(state);
  const zc = z === "buy" ? P.green : z === "sell" ? P.red : P.amber;
  const wire = await getWireLine(cache);
  if (wire) { const c = loadCache("btc.json") || {}; c.wire = wire; saveCache("btc.json", c); }

  if (family === "systemSmall") {
    const lab = w.addText("BITCOIN"); lab.font = Font.semiboldSystemFont(10); lab.textColor = P.mut;
    const sc = w.addText(v.toFixed(1)); sc.font = SERIF_B(46); sc.textColor = P.ink;
    const zl = w.addText(`${zoneWord(z)} · Day ${days}`); zl.font = Font.semiboldSystemFont(13); zl.textColor = zc;
    const pr = w.addText(money(state.price)); pr.font = Font.systemFont(13); pr.textColor = P.mut;
    w.addSpacer(4);
    const g = w.addImage(gaugeImage(v, 126, P)); g.imageSize = new Size(126, 30);
    w.addSpacer(2);
    const as = w.addText(stale ? "Last good reading · " + fmtTimeET(state.as_of) : "As of " + fmtTimeET(state.as_of));
    as.font = Font.systemFont(9); as.textColor = P.mut;
  } else {
    const top = w.addStack(); top.layoutHorizontally(); top.centerAlignContent();
    const lab = top.addText("BITCOIN — JOHNNY'S INDICATOR"); lab.font = Font.semiboldSystemFont(10); lab.textColor = P.mut;
    top.addSpacer();
    const as = top.addText(stale ? "last good · " + fmtWhenET(state.as_of) : fmtWhenET(state.as_of));
    as.font = Font.systemFont(9); as.textColor = P.mut;
    w.addSpacer(4);
    const row = w.addStack(); row.layoutHorizontally(); row.topAlignContent();
    const left = row.addStack(); left.layoutVertically();
    const sc = left.addText(v.toFixed(1)); sc.font = SERIF_B(44); sc.textColor = P.ink;
    const zl = left.addText(`${zoneWord(z)} · Day ${days}`); zl.font = Font.semiboldSystemFont(14); zl.textColor = zc;
    const pr = left.addText(money(state.price)); pr.font = Font.systemFont(13); pr.textColor = P.mut;
    row.addSpacer(14);
    const right = row.addStack(); right.layoutVertically();
    const gl = right.addText("THE TRUE SCALE, 0–100"); gl.font = Font.semiboldSystemFont(9); gl.textColor = P.mut;
    right.addSpacer(3);
    const g = right.addImage(gaugeImage(v, 168, P)); g.imageSize = new Size(168, 30);
    right.addSpacer(5);
    const parts = state.score.parts || {};
    const floors = Object.values(parts).filter(x => x === 0).length;
    const ml = right.addText(floors === 4 ? "All four models at their floor"
      : floors > 0 ? `${floors} of 4 models at their floor · Mayer ${parts.mayer != null ? parts.mayer.toFixed(1) : "—"}`
      : "The four models, averaged");
    ml.font = Font.systemFont(11); ml.textColor = P.mut; ml.lineLimit = 2;
    if (wire) {
      w.addSpacer(7);
      const wl = w.addText("THE WIRE — " + wire.text);
      wl.font = Font.systemFont(12); wl.textColor = P.ink; wl.lineLimit = 2;
    }
  }
  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else if ((config.family || "") === "accessoryRectangular") await widget.presentAccessoryRectangular();
else if ((config.family || "") === "systemSmall") await widget.presentSmall();
else await widget.presentMedium();
Script.complete();
