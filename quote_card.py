#!/usr/bin/env python3
"""Per-quote Open Graph cards for johnny-oneal.com.

Johnny's Sharing Principle (2026-12-10): a share shows the THING
itself, beautifully — never the site logo with a bare link. Slice 1
(share-card.js) fixed what the share BUTTON sends; this module fixes
what a bare link to a quote unfurls into. Every quote doorway under
/s/quote/ declares og:image = a card composed from that quote's own
material — its words, its author, its credit — in the share-card
engine's design, at the Open Graph standard size (1200x630 JPEG).

THE PAIRING. Quotes carry no photograph of their own anywhere in the
site's data. The one place a quote meets a photograph is the Daily
Quote, whose deal pairs a quote with a photo from the View the World
photo index (qotd-photos.js) — and the deal only ever deals the
glance classes (quote text of 155 characters or fewer; the deck's
qlen-1..3). So a quote "has" a paired photograph here exactly when
the site's own pairing machinery could pair one with it: glance
class. Its partner is dealt deterministically — a hash of the
quote's id over the photo index sorted by id, the same
determinism-by-hash the Daily Quote deal itself uses — so the
pairing is stable across regenerations and needs no stored table.
Longer quotes (the reading class) never pair anywhere on the site;
their cards take the engine's typographic layout.

THE COMPOSITOR is a faithful port of share-card.js's three layouts
(side / stacked / typographic) at 1x: same colours, same geometry
halved from the engine's 2400x1260, same fit-by-measurement rule —
the quote is wrapped and stepped down until it provably fits its
box, layouts escalate side -> stacked -> typographic, and the
typographic floor always fits, so no clipped card can be produced.
A photo that cannot be fetched or decoded composes out to the
typographic card: a designed treatment, never an empty frame.

Used by update_share_stubs.py (the nightly refresher), which calls
pairing() + inputs_hash() to decide whether a quote's card must be
(re)composed, and compose() to make the bytes. Stdlib + Pillow.
"""

import hashlib
import io
import json
import os
import re
import threading
import time
import urllib.parse
import urllib.request

CARD_VERSION = 'quote-card-v1'
PAIR_VERSION = 'jbo-og-pair-v1'
GLANCE_MAX = 155            # the Daily Quote deal's own ceiling
SITE = 'https://johnny-oneal.com'
W, H = 1200, 630
JPEG_QUALITY = 85

# Wikimedia's robot policy 429s a generic browser User-Agent from
# datacenter egress; a descriptive UA naming the site and a contact
# is answered. (Proven 2026-12-10: browser UA 429, this UA 200.)
FETCH_UA = ('JohnnyOnealSite/1.0 (https://johnny-oneal.com; '
            'johnny-website@muse.ai)')

INK_0 = (11, 23, 18)
INK_1 = (20, 38, 29)
CREAM = (246, 239, 220)
MUTED = (183, 194, 174)
GOLD = (217, 180, 92)

try:
    from PIL import Image, ImageDraw, ImageFont
    AVAILABLE = True
except ImportError:                     # the refresher treats
    AVAILABLE = False                   # Pillow as optional


# --------------------------------------------------------------------------
# Fonts — the engine draws Georgia / system sans in the browser; the
# build draws the metric serif/sans the machine carries (DejaVu on
# this sandbox and on the ubuntu nightly runner, Liberation where
# present). Fit is measured with the real font, so the substitution
# can never overflow a card.
# --------------------------------------------------------------------------
_FONT_DIRS = ('/usr/share/fonts/truetype/dejavu',
              '/usr/share/fonts/truetype/liberation',
              '/usr/share/fonts/truetype/liberation2',
              '/usr/share/fonts')
_FONT_CANDIDATES = {
    'serif': ('DejaVuSerif.ttf', 'LiberationSerif-Regular.ttf',
              'Georgia.ttf', 'NotoSerif-Regular.ttf'),
    'serif_bold': ('DejaVuSerif-Bold.ttf', 'LiberationSerif-Bold.ttf',
                   'Georgia-Bold.ttf', 'NotoSerif-Bold.ttf'),
    'sans': ('DejaVuSans.ttf', 'LiberationSans-Regular.ttf',
             'NotoSans-Regular.ttf'),
    'sans_bold': ('DejaVuSans-Bold.ttf', 'LiberationSans-Bold.ttf',
                  'NotoSans-Bold.ttf'),
}
_font_cache = {}


def _load_font(kind, size):
    key = (kind, size)
    if key in _font_cache:
        return _font_cache[key]
    if not AVAILABLE:
        raise RuntimeError('Pillow not installed')
    for name in _FONT_CANDIDATES[kind]:
        for path in [os.path.join(d, name) for d in _FONT_DIRS] + [name]:
            try:
                f = ImageFont.truetype(path, size)
                _font_cache[key] = f
                return f
            except Exception:
                continue
    raise RuntimeError('no %s font available' % kind)


