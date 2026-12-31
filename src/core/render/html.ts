// src/core/render/html.ts
// A tiny tagged-template HTML builder that escapes every interpolated value
// unless it is a Safe value (returned by html`` itself or mdast-html). C.5.

const SAFE = Symbol("pm-safe-html");

export interface Safe {
  [SAFE]: true;
  value: string;
}

export function isSafe(x: unknown): x is Safe {
  return typeof x === "object" && x !== null && (x as Record<symbol, unknown>)[SAFE] === true;
}

export function raw(value: string): Safe {
  return { [SAFE]: true, value };
}

export function esc(value: unknown): string {
  const s = value == null ? "" : String(value);
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escape a value for use inside a double-quoted HTML attribute. */
export function attr(value: unknown): string {
  return esc(value);
}

function flatten(v: unknown): string {
  if (v == null || v === false) return "";
  if (isSafe(v)) return v.value;
  if (Array.isArray(v)) return v.map(flatten).join("");
  return esc(v);
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): Safe {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) {
    out += flatten(values[i]) + strings[i + 1];
  }
  return raw(out);
}

/** Serialise a JS value for safe embedding inside an inline <script>. C.5. */
export function jsonForScript(x: unknown): string {
  return JSON.stringify(x)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
