// src/editor/doc/revlog.ts
// Maps a source range captured at an older render revision onto the current
// document, and detects stale edits. Design-spec D.3/D.5. Pure (ChangeSet only).

import { ChangeSet } from "@codemirror/state";

export interface Remapped {
  from: number;
  to: number;
}

export class RevLog {
  private entries: { rev: number; changes: ChangeSet }[] = [];
  private cur: number;
  private max: number;

  constructor(initialRev = 0, max = 200) {
    this.cur = initialRev;
    this.max = max;
  }

  get rev(): number {
    return this.cur;
  }

  /** Record the change that advanced the document to a new revision. */
  push(changes: ChangeSet): number {
    this.cur += 1;
    this.entries.push({ rev: this.cur, changes });
    if (this.entries.length > this.max) this.entries.shift();
    return this.cur;
  }

  /** Map a [from,to) range from `baseRev` coordinates to the current document. */
  map(baseRev: number, from: number, to: number): Remapped | null {
    if (baseRev > this.cur) return null;
    if (baseRev === this.cur) return { from, to };
    const oldest = this.entries.length ? this.entries[0].rev : this.cur + 1;
    if (baseRev < oldest - 1) return null; // the needed change-set has been evicted

    let composed: ChangeSet | null = null;
    for (const e of this.entries) {
      if (e.rev > baseRev) composed = composed ? composed.compose(e.changes) : e.changes;
    }
    if (!composed) return { from, to };

    const f = composed.mapPos(from, 1);
    const t = composed.mapPos(to, -1);
    if (t < f) return null; // inverted
    if (t === f && from !== to) return null; // a non-empty range collapsed → deleted
    return { from: f, to: t };
  }
}

/** The stale check: the current slice must still equal what the editor rendered. */
export function sliceMatches(docText: string, from: number, to: number, expected: string): boolean {
  return docText.slice(from, to) === expected;
}
