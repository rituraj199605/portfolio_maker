// src/templates/index.ts — template registry. C.5.
// Only implemented templates render; others fall back to Minimal until built (M6/M7).

import type { Template, TemplateId } from "./types";
import { TEMPLATE_META } from "./meta";
import { render as minimalRender } from "./minimal/render";
import { render as bentoRender } from "./bento/render";
import { render as editorialRender } from "./editorial/render";
import { render as sketchbookRender } from "./sketchbook/render";

const minimal: Template = { ...TEMPLATE_META.minimal, render: minimalRender };
const bento: Template = { ...TEMPLATE_META.bento, render: bentoRender };
const editorial: Template = { ...TEMPLATE_META.editorial, render: editorialRender };
const sketchbook: Template = { ...TEMPLATE_META.sketchbook, render: sketchbookRender };

const IMPLEMENTED: Partial<Record<TemplateId, Template>> = {
  minimal,
  bento,
  editorial,
  sketchbook,
};

export function getTemplate(id: TemplateId): Template {
  return IMPLEMENTED[id] ?? minimal;
}

export function isImplemented(id: TemplateId): boolean {
  return id in IMPLEMENTED;
}

export { TEMPLATE_META } from "./meta";
export type { Template } from "./types";
