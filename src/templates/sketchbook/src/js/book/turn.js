/* == Folio.turn ==
   Low-level turn primitives shared by every input (click, keys, buttons, tabs,
   Contents, drag, wheel). One rAF tween writes --a/--p/--s/--hl/--edge and the
   leaf transform each frame; the shading CSS (book.css) reacts. book.js is the
   orchestrator/state-machine; this module is purely the motion + input math. */
(function (Folio) {
  'use strict';

  var motion = Folio.motion;

  // Write one frame for a turning leaf at angle a (deg, 0..-180).
  // dir: 'fwd' | 'back'. cast: the .c-book__cast element (optional).
  function writeFrame(leaf, a, cast) {
    var prog = -a / 180;                 // 0 at rest-right, 1 at turned-left
    if (prog < 0) prog = 0; if (prog > 1) prog = 1;
    var s = Math.sin(prog * Math.PI);    // 0..1..0 bell
    var hl = 20 + 60 * prog;             // highlight band position %
    var edge = Math.max(0, Math.cos(prog * Math.PI)); // right half only
    leaf.style.setProperty('--a', a.toFixed(2));
    leaf.style.setProperty('--p', prog.toFixed(3));
    leaf.style.setProperty('--s', s.toFixed(3));
    leaf.style.setProperty('--hl', hl.toFixed(1) + '%');
    leaf.style.setProperty('--edge', edge.toFixed(3));
    leaf.style.transform = 'rotateY(' + a.toFixed(2) + 'deg) translateZ(' + (s * 24).toFixed(1) + 'px) rotateX(' + (s * -0.6).toFixed(2) + 'deg)';
    if (cast) {
      cast.style.setProperty('--edge', edge.toFixed(3));
      cast.style.setProperty('--s', s.toFixed(3));
      // in the second half, the free edge is near the left page
      cast.setAttribute('data-side', prog > 0.5 ? 'l' : 'r');
    }
  }

  function clearFrame(leaf) {
    leaf.style.transform = '';
    ['--a', '--p', '--s', '--hl', '--edge'].forEach(function (v) { leaf.style.removeProperty(v); });
  }

  // Animate a leaf from fromA to toA. Returns {promise, cancel}.
  function animate(leaf, fromA, toA, dur, easeFn, cast) {
    leaf.style.willChange = 'transform';
    var resolve;
    var promise = new Promise(function (r) { resolve = r; });
    var handle = motion.tween({
      from: fromA, to: toA, dur: dur, ease: easeFn,
      onFrame: function (a) { writeFrame(leaf, a, cast); },
      onDone: function () { leaf.style.willChange = ''; resolve(); }
    });
    return { promise: promise, cancel: function () { handle.cancel(); leaf.style.willChange = ''; resolve(); } };
  }

  // -------- Drag controller --------
  // opts.hit(x,y) -> 'fwd'|'back'|null : is the pointer in a turn zone?
  // opts.geom() -> {spineX, W} : book centre x and page width (px)
  // opts.canStart() -> bool
  // opts.onStart(dir), opts.onMove(a, dir, prog), opts.onEnd(dir, prog, velocity)
  function drag(el, opts) {
    var active = false, dir = null, started = false;
    var x0 = 0, y0 = 0, t0 = 0, spineX = 0, W = 1, pid = null;
    var samples = [];

    function angleFromX(x) {
      if (dir === 'fwd') {
        var cosA = clamp((x - spineX) / W, -1, 1);
        return -Math.acos(cosA) * 180 / Math.PI;      // 0..-180
      } else {
        var c = clamp((spineX - x) / W, -1, 1);
        return -180 + Math.acos(c) * 180 / Math.PI;    // -180..0
      }
    }
    function progOf(a) { return -a / 180; }

    function onDown(e) {
      if (active) return;
      if (!opts.canStart()) return;
      var target = e.target;
      if (target && target.closest && target.closest('a,button,[data-no-turn],input,textarea,select')) return;
      var d = opts.hit(e.clientX, e.clientY);
      if (!d) return;
      dir = d; active = true; started = false;
      var g = opts.geom(); spineX = g.spineX; W = g.W;
      x0 = e.clientX; y0 = e.clientY; t0 = now();
      samples = [{ x: x0, t: t0 }];
      pid = e.pointerId;
      try { el.setPointerCapture(pid); } catch (err) {}
    }
    function onMove(e) {
      if (!active) return;
      var dx = e.clientX - x0, dy = e.clientY - y0;
      if (!started) {
        if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) {
          if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { bail(); }
          return;
        }
        if (opts.canDrag && !opts.canDrag()) return;   // mid-turn press: stays a tap
        started = true;
        opts.onStart(dir);
      }
      samples.push({ x: e.clientX, t: now() });
      if (samples.length > 8) samples.shift();
      var a = angleFromX(e.clientX);
      opts.onMove(a, dir, progOf(a));
      if (e.cancelable) e.preventDefault();
    }
    function velocity() {
      if (samples.length < 2) return 0;
      var a = samples[0], b = samples[samples.length - 1];
      var dt = b.t - a.t; if (dt <= 0) return 0;
      return (b.x - a.x) / dt; // px/ms
    }
    function onUp(e) {
      if (!active) return;
      var wasStarted = started;
      var a = angleFromX(e.clientX);
      var prog = progOf(a);
      var v = velocity();
      release(pid);
      active = false;
      if (!wasStarted) { if (opts.onTap) opts.onTap(dir); return; }
      opts.onEnd(dir, prog, v);
    }
    function bail() { release(pid); active = false; started = false; }
    function release(id) { try { if (id != null) el.releasePointerCapture(id); } catch (e) {} }

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', function () { bail(); });
    return function detach() {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
    };
  }

  // -------- Wheel controller --------
  function wheel(el, onTurn, isLocked) {
    var acc = 0, resetT = null;
    function onWheel(e) {
      if (isLocked()) return;
      // respect internal vertical scroll
      var scroller = e.target && e.target.closest && e.target.closest('.c-page__scroll');
      var usesY = true;
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 2) {
        var atTop = scroller.scrollTop <= 0, atBot = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
        if (!((e.deltaY < 0 && atTop) || (e.deltaY > 0 && atBot))) usesY = false;
      }
      var delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (usesY ? e.deltaY : e.deltaX);
      acc += delta;
      if (resetT) clearTimeout(resetT);
      resetT = setTimeout(function () { acc = 0; }, 180);
      if (Math.abs(acc) >= 90) {
        var dir = acc > 0 ? 'fwd' : 'back';
        acc = 0;
        onTurn(dir);
      }
    }
    el.addEventListener('wheel', onWheel, { passive: true });
    return function () { el.removeEventListener('wheel', onWheel); };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  Folio.turn = {
    writeFrame: writeFrame, clearFrame: clearFrame, animate: animate,
    drag: drag, wheel: wheel
  };
})(window.Folio = window.Folio || {});
