/* == Folio.pages ==
   Builds the linear array of page DOM (no 3D layout; that is book.js). Each
   page is an <article class="c-page"> with exactly one heading. Covers and
   endpapers carry no printed page number; numbering starts at 1 on Contents.
   Project spreads are delegated to Folio.variants. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var h = dom.h;
  var decor = Folio.decor;

  function ui(content, key, fb) { try { if (content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {} return fb; }
  function sectionVisible(content, id) {
    var secs = content.sections || [];
    for (var i = 0; i < secs.length; i++) { if (secs[i] && secs[i].id === id) return secs[i].visible !== false; }
    return true;
  }

  var pageSeq = 0;
  function newId() { return 'pg-' + (pageSeq++); }

  // Create a page shell. kind, paper, headingLevel. Returns {el, bodyWrap, head}
  function pageShell(kind, paper, opts) {
    opts = opts || {};
    var el = h('article', { class: 'c-page c-page--' + kind, 'data-paper': paper || 'plain',
      'aria-roledescription': 'page' });
    if (opts.labelledby) el.setAttribute('aria-labelledby', opts.labelledby);
    var scroll = h('div', { class: 'c-page__scroll' });
    var body = h('div', { class: 'c-page__body' });
    scroll.appendChild(body);
    el.appendChild(scroll);
    return { el: el, body: body };
  }

  function pageNumber(el, n) {
    el.appendChild(h('span', { class: 'c-page__num', 'aria-hidden': 'true', text: String(n) }));
  }

  // ---------- COVER ----------
  function coverPage(content) {
    var book = content.book || {};
    var person = content.person || {};
    var color = book.coverColor || 'indigo';
    var band = book.bandColor || 'vermilion';
    var el = h('article', { class: 'c-page c-page--cover', 'data-paper': 'cloth', 'aria-roledescription': 'cover' });
    el.setAttribute('data-cover-color', /^#/.test(color) ? 'custom' : color);
    el.setAttribute('data-band-color', /^#/.test(band) ? 'custom' : band);
    if (/^#/.test(color)) el.style.setProperty('--cover-custom', color);
    if (/^#/.test(band)) el.style.setProperty('--band-custom', band);
    var inner = h('div', { class: 'c-cover__inner' });
    inner.appendChild(h('p', { class: 'c-cover__kicker', text: '~ sketchbook ~' }));
    var title = book.coverTitle || person.name || 'Portfolio';
    var hd = h('h2', { class: 'c-cover__title', id: 'cover-title', tabindex: '-1', text: title });
    inner.appendChild(hd);
    inner.appendChild(decor.signature(book.coverSubtitle || 'a working journal', 'c-cover__sig'));
    var year = book.coverYear || ('Vol. ' + new Date().getFullYear());
    inner.appendChild(h('p', { class: 'c-cover__year', text: year }));
    el.appendChild(inner);
    el.appendChild(h('span', { class: 'c-cover__band', 'aria-hidden': 'true' }));
    el.appendChild(h('span', { class: 'c-cover__corner', 'aria-hidden': 'true' }));
    return { kind: 'cover', id: 'cover', title: title, el: el, headingId: 'cover-title', sectionId: null, printed: null };
  }

  // ---------- HELLO (inside cover + hero) ----------
  function helloPage(content) {
    var book = content.book || {};
    var hero = content.hero || {};
    var person = content.person || {};
    var hid = newId();
    var sh = pageShell('hello', 'endpaper', { labelledby: hid });
    var b = sh.body;
    b.appendChild(h('p', { class: 'c-hello__lead', text: book.ownerLine || 'This sketchbook belongs to' }));
    b.appendChild(h('p', { class: 'c-hello__name', text: person.name || '' }));
    var sub = [];
    if (person.role) sub.push(person.role);
    if (person.location) sub.push(person.location);
    if (person.pronouns) sub.push(person.pronouns);
    if (sub.length) b.appendChild(h('p', { class: 'c-hello__sub', text: sub.join('  ·  ') }));

    // headline h1 with optional rotating word
    var hl = h('h1', { class: 'c-hello__headline', id: hid, tabindex: '-1' });
    var words = (hero.rotatingWords || []).filter(Boolean);
    var raw = String(hero.headline || '');
    if (raw.indexOf('{word}') >= 0 && words.length) {
      var parts = raw.split('{word}');
      hl.appendChild(document.createTextNode(parts[0]));
      hl.appendChild(rotWord(words));
      hl.appendChild(document.createTextNode(parts.slice(1).join('{word}')));
    } else {
      hl.appendChild(document.createTextNode(raw));
      if (words.length) { hl.appendChild(document.createTextNode(' ')); hl.appendChild(rotWord(words)); }
    }
    b.appendChild(hl);
    var ul = decor.doodle('underline', { width: 3, stroke: 'var(--ribbon)' });
    ul.classList.add('c-hello__underline');
    b.appendChild(ul);
    b.appendChild(h('p', { class: 'c-hello__flip', text: (ui(content, 'turnHint', 'if found, flip the page →')) }));

    // --- composed scrapbook zone (fills the lower half of the endpaper) ---
    var about = content.about || {};
    if (about.portrait && about.portrait.src) {
      var port = decor.frame(about.portrait, 'tape', decor.rng('hello-portrait'), { tape: 'kraft' });
      port.classList.add('c-hello__portrait');
      b.appendChild(port);
    }
    var currently = (about.facts || []).filter(function (f) { return f && /current/i.test(f.label || ''); })[0];
    var noteTxt = currently ? currently.value : (person.availability || '');
    if (noteTxt) {
      var note = decor.note((currently ? 'currently: ' : '') + noteTxt, decor.rng('hello-note'));
      note.classList.add('c-hello__note');
      b.appendChild(note);
    }
    if (person.availability) {
      var st = decor.sticker({ text: person.availability.toUpperCase(), shape: 'stamp', color: 'accent' });
      st.classList.add('c-deco', 'c-deco--hello-stamp');
      b.appendChild(st);
    }
    var star = decor.doodle('sparkle', { stroke: 'rgb(255 255 255 / .55)', width: 2 });
    star.classList.add('c-deco', 'c-deco--hello-doodle');
    b.appendChild(star);

    return { kind: 'hello', id: 'hello', title: 'Hello', el: sh.el, headingId: hid, sectionId: 'hero', printed: null, doodles: ['underline'], rotating: !!words.length };
  }
  function rotWord(words) {
    var span = h('span', { class: 'c-rotword', 'data-words': JSON.stringify(words) });
    span.appendChild(h('span', { class: 'c-rotword__text', text: words[0] }));
    return span;
  }

  // ---------- CONTENTS ----------
  function contentsPage(content, entries) {
    var hid = newId();
    var sh = pageShell('contents', 'ruled', { labelledby: hid });
    var b = sh.body;
    b.appendChild(h('h2', { class: 'c-pg__title c-contents__title', id: hid, tabindex: '-1', text: ui(content, 'contents', 'Contents') }));
    var cul = decor.doodle('underline', { width: 2.4 });
    cul.classList.add('c-contents__underline');
    b.appendChild(cul);

    // group project entries by discipline
    var groups = {}, order = [];
    entries.projects.forEach(function (e) {
      var g = e.discipline || 'Work';
      if (!groups[g]) { groups[g] = []; order.push(g); }
      groups[g].push(e);
    });
    var listWrap = h('div', { class: 'c-contents' });
    order.forEach(function (g) {
      listWrap.appendChild(h('p', { class: 'c-contents__group', text: g }));
      groups[g].forEach(function (e) {
        listWrap.appendChild(contentsLine(e.title, '#/work/' + e.slug, e.printed));
      });
    });
    // section entries
    if (entries.sections.length) {
      listWrap.appendChild(h('p', { class: 'c-contents__group c-contents__group--elsewhere', text: ui(content, 'contentsElsewhere', 'Elsewhere in this book') }));
    }
    entries.sections.forEach(function (e) {
      listWrap.appendChild(contentsLine(e.title, e.hash, e.printed));
    });
    b.appendChild(listWrap);
    return { kind: 'contents', id: 'contents', title: ui(content, 'contents', 'Contents'), el: sh.el, headingId: hid, sectionId: null, printed: 1 };
  }
  function contentsLine(title, hash, printed) {
    var a = h('a', { class: 'c-contents__line', href: hash, 'data-contents': '1' });
    a.appendChild(h('span', { class: 'c-contents__label', text: title }));
    a.appendChild(h('span', { class: 'c-contents__leader', 'aria-hidden': 'true' }));
    a.appendChild(h('span', { class: 'c-contents__pageno', text: printed == null ? '' : String(printed) }));
    return a;
  }

  // ---------- ABOUT ----------
  function aboutPages(content) {
    var about = content.about || {};
    var hid = newId();
    var shL = pageShell('about-l', 'plain', { labelledby: hid });
    var bL = shL.body;
    if (about.portrait && about.portrait.src) {
      var port = decor.frame(about.portrait, 'pin', decor.rng('about-portrait'));
      port.classList.add('c-about__portrait');
      bL.appendChild(port);
    }
    bL.appendChild(h('h2', { class: 'c-pg__title', id: hid, tabindex: '-1', text: (aboutLabel(content)) }));
    bL.appendChild(decor.doodle('underline', { width: 2.4 }));
    (about.paragraphs || []).forEach(function (p) {
      bL.appendChild(dom.richText(h('p', { class: 'c-pg__body' }), p));
    });

    var shR = pageShell('about-r', 'dot');
    var bR = shR.body;
    bR.appendChild(h('p', { class: 'c-pg__hand-h', text: 'Things about me' }));
    if (Array.isArray(about.facts)) {
      var ul = h('ul', { class: 'c-aboutticks' });
      about.facts.forEach(function (f) {
        if (!f) return;
        var li = h('li', { class: 'c-aboutticks__item' });
        var tick = decor.doodle('check', { stroke: 'var(--accent)', width: 3 }); tick.classList.add('c-aboutticks__tick');
        li.appendChild(tick);
        li.appendChild(h('span', { text: (f.label ? f.label + ': ' : '') + (f.value || '') }));
        ul.appendChild(li);
      });
      bR.appendChild(ul);
    }
    var doods = (about.doodles && about.doodles.length) ? about.doodles.slice(0, 2) : ['cup', 'sun'];
    doods.forEach(function (name, i) {
      var d = decor.doodle(name); d.classList.add('c-deco', 'c-deco--about-' + i); bR.appendChild(d);
    });
    if (about.resume && about.resume.href) {
      var tag = h('a', { class: 'c-tag', href: about.resume.href, 'data-no-turn': true });
      tag.appendChild(h('span', { text: about.resume.label || 'Download CV →' }));
      bR.appendChild(tag);
    }

    return [
      { kind: 'about-l', id: 'about', title: aboutLabel(content), el: shL.el, headingId: hid, sectionId: 'about', printed: null, doodles: ['underline'] },
      { kind: 'about-r', id: 'about-r', title: aboutLabel(content), el: shR.el, headingId: null, sectionId: 'about', printed: null, doodles: doods }
    ];
  }
  function aboutLabel(content) {
    var secs = content.sections || [];
    for (var i = 0; i < secs.length; i++) { if (secs[i] && secs[i].id === 'about' && secs[i].label) return secs[i].label; }
    return 'About';
  }

  // ---------- EXPERIENCE + SKILLS ----------
  function experiencePages(content) {
    var hid = newId();
    var shL = pageShell('experience-l', 'ruled', { labelledby: hid });
    var bL = shL.body;
    bL.appendChild(h('h2', { class: 'c-pg__title', id: hid, tabindex: '-1', text: expLabel(content) }));
    var ol = h('ol', { class: 'c-exp-log' });
    (content.experience || []).forEach(function (e) {
      if (!e) return;
      var li = h('li', { class: 'c-exp-log__item' });
      li.appendChild(h('span', { class: 'c-exp-log__dates', text: fmtRange(e.start, e.end, content) }));
      var main = h('div', { class: 'c-exp-log__main' });
      var role = h('p', { class: 'c-exp-log__role' });
      role.appendChild(document.createTextNode((e.role || '') + (e.organisation ? ' · ' : '')));
      if (e.organisation) {
        if (e.href) dom.richText(role, [{ text: e.organisation, href: e.href }]);
        else role.appendChild(document.createTextNode(e.organisation));
      }
      main.appendChild(role);
      if (e.summary) main.appendChild(h('p', { class: 'c-exp-log__sum', text: e.summary }));
      li.appendChild(main);
      ol.appendChild(li);
    });
    bL.appendChild(ol);

    var shR = pageShell('skills-r', 'grid');
    var bR = shR.body;
    bR.appendChild(h('p', { class: 'c-pg__hand-h', text: 'Skills' }));
    (content.skills || []).forEach(function (g, gi) {
      if (!g) return;
      bR.appendChild(h('p', { class: 'c-skills2__group', text: g.group || '' }));
      var wrap = h('div', { class: 'c-skills2__items' });
      (g.items || []).forEach(function (it, i) {
        var shape = gi === 1 ? 'circle' : 'label';
        var colors = ['mustard', 'mint', 'pink', 'kraft'];
        var el = decor.sticker({ text: it, shape: shape, color: colors[i % colors.length] }, decor.rng('skill-' + gi + '-' + i));
        wrap.appendChild(el);
      });
      bR.appendChild(wrap);
    });

    return [
      { kind: 'experience-l', id: 'experience', title: expLabel(content), el: shL.el, headingId: hid, sectionId: 'experience', printed: null },
      { kind: 'skills-r', id: 'skills-r', title: 'Skills', el: shR.el, headingId: null, sectionId: 'experience', printed: null }
    ];
  }
  function expLabel(content) {
    var secs = content.sections || [];
    for (var i = 0; i < secs.length; i++) { if (secs[i] && secs[i].id === 'experience' && secs[i].label) return secs[i].label; }
    return 'Experience';
  }
  function fmtRange(start, end, content) {
    function y(s) { return s ? String(s).split('-')[0] : ''; }
    var a = y(start); var b = (end == null) ? (ui(content, 'present', 'now')) : y(end);
    return a + (b ? '–' + b : '');
  }

  // ---------- CONTACT ----------
  function contactPages(content) {
    var c = content.contact || {};
    var person = content.person || {};
    var email = c.email || person.email || '';
    var hid = newId();
    var shL = pageShell('contact-l', 'plain', { labelledby: hid });
    var bL = shL.body;
    bL.appendChild(h('h2', { class: 'c-pg__title', id: hid, tabindex: '-1', text: c.heading || 'Let’s make something.' }));
    bL.appendChild(h('p', { class: 'c-letter__greet', text: 'Dear reader,' }));
    if (c.text) bL.appendChild(h('p', { class: 'c-letter__body', text: c.text }));
    var sign = h('p', { class: 'c-letter__sign' });
    sign.appendChild(h('span', { text: '— ' }));
    sign.appendChild(decor.signature(c.signature || person.shortName || person.name || '', 'c-letter__sig'));
    bL.appendChild(sign);
    if (c.postscript) bL.appendChild(h('p', { class: 'c-letter__ps', text: c.postscript }));

    var shR = pageShell('contact-r', 'dot');
    var bR = shR.body;
    var card = h('div', { class: 'c-postcard' });
    card.appendChild(h('p', { class: 'c-postcard__kicker', text: 'POSTCARD' }));
    var stamp = decor.sticker({ text: 'AIR MAIL', shape: 'stamp', color: 'accent' });
    stamp.classList.add('c-postcard__stamp'); card.appendChild(stamp);
    if (email) {
      var row = h('div', { class: 'c-postcard__email' });
      var mail = h('a', { class: 'c-postcard__mailto', href: 'mailto:' + email, 'data-no-turn': true, text: email });
      row.appendChild(mail);
      var copy = h('button', { type: 'button', class: 'c-postcard__copy', 'data-js': 'copy-email', 'data-email': email, 'data-no-turn': true });
      copy.appendChild(dom.icon('copy', 16));
      copy.appendChild(h('span', { text: ui(content, 'copyEmail', 'Copy') }));
      row.appendChild(copy);
      card.appendChild(row);
      var fb = h('div', { class: 'c-copy__fallback', 'data-js': 'copy-fallback', hidden: true });
      fb.appendChild(h('input', { type: 'text', readonly: true, 'aria-label': email, class: 'c-copy__input' }));
      card.appendChild(fb);
    }
    card.appendChild(h('span', { class: 'c-postcard__rule', 'aria-hidden': 'true' }));
    if (Array.isArray(c.socials)) {
      var ul = h('ul', { class: 'c-postcard__socials' });
      c.socials.forEach(function (s) {
        if (!s || !s.href) return;
        var li = h('li', {});
        var a = h('a', { class: 'c-postcard__social', href: s.href, target: '_blank', rel: 'noopener noreferrer', 'data-no-turn': true });
        var iconName = (s.icon && dom.hasIcon(s.icon)) ? s.icon : 'website';
        a.appendChild(dom.icon(iconName, 18));
        a.appendChild(h('span', { text: s.label || 'Link' }));
        a.appendChild(dom.icon('external', 13));
        a.appendChild(dom.vh(' ' + ui(content, 'opensNewTab', '(opens in new tab)')));
        li.appendChild(a); ul.appendChild(li);
      });
      card.appendChild(ul);
    }
    bR.appendChild(card);

    return [
      { kind: 'contact-l', id: 'contact', title: c.heading || 'Contact', el: shL.el, headingId: hid, sectionId: 'contact', printed: null },
      { kind: 'contact-r', id: 'contact-r', title: 'Contact', el: shR.el, headingId: null, sectionId: 'contact', printed: null }
    ];
  }

  // ---------- COLOPHON ----------
  function colophonPage(content) {
    var f = content.footer || {};
    var hid = newId();
    var sh = pageShell('colophon', 'dot', { labelledby: hid });
    var b = sh.body;
    b.appendChild(h('h2', { class: 'c-pg__title', id: hid, tabindex: '-1', text: ui(content, 'colophonTitle', 'Thanks for reading') }));
    b.appendChild(decor.doodle('heart', { stroke: 'var(--accent)' }));
    if (f.note) b.appendChild(h('p', { class: 'c-pg__body', text: f.note }));
    var year = new Date().getFullYear();
    if (f.copyright) b.appendChild(h('p', { class: 'c-colophon__small', text: '© ' + year + ' ' + f.copyright }));
    if (f.updated) b.appendChild(h('p', { class: 'c-colophon__small', text: ui(content, 'lastUpdated', 'Last updated') + ' ' + f.updated }));
    return { kind: 'colophon', id: 'colophon', title: ui(content, 'colophonTitle', 'Thanks for reading'), el: sh.el, headingId: hid, sectionId: null, printed: null, doodles: ['heart'] };
  }

  // ---------- POCKET ----------
  function pocketPage(content) {
    var about = content.about || {};
    var hid = newId();
    var sh = pageShell('pocket', 'endpaper', { labelledby: hid });
    var b = sh.body;
    b.appendChild(h('h2', { class: 'c-pg__title u-visually-hidden', id: hid, tabindex: '-1', text: ui(content, 'pocketLabel', 'Back pocket') }));
    var pocket = h('div', { class: 'c-pocket' });
    pocket.appendChild(h('span', { class: 'c-pocket__flap', 'aria-hidden': 'true' }));
    if (about.resume && about.resume.href) {
      var card = h('a', { class: 'c-pocket__card', href: about.resume.href, 'data-no-turn': true });
      card.appendChild(h('span', { class: 'c-pocket__cardlabel', text: 'CV' }));
      card.appendChild(h('span', { class: 'c-pocket__cardsub', text: about.resume.label || 'Download (PDF)' }));
      pocket.appendChild(card);
    }
    b.appendChild(pocket);
    return { kind: 'pocket', id: 'pocket', title: ui(content, 'pocketLabel', 'Back pocket'), el: sh.el, headingId: hid, sectionId: null, printed: null };
  }

  // ---------- BACK COVER ----------
  function backPage(content) {
    var book = content.book || {};
    var color = book.coverColor || 'indigo';
    var el = h('article', { class: 'c-page c-page--cover c-page--back', 'data-paper': 'cloth', 'aria-roledescription': 'cover' });
    el.setAttribute('data-cover-color', /^#/.test(color) ? 'custom' : color);
    if (/^#/.test(color)) el.style.setProperty('--cover-custom', color);
    var inner = h('div', { class: 'c-cover__inner c-cover__inner--back' });
    inner.appendChild(decor.doodle('star', { stroke: 'rgb(255 255 255 / .5)' }));
    inner.appendChild(h('p', { class: 'c-cover__backnote', text: (content.site && content.site.title) || '' }));
    el.appendChild(inner);
    return { kind: 'back', id: 'back', title: 'Back cover', el: el, headingId: null, sectionId: null, printed: null };
  }

  // -------------------------------------------------------------
  function build(content) {
    pageSeq = 0;
    var pages = [];
    var grid = Folio.data.grid(content);
    var workVisible = sectionVisible(content, 'work');
    var projectPapers = ['dot', 'grid', 'ruled', 'plain'];

    pages.push(coverPage(content));
    pages.push(helloPage(content));

    // We need contents entries with printed numbers, but printed numbers depend
    // on the full sequence. Build the project + section pages first, assign
    // printed numbers, then build Contents referencing them.
    var projectPages = [];
    var prevLayout = null;
    if (workVisible) {
      grid.forEach(function (p, i) {
        var v = Folio.variants.build(content, p, prevLayout);
        prevLayout = v.layout;
        var paper = (p.spread && p.spread.paper) || projectPapers[i % 3];
        var hid = v.left.querySelector ? null : null; // fragments: heading id was set inside titleBlock
        // left page
        var shL = pageShell('project-l project-l--' + v.layout, paper);
        shL.el.setAttribute('data-layout', v.layout);
        shL.body.appendChild(v.left);
        var headingId = 'proj-' + p.slug + '-title';
        shL.el.setAttribute('aria-labelledby', headingId);
        var shR = pageShell('project-r project-r--' + v.layout, paper);
        shR.el.setAttribute('data-layout', v.layout);
        shR.body.appendChild(v.right);
        if (v.hero) { shL.el.classList.add('is-hero'); shR.el.classList.add('is-hero'); }
        projectPages.push(
          { kind: 'project-l', id: 'work-' + p.slug, title: p.title, el: shL.el, headingId: headingId, sectionId: 'work', slug: p.slug, printed: null, layout: v.layout, doodles: v.doodles },
          { kind: 'project-r', id: 'work-' + p.slug + '-r', title: p.title, el: shR.el, headingId: null, sectionId: 'work', slug: p.slug, printed: null, layout: v.layout, doodles: v.doodles }
        );
      });
    }

    var sectionPages = [];
    if (sectionVisible(content, 'about')) sectionPages = sectionPages.concat(aboutPages(content));
    if (sectionVisible(content, 'experience')) sectionPages = sectionPages.concat(experiencePages(content));
    if (sectionVisible(content, 'contact')) sectionPages = sectionPages.concat(contactPages(content));

    var colophon = colophonPage(content);
    var pocket = pocketPage(content);
    var back = backPage(content);

    // contents built after we know printed numbers
    // assign printed numbers: contents=1, then project pages, section pages, colophon
    var numbered = [];
    numbered.push(null); // placeholder for contents at index; we'll compute below
    // Sequence for numbering (excludes covers + endpapers): contents, projects, sections, colophon
    var printedSeq = [];
    // Contents first
    // We'll create contents object after; so reserve 1
    projectPages.forEach(function (pg) { printedSeq.push(pg); });
    sectionPages.forEach(function (pg) { if (pg.kind !== 'pocket') printedSeq.push(pg); });
    printedSeq.push(colophon);
    // Contents is printed page 1
    var n = 2;
    printedSeq.forEach(function (pg) { pg.printed = n++; });
    var printedTotal = n - 1;

    // Contents entries
    var entries = { projects: [], sections: [] };
    projectPages.filter(function (pg) { return pg.kind === 'project-l'; }).forEach(function (pg) {
      var proj = Folio.data.bySlug(content, pg.slug);
      entries.projects.push({ title: pg.title, slug: pg.slug, printed: pg.printed, discipline: proj && proj.discipline });
    });
    var sectionHashes = { about: '#/about', experience: '#/experience', contact: '#/contact' };
    [['about', 'About'], ['experience', 'Experience'], ['contact', 'Say hello']].forEach(function (pair) {
      var id = pair[0];
      var first = sectionPages.filter(function (pg) { return pg.sectionId === id && pg.printed != null; })[0];
      if (first) entries.sections.push({ title: aliasFor(content, id, pair[1]), hash: sectionHashes[id], printed: first.printed });
    });
    var contents = contentsPage(content, entries);

    pages.push(contents);
    pages = pages.concat(projectPages, sectionPages, [colophon, pocket, back]);

    // tag every page with its index and printed total
    pages.forEach(function (pg, i) { pg.index = i; pg.printedTotal = printedTotal; });
    return { pages: pages, printedTotal: printedTotal };
  }
  function aliasFor(content, id, fb) {
    if (id === 'about') return aboutLabel(content);
    if (id === 'experience') return expLabel(content);
    return fb;
  }

  Folio.pages = { build: build };
})(window.Folio = window.Folio || {});
