/* == Folio.contact ==
   Copy-to-clipboard for the email with a visible + announced confirmation.
   On clipboard failure (common on file://) it reveals a readonly input with
   the address, selects it, and shows the Ctrl/Cmd+C fallback hint. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var content = null;
  var resetTimer = null;

  function uiText(key, fallback) {
    try { if (content && content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {}
    return fallback;
  }

  function toast(msg) {
    var region = document.getElementById('toast');
    if (!region) return;
    region.textContent = '';
    // force re-announce
    window.setTimeout(function () { region.textContent = msg; }, 30);
    region.classList.add('is-visible');
    window.setTimeout(function () { region.classList.remove('is-visible'); }, 2500);
  }

  function init(c) {
    content = c;
    var btn = document.querySelector('[data-js="copy-email"]');
    if (!btn) return;
    var email = btn.getAttribute('data-email') || '';
    var fallbackWrap = document.querySelector('[data-js="copy-fallback"]');
    var fallbackInput = fallbackWrap ? fallbackWrap.querySelector('input') : null;

    function showSuccess() {
      setLabel(uiText('copied', 'Copied'), true);
      toast(uiText('copied', 'Copied'));
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(function () { setLabel(uiText('copyEmail', 'Copy'), false); }, 2200);
    }
    function showFallback() {
      if (fallbackWrap && fallbackInput) {
        fallbackWrap.hidden = false;
        fallbackInput.value = email;
        try { fallbackInput.focus(); fallbackInput.select(); } catch (e) {}
      }
      setLabel(uiText('copyFallback', 'Press Ctrl/Cmd+C to copy'), false);
    }
    function setLabel(text, ok) {
      dom.clear(btn);
      if (ok) btn.appendChild(dom.icon('check', 18));
      else btn.appendChild(dom.icon('copy', 18));
      btn.appendChild(dom.h('span', { text: text }));
    }

    btn.addEventListener('click', function () {
      var wrote = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(email).then(showSuccess, showFallback);
          wrote = true;
        }
      } catch (e) { wrote = false; }
      if (!wrote) showFallback();
    });
  }

  Folio.contact = { init: init };
})(window.Folio = window.Folio || {});
