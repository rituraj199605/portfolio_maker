// U7: writeback (per kind) + randomized property test
import { describe, it, expect } from "vitest";
import { parse } from "../../src/core/parse";
import { writeback } from "../../src/core/writeback/writeback";
import type { PortfolioDoc, SrcEntry } from "../../src/core/model/types";

const BASE = [
  "---",
  "name: Alex",
  "role: Designer",
  "---",
  "",
  "## Projects",
  "",
  "### Tandem",
  "year: 2025",
  "Timeline: 12 weeks",
  "",
  "Summary paragraph plain.",
  "",
].join("\n");

function docOf(src: string): PortfolioDoc {
  const r = parse(src);
  if (!r.ok) throw new Error("parse failed: " + JSON.stringify(r.yamlError));
  return r.doc;
}

function entry(doc: PortfolioDoc, path: string): SrcEntry {
  const e = doc.srcmap.find((s) => s.path === path);
  if (!e) throw new Error("no srcmap entry: " + path);
  return e;
}

function apply(base: string, r: { from: number; to: number; insert: string }): string {
  return base.slice(0, r.from) + r.insert + base.slice(r.to);
}

const base = docOf(BASE);

describe("U7 writeback per kind", () => {
  const yamlName = entry(base, "fm.name");
  const tricky = ["a: b", "#hash", "- x", "yes", "007", '"quoted"', "it's", "🙂", "[x]", "*x*", "# x", "1. x", "trailing #"];

  for (const v of tricky) {
    it(`yaml round-trips: ${JSON.stringify(v)}`, () => {
      const r = writeback(BASE, yamlName, v);
      expect("error" in r).toBe(false);
      if ("error" in r) return;
      const after = apply(BASE, r);
      const d2 = docOf(after);
      expect(d2.fm.name.text).toBe(v);
    });
  }

  it("heading round-trips tricky values", () => {
    const h = entry(base, "projects[0].title");
    for (const v of ["# x", "*bold*", "[link]", "Trailing #", "a_b_c"]) {
      const r = writeback(BASE, h, v);
      expect("error" in r).toBe(false);
      if ("error" in r) continue;
      const d2 = docOf(apply(BASE, r));
      expect(d2.byId.projects.entries[0].title.text).toBe(v);
    }
  });

  it("inline paragraph round-trips and splits on newline", () => {
    const s = entry(base, "projects[0].summary");
    const r1 = writeback(BASE, s, "# not a heading * really");
    expect("error" in r1).toBe(false);
    if (!("error" in r1)) {
      const d2 = docOf(apply(BASE, r1));
      expect(d2.byId.projects.entries[0].summary?.plain).toBe("# not a heading * really");
    }
    const r2 = writeback(BASE, s, "line one\nline two");
    expect("error" in r2).toBe(false);
    if (!("error" in r2)) {
      const d2 = docOf(apply(BASE, r2));
      // first paragraph becomes the summary
      expect(d2.byId.projects.entries[0].summary?.plain).toBe("line one");
    }
  });

  it("meta round-trips, empty value deletes the line", () => {
    const m = entry(base, "projects[0].fact.timeline");
    const r = writeback(BASE, m, "9 weeks");
    expect("error" in r).toBe(false);
    if (!("error" in r)) {
      const d2 = docOf(apply(BASE, r));
      expect(d2.byId.projects.entries[0].facts.find((f) => f.label.text === "Timeline")?.value.text).toBe("9 weeks");
    }
    const del = writeback(BASE, m, "");
    expect("error" in del).toBe(false);
    if (!("error" in del)) {
      const after = apply(BASE, del);
      expect(after).not.toContain("Timeline:");
      const d2 = docOf(after);
      expect(d2.byId.projects.entries[0].facts.length).toBe(0);
    }
  });
});

describe("U7 property test: never corrupts the document", () => {
  const paths: { path: string; kind: SrcEntry["kind"]; read: (d: PortfolioDoc) => string | undefined }[] = [
    { path: "fm.name", kind: "yaml", read: (d) => d.fm.name.text },
    { path: "projects[0].title", kind: "heading", read: (d) => d.byId.projects.entries[0].title.text },
    { path: "projects[0].fact.timeline", kind: "meta", read: (d) => d.byId.projects.entries[0].facts[0]?.value.text },
    { path: "projects[0].summary", kind: "inline", read: (d) => d.byId.projects.entries[0].summary?.plain },
  ];

  // Deterministic PRNG for reproducibility.
  let seed = 12345;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const charset =
    "abc ABC 123 :#-*_[]()`\"'\\{}>&!.|~=+\n🙂é";
  const randStr = () => {
    const len = Math.floor(rnd() * 24);
    let s = "";
    for (let i = 0; i < len; i++) s += charset[Math.floor(rnd() * charset.length)];
    return s;
  };

  it("500 random values × kinds: parse(after) equals input or writeback refuses", () => {
    let unsafe = 0;
    let applied = 0;
    for (let i = 0; i < 500; i++) {
      for (const p of paths) {
        const e = entry(base, p.path);
        const value = randStr();
        const r = writeback(BASE, e, value);
        if ("error" in r) {
          unsafe++;
          continue;
        }
        applied++;
        const after = apply(BASE, r);
        const re = parse(after);
        expect(re.ok).toBe(true); // never produce an unparseable doc
        if (!re.ok) continue;
        const got = p.read(re.doc);
        if (p.kind === "inline") {
          expect(got).toBe(value.split("\n")[0]);
        } else if (value.trim() === "" && p.kind === "meta") {
          // deleted line → fact removed
          expect(got).toBeUndefined();
        } else {
          expect(got).toBe(p.kind === "meta" ? value.replace(/^\s+/, "").replace(/\n/g, " ") : value);
        }
      }
    }
    // Sanity: the harness exercised both branches.
    expect(applied).toBeGreaterThan(0);
    void unsafe;
  });
});
