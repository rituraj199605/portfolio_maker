// src/editor/preview/build.ts
// Build the preview/public/download HTML for a source string. C.6.

import { parse } from "../../core/parse";
import { getTemplate } from "../../templates";
import { notShownWarnings } from "../../templates/notshown";
import { buildDocument } from "../../core/render/document";
import { isSafe } from "../../core/render/html";
import type { RenderContext } from "../../templates/types";
import type { YamlError, SrcEntry, PortfolioDoc } from "../../core/model/types";

export interface BuildResult {
  ok: boolean;
  html?: string;
  yamlError?: YamlError;
}

export function buildPreview(
  source: string,
  origin: string,
  mode: RenderContext["mode"] = "preview",
  opts: { updatedAt?: string; canonicalUrl?: string } = {}
): BuildResult {
  const r = parse(source, { origin });
  if (!r.ok) return { ok: false, yamlError: r.yamlError };
  const ctx: RenderContext = {
    mode,
    origin,
    canonicalUrl: opts.canonicalUrl,
    now: new Date(),
    updatedAt: opts.updatedAt,
    editable: mode === "preview",
  };
  const t = getTemplate(r.doc.template);
  const out = t.render(r.doc, ctx);
  return { ok: true, html: buildDocument(r.doc, out, ctx) };
}

export interface PreviewRender {
  ok: boolean;
  yamlError?: YamlError;
  html?: string; // full document (srcdoc)
  body?: string; // body markup only (morph)
  htmlAttrs?: Record<string, string>;
  bodyAttrs?: Record<string, string>;
  srcmap?: SrcEntry[];
  blockMap?: Record<string, { from: number; to: number }>;
  template?: string;
  warnings?: PortfolioDoc["warnings"];
}

/** Rich render for the editor preview: full html + body + source/block maps. */
export function renderPreview(source: string, origin: string, updatedAt?: string): PreviewRender {
  const r = parse(source, { origin });
  if (!r.ok) return { ok: false, yamlError: r.yamlError };
  const doc = r.doc;
  const ctx: RenderContext = {
    mode: "preview",
    origin,
    now: new Date(),
    updatedAt,
    editable: true,
  };
  const t = getTemplate(doc.template);
  const out = t.render(doc, ctx);
  const html = buildDocument(doc, out, ctx);
  const body = isSafe(out.body) ? out.body.value : out.body;
  return {
    ok: true,
    html,
    body,
    htmlAttrs: out.htmlAttrs,
    bodyAttrs: out.bodyAttrs,
    srcmap: doc.srcmap,
    blockMap: buildBlockMap(doc),
    template: doc.template,
    warnings: [...doc.warnings, ...notShownWarnings(doc, source)],
  };
}

function buildBlockMap(doc: PortfolioDoc): Record<string, { from: number; to: number }> {
  const map: Record<string, { from: number; to: number }> = {};
  const range = (id?: { id: number }) =>
    id ? { from: doc.srcmap[id.id].from, to: doc.srcmap[id.id].to } : undefined;
  for (const s of doc.sections) {
    const hr = range(s.heading.src);
    if (hr) map[s.id] = hr;
    for (const e of s.entries) {
      const tr = range(e.title.src) ?? { from: e.range.from, to: e.range.from };
      map[`work-${e.slug}`] = tr;
      map[`exp-${e.slug}`] = tr;
    }
  }
  return map;
}

/** Rewrite the `template:` line of a source document (one-line change). */
export function setTemplateInSource(source: string, template: string): string {
  const norm = source.replace(/\r\n/g, "\n");
  if (/^---\n/.test(norm)) {
    const end = norm.indexOf("\n---", 4);
    const fmEnd = end === -1 ? norm.length : end;
    const fm = norm.slice(0, fmEnd);
    if (/^template:.*$/m.test(fm)) {
      return norm.slice(0, 4) + fm.slice(4).replace(/^template:.*$/m, `template: ${template}`) + norm.slice(fmEnd);
    }
    return norm.slice(0, 4) + `template: ${template}\n` + norm.slice(4);
  }
  return `---\ntemplate: ${template}\n---\n\n` + norm;
}
