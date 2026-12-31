// src/core/parse/yaml.ts
// Parse the YAML front matter into CoreFields + option blocks, registering an
// exact source range for every editable scalar. Design-spec C.3/C.4.

import { parseDocument, LineCounter, isScalar, isMap, isSeq } from "yaml";
import type { Scalar } from "yaml";
import type { ParseContext } from "./ctx";
import type {
  CoreFields,
  EditKind,
  Link,
  TemplateOptions,
  TemplateId,
  Txt,
  YamlError,
} from "../model/types";

export interface FmParse {
  ok: boolean;
  yamlError?: YamlError;
  fm: CoreFields;
  options: TemplateOptions;
  template: TemplateId;
  templateExplicit: boolean;
}

const TEMPLATES: TemplateId[] = ["sketchbook", "minimal", "bento", "editorial"];

interface ScalarHit {
  value: string;
  from: number; // absolute (fmText-relative + fmFrom)
  to: number;
}

export function parseFrontMatter(
  ctx: ParseContext,
  fmText: string,
  fmFrom: number,
  hasFm: boolean
): FmParse {
  const options: TemplateOptions = {
    sketchbook: {},
    minimal: {},
    bento: {},
    editorial: {},
  };

  if (!hasFm || fmText.trim() === "") {
    return {
      ok: true,
      fm: buildDefaults(ctx, fmFrom),
      options,
      template: "minimal",
      templateExplicit: false,
    };
  }

  const lc = new LineCounter();
  const doc = parseDocument(fmText, { lineCounter: lc, keepSourceTokens: true });

  if (doc.errors.length > 0) {
    const err = doc.errors[0];
    const offset = Array.isArray(err.pos) ? err.pos[0] : 0;
    const abs = fmFrom + offset;
    const line = ctx.lineAt(abs);
    const col = ctx.colAt(abs);
    return {
      ok: false,
      yamlError: { line, col, message: friendlyYamlError(err.message, fmText, offset) },
      fm: buildDefaults(ctx, fmFrom),
      options,
      template: "minimal",
      templateExplicit: false,
    };
  }

  // --- scalar readers -------------------------------------------------------
  const scalarAt = (path: (string | number)[]): ScalarHit | undefined => {
    const node = doc.getIn(path, true);
    if (!node || !isScalar(node) || node.value == null) return undefined;
    const range = (node as Scalar).range;
    if (!range) return undefined;
    return {
      value: String(node.value),
      from: fmFrom + range[0],
      to: fmFrom + range[1],
    };
  };

  const reg = (
    path: (string | number)[],
    kind: EditKind,
    srcPath: string,
    tokens?: { word: boolean }
  ): Txt | undefined => {
    const hit = scalarAt(path);
    if (hit === undefined) return undefined;
    const src = ctx.addSrc(hit.from, hit.to, kind, srcPath, hit.value, tokens);
    return { text: hit.value, src };
  };

  const plain = (path: (string | number)[]): string | undefined => {
    const hit = scalarAt(path);
    return hit?.value;
  };

  // --- template -------------------------------------------------------------
  const templateRaw = plain(["template"]);
  const templateExplicit = templateRaw !== undefined;
  let template: TemplateId = "minimal";
  if (templateRaw !== undefined) {
    if (TEMPLATES.includes(templateRaw as TemplateId)) {
      template = templateRaw as TemplateId;
    } else {
      const hit = scalarAt(["template"]);
      ctx.warn(
        "template_unknown",
        `Unknown template "${templateRaw}"; using Minimal Developer.`,
        hit ? hit.from : fmFrom
      );
    }
  }

  // --- core scalars ---------------------------------------------------------
  const fmEnd = fmFrom + fmText.length;
  let name = reg(["name"], "yaml", "fm.name");
  if (!name) {
    ctx.warn("no_name", "Add your name (name:).", fmFrom, { severity: "warning" });
    name = { text: "Your Name", src: ctx.jump(fmEnd, fmEnd, "fm.name", "Your Name") };
  }

  const short_name =
    reg(["short_name"], "yaml", "fm.short_name") ?? {
      text: name.text.split(/\s+/)[0] || name.text,
      src: ctx.jump(fmEnd, fmEnd, "fm.short_name"),
    };

  const role = reg(["role"], "yaml", "fm.role");
  const eyebrow = reg(["eyebrow"], "yaml", "fm.eyebrow");
  const location = reg(["location"], "yaml", "fm.location");
  const pronouns = reg(["pronouns"], "yaml", "fm.pronouns");
  const timezone = reg(["timezone"], "jump", "fm.timezone");
  const availability = reg(["availability"], "yaml", "fm.availability");
  const email = reg(["email"], "yaml", "fm.email");
  const phone = reg(["phone"], "yaml", "fm.phone");
  const website = reg(["website"], "yaml", "fm.website");

  const headlineRaw = plain(["headline"]);
  let headline: Txt;
  if (headlineRaw !== undefined) {
    const hasWord = /\{word\}/.test(headlineRaw);
    headline = reg(["headline"], "yaml", "fm.headline", { word: hasWord })!;
  } else {
    headline = {
      text: `Hi, I'm ${name.text}.`,
      src: ctx.jump(fmEnd, fmEnd, "fm.headline"),
    };
  }

  // photo / hero_image / resume
  const photo = plain(["photo"]);
  const hero_image = plain(["hero_image"]);
  const resumeHit = scalarAt(["resume"]);
  let resume: Link | undefined;
  if (resumeHit) {
    const parsed = parseLinkValue(resumeHit.value, "Download CV");
    resume = {
      label: { text: parsed.label },
      url: parsed.url,
      src: ctx.jump(resumeHit.from, resumeHit.to, "fm.resume", resumeHit.value),
    };
  }

  // links (map network: url) → jump
  const links: Link[] = [];
  const linksNode = doc.getIn(["links"], true);
  if (isMap(linksNode)) {
    for (const item of linksNode.items) {
      const keyNode = item.key;
      const valNode = item.value;
      if (!isScalar(keyNode) || !isScalar(valNode) || valNode.value == null) continue;
      const network = String(keyNode.value);
      const url = String(valNode.value);
      const r = (valNode as Scalar).range;
      const src = r
        ? ctx.jump(fmFrom + r[0], fmFrom + r[1], `fm.links.${network}`, url)
        : undefined;
      links.push({ label: { text: labelForNetwork(network) }, url, src });
    }
  }

  // cta
  const ctaLabel = plain(["cta", "label"]);
  const ctaTarget = plain(["cta", "target"]);
  const cta = {
    label: ctaLabel ?? "See my work",
    target: ctaTarget ?? "projects",
  };

  // theme
  const themeMode = plain(["theme", "mode"]);
  let mode: "auto" | "light" | "dark" = "auto";
  if (themeMode !== undefined) {
    if (themeMode === "auto" || themeMode === "light" || themeMode === "dark") {
      mode = themeMode;
    } else {
      const hit = scalarAt(["theme", "mode"]);
      ctx.warn(
        "theme_mode_unknown",
        `Unknown theme.mode "${themeMode}"; using auto.`,
        hit ? hit.from : fmFrom
      );
    }
  }
  const accent = plain(["theme", "accent"]);

  // site
  const siteTitle = plain(["site", "title"]);
  const siteDesc = plain(["site", "description"]);
  const siteLang = plain(["site", "lang"]) ?? "en";
  const siteOg = plain(["site", "og_image"]);
  const siteFavicon = plain(["site", "favicon"]);

  // footer
  const footerNote = reg(["footer", "note"], "yaml", "fm.footer.note");
  const footerCopyright = plain(["footer", "copyright"]);
  const footerCredit = plain(["footer", "credit"]);

  // ui map
  const ui: Record<string, string> = {};
  const uiNode = doc.getIn(["ui"], true);
  if (isMap(uiNode)) {
    for (const item of uiNode.items) {
      if (isScalar(item.key) && isScalar(item.value) && item.value.value != null) {
        ui[String(item.key.value)] = String(item.value.value);
      }
    }
  }

  // option blocks (pass through as plain JS)
  for (const id of ["sketchbook", "minimal", "bento", "editorial"] as const) {
    const node = doc.get(id);
    if (node != null && (isMap(doc.getIn([id], true)) || isSeq(doc.getIn([id], true)))) {
      options[id] = (doc.toJS({ mapAsMap: false }) as Record<string, unknown>)[id] as Record<
        string,
        unknown
      >;
    } else if (node != null) {
      options[id] = {};
    }
  }

  const fm: CoreFields = {
    name,
    short_name,
    role,
    headline,
    eyebrow,
    location,
    pronouns,
    timezone,
    availability,
    email,
    phone,
    website,
    photo,
    resume,
    cta,
    hero_image,
    links,
    theme: { mode, accent },
    site: {
      title: siteTitle ?? `${name.text}${role ? ` — ${role.text}` : ""}`,
      description: siteDesc ?? "",
      lang: siteLang,
      og_image: siteOg ?? hero_image ?? photo,
      favicon: siteFavicon,
    },
    footer: {
      note: footerNote?.text,
      copyright: footerCopyright ?? name.text,
      credit: footerCredit === undefined ? true : !isNo(footerCredit),
    },
    ui,
  };

  return { ok: true, fm, options, template, templateExplicit };
}

