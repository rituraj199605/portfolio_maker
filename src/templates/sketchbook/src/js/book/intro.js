/* == Folio.intro ==
   The once-per-session opening. The closed cover is already on screen from the
   first paint; after a short beat it opens onto Hello + Contents. Nothing is
   awaited first: fonts swap in and images fade onto their colour tiles, so the
   reader is never held at the cover by the network. Any input before the beat
   ends opens immediately. Reduced motion crossfades instead. */
(function (Folio) {
  'use strict';

  var motion = Folio.motion;
  var store = Folio.store;
  var started = false, armed = false, autoTimer = null;
  var EVENTS = ['keydown', 'pointerdown', 'wheel', 'touchstart'];
  var trigger = null;

  // Open the book. Returns immediately; the turn itself is the animation.
  function playOpen() {
    if (started) return; started = true;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    document.documentElement.classList.remove('book-pending');
    if (motion.reduced()) Folio.book.go(1, { via: 'boot', instant: true });
    else Folio.book.openFromCover();
    markOpened();
  }

  function markOpened() { store.session.set('folio-book-opened', '1'); disarm(); }

  // Arm: if the user interacts before the auto-open fires, open immediately.
  function arm() {
    if (armed) return; armed = true;
    trigger = function (e) {
      if (started) { disarm(); return; }
      if (e && e.type === 'keydown') {
        var k = e.key;
        if (k !== 'Enter' && k !== ' ' && k !== 'Spacebar' && k !== 'ArrowRight') return;
      }
      // a press on a header control or link is not a request to open the book
      if (e && e.target && e.target.closest && e.target.closest('#site-header, .c-skip')) return;
      // a press on the book itself is already a page-turn tap/drag; opening here
      // as well would advance two spreads
      if (e && (e.type === 'pointerdown' || e.type === 'touchstart') && e.target.closest && e.target.closest('.c-book__stage')) return;
      playOpen();
    };
    EVENTS.forEach(function (ev) { window.addEventListener(ev, trigger, { passive: true }); });
  }
  function disarm() {
    if (!trigger) return;
    EVENTS.forEach(function (ev) { window.removeEventListener(ev, trigger, { passive: true }); });
    trigger = null;
  }

  // The beat the closed cover is held for before it opens by itself.
  function autoOpen(content, delay) {
    autoTimer = setTimeout(playOpen, delay == null ? 450 : delay);
  }

  Folio.intro = { playOpen: playOpen, arm: arm, autoOpen: autoOpen };
})(window.Folio = window.Folio || {});
