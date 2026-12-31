/* == Folio.validate ==
   Checks the shape of window.CONTENT and console.warn()s problems with their
   path (e.g. "CONTENT.projects[2].cover.alt is missing"). It NEVER throws and
   always returns a content object, so one bad field can't blank the page.
   Also exposes Folio.slugify for discipline -> filter-slug mapping. */
(function (Folio) {
  'use strict';

  var BLOCK_TYPES = { heading: 1, text: 1, image: 1, gallery: 1, quote: 1, facts: 1, list: 1 };
  var SLUG_RE = /^[a-z0-9-]+$/;
  var RATIO_RE = /^\s*\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?\s*$/;

  function slugify(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function validate(content) {
    var warn = function (msg) { console.warn('[content.js] ' + msg); };
    if (!content || typeof content !== 'object') {
      warn('CONTENT is missing or not an object');
      return content || {};
    }

    // --- site ---
    var site = content.site;
    if (!site || typeof site !== 'object') warn('CONTENT.site is missing');
    else {
      ['title', 'description', 'lang'].forEach(function (k) {
        if (!site[k]) warn('CONTENT.site.' + k + ' is required');
      });
    }

    // --- person ---
    var person = content.person;
    if (!person || typeof person !== 'object') warn('CONTENT.person is missing');
    else {
      ['name', 'role', 'email'].forEach(function (k) {
        if (!person[k]) warn('CONTENT.person.' + k + ' is required');
      });
    }

    // --- hero ---
    if (!content.hero || !content.hero.headline) warn('CONTENT.hero.headline is required');

    // --- image checker ---
    function checkImage(img, path) {
      if (!img || typeof img !== 'object') { warn(path + ' is missing'); return; }
      if (!img.src) warn(path + '.src is required');
      if (!img.decorative && (img.alt == null || img.alt === '')) {
        warn(path + '.alt is missing (use decorative:true for purely decorative images)');
      }
      if (!img.aspectRatio) warn(path + '.aspectRatio is required ("W/H")');
      else if (!RATIO_RE.test(img.aspectRatio)) warn(path + '.aspectRatio "' + img.aspectRatio + '" is not "W/H" (e.g. "4/3")');
    }

    // --- projects ---
    var projects = content.projects;
    if (!Array.isArray(projects) || projects.length === 0) {
      warn('CONTENT.projects is empty or not an array');
    } else {
      var ids = {}, slugs = {};
      projects.forEach(function (p, i) {
        var base = 'CONTENT.projects[' + i + ']';
        if (!p || typeof p !== 'object') { warn(base + ' is not an object'); return; }
        ['id', 'slug', 'title', 'role', 'summary', 'discipline'].forEach(function (k) {
          if (!p[k]) warn(base + '.' + k + ' is required');
        });
        if (p.year == null) warn(base + '.year is required');
        if (p.id) {
          if (ids[p.id]) warn(base + '.id "' + p.id + '" is duplicated (ids must be unique)');
          ids[p.id] = true;
        }
        if (p.slug) {
          if (!SLUG_RE.test(p.slug)) warn(base + '.slug "' + p.slug + '" must match ^[a-z0-9-]+$');
          if (slugs[p.slug]) warn(base + '.slug "' + p.slug + '" is duplicated (slugs must be unique)');
          slugs[p.slug] = true;
        }
        checkImage(p.cover, base + '.cover');
        if (p.body != null) {
          if (!Array.isArray(p.body)) warn(base + '.body must be an array');
          else p.body.forEach(function (block, bi) {
            var bp = base + '.body[' + bi + ']';
            if (!block || !block.type) { warn(bp + '.type is missing'); return; }
            if (!BLOCK_TYPES[block.type]) { warn(bp + '.type "' + block.type + '" is unknown (will be skipped)'); return; }
            if (block.type === 'image') checkImage(block.image, bp + '.image');
            if (block.type === 'gallery') {
              if (!Array.isArray(block.images) || block.images.length === 0) warn(bp + '.images is empty');
              else block.images.forEach(function (im, ii) { checkImage(im, bp + '.images[' + ii + ']'); });
            }
            if (block.type === 'facts' && !Array.isArray(block.items)) warn(bp + '.items must be an array');
            if (block.type === 'list' && !Array.isArray(block.items)) warn(bp + '.items must be an array');
          });
        }
      });
    }

    // --- book (v2) ---
    var LAYOUTS = { collage: 1, polaroids: 1, hero: 1, screens: 1 };
    var PAPERS = { dot: 1, grid: 1, ruled: 1, plain: 1 };
    var FRAMES = { tape: 1, polaroid: 1, pin: 1, clip: 1, device: 1, plain: 1 };
    var SHAPES = { circle: 1, star: 1, label: 1, stamp: 1 };
    var ARROWS = { 'curve-left': 1, 'curve-right': 1, down: 1, loop: 1, straight: 1 };
    var HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
    if (content.book) {
      var b = content.book;
      if (b.coverColor && !/^(indigo|oxblood|olive)$/.test(b.coverColor) && !HEX.test(b.coverColor))
        warn('CONTENT.book.coverColor "' + b.coverColor + '" is not indigo|oxblood|olive|#RRGGBB (falling back to indigo)');
      if (b.bandColor && !/^(vermilion|mustard|black)$/.test(b.bandColor) && !HEX.test(b.bandColor))
        warn('CONTENT.book.bandColor "' + b.bandColor + '" is not vermilion|mustard|black|#RRGGBB');
    }
    // --- hero rotating words ---
    if (content.hero && content.hero.rotatingWords != null) {
      if (!Array.isArray(content.hero.rotatingWords)) warn('CONTENT.hero.rotatingWords must be an array of strings');
      else if (content.hero.rotatingWords.length && String(content.hero.headline || '').indexOf('{word}') < 0)
        warn('CONTENT.hero.rotatingWords is set but the headline has no {word} marker; the word will be appended at the end');
    }
    // --- per-project spread ---
    (content.projects || []).forEach(function (p, i) {
      if (!p || !p.spread) return;
      var sp = p.spread; var base = 'CONTENT.projects[' + i + '].spread';
      if (sp.layout && !LAYOUTS[sp.layout]) warn(base + '.layout "' + sp.layout + '" is unknown (auto layout used)');
      if (sp.paper && !PAPERS[sp.paper]) warn(base + '.paper "' + sp.paper + '" is unknown (auto paper used)');
      if (sp.highlight && p.summary && String(p.summary).indexOf(sp.highlight) < 0)
        warn(base + '.highlight "' + sp.highlight + '" is not a substring of the summary (ignored)');
      if (Array.isArray(sp.images)) {
        if (sp.images.length > 6) warn(base + '.images has more than 6 images; extras are ignored by most layouts');
        sp.images.forEach(function (im, ii) {
          checkImage(im, base + '.images[' + ii + ']');
          if (im && im.frame && !FRAMES[im.frame]) warn(base + '.images[' + ii + '].frame "' + im.frame + '" is unknown (plain used)');
        });
      }
      if (Array.isArray(sp.stickers)) {
        if (sp.stickers.length > 3) warn(base + '.stickers has more than 3 (only the first 3 show)');
        sp.stickers.forEach(function (s, si) { if (s && s.shape && !SHAPES[s.shape]) warn(base + '.stickers[' + si + '].shape "' + s.shape + '" is unknown'); });
      }
      if (Array.isArray(sp.annotations)) {
        if (sp.annotations.length > 3) warn(base + '.annotations has more than 3 (only the first 3 show)');
        var imgN = (Array.isArray(sp.images) ? sp.images.length : 0) || 3;
        sp.annotations.forEach(function (a, ai) {
          if (!a) return;
          if (a.arrow && !ARROWS[a.arrow]) warn(base + '.annotations[' + ai + '].arrow "' + a.arrow + '" is unknown');
          if (typeof a.target === 'number' && (a.target < 0 || a.target >= imgN)) warn(base + '.annotations[' + ai + '].target ' + a.target + ' is out of image range');
        });
      }
      if (Array.isArray(sp.doodles) && sp.doodles.length > 3) warn(base + '.doodles has more than 3 (only the first 3 draw in)');
    });

    // --- about portrait ---
    if (content.about && content.about.portrait) checkImage(content.about.portrait, 'CONTENT.about.portrait');

    // --- hero media ---
    if (content.hero && content.hero.media) checkImage(content.hero.media, 'CONTENT.hero.media');

    // --- contact ---
    if (content.contact && Array.isArray(content.contact.socials)) {
      content.contact.socials.forEach(function (s, i) {
        if (!s || !s.href) warn('CONTENT.contact.socials[' + i + '].href is missing');
        if (s && s.icon && !Folio.dom.hasIcon(s.icon)) {
          console.warn('[content.js] CONTENT.contact.socials[' + i + '].icon "' + s.icon + '" is unknown; using the website icon');
        }
      });
    }

    return content;
  }

  Folio.validate = validate;
  Folio.slugify = slugify;
})(window.Folio = window.Folio || {});
