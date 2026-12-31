// src/core/parse/sections.ts
// Scan the Markdown body into an intro + `##` sections, dispatching content by
// section type. Raw-line heading scanning (fence-aware). C.4 / scope 4.3.

import type { ParseContext } from "./ctx";
import { BodyReader, toMdast, slugify, nodePlain, type MdNode } from "./markdown";
import { parseEntry } from "./entries";
import type { Block, ContactSection, Fact, Section, Skill, Txt } from "../model/types";

interface HeadingTok {
  depth: number;
  lineFrom: number; // rel offset of the '#'
  lineEnd: number; // rel offset at end of line (excl newline)
  nextRel: number; // rel offset of start of next line
}

const RECOGNISED: { id: string; names: string[] }[] = [
  { id: "about", names: ["about", "about me", "bio"] },
  { id: "now", names: ["now", "currently"] },
  { id: "projects", names: ["projects", "work", "selected work", "portfolio", "case studies"] },
  { id: "experience", names: ["experience", "work experience", "career"] },
  { id: "education", names: ["education"] },
  { id: "skills", names: ["skills", "stack", "tools", "skills & tools"] },
  { id: "contact", names: ["contact", "get in touch", "say hello"] },
];

const ENTRY_SECTIONS: Record<string, "project" | "experience" | "education"> = {
  projects: "project",
  experience: "experience",
  education: "education",
};

export interface SectionsResult {
  intro: Block[];
  sections: Section[];
}

export function parseSections(
  ctx: ParseContext,
  body: string,
  bodyFrom: number,
  origin: string,
  tileColor: string
): SectionsResult {
  const reader = new BodyReader(ctx, bodyFrom, origin, tileColor);
  const headings = scanHeadings(body);

  // Demote h1 → h2 (with warning) and collect the h2-level section boundaries.
  const h2s: HeadingTok[] = [];
  for (const h of headings) {
    if (h.depth === 1) {
      ctx.warn(
        "h1_in_body",
        "A single # heading in the body is treated as a section (##). The page title is set by headline.",
        bodyFrom + h.lineFrom
      );
      h2s.push({ ...h, depth: 2 });
    } else if (h.depth === 2) {
      h2s.push(h);
    }
  }

  const firstH2Rel = h2s.length ? h2s[0].lineFrom : body.length;

  // Intro = content before the first ##.
  const intro: Block[] = [];
  const introText = body.slice(0, firstH2Rel);
  if (introText.trim() !== "") {
    const root = toMdast(introText);
    (root.children ?? []).forEach((n, i) => {
      const b = reader.genericBlock(n as MdNode, `intro[${i}]`);
      if (b) intro.push(b);
    });
  }

  const sections: Section[] = [];
  const usedIds = new Set<string>();
  const usedSlugs = new Set<string>();

  for (let si = 0; si < h2s.length; si++) {
    const h = h2s[si];
    const nextRel = si + 1 < h2s.length ? h2s[si + 1].lineFrom : body.length;
    const headLineRaw = body.slice(h.lineFrom, h.lineEnd);
    const info = parseHeadingLine(headLineRaw);

    let id = info.explicitId ? info.id : recogniseId(info.text) ?? slugify(info.text);
    let known = info.explicitId ? false : recogniseId(info.text) !== undefined;

    if (usedIds.has(id)) {
      ctx.warn(
        "section_dupe",
        `A second "${info.text}" section is shown as a custom section.`,
        bodyFrom + h.lineFrom
      );
      id = uniqueId(id, usedIds);
      known = false;
    }
    usedIds.add(id);

    // Heading src range.
    const titleFrom = bodyFrom + h.lineFrom + info.textOffset;
    const titleTo = titleFrom + info.text.length;
    const headingSrc = ctx.addSrc(titleFrom, titleTo, "heading", `section.${id}.heading`, info.text);
    const heading: Txt = { text: info.text, src: headingSrc };

    const contentFrom = h.nextRel;
    const contentTo = nextRel;

    const section: Section = {
      id,
      known,
      heading,
      range: { from: bodyFrom + h.lineFrom, to: bodyFrom + nextRel },
      intro: [],
      entries: [],
      blocks: [],
    };

    const entryKind = ENTRY_SECTIONS[id];
    if (entryKind) {
      dispatchEntries(ctx, reader, body, bodyFrom, contentFrom, contentTo, section, entryKind, usedSlugs);
    } else if (id === "about") {
      dispatchAbout(reader, body, contentFrom, contentTo, section);
    } else if (id === "skills") {
      dispatchSkills(reader, body, contentFrom, contentTo, section);
    } else if (id === "contact") {
      dispatchContact(reader, body, contentFrom, contentTo, section);
    } else {
      // now + custom: generic blocks
      dispatchGeneric(reader, body, contentFrom, contentTo, section, id);
    }

    sections.push(section);
  }

  return { intro, sections };
}

