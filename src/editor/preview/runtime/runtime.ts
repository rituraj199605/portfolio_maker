// src/editor/preview/runtime/runtime.ts
// Runs INSIDE the sandboxed preview iframe (opaque origin, no same-origin access).
// Bundled to an IIFE string (PREVIEW_RUNTIME_JS) by scripts/build-assets.mjs.
// Design-spec D.2. Talks to the editor host over postMessage; type names start "pm:".

import morphdom from "morphdom";

type Msg = { type: string; [k: string]: unknown };

(function () {
  "use strict";
  const root = document.documentElement;

  function post(type: string, payload: Record<string, unknown> = {}) {
    try {
      window.parent.postMessage({ type, ...payload }, "*");
    } catch {
      /* ignore */
    }
  }

  function currentRev(): number {
    return Number(document.body.getAttribute("data-pm-rev") || "0");
  }

  // --- selection serialisation (D.2) ---------------------------------------
  function serialize(el: Element): string {
    let out = "";
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        out += node.nodeValue ?? "";
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const e = node as Element;
        if (e.getAttribute("data-pm-token") === "word") {
          out += "{word}";
          return;
        }
        if (e.tagName === "BR") {
          out += "\n";
          return;
        }
        e.childNodes.forEach(walk);
      }
    };
    el.childNodes.forEach(walk);
    return out.replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\s+$/g, "");
  }

  // --- edit state ----------------------------------------------------------
  let editingEl: HTMLElement | null = null;
  let original = "";
  let committing = false;

  function isEditMode(): boolean {
    return root.classList.contains("pm-edit") && !root.classList.contains("pm-paused");
  }

  function placeCaret(x: number, y: number) {
    const doc = document as Document & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    const sel = window.getSelection();
    if (!sel) return;
    let range: Range | null = null;
    if (doc.caretPositionFromPoint) {
      const pos = doc.caretPositionFromPoint(x, y);
      if (pos) {
        range = document.createRange();
        range.setStart(pos.offsetNode, pos.offset);
        range.collapse(true);
      }
    } else if (doc.caretRangeFromPoint) {
      range = doc.caretRangeFromPoint(x, y);
    }
    if (range) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  function beginEdit(el: HTMLElement, x: number, y: number) {
    if (editingEl === el) return;
    if (editingEl) finishEdit(false);
    editingEl = el;
    original = serialize(el);
    committing = false;
    el.setAttribute("contenteditable", "plaintext-only");
    if (el.getAttribute("contenteditable") !== "plaintext-only") {
      el.setAttribute("contenteditable", "true");
      el.setAttribute("data-pm-plain-fallback", "1");
    }
    el.classList.add("pm-editing");
    el.focus();
    placeCaret(x, y);
    post("pm:begin", { id: Number(el.getAttribute("data-pm")) });
  }

  function finishEdit(restore: boolean) {
    const el = editingEl;
    if (!el) return;
    if (restore) el.textContent = original;
    el.removeAttribute("contenteditable");
    el.removeAttribute("data-pm-plain-fallback");
    el.classList.remove("pm-editing");
    editingEl = null;
    committing = false;
  }

  function commit() {
    const el = editingEl;
    if (!el) return;
    const value = serialize(el);
    if (value === original) {
      finishEdit(false);
      post("pm:cancel");
      return;
    }
    committing = true;
    post("pm:commit", { id: Number(el.getAttribute("data-pm")), rev: currentRev(), value });
  }

  // --- event wiring --------------------------------------------------------
  document.addEventListener(
    "click",
    (e) => {
      if (!isEditMode()) return;
      const target = e.target as Element;
      const editable = target.closest("[data-pm]") as HTMLElement | null;
      if (editable && editable !== editingEl) {
        e.preventDefault();
        e.stopPropagation();
        beginEdit(editable, (e as MouseEvent).clientX, (e as MouseEvent).clientY);
        return;
      }
      if (editable) return; // already editing this element
      const jump = target.closest("[data-pm-jump]") as HTMLElement | null;
      if (jump) {
        e.preventDefault();
        e.stopPropagation();
        post("pm:reveal", { id: Number(jump.getAttribute("data-pm-jump")), rev: currentRev() });
        return;
      }
      const block = target.closest("[data-pm-block]") as HTMLElement | null;
      if (block) {
        e.preventDefault();
        e.stopPropagation();
        post("pm:reveal-block", { key: block.getAttribute("data-pm-block"), rev: currentRev() });
      }
    },
    true
  );

  document.addEventListener("keydown", (e) => {
    if (!editingEl) return;
    const allowNewline = editingEl.tagName === "P" || editingEl.tagName === "LI";
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      commit();
    } else if (e.key === "Enter" && e.shiftKey && !allowNewline) {
      e.preventDefault();
    } else if (e.key === "Escape") {
      e.preventDefault();
      finishEdit(true);
      post("pm:cancel");
    }
  });

  document.addEventListener(
    "blur",
    (e) => {
      if (editingEl && e.target === editingEl && !committing) {
        if (serialize(editingEl) !== original) commit();
        else finishEdit(false);
      }
    },
    true
  );

  // Plain-text paste for the fallback (contenteditable=true) case.
  document.addEventListener("paste", (e) => {
    if (!editingEl || !editingEl.getAttribute("data-pm-plain-fallback")) return;
    e.preventDefault();
    const text = e.clipboardData?.getData("text/plain") ?? "";
    const allowNewline = editingEl.tagName === "P" || editingEl.tagName === "LI";
    document.execCommand("insertText", false, allowNewline ? text : text.replace(/\r?\n/g, " "));
  });

  // External links open in a new tab; mailto is blocked in preview.
  document.addEventListener(
    "click",
    (e) => {
      if (isEditMode()) return;
      const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const href = a.getAttribute("href") || "";
      if (/^https?:/i.test(href)) {
        e.preventDefault();
        window.open(href, "_blank", "noopener");
      } else if (/^mailto:/i.test(href)) {
        e.preventDefault();
      }
    },
    false
  );

  let scrollRaf = 0;
  window.addEventListener("scroll", () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      post("pm:scroll", { y: window.scrollY });
    });
  });

  // --- host → frame messages ----------------------------------------------
  window.addEventListener("message", (e) => {
    if (e.source !== window.parent) return;
    const msg = e.data as Msg;
    if (!msg || typeof msg.type !== "string" || !msg.type.startsWith("pm:")) return;

    switch (msg.type) {
      case "pm:mode": {
        root.classList.toggle("pm-edit", !!msg.edit);
        root.classList.toggle("pm-paused", !!msg.paused);
        if (msg.paused && editingEl) finishEdit(true);
        break;
      }
      case "pm:render": {
        if (editingEl) finishEdit(false);
        const html = `<body>${String(msg.body)}</body>`;
        morphdom(document.body, html, {
          childrenOnly: true,
          onBeforeElUpdated: (a, b) => !a.isEqualNode(b),
        });
        document.body.setAttribute("data-pm-rev", String(msg.rev ?? 0));
        applyAttrs(msg.htmlAttrs as Record<string, string> | undefined, document.documentElement);
        applyAttrs(msg.bodyAttrs as Record<string, string> | undefined, document.body);
        const w = window as unknown as { __pmInit?: () => void };
        w.__pmInit?.();
        break;
      }
      case "pm:commit-result": {
        if (!editingEl) {
          committing = false;
          break;
        }
        if (msg.ok) finishEdit(false);
        else finishEdit(true);
        break;
      }
      case "pm:print": {
        window.print();
        break;
      }
      case "pm:flash": {
        const el = document.querySelector(`[data-pm="${Number(msg.id)}"]`);
        if (el) {
          el.classList.remove("pm-flash");
          void (el as HTMLElement).offsetWidth;
          el.classList.add("pm-flash");
        }
        break;
      }
    }
  });

  function applyAttrs(attrs: Record<string, string> | undefined, el: Element) {
    if (!attrs) return;
    if (typeof attrs["class"] === "string") el.setAttribute("class", attrs["class"]);
    if (typeof attrs["data-theme"] === "string") el.setAttribute("data-theme", attrs["data-theme"]);
    else if ("data-theme" in attrs === false && el === document.body) {
      // leave as-is
    }
    if (typeof attrs["lang"] === "string") el.setAttribute("lang", attrs["lang"]);
  }

  post("pm:ready");
})();
