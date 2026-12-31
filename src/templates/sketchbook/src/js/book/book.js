/* == Folio.book ==
   The book orchestrator and state machine. Owns the leaf DOM, the spread state,
   z-index / visibility / inert, the live region, image gating + preloading, and
   every kind of turn (single, riffle, reduced-motion crossfade) in both the
   double (desktop) and single (mobile) layouts. Inputs call go/next/prev. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var h = dom.h;
  var turn = Folio.turn;
  var motion = Folio.motion;

  var content = null;
  var pages = [];            // page objects from Folio.pages.build
  var printedTotal = 0;
  var mode = 'double';
  var state = 'IDLE';
  var pos = 0;               // double: spread s (0..L); single: page index (0..N-1)
  var L = 0;                 // leaf count (double)
  var N = 0;                 // page count
  var seen = {};             // spreads whose arrival choreography has played
  var queued = null;         // one queued action {target, via}
  var inflight = null;       // target of the turn currently animating
  var instantOnce = false;   // next go() lands without a turn (boot / deep link)
  var els = {};              // dom refs
  var leaves = [];           // leaf elements in order
  var detachDrag = null, detachWheel = null;

  function ui(key, fb) { try { if (content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {} return fb; }

  // ---------- init ----------
  function init(c, builtPages, total) {
    content = c; pages = builtPages; printedTotal = total; N = pages.length;
    els.book = document.getElementById('book');
    els.stage = els.book.querySelector('.c-book__stage');
    els.body = els.book.querySelector('.c-book__body');
    els.stackL = els.book.querySelector('.c-book__stack--l');
    els.stackR = els.book.querySelector('.c-book__stack--r');
    els.cast = els.book.querySelector('.c-book__cast');
    els.ribbon = els.book.querySelector('.c-book__ribbon');
    els.live = document.getElementById('page-live');
    els.status = document.getElementById('page-status');
    els.prevBtn = document.querySelector('[data-js="ctrl-prev"]');
    els.nextBtn = document.querySelector('[data-js="ctrl-next"]');
    // the hardcover board under the pages takes the cover colour
    var cc = (content.book && content.book.coverColor) || 'indigo';
    var named = { indigo: 'var(--cover-indigo)', oxblood: 'var(--cover-oxblood)', olive: 'var(--cover-olive)' };
    els.book.style.setProperty('--board', /^#[0-9a-f]{3,8}$/i.test(cc) ? cc : (named[cc] || named.indigo));
    els.body.addEventListener('animationend', function (e) {
      if (e.target === els.body && e.animationName === 'book-xfade') els.book.classList.remove('is-xfade');
    });
    layout(pickMode());
    bindInputs();
    bindResize();
  }

  function pickMode() {
    var w = window.innerWidth, hh = window.innerHeight;
    return (w >= 900 && (w / hh) >= 1.15) ? 'double' : 'single';
  }

  // ---------- layout ----------
  function layout(newMode) {
    mode = newMode;
    els.book.setAttribute('data-mode', mode);
    document.body.setAttribute('data-book-mode', mode);
    dom.clear(els.body);
    // re-add structural children
    els.body.appendChild(els.stackL);
    els.body.appendChild(els.stackR);
    leaves = [];
    if (mode === 'double') buildDoubleLeaves();
    else buildSingleLeaves();
    els.body.appendChild(els.cast);
    els.body.appendChild(els.ribbon);
    render(true);
  }

  function makeLeaf(idx, frontPage, backPage) {
    var leaf = h('div', { class: 'c-leaf', 'data-leaf': idx });
    var shadeF = h('div', { class: 'c-leaf__shade c-leaf__shade--front', 'aria-hidden': 'true' });
    var shadeB = h('div', { class: 'c-leaf__shade c-leaf__shade--back', 'aria-hidden': 'true' });
    if (frontPage) { frontPage.el.classList.add('c-page--front'); leaf.appendChild(frontPage.el); }
    if (backPage) { backPage.el.classList.add('c-page--back'); leaf.appendChild(backPage.el); }
    else {
      var blank = h('article', { class: 'c-page c-page--back c-page--blank', 'data-paper': 'plain', 'aria-hidden': 'true' });
      leaf.appendChild(blank);
    }
    leaf.appendChild(shadeF); leaf.appendChild(shadeB);
    leaf._front = frontPage || null; leaf._back = backPage || null;
    return leaf;
  }

  function buildDoubleLeaves() {
    L = Math.ceil(N / 2);
    for (var i = 0; i < L; i++) {
      var front = pages[2 * i];
      var back = pages[2 * i + 1];
      var leaf = makeLeaf(i, front, back);
      leaves.push(leaf);
      els.body.appendChild(leaf);
    }
  }
  function buildSingleLeaves() {
    for (var i = 0; i < N; i++) {
      var leaf = makeLeaf(i, pages[i], null);
      leaf.classList.add('c-leaf--single');
      leaves.push(leaf);
      els.body.appendChild(leaf);
    }
  }

  // ---------- spread <-> page helpers ----------
  function leftRight(s) {
    // returns [leftPageIdx, rightPageIdx] or closed info
    if (s <= 0) return { closed: 'front', right: 0, left: null };
    if (s >= L) return { closed: 'back', left: 2 * L - 1, right: null };
    return { left: 2 * s - 1, right: 2 * s };
  }

  // Map a page index to the position (spread/page) that shows it.
  function posForPage(pageIdx) {
    if (mode === 'single') return clampPos(pageIdx);
    if (pageIdx <= 0) return 0;
    if (pageIdx >= 2 * L - 1) return L;
    return (pageIdx % 2 === 0) ? pageIdx / 2 : (pageIdx + 1) / 2;
  }
  function clampPos(p) { var max = (mode === 'single') ? N - 1 : L; return Math.max(0, Math.min(max, p)); }

  // visible page objects at current pos
  function visiblePages(p) {
    if (mode === 'single') return [pages[p]].filter(Boolean);
    var lr = leftRight(p);
    var out = [];
    if (lr.left != null && pages[lr.left]) out.push(pages[lr.left]);
    if (lr.right != null && pages[lr.right]) out.push(pages[lr.right]);
    return out;
  }

  // ---------- render (no animation): place leaves at rest for pos ----------
  function render(resetSeen) {
    if (mode === 'double') renderDouble();
    else renderSingle();
    updateClosed();
    updateStacks();
    applyInert();
    announce();
    emit();
    arrival();
  }

  function renderDouble() {
    for (var i = 0; i < L; i++) {
      var leaf = leaves[i];
      var turned = i < pos;
      leaf.classList.toggle('is-turned', turned);
      turn.clearFrame(leaf);
      leaf.style.transform = turned ? 'rotateY(-180deg)' : 'rotateY(0deg)';
      setZ(leaf, i, turned);
      setLeafVisible(leaf, i);
    }
  }
  function renderSingle() {
    for (var i = 0; i < N; i++) {
      var leaf = leaves[i];
      var turned = i < pos;
      leaf.classList.toggle('is-turned', turned);
      turn.clearFrame(leaf);
      leaf.style.transform = turned ? 'rotateY(-180deg)' : 'rotateY(0deg)';
      leaf.style.zIndex = turned ? (i + 1) : (N - i);
      var near = Math.abs(i - pos) <= 1;
      leaf.style.visibility = near ? 'visible' : 'hidden';
      leaf.style.opacity = (turned && i < pos) ? '0' : '1';
    }
  }

  function setZ(leaf, i, turned) {
    var z = turned ? (i + 1) : (L - i);
    leaf.style.zIndex = z;
  }
  function setLeafVisible(leaf, i) {
    var near = (i >= pos - 2 && i <= pos + 1);
    leaf.style.visibility = near ? 'visible' : 'hidden';
  }

  function updateClosed(p) {
    if (p == null) p = pos;
    if (mode === 'single') { els.book.removeAttribute('data-closed'); return; }
    if (p <= 0) els.book.setAttribute('data-closed', 'front');
    else if (p >= L) els.book.setAttribute('data-closed', 'back');
    else els.book.removeAttribute('data-closed');
  }
  function updateStacks() {
    if (mode === 'single') { els.stackL.style.setProperty('--n', 0); els.stackR.style.setProperty('--n', 0); return; }
    var lN = Math.min(8, pos);
    var rN = Math.min(8, L - pos);
    els.stackL.style.setProperty('--n', lN);
    els.stackR.style.setProperty('--n', rN);
  }

  // ---------- inert / a11y ----------
  function applyInert() {
    var vis = visiblePages(pos);
    var visSet = {};
    vis.forEach(function (pg) { visSet[pg.id] = 1; });
    pages.forEach(function (pg) {
      var on = !!visSet[pg.id];
      setInert(pg.el, !on);
    });
  }
  function setInert(el, on) {
    if (on) { el.setAttribute('inert', ''); el.setAttribute('aria-hidden', 'true'); }
    else { el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); }
  }

  // ---------- live region + status ----------
  function currentTitle() {
    var vis = visiblePages(pos);
    if (pos <= 0 && mode === 'double') return (content.person && content.person.name) || 'Cover';
    var headed = vis.filter(function (p) { return p.headingId; });
    var pick = headed.length ? headed[headed.length - 1] : vis[0];
    return pick ? pick.title : 'Cover';
  }
  function printedRange() {
    var vis = visiblePages(pos);
    var nums = vis.map(function (p) { return p.printed; }).filter(function (n) { return n != null; });
    return nums;
  }
  function announce() {
    if (!els.live) return;
    var msg;
    if (mode === 'double' && pos <= 0) {
      msg = fmt(ui('coverLive', 'Cover: {name}, sketchbook. Press Enter to open.'), { name: (content.person && content.person.name) || '' });
    } else if (mode === 'double' && pos >= L) {
      msg = 'Back cover.';
    } else {
      var nums = printedRange();
      if (nums.length === 2) msg = fmt(ui('pageLive', 'Pages {left} and {right} of {total}: {title}'), { left: nums[0], right: nums[1], total: printedTotal, title: currentTitle() });
      else if (nums.length === 1) msg = fmt(ui('pageStatus', '{title} · {page} of {total}'), { title: currentTitle(), page: nums[0], total: printedTotal });
      else msg = currentTitle();
    }
    els.live.textContent = msg;
    if (els.status) {
      var nums2 = printedRange();
      if (mode === 'double' && pos > 0 && pos < L && nums2.length > 1 && nums2[0] !== nums2[nums2.length - 1]) {
        els.status.textContent = fmt(ui('spreadStatus', '{title} · {left}–{right} of {total}'),
          { title: currentTitle(), left: nums2[0], right: nums2[nums2.length - 1], total: printedTotal });
      } else if (nums2.length && !(mode === 'double' && (pos <= 0 || pos >= L))) {
        els.status.textContent = fmt(ui('pageStatus', '{title} · {page} of {total}'), { title: currentTitle(), page: nums2[0], total: printedTotal });
      } else {
        els.status.textContent = currentTitle();
      }
    }
    var max = (mode === 'single') ? N - 1 : L;
    if (els.prevBtn) els.prevBtn.setAttribute('aria-disabled', pos <= 0 ? 'true' : 'false');
    if (els.nextBtn) els.nextBtn.setAttribute('aria-disabled', pos >= max ? 'true' : 'false');
  }
  function fmt(t, o) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : ''; }); }

  // ---------- event out ----------
  function emit() {
    var detail = current();
    try { els.book.dispatchEvent(new CustomEvent('folio:turn', { detail: detail, bubbles: true })); } catch (e) {}
  }
  function current() {
    var vis = visiblePages(pos);
    var slug = null, sectionId = null;
    vis.forEach(function (p) { if (p.slug) slug = p.slug; if (p.sectionId) sectionId = p.sectionId; });
    return { pos: pos, mode: mode, title: currentTitle(), slug: slug, sectionId: sectionId,
      closed: (mode === 'double' ? (pos <= 0 ? 'front' : (pos >= L ? 'back' : null)) : null),
      pages: vis.map(function (p) { return p.index; }), printed: printedRange(), printedTotal: printedTotal };
  }

  // ---------- arrival choreography ----------
  function arrival() {
    var vis = visiblePages(pos);
    vis.forEach(function (pg) {
      if (seen[pg.id] || motion.reduced()) { pg.el.classList.add('is-arrived', 'no-anim'); return; }
      seen[pg.id] = 1;
      // trigger draw-in by toggling the class on next frame
      pg.el.classList.remove('is-arrived');
      requestAnimationFrame(function () { requestAnimationFrame(function () { pg.el.classList.add('is-arrived'); }); });
    });
  }

  // ---------- images ----------
  // A turn never waits on the network: each frame already reserves its ratio
  // and shows the image's colour, and the picture fades in when it has decoded.
  // Nearby spreads are fetched straight away, the rest of the book when idle.
  function imagesForPos(p) {
    var vis = visiblePages(p);
    var imgs = [];
    vis.forEach(function (pg) { dom.qsa('img', pg.el).forEach(function (im) { imgs.push(im); }); });
    return imgs;
  }
  function hydrate(p) {
    if (p < 0 || p > (mode === 'single' ? N - 1 : L)) return;
    imagesForPos(p).forEach(function (im) {
      var ds = im.getAttribute('data-src');
      if (ds && !im.getAttribute('src')) {
        im.setAttribute('loading', 'eager');
        im.setAttribute('src', ds);
        Folio.media.ready(im);
      }
    });
  }
  function preloadAround() { [pos, pos + 1, pos - 1, pos + 2].forEach(hydrate); }
  var allRequested = false;
  function preloadAll() {
    if (allRequested) return; allRequested = true;
    idle(function () { var max = (mode === 'single') ? N - 1 : L; for (var p = 0; p <= max; p++) hydrate(p); });
  }
  function idle(fn) {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 1500 });
    else setTimeout(fn, 300);
  }
  function prime() { preloadAround(); hydrate(1); hydrate(2); preloadAll(); }

  // ---------- public navigation ----------
  // Relative steps count from where the reader is heading, not from where the
  // page currently is, so quick repeated presses all land (and riffle).
  function step(d, via) {
    // while the cover is still swinging open, a click meant "open", not "and turn again"
    if (state === 'TURNING' && mode === 'double' && pos === 0 && d > 0) return;
    var base = pos;
    if (state === 'TURNING') base = queued ? queued.target : (inflight != null ? inflight : pos);
    go(base + d, { via: via });
  }
  function next() { step(1, 'button'); }
  function prev() { step(-1, 'button'); }

  function go(target, opts) {
    opts = opts || {};
    target = clampPos(target);
    if (instantOnce) { opts.instant = true; instantOnce = false; }
    if (state !== 'IDLE') { queued = { target: target, via: opts.via }; return; }
    if (target === pos) { if (opts.via === 'boot' || opts.instant) settleBoot(); return; }
    hydrate(target);
    if (opts.instant || motion.reduced()) { crossfade(target); return; }
    if (Math.abs(target - pos) > 1) riffle(target, opts);
    else singleTurn(target, opts);
  }

  function settleBoot() { state = 'IDLE'; render(); preloadAround(); }

  // reduced-motion / instant: swap now, soften with a short fade (never a wait)
  function crossfade(target) {
    pos = clampPos(target);
    els.book.classList.remove('is-xfade');
    void els.body.offsetWidth;
    els.book.classList.add('is-xfade');
    render();
    done(target);
  }

  function dur() { return (mode === 'single') ? 460 : 620; }

  function singleTurn(target, opts) {
    state = 'TURNING';
    var forward = target > pos;
    var leafIdx, fromA, toA;
    if (mode === 'double') {
      leafIdx = forward ? pos : (pos - 1);
    } else {
      leafIdx = forward ? pos : (pos - 1);
    }
    var leaf = leaves[leafIdx];
    inflight = target;
    updateClosed(target);     // slide the book open/closed with the turn, not after it
    // reveal neighbours so the page beneath paints
    for (var i = pos - 2; i <= pos + 1; i++) { if (leaves[i]) leaves[i].style.visibility = 'visible'; }
    leaf.style.zIndex = (mode === 'double' ? L : N) + 2;
    leaf.classList.add('is-turning');
    fromA = forward ? 0 : -180; toA = forward ? -180 : 0;
    var anim = turn.animate(leaf, fromA, toA, dur(), motion.ease.turn, els.cast);
    anim.promise.then(function () {
      leaf.classList.remove('is-turning');
      pos = clampPos(target);
      render();
      done(target);
    });
  }

  function riffle(target, opts) {
    state = 'TURNING';
    var forward = target > pos;
    var from = pos, to = clampPos(target);
    var idxs = [];
    if (forward) { for (var i = from; i < to; i++) idxs.push(i); }
    else { for (var j = from - 1; j >= to; j--) idxs.push(j); }
    // at most 5 animate; the rest flip instantly under the stack
    inflight = to;
    updateClosed(to);
    var animated = idxs.slice(0, 5);
    var instant = idxs.slice(5);
    instant.forEach(function (li) {
      var lf = leaves[li];
      lf.classList.toggle('is-turned', forward);
      lf.style.transform = forward ? 'rotateY(-180deg)' : 'rotateY(0deg)';
    });
    var pending = animated.length;
    if (!pending) { pos = to; render(); done(target); return; }
    animated.forEach(function (li, k) {
      var lf = leaves[li];
      lf.style.visibility = 'visible';
      lf.style.zIndex = (mode === 'double' ? L : N) + 2 + (forward ? k : (animated.length - k));
      setTimeout(function () {
        var fromA = forward ? 0 : -180, toA = forward ? -180 : 0;
        turn.animate(lf, fromA, toA, 400, motion.ease.turn, els.cast).promise.then(function () {
          lf.classList.toggle('is-turned', forward);
          if (--pending === 0) { pos = to; render(); done(target); }
        });
      }, k * 55);
    });
  }

  function done(target) {
    state = 'IDLE';
    inflight = null;
    preloadAround();
    if (queued) { var q = queued; queued = null; go(q.target, { via: q.via }); }
  }


  // ---------- focus management ----------
  function focusHeading() {
    var vis = visiblePages(pos);
    var pg = vis.filter(function (p) { return p.headingId; })[0];
    if (!pg) return;
    var head = document.getElementById(pg.headingId);
    if (head) { try { head.focus({ preventScroll: true }); } catch (e) { try { head.focus(); } catch (e2) {} } }
  }

  // ---------- inputs ----------
  function bindInputs() {
    // keyboard at document level
    document.addEventListener('keydown', onKey);
    // controls bar
    var prevBtn = document.querySelector('[data-js="ctrl-prev"]');
    var nextBtn = document.querySelector('[data-js="ctrl-next"]');
    if (prevBtn) prevBtn.addEventListener('click', function () { pendingFocus = true; step(-1, 'button'); });
    if (nextBtn) nextBtn.addEventListener('click', function () { pendingFocus = true; step(1, 'button'); });
    // open-book button (cover)
    var openBtn = document.querySelector('[data-js="open-book"]');
    if (openBtn) openBtn.addEventListener('click', function () { if (pos === 0) { pendingFocus = true; go(1, { via: 'button' }); } });
    // drag
    // a press may begin mid-turn (it becomes a queued tap); a drag needs a settled book
    var canStart = function () { return (state === 'IDLE' || state === 'TURNING') && pos >= 0; };
    detachDrag = turn.drag(els.stage, {
      canStart: canStart,
      hit: hitZone,
      geom: geom,
      canDrag: function () { return state === 'IDLE'; },
      onStart: function (dir) { state = 'DRAGGING'; prepDrag(dir); },
      onMove: function (a, dir) { var leaf = dragLeaf(dir); if (leaf) turn.writeFrame(leaf, a, els.cast); },
      onEnd: onDragEnd,
      onTap: function (dir) { step(dir === 'fwd' ? 1 : -1, 'click'); }
    });
    // wheel (desktop, double, if enabled)
    var wheelOn = !(content.book && content.book.wheelTurns === false);
    if (wheelOn) detachWheel = turn.wheel(els.stage, function (dir) {
      if (state !== 'IDLE') return;
      go(dir === 'fwd' ? pos + 1 : pos - 1, { via: 'wheel' });
    }, function () { return state !== 'IDLE'; });
  }

  var dragging = { dir: null, leaf: null };
  function prepDrag(dir) {
    var leaf = dragLeaf(dir);
    dragging.dir = dir; dragging.leaf = leaf;
    if (!leaf) return;
    for (var i = pos - 2; i <= pos + 1; i++) { if (leaves[i]) leaves[i].style.visibility = 'visible'; }
    leaf.style.zIndex = (mode === 'double' ? L : N) + 2;
    leaf.classList.add('is-turning');
  }
  function dragLeaf(dir) {
    var idx = (dir === 'fwd') ? pos : (pos - 1);
    return leaves[idx] || null;
  }
  function onDragEnd(dir, prog, v) {
    var leaf = dragging.leaf; dragging.leaf = null;
    if (!leaf) { state = 'IDLE'; queued = null; return; }
    var complete = prog > 0.5 || (dir === 'fwd' ? v < -0.45 : v > 0.45);
    var curA = -prog * 180;
    if (complete) {
      var toA = dir === 'fwd' ? -180 : -180; // forward leaf ends at -180 (turned); back leaf also ends turned? no
      // forward: leaf = pos, ends turned (-180). back: leaf = pos-1, snapping to turned means staying turned (-180) = NOT turning.
      // Define: forward complete -> pos+1 (leaf rotates to -180). back complete -> pos-1 (leaf rotates to 0).
      var endA = (dir === 'fwd') ? -180 : 0;
      var d = Math.max(160, 480 * (1 - prog));
      updateClosed(clampPos(dir === 'fwd' ? pos + 1 : pos - 1));
      turn.animate(leaf, curA, endA, d, motion.ease.decel, els.cast).promise.then(function () {
        leaf.classList.remove('is-turning');
        pos = clampPos(dir === 'fwd' ? pos + 1 : pos - 1);
        render(); done(pos);
      });
    } else {
      var restA = (dir === 'fwd') ? 0 : -180;
      var d2 = Math.max(160, 450 * prog);
      turn.animate(leaf, curA, restA, d2, motion.ease.decel, els.cast).promise.then(function () {
        leaf.classList.remove('is-turning');
        render(); state = 'IDLE'; queued = null;
      });
    }
  }

  function hitZone(x, y) {
    var g = geom();
    var rect = els.body.getBoundingClientRect();
    if (y < rect.top || y > rect.bottom) return null;
    if (mode === 'single') {
      if (x > rect.left && pos < N - 1 && x > rect.left + rect.width * 0.25) return 'fwd';
      if (x < rect.right && pos > 0 && x < rect.left + rect.width * 0.5) return 'back';
      return (pos < N - 1) ? 'fwd' : (pos > 0 ? 'back' : null);
    }
    var mid = g.spineX;
    // forward: outer 40% of right page; back: outer 40% of left page
    if (x > mid) {
      if (pos >= L) return null;
      if (x > rect.right - rect.width * 0.5 * 0.5) return 'fwd'; // outer ~40% of right half
      return 'fwd';
    } else {
      if (pos <= 0) return null;
      return 'back';
    }
  }
  function geom() {
    var rect = els.body.getBoundingClientRect();
    if (mode === 'single') return { spineX: rect.left, W: rect.width };
    return { spineX: rect.left + rect.width / 2, W: rect.width / 2 };
  }

  function onKey(e) {
    if (e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (document.querySelector('dialog[open]')) return;
    var k = e.key;
    if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); step(1, 'key'); afterKeyFocus(); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); step(-1, 'key'); afterKeyFocus(); }
    else if (k === 'Home') { e.preventDefault(); goToSection('contents', 'key'); }
    else if (k === 'End') { e.preventDefault(); goToSection('contact', 'key'); }
  }
  var pendingFocus = false;
  function afterKeyFocus() { pendingFocus = true; }

  // move focus after a keyboard/button/tab/contents turn
  function hookFocusAfterTurn() {
    els.book.addEventListener('folio:turn', function () {
      if (pendingFocus) { pendingFocus = false; focusHeading(); }
    });
  }

  // ---------- resize / mode switch ----------
  function bindResize() {
    var t = null;
    window.addEventListener('resize', function () {
      if (t) clearTimeout(t);
      t = setTimeout(function () {
        var want = pickMode();
        if (want === mode) return;
        if (state !== 'IDLE') { setTimeout(arguments.callee, 120); return; }
        switchMode(want);
      }, 180);
    });
  }
  function switchMode(want) {
    // keep current page focus: map pos
    var keepPageIdx;
    if (mode === 'double') keepPageIdx = leftRight(pos).right != null ? leftRight(pos).right : (leftRight(pos).left || 0);
    else keepPageIdx = pos;
    layout(want);
    pos = posForPage(keepPageIdx);
    render();
  }

  // ---------- navigation by route ----------
  function goToPageIndex(pageIdx, via) { go(posForPage(pageIdx), { via: via }); }
  function goToSection(sectionId, via) {
    var pg = pages.filter(function (p) { return p.sectionId === sectionId && p.headingId; })[0]
      || pages.filter(function (p) { return p.id === sectionId; })[0];
    if (sectionId === 'contents') pg = pages.filter(function (p) { return p.kind === 'contents'; })[0];
    if (!pg) return;
    pendingFocus = (via === 'key' || via === 'tab' || via === 'contents' || via === 'button');
    go(posForPage(pg.index), { via: via });
  }
  function goToSlug(slug, via) {
    var pg = pages.filter(function (p) { return p.slug === slug && p.kind === 'project-l'; })[0];
    if (!pg) return false;
    pendingFocus = (via === 'key' || via === 'tab' || via === 'contents');
    go(posForPage(pg.index), { via: via });
    return true;
  }

  // open the book from the cover (intro or user)
  function openFromCover() { go(1, { via: 'open' }); }

  Folio.book = {
    init: init, layout: layout, go: go, next: next, prev: prev, current: current,
    goToPageIndex: goToPageIndex, goToSection: goToSection, goToSlug: goToSlug,
    openFromCover: openFromCover, render: render, pages: function () { return pages; },
    pos: function () { return pos; }, mode: function () { return mode; },
    hookFocusAfterTurn: hookFocusAfterTurn, preloadAround: preloadAround, prime: prime,
    instantNext: function (on) { instantOnce = on !== false; },
    el: function () { return els.book; }
  };
})(window.Folio = window.Folio || {});
