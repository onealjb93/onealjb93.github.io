// The Market Band — johnny-oneal.com
// The Finance page's band in miniature: S&P 500, Nasdaq, Dow, Gold and the
// 10-year yield, from the same quotes snapshot the band itself reads.
// The day's story leads (the biggest mover, named in words); the rows
// carry change bars drawn to the day's own scale. A closed market reads
// as its close — plainly, never as if it were live.
// Tap → the Finance page.

const SITE = "https://johnny-oneal.com";
const SNAP_URL = SITE + "/quotes-snapshot.json";
const KEYS = ["spx", "ndx", "dow", "gold", "tnx"];

function pal() {
  const dark = Device.isUsingDarkAppearance();
  return dark ? {
    bg: new Color("#07090E"), ink: new Color("#F2EFE6"), mut: new Color("#9AA7B8"),
    green: new Color("#22C55E"), red: new Color("#EF4444"), track: new Color("#2A3242")
  } : {
    bg: new Color("#F7F1E3"), ink: new Color("#17222E"), mut: new Color("#57687F"),
    green: new Color("#18753A"), red: new Color("#B3352B"), track: new Color("#D9D2BE")
  };
}

function etParts(d) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" });
  const p = {}; for (const x of f.formatToParts(d)) p[x.type] = x.value;
  p.hour = String(parseInt(p.hour, 10) % 24).padStart(2, "0");
  return p;
}
function marketState(now) {
  const p = etParts(now), day = p.weekday;
  const mins = parseInt(p.hour, 10) * 60 + parseInt(p.minute, 10);
  const weekday = !["Sat", "Sun"].includes(day);
  if (weekday && mins >= 570 && mins < 960) return { word: "Markets open", live: true };
  if (weekday && mins >= 960) return { word: "Today's close", live: false };
  if (weekday && mins < 570) return { word: "Yesterday's close · opens 9:30 AM", live: false };
  return { word: "The last close · opens Monday 9:30 AM", live: false };
}
function fmtClock(epochSec) {
  const p = etParts(new Date(epochSec * 1000));
  let h = parseInt(p.hour, 10); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
  return `${h}:${p.minute} ${ap}`;
}
const num = (v, d) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(2) + "%";

const FM = FileManager.local();
const DIR = FM.joinPath(FM.documentsDirectory(), "jbo-widgets");
if (!FM.fileExists(DIR)) FM.createDirectory(DIR, true);
function saveCache(name, obj) { try { FM.writeString(FM.joinPath(DIR, name), JSON.stringify(obj)); } catch (e) {} }
function loadCache(name) { try { return JSON.parse(FM.readString(FM.joinPath(DIR, name))); } catch (e) { return null; } }

// one row's change bar: length to the day's largest move, colour by sign
function barImage(q, maxAbs, P) {
  const W = 54, H = 10, ctx = new DrawContext();
  ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
  ctx.setFillColor(P.track); ctx.fillRect(new Rect(0, 3, W, 4));
  const frac = maxAbs > 0 ? Math.abs(q.change_pct) / maxAbs : 0;
  ctx.setFillColor(q.change_pct >= 0 ? P.green : P.red);
  ctx.fillRect(new Rect(0, 3, Math.max(2, frac * W), 4));
  return ctx.getImage();
}

async function build() {
  const P = pal(), w = new ListWidget();
  w.backgroundColor = P.bg; w.url = SITE + "/finance.html";
  w.setPadding(14, 16, 12, 16);
  let snap = null, stale = false;
  const cache = loadCache("band.json");
  try {
    const r = new Request(SNAP_URL); r.timeoutInterval = 15;
    snap = await r.loadJSON();
    saveCache("band.json", { at: Date.now(), snap });
  } catch (e) {
    if (cache && cache.snap) { snap = cache.snap; stale = true; }
  }
  if (!snap || !snap.board || !snap.board.market) {
    const t = w.addText("The Market Band"); t.font = Font.semiboldSystemFont(13); t.textColor = P.ink;
    const m = w.addText("The band couldn't be reached — open the Finance page.");
    m.font = Font.systemFont(12); m.textColor = P.mut;
    return w;
  }
  const byKey = {}; for (const q of snap.board.market) byKey[q.key] = q;
  const rows = KEYS.map(k => byKey[k]).filter(Boolean);
  const now = new Date(), ms = marketState(now);
  const maxAbs = Math.max(...rows.map(q => Math.abs(q.change_pct)), 0.01);

  // the day's story leads, in words (verdict first)
  const lead = [...rows].sort((a, b) => Math.abs(b.change_pct) - Math.abs(a.change_pct))[0];
  const head = w.addStack(); head.layoutHorizontally(); head.centerAlignContent();
  const story = head.addText(maxAbs < 0.15
    ? "A quiet band — nothing moved"
    : `${lead.name} ${lead.change_pct >= 0 ? "leads" : "lags"} the band, ${pct(lead.change_pct)}`);
  story.font = Font.semiboldSystemFont(13); story.textColor = P.ink; story.lineLimit = 1;
  head.addSpacer();
  const st = head.addText(stale ? "last good" : ms.word);
  st.font = Font.systemFont(9); st.textColor = P.mut;
  w.addSpacer(6);

  for (const q of rows) {
    const row = w.addStack(); row.layoutHorizontally(); row.centerAlignContent();
    const nm = row.addText(q.name); nm.font = Font.systemFont(12); nm.textColor = P.ink;
    nm.size = new Size(86, 0); nm.lineLimit = 1;
    const bar = row.addImage(barImage(q, maxAbs, P)); bar.imageSize = new Size(54, 10);
    row.addSpacer(8);
    const pr = row.addText(q.unit === "pct" ? num(q.price, 2) + "%" : num(q.price, q.decimals != null ? q.decimals : 2));
    pr.font = Font.systemFont(12); pr.textColor = P.ink; pr.lineLimit = 1;
    row.addSpacer();
    const ch = row.addText(q.unit === "pct"
      ? (q.change >= 0 ? "+" : "−") + Math.abs(q.change).toFixed(2) + " pts"
      : pct(q.change_pct));
    ch.font = Font.semiboldSystemFont(12);
    ch.textColor = q.change_pct >= 0 ? P.green : P.red; ch.lineLimit = 1;
    w.addSpacer(3);
  }
  const asof = w.addText(`As of ${fmtClock(snap.generated_at)} ET · the Finance page's own snapshot`);
  asof.font = Font.systemFont(9); asof.textColor = P.mut;

  w.refreshAfterDate = new Date(Date.now() + (ms.live ? 15 : 60) * 60000);
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
