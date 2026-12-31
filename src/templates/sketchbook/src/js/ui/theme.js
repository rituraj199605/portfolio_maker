/* == Folio.theme ==
   2-state theme toggle. aria-pressed="true" means dark. With no stored choice
   it reflects the OS and tracks live OS changes. A click flips the effective
   theme and persists it (try/catch via Folio.store). */
(function (Folio) {
  'use strict';

  var KEY = 'folio-theme';
  var mqDark = null;
  try { mqDark = window.matchMedia('(prefers-color-scheme: dark)'); } catch (e) { mqDark = null; }

  function stored() {
    var v = Folio.store.get(KEY);
    return (v === 'light' || v === 'dark') ? v : null;
  }
  function osDark() { return !!(mqDark && mqDark.matches); }
  function effective() {
    var s = stored();
    if (s) return s;
    return osDark() ? 'dark' : 'light';
  }

  function apply(theme) {
    var root = document.documentElement;
    if (stored()) { root.setAttribute('data-theme', theme); }
    else { root.removeAttribute('data-theme'); } // let CSS media query drive it
    updateMeta(theme);
  }

  function updateMeta(theme) {
    try {
      var c = window.CONTENT;
      var col = c && c.site && c.site.themeColor;
      var val = col && col[theme];
      if (val) {
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', val);
      }
    } catch (e) {}
  }

  function init(button) {
    if (!button) return;
    function reflect() {
      var isDark = effective() === 'dark';
      button.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      Folio.dom.clear(button);
      button.appendChild(Folio.dom.icon(isDark ? 'sun' : 'moon', 22));
    }
    reflect();
    updateMeta(effective());

    button.addEventListener('click', function () {
      var next = effective() === 'dark' ? 'light' : 'dark';
      Folio.store.set(KEY, next); // may silently fail; session still toggles below
      document.documentElement.setAttribute('data-theme', next);
      updateMeta(next);
      reflect();
    });

    // live OS change only matters when the user has no stored choice
    if (mqDark) {
      var onChange = function () { if (!stored()) { apply(osDark() ? 'dark' : 'light'); reflect(); } };
      if (mqDark.addEventListener) mqDark.addEventListener('change', onChange);
      else if (mqDark.addListener) mqDark.addListener(onChange);
    }
  }

  Folio.theme = { init: init, effective: effective };
})(window.Folio = window.Folio || {});
