/* == Folio.motion ==
   Reduced-motion check, a promise timeout race, scroll-reveal observer with a
   failsafe, and a View Transitions wrapper that degrades gracefully. */
(function (Folio) {
  'use strict';

  var mq = null;
  try { mq = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { mq = null; }
  // User motion preference ('on'|'off') overrides the OS setting when present.
  function pref() { try { return Folio.store ? Folio.store.get('folio-motion') : null; } catch (e) { return null; } }
  function reduced() {
    var p = pref();
    if (p === 'off') return true;
    if (p === 'on') return false;
    return !!(mq && mq.matches);
  }
  function setPref(on) { try { Folio.store.set('folio-motion', on ? 'on' : 'off'); } catch (e) {} }

  // Resolve when p settles OR after ms, whichever is first. Never rejects.
  function raceTimeout(p, ms) {
    return new Promise(function (resolve) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; resolve('timeout'); } }, ms);
      Promise.resolve(p).then(function () {
        if (!done) { done = true; clearTimeout(t); resolve('ready'); }
      }, function () {
        if (!done) { done = true; clearTimeout(t); resolve('ready'); }
      });
    });
  }

  var observer = null;
  var revealed = false;

  function markIn(el) { el.classList.add('is-in'); }

  function revealAll() {
    revealed = true;
    if (observer) { try { observer.disconnect(); } catch (e) {} observer = null; }
    Folio.dom.qsa('[data-reveal]').forEach(markIn);
  }

  // Attach reveal behaviour. Elements already in view get .is-in synchronously.
  function initReveal() {
    if (reduced() || typeof window.IntersectionObserver !== 'function') {
      revealAll();
      return;
    }
    var els = Folio.dom.qsa('[data-reveal]:not(.is-in)');
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { markIn(entry.target); observer.unobserve(entry.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
    els.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < (window.innerHeight || 0) && r.bottom > 0) { markIn(el); }
      else { observer.observe(el); }
    });
    // failsafe: reveal everything after 3s no matter what
    setTimeout(function () { if (!revealed) revealAll(); }, 3000);
    window.addEventListener('beforeprint', revealAll);
  }

  // Run a DOM-swapping function inside a View Transition when supported and
  // motion is allowed; otherwise just run it.
  function withTransition(fn) {
    if (!reduced() && typeof document.startViewTransition === 'function') {
      try {
        var t = document.startViewTransition(fn);
        // A transition interrupted by a newer one rejects with AbortError.
        // Swallow all of its promises so they never surface as unhandled.
        if (t) {
          ['finished', 'ready', 'updateCallbackDone'].forEach(function (k) {
            if (t[k] && typeof t[k].catch === 'function') t[k].catch(function () {});
          });
        }
        return t;
      } catch (e) { fn(); }
    } else {
      fn();
    }
    return null;
  }

  // --- Easing functions (0..1 -> 0..1) for the rAF tween engine (book) ---
  function cubicBezier(p1x, p1y, p2x, p2y) {
    // Newton-Raphson sampling, good enough for animation.
    function ax(t) { return 3 * p1x - 3 * p2x + 1 ? (1 - 3 * p2x + 3 * p1x) : 0; }
    function sampleX(t) {
      var mt = 1 - t;
      return 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t;
    }
    function sampleY(t) {
      var mt = 1 - t;
      return 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t;
    }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var t = x, i, xt, d;
      for (i = 0; i < 6; i++) {
        xt = sampleX(t) - x;
        if (Math.abs(xt) < 1e-4) break;
        // derivative
        var mt = 1 - t;
        d = 3 * mt * mt * (p1x) + 6 * mt * t * (p2x - p1x) + 3 * t * t * (1 - p2x);
        if (Math.abs(d) < 1e-6) break;
        t = t - xt / d;
        if (t < 0) t = 0; else if (t > 1) t = 1;
      }
      return sampleY(t);
    };
  }

  var ease = {
    turn: cubicBezier(0.45, 0.05, 0.35, 1),
    out: cubicBezier(0.22, 1, 0.36, 1),
    in: cubicBezier(0.55, 0, 1, 0.45),
    outBack: cubicBezier(0.34, 1.56, 0.64, 1),
    decel: cubicBezier(0.2, 0.7, 0.3, 1),
    linear: function (x) { return x; }
  };

  // rAF tween. opts: {from, to, dur, ease, onFrame(value,p), onDone}. Returns a
  // handle with .cancel(). Shared by click, keys, riffle and drag-release turns.
  function tween(opts) {
    var from = opts.from || 0, to = (opts.to == null ? 1 : opts.to);
    var dur = Math.max(1, opts.dur || 300);
    var fn = opts.ease || ease.linear;
    var onFrame = opts.onFrame || function () {};
    var onDone = opts.onDone || function () {};
    var start = (window.performance && performance.now) ? performance.now() : Date.now();
    var raf = null, cancelled = false;
    function step(now) {
      if (cancelled) return;
      var t = (now - start) / dur;
      if (t < 0) t = 0;
      if (t >= 1) { onFrame(to, 1); onDone(); return; }
      var p = fn(t);
      onFrame(from + (to - from) * p, t);
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return { cancel: function () { cancelled = true; if (raf) cancelAnimationFrame(raf); } };
  }

  Folio.motion = {
    reduced: reduced,
    raceTimeout: raceTimeout,
    reveal: { init: initReveal, all: revealAll },
    revealAll: revealAll,
    withTransition: withTransition,
    tween: tween,
    ease: ease,
    pref: pref,
    setPref: setPref
  };
})(window.Folio = window.Folio || {});
