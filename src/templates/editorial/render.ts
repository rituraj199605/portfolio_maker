// src/templates/editorial/render.ts — Editorial CV renderer. Design-spec I.3.

import type { PortfolioDoc, Section, Block } from "../../core/model/types";
import type { RenderContext, TemplateOutput } from "../types";
import { raw, esc } from "../../core/render/html";
import { pm, pmBlock, url, inline, formatDates, headlineHtml, rotatingWord } from "../shared";
import { CSS } from "../generated/editorial";

export function render(doc: PortfolioDoc, ctx: RenderContext): TemplateOutput {
  const { fm } = doc;
  const present = fm.ui.present ?? "Present";
  const word = rotatingWord(doc.options);
  const opt = doc.options.editorial ?? {};
  const paper = opt.paper === "letter" ? "letter" : "a4";
  const showProjects = opt.show_projects !== false && opt.show_projects !== "no";
  const showPhoto = opt.show_photo === true || opt.show_photo === "yes";

  const sections: string[] = [];
  for (const s of doc.sections) {
    if (s.id === "about") sections.push(profileSection(s, ctx));
    else if (s.id === "experience") sections.push(entriesSection(s, ctx, present, true));
    else if (s.id === "education") sections.push(entriesSection(s, ctx, present, false));
    else if (s.id === "skills") sections.push(skillsSection(s, ctx));
    else if (s.id === "projects" && showProjects) sections.push(projectsSection(s, ctx));
    else if (!s.known) sections.push(customSection(s, ctx));
    // now, contact → not shown (email is in the header)
  }

  const photo = showPhoto && fm.photo ? `<img class="ed-photo" src="${esc(url(fm.photo, ctx))}" alt="">` : "";
  const headlineText = doc.intro.find((b) => b.t === "p") as Extract<Block, { t: "p" }> | undefined;
  const headline = fm.headline.text
    ? `<h1 class="ed-headline"${pm(fm.headline, ctx).value}>${headlineHtml(fm.headline, word, true, ctx).value}</h1>`
    : headlineText
      ? `<h1 class="ed-headline"${pm({ src: headlineText.src }, ctx).value}>${inline(headlineText.inline, ctx).value}</h1>`
      : "";

  const body = raw(`<main class="ed-page">
    ${photo}
    <p class="ed-name"${pm(fm.name, ctx).value}>${esc(fm.name.text)}</p>
    <div class="ed-headrow">
      ${fm.role ? `<span class="ed-role"${pm(fm.role, ctx).value}>${esc(fm.role.text)}</span>` : "<span></span>"}
      <span class="ed-contact">${contactLine(fm, ctx)}</span>
    </div>
    ${headline}
    ${sections.join("")}
    ${footer(doc, ctx)}
  </main>`);

  return {
    htmlAttrs: { lang: fm.site.lang },
    bodyAttrs: { class: "ed" },
    head: `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,300..700&display=swap"><meta name="theme-color" content="#ffffff">`,
    body,
    css: CSS + printCss(paper),
    js: "",
  };
}

function contactLine(fm: PortfolioDoc["fm"], ctx: RenderContext): string {
  const parts: string[] = [];
  if (fm.email) parts.push(`<a href="${esc(url("mailto:" + fm.email.text, ctx))}"${pm(fm.email, ctx).value}>${esc(fm.email.text)}</a>`);
  if (fm.phone) parts.push(`<span${pm(fm.phone, ctx).value}>${esc(fm.phone.text)}</span>`);
  if (fm.website) parts.push(`<a href="${esc(url(fm.website.text, ctx))}">${esc(hostOf(fm.website.text))}</a>`);
  if (fm.location) parts.push(`<span${pm(fm.location, ctx).value}>${esc(fm.location.text)}</span>`);
  for (const l of fm.links) {
    const u = url(l.url, ctx);
    if (u) parts.push(`<a href="${esc(u)}">${esc(hostOf(l.url))}</a>`);
  }
  return parts.join(" · ");
}

