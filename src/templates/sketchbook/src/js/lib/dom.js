/* == Folio.dom ==
   Safe DOM helpers. Nothing here ever uses innerHTML with content strings.
   h(tag, attrs, children) builds elements; richText() renders RichText;
   safeUrl() allow-lists URL schemes; icon()/svg build inline SVG.

   PORTFOLIO MAKER DIFF (vs parent c:\Users\risha\Desktop\portfolio\js\lib\dom.js):
   one 6-line hook in h()'s `text` branch tags an element with data-pm when its
   exact text matches a registered source string (window.__PM_SRC, defined only
   in the editor preview). This is the only change to this file (design-spec D.6). */
(function (Folio) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // Allow only safe URL schemes. Returns a safe string, or "" if rejected.
  function safeUrl(url) {
    if (url == null) return '';
    var s = String(url).trim();
    if (s === '') return '';
    // Relative, hash and protocol-relative-to-page paths are fine.
    if (s[0] === '#' || s[0] === '/' || s[0] === '.') return s;
    // No scheme at all (e.g. "assets/x.svg") is relative -> fine.
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
    // Has a scheme: only allow http(s) and mailto.
    if (/^(https?:|mailto:)/i.test(s)) return s;
    console.warn('Folio.dom.safeUrl dropped an unsafe URL:', s);
    return '';
  }

  // Create an element. attrs: {class, id, text, html?NO, data-*, aria-*, on*}
  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'text') {
          el.textContent = v;
          if (window.__PM_SRC) window.__PM_SRC.tag(el, v); // PM diff (D.6)
          return;
        }
        if (k === 'class' || k === 'className') { el.className = v; return; }
        if (k === 'html') { console.warn('Folio.dom.h ignored an "html" attr (unsafe)'); return; }
        if (k === 'href' || k === 'src') { var u = safeUrl(v); if (u) el.setAttribute(k, u); return; }
        if (k.slice(0, 2) === 'on' && typeof v === 'function') { el.addEventListener(k.slice(2), v); return; }
        if (v === true) { el.setAttribute(k, ''); return; }
        el.setAttribute(k, v);
      });
    }
    append(el, children);
    return el;
  }

  function append(el, children) {
    if (children == null) return;
    if (Array.isArray(children)) { children.forEach(function (c) { append(el, c); }); return; }
    if (children instanceof Node) { el.appendChild(children); return; }
    el.appendChild(document.createTextNode(String(children)));
  }

  // RichText: a string, or an array of strings and {text, href} link objects.
  // Appends text nodes and <a> elements into `node`. Never parses HTML.
  function richText(node, rt) {
    if (rt == null) return node;
    var parts = Array.isArray(rt) ? rt : [rt];
    parts.forEach(function (part) {
      if (part == null) return;
      if (typeof part === 'string') { node.appendChild(document.createTextNode(part)); return; }
      if (typeof part === 'object' && part.text != null) {
        var url = safeUrl(part.href);
        if (url) {
          var a = h('a', { href: url, class: 'c-link' }, part.text);
          if (/^https?:/i.test(url)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
          node.appendChild(a);
        } else {
          node.appendChild(document.createTextNode(String(part.text)));
        }
        return;
      }
      node.appendChild(document.createTextNode(String(part)));
    });
    return node;
  }

  // --- Inline SVG icons (no external sprite; file:// safe) ---
  // 24x24 viewBox path data. Decorative by default (aria-hidden).
  var ICONS = {
    instagram: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7zm5 3.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17.5 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2z',
    linkedin: 'M4.98 3.5A2.5 2.5 0 1 1 0 3.5a2.5 2.5 0 0 1 4.98 0zM.5 8h4V23h-4V8zM8 8h3.8v2.05h.05c.53-1 1.82-2.05 3.75-2.05C19.6 8 21 10 21 13.6V23h-4v-8.2c0-1.95-.03-4.46-2.72-4.46-2.72 0-3.14 2.13-3.14 4.32V23H8V8z',
    dribbble: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.5 4.6a8 8 0 0 1 1.8 5c-.26-.06-2.9-.6-5.56-.26-.06-.13-.11-.27-.17-.4-.17-.4-.35-.8-.55-1.18 2.95-1.2 4.3-2.94 4.48-3.16zM12 4a8 8 0 0 1 5.2 1.93c-.15.2-1.35 1.83-4.2 2.9A41 41 0 0 0 9.9 4.37 8 8 0 0 1 12 4zM7.7 5.15c.2.27 1.67 2.3 3.07 4.55-3.9 1.03-7.32 1-7.7 1a8 8 0 0 1 4.63-5.55zM4 12v-.2c.37 0 4.4.05 8.56-1.2.24.47.47.95.68 1.43l-.33.1c-4.3 1.4-6.56 5.2-6.75 5.52A8 8 0 0 1 4 12zm8 8a8 8 0 0 1-4.9-1.68c.15-.3 1.65-3.2 6.36-4.84 1.67 4.33 1.9 5.93 1.98 6.2A8 8 0 0 1 12 20zm5.3-1.56c-.08-.5-.44-2.4-1.97-6.1 2.5-.4 4.68.25 4.95.34A8 8 0 0 1 17.3 18.44z',
    behance: 'M8.2 7.3c.63 0 1.2.06 1.72.17.5.1.94.3 1.3.55.35.26.62.6.82 1.02.18.42.28.94.28 1.55 0 .66-.15 1.2-.45 1.64-.3.43-.74.78-1.33 1.05.8.23 1.4.64 1.8 1.22.4.58.6 1.28.6 2.1 0 .66-.13 1.24-.38 1.72-.26.5-.6.9-1.04 1.2-.43.32-.93.55-1.5.7-.56.14-1.14.21-1.73.21H2V7.3h6.2zm-.37 4.25c.52 0 .95-.12 1.28-.37.33-.25.5-.65.5-1.2 0-.3-.06-.56-.17-.75a1.2 1.2 0 0 0-.46-.46 1.9 1.9 0 0 0-.65-.23 4 4 0 0 0-.77-.07H5v3.08h2.83zm.16 4.47c.3 0 .58-.03.84-.09.26-.06.5-.16.68-.3.2-.14.35-.33.47-.56.1-.24.16-.53.16-.88 0-.68-.2-1.17-.57-1.46-.38-.3-.9-.44-1.53-.44H5v3.73h2.99zM15.7 15.8c.27.26.65.4 1.16.4.36 0 .68-.1.95-.28.26-.18.42-.38.48-.58h1.98c-.32 1-.8 1.7-1.46 2.14-.65.43-1.44.64-2.37.64a4.6 4.6 0 0 1-1.72-.3 3.5 3.5 0 0 1-1.3-.87 3.9 3.9 0 0 1-.82-1.36 5 5 0 0 1-.29-1.75c0-.62.1-1.2.3-1.73a4 4 0 0 1 2.14-2.26 4.3 4.3 0 0 1 1.7-.33c.7 0 1.3.14 1.82.4.52.28.94.64 1.27 1.1.33.46.56.98.7 1.57.14.58.19 1.2.14 1.84h-5.74c0 .64.18 1.1.44 1.37zM17.7 11.3c-.22-.23-.57-.36-1.03-.36-.3 0-.56.05-.76.16-.2.1-.36.23-.48.38-.12.16-.2.32-.25.5-.04.17-.07.32-.08.46h3.2c-.05-.5-.22-.86-.6-1.14zM14.5 8.1h4v.97h-4V8.1z',
    github: 'M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48l-.01-1.7c-2.78.6-3.37-1.34-3.37-1.34-.46-1.16-1.11-1.47-1.11-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.9.83.1-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.26-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.9-1.29 2.74-1.02 2.74-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85l-.01 2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z',
    x: 'M18.24 2.25h3.3l-7.2 8.24L23 21.75h-6.64l-5.2-6.8-5.95 6.8H1.9l7.7-8.8L1.4 2.25h6.8l4.7 6.22 5.34-6.22zm-1.16 17.5h1.83L7.03 4.13H5.06l12.02 15.62z',
    mastodon: 'M21.3 14.5c-.3 1.5-2.6 3.2-5.3 3.5-1.4.2-2.8.3-4.2.25-2.3-.1-4.1-.55-4.1-.55v.63c.3 2.1 2.1 2.23 3.8 2.3 1.7.05 3.23-.43 3.23-.43l.07 1.55s-1.2.64-3.33.76c-1.18.06-2.64-.03-4.34-.48-3.68-.98-4.32-4.9-4.42-8.88-.03-1.18-.01-2.3-.01-3.23 0-4.08 2.67-5.28 2.67-5.28C6.68 1.97 9 1.76 11.4 1.74h.06c2.4.02 4.72.23 6.06.86 0 0 2.67 1.2 2.67 5.28 0 0 .03 3-.37 5.12zM17.8 8.2v5.1h-2V8.35c0-1.04-.44-1.57-1.32-1.57-.97 0-1.46.63-1.46 1.87v2.72h-2V8.65c0-1.24-.49-1.87-1.46-1.87-.88 0-1.32.53-1.32 1.57v4.95h-2V8.2c0-1.04.27-1.86.8-2.47.55-.6 1.26-.92 2.15-.92 1.03 0 1.8.4 2.32 1.18l.5.83.5-.83c.52-.79 1.3-1.18 2.32-1.18.89 0 1.6.32 2.15.92.53.6.8 1.43.8 2.47z',
    bluesky: 'M12 10.8C10.9 8.6 7.9 4.6 5.1 2.9 2.4 1.3 1.4 1.6.8 1.9.1 2.3 0 3.4 0 4l.3 5.4c.1 1.3.9 4.3 4.9 4.6.6 0 .7.1 0 .2-1.9.3-3.6 1-1.4 3.5 2.4 2.6 3.3-.6 3.8-1.6.4-.9.6-1.5.9-1.5s.5.6.9 1.5c.5 1 1.4 4.2 3.8 1.6 2.2-2.5.5-3.2-1.4-3.5-.7-.1-.6-.2 0-.2 4-.3 4.8-3.3 4.9-4.6L24 4c0-.6-.1-1.7-.8-2.1-.6-.3-1.6-.6-4.3 1C16.1 4.6 13.1 8.6 12 10.8z',
    vimeo: 'M22 7.4c-.1 2.2-1.6 5.2-4.6 9-3.1 4-5.7 6-7.8 6-1.3 0-2.5-1.2-3.4-3.7L4.4 12c-.7-2.5-1.4-3.7-2.2-3.7-.2 0-.8.3-1.7 1L0 8c1-1 2-1.9 3-2.9C4.4 4 5.4 3.4 6 3.3c1.5-.1 2.5.9 2.8 3.1.4 2.4.7 3.8.8 4.4.5 2 1 3 1.5 3 .4 0 1-.6 1.9-1.9.8-1.3 1.3-2.2 1.4-2.9.2-1.4-.4-2.1-1.6-2.1-.6 0-1.2.1-1.8.4 1.2-3.9 3.4-5.8 6.7-5.7 2.4.1 3.6 1.7 3.5 4.7z',
    website: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-2.95a15.7 15.7 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.9 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14a7.96 7.96 0 0 1 0-4h3.38a16.6 16.6 0 0 0 0 4H4.26zm.84 2h2.95c.35 1.3.82 2.5 1.38 3.56A8.03 8.03 0 0 1 5.1 16zm2.95-8H5.1a8.03 8.03 0 0 1 4.33-3.56A15.7 15.7 0 0 0 8.05 8zM12 19.96A13.6 13.6 0 0 1 10.09 16h3.82A13.6 13.6 0 0 1 12 19.96zM14.34 14H9.66a14.8 14.8 0 0 1 0-4h4.68a14.8 14.8 0 0 1 0 4zm.23 5.56c.56-1.06 1.03-2.26 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14a16.6 16.6 0 0 0 0-4h3.38a7.96 7.96 0 0 1 0 4h-3.38z',
    'arrow-right': 'M4 12h14M13 6l6 6-6 6',
    'arrow-left': 'M20 12H6M11 18l-6-6 6-6',
    'arrow-down': 'M12 4v14M6 13l6 6 6-6',
    external: 'M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5',
    menu: 'M4 7h16M4 12h16M4 17h16',
    close: 'M6 6l12 12M18 6L6 18',
    sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
    moon: 'M21 12.8A8.5 8.5 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
    check: 'M20 6L9 17l-5-5',
    copy: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1'
  };
  // filled-icon set (brand glyphs) uses fill; line set uses stroke
  var FILLED = { instagram: 1, linkedin: 1, dribbble: 1, behance: 1, github: 1, x: 1, mastodon: 1, bluesky: 1, vimeo: 1, website: 1, moon: 1 };

  function icon(name, size) {
    var d = ICONS[name] || ICONS.website;
    var filled = FILLED[name];
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', size || 20);
    svg.setAttribute('height', size || 20);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'c-icon');
    var path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    if (filled) { path.setAttribute('fill', 'currentColor'); }
    else {
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '2');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
    }
    svg.appendChild(path);
    return svg;
  }

  function hasIcon(name) { return Object.prototype.hasOwnProperty.call(ICONS, name); }

  // Generic inline-SVG builder for decorations. spec: {viewBox, w, h, class,
  // paths:[{d, stroke?, fill?, width?, cap?, dash?, pathLength?}], extra:[nodes]}
  // Returns an <svg> that is decorative (aria-hidden) by default.
  function svg(spec) {
    spec = spec || {};
    var el = document.createElementNS(SVG_NS, 'svg');
    el.setAttribute('viewBox', spec.viewBox || '0 0 100 100');
    if (spec.w) el.setAttribute('width', spec.w);
    if (spec.h) el.setAttribute('height', spec.h);
    if (spec.preserve) el.setAttribute('preserveAspectRatio', spec.preserve);
    el.setAttribute('class', spec['class'] || 'c-svg');
    if (!spec.labelled) { el.setAttribute('aria-hidden', 'true'); el.setAttribute('focusable', 'false'); }
    (spec.paths || []).forEach(function (p) {
      if (!p) return;
      var node = document.createElementNS(SVG_NS, p.tag || 'path');
      if (p.d) node.setAttribute('d', p.d);
      Object.keys(p).forEach(function (k) {
        if (k === 'tag' || k === 'd') return;
        var map = { stroke: 'stroke', fill: 'fill', width: 'stroke-width', cap: 'stroke-linecap',
          join: 'stroke-linejoin', dash: 'stroke-dasharray', pathLength: 'pathLength',
          cx: 'cx', cy: 'cy', r: 'r', x: 'x', y: 'y', rx: 'rx', ry: 'ry',
          x1: 'x1', y1: 'y1', x2: 'x2', y2: 'y2', opacity: 'opacity', transform: 'transform',
          points: 'points', 'class': 'class' };
        var attr = map[k] || k;
        node.setAttribute(attr, p[k]);
      });
      if (p.fill == null && p.tag !== 'circle' && p.tag !== 'rect' && !('points' in p)) node.setAttribute('fill', 'none');
      el.appendChild(node);
    });
    (spec.extra || []).forEach(function (n) { if (n) el.appendChild(n); });
    return el;
  }

  // visually-hidden helper text node
  function vh(text) { return h('span', { class: 'u-visually-hidden', text: text }); }

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  Folio.dom = {
    qs: qs, qsa: qsa, h: h, append: append, richText: richText,
    safeUrl: safeUrl, icon: icon, hasIcon: hasIcon, svg: svg, vh: vh, clear: clear, SVG_NS: SVG_NS
  };
})(window.Folio = window.Folio || {});