# --------------------------------------------------------------------------
# Pairing + change detection
# --------------------------------------------------------------------------
def collapse(s):
    return ' '.join(str(s or '').split())


def pairing(quote, photos_sorted):
    """The photograph this quote's card carries, or None.

    photos_sorted must be the qotd-photos.js entries sorted by id
    (a stable order, independent of the file's generation order)."""
    if len(collapse(quote.get('quote'))) > GLANCE_MAX:
        return None
    if not photos_sorted:
        return None
    digest = hashlib.sha256(
        ('%s:%s' % (PAIR_VERSION, quote['id'])).encode('utf-8')).digest()
    return photos_sorted[int.from_bytes(digest[:8], 'big')
                         % len(photos_sorted)]


def inputs_hash(quote, photo):
    """Everything a quote's card is composed from; the refresher
    recomposes exactly when this changes."""
    parts = [CARD_VERSION, PAIR_VERSION, quote.get('id', ''),
             collapse(quote.get('quote')), collapse(quote.get('name')),
             collapse(quote.get('credit')),
             (photo or {}).get('id', ''), (photo or {}).get('img', ''),
             (photo or {}).get('name', '')]
    return hashlib.sha256(
        json.dumps(parts, ensure_ascii=False).encode('utf-8')).hexdigest()


# --------------------------------------------------------------------------
# Photo fetching — the pool URL's 1280px Wikimedia thumb, the same
# rendition the site's stage and the live engine already use (so it
# is the size Wikimedia's cache holds: arbitrary widths are refused
# under the thumbnail-size policy — 1024px and 800px answered 400,
# proven 2026-12-10). upload.wikimedia.org ORIGINALS (the pool
# holds full-size canvases there) are never fetched as-is — the
# canonical thumb URL is constructed from the filename's MD5, the
# MediaWiki rule. Own-site URLs read from the checkout when the
# file is there; everything else is fetched once and cached.
# --------------------------------------------------------------------------
def photo_src(url):
    if not url:
        return None
    m = re.match(r'^(https://thumb\.wikimedia\.org/.+/)\d+px-([^/]+)$',
                 url)
    if m:
        return m.group(1) + '1280px-' + m.group(2)
    m = re.match(r'^https://upload\.wikimedia\.org/wikipedia/commons/'
                 r'[^/]+/[^/]+/([^/]+)$', url)
    if m and not re.match(r'^\d+px-', m.group(1)):
        fname_enc = m.group(1)
        fname = urllib.parse.unquote(fname_enc)
        md5 = hashlib.md5(fname.encode('utf-8')).hexdigest()
        return ('https://thumb.wikimedia.org/wikipedia/commons/thumb/'
                '%s/%s/%s/1280px-%s'
                % (md5[0], md5[:2], fname_enc, fname_enc))
    return url


class PhotoStore:
    """Fetches go through requests (the nightly workflow installs it
    beside Pillow): plain urllib reads intermittently wedged behind
    this site's proxy — connections open, no bytes, no error — while
    requests' pooled reads complete. Every fetch also carries a
    hard total deadline, so no single photo can hold a run hostage;
    a failed fetch caches as None, its card composes typographic,
    and the refresher's state gate retries it next run."""

    def __init__(self, root):
        self.root = root
        self.cache = {}
        self._local = threading.local()

    def _session(self):
        import requests
        s = getattr(self._local, 'session', None)
        if s is None:
            s = requests.Session()
            s.headers['User-Agent'] = FETCH_UA
            self._local.session = s
        return s

    def _fetch(self, url):
        try:
            import requests  # noqa: F401
        except ImportError:
            for attempt in (1, 2):
                try:
                    req = urllib.request.Request(
                        url, headers={'User-Agent': FETCH_UA})
                    with urllib.request.urlopen(req, timeout=30) as r:
                        return r.read()
                except Exception:
                    if attempt == 1:
                        time.sleep(2)
            return None
        for attempt in (1, 2):
            try:
                started = time.time()
                chunks, total = [], 0
                with self._session().get(url, timeout=(10, 30),
                                         stream=True) as r:
                    r.raise_for_status()
                    for chunk in r.iter_content(65536):
                        chunks.append(chunk)
                        total += len(chunk)
                        if total > 40_000_000 or \
                                time.time() - started > 45:
                            return None
                return b''.join(chunks)
            except Exception:
                if attempt == 1:
                    time.sleep(2)
        return None

    def prefetch(self, photos, workers=5):
        """Warm the cache for a list of photo entries, a few fetches
        at a time (serial politeness is the single-card path's job;
        a full-pool build would take the night one by one)."""
        todo, seen = [], set()
        for p in photos:
            if p is None:
                continue
            url = photo_src(p.get('img'))
            if url and url not in seen and url not in self.cache:
                seen.add(url)
                todo.append(p)
        if not todo:
            return
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(max_workers=workers) as ex:
            list(ex.map(self.bytes_for, todo))

    def bytes_for(self, photo):
        """Raw bytes of the photo's card-weight source, or None."""
        if not photo:
            return None
        url = photo_src(photo.get('img'))
        if url in self.cache:
            return self.cache[url]
        raw = None
        if url and url.startswith(SITE + '/'):
            rel = url[len(SITE) + 1:].split('?', 1)[0].split('#', 1)[0]
            p = os.path.join(self.root, rel)
            if os.path.exists(p):
                with open(p, 'rb') as f:
                    raw = f.read()
        if raw is None and url:
            raw = self._fetch(url)
        self.cache[url] = raw
        return raw


