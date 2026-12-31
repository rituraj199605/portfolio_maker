// src/templates/notshown.ts
// Warnings for content present in the document but not shown by the current
// template (scope 4.6 matrix). Computed by the editor (not core parse, so the
// sample still parses with 0 warnings). Shown in the panel after a switch (E10).

import { TEMPLATE_META } from "./meta";
import type { PortfolioDoc, Warning } from "../core/model/types";

const SECTION_KEY: Record<string, string> = {
  about: "about",
  now: "now",
  projects: "projects",
  experience: "experience",
  education: "education",
  skills: "skills",
  contact: "contact",
};

export function notShownWarnings(doc: PortfolioDoc, source: string): Warning[] {
  const meta = TEMPLATE_META[doc.template];
  if (!meta) return [];
  const shows = meta.shows;
  const out: Warning[] = [];
  for (const s of doc.sections) {
    const key = s.known ? SECTION_KEY[s.id] ?? "custom" : "custom";
    if (shows[key] === false) {
      out.push({
        code: "not_shown",
        message: `${meta.name} doesn't show the "${s.heading.text}" section.`,
        line: lineOf(source, s.range.from),
        from: s.range.from,
        to: s.range.from,
        severity: "info",
      });
    }
  }
  return out;
}

function lineOf(source: string, offset: number): number {
  let line = 1;
  const end = Math.min(offset, source.length);
  for (let i = 0; i < end; i++) if (source.charCodeAt(i) === 10) line++;
  return line;
}
