// src/editor/doc/bus.ts
// BroadcastChannel envelope for the pop-out editor protocol. Design-spec E.2.
// Dedups per sender (seq) and exposes the current ownership epoch.

export interface Envelope {
  v: 1;
  type: string;
  from: string;
  epoch: number;
  seq: number;
  [k: string]: unknown;
}

export type BusRole = "main" | "source";

export class EditorBus {
  readonly from: string;
  private ch: BroadcastChannel;
  private seq = 0;
  private epoch = 0;
  private lastSeen = new Map<string, number>();
  private handler: (env: Envelope) => void;

  constructor(portfolioId: string, handler: (env: Envelope) => void) {
    this.from = (crypto.randomUUID?.() ?? String(Math.random())).slice(0, 12);
    this.handler = handler;
    this.ch = new BroadcastChannel(`pm:editor:${portfolioId}`);
    this.ch.onmessage = (e: MessageEvent) => {
      const env = e.data as Envelope;
      if (!env || env.v !== 1 || env.from === this.from) return;
      const last = this.lastSeen.get(env.from) ?? -1;
      if (env.seq <= last) return;
      this.lastSeen.set(env.from, env.seq);
      this.handler(env);
    };
  }

  setEpoch(n: number) {
    this.epoch = n;
  }
  getEpoch() {
    return this.epoch;
  }

  post(type: string, payload: Record<string, unknown> = {}) {
    const env: Envelope = { v: 1, type, from: this.from, epoch: this.epoch, seq: this.seq++, ...payload };
    this.ch.postMessage(env);
  }

  close() {
    try {
      this.ch.close();
    } catch {
      /* ignore */
    }
  }
}