// --- heading scanning -------------------------------------------------------

function scanHeadings(body: string): HeadingTok[] {
  const out: HeadingTok[] = [];
  let pos = 0;
  let inFence = false;
  let fenceChar = "";
  while (pos <= body.length) {
    const nl = body.indexOf("\n", pos);
    const lineEnd = nl === -1 ? body.length : nl;
    const line = body.slice(pos, lineEnd);
    const nextRel = nl === -1 ? body.length : nl + 1;

    const fence = /^(\s{0,3})(`{3,}|~{3,})/.exec(line);
    if (fence) {
      const ch = fence[2][0];
      if (!inFence) {
        inFence = true;
        fenceChar = ch;
      } else if (ch === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
    } else if (!inFence) {
      const hm = /^(#{1,6})(?:[ \t]+\S|[ \t]*$)/.exec(line);
      if (hm) {
        out.push({ depth: hm[1].length, lineFrom: pos, lineEnd, nextRel });
      }
    }

    if (nl === -1) break;
    pos = nl + 1;
  }
  return out;
}

const HEADING_ID_RE = /\s*\{#([a-z0-9-]+)\}\s*$/i;

function parseHeadingLine(line: string): {
  text: string;
  textOffset: number;
  id: string;
  explicitId: boolean;
} {
  const hm = /^(#{1,6})([ \t]*)(.*)$/.exec(line)!;
  const hashes = hm[1];
  const space = hm[2];
  let rest = hm[3];
  const textOffset = hashes.length + space.length;
  let id = "";
  let explicitId = false;
  const m = HEADING_ID_RE.exec(rest);
  if (m) {
    explicitId = true;
    id = m[1].toLowerCase();
    rest = rest.slice(0, m.index);
  }
  rest = rest.replace(/\s+$/, "");
  return { text: rest, textOffset, id, explicitId };
}

function recogniseId(text: string): string | undefined {
  const t = text.trim().toLowerCase();
  for (const r of RECOGNISED) if (r.names.includes(t)) return r.id;
  return undefined;
}

function uniqueId(base: string, used: Set<string>): string {
  let n = 2;
  while (used.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

// --- section dispatchers ----------------------------------------------------

function dispatchEntries(
  ctx: ParseContext,
  reader: BodyReader,
  body: string,
  bodyFrom: number,
  contentFrom: number,
  contentTo: number,
  section: Section,
  kind: "project" | "experience" | "education",
  usedSlugs: Set<string>
): void {
  // Find h3 headings within the content range.
  const h3s = scanHeadings(body.slice(contentFrom, contentTo))
    .filter((h) => h.depth === 3)
    .map((h) => ({ from: contentFrom + h.lineFrom, next: contentFrom + h.nextRel }));

  if (h3s.length === 0) {
    // intro only
    dispatchIntroBlocks(reader, body, contentFrom, contentTo, section);
    return;
  }

  // Intro = content before the first h3.
  const introText = body.slice(contentFrom, h3s[0].from);
  if (introText.trim() !== "") {
    const root = toMdast(introText);
    (root.children ?? []).forEach((n, i) => {
      const b = reader.genericBlock(n as MdNode, `${section.id}.intro[${i}]`);
      if (b) section.intro.push(b);
    });
  }

  for (let i = 0; i < h3s.length; i++) {
    const from = bodyFrom + h3s[i].from;
    const to = bodyFrom + (i + 1 < h3s.length ? h3s[i + 1].from : contentTo);
    const entry = parseEntry({
      ctx,
      reader,
      body,
      bodyFrom,
      from,
      to,
      kind,
      index: i,
      sectionId: section.id,
      usedSlugs,
    });
    section.entries.push(entry);
  }
}

function dispatchIntroBlocks(
  reader: BodyReader,
  body: string,
  contentFrom: number,
  contentTo: number,
  section: Section
): void {
  const text = body.slice(contentFrom, contentTo);
  if (text.trim() === "") return;
  const subReader = new BodyReader(reader.ctx, reader.bodyFrom + contentFrom, reader.origin, reader.tileColor);
  const root = toMdast(text);
  (root.children ?? []).forEach((n, i) => {
    const b = subReader.genericBlock(n as MdNode, `${section.id}.intro[${i}]`);
    if (b) section.intro.push(b);
  });
}

function dispatchGeneric(
  reader: BodyReader,
  body: string,
  contentFrom: number,
  contentTo: number,
  section: Section,
  id: string
): void {
  const text = body.slice(contentFrom, contentTo);
  if (text.trim() === "") return;
  const subReader = new BodyReader(reader.ctx, reader.bodyFrom + contentFrom, reader.origin, reader.tileColor);
  const root = toMdast(text);
  (root.children ?? []).forEach((n, i) => {
    const b = subReader.genericBlock(n as MdNode, `${id}.block[${i}]`);
    if (b) section.blocks.push(b);
  });
}

function dispatchAbout(
  reader: BodyReader,
  body: string,
  contentFrom: number,
  contentTo: number,
  section: Section
): void {
  const text = body.slice(contentFrom, contentTo);
  if (text.trim() === "") return;
  const subReader = new BodyReader(reader.ctx, reader.bodyFrom + contentFrom, reader.origin, reader.tileColor);
  const root = toMdast(text);
  const facts: Fact[] = [];
  (root.children ?? []).forEach((n, i) => {
    const node = n as MdNode;
    if (node.type === "list") {
      const items = node.children ?? [];
      const factRows: Fact[] = [];
      let allFacts = true;
      for (const li of items) {
        const para = (li.children ?? []).find((c) => c.type === "paragraph") ?? li;
        const plain = nodePlain(para);
        const fm = /^([^:]{1,40}):\s*(.+)$/.exec(plain.trim());
        if (fm) {
          factRows.push({ label: { text: fm[1].trim() }, value: { text: fm[2].trim() } });
        } else {
          allFacts = false;
          break;
        }
      }
      if (allFacts && factRows.length) {
        facts.push(...factRows);
        return;
      }
    }
    const b = subReader.genericBlock(node, `about.block[${i}]`);
    if (b) section.blocks.push(b);
  });
  if (facts.length) section.facts = facts;
}

function dispatchSkills(
  reader: BodyReader,
  body: string,
  contentFrom: number,
  contentTo: number,
  section: Section
): void {
  const text = body.slice(contentFrom, contentTo);
  if (text.trim() === "") return;
  const root = toMdast(text);
  const skills: Skill[] = [];
  for (const n of (root.children ?? []) as MdNode[]) {
    if (n.type === "list") {
      for (const li of n.children ?? []) {
        const para = (li.children ?? []).find((c) => c.type === "paragraph") ?? li;
        const plain = nodePlain(para).trim();
        const gm = /^([^:]{1,40}):\s*(.+)$/.exec(plain);
        if (gm) {
          const items = gm[2]
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => ({ text: s }));
          skills.push({ group: { text: gm[1].trim() }, items });
        } else {
          const items = plain
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => ({ text: s }));
          skills.push({ items });
        }
      }
    }
  }
  if (skills.length) section.skills = skills;
}

function dispatchContact(
  reader: BodyReader,
  body: string,
  contentFrom: number,
  contentTo: number,
  section: Section
): void {
  const text = body.slice(contentFrom, contentTo);
  const subReader = new BodyReader(reader.ctx, reader.bodyFrom + contentFrom, reader.origin, reader.tileColor);
  const root = toMdast(text);
  let heading: Txt = { text: "" };
  const textBlocks: Block[] = [];
  let ps: Block | undefined;

  (root.children ?? []).forEach((n, i) => {
    const node = n as MdNode;
    if (node.type === "heading") {
      const info = subReader.headingInfo(node);
      heading = subReader.registerHeading(info, "contact.heading");
      return;
    }
    if (node.type === "paragraph") {
      const plain = nodePlain(node).trim();
      if (/^p\.?s\.?[:.\s]/i.test(plain) || /^p\.?s\.?$/i.test(plain)) {
        ps = subReader.paragraphBlock(node, "contact.ps");
        return;
      }
    }
    const b = subReader.genericBlock(node, `contact.text[${i}]`);
    if (b) textBlocks.push(b);
  });

  const contact: ContactSection = { heading, text: textBlocks, ps };
  section.contact = contact;
}
