"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { EditorView } from "@codemirror/view";
import { createEditor } from "./cm/setup";
import { buildPreview } from "./preview/build";
import { Saver, readMirror, type SaveStatus } from "./save/autosave";
import { browserClient } from "../lib/supabase/browser";
import { localUsernameStatus, suggestUsername, type UsernameStatus } from "../core/model/username";
import { isImplemented } from "../templates";
import { TEMPLATE_META } from "../templates/meta";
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
}

export function EditorApp({ init }: { init: EditorInit }) {
  const router = useRouter();
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const saverRef = useRef<Saver | null>(null);
  const lastGoodRef = useRef<string>("");
  const renderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sourceRef = useRef<string>(init.source);

  const [status, setStatus] = useState<SaveStatus>("saved");
  const [statusAt, setStatusAt] = useState<number>();
  const [version, setVersion] = useState(init.version);
  const [templateId, setTemplateId] = useState(normalizeTemplate(init.template));
  const [pubSuggestion, setPubSuggestion] = useState("");
  const [publishedVersion, setPublishedVersion] = useState<number | null>(init.publishedVersion);
  const [username, setUsername] = useState<string | null>(init.username);
  const [paused, setPaused] = useState<{ line: number; message: string } | null>(null);
  const [conflict, setConflict] = useState(false);
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [tab, setTab] = useState<"source" | "preview">("source");
  const [menuOpen, setMenuOpen] = useState(false);
  const [pubOpen, setPubOpen] = useState(false);

  const origin = typeof window !== "undefined" ? window.location.origin : init.siteUrl;

  const rerender = useCallback(
    (src: string) => {
      const res = buildPreview(src, origin, "preview", { updatedAt: init.updatedAt });
      if (res.ok && res.html) {
        setPaused(null);
        lastGoodRef.current = res.html;
        if (frameRef.current) frameRef.current.srcdoc = res.html;
      } else if (res.yamlError) {
        setPaused({ line: res.yamlError.line, message: res.yamlError.message });
      }
    },
    [origin, init.updatedAt]
  );

  const scheduleRender = useCallback(
    (src: string) => {
      if (renderTimer.current) clearTimeout(renderTimer.current);
      renderTimer.current = setTimeout(() => rerender(src), 150);
    },
    [rerender]
  );


  // Mount CodeMirror + Saver once.
  useEffect(() => {
    if (!hostRef.current || viewRef.current) return;

    const saver = new Saver({
      id: init.id,
      uid: init.uid,
      version: init.version,
      onStatus: (s, at) => {
        setStatus(s);
        if (at) setStatusAt(at);
        if (s === "conflict") setConflict(true);
        setVersion(saver.version);
      },
    });
    saverRef.current = saver;

    // Mirror restore: a newer local copy than the server wins.
    let startDoc = init.source;
    const mirror = readMirror(init.uid);
    if (mirror && mirror.text !== init.source && mirror.at > Date.parse(init.updatedAt)) {
      startDoc = mirror.text;
    }
    sourceRef.current = startDoc;

    const view = createEditor({
      parent: hostRef.current,
      doc: startDoc,
      onChange: (doc) => {
        sourceRef.current = doc;
        const t = normalizeTemplate(parseTemplateLine(doc));
        setTemplateId(t);
        scheduleRender(doc);
        saver.schedule(doc, t);
      },
      onBlur: () => saver.flush(),
    });
    viewRef.current = view;

    // first render + save if restored from mirror
    rerender(startDoc);
    setTemplateId(normalizeTemplate(parseTemplateLine(startDoc)));
    if (startDoc !== init.source) saver.schedule(startDoc, normalizeTemplate(parseTemplateLine(startDoc)));

    const onPageHide = () => saver.flush();
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (status === "saving" || status === "offline" || status === "error") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const replaceDoc = useCallback((text: string) => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
  }, []);

  async function loadLatest() {
    const supabase = browserClient();
    const { data } = await supabase
      .from("portfolios")
      .select("source, version")
      .eq("id", init.id)
      .single();
    if (data) {
      replaceDoc(data.source);
      saverRef.current?.resolveLoadLatest(data.version);
      setVersion(data.version);
      setConflict(false);
    }
  }
  async function keepMine() {
    const supabase = browserClient();
    const { data } = await supabase
      .from("portfolios")
      .select("version")
      .eq("id", init.id)
      .single();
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

  const tplName = TEMPLATE_META[templateId]?.name ?? "Minimal Developer";

  return (
    <div className={styles.app}>
      <div className={styles.toolbar}>
        <span className={styles.brand}>Portfolio Maker</span>
        <span className={styles.tpl} title="Template switching comes next">
          {tplName}
          {isImplemented(templateId as never) ? "" : " (preview)"}
        </span>
        <div className={styles.tabs} role="tablist">
          <button
            className={styles.tab}
            role="tab"
            aria-selected={tab === "source"}
            onClick={() => setTab("source")}
          >
            Source
          </button>
          <button
            className={styles.tab}
            role="tab"
            aria-selected={tab === "preview"}
            onClick={() => setTab("preview")}
          >
            Preview
          </button>
        </div>
        <span className={styles.spacer} />
        <span className={styles.status} data-s={status} role="status" aria-live="polite"
          title={statusAt ? new Date(statusAt).toLocaleTimeString() : undefined}>
          {statusText(status)}
        </span>
        <span className={styles.badge} data-p={pubState}>
          {pubLabel}
        </span>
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

      <div className={styles.split}>
        <div className={styles.source} data-tab={tab}>
          <div ref={hostRef} className={styles.cmHost} />
        </div>
        <button
          className={styles.divider}
          aria-label="Resize panes"
          role="separator"
          aria-orientation="vertical"
          tabIndex={0}
        />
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
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-label="Choose your address" onClick={(e) => e.stopPropagation()}>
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
