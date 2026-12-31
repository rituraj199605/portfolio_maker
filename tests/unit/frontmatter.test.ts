// U1: front-matter split
import { describe, it, expect } from "vitest";
import { splitFrontMatter } from "../../src/core/parse/frontmatter";
import { parse } from "../../src/core/parse";

describe("U1 splitFrontMatter", () => {
  it("no front matter when line 1 is not ---", () => {
    const s = "# hi\n\n---\nnot: fm\n---\n";
    const r = splitFrontMatter(s);
    expect(r.hasFm).toBe(false);
    expect(r.body).toBe(s);
  });

  it("--- not on line 1 is ignored", () => {
    const s = "intro\n---\na: 1\n---\n";
    const r = splitFrontMatter(s);
    expect(r.hasFm).toBe(false);
  });

  it("splits valid front matter", () => {
    const s = "---\nname: Alex\n---\nbody here\n";
    const r = splitFrontMatter(s);
    expect(r.hasFm).toBe(true);
    expect(r.fmText).toBe("name: Alex\n");
    expect(r.body).toBe("body here\n");
    expect(s.slice(r.fmFrom, r.fmTo)).toBe(r.fmText);
  });

  it("unclosed front matter → whole doc is body + warning", () => {
    const s = "---\nname: Alex\nno closing fence\n";
    const r = splitFrontMatter(s);
    expect(r.unclosed).toBe(true);
    expect(r.hasFm).toBe(false);
    const p = parse(s);
    expect(p.ok).toBe(true);
    if (p.ok) expect(p.doc.warnings.some((w) => w.code === "fm_unclosed")).toBe(true);
  });

  it("CRLF input is normalised to LF offsets", () => {
    const s = "---\r\nname: Alex\r\n---\r\nhello\r\n";
    const p = parse(s);
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(p.doc.fm.name.text).toBe("Alex");
      // srcmap offsets slice from the LF-normalised string
      const norm = s.replace(/\r\n/g, "\n");
      for (const e of p.doc.srcmap) expect(norm.slice(e.from, e.to)).toBe(e.raw);
    }
  });

  it("empty front matter renders with defaults + 'add your name'", () => {
    const s = "---\n---\nhi\n";
    const p = parse(s);
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(p.doc.fm.name.text).toBe("Your Name");
      expect(p.doc.warnings.some((w) => w.code === "no_name")).toBe(true);
    }
  });
});
