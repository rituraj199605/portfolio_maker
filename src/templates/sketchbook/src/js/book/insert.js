/* == Folio.insert ==
   The full project notes open as a paper "insert" in a native <dialog> with
   showModal() (focus trap + Esc + inert background for free). A FLIP animation
   slides the sheet out of the clicked element. Reuses the v1 body-block
   renderer for the long text. Opening pushes a route; closing restores focus. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var h = dom.h;
  var content = null;
  var dialog = null;
  var triggerEl = null;
  var currentSlug = null;
  var pushed = false;

  function ui(key, fb) { try { if (content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {} return fb; }

  function init(c) {
    content = c;
    dialog = document.getElementById('insert');
    if (!dialog) return;
    dialog.addEventListener('click', function (e) {
      // backdrop click (click outside the panel)
      if (e.target === dialog) close();
    });
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    // delegate "Read the full notes" buttons + main-image clicks on project pages
    document.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-notes]');
      if (btn) { e.preventDefault(); open(btn.getAttribute('data-notes'), btn); }
    });
  }

  function projectBySlug(slug) {
    return Folio.data.bySlug(content, slug);
  }

  function open(slug, trigger) {
    var p = projectBySlug(slug);
    if (!p || !dialog) return;
    triggerEl = trigger || null;
    currentSlug = slug;
    build(p);
    try { dialog.showModal(); } catch (e) { dialog.setAttribute('open', ''); }
    // FLIP from the trigger
    flipOpen(trigger);
    // route push
    try { history.pushState({ insert: slug }, '', '#/work/' + slug + '/notes'); pushed = true; } catch (e) { pushed = false; }
    document.title = (p.title || 'Notes') + ' · ' + ((content.site && content.site.title) || '');
    var body = dialog.querySelector('.c-insert__scroll');
    if (body) body.scrollTop = 0;
    var heading = dialog.querySelector('#insert-title');
    if (heading) { try { heading.focus({ preventScroll: true }); } catch (e) {} }
  }

  function build(p) {
    dom.clear(dialog);
    var panel = h('div', { class: 'c-insert__panel' });
    panel.appendChild(h('span', { class: 'c-tape c-tape--mustard c-insert__tape', 'aria-hidden': 'true' }));
    var closeBtn = h('button', { type: 'button', class: 'c-insert__close', 'aria-label': ui('close', 'Close') });
    closeBtn.appendChild(dom.icon('close', 22));
    closeBtn.addEventListener('click', function () { close(); });
    panel.appendChild(closeBtn);

    var scroll = h('div', { class: 'c-insert__scroll' });
    scroll.appendChild(h('p', { class: 'c-insert__meta', text: [(p.year != null ? String(p.year) : ''), p.role, p.client].filter(Boolean).join('  ·  ') }));
    scroll.appendChild(h('h2', { class: 'c-insert__title', id: 'insert-title', tabindex: '-1', text: p.title || '' }));
    if (p.summary) scroll.appendChild(h('p', { class: 'c-insert__summary', text: p.summary }));

    // tags as stickers
    if (Array.isArray(p.tags) && p.tags.length) {
      var row = h('div', { class: 'c-insert__stickers' });
      p.tags.forEach(function (t, i) {
        row.appendChild(Folio.decor.sticker({ text: t, shape: 'label', color: ['mint', 'pink', 'mustard', 'kraft'][i % 4] }, Folio.decor.rng(p.slug + t)));
      });
      scroll.appendChild(row);
    }

    // body blocks (v1 renderer)
    if (Array.isArray(p.body) && p.body.length) {
      var bodyCol = h('div', { class: 'c-insert__body c-cs__body' });
      p.body.forEach(function (block) {
        var node = Folio.render.project.renderBlock(content, block);
        if (node) bodyCol.appendChild(node);
      });
      scroll.appendChild(bodyCol);
    }

    // links
    if (Array.isArray(p.links) && p.links.length) {
      var links = h('div', { class: 'c-insert__links' });
      p.links.forEach(function (l) {
        if (!l || !l.href) return;
        var a = h('a', { class: 'c-button c-button--ghost', href: l.href, target: '_blank', rel: 'noopener noreferrer' });
        a.appendChild(h('span', { text: l.label || 'Link' }));
        a.appendChild(dom.icon('external', 16));
        a.appendChild(dom.vh(' ' + ui('opensNewTab', '(opens in new tab)')));
        links.appendChild(a);
      });
      scroll.appendChild(links);
    }

    // footer
    var footer = h('div', { class: 'c-insert__footer' });
    var back = h('button', { type: 'button', class: 'c-insert__back' });
    back.appendChild(h('span', { text: '← ' + ui('backToBook', 'Back to the book') }));
    back.addEventListener('click', function () { close(); });
    footer.appendChild(back);
    var nextP = nextProject(p);
    if (nextP) {
      var nb = h('button', { type: 'button', class: 'c-insert__next', 'data-notes': nextP.slug });
      nb.appendChild(h('span', { text: ui('nextNotes', 'Next project’s notes') + ' →' }));
      footer.appendChild(nb);
    }
    scroll.appendChild(footer);
    panel.appendChild(scroll);
    dialog.appendChild(panel);
  }

  function nextProject(p) {
    var grid = Folio.data.grid(content);
    for (var i = 0; i < grid.length; i++) { if (grid[i].slug === p.slug) return grid[(i + 1) % grid.length]; }
    return null;
  }

  function flipOpen(trigger) {
    var panel = dialog.querySelector('.c-insert__panel');
    if (!panel || Folio.motion.reduced() || !trigger) { if (panel) { panel.style.opacity = ''; } return; }
    var first = trigger.getBoundingClientRect();
    var last = panel.getBoundingClientRect();
    var dx = (first.left + first.width / 2) - (last.left + last.width / 2);
    var dy = (first.top + first.height / 2) - (last.top + last.height / 2);
    var sx = Math.max(0.1, first.width / last.width);
    var sy = Math.max(0.1, first.height / last.height);
    panel.style.transformOrigin = 'center center';
    panel.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ') rotate(-2deg)';
    panel.style.opacity = '0.4';
    requestAnimationFrame(function () {
      panel.style.transition = 'transform 300ms var(--ease-out), opacity 180ms var(--ease-out)';
      panel.style.transform = 'translate(0,0) scale(1,1) rotate(0deg)';
      panel.style.opacity = '1';
    });
    setTimeout(function () { panel.style.transition = ''; panel.style.transform = ''; }, 320);
  }

  function close() {
    if (!dialog || !dialog.open) return;
    var trigger = triggerEl;
    var finish = function () {
      try { dialog.close(); } catch (e) { dialog.removeAttribute('open'); }
      if (trigger) { try { trigger.focus({ preventScroll: true }); } catch (e) {} }
      // route back
      if (pushed) { pushed = false; try { history.back(); } catch (e) { setHash('#/work/' + currentSlug); } }
      else setHash('#/work/' + currentSlug);
      currentSlug = null;
    };
    var panel = dialog.querySelector('.c-insert__panel');
    if (panel && !Folio.motion.reduced()) {
      panel.style.transition = 'transform 160ms var(--ease-in), opacity 160ms var(--ease-in)';
      panel.style.transform = 'scale(.97) translateY(8px)';
      panel.style.opacity = '0';
      setTimeout(finish, 160);
    } else { finish(); }
  }
  function setHash(hsh) { try { location.replace(hsh); } catch (e) { location.hash = hsh; } }

  function isOpen() { return !!(dialog && dialog.open); }

  Folio.insert = { init: init, open: open, close: close, isOpen: isOpen };
})(window.Folio = window.Folio || {});
