// src/core/parse/frontmatter.ts
// Split a document into YAML front matter + Markdown body.
// FM exists only if the first line is exactly '---'. Design-spec C.3.

export interface FmSplit {
  hasFm: boolean;
  unclosed: boolean;
  fmText: string; // YAML text between the fences (no fence lines)
  fmFrom: number; // absolute offset where fmText begins
  fmTo: number; // absolute offset where fmText ends (start of closing fence)
  bodyFrom: number; // absolute offset where the Markdown body begins
  body: string;
}

const FENCE = /^---[ \t]*$/;

export function splitFrontMatter(source: string): FmSplit {
  // Only line 1 === '---' opens front matter.
  const firstNl = source.indexOf("\n");
  const firstLine = firstNl === -1 ? source : source.slice(0, firstNl);
  if (!FENCE.test(firstLine)) {
    return {
      hasFm: false,
      unclosed: false,
      fmText: "",
      fmFrom: 0,
      fmTo: 0,
      bodyFrom: 0,
      body: source,
    };
  }

  // Scan for a closing fence on its own line.
  const fmFrom = firstNl === -1 ? source.length : firstNl + 1;
  let pos = fmFrom;
  while (pos <= source.length) {
    const nl = source.indexOf("\n", pos);
    const lineEnd = nl === -1 ? source.length : nl;
    const line = source.slice(pos, lineEnd);
    if (FENCE.test(line)) {
      // Closing fence found.
      const fmTo = pos; // start of the closing fence line
      const bodyFrom = nl === -1 ? source.length : nl + 1;
      return {
        hasFm: true,
        unclosed: false,
        fmText: source.slice(fmFrom, fmTo),
        fmFrom,
        fmTo,
        bodyFrom,
        body: source.slice(bodyFrom),
      };
    }
    if (nl === -1) break;
    pos = nl + 1;
  }

  // Opened but never closed: the whole document is body (with a warning upstream).
  return {
    hasFm: false,
    unclosed: true,
    fmText: "",
    fmFrom: 0,
    fmTo: 0,
    bodyFrom: 0,
    body: source,
  };
}
