// src/templates/bento/render.ts — Bento Grid renderer. Design-spec I.2.

import type { PortfolioDoc, Section, Entry, Block } from "../../core/model/types";
import type { RenderContext, TemplateOutput } from "../types";
import { raw, esc } from "../../core/render/html";
import { icon, hasIcon } from "../../core/render/icons";
import { pm, pmBlock, url, img, inline, formatDates, headlineHtml, rotatingWord } from "../shared";
import { CSS, JS } from "../generated/bento";

export function render(doc: PortfolioDoc, ctx: RenderContext): TemplateOutput {
  const { fm } = doc;
  const present = fm.ui.present ?? "Present";
  const word = rotatingWord(doc.options);
  const cards: string[] = [];

  cards.push(introCard(doc, ctx, word));
  if (fm.photo) cards.push(photoCard(fm.photo, ctx));
  if (fm.links.length || fm.email || fm.resume) cards.push(linksCard(fm, ctx));
  if (fm.location) cards.push(locationCard(fm, ctx));

  const projects = doc.byId.projects?.entries ?? [];
  const featuredSlugs = pickFeatured(doc, projects);

  for (const s of doc.sections) {
    if (s.id === "projects") {
      for (const e of projects) {
        cards.push(featuredSlugs.has(e.slug) ? featureCard(e, ctx) : projectCard(e, ctx));
      }
    } else if (s.id === "about") {
      cards.push(aboutCard(s, ctx));
      if (s.facts?.length) cards.push(factsCard(s, ctx));
    } else if (s.id === "now") {
      cards.push(nowCard(s, ctx));
    } else if (s.id === "skills") {
      cards.push(stackCard(s, ctx));
    } else if (s.id === "experience") {
      cards.push(experienceCard(s, ctx, present));
    } else if (s.id === "contact") {
      cards.push(contactCard(s, fm, ctx));
    } else if (s.id === "education") {
      // not shown in Bento (scope 4.6) — warning handled by the editor
    } else if (!s.known) {
      cards.push(customCard(s, ctx));
    }
  }

  cards.push(footer(doc, ctx));
  const dialogs = projects.map((e) => dialog(e, ctx, present)).join("");

  const bodyAttrs: Record<string, string> = { class: "bn" };
  if (fm.theme.mode === "light" || fm.theme.mode === "dark") bodyAttrs["data-theme"] = fm.theme.mode;
  const accent = fm.theme.accent;
  let perDoc = "";
  if (accent === "coral" || accent === "sky") bodyAttrs["data-accent"] = accent;
  else if (accent && /^#[0-9a-f]{6}$/i.test(accent)) perDoc = `.bn{--accent:${accent}}`;

  return {
    htmlAttrs: { lang: fm.site.lang },
    bodyAttrs,
    head: `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Inter:wght@400;500;600&display=swap"><meta name="theme-color" content="#eeede8">`,
    body: raw(`<main class="bn-wrap">${cards.join("")}${dialogs}</main>`),
    css: CSS + perDoc,
    js: JS,
  };
}

function pickFeatured(doc: PortfolioDoc, projects: Entry[]): Set<string> {
  const opt = doc.options.bento?.featured;
  const out = new Set<string>();
  if (Array.isArray(opt)) {
    for (const s of opt.slice(0, 3)) if (typeof s === "string") out.add(s);
  }
  if (out.size === 0) {
    for (const e of projects) {
      if (e.featured && out.size < 2) out.add(e.slug);
    }
  }
  return out;
}

function introCard(doc: PortfolioDoc, ctx: RenderContext, word: string): string {
  const { fm } = doc;
  const avatar = fm.photo ? `<img class="bn-avatar" src="${esc(url(fm.photo, ctx))}" alt="">` : "";
  const introP = doc.intro.find((b): b is Extract<Block, { t: "p" }> => b.t === "p");
  const cta =
    fm.cta && doc.byId[fm.cta.target]
      ? `<a class="bn-cta" href="#${esc(fm.cta.target)}">${esc(fm.cta.label)}</a>`
      : "";
  const avail = fm.availability
    ? `<span class="bn-pill"><span class="bn-dot"></span><span${pm(fm.availability, ctx).value}>${esc(fm.availability.text)}</span></span>`
    : "";
  return `<section class="bn-card bn-c2x2">
    <p class="bn-name">${avatar}<span${pm(fm.name, ctx).value}>${esc(fm.name.text)}</span></p>
    <h1 class="bn-headline"${pm(fm.headline, ctx).value}>${headlineHtml(fm.headline, word, true, ctx).value}</h1>
    ${fm.role ? `<p class="bn-role"${pm(fm.role, ctx).value}>${esc(fm.role.text)}</p>` : ""}
    ${introP ? `<p class="bn-intro"${pm({ src: introP.src }, ctx).value}>${inline(introP.inline, ctx).value}</p>` : ""}
    ${cta}
    ${avail}
  </section>`;
}

function photoCard(photo: string, ctx: RenderContext): string {
  return `<section class="bn-card bn-c1x2 bn-photo"><img src="${esc(url(photo, ctx))}" alt=""></section>`;
}

function linksCard(fm: PortfolioDoc["fm"], ctx: RenderContext): string {
  const keys: string[] = [];
  if (fm.email) keys.push(`<a class="bn-key" href="${esc(url("mailto:" + fm.email.text, ctx))}" aria-label="Email" title="${esc(fm.email.text)}">${icon("website").value}</a>`);
  for (const l of fm.links) {
    const u = url(l.url, ctx);
    if (!u) continue;
    const n = l.label.text.toLowerCase();
    keys.push(`<a class="bn-key" href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(l.label.text)}" title="${esc(l.label.text)}">${icon(hasIcon(n) ? n : "website").value}</a>`);
  }
  if (fm.resume) keys.push(`<a class="bn-key" href="${esc(url(fm.resume.url, ctx))}" aria-label="${esc(fm.resume.label.text)}" title="${esc(fm.resume.label.text)}">${icon("download").value}</a>`);
  return `<section class="bn-card bn-c1x1"><p class="bn-title">Links</p><div class="bn-keypad">${keys.join("")}</div></section>`;
}

function locationCard(fm: PortfolioDoc["fm"], ctx: RenderContext): string {
  return `<section class="bn-card bn-c1x1"><p class="bn-title">Location</p><div class="bn-map"><span class="bn-pin"></span></div><p class="bn-city"${pm(fm.location!, ctx).value}>${esc(fm.location!.text)}</p>${fm.timezone ? `<p class="bn-meta">${esc(fm.timezone.text)}</p>` : ""}</section>`;
}

function featureCard(e: Entry, ctx: RenderContext): string {
  const cover = e.cover ? `<img class="bn-cover" src="${esc(url(e.cover.url, ctx))}" alt="${esc(e.cover.alt)}">` : "";
  const bits = [e.meta.year?.text, e.meta.discipline?.text].filter(Boolean).join(" · ");
  const tags = e.tags.slice(0, 3).map((t) => esc(t.text)).join(" · ");
  return `<a class="bn-card bn-c2x2 bn-feature" href="#/work/${esc(e.slug)}"${pmBlock("work-" + e.slug, ctx).value}>
    ${cover}
    <div class="bn-strip"><h3${pm(e.title, ctx).value}>${esc(e.title.text)}</h3><p class="bn-meta">${esc(bits)}${tags ? " · " + tags : ""}</p></div>
  </a>`;
}

function projectCard(e: Entry, ctx: RenderContext): string {
  const cover = e.cover ? `<img class="bn-projthumb" src="${esc(url(e.cover.url, ctx))}" alt="${esc(e.cover.alt)}">` : "";
  return `<a class="bn-card bn-c1x1" href="#/work/${esc(e.slug)}"${pmBlock("work-" + e.slug, ctx).value}>
    ${cover}<p class="bn-projtitle"${pm(e.title, ctx).value}>${esc(e.title.text)}</p>${e.meta.year ? `<p class="bn-meta">${esc(e.meta.year.text)}</p>` : ""}
  </a>`;
}

function aboutCard(s: Section, ctx: RenderContext): string {
  const bio = s.blocks.map((b) => renderBlock(b, ctx)).join("");
  return `<section class="bn-card bn-c2x1" id="${esc(s.id)}"${pmBlock(s.id, ctx).value}><p class="bn-title"${pm(s.heading, ctx).value}>${esc(s.heading.text)}</p><div class="bn-body">${bio}</div></section>`;
}

function factsCard(s: Section, ctx: RenderContext): string {
  void ctx;
  const rows = (s.facts ?? []).map((f) => `<dt>${esc(f.label.text)}</dt><dd>${esc(f.value.text)}</dd>`).join("");
  return `<section class="bn-card bn-c1x1"><p class="bn-title">Details</p><dl class="bn-dl">${rows}</dl></section>`;
}

function nowCard(s: Section, ctx: RenderContext): string {
  const body = [...s.intro, ...s.blocks].map((b) => renderBlock(b, ctx)).join("");
  return `<section class="bn-card bn-c1x1 bn-now" id="${esc(s.id)}"${pmBlock(s.id, ctx).value}><p class="bn-title"${pm(s.heading, ctx).value}>${esc(s.heading.text)}</p><div class="bn-body">${body}</div></section>`;
}

function stackCard(s: Section, ctx: RenderContext): string {
  const groups = (s.skills ?? [])
    .map((sk) => {
      const chips = sk.items.map((i) => `<span class="bn-chip">${esc(i.text)}</span>`).join("");
      return `${sk.group ? `<p class="bn-meta" style="margin:8px 0 6px">${esc(sk.group.text)}</p>` : ""}<div class="bn-chips">${chips}</div>`;
    })
    .join("");
  return `<section class="bn-card bn-c2x1" id="${esc(s.id)}"${pmBlock(s.id, ctx).value}><p class="bn-title"${pm(s.heading, ctx).value}>${esc(s.heading.text)}</p>${groups}</section>`;
}

function experienceCard(s: Section, ctx: RenderContext, present: string): string {
  const rows = s.entries
    .slice(0, 4)
    .map(
      (e) =>
        `<div class="bn-exprow"><div><strong${pm(e.title, ctx).value}>${esc(e.title.text)}</strong>${e.meta.role ? ` · <span${pm(e.meta.role, ctx).value}>${esc(e.meta.role.text)}</span>` : ""}</div><div class="bn-meta">${esc(formatDates(e.dates, present))}</div></div>`
    )
    .join("");
  return `<section class="bn-card bn-c2x1" id="${esc(s.id)}"${pmBlock(s.id, ctx).value}><p class="bn-title"${pm(s.heading, ctx).value}>${esc(s.heading.text)}</p>${rows}</section>`;
}

function customCard(s: Section, ctx: RenderContext): string {
  const body = [...s.intro, ...s.blocks].map((b) => renderBlock(b, ctx)).join("");
  return `<section class="bn-card bn-c2x1" id="${esc(s.id)}"${pmBlock(s.id, ctx).value}><p class="bn-title"${pm(s.heading, ctx).value}>${esc(s.heading.text)}</p><div class="bn-body">${body}</div></section>`;
}

function contactCard(s: Section, fm: PortfolioDoc["fm"], ctx: RenderContext): string {
  const c = s.contact;
  const heading = c?.heading.text || "Get in touch";
  const text = c?.text.map((b) => renderBlock(b, ctx)).join("") ?? "";
  const email = fm.email
    ? `<p><a class="bn-email" href="${esc(url("mailto:" + fm.email.text, ctx))}"${pm(fm.email, ctx).value}>${esc(fm.email.text)}</a><button class="bn-copy" data-email="${esc(fm.email.text)}" aria-label="Copy email">Copy</button></p>`
    : "";
  const ps = c?.ps ? `<p class="bn-ps">${inline((c.ps as Extract<Block, { t: "p" }>).inline, ctx).value}</p>` : "";
  return `<section class="bn-card bn-c4x1 bn-contact" id="${esc(s.id)}"${pmBlock(s.id, ctx).value}><h2${c ? pm(c.heading, ctx).value : ""}>${esc(heading)}</h2><div class="bn-body">${text}</div>${email}${ps}</section>`;
}

function renderBlock(b: Block, ctx: RenderContext): string {
  switch (b.t) {
    case "p":
      return `<p${pm({ src: b.src }, ctx).value}>${inline(b.inline, ctx).value}</p>`;
    case "h":
      return `<h${b.depth}${pm(b.text, ctx).value}>${esc(b.text.text)}</h${b.depth}>`;
    case "img":
      return `<figure>${img(b.img, ctx).value}</figure>`;
    case "gallery":
      return `<div class="bn-gallery">${b.imgs.map((i) => img(i, ctx).value).join("")}</div>`;
    case "quote":
      return `<blockquote>${inline(b.inline, ctx).value}${b.cite ? `<cite>— ${esc(b.cite.text)}</cite>` : ""}</blockquote>`;
    case "list": {
      const tag = b.ordered ? "ol" : "ul";
      return `<${tag}>${b.items.map((it) => `<li>${inline(it.inline, ctx).value}</li>`).join("")}</${tag}>`;
    }
    case "md":
      return b.html;
  }
}

function dialog(e: Entry, ctx: RenderContext, present: string): string {
  const meta = [e.meta.year?.text, e.meta.role?.text, e.meta.client?.text, formatDates(e.dates, present)].filter(Boolean).join(" · ");
  const cover = e.cover ? `<img src="${esc(url(e.cover.url, ctx))}" alt="${esc(e.cover.alt)}">` : "";
  const summary = e.summary ? `<p>${inline(e.summary.inline, ctx).value}</p>` : "";
  const body = e.body.map((b) => renderBlock(b, ctx)).join("");
  const facts = e.facts.length ? `<dl class="bn-dl">${e.facts.map((f) => `<dt>${esc(f.label.text)}</dt><dd>${esc(f.value.text)}</dd>`).join("")}</dl>` : "";
  const links = e.links.length ? `<p>${e.links.map((l) => `<a href="${esc(url(l.url, ctx))}" target="_blank" rel="noopener noreferrer">${esc(l.label.text)} ↗</a>`).join(" · ")}</p>` : "";
  return `<dialog data-work="${esc(e.slug)}" class="bn-dialog" aria-label="${esc(e.title.text)}"><form method="dialog"><button class="bn-dialog-close" aria-label="Close">✕</button></form>${cover}<h3>${esc(e.title.text)}</h3>${meta ? `<p class="bn-meta">${esc(meta)}</p>` : ""}${facts}${summary}<div class="bn-body">${body}</div>${links}</dialog>`;
}

function footer(doc: PortfolioDoc, ctx: RenderContext): string {
  const fm = doc.fm;
  const year = ctx.now.getFullYear();
  const bits = [fm.footer.note, `© ${year} ${fm.footer.copyright}`].filter(Boolean).map((b) => esc(b as string));
  const credit = fm.footer.credit ? ` · <a href="${esc(url("/", ctx))}">Made with Portfolio Maker</a>` : "";
  return `<footer class="bn-footer">${bits.join(" · ")}${credit}</footer>`;
}
