/* == Folio.render.project ==
   Renders the case-study view, the notFound view and the content-error state
   into #view-project. Order per design-spec 8.4:
   back -> h1 -> meta -> stickers -> summary -> cover -> body -> links -> pager. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var h = dom.h;

  function ui(content, key, fallback) {
    try { if (content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {}
    return fallback;
  }

  function media(image, opts) { return Folio.media.create(image, opts || {}); }

  // ---- body blocks ----
  function renderBlock(content, block) {
    if (!block || !block.type) return null;
    switch (block.type) {
      case 'heading':
        return h('h2', { class: 'c-cs__h2', text: block.text || '' });
      case 'text': {
        var frag = document.createDocumentFragment();
        (block.paragraphs || []).forEach(function (p) {
          frag.appendChild(dom.richText(h('p', { class: 'c-cs__p' }), p));
        });
        return frag;
      }
      case 'image': {
        var size = (block.size === 'wide' || block.size === 'full') ? block.size : 'inline';
        var fig = media(block.image, { withCaption: true });
        fig.classList.add('c-cs__media', 'c-cs__media--' + size);
        return fig;
      }
      case 'gallery': {
        var cols = (block.columns === 3) ? 3 : 2;
        var grid = h('div', { class: 'c-gallery c-gallery--' + cols });
        (block.images || []).forEach(function (im) {
          grid.appendChild(media(im, { withCaption: true }));
        });
        return grid;
      }
      case 'quote': {
        var bq = h('blockquote', { class: 'c-quote' });
        bq.appendChild(h('p', { class: 'c-quote__text', text: block.text || '' }));
        if (block.cite) bq.appendChild(h('cite', { class: 'c-quote__cite', text: block.cite }));
        return bq;
      }
      case 'facts': {
        var dl = h('dl', { class: 'c-facts c-facts--row' });
        (block.items || []).forEach(function (f) {
          if (!f) return;
          dl.appendChild(h('dt', { class: 'c-facts__label', text: f.label || '' }));
          dl.appendChild(h('dd', { class: 'c-facts__value', text: f.value || '' }));
        });
        return dl;
      }
      case 'list': {
        var box = h('div', { class: 'c-cs__list' });
        if (block.title) box.appendChild(h('h3', { class: 'c-cs__h3', text: block.title }));
        var listEl = h(block.ordered ? 'ol' : 'ul', { class: 'c-list' });
        (block.items || []).forEach(function (it) {
          listEl.appendChild(dom.richText(h('li', {}), it));
        });
        box.appendChild(listEl);
        return box;
      }
      default:
        console.warn('[content.js] unknown block type "' + block.type + '" was skipped');
        return null;
    }
  }

  // ---- case study ----
  function project(content, p, nav) {
    var mount = document.getElementById('view-project');
    dom.clear(mount);
    var wrap = h('div', { class: 'l-container c-cs' });

    // back link
    var backHref = nav && nav.backHref ? nav.backHref : '#/work';
    var back = h('a', { class: 'c-back', href: backHref });
    back.appendChild(dom.icon('arrow-left', 18));
    back.appendChild(h('span', { text: ui(content, 'backToWork', 'Back to work') }));
    wrap.appendChild(back);

    // h1
    wrap.appendChild(h('h1', { class: 'c-cs__title', id: 'project-title', tabindex: '-1', text: p.title || '' }));

    // meta line: year . role . client
    var metaBits = [];
    if (p.year != null) metaBits.push(String(p.year));
    if (p.role) metaBits.push(p.role);
    if (p.client) metaBits.push(p.client);
    if (metaBits.length) wrap.appendChild(h('p', { class: 'c-cs__meta', text: metaBits.join(' · ') }));

    // stickers: discipline first, then tags
    var stickRow = h('div', { class: 'c-cs__stickers' });
    var si = 0;
    if (p.discipline) stickRow.appendChild(Folio.render.home.sticker(p.discipline, si++));
    (p.tags || []).forEach(function (t) { stickRow.appendChild(Folio.render.home.sticker(t, si++)); });
    if (stickRow.childNodes.length) wrap.appendChild(stickRow);

    // summary
    if (p.summary) wrap.appendChild(h('p', { class: 'c-cs__summary', text: p.summary }));

    // cover
    if (p.cover && p.cover.src) {
      var cover = media(p.cover, { eager: true, priority: true });
      cover.classList.add('c-cs__cover');
      try { cover.style.setProperty('view-transition-name', 'cover-' + p.slug); } catch (e) {}
      wrap.appendChild(cover);
    }

    // body
    if (Array.isArray(p.body) && p.body.length) {
      var bodyCol = h('div', { class: 'c-cs__body' });
      p.body.forEach(function (block) {
        var node = renderBlock(content, block);
        if (node) bodyCol.appendChild(node);
      });
      wrap.appendChild(bodyCol);
    }

    // links
    if (Array.isArray(p.links) && p.links.length) {
      var links = h('div', { class: 'c-cs__links' });
      p.links.forEach(function (l) {
        if (!l || !l.href) return;
        var a = h('a', { class: 'c-button c-button--ghost', href: l.href, target: '_blank', rel: 'noopener noreferrer' });
        a.appendChild(h('span', { text: l.label || 'Link' }));
        a.appendChild(dom.icon('external', 16));
        a.appendChild(dom.vh(' ' + ui(content, 'opensNewTab', '(opens in new tab)')));
        links.appendChild(a);
      });
      wrap.appendChild(links);
    }

    // pager (prev/next), hidden if only 1 project
    if (nav && nav.total > 1 && nav.prev && nav.next) {
      var pager = h('nav', { class: 'c-pager', 'aria-label': 'Projects' });
      pager.appendChild(pagerLink(content, 'prev', nav.prev, nav.backFilter));
      pager.appendChild(pagerLink(content, 'next', nav.next, nav.backFilter));
      wrap.appendChild(pager);
    }

    mount.appendChild(wrap);
  }

  function pagerLink(content, dir, target, filter) {
    var a = h('a', { class: 'c-pager__link c-pager__link--' + dir, href: '#/work/' + target.slug });
    var label = h('span', { class: 'c-pager__label' });
    if (dir === 'prev') { label.appendChild(dom.icon('arrow-left', 16)); label.appendChild(document.createTextNode(' ' + ui(content, 'prevProject', 'Previous project'))); }
    else { label.appendChild(document.createTextNode(ui(content, 'nextProject', 'Next project') + ' ')); label.appendChild(dom.icon('arrow-right', 16)); }
    a.appendChild(label);
    a.appendChild(h('span', { class: 'c-pager__title', text: target.title || '' }));
    return a;
  }

  // ---- notFound ----
  function notFound(content) {
    var mount = document.getElementById('view-project');
    dom.clear(mount);
    var wrap = h('div', { class: 'l-container c-notfound' });
    var note = content.ui && content.ui.handNotes && content.ui.handNotes.notFound;
    if (note) wrap.appendChild(h('span', { class: 'c-hand', 'aria-hidden': 'true', text: note }));
    wrap.appendChild(h('h1', { class: 'c-cs__title', id: 'project-title', tabindex: '-1', text: ui(content, 'notFoundTitle', "That project doesn't exist (yet).") }));
    wrap.appendChild(h('p', { class: 'c-section__intro', text: 'The link may be out of date, or the project was renamed.' }));
    var link = h('a', { class: 'c-button c-button--primary', href: '#/work' });
    link.appendChild(h('span', { text: ui(content, 'notFoundLink', 'See all work') }));
    link.appendChild(dom.icon('arrow-right', 18));
    wrap.appendChild(link);
    mount.appendChild(wrap);
  }

  // ---- content error ----
  function error(content, msg) {
    // Only ui-independent fallback string lives here.
    var FALLBACK = 'Content could not be loaded. Check content.js for a typo.';
    var text = msg || (content && content.ui && content.ui.contentError) || FALLBACK;
    var main = document.getElementById('main');
    if (!main) return;
    dom.clear(main);
    var home = h('div', { id: 'view-home' });
    var proj = h('div', { id: 'view-project' });
    var wrap = h('div', { class: 'l-container c-error' });
    wrap.appendChild(h('h1', { class: 'c-cs__title', tabindex: '-1', text: 'Something went wrong' }));
    wrap.appendChild(h('p', { class: 'c-section__intro', text: text }));
    home.appendChild(wrap);
    main.appendChild(home);
    main.appendChild(proj);
  }

  Folio.render = Folio.render || {};
  Folio.render.project = { project: project, notFound: notFound, error: error, renderBlock: renderBlock };
})(window.Folio = window.Folio || {});
