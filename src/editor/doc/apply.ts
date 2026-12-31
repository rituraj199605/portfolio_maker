// src/editor/doc/apply.ts
// Apply a click-to-edit commit to the owning CodeMirror view: write-back, map the
// range through the revlog, verify the expected slice, dispatch one undo step with
// a flash. Shared by the docked (main) owner and the popped-out (source) owner. D.3.

import { EditorView } from "@codemirror/view";
import { isolateHistory } from "@codemirror/commands";
import { writeback } from "../../core/writeback/writeback";
import { reveal, flashEffect } from "../cm/flash";
import type { RevLog } from "./revlog";
import type { CommitInput } from "../preview/host";

export function applyCommit(
  view: EditorView,
  revlog: RevLog,
  input: CommitInput,
  showToast: (m: string) => void
): boolean {
  const r = writeback(input.base, input.entry, input.value);
  if ("error" in r) {
    const m = revlog.map(input.rev, input.entry.from, input.entry.to);
    if (m) reveal(view, m.from, m.to);
    showToast("Couldn't write that safely; edit it in the source.");
    return false;
  }
  const mapped = revlog.map(input.rev, r.from, r.to);
  if (!mapped || view.state.doc.sliceString(mapped.from, mapped.to) !== r.expected) {
    showToast("The source changed while you were editing; nothing was overwritten.");
    const m = revlog.map(input.rev, input.entry.from, input.entry.to);
    if (m) reveal(view, m.from, m.to);
    return false;
  }
  view.dispatch({
    changes: { from: mapped.from, to: mapped.to, insert: r.insert },
    annotations: isolateHistory.of("full"),
    userEvent: "input.preview",
    effects: [
      EditorView.scrollIntoView(mapped.from, { y: "center" }),
      flashEffect.of({ from: mapped.from, to: mapped.from + r.insert.length }),
    ],
  });
  setTimeout(() => {
    try {
      view.dispatch({ effects: flashEffect.of(null) });
    } catch {
      /* view gone */
    }
  }, 1200);
  return true;
}