function buildDefaults(ctx: ParseContext, fmFrom: number): CoreFields {
  const name: Txt = { text: "Your Name", src: ctx.jump(fmFrom, fmFrom, "fm.name", "Your Name") };
  ctx.warn("no_name", "Add your name (name:).", fmFrom);
  return {
    name,
    short_name: { text: "Your" },
    headline: { text: `Hi, I'm ${name.text}.`, src: ctx.jump(fmFrom, fmFrom, "fm.headline") },
    cta: { label: "See my work", target: "projects" },
    links: [],
    theme: { mode: "auto" },
    site: { title: name.text, description: "", lang: "en" },
    footer: { copyright: name.text, credit: true },
    ui: {},
  };
}

function isNo(v: string): boolean {
  return /^(no|false|off)$/i.test(v.trim());
}

const NETWORK_LABELS: Record<string, string> = {
  github: "GitHub",
  gitlab: "GitLab",
  linkedin: "LinkedIn",
  x: "X",
  bluesky: "Bluesky",
  mastodon: "Mastodon",
  instagram: "Instagram",
  dribbble: "Dribbble",
  behance: "Behance",
  vimeo: "Vimeo",
  youtube: "YouTube",
  figma: "Figma",
  medium: "Medium",
  substack: "Substack",
  website: "Website",
};

function labelForNetwork(key: string): string {
  return NETWORK_LABELS[key.toLowerCase()] ?? key;
}

/** Parse a link value that may be a bare URL or Markdown `[Label](url)`. */
export function parseLinkValue(
  value: string,
  defaultLabel: string
): { label: string; url: string } {
  const m = /^\s*\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(value);
  if (m) return { label: m[1] || defaultLabel, url: m[2] };
  return { label: defaultLabel, url: value.trim() };
}

function friendlyYamlError(message: string, fmText: string, offset: number): string {
  // Specific hint for `key: [Label](url)` which YAML reads as a flow sequence.
  const lineStart = fmText.lastIndexOf("\n", offset - 1) + 1;
  let lineEnd = fmText.indexOf("\n", offset);
  if (lineEnd === -1) lineEnd = fmText.length;
  const lineText = fmText.slice(lineStart, lineEnd);
  if (/^\s*[\w.-]+:\s*\[[^\]]*\]\(/.test(lineText)) {
    return 'A link value starting with "[" must be quoted, e.g. resume: "[My CV](https://...)". YAML reads a leading "[" as a list.';
  }
  return message.replace(/\s+at line[\s\S]*$/, "").trim();
}
