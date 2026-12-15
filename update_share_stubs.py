#!/usr/bin/env python3
"""Nightly share-stub refresher for johnny-oneal.com.

Johnny's standing rule (2026-11-18): "If I ever change a photo, the links
must automatically pull the new photo, not the old one." The per-item share
doorways under /s/ (built once by share-stubs/work/generate.py) freeze the
photo references that were current on build day. This script re-derives
every doorway's og:title / og:description / og:image — and the three photo
page-cards — from the CURRENT sources of truth in the repo checkout:

    recipes.html        recipe titles + photos (data URIs, or the
                        images/ files the page references since the
                        2026-11-21 photo extraction)
    the recipe inbox's  approved pipeline recipes (their own slugs,
    /approved list     titles and cover thumbs) — the safety net
                        for the doorways the build itself mints
    sustainability.html example names, hooks and photos
    media.html          book titles, authors, ratings
    random.html         the POOLS data (photo entries + stage URLs)
    quotes-data.js      quote texts and authors
    qotd-photos.js      the Daily Quote's photo index (the pairing
                        pool for the quote cards below)
    engineering-data.js engineering entry names, overviews and photos
    websites-data.js    website names, overviews and preview images
    scifi-data.js       sci-fi entry names, overviews and photos
    finance-chart-data.json the 19 stocks' names and weekly bars

...and rewrites ONLY what changed:

    * a stub whose derived meta differs from the file on disk;
    * s/img/recipe-<id>.jpg when the recipe's embedded photo bytes differ
      (compared by SHA-256; the photo is stored byte-for-byte, never
      re-encoded — exactly as generate.py extracted it);
    * og-recipes.jpg / og-sustainability.jpg / og-random.jpg, re-cropped
      to 1200x630 ONLY when their source photo changed (source identity =
      SHA-256 of the source bytes, kept in share-refresh-state.json).

Derivations are a faithful port of share-stubs/work/generate.py — the two
generators must agree byte-for-byte, and this script's idempotence test
(a clean run changes zero files) is what keeps them honest.

Book covers point at Goodreads' own og:image (Johnny: use the cover
Goodreads itself shows; pointed at, never re-hosted). Re-fetching 121
Goodreads pages every night would be rude and slow, so existing covers
are re-checked ONLY on Mondays (UTC weekday gate inside this script);
other nights a book's cover is carried over from its existing stub. A
brand-new book with no stub yet gets one fetch on any night — that is
creating, not re-checking. A failed fetch never loses a cover: the
previous value (or, for a new book, the JBO logo) is kept.

Quote doorways (s/quote/<id>.html) carry the quote's own composed
card — s/img/quote-<id>.jpg, made by quote_card.py in the share-card
engine's design from the quote's words, author and credit, plus the
photograph the pairing deals it where the quote has one (the glance
classes the Daily Quote deal itself pairs; longer quotes take the
typographic layout). og:title is the quote's own words and
og:description its attribution, so a bare link to a quote unfurls
into the quote itself — never the JBO logo, which was every quote
stub's og:image until 2026-12-10 (Johnny's Sharing Principle). A
card is recomposed only when its inputs change (the input hash is
kept in share-refresh-state.json under "quote_cards"); a photo that
cannot be fetched composes out to the typographic card for that run
and is retried the next, never an empty frame and never a doorway
pointed at a file that does not exist. If Pillow is unavailable,
existing cards keep serving and new quotes fall back to the logo
until a Pillow run composes them.

Engineering doorways (s/engineering/<id>.html) carry the entry's own
photo, derived exactly like the other photo pools (the entry's img run
through the stage-URL rule). Websites and Sci-Fi doorways
(s/websites/<id>.html, s/scifi/<id>.html) carry their entries' own
names, overviews and images the same way, derived from
websites-data.js and scifi-data.js — the two lazy pools the first
version of this refresher missed. The retired Math pool's doorways and
diagram PNGs (s/math/, s/img/math/) are no longer derived: they stay
in the tree as orphans, logged by the orphan pass, never deleted —
the same treatment the sea doorways got when Sea became Animals.

Finance doorways (s/finance/<TICKER>.html) carry that stock's own
chart snapshot — og-finance-<TICKER>.jpg, rendered nightly by
fetch_chart_data.py from the same weekly data the chart draws —
and land on the finance page with the chart showing that stock.

House rules:
    * Idempotent and quiet: an unchanged repo -> zero file changes,
      exit 0, a short summary in the log.
    * Never deletes: a stub whose item vanished from its source is
      listed in the run log and left in place (deletion is a human
      decision). New items get new stubs automatically.
    * Atomic writes (temp file + os.replace); a crash mid-run cannot
      leave a half-written stub or JPG.
    * Stdlib only, except Pillow for the three page-card crops. If
      Pillow is missing, stubs still refresh and the cards are skipped
      with a warning.

Exit status: 0 on any handled run (including per-item problems, which
are logged); 1 only when a required source file is missing/unreadable.
"""

import argparse
import base64
import hashlib
import html
import io
import json
import os
import re
import struct
import sys
import time
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser

try:
    import quote_card
except Exception:               # Pillow missing or module broken:
    quote_card = None           # quote cards degrade, never the run

SITE = 'https://johnny-oneal.com'
STATE_NAME = 'share-refresh-state.json'
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
      'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36')

# Fallback image for any item with NO content image of its own — Johnny's
# ruling (2026-11-18): his JBO logo, never a page card.
LOGO = SITE + '/JBO%20Logo.%20green%20background.png'
LOGO_ALT = "Johnny O'Neal logo"

