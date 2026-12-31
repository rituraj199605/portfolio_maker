/* == Folio.variants ==
   Builds the left/right page content for a project spread in one of four
   layouts: collage | polaroids | hero | screens. Each returns {left, right}
   DocumentFragments plus a list of decoration specs used for the arrival
   choreography. Image selection and defaults follow design-spec 6.2. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var h = dom.h;
  var decor = Folio.decor;

  function ui(content, key, fb) { try { if (content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {} return fb; }

  // Collect images for a project: spread.images, else [cover, ...body images], de-duped.
  function collectImages(p) {
    var sp = p.spread || {};
    if (Array.isArray(sp.images) && sp.images.length) return sp.images.slice();
    var out = [];
    var seen = {};
    function push(img) { if (img && img.src && !seen[img.src]) { seen[img.src] = 1; out.push(img); } }
    push(p.cover);
    (p.body || []).forEach(function (b) {
      if (!b) return;
      if (b.type === 'image' && b.image) push(b.image);
      if (b.type === 'gallery' && Array.isArray(b.images)) b.images.forEach(push);
    });
    return out;
  }

  function firstList(p) {
    var b = (p.body || []).filter(function (x) { return x && x.type === 'list'; })[0];
    return b || null;
  }

  // Build a summary paragraph, highlighting a substring if requested.
  function summaryEl(p) {
    var sp = p.spread || {};
    var text = p.summary || '';
    var para = h('p', { class: 'c-pg__summary' });
    var hl = sp.highlight;
    if (hl && text.indexOf(hl) >= 0) {
      var idx = text.indexOf(hl);
      para.appendChild(document.createTextNode(text.slice(0, idx)));
      para.appendChild(h('mark', { class: 'c-highlight', text: hl }));
      para.appendChild(document.createTextNode(text.slice(idx + hl.length)));
    } else {
      para.textContent = text;
    }
    return para;
  }

  function metaRow(p) {
    var sp = p.spread || {};
    var bits = [];
    var date = sp.date || (p.year != null ? String(p.year) : '');
    if (date) bits.push(date);
    if (p.discipline) bits.push(p.discipline);
    var row = h('p', { class: 'c-pg__meta', text: bits.join('  ·  ') });
    return row;
  }

  function titleBlock(p, idPrefix) {
    var box = h('div', { class: 'c-pg__titlebox' });
    box.appendChild(metaRow(p));
    var hd = h('h2', { class: 'c-pg__title', id: idPrefix + '-title', tabindex: '-1', text: p.title || '' });
    box.appendChild(hd);
    box.appendChild(decor.doodle('underline', { width: 2.4 }));
    return box;
  }

  function roleClient(p) {
    var dl = h('dl', { class: 'c-pg__facts' });
    if (p.role) { dl.appendChild(h('dt', { text: 'Role' })); dl.appendChild(h('dd', { text: p.role })); }
    if (p.client) { dl.appendChild(h('dt', { text: 'Client' })); dl.appendChild(h('dd', { text: p.client })); }
    return dl;
  }

  function ctaRow(content, p) {
    var row = h('div', { class: 'c-pg__cta' });
    var notes = h('button', { type: 'button', class: 'c-pg__notes', 'data-notes': p.slug });
    notes.appendChild(h('span', { text: '→ ' + ui(content, 'readNotes', 'Read the full notes') }));
    row.appendChild(notes);
    var link = (p.links || []).filter(function (l) { return l && l.href; })[0];
    if (link) {
      var a = h('a', { class: 'c-pg__live', href: link.href, target: '_blank', rel: 'noopener noreferrer', 'data-no-turn': true });
      a.appendChild(h('span', { text: '⇢ ' + (link.label || 'Live') }));
      a.appendChild(dom.vh(' ' + ui(content, 'opensNewTab', '(opens in new tab)')));
      row.appendChild(a);
    }
    return row;
  }

  function noteText(p) {
    var sp = p.spread || {};
    if (sp.note) return sp.note;
    var facts = (p.body || []).filter(function (b) { return b && b.type === 'facts'; })[0];
    if (facts && Array.isArray(facts.items)) {
      return facts.items.map(function (f) { return f && f.value; }).filter(Boolean).join(' · ');
    }
    return '';
  }

  function stickerSpecs(p) {
    var sp = p.spread || {};
    if (Array.isArray(sp.stickers) && sp.stickers.length) return sp.stickers.slice(0, 3);
    return [
      { text: (sp.date || (p.year != null ? String(p.year) : '')), shape: 'circle', color: 'mustard' },
      { text: p.discipline || '', shape: 'label', color: 'kraft' }
    ].filter(function (s) { return s.text; });
  }

  function doodleNames(p, r) {
    var sp = p.spread || {};
    if (Array.isArray(sp.doodles) && sp.doodles.length) return sp.doodles.slice(0, 3);
    var pool = ['star', 'sparkle', 'swirl', 'heart', 'sun', 'leaf', 'flower', 'squiggle'];
    var a = pool[Math.floor(r() * pool.length)];
    var b = pool[Math.floor(r() * pool.length)];
    return a === b ? [a] : [a, b];
  }

  function addStickers(container, p, r) {
    stickerSpecs(p).forEach(function (s, i) {
      var el = decor.sticker(s, r);
      el.classList.add('c-deco', 'c-deco--sticker-' + i);
      container.appendChild(el);
    });
  }

  function addAnnotations(container, p, imgs) {
    var sp = p.spread || {};
    (sp.annotations || []).slice(0, 3).forEach(function (a, i) {
      if (!a || !a.text) return;
      var el = decor.annotation(a.text, a.arrow);
      el.classList.add('c-deco', 'c-deco--anno-' + i);
      container.appendChild(el);
    });
  }

  function frameFor(img, fallback, r, tape) {
    var kind = (img && img.frame) || fallback;
    return decor.frame(img, kind, r, { tape: tape, media: {} });
  }

  // ---- variant: COLLAGE ----
  function collage(content, p, r) {
    var sp = p.spread || {};
    var imgs = collectImages(p);
    var left = document.createDocumentFragment();
    var right = document.createDocumentFragment();

    left.appendChild(titleBlock(p, 'proj-' + p.slug));
    left.appendChild(roleClient(p));
    left.appendChild(summaryEl(p));
    var nt = noteText(p);
    if (nt) { var n = decor.note(nt, r); n.classList.add('c-pg__note'); left.appendChild(n); }
    left.appendChild(ctaRow(content, p));

    var rwrap = h('div', { class: 'c-collage' });
    var cover = frameFor(imgs[0], 'tape', r, sp.tape);
    cover.classList.add('c-collage__cover');
    rwrap.appendChild(cover);
    var small = h('div', { class: 'c-collage__small' });
    if (imgs[1]) small.appendChild(frameFor(imgs[1], 'polaroid', r, sp.tape));
    if (imgs[2]) small.appendChild(frameFor(imgs[2], 'clip', r, sp.tape));
    rwrap.appendChild(small);
    addStickers(cover, p, r);   // stuck to the print's corners, so they follow it
    addAnnotations(rwrap, p, imgs);
    right.appendChild(rwrap);

    return { left: left, right: right };
  }

  // ---- variant: POLAROIDS ----
  function polaroids(content, p, r) {
    var sp = p.spread || {};
    var imgs = collectImages(p);
    var left = document.createDocumentFragment();
    var right = document.createDocumentFragment();

    var stack = h('div', { class: 'c-polastack' });
    var frames = ['polaroid', 'polaroid', 'pin'];
    imgs.slice(0, 3).forEach(function (im, i) {
      var f = frameFor(im, frames[i] || 'polaroid', r, sp.tape);
      f.classList.add('c-polastack__item', 'c-polastack__item--' + i);
      stack.appendChild(f);
    });
    addAnnotations(stack, p, imgs);
    addStickers(stack, p, r);
    left.appendChild(stack);

    right.appendChild(titleBlock(p, 'proj-' + p.slug));
    right.appendChild(roleClient(p));
    var ruled = h('div', { class: 'c-pg__handblock' });
    ruled.appendChild(summaryEl(p));
    right.appendChild(ruled);
    var stamp = decor.sticker({ text: (sp.date || 'Print run ' + (p.year || '')), shape: 'stamp', color: 'accent' }, r);
    stamp.classList.add('c-deco', 'c-deco--stamp');
    right.appendChild(stamp);
    right.appendChild(ctaRow(content, p));

    return { left: left, right: right };
  }

  // ---- variant: HERO (wide image across the gutter) ----
  function hero(content, p, r) {
    var sp = p.spread || {};
    var imgs = collectImages(p);
    var wide = imgs[0] || p.cover;
    var left = document.createDocumentFragment();
    var right = document.createDocumentFragment();

    left.appendChild(titleBlock(p, 'proj-' + p.slug));
    left.appendChild(roleClient(p));
    // left half of the wide image (alt lives here)
    var lh = h('div', { class: 'c-hero-img c-hero-img--l' });
    var lm = Folio.media.create(wide, {}); lm.classList.add('c-hero-img__media');
    lh.appendChild(lm);
    left.appendChild(lh);
    left.appendChild(summaryEl(p));
    var nt = noteText(p);
    if (nt) { var n = decor.note(nt, r); n.classList.add('c-pg__note'); left.appendChild(n); }

    // right half (decorative copy, empty alt) + overlay content
    var rh = h('div', { class: 'c-hero-img c-hero-img--r' });
    var rImg = { src: wide && wide.src, alt: '', decorative: true, aspectRatio: wide && wide.aspectRatio, color: wide && wide.color };
    var rm = Folio.media.create(rImg, { decorative: true }); rm.classList.add('c-hero-img__media');
    rh.appendChild(rm);
    right.appendChild(rh);
    var t = decor.tape(sp.tape || 'mustard', r); t.classList.add('c-deco', 'c-deco--tape-hero');
    right.appendChild(t);
    addStickers(right, p, r);
    addAnnotations(right, p, imgs);
    right.appendChild(ctaRow(content, p));

    return { left: left, right: right, hero: true };
  }

  // ---- variant: SCREENS (device frames) ----
  function screens(content, p, r) {
    var sp = p.spread || {};
    var imgs = collectImages(p);
    var left = document.createDocumentFragment();
    var right = document.createDocumentFragment();

    left.appendChild(titleBlock(p, 'proj-' + p.slug));
    left.appendChild(roleClient(p));
    left.appendChild(summaryEl(p));
    var list = firstList(p);
    if (list && Array.isArray(list.items)) {
      var box = h('div', { class: 'c-pg__outcomes' });
      if (list.title) box.appendChild(h('p', { class: 'c-pg__outcomes-h', text: list.title }));
      var ul = h('ul', { class: 'c-checklist' });
      list.items.slice(0, 4).forEach(function (it) {
        var li = h('li', { class: 'c-checklist__item' });
        var mark = decor.doodle('check', { stroke: 'var(--accent)', width: 3 });
        mark.classList.add('c-checklist__tick');
        li.appendChild(mark);
        dom.richText(li, it);
        ul.appendChild(li);
      });
      box.appendChild(ul);
      left.appendChild(box);
    }
    left.appendChild(ctaRow(content, p));

    var rack = h('div', { class: 'c-devrack' });
    var used = imgs.slice(1, 4);
    if (!used.length) used = imgs.slice(0, 3);
    used.forEach(function (im, i) {
      var f = frameFor(im, 'device', r, sp.tape);
      f.classList.add('c-devrack__item', 'c-devrack__item--' + i);
      rack.appendChild(f);
    });
    addAnnotations(rack, p, imgs);
    addStickers(rack, p, r);
    right.appendChild(rack);

    return { left: left, right: right };
  }

  var BUILDERS = { collage: collage, polaroids: polaroids, hero: hero, screens: screens };
  var CYCLE = ['collage', 'polaroids', 'hero', 'screens'];

  // Pick an auto layout per 6.2, respecting a "previous layout" so no two in a row match.
  function chooseLayout(p, prev) {
    var sp = p.spread || {};
    var layout = sp.layout;
    if (!layout || !BUILDERS[layout]) {
      var disc = String(p.discipline || '');
      var imgs = collectImages(p);
      var coverRatio = Folio.media.parseRatio(p.cover && p.cover.aspectRatio);
      var ratio = coverRatio ? coverRatio.w / coverRatio.h : 1;
      if (/product|ui|app|web/i.test(disc)) layout = 'screens';
      else if (imgs.length >= 3) layout = 'polaroids';
      else if (ratio >= 1.6) layout = 'hero';
      else layout = 'collage';
    }
    if (prev && layout === prev) {
      var idx = CYCLE.indexOf(layout);
      layout = CYCLE[(idx + 1) % CYCLE.length];
      if (layout === prev) layout = CYCLE[(idx + 2) % CYCLE.length];
    }
    return layout;
  }

  function build(content, p, prev) {
    var layout = chooseLayout(p, prev);
    var r = decor.rng(p.slug + ':' + layout);
    var out = BUILDERS[layout](content, p, r);
    out.layout = layout;
    out.doodles = doodleNames(p, r);
    return out;
  }

  Folio.variants = { build: build, chooseLayout: chooseLayout, collectImages: collectImages };
})(window.Folio = window.Folio || {});
