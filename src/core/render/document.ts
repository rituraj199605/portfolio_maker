// src/core/render/document.ts
// buildDocument — the only place that writes <!doctype html>. Design-spec C.5.

import type { PortfolioDoc } from "../model/types";
import type { RenderContext, TemplateOutput } from "../../templates/types";
import { esc, isSafe } from "./html";
import { safeUrl } from "./urls";
import { PREVIEW_RUNTIME_JS, PREVIEW_OVERLAY_CSS } from "../../templates/generated/runtime";

function attrs(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([k, v]) => (v === "" ? ` ${k}` : ` ${k}="${esc(v)}"`))
    .join("");
}

function abs(u: string | undefined, origin: string): string {
  if (!u) return "";
  return safeUrl(u, origin) ?? "";
}

export function buildDocument(
  doc: PortfolioDoc,
  out: TemplateOutput,
  ctx: RenderContext
): string {
  const { fm } = doc;
  const isPreview = ctx.mode === "preview";
  const isPublic = ctx.mode === "public";
  const isThumb = ctx.mode === "thumbnail";

  const title = fm.site.title || fm.name.text;
  const desc = fm.site.description || "";
  const ogImage = abs(fm.site.og_image, ctx.origin);
  const favicon = fm.site.favicon ? abs(fm.site.favicon, ctx.origin) : "";
  const bodyHtml = isSafe(out.body) ? out.body.value : out.body;
  const js = isThumb ? "" : out.js;

  const head: string[] = [
    "<meta charset=utf-8>",
    '<meta name=viewport content="width=device-width,initial-scale=1">',
    `<title>${esc(title)}</title>`,
    desc ? `<meta name="description" content="${esc(desc)}">` : "",
    isPublic && ctx.canonicalUrl ? `<link rel="canonical" href="${esc(ctx.canonicalUrl)}">` : "",
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${esc(title)}">`,
    desc ? `<meta property="og:description" content="${esc(desc)}">` : "",
    ogImage ? `<meta property="og:image" content="${esc(ogImage)}">` : "",
    isPublic && ctx.canonicalUrl ? `<meta property="og:url" content="${esc(ctx.canonicalUrl)}">` : "",
    '<meta name="twitter:card" content="summary_large_image">',
    favicon ? `<link rel="icon" href="${esc(favicon)}">` : "",
    out.head,
    `<style>${out.css}</style>`,
    isPreview ? `<style>${PREVIEW_OVERLAY_CSS}</style>` : "",
  ];

  const scripts: string[] = [];
  if (js) scripts.push(`<script>${js}</script>`);
  if (isPreview && PREVIEW_RUNTIME_JS) scripts.push(`<script>${PREVIEW_RUNTIME_JS}</script>`);

  return (
    "<!doctype html>" +
    `<html${attrs(out.htmlAttrs)}>` +
    `<head>${head.filter(Boolean).join("")}</head>` +
    `<body${attrs(out.bodyAttrs)}>${bodyHtml}${scripts.join("")}</body>` +
    "</html>"
  );
}
