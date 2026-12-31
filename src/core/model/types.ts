// src/core/model/types.ts
// The parsed document model + source map. Isomorphic (no DOM, no Next).
// Design-spec C.4; content contract scope.md section 4.

export type TemplateId = "sketchbook" | "minimal" | "bento" | "editorial";

export type EditKind =
  | "yaml" // plain/quoted single-line YAML scalar in front matter
  | "heading" // ##/### heading text (excludes '#'s and a trailing {#id})
  | "inline" // plain paragraph / list item text (no inline markup inside)
  | "meta" // value of an entry metadata line or a 'Label: value' fact
  | "jump"; // not editable in place: click moves the source cursor here

export interface Src {
  id: number;
  kind?: EditKind;
} // index into SrcMap

export interface SrcEntry {
  id: number;
  from: number;
  to: number; // exact value range in source (UTF-16 code units, LF-normalised)
  kind: EditKind;
  path: string; // e.g. 'fm.name', 'projects[1].title', 'about.p[0]'
  raw: string; // source slice at parse time (verification)
  value: string; // the plain value the template displays
  tokens?: { word: boolean }; // headline contains {word}
}

export interface Txt {
  text: string;
  src?: Src;
}

export interface Img {
  url: string;
  alt: string;
  title?: string;
  w?: number;
  h?: number;
  ratio: string;
  color: string;
  decorative: boolean;
  src?: Src;
}

export interface Link {
  label: Txt;
  url: string;
  src?: Src;
}

export type InlineNode =
  | { t: "text"; v: string }
  | { t: "em" | "strong" | "del"; c: InlineNode[] }
  | { t: "code"; v: string }
  | { t: "link"; url: string; c: InlineNode[] }
  | { t: "br" }
  | { t: "img"; img: Img };

export type Block =
  | { t: "p"; inline: InlineNode[]; plain: string; src?: Src }
  | { t: "h"; depth: 4 | 5 | 6; text: Txt }
  | { t: "img"; img: Img }
  | { t: "gallery"; imgs: Img[]; cols: 2 | 3; src?: Src }
  | { t: "quote"; inline: InlineNode[]; cite?: Txt; src?: Src }
  | {
      t: "list";
      ordered: boolean;
      title?: Txt;
      items: { inline: InlineNode[]; plain: string; src?: Src }[];
    }
  | { t: "md"; html: string; src?: Src };

export type Paragraph = Extract<Block, { t: "p" }>;

export interface Fact {
  label: Txt;
  value: Txt;
}

export interface EntryDates {
  start?: string;
  end?: string;
  present: boolean;
  text: Txt;
}

export interface Entry {
  kind: "project" | "experience" | "education";
  title: Txt;
  slug: string;
  range: { from: number; to: number };
  meta: Record<string, Txt>; // known keys, lower-cased
  tags: Txt[];
  links: Link[];
  cover?: Img;
  featured: boolean;
  dates?: EntryDates;
  facts: Fact[];
  summary?: Paragraph;
  body: Block[];
  highlights: Block[];
}

export interface Skill {
  group?: Txt;
  items: Txt[];
}

export interface ContactSection {
  heading: Txt;
  text: Block[];
  ps?: Block;
}

export interface Section {
  id: string;
  known: boolean;
  heading: Txt;
  range: { from: number; to: number };
  intro: Block[];
  entries: Entry[];
  blocks: Block[];
  facts?: Fact[];
  skills?: Skill[];
  contact?: ContactSection;
}

export interface Cta {
  label: string;
  target: string;
}

export interface CoreFields {
  name: Txt;
  short_name: Txt;
  role?: Txt;
  headline: Txt;
  eyebrow?: Txt;
  location?: Txt;
  pronouns?: Txt;
  timezone?: Txt;
  availability?: Txt;
  email?: Txt;
  phone?: Txt;
  website?: Txt;
  photo?: string;
  resume?: Link;
  cta: Cta;
  hero_image?: string;
  links: Link[];
  theme: { mode: "auto" | "light" | "dark"; accent?: string };
  site: {
    title: string;
    description: string;
    lang: string;
    og_image?: string;
    favicon?: string;
  };
  footer: { note?: string; copyright: string; credit: boolean };
  ui: Record<string, string>;
}

export interface TemplateOptions {
  sketchbook: Record<string, unknown>;
  minimal: Record<string, unknown>;
  bento: Record<string, unknown>;
  editorial: Record<string, unknown>;
}

export interface Warning {
  code: string;
  message: string;
  line: number;
  from?: number;
  to?: number;
  severity: "warning" | "info";
}

export interface PortfolioDoc {
  template: TemplateId;
  fm: CoreFields;
  options: TemplateOptions;
  intro: Block[];
  sections: Section[];
  byId: Record<string, Section>;
  warnings: Warning[];
  srcmap: SrcEntry[];
  fmRange: { from: number; to: number } | null;
}

export interface YamlError {
  line: number;
  col: number;
  message: string;
}

export type ParseResult =
  | { ok: true; doc: PortfolioDoc }
  | { ok: false; yamlError: YamlError };
