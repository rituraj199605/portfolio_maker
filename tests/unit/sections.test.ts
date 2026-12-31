// U3: sections
import { describe, it, expect } from "vitest";
import { parse } from "../../src/core/parse";

function doc(src: string) {
  const r = parse(src);
  if (!r.ok) throw new Error("expected ok");
  return r.doc;
}

const FM = "---\nname: A\n---\n";

describe("U3 sections", () => {
  it("recognises heading aliases", () => {
    const d = doc(FM + "## Selected work\n\n### P\nyear: 2024\n\nhi\n");
    expect(d.byId.projects).toBeTruthy();
    expect(d.byId.projects.known).toBe(true);
  });

  it("supports explicit {#id}", () => {
    const d = doc(FM + "## Things I've made {#projects}\n\n### P\nyear: 2024\n\nhi\n");
    expect(d.byId.projects).toBeTruthy();
    expect(d.byId.projects.heading.text).toBe("Things I've made");
  });

  it("intro before the first ## is captured", () => {
    const d = doc(FM + "Hello there, this is intro.\n\n## About\n\nbio\n");
    expect(d.intro.length).toBeGreaterThan(0);
    expect(d.intro[0].t).toBe("p");
  });

  it("h1 in body is demoted to a section with a warning", () => {
    const d = doc(FM + "# Oops\n\ntext\n");
    expect(d.warnings.some((w) => w.code === "h1_in_body")).toBe(true);
    expect(d.sections.length).toBe(1);
  });

  it("duplicate section id → custom + warning", () => {
    const d = doc(FM + "## About\n\na\n\n## About\n\nb\n");
    expect(d.warnings.some((w) => w.code === "section_dupe")).toBe(true);
    expect(Object.keys(d.byId)).toContain("about");
    expect(Object.keys(d.byId)).toContain("about-2");
  });

  it("empty section is still listed but renders nothing", () => {
    const d = doc(FM + "## Projects\n");
    expect(d.byId.projects.entries.length).toBe(0);
    expect(d.byId.projects.intro.length).toBe(0);
  });
});
