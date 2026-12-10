// Recipe of the Day — johnny-oneal.com
// One card from the deck each day, chosen by the date alone: the same
// recipe all day, no repeats until the whole deck has had its turn,
// then a fresh shuffle for the next cycle. The cover fills the frame —
// toward evening the same card becomes tonight's prompt.
// The deck index (title, cover, card) is parsed from the Cooking page
// once and cached on the phone; it refreshes weekly.
// Tap → that card in the deck.

const SITE = "https://johnny-oneal.com";
const DECK_URL = SITE + "/recipes.html";
const CACHE_MAX_AGE = 7 * 24 * 3600 * 1000;

function etParts(d) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false });
  const p = {}; for (const x of f.formatToParts(d)) p[x.type] = x.value;
  p.hour = String(parseInt(p.hour, 10) % 24).padStart(2, "0");
  return p;
}
function etDayNumber() {
  const p = etParts(new Date());
  return Math.floor(Date.UTC(+p.year, +p.month - 1, +p.day) / 86400000);
}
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

function parseDeck(html) {
  const cards = [];
  const re = /<img[^>]*class="recipe-card-photo"[^>]*src="([^"]+)"[^>]*>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const tail = html.slice(m.index, m.index + 4000);
    const idM = tail.match(/<div class="recipe-content" id="([^"]+)"/);
    if (!idM) continue;
    const titleM = tail.match(/class="recipe-card-title">([\s\S]*?)<\/span>/);
    const metaM = tail.match(/class="recipe-meta">([^<]+)<\/span>/);
    let title = titleM ? titleM[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&")
      .replace(/\s+/g, " ").replace(/ ★ Standout$/, "").trim() : "";
    if (!title) continue;
    cards.push({ id: idM[1], title, cover: m[1], meta: metaM ? metaM[1].trim() : "" });
  }
  return cards;
}

function pick(cards) {
  const n = cards.length, day = etDayNumber();
  const cycle = Math.floor(day / n), pos = day % n;
  const ordered = [...cards].sort((a, b) => fnv("cycle" + cycle, a.id) - fnv("cycle" + cycle, b.id));
  return ordered[pos];
}

async function build() {
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  let deck = null;
  const cache = loadCache("deck.json");
  if (cache && cache.cards && Date.now() - cache.at < CACHE_MAX_AGE) deck = cache.cards;
  if (!deck) {
    try {
      const r = new Request(DECK_URL); r.timeoutInterval = 30;
      const html = await r.loadString();
      const cards = parseDeck(html);
      if (cards.length >= 100) { deck = cards; saveCache("deck.json", { at: Date.now(), cards }); }
    } catch (e) { /* fall through to any older cache */ }
    if (!deck && cache && cache.cards) deck = cache.cards;
  }
  if (!deck) {
    w.backgroundColor = new Color("#07090E");
    w.setPadding(14, 16, 12, 16);
    const t = w.addText("Recipe of the Day"); t.font = Font.semiboldSystemFont(13); t.textColor = new Color("#F2EFE6");
    const m = w.addText("The deck couldn't be reached — open the Cooking page.");
    m.font = Font.systemFont(12); m.textColor = new Color("#9AA7B8");
    w.url = SITE + "/recipes.html";
    return w;
  }

  const card = pick(deck);
  w.url = SITE + "/recipes.html#" + card.id;
  const coverURL = !card.cover ? "" : card.cover.startsWith("http") ? card.cover : SITE + "/" + card.cover;
  if (!coverURL) w.backgroundColor = new Color("#07090E");
  else try {
    const ir = new Request(coverURL); ir.timeoutInterval = 20;
    w.backgroundImage = await ir.loadImage();
  } catch (e) {
    w.backgroundColor = new Color("#07090E");
  }
  // the scrim: the title always sits on shadow, never on the photo's mercy
  const grad = new LinearGradient();
  grad.colors = [new Color("#000000", 0), new Color("#000000", 0.18), new Color("#000000", 0.82)];
  grad.locations = [0, 0.55, 1];
  const inner = w.addStack(); inner.layoutVertically();
  inner.backgroundGradient = grad;
  inner.setPadding(12, 16, 12, 16);
  inner.addSpacer();
  const hour = parseInt(etParts(new Date()).hour, 10);
  const eyebrow = inner.addText(hour >= 17 ? "TONIGHT'S RECIPE" : "RECIPE OF THE DAY");
  eyebrow.font = Font.semiboldSystemFont(10); eyebrow.textColor = new Color("#FFFFFF", 0.85);
  inner.addSpacer(2);
  const title = inner.addText(card.title);
  title.font = new Font("Georgia-Bold", 19); title.textColor = Color.white(); title.lineLimit = 2;
  if (card.meta) {
    inner.addSpacer(2);
    const meta = inner.addText(card.meta);
    meta.font = Font.systemFont(11); meta.textColor = new Color("#FFFFFF", 0.85); meta.lineLimit = 1;
  }
  // refresh at the next flip — 5:00 PM ET (RECIPE OF THE DAY becomes
  // TONIGHT'S RECIPE) or midnight, +2 min, floored at 15 min; iOS treats
  // this as the earliest refresh, never a promise — the flip itself is
  // computed from the ET clock on every render
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York",
    hour: "numeric", minute: "numeric", second: "numeric", hour12: false }).formatToParts(new Date());
  const part = t => parseInt((p.find(x => x.type === t) || {}).value || "0", 10);
  const secs = (part("hour") % 24) * 3600 + part("minute") * 60 + part("second");
  const FLIP = 17 * 3600;
  const until = (secs < FLIP ? FLIP - secs : 86400 - secs) + 120;
  w.refreshAfterDate = new Date(Date.now() + Math.max(until * 1000, 15 * 60000));
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else if ((config.family || "") === "systemSmall") await widget.presentSmall();
else await widget.presentMedium();
Script.complete();
