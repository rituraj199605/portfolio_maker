/* == Folio.filters ==
   Single-select discipline chips. Chip clicks update the URL via
   location.replace (survives reload, doesn't flood history) and the router
   drives the actual apply(). apply() toggles card visibility (no re-render),
   updates aria-pressed + a leading check glyph, and announces the count. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var content = null;
  var currentSlug = '';     // '' = All
  var chipFocusPending = false;

  function uiText(key, fallback) {
    try { if (content && content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {}
    return fallback;
  }
  function labelForSlug(slug) {
    var chips = dom.qsa('[data-js="chip"]');
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].getAttribute('data-slug') === slug) return chips[i].getAttribute('data-label') || slug;
    }
    return slug;
  }

  function init(c) {
    content = c;
    dom.qsa('[data-js="chip"]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var slug = chip.getAttribute('data-slug') || '';
        chipFocusPending = true;
        var url = slug ? ('#/work?filter=' + slug) : '#/work';
        try { location.replace(url); } catch (e) { location.hash = url; }
      });
    });
  }

  // Called by the router. fromChip is inferred from chipFocusPending.
  function applyFromRoute(slug) {
    var fromChip = chipFocusPending;
    chipFocusPending = false;
    apply(slug || '', { scroll: !fromChip, focusChip: fromChip });
  }

  function doApply(slug) {
    currentSlug = slug || '';
    var cards = dom.qsa('[data-js="card"]');
    var shown = 0;
    cards.forEach(function (card) {
      var d = card.getAttribute('data-discipline') || '';
      var match = (currentSlug === '' || d === currentSlug);
      card.hidden = !match;
      if (match) shown++;
    });

    // chips state
    dom.qsa('[data-js="chip"]').forEach(function (chip) {
      var s = chip.getAttribute('data-slug') || '';
      var pressed = (s === currentSlug);
      chip.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      var check = chip.querySelector('.c-chip__check');
      if (pressed && !check) {
        chip.insertBefore(makeCheck(), chip.firstChild);
      } else if (!pressed && check) {
        check.parentNode.removeChild(check);
      }
    });

    // empty state + status
    var grid = document.getElementById('work-grid');
    var empty = document.getElementById('work-empty');
    var known = isKnownSlug(currentSlug);
    if (currentSlug !== '' && (!known || shown === 0)) {
      if (grid) grid.hidden = true;
      if (empty) { empty.hidden = false; updateEmpty(empty); }
    } else {
      if (grid) grid.hidden = false;
      if (empty) empty.hidden = true;
    }

    updateStatus(shown);
  }

  function apply(slug, opts) {
    opts = opts || {};
    if (Folio.motion && Folio.motion.withTransition && !Folio.motion.reduced()) {
      Folio.motion.withTransition(function () { doApply(slug); });
    } else {
      doApply(slug);
    }
    if (opts.scroll) {
      var work = document.getElementById('work');
      if (work) {
        try { work.scrollIntoView({ behavior: Folio.motion.reduced() ? 'auto' : 'smooth', block: 'start' }); } catch (e) { work.scrollIntoView(); }
      }
    }
    if (opts.focusChip) {
      var chip = document.querySelector('[data-js="chip"][data-slug="' + cssEsc(currentSlug) + '"]');
      if (chip) { try { chip.focus({ preventScroll: true }); } catch (e) { chip.focus(); } }
    }
  }

  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  function isKnownSlug(slug) {
    if (slug === '') return true;
    var chips = dom.qsa('[data-js="chip"]');
    for (var i = 0; i < chips.length; i++) { if (chips[i].getAttribute('data-slug') === slug) return true; }
    return false;
  }

  function makeCheck() {
    var span = dom.h('span', { class: 'c-chip__check', 'aria-hidden': 'true' });
    span.appendChild(dom.icon('check', 16));
    return span;
  }

  function updateStatus(count) {
    var status = document.getElementById('work-status');
    if (!status) return;
    var txt;
    if (currentSlug === '') {
      txt = String(uiText('showingCount', 'Showing {count} projects')).replace('{count}', count);
    } else {
      txt = String(uiText('showingCountFiltered', 'Showing {count} projects in {filter}'))
        .replace('{count}', count).replace('{filter}', labelForSlug(currentSlug));
    }
    status.textContent = txt;
  }

  function updateEmpty(empty) {
    var msg = empty.querySelector('[data-js="empty-msg"]');
    if (msg) msg.textContent = 'No projects in "' + labelForSlug(currentSlug) + '" yet.';
  }

  function current() { return currentSlug; }

  Folio.filters = { init: init, apply: apply, applyFromRoute: applyFromRoute, current: current };
})(window.Folio = window.Folio || {});
