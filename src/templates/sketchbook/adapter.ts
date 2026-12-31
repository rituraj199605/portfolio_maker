// src/templates/sketchbook/adapter.ts
// Build the Sketchbook's window.CONTENT object from the parsed document.
// Field map: scope.md §4.7. Isomorphic (no DOM).

import type { PortfolioDoc, Entry, Block, InlineNode, Img } from "../../core/model/types";
import type { RenderContext } from "../types";

type Rich = string | Array<string | { text: string; href: string }>;

export function toSketchbookContent(doc: PortfolioDoc, ctx: RenderContext): Record<string, unknown> {
  const fm = doc.fm;
  const sk = (doc.options.sketchbook ?? {}) as Record<string, unknown>;
  const year = ctx.now.getFullYear();

  const coverColor = str(sk.cover_color) ?? (isColour(fm.theme.accent) ? fm.theme.accent : "indigo");

  const book = {
    coverTitle: str(sk.cover_title) ?? fm.name.text,
    coverSubtitle: str(sk.cover_subtitle) ?? "sketchbook",
    coverYear: str(sk.cover_year) ?? `Vol. ${year}`,
    coverColor,
    bandColor: str(sk.band_color) ?? "vermilion",
    ownerLine: str(sk.owner_line),
    autoOpen: sk.auto_open === undefined ? true : !(sk.auto_open === false || sk.auto_open === "no"),
    startAt: str(sk.start_at) ?? "cover",
    wheelTurns: !(sk.wheel_turns === false || sk.wheel_turns === "no"),
  };

  const site = {
    title: fm.site.title,
    description: fm.site.description,
    lang: fm.site.lang,
    url: ctx.canonicalUrl ?? "",
    favicon: fm.site.favicon,
    ogImage: fm.site.og_image,
    themeColor: { light: "#F3EEE4", dark: "#14130F" },
  };

  const person = {
    name: fm.name.text,
    shortName: fm.short_name.text,
    role: fm.role?.text ?? "",
    location: fm.location?.text,
    availability: fm.availability?.text,
    email: fm.email?.text ?? "",
    pronouns: fm.pronouns?.text,
    timezone: fm.timezone?.text,
  };

  // sections + nav (hero always first; projects→work; skills rides experience)
  const sections: { id: string; visible: boolean; label?: string }[] = [{ id: "hero", visible: true }];
  const nav: { label: string; target: string }[] = [];
  const idMap: Record<string, string> = { projects: "work", about: "about", experience: "experience", contact: "contact" };
  for (const s of doc.sections) {
    const mapped = idMap[s.id];
    if (!mapped) continue;
    if (sections.some((x) => x.id === mapped)) continue;
    sections.push({ id: mapped, visible: true, label: s.heading.text });
    nav.push({ label: s.heading.text, target: mapped });
  }

  const projectsSec = doc.byId.projects;
  const hero = {
    eyebrow: fm.eyebrow?.text,
    headline: fm.headline.text,
    rotatingWords: Array.isArray(sk.rotating_words) ? sk.rotating_words : undefined,
    subline: firstParaRich(doc.intro),
    cta: fm.cta ? { label: fm.cta.label, target: fm.cta.target === "projects" ? "work" : fm.cta.target } : undefined,
    media: fm.hero_image ? { src: fm.hero_image, alt: "", decorative: true, aspectRatio: "16/9", color: "#e9e2d0" } : null,
  };

  const work = {
    intro: projectsSec ? introText(projectsSec.intro) : undefined,
    filterOrder: Array.isArray(sk.filter_order) ? sk.filter_order : undefined,
    showFilters: !(sk.filters === false || sk.filters === "no"),
  };

  const spreads = (sk.spreads ?? {}) as Record<string, Record<string, unknown>>;
  const projects = (projectsSec?.entries ?? []).map((e, i) => projectOf(e, i, spreads[e.slug]));

  const about = aboutOf(doc);

  const experience = (doc.byId.experience?.entries ?? []).map((e) => ({
    organisation: e.title.text,
    role: e.meta.role?.text ?? "",
    start: e.dates?.start ?? "",
    end: e.dates?.present ? null : e.dates?.end ?? null,
    location: e.meta.location?.text,
    summary: experienceSummary(e),
    href: e.links[0]?.url,
  }));

  const skills = (doc.byId.skills?.skills ?? []).map((s) => ({
    group: s.group?.text ?? "",
    items: s.items.map((i) => i.text),
  }));

  const contactSec = doc.byId.contact?.contact;
  const contact = {
    heading: contactSec?.heading.text || "Let's make something.",
    text: contactSec ? blocksRich(contactSec.text) : undefined,
    email: fm.email?.text,
    socials: fm.links.map((l) => ({ label: l.label.text, href: l.url, icon: l.label.text.toLowerCase() })),
    postscript: contactSec?.ps ? plainOf(contactSec.ps) : undefined,
    signature: str(sk.signature) ?? fm.short_name.text,
  };

  const footer = {
    note: fm.footer.note,
    copyright: fm.footer.copyright,
    updated: ctx.updatedAt ? ctx.updatedAt.slice(0, 7) : undefined,
  };

  return { book, site, person, sections, nav, hero, work, projects, about, experience, skills, contact, footer, ui: camelUi(fm.ui) };
}

