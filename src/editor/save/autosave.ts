// src/editor/save/autosave.ts — owner autosave with version check + local mirror.
// Design-spec E.5 / E.6 (M3 subset: docked owner, no pop-out).

import { browserClient } from "../../lib/supabase/browser";

export type SaveStatus = "saved" | "saving" | "offline" | "conflict" | "error" | "toolarge";

export interface SaverOpts {
  id: string;
  uid: string;
  version: number;
  onStatus: (status: SaveStatus, at?: number) => void;
  local?: boolean; // dev harness: mirror only, never hit the network
}

const MAX_BYTES = 262144;

export class Saver {
  private id: string;
  private uid: string;
  private baseVersion: number;
  private onStatus: SaverOpts["onStatus"];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private dirty = false;
  private current = "";
  private currentTemplate = "minimal";
  private lastSavedAt = 0;
  private local: boolean;
  conflict = false;

  constructor(o: SaverOpts) {
    this.id = o.id;
    this.uid = o.uid;
    this.baseVersion = o.version;
    this.onStatus = o.onStatus;
    this.local = !!o.local;
  }

  get version() {
    return this.baseVersion;
  }

  mirror(text: string) {
    try {
      localStorage.setItem(
        `pm:draft:${this.uid}`,
        JSON.stringify({ text, baseVersion: this.baseVersion, at: Date.now() })
      );
    } catch {
      /* quota / private mode */
    }
  }

  schedule(text: string, template: string) {
    this.current = text;
    this.currentTemplate = template;
    this.dirty = true;
    this.mirror(text);
    if (this.conflict) return; // paused until resolved
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 1500);
  }

  async flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.dirty || this.inFlight || this.conflict) return;
    if (byteLength(this.current) > MAX_BYTES) {
      this.onStatus("toolarge");
      return;
    }
    if (this.local) {
      this.dirty = false;
      this.mirror(this.current);
      this.lastSavedAt = Date.now();
      this.onStatus("saved", this.lastSavedAt);
      return;
    }
    this.inFlight = true;
    this.dirty = false;
    this.onStatus("saving");
    const text = this.current;
    const template = this.currentTemplate;
    try {
      const supabase = browserClient();
      const { data, error } = await supabase
        .from("portfolios")
        .update({ source: text, template })
        .eq("id", this.id)
        .eq("version", this.baseVersion)
        .select("version, updated_at")
        .single();
      if (error) {
        if (error.code === "PGRST116") {
          this.conflict = true;
          this.onStatus("conflict");
        } else {
          this.onStatus("error");
          this.dirty = true;
        }
        return;
      }
      this.baseVersion = data.version;
      this.lastSavedAt = Date.now();
      this.onStatus("saved", this.lastSavedAt);
      this.mirror(text);
    } catch {
      this.onStatus("offline");
      this.dirty = true;
      setTimeout(() => this.flush(), 4000);
    } finally {
      this.inFlight = false;
      if (this.dirty && !this.conflict) this.schedule(this.current, this.currentTemplate);
    }
  }

  /** Re-sync the base version after resolving a conflict (keep mine). */
  resolveKeepMine(latestVersion: number) {
    this.baseVersion = latestVersion;
    this.conflict = false;
    this.dirty = true;
    this.flush();
  }

  resolveLoadLatest(latestVersion: number) {
    this.baseVersion = latestVersion;
    this.conflict = false;
    this.dirty = false;
  }

  clearMirror() {
    try {
      localStorage.removeItem(`pm:draft:${this.uid}`);
    } catch {
      /* ignore */
    }
  }
}

export function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

export function readMirror(uid: string): { text: string; baseVersion: number; at: number } | null {
  try {
    const raw = localStorage.getItem(`pm:draft:${uid}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
