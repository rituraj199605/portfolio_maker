"use client";

// The popped-out source window (/editor/source). Becomes the document OWNER on
// handoff from the main window: holds the only CodeMirror (with undo history),
// autosaves, broadcasts the text, and applies commit intents from the main
// window's preview. Design-spec E.

import { useEffect, useRef, useState, useCallback } from "react";
import type { EditorView } from "@codemirror/view";
import type { ChangeSet } from "@codemirror/state";
import { createEditor, createEditorFromJSON, serializeState } from "./cm/setup";
import { reveal } from "./cm/flash";
import { RevLog } from "./doc/revlog";
import { EditorBus, type Envelope } from "./doc/bus";
import { applyCommit } from "./doc/apply";
import { parse } from "../core/parse";
import { Saver, type SaveStatus } from "./save/autosave";
import type { EditorInit } from "./EditorApp";
import styles from "./source.module.css";

const KEEP = 8;

export function SourceEditor({ init }: { init: EditorInit }) {
  const hostElRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const revlogRef = useRef<RevLog>(new RevLog(0));
  const saverRef = useRef<Saver | null>(null);
  const busRef = useRef<EditorBus | null>(null);
  const textsByRev = useRef<Map<number, string>>(new Map());
  const ownerRef = useRef(false);
  const sentDockRef = useRef(false);
  const docThrottle = useRef<{ timer: ReturnType<typeof setTimeout> | null; last: number }>({ timer: null, last: 0 });

  const [status, setStatus] = useState<SaveStatus>("saved");
  const [name, setName] = useState("your portfolio");
  const [warnCount, setWarnCount] = useState(0);
  const [mainGone, setMainGone] = useState(false);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const storeText = useCallback((rev: number, text: string) => {
    textsByRev.current.set(rev, text);
    const keys = [...textsByRev.current.keys()].sort((a, b) => a - b);
    while (keys.length > KEEP) textsByRev.current.delete(keys.shift()!);
  }, []);

  const broadcastDoc = useCallback((rev: number, text: string) => {
    const t = docThrottle.current;
    const now = Date.now();
    const send = () => {
      t.last = Date.now();
      busRef.current?.post("doc", { rev: revlogRef.current.rev, text: viewRef.current?.state.doc.toString() ?? text });
    };
    if (now - t.last >= 100) {
      send();
    } else if (!t.timer) {
      t.timer = setTimeout(() => {
        t.timer = null;
        send();
      }, 100);
    }
  }, []);

  const onDocText = useCallback(
    (text: string) => {
      storeText(revlogRef.current.rev, text);
      const m = /^name:\s*(.+)$/m.exec(text);
      if (m) setName(m[1].trim().replace(/^["']|["']$/g, ""));
      const r = parse(text);
      setWarnCount(r.ok ? r.doc.warnings.length : 0);
      broadcastDoc(revlogRef.current.rev, text);
      saverRef.current?.schedule(text, templateOf(text));
    },
    [broadcastDoc, storeText]
  );

  const becomeOwner = useCallback(
    (state: unknown | null, rev: number, version: number, fallbackDoc: string) => {
      if (!hostElRef.current) return;
      if (viewRef.current) {
        viewRef.current.destroy();
        viewRef.current = null;
      }
      revlogRef.current = new RevLog(rev);
      const saver = new Saver({
        id: init.id,
        uid: init.uid,
        version,
        local: init.local,
        onStatus: (s) => {
          setStatus(s);
          busRef.current?.post("status", { save: s });
        },
      });
      saverRef.current = saver;

      const args = {
        onChange: (doc: string) => onDocText(doc),
        onDocChanged: (changes: ChangeSet) => {
          revlogRef.current.push(changes);
        },
        onBlur: () => saver.flush(),
      };
      const view = state
        ? createEditorFromJSON(state, hostElRef.current, args)
        : createEditor({ parent: hostElRef.current, doc: fallbackDoc, ...args });
      viewRef.current = view;
      ownerRef.current = true;

      const text = view.state.doc.toString();
      storeText(rev, text);
      const nm = /^name:\s*(.+)$/m.exec(text);
      if (nm) setName(nm[1].trim().replace(/^["']|["']$/g, ""));
      const pr = parse(text);
      setWarnCount(pr.ok ? pr.doc.warnings.length : 0);
      setReady(true);
      busRef.current?.post("doc", { rev, text });
    },
    [init.id, init.uid, init.local, onDocText, storeText]
  );

  useEffect(() => {
    const bus = new EditorBus(init.id, onMessage);
    busRef.current = bus;
    bus.post("hello", { role: "source" });

    // If the main window never hands off (opened directly), fall back after 1.5s.
    const fallback = setTimeout(() => {
      if (!ownerRef.current) {
        bus.setEpoch(1);
        becomeOwner(null, 0, init.version, init.source);
        setMainGone(true);
      }
    }, 1500);

    function onMessage(env: Envelope) {
      switch (env.type) {
        case "handoff": {
          clearTimeout(fallback);
          bus.setEpoch(Number(env.epoch));
          becomeOwner(env.state ?? null, Number(env.rev), Number(env.version), String(env.source ?? ""));
          bus.post("handoff-ack", { epoch: env.epoch });
          break;
        }
        case "commit": {
          if (!ownerRef.current || !viewRef.current) {
            bus.post("commit-result", { editId: env.editId, ok: false });
            break;
          }
          const rev = Number(env.rev);
          const text = textsByRev.current.get(rev);
          let ok = false;
          if (text != null) {
            const pr = parse(text);
            const entry = pr.ok ? pr.doc.srcmap[Number(env.id)] : undefined;
            if (entry) {
              ok = applyCommit(viewRef.current, revlogRef.current, { entry, base: text, value: String(env.value), rev }, showToast);
            }
          }
          bus.post("commit-result", { editId: env.editId, ok });
          break;
        }
        case "reveal": {
          const rev = Number(env.rev);
          const text = textsByRev.current.get(rev);
          const pr = text != null ? parse(text) : null;
          const entry = pr && pr.ok ? pr.doc.srcmap[Number(env.id)] : undefined;
          if (entry && viewRef.current) {
            const mp = revlogRef.current.map(rev, entry.from, entry.to);
            if (mp) reveal(viewRef.current, mp.from, mp.to);
          }
          break;
        }
        case "hello": {
          if (env.role === "main" && ownerRef.current && viewRef.current) {
            setMainGone(false);
            bus.post("owner-here", { rev: revlogRef.current.rev, text: viewRef.current.state.doc.toString() });
          }
          break;
        }
        case "dock-request": {
          dock();
          break;
        }
        case "bye": {
          setMainGone(true);
          break;
        }
      }
    }

    const onPageHide = () => {
      saverRef.current?.flush();
      // Preserve undo history on close by handing the state back to main.
      if (ownerRef.current && viewRef.current && !sentDockRef.current) {
        bus.post("dock", {
          state: serializeState(viewRef.current),
          rev: revlogRef.current.rev,
          version: saverRef.current?.version ?? init.version,
        });
      } else {
        bus.post("bye");
      }
    };
    window.addEventListener("pagehide", onPageHide);

    return () => {
      clearTimeout(fallback);
      window.removeEventListener("pagehide", onPageHide);
      bus.close();
      viewRef.current?.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function dock() {
    const view = viewRef.current;
    if (!view) {
      window.close();
      return;
    }
    sentDockRef.current = true;
    busRef.current?.setEpoch(busRef.current.getEpoch() + 1);
    busRef.current?.post("dock", {
      state: serializeState(view),
      rev: revlogRef.current.rev,
      version: saverRef.current?.version ?? init.version,
    });
    saverRef.current?.flush();
    window.close();
  }

  return (
    <div className={styles.app}>
      <div className={styles.toolbar}>
        <span className={styles.brand}>Source</span>
        <span className={styles.docname}>{name}</span>
        <span className={styles.spacer} />
        <span className={styles.status}>{statusText(status)}</span>
        {warnCount > 0 && <span className={styles.status}>{warnCount} warnings</span>}
        <button className={styles.btn} onClick={dock}>
          Dock editor
        </button>
        <button className={styles.btn} onClick={() => window.open("/editor", "_blank")}>
          Show preview
        </button>
      </div>
      {mainGone && (
        <div className={styles.banner} role="status">
          <span>Main window closed.</span>
          <button className={styles.btn} onClick={() => window.open("/editor", "pm-main")}>
            Reopen preview
          </button>
        </div>
      )}
      {!ready && !mainGone && <div className={styles.banner}>Connecting to the editor…</div>}
      <div className={styles.body}>
        <div ref={hostElRef} className={styles.cmHost} />
      </div>
      {toast && (
        <div className={styles.toast} role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function statusText(s: SaveStatus): string {
  switch (s) {
    case "saving":
      return "Saving…";
    case "saved":
      return "Saved";
    case "offline":
      return "Offline — kept here";
    case "conflict":
      return "Conflict";
    case "error":
      return "Not saved — retry";
    case "toolarge":
      return "Too large to save";
  }
}

function templateOf(source: string): string {
  const m = /^template:\s*([A-Za-z]+)/m.exec(source);
  return m?.[1] ?? "minimal";
}
