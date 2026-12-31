// src/core/sample/sampleImages.ts
// Built-in metadata for the app sample images under /samples/.
// (The sample SVGs don't carry _WxH_RRGGBB in their names.) Design-spec C.4, Q4.

export interface SampleImageMeta {
  w: number;
  h: number;
  color: string; // #rrggbb
}

export const SAMPLE_IMAGES: Record<string, SampleImageMeta> = {
  "/samples/portrait.svg": { w: 800, h: 1000, color: "#d8c3a5" },
  "/samples/tandem-cover.svg": { w: 1200, h: 900, color: "#2f6f6a" },
  "/samples/tandem-1.svg": { w: 800, h: 1000, color: "#2f6f6a" },
  "/samples/tandem-2.svg": { w: 800, h: 1000, color: "#36807a" },
  "/samples/tandem-3.svg": { w: 800, h: 1000, color: "#245c58" },
  "/samples/northwind-cover.svg": { w: 1200, h: 900, color: "#c6693f" },
  "/samples/northwind-1.svg": { w: 1200, h: 900, color: "#b9602f" },
  "/samples/quietdocs-cover.svg": { w: 1200, h: 900, color: "#3a4a63" },
  "/samples/nightgarden-cover.svg": { w: 1200, h: 900, color: "#1d2b4d" },
  "/samples/nightgarden-1.svg": { w: 1000, h: 1000, color: "#22314f" },
  "/samples/nightgarden-2.svg": { w: 1000, h: 1000, color: "#263758" },
};
