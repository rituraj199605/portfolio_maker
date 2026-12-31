// src/core/writeback/yamlScalar.ts
// Produce candidate YAML scalar representations for a value, preferring the
// original quoting style, then falling back to double-quoted. Design-spec D.3.

export function yamlCandidates(raw: string, value: string): string[] {
  const style = raw.trimStart()[0];
  const candidates: string[] = [];

  if (style === '"') {
    candidates.push(doubleQuoted(value));
  } else if (style === "'") {
    candidates.push(singleQuoted(value));
    candidates.push(doubleQuoted(value));
  } else {
    // plain original
    candidates.push(value); // plain, as typed
    candidates.push(doubleQuoted(value));
  }
  // Always have double-quoted as a last resort.
  if (!candidates.includes(doubleQuoted(value))) candidates.push(doubleQuoted(value));
  return candidates;
}

function singleQuoted(v: string): string {
  return "'" + v.replace(/'/g, "''") + "'";
}

function doubleQuoted(v: string): string {
  // JSON string escaping is a valid YAML double-quoted scalar.
  return JSON.stringify(v);
}
