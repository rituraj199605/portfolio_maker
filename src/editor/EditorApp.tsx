"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { EditorView } from "@codemirror/view";
import type { ChangeSet } from "@codemirror/state";
import { setDiagnostics, type Diagnostic } from "@codemirror/lint";
import { isolateHistory } from "@codemirror/commands";
import { createEditor, createEditorFromJSON, serializeState } from "./cm/setup";
import { reveal } from "./cm/flash";
import { renderPreview, setTemplateInSource } from "./preview/build";
import { PreviewHost, type CommitInput } from "./preview/host";
import { RevLog } from "./doc/revlog";
import { EditorBus, type Envelope } from "./doc/bus";
import { applyCommit as applyCommitToView } from "./doc/apply";
import { Saver, readMirror, type SaveStatus } from "./save/autosave";
import { browserClient } from "../lib/supabase/browser";
import { localUsernameStatus, suggestUsername, type UsernameStatus } from "../core/model/username";
import { TEMPLATE_META, TEMPLATE_ORDER } from "../templates/meta";
import type { Warning } from "../core/model/types";
import { Button } from "../ui/Button";
import styles from "./EditorApp.module.css";

export interface EditorInit {
  id: string;
  uid: string;
  source: string;
  template: string;
  username: string | null;
  version: number;
  publishedVersion: number | null;
  updatedAt: string;
  siteUrl: string;
  local?: boolean; // dev harness: no DB, mirror-only save
  sourcePath?: string; // route the Pop out window opens (default /editor/source)
}

