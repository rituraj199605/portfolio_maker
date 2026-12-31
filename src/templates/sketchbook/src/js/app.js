/* PORTFOLIO MAKER DIFF (vs parent js/app.js): startBook() reads window.__PM_PREVIEW
   = {route, skipIntro}. When set (editor preview / templates capture), it skips the
   first-visit intro and lands directly on the given route. Only change to this file. */
/* == Folio app boot (v2 — The Sketchbook) ==
   guard CONTENT -> validate -> meta -> build list-view DOM (for #/list + print)
   -> init UI -> build pages (images deferred) -> book.init -> insert/tabs/router
   -> request the first spreads' images -> intro (first visit) or land on the
   route instantly. Boot never waits on fonts or images. */
(function (Folio) {
  'use strict';

  var CONTENT_ERROR_FALLBACK = 'Content could not be loaded. Check content.js for a typo.';

  window.addEventListener('error', function (e) {
    if (e && e.filename && /content\.js$/i.test(e.filename)) {
      console.error('content.js has a syntax error near line ' + (e.lineno || '?') + ': ' + (e.message || ''));
    }
    document.documentElement.classList.remove('book-pending');
  });

  // ---- meta ----
  function applyMeta(content) {
    try {
      var site = content.site || {};
      var html = document.documentElement;
      if (site.lang) html.setAttribute('lang', site.lang);
      if (site.title) document.title = site.title;
      setMeta('description', site.description);
      if (site.favicon) setLink('icon', Folio.dom.safeUrl(site.favicon));
      if (site.ogImage) setMetaProp('og:image', Folio.dom.safeUrl(site.ogImage));
      if (site.title) setMetaProp('og:title', site.title);
      if (site.description) setMetaProp('og:description', site.description);
      setMetaProp('og:type', 'website');
      var theme = Folio.theme.effective();
      var tc = site.themeColor && site.themeColor[theme];
      if (tc) setMeta('theme-color', tc);
    } catch (e) { console.warn('applyMeta failed', e); }
  }
  function setMeta(name, val) { if (val == null) return; var m = document.querySelector('meta[name="' + name + '"]'); if (!m) { m = document.createElement('meta'); m.setAttribute('name', name); document.head.appendChild(m); } m.setAttribute('content', val); }
  function setMetaProp(prop, val) { if (val == null) return; var m = document.querySelector('meta[property="' + prop + '"]'); if (!m) { m = document.createElement('meta'); m.setAttribute('property', prop); document.head.appendChild(m); } m.setAttribute('content', val); }
  function setLink(rel, href) { if (!href) return; var l = document.querySelector('link[rel="' + rel + '"]'); if (!l) { l = document.createElement('link'); l.setAttribute('rel', rel); document.head.appendChild(l); } l.setAttribute('href', href); }

  // ---- header controls (static header in index.html) ----
  function initHeader(content) {
    var brand = document.querySelector('[data-js="brand"]');
    if (brand) brand.textContent = (content.person && content.person.name) || (content.site && content.site.title) || 'Portfolio';
    var plain = document.querySelector('[data-js="plain-link"]');
    if (plain) plain.textContent = (content.ui && content.ui.plainList) || 'Read as a plain page';
    var skipBook = document.querySelector('[data-js="skip-book"]');
    if (skipBook) skipBook.textContent = (content.ui && content.ui.skipToBook) || 'Skip to the book';
    var skipList = document.querySelector('[data-js="skip-list"]');
    if (skipList) skipList.textContent = (content.ui && content.ui.plainList) || 'Read as a plain page';

    var themeBtn = document.querySelector('[data-js="theme-toggle"]');
    Folio.theme.init(themeBtn);

    var motionBtn = document.querySelector('[data-js="motion-toggle"]');
    if (motionBtn) {
      var label = (content.ui && content.ui.motionToggle) || 'Motion';
      var reflect = function () {
        var on = !Folio.motion.reduced();
        motionBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
        motionBtn.textContent = label + ': ' + (on ? 'on' : 'off');
      };
      reflect();
      motionBtn.addEventListener('click', function () {
        var on = Folio.motion.reduced(); // flip
        Folio.motion.setPref(on ? true : false);
        reflect();
      });
    }

    // "Skip to the book" focuses the current spread heading
    var sb = document.querySelector('[data-js="skip-book"]');
    if (sb) sb.addEventListener('click', function (e) {
      var pages = Folio.book.pages();
      var cur = Folio.book.current();
      var pg = pages.filter(function (p) { return cur.pages.indexOf(p.index) >= 0 && p.headingId; })[0];
      if (pg) { e.preventDefault(); var head = document.getElementById(pg.headingId); if (head) { try { head.focus({ preventScroll: true }); } catch (err) {} } }
    });
  }

  // Cycle the headline's {word} on the hello spread (paused off-spread, on hover,
  // when the tab is hidden, and under reduced motion).
  function wireRotatingWord(content) {
    var el = document.querySelector('.c-rotword');
    if (!el) return;
    var words; try { words = JSON.parse(el.getAttribute('data-words')); } catch (e) { return; }
    if (!words || words.length < 2) return;
    var textEl = el.querySelector('.c-rotword__text');
    var i = 0, timer = null;
    function onHello() {
      var cur = Folio.book.current();
      return Folio.book.pages().some(function (p) { return p.rotating && cur.pages.indexOf(p.index) >= 0; });
    }
    function tick() {
      if (Folio.motion.reduced()) return;
      i = (i + 1) % words.length;
      el.classList.add('is-swap');
      setTimeout(function () { textEl.textContent = words[i]; el.classList.remove('is-swap'); }, 250);
    }
    function start() { if (timer || Folio.motion.reduced()) return; timer = setInterval(function () { if (onHello() && !document.hidden) tick(); }, 2800); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    Folio.book.el().addEventListener('folio:turn', function () { if (onHello()) start(); });
    el.addEventListener('mouseenter', stop);
    el.addEventListener('mouseleave', start);
    start();
  }

  function boot() {
    var html = document.documentElement;

    if (!window.CONTENT) {
      Folio.render.project.error(null, CONTENT_ERROR_FALLBACK);
      html.classList.remove('book-pending');
      return;
    }

    var content;
    try { content = Folio.validate(window.CONTENT); }
    catch (e) { console.error('Validation crashed:', e); content = window.CONTENT; }

    try {
      applyMeta(content);

      // build list-view DOM (reused by #/list and print)
      Folio.render.home.sections(content);
      Folio.render.home.footer(content);

      initHeader(content);
      Folio.nav.init();
      Folio.filters.init(content);
      Folio.contact.init(content);

      // build the book pages (images deferred until a spread needs them)
      Folio.media.DEFER = true;
      var built = Folio.pages.build(content);
      Folio.media.DEFER = false;

      Folio.book.init(content, built.pages, built.printedTotal);
      Folio.book.hookFocusAfterTurn();
      Folio.insert.init(content);
      Folio.tabs.init(content);
      Folio.router.init(content);
      wireRotatingWord(content);

      startBook(content);
    } catch (e) {
      console.error('Boot failed:', e);
      Folio.render.project.error(content, (content.ui && content.ui.contentError) || CONTENT_ERROR_FALLBACK);
      html.classList.remove('book-pending');
      return;
    }
  }

  function startBook(content) {
    var html = document.documentElement;
    var pm = window.__PM_PREVIEW;
    if (pm && pm.route) { try { if (location.hash !== pm.route) location.replace(pm.route); } catch (e) {} }
    var r = Folio.router.parse();

    if (r.type === 'list') {
      Folio.router.route();
      html.classList.remove('book-pending');
      return;
    }

    var firstVisit = pm ? false : !Folio.store.session.get('folio-book-opened');
    var autoOpen = !(content.book && content.book.autoOpen === false);
    var startAtContents = content.book && content.book.startAt === 'contents';
    var isHome = (r.type === 'home' || r.type === 'contents');
    var wantsIntro = firstVisit && autoOpen && isHome && !startAtContents;

    // The book is interactive as soon as it has mounted. Nothing here waits on
    // fonts or images: they are requested now and fade in when they arrive.
    html.classList.remove('book-pending');
    Folio.book.prime();
    if (wantsIntro) {
      Folio.intro.arm(content);
      Folio.intro.autoOpen(content);
    } else {
      // returning visit or deep link: land on the page, no turn to sit through
      Folio.book.instantNext();
      Folio.router.route();
      Folio.book.instantNext(false);
      Folio.store.session.set('folio-book-opened', '1');
    }
  }

  window.addEventListener('unhandledrejection', function (e) {
    document.documentElement.classList.remove('book-pending');
    console.error('Unhandled rejection during boot:', e && e.reason);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.Folio = window.Folio || {});
