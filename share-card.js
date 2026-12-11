/* share-card.js — The Sharing Principle (Johnny's ruling, 2026-12-10):
   a share sends THE THING, composed beautifully — never the site logo
   with a bare link. One compositor renders a share card as an image
   from the thing's own material (its real photo + its words) at a
   fixed size, identical on desktop and mobile because it is composed
   on a canvas, never screenshotted from layout.

   Size: 1200x630 CSS px (1.91:1), rendered at 2x = 2400x1260, JPEG.
   1.91:1 is the one shape every chat and social surface shows whole —
   iMessage and WhatsApp inline, X and Facebook link cards, and the
   Open Graph standard — so the shared file reads perfectly wherever
   it lands, and doubles as the link's picture.

   window.jboShareCard({
     kicker:   'Daily Quote',              // small-caps label
     text:     'the quote',                // the thing's words
     byline:   'Steve Jobs',               // who said / made it
     credit:   'Stanford address, 2005',   // optional, quiet line
     photoUrl: 'https://…',                // optional, the thing's photo
     photoName:'Venus flytrap sea anemone',// optional caption on photo
     url:      'https://johnny-oneal.com/s/quote/….html',
     title:    'Daily Quote — Steve Jobs', // share-sheet title
     fileName: 'daily-quote-jobs-….jpg'
   }) -> Promise<'shared'|'saved'|'link'>

   Text fit is by measurement, never hope: the quote is wrapped and
   stepped down through fixed sizes until it provably fits its box;
   layouts escalate side -> stacked -> typographic, and the final
   layout fits any text the pools hold. No clipped or overflowing
   card can ship. A photo that cannot be drawn (load failure, taint)
   degrades to the typographic card — a designed treatment, never an
   empty frame. */