# The stub template is byte-identical to generate.py's — do not fork it.
STUB = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<meta name="robots" content="noindex">
<meta name="description" content="{desc}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Johnny O'Neal">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{stub_url}">
<meta property="og:image" content="{img}">{img_alt}{img_dims}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{img}">
<meta http-equiv="refresh" content="0; url={target}">
<script>location.replace({target_js});</script>
</head>
<body>
<p><a href="{target}">Continue to Johnny O'Neal \u2014 {title}</a></p>
</body>
</html>
"""


def esc(s):
    return html.escape(s, quote=True)


def sha256(raw):
    return hashlib.sha256(raw).hexdigest()


# --------------------------------------------------------------------------
# A tiny tolerant DOM on the stdlib HTMLParser (the nightly runner has no
# lxml; generate.py used lxml, so this mirrors the queries it made).
# --------------------------------------------------------------------------
VOID_TAGS = {
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
    'meta', 'param', 'source', 'track', 'wbr',
}


class El:
    __slots__ = ('tag', 'attrs', 'children', 'parent')

    def __init__(self, tag, attrs, parent):
        self.tag = tag
        self.attrs = attrs
        self.children = []          # list of El | str, in document order
        self.parent = parent

    def get(self, name, default=None):
        return self.attrs.get(name, default)


class _DomBuilder(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = El('#root', {}, None)
        self.stack = [self.root]

    def _append(self, node):
        cur = self.stack[-1]
        if isinstance(node, str) and cur.children \
                and isinstance(cur.children[-1], str):
            cur.children[-1] += node       # keep text runs whole
        else:
            cur.children.append(node)

    def handle_starttag(self, tag, attrs):
        el = El(tag, dict(attrs), self.stack[-1])
        self._append(el)
        if tag not in VOID_TAGS:
            self.stack.append(el)

    def handle_startendtag(self, tag, attrs):
        self._append(El(tag, dict(attrs), self.stack[-1]))

    def handle_endtag(self, tag):
        # Pop to the nearest matching open element; ignore stray closers.
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        if data:
            self._append(data)


def parse_html(text):
    b = _DomBuilder()
    b.feed(text)
    b.close()
    return b.root


def iter_desc(el):
    for child in el.children:
        if isinstance(child, El):
            yield child
            yield from iter_desc(child)


def has_class(el, name):
    return name in (el.attrs.get('class') or '').split()


def by_class(root, name):
    return [e for e in iter_desc(root) if has_class(e, name)]


def by_id(root, idval):
    for e in iter_desc(root):
        if e.attrs.get('id') == idval:
            return e
    return None


def text_of(el, skip_class=None):
    """lxml text_content(), whitespace-collapsed the way generate.py did."""
    parts = []

    def walk(node):
        for child in node.children:
            if isinstance(child, str):
                parts.append(child)
            elif skip_class and has_class(child, skip_class):
                continue
            else:
                walk(child)
    walk(el)
    return ' '.join(''.join(parts).split())


def leading_text(el):
    """lxml .text — the text node before the first child element."""
    if el.children and isinstance(el.children[0], str):
        return el.children[0]
    return ''


def tail_text(parent, el):
    """lxml .tail — the text run immediately after el inside its parent."""
    kids = parent.children
    for i, child in enumerate(kids):
        if child is el:
            if i + 1 < len(kids) and isinstance(kids[i + 1], str):
                return kids[i + 1]
            return ''
    return ''


# --------------------------------------------------------------------------
# Derivations ported from generate.py (must agree byte-for-byte)
# --------------------------------------------------------------------------
def stage_url(url):
    """Byte-faithful port of random.html's stageUrl(): the URL the stage
    actually serves for an entry (1280px Wikimedia rendition)."""
    if not url or '://thumb.wikimedia.org/' not in url:
        return url
    m = re.search(r'(\d+)px-([^/]+)$', url)
    if not m or int(m.group(1)) <= 1280:
        return url
    return url[:m.start()] + '1280px-' + m.group(2)


def trim_words(s, limit=200):
    if len(s) <= limit:
        return s, False
    cut = s[:limit].rsplit(' ', 1)[0].rstrip(' ,;:')
    return cut + '\u2026', True


def jpeg_size(raw):
    """(width, height) from JPEG SOF markers — the photo's native size."""
    i = 2  # skip SOI
    while i < len(raw) - 9:
        if raw[i] != 0xFF:
            i += 1
            continue
        marker = raw[i + 1]
        if marker in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack('>HH', raw[i + 5:i + 9])
            return w, h
        if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD9:
            i += 2
            continue
        seglen = struct.unpack('>H', raw[i + 2:i + 4])[0]
        i += 2 + seglen
    return None


def render_stub(rel_path, title, desc, img, target, img_wh=None):
    stub_url = SITE + '/s/' + rel_path.replace(os.sep, '/')
    img_alt = ('\n<meta property="og:image:alt" content="%s">' % LOGO_ALT
               if img == LOGO else '')
    img_dims = ''
    if img_wh:
        img_dims = ('\n<meta property="og:image:width" content="%d">'
                    '\n<meta property="og:image:height" content="%d">'
                    % img_wh)
    return STUB.format(
        title=esc(title), desc=esc(desc), img=esc(img), img_alt=img_alt,
        img_dims=img_dims, stub_url=esc(stub_url), target=esc(target),
        target_js=json.dumps(target))


# --------------------------------------------------------------------------
# File helpers — atomic, write-only-if-different
# --------------------------------------------------------------------------
def read_bytes(path):
    with open(path, 'rb') as f:
        return f.read()


def write_if_changed(path, raw, changes, label):
    """Write raw to path atomically iff it differs. Returns True if wrote."""
    if os.path.exists(path) and read_bytes(path) == raw:
        return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp-refresh'
    with open(tmp, 'wb') as f:
        f.write(raw)
    os.replace(tmp, path)
    changes.append(label)
    return True


def existing_stub_image(path):
    """The og:image a stub currently declares (its cover cache)."""
    if not os.path.exists(path):
        return None
    m = re.search(r'property="og:image"\s+content="([^"]*)"',
                  read_bytes(path).decode('utf-8', 'replace'))
    return html.unescape(m.group(1)) if m else None


# --------------------------------------------------------------------------
# Network (stdlib urllib only, fetch_covers.py's manners)
# --------------------------------------------------------------------------
def fetch_url(url, timeout=30):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def fetch_goodreads_cover(grid):
    """The og:image of the book's own Goodreads page, or None.
    One retry after 4s, exactly as fetch_covers.py behaved."""
    url = 'https://www.goodreads.com/book/show/%s' % grid
    for attempt in (1, 2):
        try:
            body = fetch_url(url).decode('utf-8', 'replace')
            m = re.search(r'property="og:image"\s+content="([^"]+)"', body)
            if not m:
                m = re.search(r'content="([^"]+)"\s+property="og:image"',
                              body)
            if m:
                return m.group(1)
        except Exception:
            pass
        if attempt == 1:
            time.sleep(4)
    return None


