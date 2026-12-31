// parse performance budget (design-spec C.3: ≤ 30 ms for the sample)
import { describe, it, expect } from "vitest";
import { parse } from "../../src/core/parse";
import { SAMPLE } from "../../src/core/sample/sample";

describe("parse benchmark", () => {
  it("parses the sample within budget (best-of-N, immune to CPU contention)", () => {
    // warm up
    for (let i = 0; i < 20; i++) parse(SAMPLE);
    let best = Infinity;
    for (let i = 0; i < 50; i++) {
      const t0 = performance.now();
      parse(SAMPLE);
      best = Math.min(best, performance.now() - t0);
    }
    console.log(`parse() best for sample: ${best.toFixed(2)} ms`);
    // Design-spec C.3 budget is 30 ms; best-case reflects the parser cost, not machine load.
    expect(best).toBeLessThan(30);
  });
});
