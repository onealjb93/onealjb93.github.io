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
(function () {
  'use strict';

  var script = document.currentScript;
  var API = (script && script.getAttribute('data-api')) || '';
  var PROVIDERS = (script && script.getAttribute('data-providers')) || '';
  var styleDone = false;

  // Google's official "G", copied byte-for-byte from Google's own
  // current button asset (developers.google.com's Sign in with
  // Google sample SVG): the same four paths, with the viewBox
  // cropped to the G's own 20×20 box exactly as the asset draws
  // it. Never redrawn, never recolored (branding guidelines).
  var GOOGLE_G_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 10 20 20" ' +
    'aria-hidden="true" focusable="false">' +
    '<path d="M29.6 20.2273C29.6 19.5182 29.5364 18.8364 29.4182 18.1818H20V22.05H25.3818C25.15 23.3 24.4455 24.3591 23.3864 25.0682V27.5773H26.6182C28.5091 25.8364 29.6 23.2727 29.6 20.2273Z" fill="#4285F4"/>' +
    '<path d="M20 30C22.7 30 24.9636 29.1045 26.6181 27.5773L23.3863 25.0682C22.4909 25.6682 21.3454 26.0227 20 26.0227C17.3954 26.0227 15.1909 24.2636 14.4045 21.9H11.0636V24.4909C12.7091 27.7591 16.0909 30 20 30Z" fill="#34A853"/>' +
    '<path d="M14.4045 21.9C14.2045 21.3 14.0909 20.6591 14.0909 20C14.0909 19.3409 14.2045 18.7 14.4045 18.1V15.5091H11.0636C10.3864 16.8591 10 18.3864 10 20C10 21.6136 10.3864 23.1409 11.0636 24.4909L14.4045 21.9Z" fill="#FBBC04"/>' +
    '<path d="M20 13.9773C21.4681 13.9773 22.7863 14.4818 23.8227 15.4727L26.6909 12.6045C24.9591 10.9909 22.6954 10 20 10C16.0909 10 12.7091 12.2409 11.0636 15.5091L14.4045 18.1C15.1909 15.7364 17.3954 13.9773 20 13.9773Z" fill="#E94235"/>' +
    '</svg>';

  function injectStyle() {
    if (styleDone) return;
    styleDone = true;
    var css =
      '.jbo-comments{font:inherit;color:var(--text-color,#e8e4da)}' +
      '.jbo-comments .jc-bar{display:flex;align-items:center;gap:.6rem;' +
      'flex-wrap:wrap;margin:0 0 .8rem}' +
      '.jbo-comments .jc-who{display:flex;align-items:center;gap:.5rem;' +
      'color:var(--subtext-color,#9a958a);font-size:.88rem}' +
      '.jbo-comments .jc-who img{width:26px;height:26px;border-radius:50%}' +
      '.jbo-comments button{font:inherit;cursor:pointer;border-radius:999px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(60,58,50,.35));' +
      'color:var(--text-color,#e8e4da);padding:.42rem .9rem}' +
      '.jbo-comments button:hover{border-color:var(--link-color,#7db4e8)}' +
      '.jbo-comments .jc-signin{display:flex;gap:.5rem;flex-wrap:wrap}' +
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
      '.jbo-comments textarea{width:100%;box-sizing:border-box;min-height:64px;' +
      'font:inherit;padding:.55rem .7rem;border-radius:12px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(60,58,50,.35));' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-comments .jc-postrow{display:flex;justify-content:flex-end;' +
      'margin-top:.5rem}' +
      // Google's official button presentation (branding
      // guidelines): the site's dark theme takes the Dark variant,
      // light-mode the Light variant. Web padding: 12px before the
      // G, 10px after it, 12px after the text; 40px pill.
      '.jbo-comments .jc-google{display:inline-flex;align-items:center;' +
      'height:40px;padding:0 12px;border-radius:999px;' +
      'background:#131314;border:1px solid #8E918F;color:#E3E3E3;' +
      'font-family:"Google Sans",Roboto,Arial,sans-serif;' +
      'font-size:14px;font-weight:500;line-height:20px}' +
      '.jbo-comments .jc-google svg{width:20px;height:20px;' +
      'flex:none;margin-right:10px}' +
      '.jbo-comments .jc-google:hover{box-shadow:0 1px 3px ' +
      'rgba(0,0,0,.4)}' +
      'body.light-mode .jbo-comments .jc-google,' +
      'html.light-mode .jbo-comments .jc-google{' +
      'background:#FFFFFF;border-color:#747775;color:#1F1F1F}';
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

  function Widget(root) {
    this.root = root;
    this.api = root.getAttribute('data-api') || API;
    this.thread = root.getAttribute('data-thread') || '';
    this.user = null;
    this._refreshing = false;
    this.render();
    var self = this;
    // Settle the sign-in state before the bar paints: a returning
    // token is traded first, then /me decides what the bar shows —
    // a signed-in visitor never sees the signed-out bar flash.
    var ret = takeAuthToken();
    if (ret) {
      this.exchange(ret).then(
        function () { self.refresh(); },
        function () { self.refresh(); });
    } else {
      this.refresh();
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
    window.addEventListener('message', function (ev) {
      if (ev.origin !== new URL(self.api).origin) return;
      if (!ev.data || ev.data.type !== 'jbo-comments-auth') return;
      if (ev.data.exchange) {
        self.exchange(ev.data.exchange)
          .then(function () { self.refresh(); });
      } else {
        self.refresh();
      }
    });
    // A sign-in finished somewhere this tab never heard about (a
    // popup whose message was lost, a return in another tab) is
    // picked up when the tab comes back to the front.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && !self.user) {
        self.refresh();
      }
    });
    window.addEventListener('focus', function () {
      if (!self.user) self.refresh();
    });
  }

  Widget.prototype.call = function (path, opts) {
    opts = opts || {};
    opts.credentials = 'include';
    opts.headers = opts.headers || {};
    if (opts.body) {
      opts.headers['Content-Type'] = 'application/json';
      opts.headers['X-Comments-Request'] = '1';
    }
    return fetch(this.api + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; })
        .then(function (body) { return { status: r.status, body: body }; });
    });
  };

  Widget.prototype.exchange = function (token) {
    return this.call('/auth/exchange', {
      method: 'POST',
      body: JSON.stringify({ token: token }),
    }).then(function (res) { return res.status === 200; })
      .catch(function () { return false; });
  };

  Widget.prototype.refresh = function () {
    if (this._refreshing) return;
    this._refreshing = true;
    var self = this;
    this.call('/me').then(function (res) {
      self.user = res.body.user || null;
    }).catch(function () { /* keep the state we already have */ })
      .then(function () {
        self._refreshing = false;
        self.renderBar();
        self.loadComments();
      });
  };

  Widget.prototype.loadComments = function () {
    var self = this;
    if (!this.thread) return;
    this.call('/comments?thread=' + encodeURIComponent(this.thread))
      .then(function (res) {
        self.renderList(res.body.comments || []);
      }).catch(function () { /* keep what is on screen */ });
  };

  Widget.prototype.render = function () {
    injectStyle();
    this.root.textContent = '';
    this.bar = el('div', 'jc-bar');
    this.list = el('ul', 'jc-list');
    this.note = el('p', 'jc-note');
    this.note.hidden = true;
    this.compose = el('div', 'jc-compose');
    this.root.appendChild(this.bar);
    this.root.appendChild(this.list);
    this.root.appendChild(this.note);
    this.root.appendChild(this.compose);
    // The bar stays unpainted until the first refresh settles:
    // /me (after any return-token exchange) is what decides
    // whether it shows the sign-in buttons or the signed-in bar.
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
    return 'jbo-draft:' + this.thread;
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
  // in or not. Signed out, Post keeps the words and starts the
  // sign-in instead — the draft above is what carries them over.
  Widget.prototype.composeBox = function (signInProvider) {
    var self = this;
    var box = el('div');
    var ta = document.createElement('textarea');
    ta.maxLength = 2000;
    ta.placeholder = 'Join the conversation…';
    ta.setAttribute('aria-label', 'Write a comment');
    ta.addEventListener('input', function () { self.saveDraft(ta); });
    this.restoreDraft(ta);
    var row = el('div', 'jc-postrow');
    var post = el('button', null, 'Post');
    post.type = 'button';
    post.addEventListener('click', function () {
      if (self.user) { self.post(ta); return; }
      self.saveDraft(ta);
      if (signInProvider) self.signIn(signInProvider);
    });
    row.appendChild(post);
    box.appendChild(ta);
    box.appendChild(row);
    return box;
  };

  Widget.prototype.renderBar = function () {
    var self = this;
    this.bar.textContent = '';
    this.compose.textContent = '';
    if (this.user) {
      var who = el('span', 'jc-who');
      if (this.user.avatar) {
        var img = document.createElement('img');
        img.src = this.user.avatar;
        img.alt = '';
        who.appendChild(img);
      }
      who.appendChild(el('span', null,
        'Signed in as ' + this.user.name));
      var out = el('button', null, 'Sign out');
      out.type = 'button';
      out.addEventListener('click', function () {
        self.call('/auth/signout', { method: 'POST', body: '{}' })
          .then(function () { self.user = null; self.refresh(); });
      });
      this.bar.appendChild(who);
      this.bar.appendChild(out);
      this.compose.appendChild(this.composeBox(null));
    } else {
      var sign = el('div', 'jc-signin');
      var providers = PROVIDERS
        ? PROVIDERS.split(',').map(function (p) { return p.trim(); })
        : ['google', 'x'];
      if (providers.indexOf('google') !== -1) {
        // The official button: Google's G (a fixed asset string,
        // not visitor text) + the approved wording.
        var g = el('button', 'jc-google');
        g.type = 'button';
        g.innerHTML = GOOGLE_G_SVG;
        g.appendChild(el('span', null, 'Continue with Google'));
        g.addEventListener('click', function () { self.signIn('google'); });
        sign.appendChild(g);
      }
      if (providers.indexOf('x') !== -1) {
        var x = el('button', null, 'Continue with X');
        x.type = 'button';
        x.addEventListener('click', function () { self.signIn('x'); });
        sign.appendChild(x);
      }
      this.bar.appendChild(sign);
      this.compose.appendChild(
        this.composeBox(providers[0] || 'google'));
    }
  };

  Widget.prototype.signIn = function (provider) {
    // Whatever is in the box rides through the round trip.
    var ta = this.compose.querySelector('textarea');
    if (ta) this.saveDraft(ta);
    var ret = encodeURIComponent(window.location.href);
    var start = this.api + '/auth/' + provider;
    // Touch browsers take the whole tab through the redirect flow:
    // there the "popup" is a separate tab whose opener message
    // never reaches this page (Firefox iOS, 2026-12-03). The
    // redirect return lands back on this page with the return
    // token in the fragment, which the constructor trades in.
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
      // Popups blocked: take the whole tab through the redirect flow
      // instead — the Worker sends the visitor back to this page.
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
  };

  Widget.prototype.post = function (ta) {
    var self = this;
    var text = ta.value.trim();
    if (!text) return;
    this.note.hidden = true;
    this.call('/comments', {
      method: 'POST',
      body: JSON.stringify({ thread: this.thread, body: text }),
    }).then(function (res) {
      if (res.status === 201) {
        ta.value = '';
        self.clearDraft();
        self.loadComments();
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

  Widget.prototype.renderList = function (comments) {
    this.list.textContent = '';
    var self = this;
    comments.forEach(function (c) {
      var li = el('li', 'jc-item');
      if (c.avatar) {
        var img = document.createElement('img');
        img.src = c.avatar;
        img.alt = '';
        li.appendChild(img);
      }
      var main = el('div');
      var head = el('div');
      head.appendChild(el('span', 'jc-name', c.name));
      head.appendChild(el('span', 'jc-when', when(c.created_at)));
      main.appendChild(head);
      main.appendChild(el('div', 'jc-body', c.body));
      li.appendChild(main);
      self.list.appendChild(li);
    });
  };

  function boot() {
    document.querySelectorAll('.jbo-comments').forEach(function (root) {
      if (!root.__jboWidget) root.__jboWidget = new Widget(root);
    });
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