function hostOf(u: string): string {
  const m = /^https?:\/\/([^/]+)(\/[^?#]*)?/i.exec(u);
  if (m) return (m[1] + (m[2] ?? "")).replace(/\/$/, "").replace(/^www\./, "");
  return u;
}

function section(id: string, label: string, labelSrc: import("../../core/model/types").Txt, content: string, ctx: RenderContext): string {
  return `<section class="ed-section" id="${esc(id)}"${pmBlock(id, ctx).value}><h2 class="ed-label"${pm(labelSrc, ctx).value}>${esc(label)}</h2><div class="ed-content">${content}</div></section>`;
}

function profileSection(s: Section, ctx: RenderContext): string {
  const bio = `<div class="ed-prose">${s.blocks.map((b) => renderBlock(b, ctx)).join("")}</div>`;
  return section(s.id, "Profile", s.heading, bio, ctx);
}

function entriesSection(s: Section, ctx: RenderContext, present: string, isExp: boolean): string {
  const content = s.entries
    .map((e) => {
      const role = isExp ? e.meta.role?.text : e.meta.degree?.text;
      const roleSrc = isExp ? e.meta.role : e.meta.degree;
      const highlights = e.highlights
        .flatMap((b) => (b.t === "list" ? b.items : []))
        .map((it) => `<li>${inline(it.inline, ctx).value}</li>`)
        .join("");
      const summary = e.summary ? `<div class="ed-prose">${renderBlock(e.summary, ctx)}</div>` : "";
      return `<div class="ed-entry">
        <div class="ed-entry-head"><p class="ed-org"${pm(e.title, ctx).value}>${esc(e.title.text)}</p><span class="ed-dates">${esc(formatDates(e.dates, present))}</span></div>
        ${role ? `<p class="ed-role2"${roleSrc ? pm(roleSrc, ctx).value : ""}>${esc(role)}${e.meta.location ? ` · <span class="ed-loc"${pm(e.meta.location, ctx).value}>${esc(e.meta.location.text)}</span>` : ""}</p>` : ""}
        ${summary}
        ${highlights ? `<ul class="ed-bullets">${highlights}</ul>` : ""}
      </div>`;
    })
    .join("");
  return section(s.id, s.heading.text || (isExp ? "Experience" : "Education"), s.heading, content, ctx);
}

function skillsSection(s: Section, ctx: RenderContext): string {
  const rows = (s.skills ?? [])
    .map((sk) => `<div class="ed-skillrow"><span class="g">${sk.group ? esc(sk.group.text) : ""}</span><span>${sk.items.map((i) => esc(i.text)).join(", ")}</span></div>`)
    .join("");
  return section(s.id, s.heading.text || "Skills", s.heading, rows, ctx);
}

function projectsSection(s: Section, ctx: RenderContext): string {
  const rows = s.entries
    .map((e) => {
      const role = e.meta.role?.text;
      const year = e.meta.year?.text;
      const sub = [role, year].filter(Boolean).join(", ");
      const summary = e.summary ? ` — ${esc(e.summary.plain)}` : "";
      return `<p class="ed-projline"><span class="t"${pm(e.title, ctx).value}>${esc(e.title.text)}</span>${sub ? ` <span class="ed-loc">(${esc(sub)})</span>` : ""}${summary}</p>`;
    })
    .join("");
  return section(s.id, "Selected projects", s.heading, rows, ctx);
}

function customSection(s: Section, ctx: RenderContext): string {
  const body = `<div class="ed-prose">${[...s.intro, ...s.blocks].map((b) => renderBlock(b, ctx)).join("")}</div>`;
  return section(s.id, s.heading.text, s.heading, body, ctx);
}

function renderBlock(b: Block, ctx: RenderContext): string {
  switch (b.t) {
    case "p":
      return `<p${pm({ src: b.src }, ctx).value}>${inline(b.inline, ctx).value}</p>`;
    case "h":
      return `<h${b.depth}${pm(b.text, ctx).value}>${esc(b.text.text)}</h${b.depth}>`;
    case "quote":
      return `<blockquote>${inline(b.inline, ctx).value}${b.cite ? `<cite>— ${esc(b.cite.text)}</cite>` : ""}</blockquote>`;
    case "list": {
      const tag = b.ordered ? "ol" : "ul";
      return `<${tag}>${b.items.map((it) => `<li>${inline(it.inline, ctx).value}</li>`).join("")}</${tag}>`;
    }
    case "img":
    case "gallery":
      return ""; // Editorial CV shows no images in body (scope 4.6)
    case "md":
      return b.html;
  }
}

function printCss(paper: "a4" | "letter"): string {
  const size = paper === "letter" ? "letter" : "A4";
  return `@media print {
    @page { size: ${size}; margin: 14mm 16mm; }
    html { font-size: 9.5pt; }
    .ed { background: #fff; color: #000; }
    .ed-page { max-width: none; padding: 0; }
    .ed-footer, .pm-chip { }
    .ed-footer { display: none; }
    a { text-decoration: none; color: #000; }
    .ed-section, .ed-entry, li { break-inside: avoid; }
    h2.ed-label { break-after: avoid; }
    p { orphans: 3; widows: 3; }
    .ed-name { font-size: 26pt; }
    .ed-role { font-size: 12.5pt; }
    h1.ed-headline { font-size: 10.5pt; }
  }`;
}

function footer(doc: PortfolioDoc, ctx: RenderContext): string {
  const fm = doc.fm;
  const year = ctx.now.getFullYear();
  const credit = fm.footer.credit ? ` · <a href="${esc(url("/", ctx))}">Made with Portfolio Maker</a>` : "";
  return `<footer class="ed-footer">© ${year} ${esc(fm.footer.copyright)}${credit}</footer>`;
}
