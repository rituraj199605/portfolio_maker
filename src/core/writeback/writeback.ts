// src/core/writeback/writeback.ts
// Pure write-back: given the source, a source-map entry and a new plain value,
// produce a CodeMirror change, verified by re-parsing. Refuses ('unsafe') rather
// than ever corrupting the document. Design-spec D.3.

import { parse } from "../parse";
import { splitFrontMatter } from "../parse/frontmatter";
import { parseDocument } from "yaml";
import { yamlCandidates } from "./yamlScalar";
import { buildParagraphInsert, buildListItemInsert } from "./mdEscape";
import type { SrcEntry } from "../model/types";

export interface WritebackOk {
  from: number;
  to: number;
  insert: string;
  expected: string;
}
export type WritebackResult = WritebackOk | { error: "unsafe" };

export function writeback(base: string, e: SrcEntry, value: string): WritebackResult {
  if (value === e.value) {
    return { from: e.from, to: e.to, insert: e.raw, expected: e.raw };
  }
  switch (e.kind) {
    case "yaml":
      return wbYaml(base, e, value);
    case "heading":
      return wbHeading(base, e, value);
    case "meta":
      return wbMeta(base, e, value);
    case "inline":
      return wbInline(base, e, value);
    default:
      return { error: "unsafe" }; // 'jump' is not editable in place
  }
}

function splice(base: string, from: number, to: number, insert: string): string {
  return base.slice(0, from) + insert + base.slice(to);
}

/** Re-parse and confirm the value at `path` is exactly `expected`. */
function valueAtPathEquals(spliced: string, path: string, expected: string): boolean {
  const r = parse(spliced);
  if (!r.ok) return false;
  const hit = r.doc.srcmap.find((s) => s.path === path);
  return !!hit && hit.value === expected;
}

function parsesOk(spliced: string): boolean {
  return parse(spliced).ok;
}

function wbYaml(base: string, e: SrcEntry, value: string): WritebackResult {
  const yamlPath = e.path.replace(/^fm\./, "").split(".");
  for (const cand of yamlCandidates(e.raw, value)) {
    const spliced = splice(base, e.from, e.to, cand);
    const split = splitFrontMatter(spliced);
    if (!split.hasFm) continue;
    const doc = parseDocument(split.fmText);
    if (doc.errors.length > 0) continue;
    const got = doc.getIn(yamlPath);
    if (got == null) {
      if (value !== "") continue;
    } else if (String(got) !== value) {
      continue;
    }
    // Final whole-document verification.
    if (valueAtPathEquals(spliced, e.path, value)) {
      return { from: e.from, to: e.to, insert: cand, expected: e.raw };
    }
  }
  return { error: "unsafe" };
}

function wbHeading(base: string, e: SrcEntry, value: string): WritebackResult {
  // Headings are single-line plain text, stored verbatim from source.
  if (/\r?\n/.test(value)) return { error: "unsafe" };
  const insert = value;
  const spliced = splice(base, e.from, e.to, insert);
  if (valueAtPathEquals(spliced, e.path, value)) {
    return { from: e.from, to: e.to, insert, expected: e.raw };
  }
  return { error: "unsafe" };
}

function wbMeta(base: string, e: SrcEntry, value: string): WritebackResult {
  if (value.trim() === "") {
    // Delete the whole metadata line, including its trailing newline.
    const lineStart = base.lastIndexOf("\n", e.from - 1) + 1;
    let lineEnd = base.indexOf("\n", e.to);
    if (lineEnd === -1) lineEnd = base.length;
    else lineEnd += 1; // include the newline
    const spliced = splice(base, lineStart, lineEnd, "");
    if (parsesOk(spliced)) {
      return { from: lineStart, to: lineEnd, insert: "", expected: base.slice(lineStart, lineEnd) };
    }
    return { error: "unsafe" };
  }
  const insert = value.replace(/^\s+/, "").replace(/\r?\n/g, " ");
  const spliced = splice(base, e.from, e.to, insert);
  if (valueAtPathEquals(spliced, e.path, insert)) {
    return { from: e.from, to: e.to, insert, expected: e.raw };
  }
  return { error: "unsafe" };
}

function wbInline(base: string, e: SrcEntry, value: string): WritebackResult {
  const isListItem = /\.(item\[|highlight)/.test(e.path);
  const insert = isListItem ? buildListItemInsert(value) : buildParagraphInsert(value);
  const spliced = splice(base, e.from, e.to, insert);
  const firstSeg = value.split("\n")[0];
  if (valueAtPathEquals(spliced, e.path, firstSeg)) {
    return { from: e.from, to: e.to, insert, expected: e.raw };
  }
  return { error: "unsafe" };
}
