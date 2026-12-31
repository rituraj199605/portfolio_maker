// U4: entries
import { describe, it, expect } from "vitest";
import { parse } from "../../src/core/parse";

function doc(src: string) {
  const r = parse(src);
  if (!r.ok) throw new Error("expected ok");
  return r.doc;
}

const FM = "---\nname: A\n---\n";

describe("U4 entries", () => {
  it("parses metadata block, unknown keys become facts", () => {
    const d = doc(
      FM +
        "## Projects\n\n### Tandem\nyear: 2025\nrole: Designer\ntags: A, B\nTimeline: 12 weeks\n\nSummary here.\n"
    );
    const e = d.byId.projects.entries[0];
    expect(e.title.text).toBe("Tandem");
    expect(e.meta.year.text).toBe("2025");
    expect(e.meta.role.text).toBe("Designer");
    expect(e.tags.map((t) => t.text)).toEqual(["A", "B"]);
    expect(e.facts.find((f) => f.label.text === "Timeline")?.value.text).toBe("12 weeks");
    expect(e.summary?.plain).toBe("Summary here.");
  });

  it("D-PM-5: a non-matching line starts the summary with a warning (no text dropped)", () => {
    const d = doc(
      FM + "## Projects\n\n### Tandem\nyear: 2025\nThis is actually the summary.\n\nmore\n"
    );
    const e = d.byId.projects.entries[0];
    expect(e.meta.year.text).toBe("2025");
    expect(d.warnings.some((w) => w.code === "meta_no_blank")).toBe(true);
    expect(e.summary?.plain).toContain("This is actually the summary.");
  });

  it("no metadata block when the first line is not a metadata line", () => {
    const d = doc(FM + "## Projects\n\n### Tandem\nJust a summary straight away.\n");
    const e = d.byId.projects.entries[0];
    expect(Object.keys(e.meta).length).toBe(0);
    expect(e.summary?.plain).toBe("Just a summary straight away.");
  });

  it("repeated link: accumulates", () => {
    const d = doc(
      FM +
        "## Projects\n\n### P\nyear: 2024\nlink: [GitHub](https://x.test/g)\nlink: https://x.test/d\n\ns\n"
    );
    const e = d.byId.projects.entries[0];
    expect(e.links.length).toBe(2);
    expect(e.links[0].label.text).toBe("GitHub");
    expect(e.links[1].label.text).toBe("Visit");
  });

  it("cover: image is parsed", () => {
    const d = doc(
      FM + "## Projects\n\n### P\nyear: 2024\ncover: ![alt](/samples/tandem-cover.svg)\n\ns\n"
    );
    const e = d.byId.projects.entries[0];
    expect(e.cover?.url).toBe("/samples/tandem-cover.svg");
    expect(e.cover?.alt).toBe("alt");
  });

  it("dates formats parse (hyphen, en dash, to, present)", () => {
    const d = doc(
      FM +
        "## Experience\n\n### One\ndates: 2019-04 - 2023-01\n\n### Two\ndates: Mar 2019 to present\n\n### Three\ndates: 2017 – 2019\n"
    );
    const [a, b, c] = d.byId.experience.entries;
    expect(a.dates?.start).toBe("2019-04");
    expect(a.dates?.end).toBe("2023-01");
    expect(b.dates?.present).toBe(true);
    expect(c.dates?.start).toBe("2017");
    expect(c.dates?.end).toBe("2019");
  });

  it("duplicate slug gets -2 with a warning", () => {
    const d = doc(
      FM + "## Projects\n\n### Same\nyear: 2024\n\na\n\n### Same\nyear: 2023\n\nb\n"
    );
    const slugs = d.byId.projects.entries.map((e) => e.slug);
    expect(slugs).toEqual(["same", "same-2"]);
    expect(d.warnings.some((w) => w.code === "slug_dupe")).toBe(true);
  });

  it("featured: no is honoured", () => {
    const d = doc(FM + "## Projects\n\n### P\nyear: 2024\nfeatured: no\n\ns\n");
    expect(d.byId.projects.entries[0].featured).toBe(false);
  });
});
