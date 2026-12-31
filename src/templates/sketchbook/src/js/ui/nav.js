/* == Folio.nav ==
   Mobile menu disclosure (non-modal), in-page anchor clicks that move focus to
   the target heading, and a scrollspy that sets aria-current on the nav links.
   No focus trap; the panel is a disclosure, not a modal. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var menuOpen = false;
  var btn, panel, header, spy;

  function openMenu() {
    if (!btn || !panel) return;
    menuOpen = true;
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    setLabel(uiText('close', 'Close'), 'close');
  }
  function closeMenu(returnFocus) {
    if (!btn || !panel) return;
    menuOpen = false;
    panel.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    setLabel(uiText('menu', 'Menu'), 'menu');
    if (returnFocus) try { btn.focus(); } catch (e) {}
  }
  function setLabel(text, iconName) {
    dom.clear(btn);
    btn.appendChild(dom.icon(iconName, 22));
    btn.appendChild(dom.h('span', { class: 'c-menu-button__label', text: text }));
  }
  function uiText(key, fallback) {
    try { var c = window.CONTENT; if (c && c.ui && c.ui[key]) return c.ui[key]; } catch (e) {}
    return fallback;
  }

  // Navigate to a home section by id, switching away from project view first.
  function goToSection(id) {
    if (Folio.router && Folio.router.showHome) Folio.router.showHome();
    var target = document.getElementById(id);
    if (!target) return;
    var heading = target.querySelector('h1, h2') || target;
    var behavior = Folio.motion.reduced() ? 'auto' : 'smooth';
    try { target.scrollIntoView({ behavior: behavior, block: 'start' }); } catch (e) { target.scrollIntoView(); }
    // focus the heading after the scroll, without re-scrolling
    heading.setAttribute('tabindex', '-1');
    setTimeout(function () { try { heading.focus({ preventScroll: true }); } catch (e) { heading.focus(); } }, behavior === 'smooth' ? 320 : 0);
  }

  function onNavClick(e) {
    var a = e.currentTarget;
    var href = a.getAttribute('href') || '';
    if (href.charAt(0) !== '#' || href.indexOf('#/') === 0) return; // router owns #/...
    var id = href.slice(1);
    if (!id) return;
    var el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    if (menuOpen) closeMenu(false);
    // keep the hash meaningful for deep-linking without triggering the router's #/ grammar
    try { history.replaceState(null, '', href); } catch (err) {}
    goToSection(id);
  }

  function initScrollspy(ids, links) {
    if (typeof window.IntersectionObserver !== 'function') return;
    var map = {};
    links.forEach(function (l) {
      var t = (l.getAttribute('href') || '').slice(1);
      if (t) map[t] = l;
    });
    function setCurrent(id) {
      links.forEach(function (l) {
        var t = (l.getAttribute('href') || '').slice(1);
        if (t === id) l.setAttribute('aria-current', 'true');
        else l.removeAttribute('aria-current');
      });
    }
    spy = new IntersectionObserver(function (entries) {
      // when project view is open, don't run scrollspy
      var projectView = document.getElementById('view-project');
      if (projectView && !projectView.hidden) return;
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setCurrent(entry.target.id);
      });
    }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });
    ids.forEach(function (id) { var el = document.getElementById(id); if (el) spy.observe(el); });
  }

  function init() {
    header = document.getElementById('header');
    btn = document.querySelector('[data-js="menu-button"]');
    panel = document.querySelector('[data-js="menu-panel"]');

    var links = dom.qsa('[data-js="nav-link"]');
    links.forEach(function (a) { a.addEventListener('click', onNavClick); });

    if (btn && panel) {
      closeMenu(false);
      btn.addEventListener('click', function () { menuOpen ? closeMenu(true) : openMenu(); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && menuOpen) closeMenu(true);
      });
      document.addEventListener('click', function (e) {
        if (!menuOpen) return;
        if (header && !header.contains(e.target)) closeMenu(false);
      });
    }

    var sectionIds = links.map(function (l) { return (l.getAttribute('href') || '').slice(1); })
      .filter(function (id) { return id && document.getElementById(id); });
    initScrollspy(sectionIds, links);

    // header hairline once scrolled
    var onScroll = function () {
      if (!header) return;
      if (window.scrollY > 4) header.classList.add('is-scrolled');
      else header.classList.remove('is-scrolled');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  Folio.nav = { init: init, goToSection: goToSection, closeMenu: closeMenu };
})(window.Folio = window.Folio || {});
