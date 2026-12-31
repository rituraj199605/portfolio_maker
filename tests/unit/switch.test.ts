// Template switch keeps the document otherwise identical (S-ED-7 AC2).
import { describe, it, expect } from "vitest";
import { setTemplateInSource } from "../../src/editor/preview/build";
import { parse } from "../../src/core/parse";
import { SAMPLE } from "../../src/core/sample/sample";

describe("template switch", () => {
  it("only rewrites the template: line; A→B→A is identical", () => {
    const a = SAMPLE; // template: sketchbook
    const b = setTemplateInSource(a, "bento");
    expect(b).toContain("template: bento");
    expect(b).not.toContain("template: sketchbook");
    const back = setTemplateInSource(b, "sketchbook");
    expect(back).toBe(a);
  });

  it("keeps all template option blocks across a switch", () => {
    const b = setTemplateInSource(SAMPLE, "editorial");
    const r = parse(b);
    expect(r.ok).toBe(true);
    if (r.ok) {
      // sketchbook + bento + editorial option blocks all survive
      expect(Object.keys(r.doc.options.sketchbook).length).toBeGreaterThan(0);
      expect(r.doc.options.bento).toBeTruthy();
      expect(r.doc.options.editorial).toBeTruthy();
      expect(r.doc.warnings).toEqual([]);
    }
  });
});
