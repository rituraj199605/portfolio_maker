// src/editor/preview/build.ts
// Build the preview/public/download HTML for a source string. C.6.

import { parse } from "../../core/parse";
import { getTemplate } from "../../templates";
import { buildDocument } from "../../core/render/document";
import type { RenderContext } from "../../templates/types";
import type { YamlError } from "../../core/model/types";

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
    // insert after opening fence
    return norm.slice(0, 4) + `template: ${template}\n` + norm.slice(4);
  }
  return `---\ntemplate: ${template}\n---\n\n` + norm;
}
