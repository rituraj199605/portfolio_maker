// U2: YAML + source map
import { describe, it, expect } from "vitest";
import { parse } from "../../src/core/parse";

function doc(src: string) {
  const r = parse(src);
  if (!r.ok) throw new Error("expected ok: " + JSON.stringify(r.yamlError));
  return r.doc;
}

describe("U2 yaml + source map", () => {
  it("plain / single / double quoted scalars slice to raw", () => {
    const d = doc(
      "---\nname: Alex\nrole: 'Product Designer'\nheadline: \"Hello {word}\"\n---\nx\n"
    );
    const src = d.srcmap;
    const name = src.find((s) => s.path === "fm.name")!;
    const role = src.find((s) => s.path === "fm.role")!;
    const head = src.find((s) => s.path === "fm.headline")!;
    expect(name.value).toBe("Alex");
    expect(role.value).toBe("Product Designer");
    expect(role.raw).toBe("'Product Designer'");
    expect(head.value).toBe("Hello {word}");
    expect(head.raw).toBe('"Hello {word}"');
    expect(head.tokens?.word).toBe(true);
  });

  it("flow sequence item (links map) registers jump ranges", () => {
    const d = doc("---\nname: A\nlinks:\n  github: https://x.test/g\n---\n");
    const gh = d.srcmap.find((s) => s.path === "fm.links.github")!;
    expect(gh.kind).toBe("jump");
    expect(gh.value).toBe("https://x.test/g");
  });

  it("unclosed quote reports a yaml error with a line", () => {
    const r = parse('---\nname: A\nlocation: "Lisbon\n---\nx\n');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.yamlError.line).toBeGreaterThanOrEqual(3);
      expect(typeof r.yamlError.message).toBe("string");
    }
  });

  it("resume: [My CV](...) gives the specific quoting hint", () => {
    const r = parse("---\nname: A\nresume: [My CV](https://x.test/cv.pdf)\n---\nx\n");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.yamlError.message).toMatch(/must be quoted/i);
  });

  it("unknown template falls back to minimal + warning", () => {
    const d = doc("---\nname: A\ntemplate: fancy\n---\nx\n");
    expect(d.template).toBe("minimal");
    expect(d.warnings.some((w) => w.code === "template_unknown")).toBe(true);
  });
});
