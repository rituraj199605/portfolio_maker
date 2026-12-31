// src/core/parse/ctx.ts
// Accumulates the source map and warnings during a parse, and converts
// absolute offsets to 1-based line numbers. Design-spec C.4.

import type { EditKind, Src, SrcEntry, Warning } from "../model/types";

export class ParseContext {
  readonly source: string;
  readonly srcmap: SrcEntry[] = [];
  readonly warnings: Warning[] = [];
  private lineStarts: number[];

  constructor(source: string) {
    this.source = source;
    this.lineStarts = [0];
    for (let i = 0; i < source.length; i++) {
      if (source.charCodeAt(i) === 10 /* \n */) this.lineStarts.push(i + 1);
    }
  }

  /** 1-based line number for an absolute offset. */
  lineAt(offset: number): number {
    // binary search
    let lo = 0;
    let hi = this.lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.lineStarts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  }

  /** 1-based column for an absolute offset. */
  colAt(offset: number): number {
    const line = this.lineAt(offset);
    return offset - this.lineStarts[line - 1] + 1;
  }

  /** Register a source range and return a Src handle (index into the map). */
  addSrc(
    from: number,
    to: number,
    kind: EditKind,
    path: string,
    value: string,
    tokens?: { word: boolean }
  ): Src {
    const id = this.srcmap.length;
    const raw = this.source.slice(from, to);
    this.srcmap.push({ id, from, to, kind, path, raw, value, tokens });
    return { id, kind };
  }

  /** A 'jump' src that points at a location (click reveals the source). */
  jump(from: number, to: number, path: string, value = ""): Src {
    return this.addSrc(from, to, "jump", path, value);
  }

  warn(
    code: string,
    message: string,
    offsetOrLine: number,
    opts: { from?: number; to?: number; severity?: "warning" | "info"; isLine?: boolean } = {}
  ): void {
    const line = opts.isLine ? offsetOrLine : this.lineAt(offsetOrLine);
    this.warnings.push({
      code,
      message,
      line,
      from: opts.from,
      to: opts.to,
      severity: opts.severity ?? "warning",
    });
  }
}