# --------------------------------------------------------------------------
# The refresher
# --------------------------------------------------------------------------
class Refresher:
    def __init__(self, root, force_covers=False, cover_limit=0, log=print):
        self.root = root
        self.force_covers = force_covers
        self.cover_limit = cover_limit
        self.log = log
        self.changes = []        # labels of files written
        self.problems = []       # per-item problems (logged, non-fatal)
        self.class_failures = []  # derivation classes that wiped out
        self.derived_stubs = set()   # repo-relative stub paths derived
        self.counts = {}
        self._photo_store = None     # quote_card.PhotoStore, lazy
        self._quote_photo_failures = 0

    def path(self, *parts):
        return os.path.join(self.root, *parts)

    def read_source(self, name):
        p = self.path(name)
        if not os.path.exists(p):
            raise FileNotFoundError(name)
        return read_bytes(p).decode('utf-8')

    # ---- one stub ------------------------------------------------------
    def emit(self, kind, rel_path, title, desc, img, target, img_wh=None):
        body = render_stub(rel_path, title, desc, img, target, img_wh)
        self.derived_stubs.add('s/' + rel_path.replace(os.sep, '/'))
        self.counts[kind] = self.counts.get(kind, 0) + 1
        write_if_changed(self.path('s', rel_path),
                         body.encode('utf-8'), self.changes,
                         's/' + rel_path.replace(os.sep, '/'))

    def _step(self, name, fn, *args):
        """Run one derivation class, watching for a wipeout
        (2026-11-23 rule): three or more problems and not one
        stub derived means the class failed as a class — a
        source-format change, not three unlucky items. Recorded
        in class_failures; main() turns it into exit 1, so a
        whole class can no longer freeze behind a green run."""
        before_c = sum(self.counts.values())
        before_p = len(self.problems)
        out = fn(*args)
        if len(self.problems) - before_p >= 3 and \
                sum(self.counts.values()) == before_c:
            self.class_failures.append(name)
        return out

    def _photo_bytes(self, src):
        """A recipe photo's bytes, from wherever the page carries
        the photo: a base64 data URI (the page's original form) or
        the images/ file the src references (the form since the
        2026-11-21 extraction moved the photos out of the page and
        into standalone files beside it). Either way the bytes are
        the photo itself, stored byte-for-byte exactly as before."""
        if src.startswith('data:'):
            mime, b64 = src[5:].split(';base64,', 1)
            assert mime == 'image/jpeg', 'photo mime %s' % mime
            return base64.b64decode(b64)
        rel = src.split('?', 1)[0].split('#', 1)[0].lstrip('/')
        assert rel, 'photo has no src'
        raw = read_bytes(self.path(rel))
        assert raw[:2] == b'\xff\xd8', 'photo not a JPEG: %s' % src
        return raw

    # ---- recipes -------------------------------------------------------
    def derive_recipes(self, doc):
        """Returns {recipe_id: photo_bytes} for the page-card step."""
        photos = {}
        for w in by_class(doc, 'recipe-wrapper'):
            try:
                btn = by_class(w, 'recipe-share')
                rid = btn[0].get('data-share-recipe')
                title_el = by_class(w, 'recipe-card-title')[0]
                name = text_of(title_el, skip_class='standout-badge')
                photo = by_class(w, 'recipe-card-photo')
                src = photo[0].get('src') or ''
                raw = self._photo_bytes(src)
                photos[rid] = raw
                write_if_changed(self.path('s', 'img',
                                           'recipe-%s.jpg' % rid),
                                 raw, self.changes,
                                 's/img/recipe-%s.jpg' % rid)
                wh = jpeg_size(raw)
                self.emit('recipe', 'recipe/%s.html' % rid, name,
                          '%s \u2014 Johnny\u2019s Recipes' % name,
                          '%s/s/img/recipe-%s.jpg' % (SITE, rid),
                          '%s/recipes.html#%s' % (SITE, rid), img_wh=wh)
            except Exception as e:
                self.problems.append('recipe ?: %s' % e)
        return photos

    # ---- pipeline recipes (the safety net, 2026-12-14) -------------
    def derive_pipeline_recipes(self, doc):
        """Approved pipeline recipes get the same doorways as the
        built-in cards. The build itself mints each one at finish
        (the pipeline's share_card.ensure_and_stamp — the share
        card is part of the recipe build), so this derivation is
        the nightly safety net: it re-derives every approved
        record's doorway from the inbox's public /approved list
        and rewrites only what drifted, byte-for-byte the way the
        build minted it. Slug rule mirrors the build's: the
        record's own slug when it carries one, else the page's
        derived slug (lightningSlug, ported below), suffixed only
        when a built-in card or a different dish's doorway already
        holds the name."""
        payload = None
        last_err = None
        for _attempt in (1, 2, 3):
            try:
                payload = json.loads(fetch_url(
                    'https://recipe-inbox.johnbryantoneal.workers.dev'
                    '/approved').decode('utf-8'))
                break
            except Exception as e:
                last_err = e
                time.sleep(2)
        try:
            if payload is None:
                raise last_err
            records = payload.get('recipes') or []
        except Exception as e:
            self.problems.append('pipeline recipes: /approved '
                                 'unreadable (%s) — skipped' % e)
            return
        builtins = set()
        for b in by_class(doc, 'recipe-share'):
            rid = b.get('data-share-recipe')
            if rid:
                builtins.add(rid)
        claimed = {}
        for rec in records:
            try:
                title = (rec.get('title') or '').strip()
                if not title:
                    continue
                slug = self._pipeline_slug(rec, builtins, claimed)
                claimed[slug] = title
                cover = rec.get('cover') or {}
                if cover.get('kind') != 'photo':
                    self.problems.append(
                        'pipeline recipe %s: no photo cover — '
                        'no doorway minted' % title)
                    continue
                raw = self._pipeline_cover_bytes(cover)
                if raw is None:
                    self.problems.append(
                        'pipeline recipe %s: cover bytes '
                        'unreadable' % title)
                    continue
                if raw[:2] != b'\xff\xd8':
                    # The build stores JPEG bytes; a non-JPEG
                    # thumb is converted the same way it does.
                    try:
                        from PIL import Image
                        im = Image.open(io.BytesIO(raw))
                        buf = io.BytesIO()
                        im.convert('RGB').save(buf, 'JPEG',
                                               quality=92)
                        raw = buf.getvalue()
                    except Exception:
                        self.problems.append(
                            'pipeline recipe %s: cover is not a '
                            'JPEG and Pillow is unavailable' % title)
                        continue
                write_if_changed(self.path('s', 'img',
                                           'recipe-%s.jpg' % slug),
                                 raw, self.changes,
                                 's/img/recipe-%s.jpg' % slug)
                card = rec.get('card') or {}
                meta = (card.get('meta') or '').strip()
                tag = (card.get('tag') or '').strip()
                if meta:
                    desc = '%s \u2014 %s \u00b7 Johnny\u2019s Recipes' \
                        % (title, meta)
                elif tag:
                    desc = '%s \u2014 %s \u00b7 Johnny\u2019s Recipes' \
                        % (title, tag)
                else:
                    desc = '%s \u2014 Johnny\u2019s Recipes' % title
                self.emit('pipeline recipe', 'recipe/%s.html' % slug,
                          title, desc,
                          '%s/s/img/recipe-%s.jpg' % (SITE, slug),
                          '%s/recipes.html#%s' % (SITE, slug),
                          img_wh=jpeg_size(raw))
            except Exception as e:
                self.problems.append('pipeline recipe ?: %s' % e)

    def _pipeline_slug(self, rec, builtins, claimed):
        own = (rec.get('slug') or '').strip()
        title = (rec.get('title') or '').strip()
        if own and own not in builtins \
                and claimed.get(own) in (None, title):
            return own
        t = title.replace("'", '').replace('\u2019', '')
        words = [w for w in re.split(r'[^A-Za-z0-9]+', t) if w]
        base = ''.join(
            w.lower() if i == 0 else w[0].upper() + w[1:]
            for i, w in enumerate(words))[:48]
        if not base:
            base = 'recipe'
        if base[0].isdigit():
            base = 'recipe' + base[0].upper() + base[1:]
        candidate = base + 'Recipe'
        n = 2
        while True:
            taken = candidate in builtins \
                or claimed.get(candidate) not in (None, title)
            if not taken and candidate not in claimed:
                other = existing_stub_image(
                    self.path('s', 'recipe', candidate + '.html'))
                if other is not None:
                    stub = self.path('s', 'recipe',
                                     candidate + '.html')
                    try:
                        text = read_bytes(stub).decode(
                            'utf-8', 'replace')
                        m = re.search(
                            r'property="og:title" content="([^"]*)"',
                            text)
                        if m and html.unescape(m.group(1)) != title:
                            taken = True
                    except Exception:
                        pass
            if not taken:
                return candidate
            candidate = '%s%dRecipe' % (base, n)
            n += 1

    def _pipeline_cover_bytes(self, cover):
        thumb = cover.get('thumb') or ''
        if thumb.startswith('data:'):
            try:
                return base64.b64decode(thumb.split(',', 1)[1])
            except Exception:
                return None
        src = cover.get('src') or thumb
        if src.startswith('http'):
            try:
                return fetch_url(src)
            except Exception:
                return None
        return None

    # ---- sustainability examples --------------------------------------
    def derive_examples(self, doc):
        """Two markups, one derivation. The gallery markup (the
        2026-11-25 gallery-first conversion): each case is an
        <article class="story-case" id="<cid>"> that carries its own
        example-name and example-hook, and its photos live on the
        shelf card that opens the story — a
        <button class="gcard" data-story="<cid minus 'Card'>">.
        (The pre-gallery markup kept the name and hook on the chapter
        wrapper and the photos outside the card element; the wrapper
        lookup that derivation used finds no per-case toggle text in
        the gallery markup and failed every case.) The abundance
        markup (2026-12-10, the r3 cases) keeps example-name on an
        <article class="r3-case" id="<cid>"> but drops example-hook —
        the case's lead fact, the first <li> of its r3-facts list,
        is the share line — and carries its photos inside the case,
        in its r3-photo figure(s); no shelf cards remain. Either way:
        the name comes from example-name; the share line is
        example-hook where the case carries one, else its lead fact;
        the photo is the shelf card's where a shelf card exists,
        else the case's own r3-photo. A case can appear in two
        chapters (NEWater and Sundrop are told in Water Security as
        well as at home), and each telling carries its own share
        button — so each cid is derived once, from the canonical
        article the button names."""
        gcards = {}
        for g in by_class(doc, 'gcard'):
            stem = g.get('data-story')
            if stem and stem not in gcards:
                gcards[stem] = g
        done = set()
        for b in by_class(doc, 'example-share'):
            try:
                cid = b.get('data-share-card')
                if cid in done:
                    continue
                done.add(cid)
                card = by_id(doc, cid)
                name = text_of(by_class(card, 'example-name')[0])
                hooks = by_class(card, 'example-hook')
                if hooks:
                    hook = text_of(hooks[0])
                else:
                    facts = by_class(card, 'r3-facts')
                    lis = ([e for e in iter_desc(facts[0])
                            if e.tag == 'li'] if facts else [])
                    hook = text_of(lis[0])
                stem = cid[:-4] if cid.endswith('Card') else cid
                img = LOGO
                g = gcards.get(stem)
                if g is not None:
                    imgs = [e for e in iter_desc(g) if e.tag == 'img']
                else:
                    imgs = []
                    for fig in by_class(card, 'r3-photo'):
                        imgs.extend(e for e in iter_desc(fig)
                                    if e.tag == 'img')
                    if not imgs:
                        # A case with no photo figure presents its
                        # film's poster as its visual; carry that —
                        # unless the poster is a bare YouTube frame
                        # (a yt-<id>.jpg), which is the film's, not
                        # the case's.
                        for e in iter_desc(card):
                            if e.tag == 'img' and e.get('src') and \
                                    not re.search(r'(^|/)yt-[^/]+\.jpg$',
                                                  e.get('src')):
                                imgs = [e]
                                break
                if imgs:
                    # A before/after pair shares its "After:"
                    # frame — the result is the case's picture
                    # (the pre-gallery Loess special case, now
                    # the general rule); anything else takes
                    # the first photo.
                    pick = imgs[0]
                    for i in imgs:
                        if (i.get('alt') or '').startswith('After:'):
                            pick = i
                            break
                    img = pick.get('src')
                    if img and not img.startswith(
                            ('http://', 'https://', 'data:')):
                        # Local photos sit beside the page; a
                        # doorway's og:image must be the absolute URL.
                        img = '%s/%s' % (SITE, img.lstrip('/'))
                self.emit('example', 'example/%s.html' % cid, name, hook,
                          img, '%s/sustainability.html#%s' % (SITE, cid))
            except Exception as e:
                self.problems.append('example ?: %s' % e)

    # ---- books ---------------------------------------------------------
    def derive_books(self, doc, cover_check):
        rows = [r for r in by_class(doc, 'bk-row')
                if by_class(r, 'bk-share')]
        checked = 0
        found = 0
        for r in rows:
            try:
                grid = by_class(r, 'bk-share')[0].get('data-share-book')
                stub_rel = 'book/%s.html' % grid
                cached = existing_stub_image(self.path('s', stub_rel))
                main = by_class(r, 'bk-main')[0]
                link = next(c for c in main.children
                            if isinstance(c, El) and c.tag == 'a')
                title = text_of(link)
                author = re.sub(r'^[\s\u2013-]+', '',
                                tail_text(main, link) or '').strip()
                rating = r.get('data-rating')
                desc = ('Johnny\u2019s rating: %s/5' % rating
                        if rating else title)
                img = None
                if cover_check and (not self.cover_limit
                                    or checked < self.cover_limit):
                    checked += 1
                    img = fetch_goodreads_cover(grid)
                    if img:
                        found += 1
                    time.sleep(2.5)     # fetch_covers.py's pacing
                if not img:
                    if cached:
                        img = cached            # keep the known cover
                    elif not cover_check:
                        # New book, no stub yet: one creating fetch.
                        img = fetch_goodreads_cover(grid) or LOGO
                        time.sleep(2.5)
                    else:
                        img = LOGO
                self.emit('book', stub_rel,
                          '%s \u2013 %s' % (title, author) if author
                          else title,
                          desc, img,
                          '%s/media.html#book=%s' % (SITE, grid))
            except Exception as e:
                self.problems.append('book ?: %s' % e)
        if cover_check:
            self.log('covers: re-checked %d, fresh og:image on %d'
                     % (checked, found))

    # ---- quote og cards -------------------------------------------------
    def _quote_card_url(self, q, photos_sorted, state):
        """Ensure s/img/quote-<id>.jpg holds this quote's composed og
        card and return its URL — or None when no card can be ensured
        (the caller then falls back to the logo, so a doorway never
        points at a file that does not exist).

        Recomposition is hash-gated on the card's inputs (kept in the
        state file): an unchanged quote costs one hash and one stat.
        A paired photo that cannot be fetched composes out to the
        typographic card for this run and is NOT recorded, so the
        next run retries the photo."""
        rel = 'img/quote-%s.jpg' % q['id']
        dest = self.path('s', 'img', 'quote-%s.jpg' % q['id'])
        url = '%s/s/%s' % (SITE, rel)
        if quote_card is None:
            return url if os.path.exists(dest) else None
        photo = quote_card.pairing(q, photos_sorted)
        digest = quote_card.inputs_hash(q, photo)
        cards = state.setdefault('quote_cards', {})
        entry = cards.get(q['id'])
        if entry and entry.get('h') == digest and os.path.exists(dest):
            return url
        photo_raw = None
        photo_failed = False
        if photo is not None:
            if self._photo_store is None:
                self._photo_store = quote_card.PhotoStore(self.root)
            photo_raw = self._photo_store.bytes_for(photo)
            if photo_raw is None:
                photo_failed = True
                self._quote_photo_failures += 1
        raw, layout = quote_card.compose(q, photo, photo_raw)
        write_if_changed(dest, raw, self.changes, 's/' + rel)
        if not photo_failed:
            cards[q['id']] = {'h': digest, 'layout': layout}
        return url

    # ---- random pools, quotes, engineering, websites, sci-fi ---------
    def derive_random(self, random_src, quotes, eng_entries,
                      web_entries, scifi_entries, qotd_photos, state):
        i = random_src.find('var POOLS = ')
        blob = random_src[i + len('var POOLS = '):
                          random_src.find('\n', i)].rstrip().rstrip(';')
        pools = json.loads(blob)
        pool_prefix = {'creatures': 'sea', 'paintings': 'art',
                       'architecture': 'arch', 'space': 'space'}
        carina_url = None
        for pool_key, prefix in pool_prefix.items():
            for e in pools.get(pool_key, []):
                try:
                    desc = (e.get('overview') or e.get('sub')
                            or e.get('name') or '')
                    desc = ' '.join(desc.split())
                    self.emit('random',
                              'random/%s/%s.html' % (prefix, e['id']),
                              e['name'], desc, stage_url(e['img']),
                              '%s/random.html#share/%s/%s'
                              % (SITE, prefix, e['id']))
                    if pool_key == 'space' and e['id'] == 'carina':
                        carina_url = stage_url(e['img'])
                except Exception as ex:
                    self.problems.append('random %s: %s'
                                         % (e.get('id', '?'), ex))
        photos_sorted = sorted(qotd_photos, key=lambda e: e.get('id', ''))
        if quote_card is not None:
            # Warm the photo cache for exactly the cards this run
            # must (re)compose — the same hash gate _quote_card_url
            # applies — so the compose loop never waits on the wire.
            cards_state = state.get('quote_cards', {})
            need = []
            for q in quotes:
                photo = quote_card.pairing(q, photos_sorted)
                if photo is None:
                    continue
                entry = cards_state.get(q['id'])
                dest = self.path('s', 'img', 'quote-%s.jpg' % q['id'])
                if not (entry and entry.get('h') ==
                        quote_card.inputs_hash(q, photo)
                        and os.path.exists(dest)):
                    need.append(photo)
            if need:
                if self._photo_store is None:
                    self._photo_store = quote_card.PhotoStore(self.root)
                self._photo_store.prefetch(need)
        for q in quotes:
            try:
                # The doorway unfurls into the quote itself: the
                # title carries the quote's own words, the
                # description its attribution, and the image is the
                # quote's own composed card (quote_card.py) — the
                # logo only when no card can be ensured.
                title, _ = trim_words(' '.join(q['quote'].split()))
                desc = '\u2014 %s' % ' '.join(q['name'].split())
                credit = ' '.join((q.get('credit') or '').split())
                if credit:
                    desc = '%s \u00b7 %s' % (desc, credit)
                img = self._quote_card_url(q, photos_sorted, state)
                if img:
                    self.emit('quote', 'quote/%s.html' % q['id'], title,
                              desc, img,
                              '%s/random.html#share/quotes/%s'
                              % (SITE, q['id']), img_wh=(1200, 630))
                else:
                    self.emit('quote', 'quote/%s.html' % q['id'], title,
                              desc, LOGO,
                              '%s/random.html#share/quotes/%s'
                              % (SITE, q['id']))
            except Exception as ex:
                self.problems.append('quote ?: %s' % ex)
        if self._quote_photo_failures:
            self.problems.append(
                'quote cards: %d paired photo(s) could not be fetched '
                '— those cards composed typographic this run and '
                'retry the photo next run' % self._quote_photo_failures)
        for e in eng_entries:
            try:
                desc = (e.get('overview') or e.get('sub')
                        or e.get('name') or '')
                desc = ' '.join(desc.split())
                self.emit('engineering',
                          'engineering/%s.html' % e['id'],
                          e['name'], desc, stage_url(e['img']),
                          '%s/random.html#share/engineering/%s'
                          % (SITE, e['id']))
            except Exception as ex:
                self.problems.append('engineering ?: %s' % ex)
        for e in web_entries:
            try:
                desc = (e.get('overview') or e.get('sub')
                        or e.get('name') or '')
                desc = ' '.join(desc.split())
                self.emit('websites',
                          'websites/%s.html' % e['id'],
                          e['name'], desc, stage_url(e['img']),
                          '%s/random.html#share/websites/%s'
                          % (SITE, e['id']))
            except Exception as ex:
                self.problems.append('websites ?: %s' % ex)
        for e in scifi_entries:
            try:
                desc = (e.get('overview') or e.get('sub')
                        or e.get('name') or '')
                desc = ' '.join(desc.split())
                self.emit('scifi',
                          'scifi/%s.html' % e['id'],
                          e['name'], desc, stage_url(e['img']),
                          '%s/random.html#share/scifi/%s'
                          % (SITE, e['id']))
            except Exception as ex:
                self.problems.append('scifi ?: %s' % ex)
        return carina_url

    # ---- finance stocks -------------------------------------------------
    _FIN_MONTHS = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                   'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')
    _FIN_BENCH = {'SPX', 'IXIC', 'GOLD', 'BTC'}

    def derive_finance(self):
        """One doorway per stock of Johnny's 19 (s/finance/<TICKER>.html).

        The doorway declares that stock's own nightly chart snapshot —
        og-finance-<TICKER>.jpg, rendered by fetch_chart_data.py from
        the same weekly data — and lands on the finance page with the
        chart showing that stock. The stock set is the page's own:
        every series in finance-chart-data.json that is neither a
        benchmark pick nor a Nasdaq-100-only entry. An unreadable
        chart file skips only this derivation (a logged problem); the
        other doorways are never held hostage to it.
        """
        try:
            chart = json.loads(self.read_source('finance-chart-data.json'))
        except Exception as e:
            self.problems.append('finance: chart data unreadable (%s) '
                                 '— finance doorways skipped' % e)
            return
        series = chart.get('series') or {}
        live_keys = []
        for key in sorted(series):
            entry = series[key] or {}
            if key in self._FIN_BENCH or entry.get('ndx') \
                    or not entry.get('bars'):
                continue
            try:
                name = entry['name']
                title = name if name == key else '%s (%s)' % (name, key)
                last = entry['bars'][-1]
                y, m, d = last[0].split('-')
                desc = ('%s \u2014 the weekly price chart with its '
                        '50-week and 200-week averages. Latest close '
                        '$%s, week ending %s %d, %s. Finance & Markets '
                        '\u2014 Johnny O\u2019Neal.'
                        % (title, format(last[4], ',.2f'),
                           self._FIN_MONTHS[int(m) - 1], int(d), y))
                self.emit('finance', 'finance/%s.html' % key, title, desc,
                          '%s/og-finance-%s.jpg' % (SITE, key),
                          '%s/finance.html#chart=%s:weekly' % (SITE, key),
                          img_wh=(1200, 630))
                # The chart share button may only send a visitor
                # to a doorway whose chart image truly exists —
                # a stub pointing at a missing image unfurls as a
                # broken card. The index names exactly those keys.
                if os.path.exists(self.path('og-finance-%s.jpg' % key)):
                    live_keys.append(key)
            except Exception as ex:
                self.problems.append('finance %s: %s' % (key, ex))
        write_if_changed(self.path('s', 'finance', 'index.json'),
                         (json.dumps({'keys': live_keys}, indent=1)
                          + '\n').encode('utf-8'),
                         self.changes, 's/finance/index.json')

    # ---- bitcoin indicator -------------------------------------------
    def derive_bitcoin(self):
        """One doorway per Bitcoin chart view, carrying today's
        reading — the score, its zone and the run's day count —
        over the indicator's own chart, rendered here from
        btc-state.json's score series (the same state file the
        page reads). The reading changes daily, so the doorway
        is re-derived nightly with the state; the share buttons
        on bitcoin.html and the homepage point here instead of
        at the page, whose generic card said nothing about the
        reading. If Pillow is unavailable the previous chart
        keeps serving and only the words refresh."""
        try:
            state = json.loads(self.read_source('btc-state.json'))
            score = state['score']
            value = float(score['value'])
            band = score['band']
            series = state.get('score_series') or []
            as_of = (state.get('as_of') or '')[:10]
        except Exception as e:
            self.problems.append('bitcoin: state unreadable (%s) '
                                 '\u2014 bitcoin doorways skipped' % e)
            return
        zone = {'buy': 'Buy zone', 'sell': 'Sell zone'}.get(
            band, 'Hold')
        day = 0
        if band in ('buy', 'sell'):
            lim = 7.79 if band == 'buy' else 92.91
            in_band = (lambda v: v <= lim) if band == 'buy' \
                else (lambda v: v >= lim)
            for _date, v in reversed(series):
                if in_band(float(v)):
                    day += 1
                else:
                    break
            if series and as_of > series[-1][0] and in_band(value):
                day += 1
        img_rel = 's/img/bitcoin-indicator.jpg'
        img_path = self.path('s', 'img', 'bitcoin-indicator.jpg')
        rendered = False
        try:
            from PIL import Image, ImageDraw
            W, H = 1200, 630
            im = Image.new('RGB', (W, H), (10, 14, 12))
            dr = ImageDraw.Draw(im, 'RGBA')
            top, bot = 46.0, H - 46.0
            def Y(v):
                return bot - (max(0.0, min(100.0, v)) / 100.0) \
                    * (bot - top)
            dr.rectangle([0, Y(7.79), W, bot], fill=(46, 160, 90, 70))
            dr.rectangle([0, top, W, Y(92.91)], fill=(200, 70, 60, 70))
            pts = series[-730:]
            if len(pts) >= 2:
                xy = [(int(i * (W - 40) / (len(pts) - 1)) + 20,
                       Y(float(v))) for i, (_d, v) in enumerate(pts)]
                dr.line(xy, fill=(240, 200, 90), width=3)
                dr.ellipse([xy[-1][0] - 7, xy[-1][1] - 7,
                            xy[-1][0] + 7, xy[-1][1] + 7],
                           fill=(255, 225, 130))
            buf = io.BytesIO()
            im.save(buf, 'JPEG', quality=88)
            write_if_changed(img_path, buf.getvalue(),
                             self.changes, img_rel)
            rendered = True
        except Exception as e:
            self.problems.append('bitcoin: chart render failed '
                                 '(%s) — previous chart kept' % e)
        if not rendered and not os.path.exists(img_path):
            self.problems.append('bitcoin: no chart image exists '
                                 '— doorways skipped')
            return
        if band in ('buy', 'sell') and day:
            title = ('Johnny\u2019s Bitcoin Indicator \u2014 %s, '
                     'day %d' % (zone, day))
            desc = ('The indicator reads %.2f right now. '
                    'The %s run reaches day %d. '
                    '(7.79 or lower is the buy zone; 92.91 or '
                    'higher is the sell zone.)'
                    % (value, zone.lower(), day))
        else:
            title = 'Johnny\u2019s Bitcoin Indicator \u2014 %s' % zone
            desc = ('The indicator reads %.2f right now \u2014 '
                    'neither the buy zone (7.79 or lower) nor '
                    'the sell zone (92.91 or higher).' % value)
        for view in ('powerlaw', 'cost', 'mayer', 'mvrv'):
            self.emit('bitcoin', 'bitcoin/%s.html' % view, title,
                      desc, '%s/%s' % (SITE, img_rel),
                      '%s/bitcoin.html#view=%s' % (SITE, view),
                      img_wh=(1200, 630))

    # ---- the three photo page-cards ------------------------------------
    def refresh_cards(self, recipe_photos, sust_doc, carina_url, state):
        try:
            from PIL import Image
        except ImportError:
            self.log('WARNING: Pillow not installed — page cards skipped '
                     '(stubs still refreshed).')
            return
        cards = state.setdefault('cards', {})

        def card(fname, raw):
            """Re-crop fname from source bytes raw iff the source changed
            (or the card is missing). raw=None means the source could not
            be obtained — keep the old card, say so."""
            if raw is None:
                self.log('card %s: source unavailable, kept as-is' % fname)
                return
            digest = sha256(raw)
            dest = self.path(fname)
            prev = cards.get(fname, {}).get('src_sha256')
            if prev == digest and os.path.exists(dest):
                return                      # source unchanged: no re-crop
            if prev is None and os.path.exists(dest):
                # First sight of this card: the shipped card WAS made from
                # the current source (og-cards build + Johnny's swaps), so
                # adopt it and record the source hash. No rewrite.
                cards[fname] = {'src_sha256': digest}
                self.log('card %s: adopted (source hash recorded)' % fname)
                return
            im = Image.open(io.BytesIO(raw)).convert('RGB')
            W, H = 1200, 630
            target = W / H
            w, h = im.size
            if w / h > target:
                nw = int(h * target)
                x = (w - nw) // 2
                im = im.crop((x, 0, x + nw, h))
            else:
                nh = int(w / target)
                y = (h - nh) // 2
                im = im.crop((0, y, w, y + nh))
            im = im.resize((W, H), Image.LANCZOS)
            tmp = dest + '.tmp-refresh'
            im.save(tmp, format='JPEG', quality=86)
            os.replace(tmp, dest)
            cards[fname] = {'src_sha256': digest}
            self.changes.append(fname)
            self.log('card %s: re-cropped (source photo changed)' % fname)

        # og-recipes.jpg follows the Peruvian Chicken photo (Johnny's pick
        # for the Cooking page card) wherever it appears in recipes.html.
        card('og-recipes.jpg', recipe_photos.get('peruvianRecipe'))
        # og-sustainability.jpg follows the Loess hero pair's "After" photo.
        loess_raw = None
        try:
            after = [i for i in iter_desc(sust_doc)
                     if i.tag == 'img'
                     and (i.get('alt') or '').startswith('After:')
                     and 'loess' in (i.get('alt') or '').lower()]
            if len(after) == 1:
                src = after[0].get('src')
                if src and src.startswith(('http://', 'https://')):
                    loess_raw = fetch_url(src)
                elif src:
                    # Gallery markup: the After photo is a local
                    # derivative beside the page, not a remote URL —
                    # read it from the checkout.
                    rel = src.split('?', 1)[0].split('#', 1)[0].lstrip('/')
                    loess_raw = read_bytes(self.path(rel))
        except Exception as e:
            self.log('loess source fetch failed: %s' % e)
        card('og-sustainability.jpg', loess_raw)
        # og-random.jpg follows the Cosmos pool's Cosmic Cliffs entry.
        cliffs_raw = None
        if carina_url:
            try:
                cliffs_raw = fetch_url(carina_url)
            except Exception as e:
                self.log('cosmic cliffs source fetch failed: %s' % e)
        card('og-random.jpg', cliffs_raw)

    # ---- orphans ---------------------------------------------------------
    def log_orphans(self):
        sroot = self.path('s')
        for dirpath, _dirs, files in os.walk(sroot):
            for fn in files:
                if not fn.endswith('.html'):
                    continue
                rel = os.path.relpath(os.path.join(dirpath, fn),
                                      self.root).replace(os.sep, '/')
                if rel not in self.derived_stubs:
                    self.log('orphaned stub left in place (item no '
                             'longer in its source): %s' % rel)

    # ---- main ------------------------------------------------------------
    def run(self):
        recipes_doc = parse_html(self.read_source('recipes.html'))
        sust_doc = parse_html(self.read_source('sustainability.html'))
        media_doc = parse_html(self.read_source('media.html'))
        random_src = self.read_source('random.html')
        qsrc = self.read_source('quotes-data.js')
        quotes = json.loads(qsrc[qsrc.index('['):qsrc.rindex(']') + 1])
        psrc = self.read_source('qotd-photos.js')
        qotd_photos = json.loads(psrc[psrc.index('['):
                                      psrc.rindex(']') + 1])
        esrc = self.read_source('engineering-data.js')
        eng_entries = json.loads(esrc[esrc.index('['):
                                      esrc.rindex(']') + 1])
        web_entries = []
        try:
            wsrc = self.read_source('websites-data.js')
            web_entries = json.loads(wsrc[wsrc.index('['):
                                          wsrc.rindex(']') + 1])
        except Exception as e:
            self.problems.append('websites: data unreadable (%s) '
                                 '\u2014 websites doorways skipped' % e)
        scifi_entries = []
        try:
            sfsrc = self.read_source('scifi-data.js')
            scifi_entries = json.loads(sfsrc[sfsrc.index('['):
                                             sfsrc.rindex(']') + 1])
        except Exception as e:
            self.problems.append('sci-fi: data unreadable (%s) '
                                 '\u2014 sci-fi doorways skipped' % e)

        state_path = self.path(STATE_NAME)
        state = {}
        if os.path.exists(state_path):
            try:
                state = json.loads(read_bytes(state_path)
                                   .decode('utf-8'))
            except Exception:
                # Never silent (2026-11-23): a corrupt state file
                # resets the cards' source-hash history, and the
                # adoption path in refresh_cards then trusts it.
                state = {}
                self.problems.append(
                    '%s unreadable — reset to {} (page cards '
                    're-adopt their current images)' % STATE_NAME)
        state_before = json.dumps(state, sort_keys=True)

        photos = self._step('recipes', self.derive_recipes, recipes_doc)
        self._step('pipeline recipes', self.derive_pipeline_recipes,
                   recipes_doc)
        self._step('examples', self.derive_examples, sust_doc)
        monday = datetime.now(timezone.utc).weekday() == 0
        cover_check = self.force_covers or monday
        self._step('books', self.derive_books, media_doc, cover_check)
        carina_url = self._step('random', self.derive_random,
                                random_src, quotes, eng_entries,
                                web_entries, scifi_entries,
                                qotd_photos, state)
        self._step('finance', self.derive_finance)
        self._step('bitcoin', self.derive_bitcoin)
        self.refresh_cards(photos, sust_doc, carina_url, state)
        self.log_orphans()

        if json.dumps(state, sort_keys=True) != state_before:
            write_if_changed(state_path,
                             (json.dumps(state, indent=1, sort_keys=True)
                              + '\n').encode('utf-8'),
                             self.changes, STATE_NAME)
        return state


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--root', default=os.path.dirname(
        os.path.abspath(__file__)),
        help='repo checkout root (default: the script\'s directory)')
    ap.add_argument('--force-cover-check', action='store_true',
                    help='re-check Goodreads covers tonight, Monday or not')
    ap.add_argument('--cover-limit', type=int, default=0,
                    help='cap the cover re-check at N books (testing)')
    args = ap.parse_args(argv)

    started = time.time()
    r = Refresher(args.root, force_covers=args.force_cover_check,
                  cover_limit=args.cover_limit)
    try:
        r.run()
    except FileNotFoundError as e:
        print('ERROR: required source file missing: %s' % e)
        return 1
    print('share-stub refresh: %s derived %s'
          % (sum(r.counts.values()),
             ', '.join('%s %d' % (k, r.counts[k])
                       for k in sorted(r.counts))))
    if r.changes:
        print('changed %d file(s):' % len(r.changes))
        for c in r.changes:
            print('  %s' % c)
    else:
        print('changed 0 files — everything already current')
    for p in r.problems:
        print('PROBLEM (skipped, non-fatal): %s' % p)
    print('elapsed %.1fs' % (time.time() - started))
    if r.class_failures:
        # A whole derivation class produced nothing (2026-11-23
        # rule): the refresh is partial in a way a per-item
        # problem list cannot express — fail the run so it can
        # never pass as green. (The workflow step is
        # continue-on-error, so other builders' commits still
        # land; this step simply shows red.)
        print('ERROR: derivation class(es) wiped out: %s'
              % ', '.join(r.class_failures))
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
