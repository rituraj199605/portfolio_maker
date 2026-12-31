// src/templates/index.ts — template registry. C.5.
// Only implemented templates render; others fall back to Minimal until built (M6/M7).

import type { Template, TemplateId } from "./types";
import { TEMPLATE_META } from "./meta";
import { render as minimalRender } from "./minimal/render";

const minimal: Template = { ...TEMPLATE_META.minimal, render: minimalRender };

const IMPLEMENTED: Partial<Record<TemplateId, Template>> = {
  minimal,
};

export function getTemplate(id: TemplateId): Template {
  return IMPLEMENTED[id] ?? minimal;
}

export function isImplemented(id: TemplateId): boolean {
  return id in IMPLEMENTED;
}

export { TEMPLATE_META } from "./meta";
export type { Template } from "./types";
