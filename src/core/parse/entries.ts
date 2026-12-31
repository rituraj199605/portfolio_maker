// src/core/parse/entries.ts
// Parse a `###` entry: heading, metadata block (D-PM-5), summary, body.
// Works on raw source lines so the metadata block rules are exact. C.4 / scope 4.4.

import type { ParseContext } from "./ctx";
import { BodyReader, toMdast, slugify, type MdNode } from "./markdown";
import { parseLinkValue } from "./yaml";
import type { Block, Entry, EntryDates, Img, Paragraph, Txt } from "../model/types";
import { resolveImage } from "./images";

const META_RE = /^([A-Za-z][A-Za-z0-9 &/_-]{0,30}):[ \t]+(\S.*)$/;

const KNOWN_PROJECT = new Set([
  "year",
  "role",
  "client",
  "discipline",
  "tags",
  "cover",
  "link",
  "slug",
  "featured",
]);
const KNOWN_EXPERIENCE = new Set(["role", "position", "dates", "location", "link"]);
const KNOWN_EDUCATION = new Set(["degree", "dates", "location", "link", "score"]);

export interface ParseEntryArgs {
  ctx: ParseContext;
  reader: BodyReader;
  body: string;
  bodyFrom: number;
  from: number; // absolute offset of the '###' line
  to: number; // absolute offset where the entry ends (exclusive)
  kind: Entry["kind"];
  index: number;
  sectionId: string;
  usedSlugs: Set<string>;
}

