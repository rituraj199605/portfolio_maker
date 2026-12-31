// Minimal Developer runtime. IIFE, idempotent, morph-safe. Design-spec C.5.
(function () {
  "use strict";

  function initSpotlight() {
    var spot = document.querySelector(".mn-spot");
    if (!spot) return;
    if (window.__mnSpot) return;
    var mql = window.matchMedia("(hover:hover) and (pointer:fine)");
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!mql.matches || reduce.matches) return;
    if (document.querySelector(".mn") && document.querySelector(".mn").getAttribute("data-spotlight") === "no") return;
    window.__mnSpot = true;
    var raf = 0;
    window.addEventListener("pointermove", function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        spot.style.setProperty("--x", e.clientX + "px");
        spot.style.setProperty("--y", e.clientY + "px");
        spot.style.opacity = "1";
      });
    });
  }

  function initNav() {
    if (window.__mnNavObs) window.__mnNavObs.disconnect();
    var links = Array.prototype.slice.call(document.querySelectorAll(".mn-nav a"));
    if (!links.length) return;
    var map = {};
    links.forEach(function (a) {
      var id = a.getAttribute("href").slice(1);
      map[id] = a;
    });
    var obs = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            links.forEach(function (a) { a.removeAttribute("aria-current"); });
            var a = map[en.target.id];
            if (a) a.setAttribute("aria-current", "true");
          }
        });
      },
      { rootMargin: "-40% 0px -55% 0px" }
    );
    document.querySelectorAll(".mn-section[id]").forEach(function (s) { obs.observe(s); });
    window.__mnNavObs = obs;
  }

  function onClick(e) {
    var copy = e.target.closest ? e.target.closest(".mn-copy") : null;
    if (copy) {
      e.preventDefault();
      var email = copy.getAttribute("data-email") || "";
      if (navigator.clipboard) navigator.clipboard.writeText(email);
      copy.setAttribute("data-copied", "1");
      setTimeout(function () { copy.removeAttribute("data-copied"); }, 1500);
    }
  }

  function syncDialog() {
    var hash = location.hash || "";
    var m = /^#\/work\/(.+)$/.exec(hash);
    document.querySelectorAll("dialog[data-work]").forEach(function (d) {
      if (d.open) d.close();
    });
    if (m) {
      var d = document.querySelector('dialog[data-work="' + CSS.escape(m[1]) + '"]');
      if (d && typeof d.showModal === "function") d.showModal();
    }
  }

  function init() {
    initSpotlight();
    initNav();
    if (!window.__mnClick) {
      document.addEventListener("click", onClick, false);
      window.addEventListener("hashchange", syncDialog, false);
      window.__mnClick = true;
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
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
