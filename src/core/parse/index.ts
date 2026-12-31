// src/core/parse/index.ts
// parse(source) → ParseResult. Never throws. Design-spec C.3.

import { ParseContext } from "./ctx";
import { splitFrontMatter } from "./frontmatter";
import { parseFrontMatter } from "./yaml";
import { parseSections } from "./sections";
import type { Block, PortfolioDoc, ParseResult, Section } from "../model/types";

const TEMPLATE_TILE: Record<string, string> = {
  minimal: "#1b1e22",
  bento: "#e7e6e1",
  editorial: "#e9e9e9",
  sketchbook: "#efe7d6",
};

export interface ParseOptions {
  origin?: string;
}

export function parse(source: string, opts: ParseOptions = {}): ParseResult {
  const normalised = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const ctx = new ParseContext(normalised);
  const origin = opts.origin ?? "";

  const split = splitFrontMatter(normalised);
  if (split.unclosed) {
    ctx.warn(
      "fm_unclosed",
      'Front matter is not closed. Add a line with just "---" to end it.',
      0,
      { severity: "warning" }
    );
  }

  const fmParse = parseFrontMatter(ctx, split.fmText, split.fmFrom, split.hasFm);
  if (!fmParse.ok) {
    return { ok: false, yamlError: fmParse.yamlError! };
  }

  const tile = TEMPLATE_TILE[fmParse.template] ?? "#c9c9c4";
  const { intro, sections } = parseSections(
    ctx,
    split.body,
    split.bodyFrom,
    origin,
    tile
  );

  const byId: Record<string, Section> = {};
  for (const s of sections) byId[s.id] = s;

  const fm = fmParse.fm;

  // Derive photo from the first image in About if unset.
  if (!fm.photo && byId.about) {
    const img = firstImage(byId.about.blocks);
    if (img) fm.photo = img;
  }

  // Derive site.description from the intro if unset.
  if (!fm.site.description) {
    const text = introPlain(intro);
    if (text) fm.site.description = text.slice(0, 160);
  }

  // Recompute og_image default now that photo may be derived.
  if (!fm.site.og_image) fm.site.og_image = fm.hero_image ?? fm.photo;

  const doc: PortfolioDoc = {
    template: fmParse.template,
    fm,
    options: fmParse.options,
    intro,
    sections,
    byId,
    warnings: ctx.warnings,
    srcmap: ctx.srcmap,
    fmRange: split.hasFm ? { from: split.fmFrom, to: split.fmTo } : null,
  };

  return { ok: true, doc };
}

function firstImage(blocks: Block[]): string | undefined {
  for (const b of blocks) {
    if (b.t === "img") return b.img.url;
    if (b.t === "gallery" && b.imgs.length) return b.imgs[0].url;
  }
  return undefined;
}

function introPlain(intro: Block[]): string {
  for (const b of intro) {
    if (b.t === "p") return b.plain;
  }
  return "";
}
