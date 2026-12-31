// U9: revlog mapping + stale check
import { describe, it, expect } from "vitest";
import { ChangeSet } from "@codemirror/state";
import { RevLog, sliceMatches } from "../../src/editor/doc/revlog";

// Helper: a ChangeSet over a doc of `len` that inserts `insert` at `at`
// (or deletes [at,at+del)).
function edit(len: number, at: number, del: number, insert: string): ChangeSet {
  return ChangeSet.of([{ from: at, to: at + del, insert }], len);
}

describe("U9 revlog", () => {
  it("identity when no changes since baseRev", () => {
    const log = new RevLog(0);
    expect(log.map(0, 5, 10)).toEqual({ from: 5, to: 10 });
  });

  it("insert BEFORE the range shifts it right", () => {
    const log = new RevLog(0);
    // doc length 20, insert "xxx" at pos 0
    log.push(edit(20, 0, 0, "xxx"));
    expect(log.map(0, 5, 10)).toEqual({ from: 8, to: 13 });
  });

  it("insert AFTER the range leaves it unchanged", () => {
    const log = new RevLog(0);
    log.push(edit(20, 15, 0, "xxx"));
    expect(log.map(0, 5, 10)).toEqual({ from: 5, to: 10 });
  });

  it("insert INSIDE the range extends `to` (assoc keeps the edge out)", () => {
    const log = new RevLog(0);
    log.push(edit(20, 7, 0, "zz"));
    const r = log.map(0, 5, 10);
    expect(r).toEqual({ from: 5, to: 12 });
  });

  it("deleting the whole range → null", () => {
    const log = new RevLog(0);
    log.push(edit(20, 5, 5, "")); // delete [5,10)
    expect(log.map(0, 5, 10)).toBeNull();
  });

  it("composes multiple revisions", () => {
    const log = new RevLog(0);
    log.push(edit(20, 0, 0, "ab")); // len 22, range now 7..12
    log.push(edit(22, 0, 0, "cd")); // len 24, range now 9..14
    expect(log.map(0, 5, 10)).toEqual({ from: 9, to: 14 });
    // mapping from the intermediate rev also works
    expect(log.map(1, 7, 12)).toEqual({ from: 9, to: 14 });
  });

  it("rev older than the retained window → null", () => {
    const log = new RevLog(0, 3);
    for (let i = 0; i < 5; i++) log.push(edit(20 + i, 0, 0, "x"));
    // baseRev 0 was evicted (only last 3 change-sets kept)
    expect(log.map(0, 5, 10)).toBeNull();
    // a recent rev still maps
    expect(log.map(log.rev, 5, 10)).toEqual({ from: 5, to: 10 });
  });

  it("sliceMatches detects the stale/expected mismatch", () => {
    expect(sliceMatches("hello world", 0, 5, "hello")).toBe(true);
    expect(sliceMatches("hello world", 0, 5, "HELLO")).toBe(false);
  });
});
