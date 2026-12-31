// U5: body blocks
import { describe, it, expect } from "vitest";
import { parse } from "../../src/core/parse";
import type { Block } from "../../src/core/model/types";

function doc(src: string) {
  const r = parse(src, { origin: "https://site.test" });
  if (!r.ok) throw new Error("expected ok");
  return r.doc;
}

const FM = "---\nname: A\n---\n";

function bodyOf(d: ReturnType<typeof doc>): Block[] {
  return d.byId.projects.entries[0].body;
}

describe("U5 body blocks", () => {
  it("2–6 images on consecutive lines → gallery", () => {
    const d = doc(
      FM +
        "## Projects\n\n### P\nyear: 2024\n\nsum\n\n" +
        "![a](/samples/tandem-1.svg)\n![b](/samples/tandem-2.svg)\n![c](/samples/tandem-3.svg)\n"
    );
    const g = bodyOf(d).find((b) => b.t === "gallery");
    expect(g && g.t === "gallery" && g.imgs.length).toBe(3);
    if (g && g.t === "gallery") expect(g.cols).toBe(3);
  });

  it("single image paragraph → img block with title as caption", () => {
    const d = doc(
      FM + '## Projects\n\n### P\nyear: 2024\n\nsum\n\n![a](/samples/northwind-1.svg "Cap.")\n'
    );
    const img = bodyOf(d).find((b) => b.t === "img");
    expect(img && img.t === "img" && img.img.title).toBe("Cap.");
  });

  it("blockquote with -- cite", () => {
    const d = doc(
      FM + "## Projects\n\n### P\nyear: 2024\n\nsum\n\n> Nice quote.\n> -- Someone\n"
    );
    const q = bodyOf(d).find((b) => b.t === "quote");
    expect(q && q.t === "quote" && q.cite?.text).toBe("Someone");
  });

  it("raw HTML is escaped, never executed", () => {
    const d = doc(FM + "## Notes\n\n<script>alert(1)</script>\n");
    const sec = d.byId.notes;
    const html = JSON.stringify(sec.blocks);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("javascript: url is dropped with a warning (via mdast-html md block)", () => {
    const d = doc(FM + "## Notes\n\n| a |\n|---|\n| [x](javascript:alert(1)) |\n");
    const sec = d.byId.notes;
    const md = sec.blocks.find((b) => b.t === "md");
    expect(md && md.t === "md" && md.html.includes("javascript:")).toBe(false);
    expect(d.warnings.some((w) => w.code === "url_dropped")).toBe(true);
  });
});
