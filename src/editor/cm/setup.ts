// src/editor/cm/setup.ts — CodeMirror 6 editor for the portfolio source. S-ED-1.

import { EditorState, type Extension, type ChangeSet } from "@codemirror/state";
import {
  EditorView,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  keymap,
} from "@codemirror/view";
import { history, historyKeymap, historyField, defaultKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";
import { searchKeymap, highlightSelectionMatches, search } from "@codemirror/search";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { lintGutter } from "@codemirror/lint";
import { markdown } from "@codemirror/lang-markdown";
import { yamlFrontmatter } from "@codemirror/lang-yaml";
import { flashExtension } from "./flash";

export interface CreateEditorArgs {
  parent: HTMLElement;
  doc: string;
  onChange: (doc: string) => void;
  onDocChanged?: (changes: ChangeSet) => void;
  onBlur?: () => void;
  ariaLabel?: string;
}

const theme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "13.5px",
    backgroundColor: "var(--surface)",
    color: "var(--text)",
  },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    lineHeight: "22px",
  },
  ".cm-gutters": {
    backgroundColor: "var(--surface-2)",
    color: "var(--text-3)",
    border: "none",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--accent) 5%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "var(--accent-soft)",
  },
  ".cm-pm-flash": { backgroundColor: "var(--accent-soft)" },
});

function buildExtensions({ onChange, onDocChanged, onBlur, ariaLabel }: Omit<CreateEditorArgs, "parent" | "doc">): Extension[] {
  const extensions: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    history(),
    drawSelection(),
    bracketMatching(),
    closeBrackets(),
    highlightSelectionMatches(),
    search({ top: true }),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    yamlFrontmatter({ content: markdown() }),
    lintGutter(),
    flashExtension,
    EditorView.lineWrapping,
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap,
      indentWithTab,
    ]),
    theme,
    EditorView.updateListener.of((v) => {
      if (v.docChanged) {
        onDocChanged?.(v.changes);
        onChange(v.state.doc.toString());
      }
    }),
    EditorView.domEventHandlers({
      blur: () => {
        onBlur?.();
        return false;
      },
    }),
    EditorView.contentAttributes.of({
      "aria-label": ariaLabel ?? "Portfolio source, Markdown",
      role: "textbox",
      "aria-multiline": "true",
    }),
  ];
  return extensions;
}

export function createEditor({ parent, doc, ...rest }: CreateEditorArgs) {
  const extensions = buildExtensions(rest);
  return new EditorView({ state: EditorState.create({ doc, extensions }), parent });
}

/** Rebuild a view from a serialized EditorState JSON (history preserved). E.3. */
export function createEditorFromJSON(
  json: unknown,
  parent: HTMLElement,
  args: Omit<CreateEditorArgs, "parent" | "doc">
): EditorView {
  const extensions = buildExtensions(args);
  const state = EditorState.fromJSON(json as Parameters<typeof EditorState.fromJSON>[0], { extensions }, { history: historyField });
  return new EditorView({ state, parent });
}

/** Serialize a view's state (doc + selection + undo history) for handoff. */
export function serializeState(view: EditorView): unknown {
  return view.state.toJSON({ history: historyField });
}
