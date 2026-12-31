// src/core/render/icons.ts
// Small inline SVG icon set (own drawings). Unknown networks use the generic glyph.
// Refined from the parent Sketchbook ICONS map in M7.

import { raw, type Safe } from "./html";

const P: Record<string, string> = {
  website:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  github:
    '<path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .8.1-.6.3-1.1.6-1.4-2.2-.2-4.6-1.1-4.6-5a4 4 0 0 1 1-2.7c-.1-.3-.4-1.3.1-2.6 0 0 .8-.3 2.7 1a9.3 9.3 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .5 1.3.2 2.3.1 2.6a4 4 0 0 1 1 2.7c0 3.9-2.3 4.8-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10 10 0 0 0 12 2z"/>',
  linkedin:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 10v7M7 7v.01M11 17v-4a2 2 0 0 1 4 0v4M11 10v7" fill="none"/>',
  dribbble:
    '<circle cx="12" cy="12" r="9"/><path d="M5 8c4 2 10 2 14-1M4 14c5-2 10-1 13 3M9 3c3 4 5 10 5 18"/>',
  x: '<path d="M4 4l16 16M20 4L4 20"/>',
  download: '<path d="M12 3v12M7 11l5 5 5-5M5 21h14"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  external: '<path d="M14 5h5v5M19 5l-8 8M12 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  caret: '<path d="M9 6l6 6-6 6"/>',
};

export function icon(name: string, size = 20): Safe {
  const body = P[name.toLowerCase()] ?? P.website;
  return raw(
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
  );
}

export function hasIcon(name: string): boolean {
  return name.toLowerCase() in P && name.toLowerCase() !== "website";
}
