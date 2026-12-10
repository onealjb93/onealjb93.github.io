// My Stocks — johnny-oneal.com
// Your account watchlist at a glance: the day's biggest mover leads,
// named with its move; the rest follow in order of the day's movement.
// Prices come from the same quotes snapshot the Finance page reads;
// the watchlist itself is read from your account — it never leaves
// your phone. Needs your sign-in token below (the same key as Daily Quote).
// Set PERCENT_ONLY to true and prices hide, leaving only the moves.
// Tap → the Finance page.

const OWNER_KEY = "PASTE-YOURS-HERE"; // widget key — baked in at download from the setup page, never pasted.
const PERCENT_ONLY = false;

const SITE = "https://johnny-oneal.com";
const ACCOUNT_URL = "https://comments.johnbryantoneal.workers.dev/profile/account";
const SNAP_URL = SITE + "/quotes-snapshot.json";

function pal() {
  const dark = Device.isUsingDarkAppearance();
  return dark ? {
    bg: new Color("#07090E"), ink: new Color("#F2EFE6"), mut: new Color("#9AA7B8"),
    green: new Color("#22C55E"), red: new Color("#EF4444")
  } : {
    bg: new Color("#F7F1E3"), ink: new Color("#17222E"), mut: new Color("#57687F"),
    green: new Color("#18753A"), red: new Color("#B3352B")
  };
}
const pct = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1) + "%";
const num = (v, d) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

const FM = FileManager.local();
const DIR = FM.joinPath(FM.documentsDirectory(), "jbo-widgets");
if (!FM.fileExists(DIR)) FM.createDirectory(DIR, true);
function saveCache(name, obj) { try { FM.writeString(FM.joinPath(DIR, name), JSON.stringify(obj)); } catch (e) {} }
function loadCache(name) { try { return JSON.parse(FM.readString(FM.joinPath(DIR, name))); } catch (e) { return null; } }

async function build() {
  const P = pal(), w = new ListWidget();
  w.backgroundColor = P.bg; w.url = SITE + "/finance.html";
  w.setPadding(14, 16, 12, 16);
  const cache = loadCache("stocks.json");

  const head = (parent, note) => {
    const row = parent.addStack(); row.layoutHorizontally(); row.centerAlignContent();
    const t = row.addText("MY STOCKS"); t.font = Font.semiboldSystemFont(10); t.textColor = P.mut;
    if (note) { row.addSpacer(); const n = row.addText(note); n.font = Font.systemFont(9); n.textColor = P.mut; }
  };

  if (!OWNER_KEY || OWNER_KEY.indexOf("PASTE-") === 0) {
    head(w);
    const t = w.addText("Your watchlist, led by the day's biggest move.");
    t.font = new Font("Georgia", 15); t.textColor = P.ink; t.lineLimit = 2;
    const m = w.addText("Paste your sign-in token at the top of this script and it reads your account's watchlist — the list itself never leaves your phone.");
    m.font = Font.systemFont(11); m.textColor = P.mut; m.lineLimit = 3;
    return w;
  }

  let watch = null, snap = null, stale = false;
  try {
    const r = new Request(ACCOUNT_URL); r.timeoutInterval = 15;
    r.headers = { "Authorization": "Bearer " + OWNER_KEY, "X-Comments-Request": "1" };
    const acct = await r.loadJSON();
    const fin = acct && acct.namespaces && acct.namespaces.finance;
    watch = fin && fin.data && Array.isArray(fin.data.watch) ? fin.data.watch : [];
    const sr = new Request(SNAP_URL); sr.timeoutInterval = 15;
    snap = await sr.loadJSON();
    saveCache("stocks.json", { at: Date.now(), watch, snap });
  } catch (e) {
    if (cache && cache.watch) { watch = cache.watch; snap = cache.snap; stale = true; }
  }
  if (!watch) {
    head(w);
    const m = w.addText("Your watchlist couldn't be reached — open the Finance page.");
    m.font = Font.systemFont(12); m.textColor = P.mut;
    return w;
  }
  const quotes = (snap && snap.quotes) || {};
  const withQ = watch.filter(t => quotes[t]).map(t => ({ t, q: quotes[t] }));
  const pending = watch.filter(t => !quotes[t]);
  withQ.sort((a, b) => Math.abs(b.q.change_pct) - Math.abs(a.q.change_pct));

  head(w, stale ? "last good" : null);
  w.addSpacer(5);
  if (!withQ.length) {
    const m = w.addText("Nothing on your watchlist has data yet today.");
    m.font = Font.systemFont(12); m.textColor = P.mut;
  } else {
    const top = withQ[0];
    const lead = w.addText(`${top.t} ${pct(top.q.change_pct)} — your biggest move today`);
    lead.font = Font.semiboldSystemFont(14); lead.textColor = P.ink; lead.lineLimit = 1;
    w.addSpacer(5);
    for (const { t, q } of withQ.slice(0, 5)) {
      const row = w.addStack(); row.layoutHorizontally(); row.centerAlignContent();
      const tk = row.addText(t); tk.font = Font.semiboldSystemFont(12); tk.textColor = P.ink;
      tk.size = new Size(58, 0); tk.lineLimit = 1;
      if (!PERCENT_ONLY) {
        const pr = row.addText(num(q.price, q.price < 10 ? 2 : 2));
        pr.font = Font.systemFont(12); pr.textColor = P.mut; pr.lineLimit = 1;
      }
      row.addSpacer();
      const ch = row.addText(pct(q.change_pct));
      ch.font = Font.semiboldSystemFont(12);
      ch.textColor = q.change_pct >= 0 ? P.green : P.red; ch.lineLimit = 1;
      w.addSpacer(3);
    }
  }
  if (pending.length) {
    const p = w.addText("+ " + pending.join(", ") + " — first data pending");
    p.font = Font.systemFont(9); p.textColor = P.mut; p.lineLimit = 1;
  }
  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
