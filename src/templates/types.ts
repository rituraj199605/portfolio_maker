// src/templates/types.ts — the renderer contract (design-spec C.5).

import type { PortfolioDoc, TemplateId } from "../core/model/types";
import type { Safe } from "../core/render/html";

export type { TemplateId };

export interface RenderContext {
  mode: "preview" | "public" | "download" | "thumbnail";
  origin: string;
  canonicalUrl?: string;
  now: Date;
  updatedAt?: string;
  editable: boolean;
}

export interface TemplateOutput {
  htmlAttrs: Record<string, string>;
  bodyAttrs: Record<string, string>;
  head: string;
  body: string | Safe;
  css: string;
  js: string;
}

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  description: string;
  bestFor: string;
  previewStrategy: "morph" | "reload";
  shows: Record<string, boolean>;
  printable: boolean;
}

export interface Template extends TemplateMeta {
  render(doc: PortfolioDoc, ctx: RenderContext): TemplateOutput;
}
