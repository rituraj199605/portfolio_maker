// src/editor/preview/host.ts
// Editor-side manager for the sandboxed preview iframe: keeps the SrcMap + text +
// block map for the last 8 renders (keyed by rev), relays frame events to the
// owner, and pushes renders (morph) / mode / flash to the frame. Design-spec D.1–D.3.

import type { SrcEntry } from "../../core/model/types";

export interface CommitInput {
  entry: SrcEntry;
  base: string;
  value: string;
  rev: number;
}
export interface HostHandlers {
  onReady?: () => void;
  onCommit: (input: CommitInput) => boolean | Promise<boolean>; // true = applied
  onReveal: (entry: SrcEntry, rev: number) => void;
  onRevealBlock: (key: string, rev: number) => void;
  onScroll?: (y: number) => void;
  onBegin?: (id: number) => void;
  onCancel?: () => void;
}

interface RevState {
  rev: number;
  text: string;
  srcmap: SrcEntry[];
  blockMap: Record<string, { from: number; to: number }>;
}

const KEEP = 8;

export class PreviewHost {
  private iframe: HTMLIFrameElement;
  private handlers: HostHandlers;
  private revs = new Map<number, RevState>();
  private ready = false;
  private onReadyQueue: (() => void)[] = [];

  constructor(iframe: HTMLIFrameElement, handlers: HostHandlers) {
    this.iframe = iframe;
    this.handlers = handlers;
    window.addEventListener("message", this.onMessage);
  }

  destroy() {
    window.removeEventListener("message", this.onMessage);
  }

  store(state: RevState) {
    this.revs.set(state.rev, state);
    // keep only the last KEEP revs
    const keys = [...this.revs.keys()].sort((a, b) => a - b);
    while (keys.length > KEEP) {
      const k = keys.shift()!;
      this.revs.delete(k);
    }
  }

  /** Full (re)load via srcdoc — first load, template change, theme change. */
  load(html: string, rev: number) {
    this.ready = false;
    const stamped = html.replace(/<body/, `<body data-pm-rev="${rev}"`);
    this.iframe.srcdoc = stamped;
  }

  /** In-place morph render for same-template updates. */
  render(rev: number, body: string, htmlAttrs: Record<string, string>, bodyAttrs: Record<string, string>) {
    this.postToFrame({ type: "pm:render", rev, body, htmlAttrs, bodyAttrs });
  }

  setMode(edit: boolean, paused: boolean) {
    this.whenReady(() => this.postToFrame({ type: "pm:mode", edit, paused }));
  }

  flash(id: number) {
    this.postToFrame({ type: "pm:flash", id });
  }

  print() {
    this.postToFrame({ type: "pm:print" });
  }

  private whenReady(fn: () => void) {
    if (this.ready) fn();
    else this.onReadyQueue.push(fn);
  }

  private postToFrame(msg: Record<string, unknown>) {
    this.iframe.contentWindow?.postMessage(msg, "*");
  }

  private onMessage = (e: MessageEvent) => {
    if (e.source !== this.iframe.contentWindow) return;
    const msg = e.data as { type?: string; [k: string]: unknown };
    if (!msg || typeof msg.type !== "string" || !msg.type.startsWith("pm:")) return;

    switch (msg.type) {
      case "pm:ready": {
        this.ready = true;
        this.onReadyQueue.splice(0).forEach((fn) => fn());
        this.handlers.onReady?.();
        break;
      }
      case "pm:begin":
        this.handlers.onBegin?.(Number(msg.id));
        break;
      case "pm:cancel":
        this.handlers.onCancel?.();
        break;
      case "pm:scroll":
        this.handlers.onScroll?.(Number(msg.y));
        break;
      case "pm:commit": {
        const rev = Number(msg.rev);
        const id = Number(msg.id);
        const state = this.revs.get(rev);
        const entry = state?.srcmap[id];
        if (!state || !entry) {
          this.postToFrame({ type: "pm:commit-result", ok: false, id });
          break;
        }
        Promise.resolve(this.handlers.onCommit({ entry, base: state.text, value: String(msg.value), rev }))
          .then((ok) => this.postToFrame({ type: "pm:commit-result", ok, id }))
          .catch(() => this.postToFrame({ type: "pm:commit-result", ok: false, id }));
        break;
      }
      case "pm:reveal": {
        const rev = Number(msg.rev);
        const entry = this.revs.get(rev)?.srcmap[Number(msg.id)];
        if (entry) this.handlers.onReveal(entry, rev);
        break;
      }
      case "pm:reveal-block": {
        this.handlers.onRevealBlock(String(msg.key), Number(msg.rev));
        break;
      }
    }
  };

  blockRange(rev: number, key: string): { from: number; to: number } | undefined {
    return this.revs.get(rev)?.blockMap[key];
  }
}
