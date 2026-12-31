// U8: renderer + buildDocument
import { describe, it, expect } from "vitest";
import { parse } from "../../src/core/parse";
import { SAMPLE } from "../../src/core/sample/sample";
import { getTemplate } from "../../src/templates";
import { buildDocument } from "../../src/core/render/document";
import type { RenderContext } from "../../src/templates/types";

function ctx(mode: RenderContext["mode"]): RenderContext {
  return {
    mode,
    origin: "https://portfolio-maker.test",
    canonicalUrl: "https://portfolio-maker.test/alex",
    now: new Date("2026-06-01T00:00:00Z"),
    updatedAt: "2026-06-01T00:00:00Z",
    editable: mode === "preview",
  };
}

function docOf(src: string) {
  const r = parse(src, { origin: "https://portfolio-maker.test" });
  if (!r.ok) throw new Error("parse failed");
  return r.doc;
}

describe("U8 renderer", () => {
  const doc = docOf(SAMPLE);
  // Force minimal template for the vertical slice.
  doc.template = "minimal";
  const t = getTemplate("minimal");

  it("renders the sample with no undefined/null/[object", () => {
    const out = t.render(doc, ctx("public"));
    const html = buildDocument(doc, out, ctx("public"));
    expect(html).not.toMatch(/undefined|\[object /);
    expect(html).toContain("Alex Morgan");
    expect(html).toContain("<h1");
  });

  it("public mode has no data-pm and no preview runtime", () => {
    const out = t.render(doc, ctx("public"));
    const html = buildDocument(doc, out, ctx("public"));
    expect(html).not.toContain("data-pm=");
    expect(html).toContain('<link rel="canonical"');
    expect(html).toContain('property="og:title"');
  });

  it("preview mode adds data-pm attributes", () => {
    const out = t.render(doc, ctx("preview"));
    const html = buildDocument(doc, out, ctx("preview"));
    expect(html).toContain("data-pm=");
  });

  it("empty document still renders", () => {
    const empty = docOf("---\nname: A\n---\n");
    empty.template = "minimal";
    const out = t.render(empty, ctx("public"));
    const html = buildDocument(empty, out, ctx("public"));
    expect(html).toContain("<!doctype html>");
    expect(html).not.toMatch(/undefined|\[object/);
  });

  it("download contains no keys, user ids, runtime, or data-pm", () => {
    const out = t.render(doc, ctx("download"));
    const html = buildDocument(doc, out, ctx("download"));
    expect(html).not.toContain("data-pm=");
    expect(html).not.toMatch(/sb_(publishable|secret)/);
    expect(html).not.toContain("supabase.co/auth");
    expect(html).not.toContain("PREVIEW_RUNTIME");
  });

  for (const id of ["minimal", "bento", "editorial"] as const) {
    it(`renders the sample in ${id} with no leakage and one h1`, () => {
      const d = docOf(SAMPLE);
      d.template = id;
      const tpl = getTemplate(id);
      const pub = buildDocument(d, tpl.render(d, ctx("public")), ctx("public"));
      expect(pub).not.toMatch(/undefined|\[object /);
      expect((pub.match(/<h1/g) || []).length).toBe(1);
      expect(pub).toContain("Alex Morgan");
      expect(pub).not.toContain("data-pm=");
      // preview mode adds data-pm
      const prev = buildDocument(d, tpl.render(d, ctx("preview")), ctx("preview"));
      expect(prev).toContain("data-pm=");
    });
  }

  it("renders the Sketchbook: static baseline + inline CONTENT, no leakage", () => {
    const d = docOf(SAMPLE); // template: sketchbook
    expect(d.template).toBe("sketchbook");
    const tpl = getTemplate("sketchbook");
    const pub = buildDocument(d, tpl.render(d, ctx("public")), ctx("public"));
    expect(pub).not.toMatch(/undefined|\[object /);
    expect(pub).toContain("window.CONTENT=");
    expect(pub).toContain('id="pm-ssr"'); // SSR baseline for crawlers/no-JS
    expect((pub.match(/<h1/g) || []).length).toBe(1); // baseline h1
    expect(pub).toContain("Alex Morgan");
    expect(pub).not.toContain("window.__PM_SRC="); // public does not define the tag map
    // preview injects the source-tag map + preview route
    const prev = buildDocument(d, tpl.render(d, ctx("preview")), ctx("preview"));
    expect(prev).toContain("window.__PM_SRC=");
    expect(prev).toContain("__PM_PREVIEW");
  });

  it("escapes </script> inside any embedded JSON", () => {
    const tricky = docOf("---\nname: \"</script><b>x\"\n---\nhi\n");
    tricky.template = "minimal";
    const out = t.render(tricky, ctx("public"));
    const html = buildDocument(tricky, out, ctx("public"));
    expect(html).not.toContain("</script><b>x");
  });
});