(function () {
    'use strict';
    if (window.jboShareCard) return;

    var W = 2400, H = 1260;
    var INK_0 = '#0b1712', INK_1 = '#14261d';
    var CREAM = '#f6efdc', MUTED = '#b7c2ae', GOLD = '#d9b45c';
    var SERIF = 'Georgia, "Times New Roman", Times, serif';
    var SANS = '-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

    /* Wikimedia thumbs: ask for the width the card needs (the pool
       URLs name the 3840px thumb; the same image at 1280px is the
       card's weight and loads fast enough to compose on a tap). */
    function photoSrc(url) {
        if (!url) return null;
        var m = String(url).match(/^(https:\/\/thumb\.wikimedia\.org\/.+\/)\d+px-([^\/]+)$/);
        if (m) return m[1] + '1280px-' + m[2];
        return String(url);
    }

    function loadPhoto(url) {
        return new Promise(function (resolve) {
            if (!url) { resolve(null); return; }
            var done = false;
            var img = new Image();
            /* A slow photo host must never stall the share: past
               six seconds the card composes without the photo. */
            var timer = setTimeout(function () {
                if (!done) { done = true; resolve(null); }
            }, 6000);
            img.crossOrigin = 'anonymous';
            img.onload = function () {
                if (!done) { done = true; clearTimeout(timer); resolve(img); }
            };
            img.onerror = function () {
                if (!done) { done = true; clearTimeout(timer); resolve(null); }
            };
            img.src = photoSrc(url);
        });
    }

    function wrap(ctx, text, maxW) {
        var words = String(text).replace(/\s+/g, ' ').trim().split(' ');
        var lines = [], line = '';
        for (var i = 0; i < words.length; i++) {
            var test = line ? line + ' ' + words[i] : words[i];
            if (ctx.measureText(test).width <= maxW || !line) line = test;
            else { lines.push(line); line = words[i]; }
        }
        if (line) lines.push(line);
        return lines;
    }

    /* Step the font down until the wrapped text provably fits the box. */
    function fit(ctx, text, maxW, maxH, base, min, leading) {
        for (var size = base; size >= min; size -= 4) {
            ctx.font = size + 'px ' + SERIF;
            var lines = wrap(ctx, text, maxW);
            if (lines.length * size * leading <= maxH) {
                return { size: size, lines: lines, leading: leading };
            }
        }
        return null;
    }

    function drawPhotoCover(ctx, img, x, y, w, h) {
        var s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        ctx.restore();
    }

    function base(ctx) {
        var g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, INK_1); g.addColorStop(1, INK_0);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    function brand(ctx, right) {
        ctx.font = '600 30px ' + SANS;
        ctx.fillStyle = MUTED;
        ctx.textAlign = right ? 'right' : 'left';
        ctx.fillText('JOHNNY-ONEAL.COM', right ? W - 96 : 96, H - 64);
        ctx.textAlign = 'left';
    }

    function kickerAndRule(ctx, x, y, label) {
        ctx.font = '600 34px ' + SANS;
        ctx.fillStyle = GOLD;
        try { ctx.letterSpacing = '10px'; } catch (e) {}
        ctx.fillText(String(label || '').toUpperCase(), x, y);
        try { ctx.letterSpacing = '0px'; } catch (e) {}
        ctx.fillStyle = GOLD;
        ctx.fillRect(x + 2, y + 30, 120, 4);
    }

    function bylineBlock(ctx, x, y, byline, credit) {
        if (byline) {
            ctx.font = '700 46px ' + SERIF;
            ctx.fillStyle = CREAM;
            ctx.fillText('— ' + byline, x, y);
        }
        if (credit) {
            ctx.font = '32px ' + SANS;
            ctx.fillStyle = MUTED;
            ctx.fillText(credit, x, y + 52);
        }
    }

    function drawLines(ctx, lines, x, y, size, leading) {
        ctx.font = size + 'px ' + SERIF;
        ctx.fillStyle = CREAM;
        for (var i = 0; i < lines.length; i++) {
            ctx.fillText(lines[i], x, y + i * size * leading);
        }
    }

    function photoCaption(ctx, name, x, y, w) {
        if (!name) return;
        var grd = ctx.createLinearGradient(0, H - 190, 0, H);
        grd.addColorStop(0, 'rgba(5,10,8,0)');
        grd.addColorStop(1, 'rgba(5,10,8,0.72)');
        ctx.fillStyle = grd; ctx.fillRect(x, H - 190, w, 190);
        ctx.font = '30px ' + SANS;
        ctx.fillStyle = 'rgba(246,239,220,0.92)';
        ctx.fillText(name, x + 44, H - 52);
    }

    /* Layouts return true when the text fit. */
    function layoutSide(ctx, o, img) {
        var px = 1060;                       // photo width
        drawPhotoCover(ctx, img, 0, 0, px, H);
        var fade = ctx.createLinearGradient(px - 190, 0, px + 30, 0);
        fade.addColorStop(0, 'rgba(11,23,18,0)');
        fade.addColorStop(1, 'rgba(11,23,18,0.9)');
        ctx.fillStyle = fade; ctx.fillRect(px - 190, 0, 220, H);
        photoCaption(ctx, o.photoName, 0, 0, px);
        var x = px + 118, maxW = W - x - 110;
        kickerAndRule(ctx, x, 196, o.kicker);
        var f = fit(ctx, o.text, maxW, 600, 102, 56, 1.3);
        if (!f) return false;
        drawLines(ctx, f.lines, x, 330, f.size, f.leading);
        bylineBlock(ctx, x, H - 190, o.byline, o.credit);
        brand(ctx, true);
        return true;
    }

    function layoutStacked(ctx, o, img) {
        var ph = 400;
        drawPhotoCover(ctx, img, 0, 0, W, ph);
        var fade = ctx.createLinearGradient(0, ph - 130, 0, ph + 10);
        fade.addColorStop(0, 'rgba(11,23,18,0)');
        fade.addColorStop(1, 'rgba(11,23,18,0.92)');
        ctx.fillStyle = fade; ctx.fillRect(0, ph - 130, W, 140);
        if (o.photoName) {
            ctx.font = '30px ' + SANS;
            ctx.fillStyle = 'rgba(246,239,220,0.92)';
            ctx.fillText(o.photoName, 96, ph - 34);
        }
        var x = 110, maxW = W - 220;
        kickerAndRule(ctx, x, ph + 128, o.kicker);
        var f = fit(ctx, o.text, maxW, 430, 96, 48, 1.28);
        if (!f) return false;
        drawLines(ctx, f.lines, x, ph + 252, f.size, f.leading);
        ctx.textAlign = 'right';
        ctx.font = '700 46px ' + SERIF; ctx.fillStyle = CREAM;
        if (o.byline) ctx.fillText('— ' + o.byline, W - 110, H - 150);
        if (o.credit) {
            ctx.font = '32px ' + SANS; ctx.fillStyle = MUTED;
            ctx.fillText(o.credit, W - 110, H - 98);
        }
        ctx.textAlign = 'left';
        brand(ctx, false);
        return true;
    }

    function layoutTypographic(ctx, o) {
        ctx.font = '340px ' + SERIF;
        ctx.fillStyle = 'rgba(217,180,92,0.20)';
        ctx.fillText('“', 84, 400);
        var x = 150, maxW = W - 300;
        kickerAndRule(ctx, x, 300, o.kicker);
        var f = fit(ctx, o.text, maxW, 560, 108, 42, 1.3) ||
                { size: 42, lines: wrap(ctx, o.text, maxW), leading: 1.3 };
        drawLines(ctx, f.lines, x, 440, f.size, f.leading);
        bylineBlock(ctx, x, H - 170, o.byline, o.credit);
        brand(ctx, true);
        return true;
    }

    function compose(o, img) {
        var cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        var ctx = cv.getContext('2d');
        base(ctx);
        if (img) {
            if (!layoutSide(ctx, o, img)) { base(ctx); if (!layoutStacked(ctx, o, img)) { base(ctx); layoutTypographic(ctx, o); } }
        } else {
            layoutTypographic(ctx, o);
        }
        return cv;
    }

    function toast(msg) {
        var t = document.getElementById('jboShareCardToast');
        if (!t) {
            t = document.createElement('div');
            t.id = 'jboShareCardToast';
            t.setAttribute('role', 'status');
            t.style.cssText = 'position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));' +
                'transform:translateX(-50%) translateY(6px);background:#14261d;color:#f6efdc;' +
                'border:1px solid rgba(246,239,220,.25);border-radius:999px;padding:9px 18px;' +
                'font:500 14px ' + SANS + ';box-shadow:0 10px 30px rgba(0,0,0,.35);opacity:0;' +
                'pointer-events:none;transition:opacity .25s ease,transform .25s ease;z-index:6000;';
            document.body.appendChild(t);
        }
        t.textContent = msg;
        t.style.opacity = '1'; t.style.transform = 'translateX(-50%) translateY(0)';
        clearTimeout(t._h);
        t._h = setTimeout(function () {
            t.style.opacity = '0'; t.style.transform = 'translateX(-50%) translateY(6px)';
        }, 2200);
    }

    function copyLink(url) {
        function legacy() {
            var ta = document.createElement('textarea');
            ta.value = url; ta.setAttribute('readonly', '');
            ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            try { document.execCommand('copy'); } catch (e) {}
            document.body.removeChild(ta);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(url).catch(legacy);
        }
        legacy(); return Promise.resolve();
    }

    function download(file) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        document.body.appendChild(a); a.click();
        setTimeout(function () {
            URL.revokeObjectURL(a.href); a.remove();
        }, 4000);
    }

    function toBlob(cv) {
        return new Promise(function (resolve, reject) {
            try {
                cv.toBlob(function (b) {
                    if (b) resolve(b); else reject(new Error('empty blob'));
                }, 'image/jpeg', 0.92);
            } catch (e) { reject(e); }
        });
    }

    window.jboShareCard = function (o) {
        o = o || {};
        var fileName = o.fileName || 'share-card.jpg';
        return loadPhoto(o.photoUrl).then(function (img) {
            var cv = compose(o, img);
            return toBlob(cv).catch(function () {
                /* A tainted photo (no CORS grant) must never ship a
                   broken export: recompose without it. */
                return toBlob(compose(o, null));
            });
        }).then(function (blob) {
            var file = new File([blob], fileName, { type: 'image/jpeg' });
            /* The file ALONE, with its title — never a url beside it.
               A url in the same payload unfurls into a second,
               competing link bubble next to the card (Johnny's
               recording, 2026-12-10: the Daily Quote share arrived
               as the card PLUS a giant logo link preview, because
               the stub's og:image was the logo and the platform
               rendered the url as its own attachment). The card
               carries the site's mark in its corner; the way back
               is the thing's own link, whose stub now unfurls into
               this same card (per-quote og:image, quote_card.py).
               The url still travels on the paths that share a LINK:
               the desktop save + copy below, and the fallback. */
            var data = { files: [file], title: o.title || o.kicker || '' };
            if (navigator.canShare && navigator.canShare(data) && navigator.share) {
                return navigator.share(data).then(function () { return 'shared'; },
                    function (err) {
                        if (err && err.name === 'AbortError') return 'shared';
                        throw err;
                    });
            }
            /* Desktop path: the image itself, saved; the link, copied. */
            download(file);
            return copyLink(o.url || '').then(function () {
                toast('Image saved — link copied');
                return 'saved';
            });
        }).catch(function () {
            /* Last resort, the old behaviour — a link is better than
               a dead button. */
            if (navigator.share && o.url) {
                return navigator.share({ title: o.title || '', url: o.url })
                    .then(function () { return 'link'; }, function () { return 'link'; });
            }
            return copyLink(o.url || '').then(function () {
                toast('Link copied'); return 'link';
            });
        });
    };
})();
