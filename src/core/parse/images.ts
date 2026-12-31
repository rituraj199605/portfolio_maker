// src/core/parse/images.ts
// Resolve image metadata from the URL. Design-spec C.4.
// Uploaded files encode metadata in the name: <uid>/<id>_<w>x<h>_<rrggbb>.<ext>.

import type { Img } from "../model/types";
import { SAMPLE_IMAGES } from "../sample/sampleImages";

const META_RE = /_(\d{2,5})x(\d{2,5})_([0-9a-f]{6})\.(jpe?g|png|webp|gif)$/i;

const DEFAULT_TILE = "#c9c9c4";

export interface ImageMetaInput {
  url: string;
  alt: string;
  title?: string;
  tileColor?: string; // template neutral tile when unknown
}

export function resolveImage(input: ImageMetaInput): Img {
  const { url, alt, title } = input;
  const decorative = alt.trim().length === 0;
  const tile = input.tileColor ?? DEFAULT_TILE;

  const m = META_RE.exec(url);
  if (m) {
    const w = parseInt(m[1], 10);
    const h = parseInt(m[2], 10);
    return {
      url,
      alt,
      title,
      w,
      h,
      ratio: ratioString(w, h),
      color: `#${m[3].toLowerCase()}`,
      decorative,
    };
  }

  // Sample image map (keyed by path, ignoring any origin prefix).
  const path = pathOnly(url);
  const sample = SAMPLE_IMAGES[path];
  if (sample) {
    return {
      url,
      alt,
      title,
      w: sample.w,
      h: sample.h,
      ratio: ratioString(sample.w, sample.h),
      color: sample.color,
      decorative,
    };
  }

  // External / unknown: 4/3 fallback + neutral tile.
  return { url, alt, title, ratio: "4/3", color: tile, decorative };
}

function pathOnly(url: string): string {
  // Strip origin if present, keep the path.
  const m = /^https?:\/\/[^/]+(\/.*)$/i.exec(url);
  return m ? m[1] : url;
}

function ratioString(w: number, h: number): string {
  return `${w}/${h}`;
}
