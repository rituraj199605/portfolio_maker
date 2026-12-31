// src/templates/sketchbook/shell.ts
// The Sketchbook body markup (ported from the parent index.html body), with the
// static closed cover carrying the real title/colours for a correct first paint,
// then the #pm-ssr baseline and the inline CONTENT (+ __PM_SRC in preview). C.7.

import { esc } from "../../core/render/html";

export interface ShellParts {
  coverTitle: string;
  coverSubtitle: string;
  coverColor: string;
  bandColor: string;
  baseline: string; // safe HTML
  contentScript: string; // safe <script> bodies (CONTENT + optional __PM_SRC)
}

const PRESET_COVER = /^(indigo|oxblood|olive)$/;
const PRESET_BAND = /^(vermilion|mustard|black)$/;

export function shell(p: ShellParts): string {
  const coverAttr = PRESET_COVER.test(p.coverColor) ? p.coverColor : "indigo";
  const bandAttr = PRESET_BAND.test(p.bandColor) ? p.bandColor : "vermilion";
  const coverStyle = /^#[0-9a-f]{6}$/i.test(p.coverColor) ? ` style="--cover-color:${esc(p.coverColor)}"` : "";

  return `<a class="c-skip" href="#book" data-js="skip-book">Skip to the book</a>
<a class="c-skip c-skip--2" href="#/list" data-js="skip-list">Read as a plain page</a>
<header id="site-header" class="l-bookhead">
  <div class="l-bookhead__inner">
    <a class="c-brand" href="#/contents" data-js="brand">Portfolio</a>
    <div class="l-bookhead__controls">
      <a class="c-plainlink" href="#/list" data-js="plain-link">Read as a plain page</a>
      <button type="button" class="c-motion-toggle" data-js="motion-toggle" aria-pressed="true">Motion: on</button>
      <button type="button" class="c-theme-toggle" data-js="theme-toggle" aria-label="Toggle colour theme" aria-pressed="false"></button>
      <button type="button" class="c-tabs-button" data-js="tabs-button" aria-expanded="false" aria-controls="tabs-sheet" aria-label="Sections">☰</button>
    </div>
  </div>
</header>
<div id="book-wrap">
  <section class="c-book" id="book" aria-roledescription="book" aria-label="Sketchbook" data-mode="double" data-closed="front">
    <div class="c-book__desk" aria-hidden="true"></div>
    <div class="c-book__stage">
      <div class="c-book__body">
        <div class="c-book__stack c-book__stack--l" aria-hidden="true"></div>
        <div class="c-book__stack c-book__stack--r" aria-hidden="true"></div>
        <article class="c-page c-page--cover" data-paper="cloth" data-cover-color="${esc(coverAttr)}" data-band-color="${esc(bandAttr)}" aria-roledescription="cover"${coverStyle}>
          <div class="c-cover__inner">
            <p class="c-cover__kicker">~ ${esc(p.coverSubtitle)} ~</p>
            <h2 class="c-cover__title">${esc(p.coverTitle)}</h2>
          </div>
          <span class="c-cover__band" aria-hidden="true"></span>
        </article>
        <div class="c-book__cast" aria-hidden="true"></div>
        <div class="c-book__ribbon" aria-hidden="true"></div>
      </div>
    </div>
    <nav class="c-tabs" aria-label="Sections"></nav>
  </section>
  <div class="c-book-controls" role="group" aria-label="Page controls">
    <button type="button" class="c-ctrl c-ctrl--prev" data-js="ctrl-prev" aria-label="Previous page">‹</button>
    <p class="c-ctrl__status" id="page-status" aria-hidden="true">Cover</p>
    <button type="button" class="c-ctrl c-ctrl--next" data-js="ctrl-next" aria-label="Next page">›</button>
  </div>
  <p class="c-book-hint" data-js="hint" aria-hidden="true"></p>
  <div class="u-visually-hidden" aria-live="polite" id="page-live"></div>
  <button type="button" class="c-open-book" data-js="open-book">Open the book</button>
</div>
<div class="c-tabsheet" id="tabs-sheet" data-js="tabs-sheet" hidden></div>
<main id="main" tabindex="-1" hidden>
  <div id="view-home"></div>
  <div id="view-project" hidden></div>
  <p class="c-list-back"><a href="#/contents" class="c-button c-button--ghost">← Back to the book</a></p>
</main>
<footer id="footer" class="l-footer"></footer>
<div id="toast" role="status" aria-live="polite"></div>
<dialog id="insert" class="c-insert" aria-label="Project notes"></dialog>
<noscript><div class="c-noscript">This portfolio uses JavaScript for its interactive sketchbook. It also works as a plain page below.</div></noscript>
<div id="pm-ssr">${p.baseline}</div>
<script>${p.contentScript}</script>`;
}
