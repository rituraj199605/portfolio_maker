import { describe, it, expect } from "vitest";
import { parse } from "../../src/core/parse";
import { SAMPLE } from "../../src/core/sample/sample";

describe("sample document", () => {
  const r = parse(SAMPLE, { origin: "https://example.test" });

  it("parses ok", () => {
    expect(r.ok).toBe(true);
  });

  it("parses with zero warnings (scope 4.8)", () => {
    if (!r.ok) throw new Error("parse failed");
    if (r.doc.warnings.length) {
      console.log("WARNINGS:", JSON.stringify(r.doc.warnings, null, 2));
    }
    expect(r.doc.warnings).toEqual([]);
  });

  it("has the expected top-level shape", () => {
    if (!r.ok) throw new Error("parse failed");
    const d = r.doc;
    expect(d.template).toBe("sketchbook");
    expect(d.fm.name.text).toBe("Alex Morgan");
    const headlineSrc = d.srcmap[d.fm.headline.src!.id];
    expect(headlineSrc.tokens?.word).toBe(true);
    expect(d.byId.projects.entries.length).toBe(4);
    expect(d.byId.experience.entries.length).toBe(3);
    expect(d.byId.education.entries.length).toBe(1);
    expect(d.byId.skills.skills?.length).toBe(3);
    expect(d.fm.links.length).toBe(3);
  });

  it("source map ranges slice back to raw", () => {
    if (!r.ok) throw new Error("parse failed");
    for (const s of r.doc.srcmap) {
      expect(SAMPLE.slice(s.from, s.to)).toBe(s.raw);
    }
  });
});
