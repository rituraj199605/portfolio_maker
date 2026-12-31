// src/templates/sketchbook/baseline.ts
// Server-rendered semantic HTML shown before the book boots and to no-JS readers
// (and crawlers). Hidden by CSS once the book mounts. Design-spec C.7.

import type { PortfolioDoc, Block, Img } from "../../core/model/types";
import type { RenderContext } from "../types";
import { esc } from "../../core/render/html";
import { safeUrl } from "../../core/render/urls";
import { inline, formatDates } from "../shared";

export function baselineHtml(doc: PortfolioDoc, ctx: RenderContext): string {
  const fm = doc.fm;
  const present = fm.ui.present ?? "Present";
  const out: string[] = [];
  out.push(`<h1>${esc(fm.headline.text.replace(/\{word\}/g, firstWord(doc)))}</h1>`);
  if (fm.role) out.push(`<p class="pm-ssr-role">${esc(fm.role.text)}</p>`);
  for (const b of doc.intro) if (b.t === "p") out.push(`<p>${inline(b.inline, ctx).value}</p>`);

  const about = doc.byId.about;
  if (about) {
    out.push(`<section><h2>${esc(about.heading.text)}</h2>`);
    if (fm.photo) out.push(imgTag({ url: fm.photo, alt: `Portrait of ${fm.name.text}` }, ctx));
    for (const b of about.blocks) if (b.t === "p") out.push(`<p>${inline(b.inline, ctx).value}</p>`);
    out.push(`</section>`);
  }

  const projects = doc.byId.projects;
  if (projects?.entries.length) {
    out.push(`<section><h2>${esc(projects.heading.text)}</h2>`);
    for (const e of projects.entries) {
      out.push(`<article><h3>${esc(e.title.text)}</h3>`);
      const meta = [e.meta.year?.text, e.meta.role?.text].filter(Boolean).join(" · ");
      if (meta) out.push(`<p class="pm-ssr-meta">${esc(meta)}</p>`);
      if (e.cover) out.push(imgTag(e.cover, ctx));
      if (e.summary) out.push(`<p>${inline(e.summary.inline, ctx).value}</p>`);
      out.push(`</article>`);
    }
    out.push(`</section>`);
  }

  const exp = doc.byId.experience;
  if (exp?.entries.length) {
    out.push(`<section><h2>${esc(exp.heading.text)}</h2>`);
    for (const e of exp.entries) {
      out.push(`<article><h3>${esc(e.title.text)}${e.meta.role ? ` — ${esc(e.meta.role.text)}` : ""}</h3>`);
      const d = formatDates(e.dates, present);
      if (d) out.push(`<p class="pm-ssr-meta">${esc(d)}</p>`);
      if (e.summary) out.push(`<p>${inline(e.summary.inline, ctx).value}</p>`);
      out.push(`</article>`);
    }
    out.push(`</section>`);
  }

  const skills = doc.byId.skills;
  if (skills?.skills?.length) {
    out.push(`<section><h2>${esc(skills.heading.text)}</h2><ul>`);
    for (const s of skills.skills) {
      out.push(`<li>${s.group ? `<strong>${esc(s.group.text)}:</strong> ` : ""}${esc(s.items.map((i) => i.text).join(", "))}</li>`);
    }
    out.push(`</ul></section>`);
  }

  const contact = doc.byId.contact?.contact;
  out.push(`<section><h2>${esc(contact?.heading.text || "Contact")}</h2>`);
  if (contact) for (const b of contact.text as Block[]) if (b.t === "p") out.push(`<p>${inline(b.inline, ctx).value}</p>`);
  if (fm.email) out.push(`<p><a href="${esc(safeUrl("mailto:" + fm.email.text, ctx.origin) ?? "")}">${esc(fm.email.text)}</a></p>`);
  if (fm.links.length) {
    out.push(`<ul>`);
    for (const l of fm.links) {
      const u = safeUrl(l.url, ctx.origin);
      if (u) out.push(`<li><a href="${esc(u)}">${esc(l.label.text)}</a></li>`);
    }
    out.push(`</ul>`);
  }
  out.push(`</section>`);

  return out.join("");
}

function imgTag(img: Img | { url: string; alt: string }, ctx: RenderContext): string {
  const u = safeUrl(img.url, ctx.origin);
  if (!u) return "";
  return `<img src="${esc(u)}" alt="${esc(img.alt)}" loading="lazy">`;
}

function firstWord(doc: PortfolioDoc): string {
  const w = (doc.options.sketchbook as Record<string, unknown>)?.rotating_words;
  return Array.isArray(w) && typeof w[0] === "string" ? w[0] : "";
}
