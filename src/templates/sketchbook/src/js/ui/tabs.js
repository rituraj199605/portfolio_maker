/* == Folio.tabs ==
   Washi-tape bookmark tabs on the fore-edge (double mode) / a bottom-sheet
   disclosure from the header (single mode). Entries are Contents + CONTENT.nav.
   aria-current tracks the visible section via the folio:turn event. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var h = dom.h;
  var content = null;
  var tabsEl = null, sheetBtn = null, sheet = null;
  var entries = [];

  function ui(key, fb) { try { if (content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {} return fb; }

  function buildEntries() {
    var list = [{ key: 'contents', label: ui('contents', 'Contents'), action: function () { Folio.book.goToSection('contents', 'tab'); } }];
    (content.nav || []).forEach(function (item) {
      if (!item || !item.target) return;
      var t = item.target;
      var action;
      if (t === 'work') action = function () { goFirstProject(); };
      else action = (function (sec) { return function () { Folio.book.goToSection(sec, 'tab'); }; })(t);
      list.push({ key: t, label: item.label || t, action: action });
    });
    return list;
  }
  function goFirstProject() {
    var pages = Folio.book.pages();
    var pg = pages.filter(function (p) { return p.kind === 'project-l'; })[0];
    if (pg) Folio.book.goToPageIndex(pg.index, 'tab');
  }

  function init(c) {
    content = c;
    tabsEl = document.querySelector('.c-tabs');
    sheetBtn = document.querySelector('[data-js="tabs-button"]');
    sheet = document.querySelector('[data-js="tabs-sheet"]');
    entries = buildEntries();
    renderTabs();
    renderSheet();
    if (Folio.book && Folio.book.el) {
      Folio.book.el().addEventListener('folio:turn', syncCurrent);
    }
    if (sheetBtn && sheet) {
      sheetBtn.addEventListener('click', function () { toggleSheet(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) toggleSheet(false); });
      document.addEventListener('click', function (e) {
        if (sheet.hidden) return;
        if (!sheet.contains(e.target) && e.target !== sheetBtn && !sheetBtn.contains(e.target)) toggleSheet(false);
      });
    }
  }

  function renderTabs() {
    if (!tabsEl) return;
    dom.clear(tabsEl);
    entries.forEach(function (e) {
      var btn = h('button', { type: 'button', class: 'c-tab', 'data-tab': e.key, text: e.label });
      btn.addEventListener('click', function () { e.action(); });
      tabsEl.appendChild(btn);
    });
  }
  function renderSheet() {
    if (!sheet) return;
    dom.clear(sheet);
    var ul = h('ul', { class: 'c-tabsheet__list' });
    entries.forEach(function (e) {
      var li = h('li', {});
      var btn = h('button', { type: 'button', class: 'c-tabsheet__item', 'data-tab': e.key, text: e.label });
      btn.addEventListener('click', function () { e.action(); toggleSheet(false); });
      li.appendChild(btn);
      ul.appendChild(li);
    });
    sheet.appendChild(ul);
    // on phones the header has no room for this link, so it lives here
    var plain = h('a', { class: 'c-tabsheet__item c-tabsheet__item--plain', href: '#/list', text: ui('plainList', 'Read as a plain page') + ' →' });
    plain.addEventListener('click', function () { toggleSheet(false); });
    sheet.appendChild(plain);
  }

  function toggleSheet(force) {
    if (!sheet || !sheetBtn) return;
    var open = (force == null) ? sheet.hidden : force;
    sheet.hidden = !open;
    sheetBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function syncCurrent(e) {
    var d = e && e.detail ? e.detail : (Folio.book.current ? Folio.book.current() : {});
    var sec = d.sectionId;
    var key = sec;
    if (sec === 'hero' || d.closed) key = 'contents';
    dom.qsa('.c-tab, .c-tabsheet__item').forEach(function (btn) {
      var k = btn.getAttribute('data-tab');
      var match = (k === key) || (key === 'work' && k === 'work');
      if (match) { btn.setAttribute('aria-current', 'true'); btn.classList.add('is-active'); }
      else { btn.removeAttribute('aria-current'); btn.classList.remove('is-active'); }
    });
  }

  Folio.tabs = { init: init };
})(window.Folio = window.Folio || {});