export function EditorApp({ init }: { init: EditorInit }) {
  const router = useRouter();
  const hostElRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const previewHostRef = useRef<PreviewHost | null>(null);
  const revlogRef = useRef<RevLog>(new RevLog(0));
  const lastTemplateRef = useRef<string>("");
  const saverRef = useRef<Saver | null>(null);
  const renderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sourceRef = useRef<string>(init.source);
  const editModeRef = useRef<boolean>(true);
  const pausedRef = useRef<boolean>(false);
  const ownerRef = useRef<boolean>(true); // main starts as the docked owner
  const busRef = useRef<EditorBus | null>(null);
  const sourceWinRef = useRef<Window | null>(null);
  const pendingCommits = useRef<Map<string, (ok: boolean) => void>>(new Map());
  const editIdRef = useRef(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [status, setStatus] = useState<SaveStatus>("saved");
  const [statusAt, setStatusAt] = useState<number>();
  const [version, setVersion] = useState(init.version);
  const [publishedVersion, setPublishedVersion] = useState<number | null>(init.publishedVersion);
  const [username, setUsername] = useState<string | null>(init.username);
  const [templateId, setTemplateId] = useState(normalizeTemplate(init.template));
  const [pubSuggestion, setPubSuggestion] = useState("");
  const [paused, setPaused] = useState<{ line: number; message: string } | null>(null);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [warnOpen, setWarnOpen] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [editMode, setEditMode] = useState(true);
  const [popped, setPopped] = useState(false);
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [tab, setTab] = useState<"source" | "preview">("source");
  const [menuOpen, setMenuOpen] = useState(false);
  const [pubOpen, setPubOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : init.siteUrl;

  const showToast = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const pushDiagnostics = useCallback((ws: Warning[]) => {
    const view = viewRef.current;
    if (!view) return;
    const diags: Diagnostic[] = ws.map((w) => {
      const line = Math.min(Math.max(1, w.line), view.state.doc.lines);
      const l = view.state.doc.line(line);
      return {
        from: w.from ?? l.from,
        to: w.to ?? l.to,
        severity: w.severity === "info" ? "info" : "warning",
        message: w.message,
      };
    });
    view.dispatch(setDiagnostics(view.state, diags));
  }, []);

  const renderNow = useCallback(
    (src: string) => {
      const host = previewHostRef.current;
      if (!host) return;
      const rev = revlogRef.current.rev;
      const res = renderPreview(src, origin, init.updatedAt);
      if (!res.ok) {
        pausedRef.current = true;
        setPaused({ line: res.yamlError!.line, message: res.yamlError!.message });
        host.setMode(editModeRef.current, true);
        return;
      }
      pausedRef.current = false;
      setPaused(null);
      setWarnings(res.warnings ?? []);
      pushDiagnostics(res.warnings ?? []);
      host.store({ rev, text: src, srcmap: res.srcmap!, blockMap: res.blockMap! });
      const tpl = res.template!;
      const reload = TEMPLATE_META[tpl]?.previewStrategy === "reload";
      if (tpl !== lastTemplateRef.current || reload) {
        lastTemplateRef.current = tpl;
        host.load(res.html!, rev);
        host.setMode(editModeRef.current, false);
      } else {
        host.render(rev, res.body!, res.htmlAttrs!, res.bodyAttrs!);
      }
    },
    [origin, init.updatedAt, pushDiagnostics]
  );

  const scheduleRender = useCallback(
    (src: string) => {
      if (renderTimer.current) clearTimeout(renderTimer.current);
      renderTimer.current = setTimeout(() => renderNow(src), 150);
    },
    [renderNow]
  );

  const editorArgs = useCallback(
    () => ({
      onChange: (doc: string) => {
        sourceRef.current = doc;
        setTemplateId(normalizeTemplate(parseTemplateLine(doc)));
        scheduleRender(doc);
        saverRef.current?.schedule(doc, normalizeTemplate(parseTemplateLine(doc)));
      },
      onDocChanged: (changes: ChangeSet) => revlogRef.current.push(changes),
      onBlur: () => saverRef.current?.flush(),
    }),
    [scheduleRender]
  );

  // Replica render (popped): render the owner's broadcast text without a local CM.
  const renderReplica = useCallback(
    (rev: number, text: string) => {
      const host = previewHostRef.current;
      if (!host) return;
      sourceRef.current = text;
      setTemplateId(normalizeTemplate(parseTemplateLine(text)));
      const res = renderPreview(text, origin, init.updatedAt);
      if (!res.ok) {
        pausedRef.current = true;
        setPaused({ line: res.yamlError!.line, message: res.yamlError!.message });
        host.setMode(editModeRef.current, true);
        return;
      }
      pausedRef.current = false;
      setPaused(null);
      setWarnings(res.warnings ?? []);
      host.store({ rev, text, srcmap: res.srcmap!, blockMap: res.blockMap! });
      const reload = TEMPLATE_META[res.template!]?.previewStrategy === "reload";
      if (res.template !== lastTemplateRef.current || reload) {
        lastTemplateRef.current = res.template!;
        host.load(res.html!, rev);
        host.setMode(editModeRef.current, false);
      } else {
        host.render(rev, res.body!, res.htmlAttrs!, res.bodyAttrs!);
      }
    },
    [origin, init.updatedAt]
  );

  // --- commit routing: local (docked owner) or remote (popped replica) -----
  const onFrameCommit = useCallback(
    (input: CommitInput): boolean | Promise<boolean> => {
      if (ownerRef.current && viewRef.current) {
        return applyCommitToView(viewRef.current, revlogRef.current, input, showToast);
      }
      // Replica: forward the intent to the owner (pop-out) and await its result.
      const bus = busRef.current;
      if (!bus) return false;
      const editId = `c${++editIdRef.current}`;
      return new Promise<boolean>((res) => {
        pendingCommits.current.set(editId, res);
        bus.post("commit", { editId, rev: input.rev, id: input.entry.id, value: input.value });
        setTimeout(() => {
          if (pendingCommits.current.delete(editId)) res(false);
        }, 4000);
      });
    },
    [showToast]
  );

  const revealRange = useCallback((rev: number, from: number, to: number) => {
    if (ownerRef.current && viewRef.current) {
      const m = revlogRef.current.map(rev, from, to);
      if (m) reveal(viewRef.current, m.from, m.to);
    }
    // In replica mode the owning window (pop-out) handles reveal via the bus.
  }, []);

  // Mount CodeMirror + preview host + saver once.
  useEffect(() => {
    if (!hostElRef.current || viewRef.current || !frameRef.current) return;

    const saver = new Saver({
      id: init.id,
      uid: init.uid,
      version: init.version,
      local: init.local,
      onStatus: (s, at) => {
        setStatus(s);
        if (at) setStatusAt(at);
        if (s === "conflict") setConflict(true);
        setVersion(saver.version);
      },
    });
    saverRef.current = saver;

    const host = new PreviewHost(frameRef.current, {
      onCommit: onFrameCommit,
      onReveal: (entry, rev) => {
        if (ownerRef.current) revealRange(rev, entry.from, entry.to);
        else busRef.current?.post("reveal", { rev, id: entry.id });
      },
      onRevealBlock: (key, rev) => {
        if (!ownerRef.current) return;
        const range = host.blockRange(rev, key);
        if (range) revealRange(rev, range.from, range.to);
      },
    });
    previewHostRef.current = host;

    let startDoc = init.source;
    const mirror = init.local ? null : readMirror(init.uid);
    if (mirror && mirror.text !== init.source && mirror.at > Date.parse(init.updatedAt)) {
      startDoc = mirror.text;
    }
    sourceRef.current = startDoc;

    const view = createEditor({ parent: hostElRef.current, doc: startDoc, ...editorArgs() });
    viewRef.current = view;

    setTemplateId(normalizeTemplate(parseTemplateLine(startDoc)));
    renderNow(startDoc);
    if (startDoc !== init.source) saver.schedule(startDoc, normalizeTemplate(parseTemplateLine(startDoc)));

    const onPageHide = () => saver.flush();
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (status === "saving" || status === "offline" || status === "error") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === "e" || e.key === "E")) {
        e.preventDefault();
        toggleEdit();
      }
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("keydown", onKey);
      host.destroy();
      view.destroy();
      viewRef.current = null;
      previewHostRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- pop-out ownership protocol (bus) ------------------------------------
  const becomeOwnerFromState = useCallback(
    (state: unknown, rev: number, version: number) => {
      if (!hostElRef.current) return;
      if (renderTimer.current) clearTimeout(renderTimer.current);
      viewRef.current?.destroy();
      const view = createEditorFromJSON(state, hostElRef.current, editorArgs());
      viewRef.current = view;
      revlogRef.current = new RevLog(rev);
      ownerRef.current = true;
      setPopped(false);
      lastTemplateRef.current = "";
      saverRef.current?.resolveLoadLatest(version);
      renderNow(view.state.doc.toString());
    },
    [editorArgs, renderNow]
  );

  const becomeOwnerFromText = useCallback(
    (text: string, version: number) => {
      if (!hostElRef.current) return;
      if (renderTimer.current) clearTimeout(renderTimer.current);
      viewRef.current?.destroy();
      const view = createEditor({ parent: hostElRef.current, doc: text, ...editorArgs() });
      viewRef.current = view;
      revlogRef.current = new RevLog(0);
      ownerRef.current = true;
      setPopped(false);
      lastTemplateRef.current = "";
      saverRef.current?.resolveLoadLatest(version);
      saverRef.current?.schedule(text, normalizeTemplate(parseTemplateLine(text)));
      renderNow(text);
    },
    [editorArgs, renderNow]
  );

  useEffect(() => {
    const bus = new EditorBus(init.id, handle);
    busRef.current = bus;
    bus.post("hello", { role: "main" });

    function handle(env: Envelope) {
      switch (env.type) {
        case "hello":
          if (env.role === "source" && ownerRef.current && viewRef.current) {
            bus.setEpoch(bus.getEpoch() + 1);
            bus.post("handoff", {
              state: serializeState(viewRef.current),
              rev: revlogRef.current.rev,
              version: saverRef.current?.version ?? init.version,
              source: viewRef.current.state.doc.toString(),
            });
          }
          break;
        case "owner-here":
          if (ownerRef.current && !sourceWinRef.current) {
            ownerRef.current = false;
            setPopped(true);
            if (renderTimer.current) clearTimeout(renderTimer.current);
            viewRef.current?.destroy();
            viewRef.current = null;
            renderReplica(Number(env.rev), String(env.text));
          }
          break;
        case "handoff-ack":
          ownerRef.current = false;
          setPopped(true);
          if (renderTimer.current) clearTimeout(renderTimer.current);
          viewRef.current?.destroy();
          viewRef.current = null;
          break;
        case "doc":
          if (!ownerRef.current) renderReplica(Number(env.rev), String(env.text));
          break;
        case "status":
          if (!ownerRef.current && typeof env.save === "string") setStatus(env.save as SaveStatus);
          break;
        case "commit-result": {
          const res = pendingCommits.current.get(String(env.editId));
          if (res) {
            pendingCommits.current.delete(String(env.editId));
            res(!!env.ok);
          }
          break;
        }
        case "dock":
          becomeOwnerFromState(env.state, Number(env.rev), Number(env.version));
          sourceWinRef.current = null;
          if (pollRef.current) clearInterval(pollRef.current);
          break;
        case "bye":
          if (!ownerRef.current) {
            setTimeout(() => {
              if (!ownerRef.current) {
                becomeOwnerFromText(sourceRef.current, saverRef.current?.version ?? init.version);
                showToast("Editor window closed; your text is safe.");
              }
            }, 300);
          }
          break;
      }
    }

    const onPageHide = () => bus.post("bye");
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      if (pollRef.current) clearInterval(pollRef.current);
      bus.close();
      busRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function popOut() {
    if (popped) return;
    if (sourceWinRef.current && !sourceWinRef.current.closed) {
      sourceWinRef.current.focus();
      return;
    }
    const w = window.open(init.sourcePath ?? "/editor/source", "pm-source", "popup,width=760,height=940");
    if (!w) {
      showToast("Your browser blocked the pop-out. Allow pop-ups for this site (the icon in the address bar), then try again.");
      return;
    }
    sourceWinRef.current = w;
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(() => {
      if (sourceWinRef.current?.closed && !ownerRef.current) {
        clearInterval(pollRef.current!);
        becomeOwnerFromText(sourceRef.current, saverRef.current?.version ?? init.version);
        showToast("Editor window closed; your text is safe.");
        sourceWinRef.current = null;
      }
    }, 1000);
  }

  function dockFromMain() {
    busRef.current?.post("dock-request");
    sourceWinRef.current?.focus();
  }

  function switchTemplate(id: string) {
    const view = viewRef.current;
    if (!ownerRef.current || !view || id === templateId) return;
    const text = view.state.doc.toString();
    const m = /^template:[ \t]*.*$/m.exec(text);
    if (/^---\n/.test(text) && m) {
      view.dispatch({
        changes: { from: m.index, to: m.index + m[0].length, insert: `template: ${id}` },
        annotations: isolateHistory.of("full"),
        userEvent: "input.switch",
      });
    } else {
      const next = setTemplateInSource(text, id);
      view.dispatch({
        changes: { from: 0, to: text.length, insert: next },
        annotations: isolateHistory.of("full"),
        userEvent: "input.switch",
      });
    }
    view.focus();
  }

  function toggleEdit() {
    setEditMode((prev) => {
      const next = !prev;
      editModeRef.current = next;
      previewHostRef.current?.setMode(next, pausedRef.current);
      return next;
    });
  }

  const replaceDoc = useCallback((text: string) => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
  }, []);

  async function loadLatest() {
    const supabase = browserClient();
    const { data } = await supabase.from("portfolios").select("source, version").eq("id", init.id).single();
    if (data) {
      replaceDoc(data.source);
      saverRef.current?.resolveLoadLatest(data.version);
      setVersion(data.version);
      setConflict(false);
    }
  }
  async function keepMine() {
    const supabase = browserClient();
    const { data } = await supabase.from("portfolios").select("version").eq("id", init.id).single();
    if (data) {
      saverRef.current?.resolveKeepMine(data.version);
      setConflict(false);
    }
  }

  async function doPublish() {
    const supabase = browserClient();
    await saverRef.current?.flush();
    const { data, error } = await supabase.rpc("publish_portfolio");
    if (error) {
      if (error.hint === "choose_username" || /username required/i.test(error.message)) {
        openPublish();
        return;
      }
      setStatus("error");
      return;
    }
    const res = data as { published_version: number } | null;
    if (res) {
      setPublishedVersion(res.published_version);
      setVersion(saverRef.current?.version ?? version);
    }
  }

  function openPublish() {
    setPubSuggestion(username ?? suggestUsername(firstName(sourceRef.current)));
    setPubOpen(true);
  }

  async function onPublishClick() {
    if (paused) return;
    if (!username) {
      openPublish();
      return;
    }
    await doPublish();
  }

  async function signOut() {
    await browserClient().auth.signOut();
    saverRef.current?.clearMirror();
    router.replace("/");
    router.refresh();
  }

  const pubState: "no" | "published" | "changes" =
    publishedVersion == null ? "no" : publishedVersion === version ? "published" : "changes";
  const pubLabel = pubState === "no" ? "Not published" : pubState === "published" ? "Published" : "Unpublished changes";
  const errorCount = warnings.length;

  function revealWarning(w: Warning) {
    const view = viewRef.current;
    if (!view) return;
    const line = Math.min(Math.max(1, w.line), view.state.doc.lines);
    const l = view.state.doc.line(line);
    reveal(view, w.from ?? l.from, w.to ?? l.to);
  }

  return (
    <div className={styles.app}>
      <div className={styles.toolbar}>
        <span className={styles.brand}>Portfolio Maker</span>
        <select
          className={styles.tplSelect}
          value={templateId}
          onChange={(e) => switchTemplate(e.target.value)}
          disabled={popped}
          aria-label="Template"
          title="Switch template (keeps your content)"
        >
          {TEMPLATE_ORDER.map((id) => (
            <option key={id} value={id}>
              {TEMPLATE_META[id].name}
            </option>
          ))}
        </select>
        <Button variant="ghost" className={styles.popBtn} onClick={popped ? dockFromMain : popOut}>
          {popped ? "Dock editor" : "Pop out"}
        </Button>
        <div className={styles.tabs} role="tablist">
          <button className={styles.tab} role="tab" aria-selected={tab === "source"} onClick={() => setTab("source")}>
            Source
          </button>
          <button className={styles.tab} role="tab" aria-selected={tab === "preview"} onClick={() => setTab("preview")}>
            Preview
          </button>
        </div>
        <span className={styles.spacer} />
        <span
          className={styles.status}
          data-s={status}
          role="status"
          aria-live="polite"
          title={statusAt ? new Date(statusAt).toLocaleTimeString() : undefined}
        >
          {statusText(status)}
        </span>
        <span className={styles.badge} data-p={pubState}>
          {pubLabel}
        </span>
        {templateId === "editorial" && (
          <Button variant="ghost" onClick={() => previewHostRef.current?.print()} title="Open the print dialog to save a PDF">
            Download PDF
          </Button>
        )}
        <Button variant="primary" onClick={onPublishClick} disabled={!!paused}>
          {pubState === "changes" ? "Publish changes" : "Publish"}
        </Button>
        <div className={styles.menuWrap}>
          <Button variant="ghost" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
            ⋯
          </Button>
          {menuOpen && (
            <div className={styles.menu} role="menu">
              {username && (
                <button
                  role="menuitem"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${init.siteUrl}/${username}`);
                    setMenuOpen(false);
                  }}
                >
                  Copy public link
                </button>
              )}
              <button role="menuitem" onClick={signOut}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>

      {conflict && (
        <div className={styles.conflict} role="alert">
          <span>This portfolio was changed in another tab or window.</span>
          <Button variant="secondary" onClick={loadLatest}>
            Load latest
          </Button>
          <Button variant="secondary" onClick={keepMine}>
            Keep mine
          </Button>
        </div>
      )}

      <div className={styles.split} data-popped={popped}>
        <div className={styles.source} data-tab={tab}>
          <div ref={hostElRef} className={styles.cmHost} />
          {popped && (
            <div className={styles.poppedOverlay}>
              <p>Editing in the pop-out window.</p>
              <Button variant="secondary" onClick={dockFromMain}>
                Dock editor
              </Button>
            </div>
          )}
          {errorCount > 0 && (
            <div className={styles.warnbar}>
              <button className={styles.warnToggle} onClick={() => setWarnOpen((v) => !v)} aria-expanded={warnOpen}>
                {warnOpen ? "▾" : "▸"} {errorCount} {errorCount === 1 ? "warning" : "warnings"}
              </button>
              {warnOpen && (
                <ul className={styles.warnlist}>
                  {warnings.map((w, i) => (
                    <li key={i}>
                      <span className={styles.warnLine}>L{w.line}</span>
                      <span className={styles.warnMsg}>{w.message}</span>
                      <button className={styles.warnGo} onClick={() => revealWarning(w)}>
                        Go
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        <button className={styles.divider} aria-label="Resize panes" role="separator" aria-orientation="vertical" tabIndex={0} />
        <div className={styles.preview} data-tab={tab}>
          <div className={styles.previewHead}>
            <span>Preview</span>
            <span className={styles.spacer} />
            <button className={styles.tab} aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>
              Desktop
            </button>
            <button className={styles.tab} aria-pressed={device === "phone"} onClick={() => setDevice("phone")}>
              Phone
            </button>
            <button
              className={styles.tab}
              aria-pressed={editMode}
              onClick={toggleEdit}
              title="Toggle click-to-edit (Alt+E)"
            >
              {editMode ? "Edit" : "Interact"}
            </button>
          </div>
          {paused && (
            <div className={styles.banner} role="status">
              Preview paused: line {paused.line} — {paused.message}
            </div>
          )}
          <div className={styles.frameWrap} data-device={device}>
            <iframe
              ref={frameRef}
              className={styles.frame}
              title="Portfolio preview"
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals"
            />
          </div>
        </div>
      </div>

      {toast && (
        <div className={styles.toast} role="status">
          {toast}
        </div>
      )}

      {pubOpen && (
        <PublishDialog
          siteUrl={init.siteUrl}
          suggestion={pubSuggestion || username || "me"}
          onClose={() => setPubOpen(false)}
          onPublished={(u, pv) => {
            setUsername(u);
            setPublishedVersion(pv);
            setVersion(saverRef.current?.version ?? version);
            setPubOpen(false);
          }}
          flushSave={() => saverRef.current?.flush() ?? Promise.resolve()}
          portfolioId={init.id}
        />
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

function firstName(source: string): string {
  const m = /^name:\s*(.+)$/m.exec(source);
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : "me";
}

function parseTemplateLine(source: string): string {
  const m = /^template:\s*([A-Za-z]+)/m.exec(source);
  return m?.[1] ?? "minimal";
}

function normalizeTemplate(t: string): string {
  return TEMPLATE_META[t] ? t : "minimal";
}

function PublishDialog({
  siteUrl,
  suggestion,
  onClose,
  onPublished,
  flushSave,
  portfolioId,
}: {
  siteUrl: string;
  suggestion: string;
  onClose: () => void;
  onPublished: (username: string, publishedVersion: number) => void;
  flushSave: () => Promise<void>;
  portfolioId: string;
}) {
  const [value, setValue] = useState(suggestion);
  const [state, setState] = useState<UsernameStatus>(localUsernameStatus(suggestion));
  const [busy, setBusy] = useState(false);
  const checkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function onInput(next: string) {
    const v = next.toLowerCase().trim();
    setValue(v);
    if (checkTimer.current) clearTimeout(checkTimer.current);
    const local = localUsernameStatus(v);
    if (local !== "ok") {
      setState(local);
      return;
    }
    setState("ok");
    checkTimer.current = setTimeout(async () => {
      const { data } = await browserClient().rpc("username_status", { candidate: v });
      if (data) setState(data as UsernameStatus);
    }, 300);
  }

  useEffect(() => {
    return () => {
      if (checkTimer.current) clearTimeout(checkTimer.current);
    };
  }, []);

  async function confirm() {
    const v = value.trim().toLowerCase();
    if (state !== "ok" || busy) return;
    setBusy(true);
    const supabase = browserClient();
    const { error: upErr } = await supabase.from("portfolios").update({ username: v }).eq("id", portfolioId);
    if (upErr) {
      setState("taken");
      setBusy(false);
      return;
    }
    await flushSave();
    const { data, error } = await supabase.rpc("publish_portfolio");
    setBusy(false);
    if (error) {
      setState("taken");
      return;
    }
    const res = data as { published_version: number };
    onPublished(v, res.published_version);
  }

  const msg =
    state === "invalid"
      ? "3–30 lowercase letters, digits or single hyphens."
      : state === "reserved"
        ? `"${value}" is reserved.`
        : state === "taken"
          ? "Already taken."
          : "";

  return (
    <div className={styles.dialogBackdrop} onClick={onClose}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Choose your address"
        onClick={(e) => e.stopPropagation()}
      >
        <h2>Choose your address</h2>
        <div className={styles.urlRow}>
          <span>{siteUrl.replace(/^https?:\/\//, "")}/</span>
          <input value={value} onChange={(e) => onInput(e.target.value)} aria-label="Username" autoFocus />
        </div>
        <p style={{ fontSize: 12, color: state === "ok" ? "var(--success)" : "var(--danger)", minHeight: 16 }}>
          {state === "ok" ? "Available" : msg}
        </p>
        <div className={styles.dialogActions}>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} disabled={state !== "ok"} onClick={confirm}>
            Publish
          </Button>
        </div>
      </div>
    </div>
  );
}