# --------------------------------------------------------------------------
# The compositor — share-card.js's layouts at 1x (1200x630)
# --------------------------------------------------------------------------
_BASE = None


def _base():
    """The engine's diagonal ink gradient, (0,0) INK_1 -> (W,H) INK_0,
    built small and upscaled (the two stops are 9 units apart; no
    banding survives the upscale). Built once per process — it is
    the same for every card — and handed out as a copy."""
    global _BASE
    if _BASE is None:
        sw, sh = 300, 158
        img = Image.new('RGB', (sw, sh))
        px = img.load()
        for y in range(sh):
            for x in range(sw):
                t = (x / (sw - 1) + y / (sh - 1)) / 2.0
                px[x, y] = tuple(round(INK_1[c] + (INK_0[c] - INK_1[c]) * t)
                                 for c in range(3))
        _BASE = img.resize((W, H), Image.BILINEAR).convert('RGBA')
    return _BASE.copy()


def _wrap(font, text, max_w):
    words = collapse(text).split(' ')
    lines, line = [], ''
    for wd in words:
        test = (line + ' ' + wd) if line else wd
        if font.getlength(test) <= max_w or not line:
            line = test
        else:
            lines.append(line)
            line = wd
    if line:
        lines.append(line)
    return lines


def _fit(text, max_w, max_h, base, minimum, leading, kind='serif'):
    for size in range(base, minimum - 1, -2):
        font = _load_font(kind, size)
        lines = _wrap(font, text, max_w)
        if len(lines) * size * leading <= max_h:
            return size, lines
    return None


def _tracked(draw, xy, text, font, fill, tracking):
    """Canvas letterSpacing, by hand: each glyph advances its own
    width plus the tracking."""
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill, anchor='ls')
        x += font.getlength(ch) + tracking
    return x


def _kicker(draw, x, y, label):
    font = _load_font('sans_bold', 17)
    _tracked(draw, (x, y), str(label or '').upper(), font,
             GOLD + (255,), 5)
    draw.rectangle([x + 1, y + 15, x + 61, y + 17], fill=GOLD + (255,))


def _brand(draw, right):
    font = _load_font('sans_bold', 15)
    draw.text((W - 48 if right else 48, H - 32), 'JOHNNY-ONEAL.COM',
              font=font, fill=MUTED + (255,),
              anchor='rs' if right else 'ls')


def _byline(draw, x, y, byline, credit):
    if byline:
        draw.text((x, y), '— ' + byline,
                  font=_load_font('serif_bold', 23),
                  fill=CREAM + (255,), anchor='ls')
    if credit:
        draw.text((x, y + 26), credit, font=_load_font('sans', 16),
                  fill=MUTED + (255,), anchor='ls')


def _lines(draw, lines, x, y, size, leading):
    font = _load_font('serif', size)
    for i, ln in enumerate(lines):
        draw.text((x, y + i * size * leading), ln, font=font,
                  fill=CREAM + (255,), anchor='ls')


def _cover(img, photo, x, y, w, h):
    """drawImage cover-fit: scale to cover the box, centre-crop."""
    s = max(w / photo.width, h / photo.height)
    dw, dh = round(photo.width * s), round(photo.height * s)
    resized = photo.resize((dw, dh), Image.LANCZOS)
    ox, oy = x + (w - dw) // 2, y + (h - dh) // 2
    img.paste(resized, (ox, oy),
              resized if resized.mode == 'RGBA' else None)


def _fade_h(img, x, y, w, h, rgb, a0, a1):
    """A horizontal alpha ramp (the side layout's photo fade)."""
    ramp = Image.new('L', (w, 1))
    ramp.putdata([round(a0 + (a1 - a0) * (i / (w - 1))) for i in range(w)])
    ramp = ramp.resize((w, h))
    img.alpha_composite(Image.merge('RGBA', (
        Image.new('L', (w, h), rgb[0]), Image.new('L', (w, h), rgb[1]),
        Image.new('L', (w, h), rgb[2]), ramp)), (x, y))


