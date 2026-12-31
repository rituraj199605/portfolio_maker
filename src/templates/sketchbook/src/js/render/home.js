/* == Folio.render.home ==
   Builds the header chrome, the home-view sections (iterating CONTENT.sections)
   and the footer. All via Folio.dom (textContent/attributes only). Also exposes
   Folio.data for the ordered grid + slug lookup used by the router. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var h = dom.h;

  function ui(content, key, fallback) {
    try { if (content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {}
    return fallback;
  }

  // --- data helpers (grid order + lookup) ---
  function gridProjects(content) {
    var list = (content.projects || []).filter(function (p) { return p && p.featured !== false; });
    list.sort(function (a, b) {
      var ao = (a.order == null) ? 1e9 : a.order;
      var bo = (b.order == null) ? 1e9 : b.order;
      if (ao !== bo) return ao - bo;
      return (b.year || 0) - (a.year || 0);
    });
    return list;
  }
  function allBySlug(content, slug) {
    var list = content.projects || [];
    for (var i = 0; i < list.length; i++) { if (list[i] && list[i].slug === slug) return list[i]; }
    return null;
  }
  Folio.data = { grid: gridProjects, bySlug: allBySlug };

  // --- distinct disciplines present, with slug + label + order ---
  function disciplines(content) {
    var seen = {}, order = [];
    gridProjects(content).forEach(function (p) {
      if (!p.discipline) return;
      var slug = Folio.slugify(p.discipline);
      if (!seen[slug]) { seen[slug] = p.discipline; order.push({ slug: slug, label: p.discipline }); }
    });
    var pref = content.work && content.work.filterOrder;
    if (Array.isArray(pref)) {
      order.sort(function (a, b) {
        var ai = pref.indexOf(a.label), bi = pref.indexOf(b.label);
        if (ai === -1) ai = 1e9; if (bi === -1) bi = 1e9;
        if (ai !== bi) return ai - bi;
        return a.label.localeCompare(b.label);
      });
    } else {
      order.sort(function (a, b) { return a.label.localeCompare(b.label); });
    }
    return order;
  }

  // --- sticker (tag chip with deterministic tilt + colour) ---
  function sticker(label, index) {
    var n = (index % 3) + 1;
    var tilt = ((index * 37) % 5) - 2; // -2..2
    var el = h('span', { class: 'c-sticker', text: label });
    el.style.background = 'var(--color-sticker-' + n + ')';
    el.style.setProperty('--tilt', tilt + 'deg');
    return el;
  }

  // ---------------- Header ----------------
  function header(content) {
    var mount = document.getElementById('header');
    dom.clear(mount);
    var inner = h('div', { class: 'l-header__inner' });

    var name = content.person && content.person.name ? content.person.name : (content.site && content.site.title) || 'Portfolio';
    inner.appendChild(h('a', { class: 'c-brand', href: '#/', 'data-js': 'brand', text: name }));

    var navWrap = h('nav', { class: 'c-nav', 'aria-label': 'Primary' });
    var list = h('ul', { class: 'c-nav__list' });
    (content.nav || []).forEach(function (item) {
      if (!item || !item.target) return;
      var li = h('li', {});
      li.appendChild(h('a', { class: 'c-nav__link', href: '#' + item.target, 'data-js': 'nav-link', text: item.label || item.target }));
      list.appendChild(li);
    });
    navWrap.appendChild(list);

    var controls = h('div', { class: 'l-header__controls' });
    var themeBtn = h('button', { type: 'button', class: 'c-theme-toggle', 'data-js': 'theme-toggle',
      'aria-label': ui(content, 'themeToggle', 'Toggle colour theme'), 'aria-pressed': 'false' });
    controls.appendChild(themeBtn);

    var menuBtn = h('button', { type: 'button', class: 'c-menu-button', 'data-js': 'menu-button',
      'aria-expanded': 'false', 'aria-controls': 'menu-panel' });
    controls.appendChild(menuBtn);

    inner.appendChild(navWrap);
    inner.appendChild(controls);
    mount.appendChild(inner);

    // mobile disclosure panel (duplicate links, outside the inline nav)
    var panel = h('div', { class: 'c-menu-panel', id: 'menu-panel', 'data-js': 'menu-panel', hidden: true });
    var plist = h('ul', { class: 'c-menu-panel__list' });
    (content.nav || []).forEach(function (item) {
      if (!item || !item.target) return;
      var li = h('li', {});
      li.appendChild(h('a', { class: 'c-nav__link', href: '#' + item.target, 'data-js': 'nav-link', text: item.label || item.target }));
      plist.appendChild(li);
    });
    panel.appendChild(plist);
    mount.appendChild(panel);
  }

  // ---------------- Sections ----------------
  function sectionHeading(label, id) {
    return h('h2', { class: 'c-section__title', id: id + '-title', tabindex: '-1', text: label });
  }

  function heroSection(content, sec) {
    var hero = content.hero || {};
    var person = content.person || {};
    var sectionEl = h('section', { id: 'hero', class: 'c-hero l-section' });
    var wrap = h('div', { class: 'l-container c-hero__wrap' });
    var textCol = h('div', { class: 'c-hero__text' });
    var i = 0;

    if (hero.eyebrow) {
      textCol.appendChild(h('p', { class: 'c-hero__eyebrow u-eyebrow', 'data-intro': true, style: '--i:' + (i++) + ';', text: hero.eyebrow }));
    }

    // hand note (decorative)
    var note = content.ui && content.ui.handNotes && content.ui.handNotes.hero;
    if (note) {
      textCol.appendChild(h('span', { class: 'c-hand c-hero__hand', 'aria-hidden': 'true', text: note }));
    }

    // headline with last-word mark + underline
    var hl = h('h1', { class: 'c-hero__headline', id: 'hero-title', tabindex: '-1', 'data-intro': true, style: '--i:' + (i++) + ';' });
    var words = String(hero.headline || '').split(' ');
    var last = words.pop();
    if (words.length) hl.appendChild(document.createTextNode(words.join(' ') + ' '));
    var mark = h('span', { class: 'c-hero__mark' }, last || '');
    mark.appendChild(underlineSvg());
    hl.appendChild(mark);
    textCol.appendChild(hl);

    // person line + availability pill
    var pieces = [];
    if (person.name) pieces.push(person.name);
    if (person.role) pieces.push(person.role);
    if (person.location) pieces.push(person.location);
    if (pieces.length || person.availability) {
      var pl = h('p', { class: 'c-hero__person', 'data-intro': true, style: '--i:' + (i++) + ';' });
      if (pieces.length) pl.appendChild(h('span', { class: 'c-hero__who', text: pieces.join(' · ') }));
      if (person.availability) {
        var pill = h('span', { class: 'c-pill' });
        pill.appendChild(h('span', { class: 'c-pill__dot', 'aria-hidden': 'true' }));
        pill.appendChild(h('span', { text: person.availability }));
        pl.appendChild(pill);
      }
      textCol.appendChild(pl);
    }

    if (hero.subline) {
      textCol.appendChild(h('p', { class: 'c-hero__subline', 'data-intro': true, style: '--i:' + (i++) + ';', text: hero.subline }));
    }

    if (hero.cta && hero.cta.target) {
      var cta = h('a', { class: 'c-button c-button--primary c-hero__cta', href: '#' + hero.cta.target, 'data-js': 'nav-link', 'data-intro': true, style: '--i:' + (i++) + ';' });
      cta.appendChild(h('span', { text: hero.cta.label || 'See work' }));
      cta.appendChild(dom.icon('arrow-down', 18));
      textCol.appendChild(cta);
    }

    wrap.appendChild(textCol);

    if (hero.media && hero.media.src) {
      var mediaCol = h('div', { class: 'c-hero__media' });
      mediaCol.appendChild(Folio.media.create(hero.media, { eager: true, priority: true }));
      wrap.appendChild(mediaCol);
      sectionEl.classList.add('has-media');
    }

    sectionEl.appendChild(wrap);
    return sectionEl;
  }

  function underlineSvg() {
    var svg = document.createElementNS(dom.SVG_NS, 'svg');
    svg.setAttribute('class', 'c-hero__underline');
    svg.setAttribute('viewBox', '0 0 200 12');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var path = document.createElementNS(dom.SVG_NS, 'path');
    path.setAttribute('d', 'M3 8 C 40 3, 80 2, 110 6 S 170 10, 197 4');
    path.setAttribute('pathLength', '1');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '3');
    path.setAttribute('stroke-linecap', 'round');
    svg.appendChild(path);
    return svg;
  }

  function workSection(content, sec) {
    var work = content.work || {};
    var sectionEl = h('section', { id: 'work', class: 'c-work l-section', 'data-reveal': true });
    var wrap = h('div', { class: 'l-container' });
    wrap.appendChild(sectionHeading(sec.label || 'Selected Work', 'work'));
    if (work.intro) wrap.appendChild(h('p', { class: 'c-section__intro', text: work.intro }));

    var grid = gridProjects(content);

    if (grid.length === 0) {
      wrap.appendChild(h('p', { class: 'c-work__coming', text: 'Projects coming soon.' }));
      sectionEl.appendChild(wrap);
      return sectionEl;
    }

    // filter chips
    var disc = disciplines(content);
    var showFilters = work.showFilters !== false && disc.length > 0;
    if (showFilters) {
      var chips = h('div', { class: 'c-chips', role: 'group', 'aria-label': 'Filter work by discipline' });
      var all = h('button', { type: 'button', class: 'c-chip', 'data-js': 'chip', 'data-slug': '', 'data-label': ui(content, 'allFilter', 'All'), 'aria-pressed': 'true', text: ui(content, 'allFilter', 'All') });
      chips.appendChild(all);
      disc.forEach(function (d) {
        chips.appendChild(h('button', { type: 'button', class: 'c-chip', 'data-js': 'chip', 'data-slug': d.slug, 'data-label': d.label, 'aria-pressed': 'false', text: d.label }));
      });
      wrap.appendChild(chips);
    }

    wrap.appendChild(h('p', { class: 'c-filter-status', id: 'work-status', role: 'status', 'aria-live': 'polite' }));

    // grid
    var gridEl = h('div', { class: 'c-grid', id: 'work-grid' });
    grid.forEach(function (p, idx) { gridEl.appendChild(card(content, p, idx)); });
    wrap.appendChild(gridEl);

    // empty state (hidden by default)
    var empty = h('div', { class: 'c-work__empty', id: 'work-empty', hidden: true });
    empty.appendChild(h('p', { 'data-js': 'empty-msg', text: 'No projects yet.' }));
    var showAll = h('button', { type: 'button', class: 'c-button c-button--ghost', text: ui(content, 'allFilter', 'All') });
    showAll.addEventListener('click', function () { try { location.replace('#/work'); } catch (e) { location.hash = '#/work'; } });
    empty.appendChild(showAll);
    wrap.appendChild(empty);

    sectionEl.appendChild(wrap);
    return sectionEl;
  }

  function card(content, p, idx) {
    var a = h('a', { class: 'c-card', href: '#/work/' + p.slug, 'data-js': 'card', 'data-slug': p.slug,
      'data-discipline': Folio.slugify(p.discipline) });
    // cover: alt="" (decorative) because the link is named by the title
    var isLcp = (idx === 0);
    a.appendChild(Folio.media.create(p.cover, { decorative: true, eager: isLcp, priority: isLcp }));
    var meta = h('div', { class: 'c-card__meta' });
    var head = h('div', { class: 'c-card__head' });
    head.appendChild(h('h3', { class: 'c-card__title', text: p.title }));
    if (p.year != null) head.appendChild(h('span', { class: 'c-card__year', text: String(p.year) }));
    meta.appendChild(head);
    if (p.discipline) {
      var sRow = h('div', { class: 'c-card__sticker' });
      sRow.appendChild(sticker(p.discipline, idx));
      meta.appendChild(sRow);
    }
    if (p.summary) meta.appendChild(h('p', { class: 'c-card__summary', text: p.summary }));
    var arrow = h('span', { class: 'c-card__arrow', 'aria-hidden': 'true' });
    arrow.appendChild(dom.icon('arrow-right', 18));
    meta.appendChild(arrow);
    a.appendChild(meta);
    // shared-element transition name (same as case-study cover)
    try { a.querySelector('.c-media').style.setProperty('view-transition-name', 'cover-' + p.slug); } catch (e) {}
    return a;
  }

  function aboutSection(content, sec) {
    var about = content.about || {};
    var sectionEl = h('section', { id: 'about', class: 'c-about l-section', 'data-reveal': true });
    var wrap = h('div', { class: 'l-container c-about__wrap' });
    wrap.appendChild(sectionHeading(sec.label || 'About', 'about'));

    var cols = h('div', { class: 'c-about__cols' });
    if (about.portrait && about.portrait.src) {
      var pc = h('div', { class: 'c-about__portrait' });
      pc.appendChild(Folio.media.create(about.portrait, {}));
      cols.appendChild(pc);
    }
    var body = h('div', { class: 'c-about__body' });
    (about.paragraphs || []).forEach(function (para) {
      body.appendChild(dom.richText(h('p', { class: 'c-about__para' }), para));
    });
    if (Array.isArray(about.facts) && about.facts.length) {
      var dl = h('dl', { class: 'c-facts c-facts--pinned' });
      about.facts.forEach(function (f) {
        if (!f) return;
        dl.appendChild(h('dt', { class: 'c-facts__label', text: f.label || '' }));
        dl.appendChild(h('dd', { class: 'c-facts__value', text: f.value || '' }));
      });
      body.appendChild(dl);
    }
    if (about.resume && about.resume.href) {
      var cv = h('a', { class: 'c-button c-button--ghost c-about__cv', href: about.resume.href });
      cv.appendChild(h('span', { text: about.resume.label || 'Download CV' }));
      cv.appendChild(dom.icon('arrow-down', 18));
      body.appendChild(cv);
    }
    cols.appendChild(body);
    wrap.appendChild(cols);
    sectionEl.appendChild(wrap);
    return sectionEl;
  }

  function fmtPeriod(content, start, end) {
    var lang = (content.site && content.site.lang) || 'en';
    function fmt(s) {
      if (!s) return '';
      var parts = String(s).split('-');
      var y = parseInt(parts[0], 10);
      if (!y) return String(s);
      if (parts.length === 1) return String(y);
      var mo = parseInt(parts[1], 10);
      try {
        var d = new Date(Date.UTC(y, (mo || 1) - 1, 1));
        return new Intl.DateTimeFormat(lang, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
      } catch (e) { return y + (mo ? '-' + parts[1] : ''); }
    }
    var a = fmt(start);
    var b = (end == null) ? ui(content, 'present', 'Present') : fmt(end);
    return a + ' — ' + b;
  }

  function experienceSection(content, sec) {
    var sectionEl = h('section', { id: 'experience', class: 'c-exp l-section', 'data-reveal': true });
    var wrap = h('div', { class: 'l-container c-exp__wrap' });
    wrap.appendChild(sectionHeading(sec.label || 'Experience', 'experience'));
    var cols = h('div', { class: 'c-exp__cols' });

    var ol = h('ol', { class: 'c-timeline' });
    (content.experience || []).forEach(function (e) {
      if (!e) return;
      var li = h('li', { class: 'c-timeline__item' });
      li.appendChild(h('p', { class: 'c-timeline__period', text: fmtPeriod(content, e.start, e.end) }));
      var role = h('p', { class: 'c-timeline__role' });
      role.appendChild(document.createTextNode((e.role || '') + (e.organisation ? ' · ' : '')));
      if (e.organisation) {
        if (e.href) {
          var org = dom.richText(h('span', {}), [{ text: e.organisation, href: e.href }]);
          role.appendChild(org);
        } else {
          role.appendChild(h('span', { text: e.organisation }));
        }
      }
      li.appendChild(role);
      if (e.location) li.appendChild(h('p', { class: 'c-timeline__loc', text: e.location }));
      if (e.summary) li.appendChild(h('p', { class: 'c-timeline__summary', text: e.summary }));
      ol.appendChild(li);
    });
    cols.appendChild(ol);

    if (Array.isArray(content.skills) && content.skills.length) {
      var skills = h('div', { class: 'c-skills' });
      content.skills.forEach(function (g) {
        if (!g) return;
        skills.appendChild(h('h3', { class: 'c-skills__group u-eyebrow', text: g.group || '' }));
        var ul = h('ul', { class: 'c-skills__list' });
        (g.items || []).forEach(function (it) { ul.appendChild(h('li', { text: it })); });
        skills.appendChild(ul);
      });
      cols.appendChild(skills);
    }

    wrap.appendChild(cols);
    sectionEl.appendChild(wrap);
    return sectionEl;
  }

  function contactSection(content, sec) {
    var c = content.contact || {};
    var email = c.email || (content.person && content.person.email) || '';
    var sectionEl = h('section', { id: 'contact', class: 'c-contact l-section', 'data-reveal': true });
    var wrap = h('div', { class: 'l-container c-contact__wrap' });
    var heading = h('h2', { class: 'c-contact__heading', id: 'contact-title', tabindex: '-1', text: c.heading || sec.label || 'Contact' });
    wrap.appendChild(heading);
    if (c.text) wrap.appendChild(h('p', { class: 'c-section__intro', text: c.text }));

    if (email) {
      var row = h('div', { class: 'c-contact__row' });
      var mail = h('a', { class: 'c-contact__email', href: 'mailto:' + email });
      mail.appendChild(h('span', { text: email }));
      var opensEmail = content.ui && content.ui.opensEmail;
      if (opensEmail) mail.appendChild(dom.vh(' ' + opensEmail));
      row.appendChild(mail);
      var copy = h('button', { type: 'button', class: 'c-button c-button--ghost c-copy', 'data-js': 'copy-email', 'data-email': email });
      copy.appendChild(dom.icon('copy', 18));
      copy.appendChild(h('span', { text: ui(content, 'copyEmail', 'Copy') }));
      row.appendChild(copy);
      wrap.appendChild(row);

      var fb = h('div', { class: 'c-copy__fallback', 'data-js': 'copy-fallback', hidden: true });
      var inp = h('input', { type: 'text', readonly: true, 'aria-label': email, class: 'c-copy__input' });
      fb.appendChild(inp);
      wrap.appendChild(fb);
    }

    if (Array.isArray(c.socials) && c.socials.length) {
      var ul = h('ul', { class: 'c-social' });
      c.socials.forEach(function (s) {
        if (!s || !s.href) return;
        var li = h('li', {});
        var a = h('a', { class: 'c-social__link', href: s.href, target: '_blank', rel: 'noopener noreferrer' });
        var iconName = (s.icon && dom.hasIcon(s.icon)) ? s.icon : 'website';
        a.appendChild(dom.icon(iconName, 20));
        a.appendChild(h('span', { text: s.label || s.icon || 'Link' }));
        a.appendChild(dom.icon('external', 14));
        a.appendChild(dom.vh(' ' + ui(content, 'opensNewTab', '(opens in new tab)')));
        li.appendChild(a);
        ul.appendChild(li);
      });
      wrap.appendChild(ul);
    }

    sectionEl.appendChild(wrap);
    return sectionEl;
  }

  var RENDERERS = {
    hero: heroSection, work: workSection, about: aboutSection,
    experience: experienceSection, contact: contactSection
  };

  function sections(content) {
    var mount = document.getElementById('view-home');
    dom.clear(mount);
    var list = content.sections || [];
    list.forEach(function (sec) {
      if (!sec || sec.visible === false) return;
      var fn = RENDERERS[sec.id];
      if (!fn) return;
      mount.appendChild(fn(content, sec));
    });
  }

  function footer(content) {
    var f = content.footer || {};
    var mount = document.getElementById('footer');
    dom.clear(mount);
    var wrap = h('div', { class: 'l-container l-footer__inner' });
    var bits = h('div', { class: 'l-footer__text' });
    var year = new Date().getFullYear();
    if (f.copyright) bits.appendChild(h('span', { text: '© ' + year + ' ' + f.copyright }));
    if (f.note) bits.appendChild(h('span', { text: f.note }));
    if (f.updated) bits.appendChild(h('span', { text: ui(content, 'lastUpdated', 'Last updated') + ' ' + formatUpdated(content, f.updated) }));
    wrap.appendChild(bits);
    var top = h('a', { class: 'c-back-top', href: '#/' });
    top.appendChild(h('span', { text: ui(content, 'backToTop', 'Back to top') }));
    top.appendChild(dom.icon('arrow-right', 16));
    top.firstChild && top.lastChild && top.lastChild.classList.add('c-back-top__arrow');
    top.addEventListener('click', function (e) {
      e.preventDefault();
      if (Folio.router && Folio.router.showHome) Folio.router.showHome();
      try { history.replaceState(null, '', '#/'); } catch (err) {}
      try { window.scrollTo({ top: 0, behavior: Folio.motion.reduced() ? 'auto' : 'smooth' }); } catch (err) { window.scrollTo(0, 0); }
    });
    wrap.appendChild(top);
    mount.appendChild(wrap);
  }

  function formatUpdated(content, s) {
    var parts = String(s).split('-');
    var y = parseInt(parts[0], 10);
    if (!y) return String(s);
    if (parts.length === 1) return String(y);
    try {
      var d = new Date(Date.UTC(y, (parseInt(parts[1], 10) || 1) - 1, 1));
      return new Intl.DateTimeFormat((content.site && content.site.lang) || 'en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
    } catch (e) { return String(s); }
  }

  Folio.render = Folio.render || {};
  Folio.render.home = { header: header, sections: sections, footer: footer, sticker: sticker };
})(window.Folio = window.Folio || {});
