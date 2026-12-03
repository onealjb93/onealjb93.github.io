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
(function () {
  'use strict';

  var script = document.currentScript;
  var API = (script && script.getAttribute('data-api')) || '';
  var PROVIDERS = (script && script.getAttribute('data-providers')) || '';
  var styleDone = false;

  var HELD_NOTICE = 'Your first post is held for a quick review — ' +
    'it appears once approved.';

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
      '.jbo-comments .jc-held{opacity:.75}' +
      '.jbo-comments .jc-heldtag{color:var(--link-color,#7db4e8);' +
      'font-size:.78rem;margin-left:.45rem}' +
      '.jbo-comments .jc-note{color:var(--subtext-color,#9a958a);' +
      'font-size:.85rem;margin:.5rem 0}' +
      '.jbo-comments .jc-compose{margin-top:.8rem}' +
      '.jbo-comments textarea{width:100%;box-sizing:border-box;min-height:64px;' +
      'font:inherit;padding:.55rem .7rem;border-radius:12px;' +
      'border:1px solid var(--border-color,rgba(140,135,120,.4));' +
      'background:var(--glass-bg,rgba(60,58,50,.35));' +
      'color:var(--text-color,#e8e4da)}' +
      '.jbo-comments .jc-postrow{display:flex;justify-content:flex-end;' +
      'margin-top:.5rem}';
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

  function Widget(root) {
    this.root = root;
    this.api = root.getAttribute('data-api') || API;
    this.thread = root.getAttribute('data-thread') || '';
    this.user = null;
    this.render();
    this.refresh();
    var self = this;
    new MutationObserver(function () {
      var t = root.getAttribute('data-thread') || '';
      if (t !== self.thread) { self.thread = t; self.loadComments(); }
    }).observe(root, { attributes: true, attributeFilter: ['data-thread'] });
    window.addEventListener('message', function (ev) {
      if (ev.origin !== new URL(self.api).origin) return;
      if (ev.data && ev.data.type === 'jbo-comments-auth') self.refresh();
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

  Widget.prototype.refresh = function () {
    var self = this;
    this.call('/me').then(function (res) {
      self.user = res.body.user || null;
      self.renderBar();
      self.loadComments();
    }).catch(function () { self.renderBar(); });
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
    this.renderBar();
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
      var ta = document.createElement('textarea');
      ta.maxLength = 2000;
      ta.placeholder = 'Join the conversation…';
      ta.setAttribute('aria-label', 'Write a comment');
      var row = el('div', 'jc-postrow');
      var post = el('button', null, 'Post');
      post.type = 'button';
      post.addEventListener('click', function () {
        self.post(ta);
      });
      row.appendChild(post);
      this.compose.appendChild(ta);
      this.compose.appendChild(row);
    } else {
      var sign = el('div', 'jc-signin');
      var providers = PROVIDERS
        ? PROVIDERS.split(',').map(function (p) { return p.trim(); })
        : ['google', 'x'];
      if (providers.indexOf('google') !== -1) {
        var g = el('button', null, 'Continue with Google');
        g.type = 'button';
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
      this.bar.appendChild(el('span', 'jc-who',
        'Sign in to join the conversation.'));
    }
  };

  Widget.prototype.signIn = function (provider) {
    var url = this.api + '/auth/' + provider + '?flow=popup&return=' +
      encodeURIComponent(window.location.href);
    var pop = window.open(url, 'jbo-comments-signin',
      'width=480,height=640');
    if (!pop) {
      // Popups blocked: take the whole tab through the redirect flow
      // instead — the Worker sends the visitor back to this page.
      window.location.assign(this.api + '/auth/' + provider +
        '?flow=redirect&return=' +
        encodeURIComponent(window.location.href));
    }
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
        if (res.body.held) {
          self.note.textContent = HELD_NOTICE;
          self.note.hidden = false;
        }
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
      var li = el('li', 'jc-item' + (c.held ? ' jc-held' : ''));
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
      if (c.held) head.appendChild(el('span', 'jc-heldtag', 'Held for review'));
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
