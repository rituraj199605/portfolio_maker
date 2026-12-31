// Bento Grid runtime. IIFE, idempotent, morph-safe. Design-spec C.5.
(function () {
  "use strict";

  function onClick(e) {
    var copy = e.target.closest ? e.target.closest(".bn-copy") : null;
    if (copy) {
      e.preventDefault();
      var email = copy.getAttribute("data-email") || "";
      if (navigator.clipboard) navigator.clipboard.writeText(email);
      copy.setAttribute("data-copied", "1");
      setTimeout(function () { copy.removeAttribute("data-copied"); }, 1500);
    }
  }

  function syncDialog() {
    var m = /^#\/work\/(.+)$/.exec(location.hash || "");
    document.querySelectorAll("dialog[data-work]").forEach(function (d) {
      if (d.open) d.close();
    });
    if (m) {
      var d = document.querySelector('dialog[data-work="' + CSS.escape(m[1]) + '"]');
      if (d && typeof d.showModal === "function") d.showModal();
    }
  }

  function init() {
    if (!window.__bnClick) {
      document.addEventListener("click", onClick, false);
      window.addEventListener("hashchange", syncDialog, false);
      window.__bnClick = true;
    }
    document.querySelectorAll("dialog[data-work]").forEach(function (d) {
      if (!d.__wired) {
        d.__wired = true;
        d.addEventListener("close", function () {
          if (location.hash.indexOf("#/work/") === 0) history.replaceState(null, "", location.pathname + location.search);
        });
      }
    });
    syncDialog();
  }

  window.__pmInit = init;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
