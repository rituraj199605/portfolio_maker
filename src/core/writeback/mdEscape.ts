// src/core/writeback/mdEscape.ts
// Escape plain text so it round-trips as literal Markdown. Design-spec D.3.

/** Escape inline Markdown-special characters within a run of text. */
export function escInline(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" || c === "`" || c === "*" || c === "_" || c === "[" || c === "]" || c === "<") {
      out += "\\" + c;
    } else if (c === "!" && s[i + 1] === "[") {
      out += "\\!";
    } else if (c === "&" && /[a-zA-Z0-9#]/.test(s[i + 1] ?? "")) {
      out += "\\&";
    } else {
      out += c;
    }
  }
  return out;
}

/** Escape a single paragraph line: inline specials + start-of-line constructs. */
export function escapeParagraphLine(seg: string): string {
  let s = escInline(seg.replace(/^\s+/, "")); // drop leading indent (would start a code block)
  if (/^#/.test(s)) s = "\\" + s; // ATX heading
  else if (/^>/.test(s)) s = "\\" + s; // blockquote
  else if (/^[-+](\s|$)/.test(s)) s = "\\" + s; // bullet list ( * already escaped by escInline )
  else if (/^\d+[.)]\s/.test(s)) s = s.replace(/^(\d+)([.)])/, "$1\\$2"); // ordered list
  else if (/^(=+|-+)$/.test(s)) s = "\\" + s; // setext underline
  return s;
}

/** Escape text for a heading (single line): inline specials + trailing #, {#id}. */
export function escapeHeading(text: string): string {
  let s = escInline(text.replace(/\r?\n/g, " "));
  s = s.replace(/#+\s*$/, (m) => m.replace(/#/g, "\\#"));
  s = s.replace(/\{#/g, "\\{#");
  return s;
}

/** Build the inserted Markdown for an 'inline' paragraph value (Shift+Enter → split). */
export function buildParagraphInsert(value: string): string {
  const segs = value.split("\n");
  return segs.map((seg) => escapeParagraphLine(seg)).join("\n\n");
}

/** Build the inserted Markdown for a list item value (newline → new '- ' item). */
export function buildListItemInsert(value: string): string {
  const segs = value.split("\n");
  return segs.map((seg, i) => (i === 0 ? escapeParagraphLine(seg) : `\n- ${escapeParagraphLine(seg)}`)).join("");
}
