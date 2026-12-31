/* == Folio.media ==
   Builds every image as a reserved-ratio frame with a colour skeleton. The
   <img> is revealed only after it has loaded and decoded, so no half-painted
   image is ever shown. ready() resolves on load OR error, so the intro wait
   never hangs. On error the frame keeps its colour and shows a small label. */
(function (Folio) {
  'use strict';

  var h = function () { return Folio.dom.h.apply(null, arguments); };
  var DEFAULT_RATIO = '4/3';

  function parseRatio(ar) {
    if (typeof ar === 'string' && /^\s*\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?\s*$/.test(ar)) {
      var m = ar.split('/');
      var w = parseFloat(m[0]); var hgt = parseFloat(m[1]);
      if (w > 0 && hgt > 0) return { w: w, h: hgt, str: w + ' / ' + hgt };
    }
    return null;
  }

  function uiText(key, fallback) {
    try {
      var c = window.CONTENT;
      if (c && c.ui && typeof c.ui[key] === 'string') return c.ui[key];
    } catch (e) {}
    return fallback;
  }

  // image: {src, alt, aspectRatio, color, decorative, caption}
  // opts: {eager, priority, decorative (force), figure, withCaption}
  function create(image, opts) {
    opts = opts || {};
    image = image || {};
    var r = parseRatio(image.aspectRatio) || parseRatio(DEFAULT_RATIO);
    var decorative = opts.decorative || image.decorative === true;
    var alt = decorative ? '' : (image.alt != null ? String(image.alt) : '');
    var color = image.color || '';

    var hasCaption = opts.withCaption && image.caption;
    var frame = h(hasCaption ? 'figure' : 'div', { class: 'c-media is-loading' });
    frame.style.setProperty('aspect-ratio', r.str);
    if (color) frame.style.setProperty('--media-color', color);

    var img = document.createElement('img');
    img.className = 'c-media__img';
    img.setAttribute('alt', alt);
    img.setAttribute('width', Math.round(r.w * 100));
    img.setAttribute('height', Math.round(r.h * 100));
    img.setAttribute('decoding', 'async');
    img.setAttribute('loading', opts.eager ? 'eager' : 'lazy');
    if (opts.priority) img.setAttribute('fetchpriority', 'high');
    var src = Folio.dom.safeUrl(image.src);
    // store alt on the frame too, for the error state's role=img label
    if (alt) frame.setAttribute('data-alt', alt);

    // Deferred images (book preloading): hold the src in data-src and do NOT
    // start the ready lifecycle until book.ensurePos() hydrates them. This keeps
    // initial network requests to the first spread / near spreads only.
    var deferred = opts.defer || (Folio.media.DEFER && !opts.eager);
    if (src && deferred) { img.setAttribute('data-src', src); }
    else if (src) { img.setAttribute('src', src); }

    frame.appendChild(img);

    if (hasCaption) {
      frame.appendChild(h('figcaption', { class: 'c-media__caption', text: image.caption }));
    }

    // begin the ready lifecycle (skipped for deferred images)
    if (!deferred) ready(img);
    return frame;
  }

  // Resolve when the image is visually ready (loaded + decoded) OR on error.
  // Adds .is-loaded (fade-in) on success, .is-error (styled block) on failure.
  function ready(img) {
    if (img.__folioReady) return img.__folioReady;
    var frame = img.parentNode;
    var p = new Promise(function (resolve) {
      var settled = false;
      function finish() { if (!settled) { settled = true; resolve(); } }

      function onLoad() {
        var decodeP = (typeof img.decode === 'function') ? img.decode() : Promise.resolve();
        Promise.resolve(decodeP).then(markLoaded, markLoaded);
      }
      function markLoaded() {
        if (frame) { frame.classList.remove('is-loading'); }
        img.classList.add('is-loaded');
        finish();
      }
      function onError() {
        if (frame) {
          frame.classList.remove('is-loading');
          frame.classList.add('is-error');
          var alt = frame.getAttribute('data-alt');
          if (alt) { frame.setAttribute('role', 'img'); frame.setAttribute('aria-label', alt); }
          frame.appendChild(h('span', { class: 'c-media__error', text: uiText('imageUnavailable', 'Image unavailable') }));
          if (img.parentNode) img.parentNode.removeChild(img);
        }
        finish();
      }

      if (!img.getAttribute('src')) { onError(); return; }
      if (img.complete && img.naturalWidth > 0) { onLoad(); return; }
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) {
        // completed but failed
        onError(); return;
      }
      img.addEventListener('load', onLoad, { once: true });
      img.addEventListener('error', onError, { once: true });
      // per-image failsafe: stop the shimmer after 10s, keep colour, leave img
      setTimeout(function () {
        if (!settled && frame) { frame.classList.remove('is-loading'); }
      }, 10000);
    });
    img.__folioReady = p;
    return p;
  }

  Folio.media = { create: create, ready: ready, parseRatio: parseRatio, DEFER: false };
})(window.Folio = window.Folio || {});
