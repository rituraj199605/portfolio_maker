// src/templates/shared.ts — helpers shared by templates. C.5 / D.1.

import type { RenderContext } from "./types";
import type { EntryDates, Img, InlineNode, Txt } from "../core/model/types";
import { raw, esc, attr, type Safe, html } from "../core/render/html";
import { safeUrl } from "../core/render/urls";

/** data-pm attribute for click-to-edit (preview mode only).
 *  Editable kinds get data-pm (edit in place); 'jump' gets data-pm-jump (reveal). */
export function pm(t: { src?: { id: number; kind?: string } } | undefined, ctx: RenderContext): Safe {
  if (ctx.mode !== "preview" || !t?.src) return raw("");
  const attrName = t.src.kind === "jump" ? "data-pm-jump" : "data-pm";
  return raw(` ${attrName}="${t.src.id}"`);
}

export function pmBlock(id: string, ctx: RenderContext): Safe {
  if (ctx.mode !== "preview") return raw("");
  return raw(` data-pm-block="${attr(id)}"`);
}

export function url(u: string | undefined, ctx: RenderContext): string {
  if (!u) return "";
  return safeUrl(u, ctx.origin) ?? "";
}

export function img(image: Img, ctx: RenderContext, opts: { eager?: boolean } = {}): Safe {
  const src = url(image.url, ctx);
  const loading = opts.eager ? "" : ' loading="lazy"';
  const fp = opts.eager ? ' fetchpriority="high"' : "";
  const dims = image.w && image.h ? ` width="${image.w}" height="${image.h}"` : "";
  return html`<img src="${src}" alt="${image.alt}"${raw(dims)}${raw(loading)}${raw(fp)} style="aspect-ratio:${image.ratio};background:${image.color}">`;
}

/** Render inline nodes to safe HTML (links go through the allow-list). */
export function inline(nodes: InlineNode[], ctx: RenderContext): Safe {
  return raw(nodes.map((n) => inlineOne(n, ctx)).join(""));
}

function inlineOne(n: InlineNode, ctx: RenderContext): string {
  switch (n.t) {
    case "text":
      return esc(n.v);
    case "em":
      return `<em>${n.c.map((c) => inlineOne(c, ctx)).join("")}</em>`;
    case "strong":
      return `<strong>${n.c.map((c) => inlineOne(c, ctx)).join("")}</strong>`;
    case "del":
      return `<del>${n.c.map((c) => inlineOne(c, ctx)).join("")}</del>`;
    case "code":
      return `<code>${esc(n.v)}</code>`;
    case "br":
      return "<br>";
    case "link": {
      const u = url(n.url, ctx);
      if (!u) return n.c.map((c) => inlineOne(c, ctx)).join("");
      const ext = /^https?:/i.test(u) ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${esc(u)}"${ext}>${n.c.map((c) => inlineOne(c, ctx)).join("")}</a>`;
    }
    case "img":
      return img(n.img, ctx).value;
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDatePart(s: string | undefined): string {
  if (!s) return "";
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m) return `${MONTHS[parseInt(m[2], 10) - 1] ?? ""} ${m[1]}`;
  return s;
}

export function formatDates(d: EntryDates | undefined, presentLabel: string): string {
  if (!d) return "";
  const start = formatDatePart(d.start);
  const end = d.present ? presentLabel : formatDatePart(d.end);
  if (start && end) return `${start} – ${end}`;
  return start || end || "";
}

export function headlineHtml(
  headline: Txt,
  word: string,
  chip: boolean,
  ctx: RenderContext
): Safe {
  // Replace {word} with the rotating word (chip in preview so the headline stays editable).
  const parts = headline.text.split(/(\{word\})/);
  const pieces = parts.map((p) => {
    if (p === "{word}") {
      if (chip && ctx.mode === "preview") {
        return `<span data-pm-token="word" class="pm-chip">${esc(word)}</span>`;
      }
      return esc(word);
    }
    return esc(p);
  });
  return raw(pieces.join(""));
}

/** The word that fills a {word} token (first sketchbook rotating word). */
export function rotatingWord(options: { sketchbook?: Record<string, unknown> }): string {
  const w = options.sketchbook?.rotating_words;
  if (Array.isArray(w) && w.length && typeof w[0] === "string") return w[0];
  return "";
}
