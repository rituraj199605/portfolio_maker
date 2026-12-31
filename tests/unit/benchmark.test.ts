// parse performance budget (design-spec C.3: ≤ 30 ms for the sample)
import { describe, it, expect } from "vitest";
import { parse } from "../../src/core/parse";
import { SAMPLE } from "../../src/core/sample/sample";

describe("parse benchmark", () => {
  it("parses the sample in well under budget", () => {
    // warm up
    for (let i = 0; i < 20; i++) parse(SAMPLE);
    const t0 = performance.now();
    const N = 50;
    for (let i = 0; i < N; i++) parse(SAMPLE);
    const avg = (performance.now() - t0) / N;
    console.log(`parse() avg for sample: ${avg.toFixed(2)} ms`);
    expect(avg).toBeLessThan(30);
  });
});