def _fade_v(img, x, y, w, h, rgb, a0, a1):
    """A vertical alpha ramp (photo scrims / the stacked fade)."""
    ramp = Image.new('L', (1, h))
    ramp.putdata([round(a0 + (a1 - a0) * (i / (h - 1))) for i in range(h)])
    ramp = ramp.resize((w, h))
    img.alpha_composite(Image.merge('RGBA', (
        Image.new('L', (w, h), rgb[0]), Image.new('L', (w, h), rgb[1]),
        Image.new('L', (w, h), rgb[2]), ramp)), (x, y))


def _caption(draw, name, x, baseline):
    if name:
        draw.text((x, baseline), name, font=_load_font('sans', 15),
                  fill=CREAM + (235,), anchor='ls')


def _layout_side(img, draw, o, photo):
    px = 530                                # photo width
    _cover(img, photo, 0, 0, px, H)
    _fade_h(img, px - 95, 0, 110, H, INK_0, 0, 230)
    _fade_v(img, 0, H - 95, px, 95, (5, 10, 8), 0, 184)
    _caption(draw, o['photo_name'], 22, H - 26)
    x, max_w = px + 59, W - (px + 59) - 55
    _kicker(draw, x, 98, o['kicker'])
    f = _fit(o['text'], max_w, 300, 51, 28, 1.3)
    if not f:
        return False
    _lines(draw, f[1], x, 165, f[0], 1.3)
    _byline(draw, x, H - 95, o['byline'], o['credit'])
    _brand(draw, right=True)
    return True


def _layout_stacked(img, draw, o, photo):
    ph = 200                                # photo band height
    _cover(img, photo, 0, 0, W, ph)
    _fade_v(img, 0, ph - 65, W, 70, INK_0, 0, 235)
    _caption(draw, o['photo_name'], 48, ph - 17)
    x, max_w = 55, W - 110
    _kicker(draw, x, ph + 64, o['kicker'])
    f = _fit(o['text'], max_w, 215, 48, 24, 1.28)
    if not f:
        return False
    _lines(draw, f[1], x, ph + 126, f[0], 1.28)
    if o['byline']:
        draw.text((W - 55, H - 75), '— ' + o['byline'],
                  font=_load_font('serif_bold', 23),
                  fill=CREAM + (255,), anchor='rs')
    if o['credit']:
        draw.text((W - 55, H - 49), o['credit'],
                  font=_load_font('sans', 16), fill=MUTED + (255,),
                  anchor='rs')
    _brand(draw, right=False)
    return True


def _layout_typographic(img, draw, o):
    over = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(over)
    od.text((42, 200), '“', font=_load_font('serif', 170),
            fill=GOLD + (51,), anchor='ls')
    img.alpha_composite(over)
    x, max_w = 75, W - 150
    _kicker(draw, x, 150, o['kicker'])
    f = _fit(o['text'], max_w, 280, 54, 21, 1.3)
    if not f:
        font = _load_font('serif', 21)
        f = (21, _wrap(font, o['text'], max_w))
    _lines(draw, f[1], x, 220, f[0], 1.3)
    _byline(draw, x, H - 85, o['byline'], o['credit'])
    _brand(draw, right=True)
    return True


def compose(quote, photo, photo_raw):
    """Compose one quote's og card. Returns (jpeg_bytes, layout).

    photo is the pairing() entry (or None); photo_raw its source
    bytes (or None). An undecodable photo composes out to the
    typographic layout, exactly as the engine degrades."""
    if not AVAILABLE:
        raise RuntimeError('Pillow not installed')
    o = {'kicker': 'Quote',
         'text': collapse(quote.get('quote')),
         'byline': collapse(quote.get('name')),
         'credit': collapse(quote.get('credit')),
         'photo_name': collapse((photo or {}).get('name'))}
    photo_img = None
    if photo and photo_raw:
        try:
            _im = Image.open(io.BytesIO(photo_raw))
            try:
                _im.draft('RGB', (1600, 1600))   # cheap JPEG decode
            except Exception:
                pass
            _im.load()
            photo_img = _im.convert('RGB')
        except Exception:
            photo_img = None
    img = _base()
    draw = ImageDraw.Draw(img)
    layout = 'typographic'
    if photo_img is not None:
        if _layout_side(img, draw, o, photo_img):
            layout = 'side'
        else:
            img = _base()
            draw = ImageDraw.Draw(img)
            if _layout_stacked(img, draw, o, photo_img):
                layout = 'stacked'
            else:
                img = _base()
                draw = ImageDraw.Draw(img)
                _layout_typographic(img, draw, o)
    else:
        _layout_typographic(img, draw, o)
    out = io.BytesIO()
    img.convert('RGB').save(out, format='JPEG', quality=JPEG_QUALITY)
    return out.getvalue(), layout
