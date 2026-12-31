/* == Folio.decor ==
   Builds every scrapbook decoration as inline SVG / styled DOM from path data
   in JS (no external sprite, so file:// works). A seeded PRNG keyed on a slug
   makes each page look hand-placed but identical on every load. Everything is
   aria-hidden unless it carries real content text (stickers, annotations). */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var h = dom.h;

  // --- seeded PRNG (mulberry32) keyed by a string ---
  function hashStr(s) {
    var hsh = 2166136261 >>> 0;
    s = String(s || 'seed');
    for (var i = 0; i < s.length; i++) { hsh ^= s.charCodeAt(i); hsh = Math.imul(hsh, 16777619); }
    return hsh >>> 0;
  }
  function rng(seed) {
    var a = hashStr(seed);
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // helper: random float in [min,max] and int
  function between(r, min, max) { return min + r() * (max - min); }

  // ------------------------------------------------------------------
  // DOODLE PATH DATA  (viewBox 0 0 100 100, pathLength=1 for draw-in)
  // Drawn in pencil/ink stroke. Rough, hand-drawn single strokes.
  // ------------------------------------------------------------------
  var DOODLES = {
    star: { vb: '0 0 100 100', d: 'M50 8 L61 38 L94 39 L67 59 L77 92 L50 72 L23 92 L33 59 L6 39 L39 38 Z' },
    sparkle: { vb: '0 0 100 100', d: 'M50 10 C54 38 62 46 90 50 C62 54 54 62 50 90 C46 62 38 54 10 50 C38 46 46 38 50 10 Z' },
    swirl: { vb: '0 0 100 100', d: 'M20 60 C20 40 40 30 55 38 C70 46 68 68 52 70 C40 71 36 58 46 54' },
    heart: { vb: '0 0 100 100', d: 'M50 84 C18 62 12 40 26 28 C38 18 50 30 50 38 C50 30 62 18 74 28 C88 40 82 62 50 84 Z' },
    underline: { vb: '0 0 200 16', d: 'M4 10 C50 4 90 3 120 8 S185 13 196 5', preserve: 'none' },
    circle: { vb: '0 0 120 100', d: 'M60 10 C92 10 112 30 110 52 C108 78 78 92 52 90 C24 88 8 66 12 44 C16 24 36 12 62 12' },
    arrow: { vb: '0 0 120 80', d: 'M8 20 C40 10 80 18 104 46 M104 46 L86 40 M104 46 L96 26' },
    'arrow-curve': { vb: '0 0 120 90', d: 'M10 14 C8 54 40 74 96 66 M96 66 L80 70 M96 66 L88 50' },
    sun: { vb: '0 0 100 100', d: 'M50 32 A18 18 0 1 0 50.1 32 M50 6 V16 M50 84 V94 M6 50 H16 M84 50 H94 M18 18 L26 26 M74 74 L82 82 M82 18 L74 26 M26 74 L18 82' },
    cup: { vb: '0 0 100 100', d: 'M24 36 H70 V62 C70 74 60 82 47 82 C34 82 24 74 24 62 Z M70 44 C84 44 86 60 72 62 M34 22 C30 28 38 30 34 36 M48 20 C44 26 52 28 48 34' },
    leaf: { vb: '0 0 100 100', d: 'M28 78 C28 40 56 20 82 20 C82 54 58 80 30 78 M34 70 C48 56 64 44 78 34' },
    squiggle: { vb: '0 0 120 40', d: 'M6 24 C18 6 30 42 44 22 S70 6 84 24 S110 38 116 18', preserve: 'none' },
    flower: { vb: '0 0 100 100', d: 'M50 50 m0 -16 a16 16 0 1 0 0.1 0 M50 34 C44 22 56 22 50 34 M66 50 C78 44 78 56 66 50 M50 66 C56 78 44 78 50 66 M34 50 C22 56 22 44 34 50 M50 58 V88 M50 72 C40 66 36 78 50 80' },
    check: { vb: '0 0 100 100', d: 'M18 52 L42 78 L86 20' },
    fish: { vb: '0 0 120 70', d: 'M12 36 C34 10 78 10 96 36 C78 62 34 62 12 36 M96 36 L116 20 M96 36 L116 52 M30 32 a2 2 0 1 0 0.1 0' }
  };

  function doodle(name, opts) {
    opts = opts || {};
    var d = DOODLES[name] || DOODLES.star;
    var el = dom.svg({
      viewBox: d.vb,
      'class': 'c-doodle c-doodle--' + name,
      preserve: d.preserve || 'xMidYMid meet',
      paths: [{ d: d.d, stroke: opts.stroke || 'var(--pencil)', width: opts.width || 2.2,
        cap: 'round', join: 'round', pathLength: 1 }]
    });
    el.classList.add('is-doodle');
    return el;
  }

  // ------------------------------------------------------------------
  // TAPE  — translucent strip with torn/zig ends
  // ------------------------------------------------------------------
  function tape(colour, r) {
    var fam = colour || 'mustard';
    var rot = r ? between(r, -4, 4) : 0;
    var el = h('span', { class: 'c-tape c-tape--' + fam, 'aria-hidden': 'true' });
    el.style.setProperty('--r', rot.toFixed(2) + 'deg');
    return el;
  }

  // ------------------------------------------------------------------
  // FRAMES — wrap a media element in a scrapbook frame
  // kind: polaroid | tape | pin | clip | device | plain
  // ------------------------------------------------------------------
  function pushpin() {
    return dom.svg({
      viewBox: '0 0 40 48', 'class': 'c-pin__svg',
      paths: [
        { tag: 'circle', cx: 20, cy: 14, r: 11, fill: 'var(--accent)', stroke: 'rgb(0 0 0 / .25)', width: 1 },
        { tag: 'circle', cx: 16, cy: 10, r: 3.4, fill: 'rgb(255 255 255 / .55)' },
        { d: 'M20 25 L20 46', stroke: 'rgb(0 0 0 / .45)', width: 2.4, cap: 'round' }
      ]
    });
  }
  function paperclip() {
    // front part of clip (drawn over the image)
    return dom.svg({
      viewBox: '0 0 40 70', 'class': 'c-clip__svg',
      paths: [{ d: 'M26 8 C26 4 14 4 14 10 L14 52 C14 62 30 62 30 50 L30 16 C30 10 20 10 20 16 L20 48',
        stroke: 'var(--clip-metal, #9aa0a8)', width: 3, cap: 'round' }]
    });
  }
  function deviceFrame(kind) {
    if (kind === 'browser') {
      return dom.svg({
        viewBox: '0 0 200 150', 'class': 'c-device__ink', preserve: 'none',
        paths: [
          { d: 'M8 14 C6 10 10 7 16 7 L186 8 C193 7 195 12 194 18 L193 138 C194 144 189 146 183 145 L15 144 C9 145 6 141 7 135 Z',
            stroke: 'var(--ink)', width: 2, cap: 'round', join: 'round' },
          { d: 'M8 30 L193 31', stroke: 'var(--ink)', width: 1.6 },
          { tag: 'circle', cx: 20, cy: 19, r: 3, fill: 'none', stroke: 'var(--ink)', width: 1.4 },
          { tag: 'circle', cx: 32, cy: 19, r: 3, fill: 'none', stroke: 'var(--ink)', width: 1.4 },
          { tag: 'circle', cx: 44, cy: 19, r: 3, fill: 'none', stroke: 'var(--ink)', width: 1.4 }
        ]
      });
    }
    return dom.svg({
      viewBox: '0 0 120 230', 'class': 'c-device__ink', preserve: 'none',
      paths: [
        { d: 'M18 6 C8 6 6 16 7 26 L8 204 C7 216 14 224 26 223 L96 224 C108 224 114 216 113 204 L112 24 C113 14 108 6 98 7 Z',
          stroke: 'var(--ink)', width: 2.2, cap: 'round', join: 'round' },
        { d: 'M48 15 L74 16', stroke: 'var(--ink)', width: 2, cap: 'round' },
        { d: 'M46 214 C52 220 70 220 76 214', stroke: 'var(--ink)', width: 1.6, cap: 'round' }
      ]
    });
  }

  // image: Folio content Image (+ frame, caption). opts: {media:{...}}
  function frame(image, kind, r, opts) {
    opts = opts || {};
    kind = kind || 'plain';
    var rot = (r ? between(r, -4.5, 4.5) : 0);
    var fig = h('figure', { class: 'c-frame c-frame--' + kind, 'data-frame': kind });
    fig.style.setProperty('--r', rot.toFixed(2) + 'deg');

    var mediaEl = Folio.media.create(image, opts.media || {});
    mediaEl.classList.add('c-frame__media');

    if (kind === 'device') {
      var ratio = Folio.media.parseRatio(image && image.aspectRatio);
      var dkind = (ratio && (ratio.w / ratio.h) < 0.85) ? 'phone' : 'browser';
      fig.classList.add('c-frame--device-' + dkind);
      fig.appendChild(mediaEl);
      fig.appendChild(deviceFrame(dkind));
    } else if (kind === 'pin') {
      fig.appendChild(mediaEl);
      var pin = h('span', { class: 'c-pin', 'aria-hidden': 'true' }); pin.appendChild(pushpin());
      fig.appendChild(pin);
    } else if (kind === 'clip') {
      fig.appendChild(mediaEl);
      var clip = h('span', { class: 'c-clip', 'aria-hidden': 'true' }); clip.appendChild(paperclip());
      fig.appendChild(clip);
    } else if (kind === 'tape') {
      fig.appendChild(mediaEl);
      fig.appendChild(tape(opts.tape, r));
      if (r && r() > 0.5) { var t2 = tape(opts.tape2 || opts.tape, r); t2.classList.add('c-tape--br'); fig.appendChild(t2); }
    } else {
      fig.appendChild(mediaEl);
    }

    if (image && image.caption) {
      var cap = h('figcaption', { class: 'c-frame__caption', text: image.caption });
      fig.appendChild(cap);
    }
    return fig;
  }

  // ------------------------------------------------------------------
  // STICKERS — carry content text. shape: circle | star | label | stamp
  // ------------------------------------------------------------------
  function sticker(spec, r) {
    var shape = spec.shape || 'circle';
    var colour = spec.color || 'mustard';
    var rot = r ? between(r, -8, 8) : 0;
    var el = h('span', { class: 'c-sticker c-sticker--' + shape + ' c-sticker--' + colour });
    el.style.setProperty('--r', rot.toFixed(2) + 'deg');
    el.classList.add('is-sticker');
    if (shape === 'star') {
      var s = doodle('star', { stroke: 'none' });
      s.classList.remove('is-doodle');
    }
    el.appendChild(h('span', { class: 'c-sticker__text', text: spec.text || '' }));
    return el;
  }

  // ------------------------------------------------------------------
  // STICKY NOTE
  // ------------------------------------------------------------------
  function note(text, r) {
    var rot = r ? between(r, -3, 3) : -1.5;
    var el = h('div', { class: 'c-note' });
    el.style.setProperty('--r', rot.toFixed(2) + 'deg');
    el.appendChild(h('span', { class: 'c-note__text', text: text }));
    return el;
  }

  // ------------------------------------------------------------------
  // ANNOTATION — handwritten text + hand-drawn arrow
  // arrow preset: curve-left | curve-right | down | loop | straight
  // ------------------------------------------------------------------
  var ARROWS = {
    'curve-left':  'M86 10 C40 8 10 26 14 60 M14 60 L10 44 M14 60 L26 50',
    'curve-right': 'M14 10 C60 8 90 26 86 60 M86 60 L72 50 M86 60 L90 44',
    'down':        'M50 6 C44 30 56 46 50 76 M50 76 L40 62 M50 76 L60 62',
    'loop':        'M20 20 C70 0 80 50 40 50 C18 50 24 24 44 30 M44 30 L30 24 M44 30 L40 42',
    'straight':    'M8 30 L84 30 M84 30 L70 22 M84 30 L70 38'
  };
  function annotation(text, arrow) {
    var el = h('div', { class: 'c-annotation' });
    el.appendChild(h('span', { class: 'c-annotation__text', text: text }));
    var svg = dom.svg({
      viewBox: '0 0 100 80', 'class': 'c-annotation__arrow',
      paths: [{ d: ARROWS[arrow] || ARROWS['curve-left'], stroke: 'var(--accent)', width: 2.4,
        cap: 'round', join: 'round', pathLength: 1 }]
    });
    svg.classList.add('is-doodle');
    el.appendChild(svg);
    return el;
  }

  // ------------------------------------------------------------------
  // SIGNATURE — stroke-draw-in name (cover + contact letter)
  // ------------------------------------------------------------------
  function signature(name, cls) {
    var el = h('span', { class: 'c-signature ' + (cls || ''), 'aria-hidden': 'true', text: name || '' });
    return el;
  }

  Folio.decor = {
    rng: rng, between: between,
    doodle: doodle, tape: tape, frame: frame, sticker: sticker,
    note: note, annotation: annotation, signature: signature,
    DOODLES: DOODLES
  };
})(window.Folio = window.Folio || {});