export function parseEntry(args: ParseEntryArgs): Entry {
  const { ctx, reader, body, bodyFrom, from, to, kind, index, sectionId, usedSlugs } = args;
  const rel = (abs: number) => abs - bodyFrom;

  // --- heading line ---------------------------------------------------------
  const headEndRel = indexOfNl(body, rel(from), rel(to));
  const headLine = body.slice(rel(from), headEndRel);
  const hm = /^(#{3,6})[ \t]+(.*)$/.exec(headLine);
  let title: Txt;
  let afterHeadRel: number;
  if (hm) {
    const hashes = hm[1];
    const titleText = hm[2].replace(/\s+$/, "");
    const titleStartRel = rel(from) + hashes.length + (headLine.slice(hashes.length).match(/^[ \t]+/)?.[0].length ?? 1);
    const titleFrom = bodyFrom + titleStartRel;
    const titleTo = titleFrom + titleText.length;
    const src = ctx.addSrc(titleFrom, titleTo, "heading", `${sectionId}[${index}].title`, titleText);
    title = { text: titleText, src };
    afterHeadRel = headEndRel < 0 ? rel(to) : headEndRel + 1;
  } else {
    title = { text: "" };
    afterHeadRel = headEndRel < 0 ? rel(to) : headEndRel + 1;
  }

  const entry: Entry = {
    kind,
    title,
    slug: "",
    range: { from, to },
    meta: {},
    tags: [],
    links: [],
    featured: true,
    facts: [],
    body: [],
    highlights: [],
  };

  // --- metadata block -------------------------------------------------------
  const known =
    kind === "project" ? KNOWN_PROJECT : kind === "experience" ? KNOWN_EXPERIENCE : KNOWN_EDUCATION;

  let cursorRel = afterHeadRel;
  const endRel = rel(to);
  let contentStartRel = cursorRel; // where summary/body begins

  const firstLineEnd = indexOfNl(body, cursorRel, endRel);
  const firstLine = body.slice(cursorRel, firstLineEnd < 0 ? endRel : firstLineEnd);

  if (META_RE.test(firstLine)) {
    // We have a metadata block. Walk lines until a blank line or a non-matching line.
    while (cursorRel < endRel) {
      const lineEnd = indexOfNl(body, cursorRel, endRel);
      const hardEnd = lineEnd < 0 ? endRel : lineEnd;
      const line = body.slice(cursorRel, hardEnd);

      if (line.trim() === "") {
        // Blank line: metadata ends; content starts after it.
        contentStartRel = lineEnd < 0 ? endRel : lineEnd + 1;
        break;
      }

      const m = META_RE.exec(line);
      if (!m) {
        // D-PM-5: this line and the rest become the summary; warn, drop nothing.
        contentStartRel = cursorRel;
        ctx.warn(
          "meta_no_blank",
          `Add a blank line between metadata and summary (line ${ctx.lineAt(bodyFrom + cursorRel)}).`,
          bodyFrom + cursorRel
        );
        break;
      }

      // A metadata line.
      const key = m[1].trim().toLowerCase();
      const value = m[2].replace(/\s+$/, "");
      const valStartRel = cursorRel + line.indexOf(m[2]);
      const valFrom = bodyFrom + valStartRel;
      const valTo = valFrom + value.length;
      applyMeta(ctx, reader, entry, key, value, valFrom, valTo, known, sectionId, index);

      cursorRel = lineEnd < 0 ? endRel : lineEnd + 1;
      contentStartRel = cursorRel;
      if (lineEnd < 0) break;
    }
  }

  // --- content (summary + body) ---------------------------------------------
  const contentAbs = bodyFrom + contentStartRel;
  const contentText = body.slice(contentStartRel, endRel);
  if (contentText.trim() !== "") {
    const subReader = new BodyReader(ctx, contentAbs, reader.origin, reader.tileColor);
    const root = toMdast(contentText);
    const blocks = (root.children ?? []) as MdNode[];

    const paras: Block[] = [];
    const highlights: Block[] = [];
    const bodyBlocks: Block[] = [];
    let summaryTaken = false;

    for (const node of blocks) {
      if (node.type === "paragraph" && !summaryTaken) {
        const b = subReader.paragraphBlock(node, `${sectionId}[${index}].summary`);
        if (b.t === "p") {
          entry.summary = b as Paragraph;
          summaryTaken = true;
          continue;
        }
        // image/gallery paragraph before any summary → goes to body
        bodyBlocks.push(b);
        continue;
      }
      if (kind !== "project" && node.type === "list") {
        // experience/education bullets = highlights
        highlights.push(subReader.listBlock(node, `${sectionId}[${index}].highlight`));
        continue;
      }
      const b = subReader.genericBlock(node, `${sectionId}[${index}].body[${bodyBlocks.length}]`);
      if (b) bodyBlocks.push(b);
    }

    void paras;
    entry.body = bodyBlocks;
    entry.highlights = highlights;
  }

  // --- cover fallback: first image in the entry -----------------------------
  if (!entry.cover) {
    const firstImg = findFirstImage(entry.body);
    if (firstImg) entry.cover = firstImg;
  }

  // --- slug -----------------------------------------------------------------
  let slug = entry.slug || slugify(title.text);
  if (usedSlugs.has(slug)) {
    let n = 2;
    while (usedSlugs.has(`${slug}-${n}`)) n++;
    ctx.warn("slug_dupe", `Duplicate project id "${slug}"; using "${slug}-${n}".`, from);
    slug = `${slug}-${n}`;
  }
  usedSlugs.add(slug);
  entry.slug = slug;

  return entry;
}

function applyMeta(
  ctx: ParseContext,
  reader: BodyReader,
  entry: Entry,
  key: string,
  value: string,
  valFrom: number,
  valTo: number,
  known: Set<string>,
  sectionId: string,
  index: number
): void {
  const base = `${sectionId}[${index}]`;
  switch (key) {
    case "slug":
      entry.slug = slugify(value);
      return;
    case "featured":
      entry.featured = !/^(no|false|off)$/i.test(value.trim());
      return;
    case "tags": {
      const src = ctx.jump(valFrom, valTo, `${base}.tags`, value);
      entry.tags = value
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => ({ text: t }));
      void src;
      return;
    }
    case "cover": {
      entry.cover = parseCover(reader, value);
      ctx.jump(valFrom, valTo, `${base}.cover`, value);
      return;
    }
    case "link": {
      const parsed = parseLinkValue(value, "Visit");
      const src = ctx.jump(valFrom, valTo, `${base}.link[${entry.links.length}]`, value);
      entry.links.push({ label: { text: parsed.label }, url: parsed.url, src });
      return;
    }
    case "dates": {
      const src = ctx.addSrc(valFrom, valTo, "meta", `${base}.dates`, value);
      entry.dates = parseDates(value, src);
      entry.meta.dates = { text: value, src };
      return;
    }
    case "position":
    case "role": {
      const src = ctx.addSrc(valFrom, valTo, "meta", `${base}.role`, value);
      entry.meta.role = { text: value, src };
      return;
    }
    case "year":
    case "client":
    case "discipline":
    case "location":
    case "degree":
    case "score": {
      const src = ctx.addSrc(valFrom, valTo, "meta", `${base}.${key}`, value);
      entry.meta[key] = { text: value, src };
      return;
    }
    default: {
      // Unknown key → fact (value editable, label jump).
      if (known.has(key)) {
        const src = ctx.addSrc(valFrom, valTo, "meta", `${base}.${key}`, value);
        entry.meta[key] = { text: value, src };
        return;
      }
      const labelText = value === "" ? key : rawKeyLabel(key);
      const valueSrc = ctx.addSrc(valFrom, valTo, "meta", `${base}.fact.${key}`, value);
      entry.facts.push({ label: { text: labelText }, value: { text: value, src: valueSrc } });
    }
  }
}

function rawKeyLabel(key: string): string {
  // Facts keep the label as typed (capitalisation handled upstream via source).
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function parseCover(reader: BodyReader, value: string): Img {
  const m = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/.exec(value.trim());
  if (m) {
    return resolveImage({ url: m[2], alt: m[1], title: m[3], tileColor: reader.tileColor });
  }
  return resolveImage({ url: value.trim(), alt: "", tileColor: reader.tileColor });
}

function findFirstImage(blocks: Block[]): Img | undefined {
  for (const b of blocks) {
    if (b.t === "img") return b.img;
    if (b.t === "gallery" && b.imgs.length) return b.imgs[0];
  }
  return undefined;
}

const SEP_RE = /\s+(?:-|–|—|to)\s+/;

export function parseDates(value: string, src?: import("../model/types").Src): EntryDates {
  const text: Txt = { text: value, src };
  const parts = value.split(SEP_RE);
  if (parts.length < 2) {
    return { start: value.trim() || undefined, present: false, text };
  }
  const start = parts[0].trim();
  const endRaw = parts.slice(1).join(" ").trim();
  const present = /^(present|now|current)$/i.test(endRaw) || endRaw === "";
  return { start: start || undefined, end: present ? undefined : endRaw, present, text };
}

function indexOfNl(s: string, from: number, to: number): number {
  const i = s.indexOf("\n", from);
  if (i === -1 || i >= to) return -1;
  return i;
}