function projectOf(e: Entry, i: number, spread?: Record<string, unknown>): Record<string, unknown> {
  const facts = e.facts.map((f) => ({ label: f.label.text, value: f.value.text }));
  const body: Record<string, unknown>[] = [];
  if (facts.length) body.push({ type: "facts", items: facts });
  for (const b of e.body) {
    const mapped = blockToContent(b);
    if (mapped) body.push(mapped);
  }
  let spreadOut: Record<string, unknown> | undefined;
  if (spread) {
    spreadOut = { ...spread };
    if (spreadOut.note == null && facts.length) spreadOut.note = facts[0].value;
  }
  return {
    id: e.slug,
    slug: e.slug,
    title: e.title.text,
    year: e.meta.year?.text ?? "",
    role: e.meta.role?.text ?? "",
    client: e.meta.client?.text,
    discipline: e.meta.discipline?.text ?? "Projects",
    tags: e.tags.map((t) => t.text),
    summary: e.summary ? richOf(e.summary.inline) : "",
    featured: e.featured,
    order: i,
    cover: e.cover ? imgObj(e.cover) : undefined,
    links: e.links.map((l) => ({ label: l.label.text, href: l.url })),
    body,
    spread: spreadOut,
  };
}

function aboutOf(doc: PortfolioDoc): Record<string, unknown> | undefined {
  const sec = doc.byId.about;
  const fm = doc.fm;
  const portraitUrl = fm.photo;
  const paragraphs: Rich[] = [];
  let portrait: Record<string, unknown> | undefined;
  if (sec) {
    for (const b of sec.blocks) {
      if (b.t === "p") paragraphs.push(richOf(b.inline));
      else if (b.t === "img" && !portrait && !portraitUrl) portrait = imgObj(b.img);
    }
  }
  if (!portrait && portraitUrl) portrait = { src: portraitUrl, alt: "", aspectRatio: "4/5", color: "#cfc6b4" };
  const sk = (doc.options.sketchbook ?? {}) as Record<string, unknown>;
  return {
    portrait,
    paragraphs,
    facts: (sec?.facts ?? []).map((f) => ({ label: f.label.text, value: f.value.text })),
    resume: fm.resume ? { label: fm.resume.label.text, href: fm.resume.url } : undefined,
    doodles: Array.isArray(sk.about_doodles) ? sk.about_doodles : undefined,
  };
}

function blockToContent(b: Block): Record<string, unknown> | null {
  switch (b.t) {
    case "h":
      return { type: "heading", text: b.text.text };
    case "p":
      return { type: "text", paragraphs: [richOf(b.inline)] };
    case "img":
      return { type: "image", size: "wide", image: imgObj(b.img) };
    case "gallery":
      return { type: "gallery", columns: b.cols, images: b.imgs.map(imgObj) };
    case "quote":
      return { type: "quote", text: plainInline(b.inline), cite: b.cite?.text };
    case "list":
      return { type: "list", title: b.title?.text, ordered: b.ordered, items: b.items.map((it) => plainInline(it.inline)) };
    case "md":
      return null;
  }
}

function imgObj(img: Img): Record<string, unknown> {
  return { src: img.url, alt: img.alt, aspectRatio: img.ratio, color: img.color, caption: img.title, decorative: img.decorative || undefined };
}

function richOf(nodes: InlineNode[]): Rich {
  const parts: Array<string | { text: string; href: string }> = [];
  const walk = (ns: InlineNode[]) => {
    for (const n of ns) {
      switch (n.t) {
        case "text":
          parts.push(n.v);
          break;
        case "code":
          parts.push(n.v);
          break;
        case "br":
          parts.push("\n");
          break;
        case "link":
          parts.push({ text: plainInline(n.c), href: n.url });
          break;
        case "em":
        case "strong":
        case "del":
          walk(n.c);
          break;
        case "img":
          break;
      }
    }
  };
  walk(nodes);
  if (parts.length === 1 && typeof parts[0] === "string") return parts[0];
  return parts;
}

function plainInline(nodes: InlineNode[]): string {
  let s = "";
  const walk = (ns: InlineNode[]) => {
    for (const n of ns) {
      if (n.t === "text" || n.t === "code") s += n.v;
      else if (n.t === "br") s += "\n";
      else if (n.t === "em" || n.t === "strong" || n.t === "del" || n.t === "link") walk(n.c);
    }
  };
  walk(nodes);
  return s;
}

function plainOf(b: Block): string {
  return b.t === "p" ? b.plain : "";
}

function firstParaRich(blocks: Block[]): Rich | undefined {
  const p = blocks.find((b) => b.t === "p") as Extract<Block, { t: "p" }> | undefined;
  return p ? richOf(p.inline) : undefined;
}

function introText(blocks: Block[]): string | undefined {
  const p = blocks.find((b) => b.t === "p") as Extract<Block, { t: "p" }> | undefined;
  return p?.plain;
}

function blocksRich(blocks: Block[]): Rich | undefined {
  const p = blocks.find((b) => b.t === "p") as Extract<Block, { t: "p" }> | undefined;
  return p ? richOf(p.inline) : undefined;
}

function experienceSummary(e: Entry): string | undefined {
  const parts: string[] = [];
  if (e.summary) parts.push(e.summary.plain);
  for (const h of e.highlights) if (h.t === "list") for (const it of h.items) parts.push(it.plain);
  return parts.length ? parts.join(" ") : undefined;
}

function camelUi(ui: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of Object.keys(ui)) {
    const camel = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    out[camel] = ui[k];
  }
  return out;
}

function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}
function isColour(v: string | undefined): v is string {
  return !!v && (/^#[0-9a-f]{6}$/i.test(v) || /^(indigo|oxblood|olive)$/.test(v));
}
