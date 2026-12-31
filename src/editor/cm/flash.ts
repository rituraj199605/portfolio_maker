// src/editor/cm/flash.ts — a transient highlight on a source range (design-spec D.3/H.6).

import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { EditorView, Decoration, type DecorationSet } from "@codemirror/view";

export const flashEffect = StateEffect.define<{ from: number; to: number } | null>();

const flashMark = Decoration.mark({ class: "cm-pm-flash" });

export const flashField: StateField<DecorationSet> = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(flashEffect)) {
        deco = e.value && e.value.to > e.value.from
          ? Decoration.set([flashMark.range(e.value.from, e.value.to)])
          : Decoration.none;
      }
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** Move the cursor to [from,to], scroll into view, and flash it briefly. */
export function reveal(view: EditorView, from: number, to: number): void {
  const len = view.state.doc.length;
  const f = Math.min(Math.max(0, from), len);
  const t = Math.min(Math.max(f, to), len);
  view.dispatch({
    selection: { anchor: f, head: t },
    effects: [EditorView.scrollIntoView(f, { y: "center" }), flashEffect.of({ from: f, to: t })],
  });
  view.focus();
  setTimeout(() => {
    try {
      view.dispatch({ effects: flashEffect.of(null) });
    } catch {
      /* view may be gone */
    }
  }, 1200);
}

export const flashExtension: Extension = [flashField];
