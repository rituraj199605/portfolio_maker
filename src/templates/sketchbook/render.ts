// src/templates/sketchbook/render.ts — Sketchbook template (static shell + bundle +
// window.CONTENT). Design-spec C.7. previewStrategy: 'reload'.

import type { PortfolioDoc } from "../../core/model/types";
import type { RenderContext, TemplateOutput } from "../types";
import { raw, jsonForScript } from "../../core/render/html";
import { toSketchbookContent } from "./adapter";
import { baselineHtml } from "./baseline";
import { shell } from "./shell";
import { SKETCHBOOK_CSS, SKETCHBOOK_JS } from "../generated/sketchbook";

const THEME_SCRIPT =
  "(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('folio-theme');if(t==='light'||t==='dark')d.setAttribute('data-theme',t);}catch(e){}setTimeout(function(){d.classList.remove('book-pending');},3000);window.addEventListener('error',function(){d.classList.remove('book-pending');});})();";

const SSR_CSS =
  ".js #pm-ssr{display:none}#pm-ssr{max-width:65ch;margin:0 auto;padding:2rem 1.25rem;font-family:Georgia,'Times New Roman',serif;line-height:1.6;color:#2a2622}#pm-ssr img{max-width:100%;height:auto}#pm-ssr h1{font-size:2rem;line-height:1.1}#pm-ssr h2{margin-top:2rem}#pm-ssr .pm-ssr-meta{color:#6b655c;font-size:.9rem}";

export function render(doc: PortfolioDoc, ctx: RenderContext): TemplateOutput {
  const content = toSketchbookContent(doc, ctx);
  const baseline = baselineHtml(doc, ctx);

  const book = content.book as Record<string, string>;
  let contentScript = "";
  if (ctx.mode === "preview") {
    contentScript += `window.__PM_PREVIEW={skipIntro:true,route:"#/contents"};`;
    contentScript += pmSrcScript(doc);
  }
  contentScript += `window.CONTENT=${jsonForScript(content)};`;

  const body = shell({
    coverTitle: book.coverTitle,
    coverSubtitle: book.coverSubtitle,
    coverColor: book.coverColor,
    bandColor: book.bandColor,
    baseline,
    contentScript,
  });

  const themeColor = doc.fm.theme.mode === "dark" ? "#14130F" : "#F3EEE4";

  return {
    htmlAttrs: { lang: doc.fm.site.lang, class: "book-pending" },
    bodyAttrs: { "data-book-mode": "double" },
    head:
      `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>` +
      `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@400;600;700&family=Courier+Prime:wght@400;700&family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&display=swap">` +
      `<meta name="theme-color" content="${themeColor}">` +
      `<script>${THEME_SCRIPT}</script>`,
    body: raw(body),
    css: SKETCHBOOK_CSS + SSR_CSS,
    js: SKETCHBOOK_JS,
  };
}

function pmSrcScript(doc: PortfolioDoc): string {
  const map: Record<string, number[]> = {};
  for (const e of doc.srcmap) {
    if (e.kind === "jump") continue;
    if (!e.value || e.value.length < 2) continue;
    (map[e.value] ||= []).push(e.id);
  }
  return `window.__PM_SRC={map:${jsonForScript(map)},tag:function(el,v){var a=this.map[v];if(a&&a.length)el.setAttribute('data-pm',a[0]);}};`;
}
