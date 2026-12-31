/* == Folio.router (v2) ==
   Hash routing for the book + the plain list view (design-spec 8). Book turns
   call location.replace with the canonical hash (no history flood); the insert
   pushes. #/list switches to the plain renderers (reused from v1). Unknown
   routes land on spread 1 with a toast. */
(function (Folio) {
  'use strict';

  var dom = Folio.dom;
  var content = null;
  var selfHash = false;        // guard: ignore hashchange we caused
  var listOpenSlug = null;

  function siteTitle() { return (content && content.site && content.site.title) || 'Portfolio'; }
  function ui(key, fb) { try { if (content.ui && content.ui[key] != null) return content.ui[key]; } catch (e) {} return fb; }

  function parse() {
    var hash = String(location.hash || '').replace(/^#/, '');
    if (hash === '' || hash === '/') return { type: 'home' };
    var segs = hash.replace(/^\/+/, '').split('/').filter(Boolean);
    if (segs[0] === 'list') {
      if (segs[1] === 'work' && segs[2]) return { type: 'list', slug: segs[2] };
      return { type: 'list' };
    }
    if (segs[0] === 'contents') return { type: 'contents' };
    if (segs[0] === 'about' || segs[0] === 'experience' || segs[0] === 'contact') return { type: 'section', id: segs[0] };
    if (segs[0] === 'page' && segs[1]) return { type: 'page', n: parseInt(segs[1], 10) };
    if (segs[0] === 'work' && segs[1]) {
      if (segs[2] === 'notes') return { type: 'notes', slug: segs[1] };
      return { type: 'work', slug: segs[1] };
    }
    return { type: 'unknown' };
  }

  function setMode(listMode) {
    document.body.classList.toggle('is-list', listMode);
    var main = document.getElementById('main');
    var bookWrap = document.getElementById('book-wrap');
    if (main) main.hidden = !listMode;
    if (bookWrap) bookWrap.hidden = listMode;
  }

  // ---- book routes ----
  function toBook() { setMode(false); }

  function route() {
    var r = parse();
    if (r.type === 'list') { showList(r.slug || null); return; }

    toBook();
    // close insert unless we're routing to notes
    if (r.type !== 'notes' && Folio.insert && Folio.insert.isOpen()) Folio.insert.close();

    switch (r.type) {
      case 'home': Folio.book.goToSection('contents', 'route'); break;
      case 'contents': Folio.book.goToSection('contents', 'route'); break;
      case 'section': Folio.book.goToSection(r.id, 'route'); break;
      case 'work':
        if (!Folio.book.goToSlug(r.slug, 'route')) toast(ui('notInBook', "That page isn't in this book"));
        break;
      case 'notes':
        if (Folio.book.goToSlug(r.slug, 'route')) {
          if (!Folio.insert.isOpen()) Folio.insert.open(r.slug, null);
        }
        break;
      case 'page': goPage(r.n); break;
      default:
        Folio.book.goToSection('contents', 'route');
        toast(ui('notInBook', "That page isn't in this book"));
    }
  }

  function goPage(n) {
    var pages = Folio.book.pages();
    var pg = pages.filter(function (p) { return p.printed === n; })[0];
    if (pg) Folio.book.goToPageIndex(pg.index, 'route');
    else Folio.book.goToSection('contents', 'route');
  }

  // ---- plain list view ----
  function showList(slug) {
    setMode(true);
    var home = document.getElementById('view-home');
    var proj = document.getElementById('view-project');
    if (slug) {
      var p = Folio.data.bySlug(content, slug);
      if (p) {
        var grid = Folio.data.grid(content);
        var idx = -1; for (var i = 0; i < grid.length; i++) { if (grid[i].slug === slug) idx = i; }
        var nav = { total: grid.length, backHref: '#/list' };
        if (grid.length > 1 && idx >= 0) { nav.prev = grid[(idx - 1 + grid.length) % grid.length]; nav.next = grid[(idx + 1) % grid.length]; }
        Folio.render.project.project(content, p, nav);
        if (home) home.hidden = true; if (proj) proj.hidden = false;
        document.title = (p.title || 'Project') + ' - ' + siteTitle();
        focusEl(document.getElementById('project-title'));
        return;
      }
    }
    if (home) home.hidden = false; if (proj) proj.hidden = true;
    document.title = ui('plainList', 'Read as a plain page') + ' - ' + siteTitle();
    focusEl(document.querySelector('#view-home h1'));
  }
  function focusEl(el) { if (!el) return; try { el.focus({ preventScroll: true }); } catch (e) {} }

  // ---- canonical hash from book turns ----
  function onTurn(e) {
    if (document.body.classList.contains('is-list')) return;
    var d = e.detail || Folio.book.current();
    var hash;
    if (d.slug) hash = '#/work/' + d.slug;
    else if (d.sectionId === 'about') hash = '#/about';
    else if (d.sectionId === 'experience') hash = '#/experience';
    else if (d.sectionId === 'contact') hash = '#/contact';
    else hash = '#/contents';
    if (('#' + String(location.hash).replace(/^#/, '')) === hash) return;
    selfHash = true;
    try { location.replace(hash); } catch (err) { location.hash = hash; }
    setTimeout(function () { selfHash = false; }, 0);
    document.title = d.title + ' · ' + siteTitle();
  }

  function toast(msg) {
    var region = document.getElementById('toast');
    if (!region) return;
    region.textContent = '';
    setTimeout(function () { region.textContent = msg; }, 30);
    region.classList.add('is-visible');
    setTimeout(function () { region.classList.remove('is-visible'); }, 2600);
  }

  function onHashChange() {
    if (selfHash) { selfHash = false; return; }
    route();
  }

  function init(c) {
    content = c;
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    if (Folio.book && Folio.book.el) Folio.book.el().addEventListener('folio:turn', onTurn);
    window.addEventListener('hashchange', onHashChange);
  }

  Folio.router = { init: init, route: route, parse: parse };
})(window.Folio = window.Folio || {});
