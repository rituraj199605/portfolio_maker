// src/templates/minimal/render.ts — Minimal Developer renderer. Design-spec I.1.

import type { PortfolioDoc, Section, Entry, Block } from "../../core/model/types";
import type { RenderContext, TemplateOutput } from "../types";
import { html, raw, esc, type Safe } from "../../core/render/html";
import { icon, hasIcon } from "../../core/render/icons";
import {
  pm,
  pmBlock,
  url,
  img,
  inline,
  formatDates,
  headlineHtml,
  rotatingWord,
} from "../shared";
import { CSS, JS } from "../generated/minimal";

export function render(doc: PortfolioDoc, ctx: RenderContext): TemplateOutput {
  const { fm } = doc;
  const presentLabel = fm.ui.present ?? "Present";
  const word = rotatingWord(doc.options);

  const sectionsHtml = doc.sections
    .map((s) => renderSection(s, doc, ctx, presentLabel))
    .filter(Boolean)
    .join("");

  const navItems = doc.sections
    .map((s) => html`<li><a href="#${esc(s.id)}">${s.heading.text}</a></li>`.value)
    .join("");

  const introHtml = doc.intro
    .filter((b): b is Extract<Block, { t: "p" }> => b.t === "p")
    .map((b) => html`<p class="mn-intro"${pm({ src: b.src }, ctx)}>${inline(b.inline, ctx)}</p>`.value)
    .join("");

  const dialogs = collectProjects(doc)
    .map((e) => renderDialog(e, ctx, presentLabel))
    .join("");

  const body = html`
    <div class="mn-spot" aria-hidden="true"></div>
    <div class="mn-wrap">
      <header class="mn-left">
        <div>
          ${fm.eyebrow ? html`<p class="mn-eyebrow"${pm(fm.eyebrow, ctx)}>${fm.eyebrow.text}</p>` : raw("")}
          <p class="mn-name"${pm(fm.name, ctx)}>${fm.name.text}</p>
          ${fm.role ? html`<p class="mn-role"${pm(fm.role, ctx)}>${fm.role.text}</p>` : raw("")}
          <h1 class="mn-headline"${pm(fm.headline, ctx)}>${headlineHtml(fm.headline, word, true, ctx)}</h1>
          ${fm.availability
            ? html`<p class="mn-avail"><span class="mn-dot"></span><span${pm(fm.availability, ctx)}>${fm.availability.text}</span></p>`
            : raw("")}
          <nav aria-label="Sections"><ul class="mn-nav">${raw(navItems)}</ul></nav>
        </div>
        <div>
          ${renderStatus(fm, ctx)}
          ${renderSocials(fm, ctx)}
          ${fm.resume
            ? html`<a class="mn-cv" href="${url(fm.resume.url, ctx)}">${fm.resume.label.text} ${icon("download", 16)}</a>`
            : raw("")}
        </div>
      </header>
      <main class="mn-right">
        ${raw(introHtml)}
        ${raw(sectionsHtml)}
        ${renderFooter(doc, ctx)}
      </main>
    </div>
    ${raw(dialogs)}
  `;

  const bodyAttrs: Record<string, string> = { class: "mn" };
  if (fm.theme.mode === "light" || fm.theme.mode === "dark") bodyAttrs["data-theme"] = fm.theme.mode;
  const accent = fm.theme.accent;
  let perDocCss = "";
  if (accent === "amber" || accent === "violet") bodyAttrs["data-accent"] = accent;
  else if (accent && /^#[0-9a-f]{6}$/i.test(accent)) perDocCss = `.mn{--accent:${accent}}`;
  if (doc.options.minimal?.spotlight === false || doc.options.minimal?.spotlight === "no")
    bodyAttrs["data-spotlight"] = "no";

  return {
    htmlAttrs: { lang: fm.site.lang },
    bodyAttrs,
    head: `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap"><meta name="theme-color" content="#101214">`,
    body,
    css: CSS + perDocCss,
    js: JS,
  };
}

function renderStatus(fm: PortfolioDoc["fm"], ctx: RenderContext): Safe {
  const bits: string[] = [];
  if (fm.location) bits.push(`<span${pm(fm.location, ctx).value}>${esc(fm.location.text)}</span>`);
  if (fm.pronouns) bits.push(`<span${pm(fm.pronouns, ctx).value}>${esc(fm.pronouns.text)}</span>`);
  if (!bits.length) return raw("");
  return raw(`<p class="mn-status">◷ ${bits.join(" · ")}</p>`);
}

function renderSocials(fm: PortfolioDoc["fm"], ctx: RenderContext): Safe {
  const links = fm.links;
  const parts: string[] = [];
  if (fm.email) {
    parts.push(
      `<a href="${esc(url("mailto:" + fm.email.text, ctx))}" aria-label="Email">${icon("website").value}</a>`
    );
  }
  for (const l of links) {
    const u = url(l.url, ctx);
    if (!u) continue;
    const name = l.label.text.toLowerCase();
    parts.push(
      `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(l.label.text)}">${icon(hasIcon(name) ? name : "website").value}</a>`
    );
  }
  if (!parts.length) return raw("");
  return raw(`<div class="mn-socials">${parts.join("")}</div>`);
}

function renderSection(s: Section, doc: PortfolioDoc, ctx: RenderContext, present: string): string {
  const inner = sectionInner(s, ctx, present);
  if (!inner) return "";
  return html`<section class="mn-section" id="${esc(s.id)}"${pmBlock(s.id, ctx)}>
    <h2 class="mn-label"${pm(s.heading, ctx)}>${s.heading.text}</h2>
    ${raw(inner)}
  </section>`.value;
}

function sectionInner(s: Section, ctx: RenderContext, present: string): string {
  if (s.id === "projects") return renderProjects(s, ctx);
  if (s.id === "experience" || s.id === "education") return renderExperience(s, ctx, present);
  if (s.id === "skills") return renderSkills(s);
  if (s.id === "contact") return renderContact(s, ctx);
  // about / now / custom → prose + facts
  const intro = s.intro.map((b) => renderBlock(b, ctx)).join("");
  const blocks = s.blocks.map((b) => renderBlock(b, ctx)).join("");
  return `<div class="mn-prose">${intro}${blocks}</div>`;
}

function renderProjects(s: Section, ctx: RenderContext): string {
  const intro = s.intro.map((b) => renderBlock(b, ctx)).join("");
  const featured = s.entries.filter((e) => e.featured);
  const rows = featured.map((e) => renderProjectRow(e, ctx)).join("");
  const others = s.entries.filter((e) => !e.featured);
  const also = others.length
    ? `<div class="mn-also">${others
        .map((e) => `<a href="#/work/${esc(e.slug)}">${esc(e.title.text)} · ${esc(e.meta.year?.text ?? "")}</a>`)
        .join("")}</div>`
    : "";
  return `<div class="mn-prose">${intro}</div>${rows}${also}`;
}

function renderProjectRow(e: Entry, ctx: RenderContext): string {
  const metaBits = [e.meta.year?.text, e.meta.discipline?.text].filter(Boolean).join(" · ");
  const tags = e.tags.length
    ? `<div class="mn-tags">${e.tags.map((t) => `<span>${esc(t.text)}</span>`).join("")}</div>`
    : "";
  const cover = e.cover ? `<div class="mn-cover-wrap">${img(e.cover, ctx).value.replace("<img", '<img class="mn-cover"')}</div>` : "<div></div>";
  const summary = e.summary
    ? `<p class="mn-summary"${pm({ src: e.summary.src }, ctx).value}>${inline(e.summary.inline, ctx).value}</p>`
    : "";
  return `<a class="mn-row mn-proj" href="#/work/${esc(e.slug)}"${pmBlock("work-" + e.slug, ctx).value}>
    <div>
      ${metaBits ? `<p class="mn-meta">${esc(metaBits)}</p>` : ""}
      <h3${pm(e.title, ctx).value}>${esc(e.title.text)}</h3>
      ${summary}
      ${tags}
    </div>
    ${cover}
  </a>`;
}

function renderExperience(s: Section, ctx: RenderContext, present: string): string {
  return s.entries
    .map((e) => {
      const dates = formatDates(e.dates, present);
      const org = e.title.text;
      const role = e.meta.role?.text ?? e.meta.degree?.text ?? "";
      const loc = e.meta.location?.text ?? "";
      const link = e.links[0]?.url ? url(e.links[0].url, ctx) : "";
      const title = link
        ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer"${pm(e.title, ctx).value}>${esc(org)} ↗</a>`
        : `<span${pm(e.title, ctx).value}>${esc(org)}</span>`;
      const highlights = e.highlights
        .flatMap((b) => (b.t === "list" ? b.items : []))
        .map((it) => `<li>${inline(it.inline, ctx).value}</li>`)
        .join("");
      const summary = e.summary ? `<p class="mn-meta"${pm({ src: e.summary.src }, ctx).value}>${inline(e.summary.inline, ctx).value}</p>` : "";
      return `<div class="mn-row mn-exp"${pmBlock("exp-" + e.slug, ctx).value}>
        <div class="mn-dates">${esc(dates)}</div>
        <div>
          <h3>${title}${role ? ` · <span${e.meta.role ? pm(e.meta.role, ctx).value : ""}>${esc(role)}</span>` : ""}</h3>
          ${loc ? `<p class="mn-meta"${e.meta.location ? pm(e.meta.location, ctx).value : ""}>${esc(loc)}</p>` : ""}
          ${summary}
          ${highlights ? `<ul class="mn-highlights">${highlights}</ul>` : ""}
        </div>
      </div>`;
    })
    .join("");
}

function renderSkills(s: Section): string {
  if (!s.skills?.length) return "";
  return s.skills
    .map((sk) => {
      const items = sk.items.map((i) => esc(i.text)).join(" · ");
      return `<div class="mn-skills-row">
        <div class="mn-group">${sk.group ? esc(sk.group.text) : ""}</div>
        <div class="mn-items">${items}</div>
      </div>`;
    })
    .join("");
}

function renderContact(s: Section, ctx: RenderContext): string {
  const c = s.contact;
  const heading = c?.heading.text || "Get in touch";
  const text = c?.text.map((b) => renderBlock(b, ctx)).join("") ?? "";
  return `<div class="mn-contact">
    <h3${c ? pm(c.heading, ctx).value : ""}>${esc(heading)}</h3>
    <div class="mn-prose">${text}</div>
    ${s.contact?.ps ? `<p class="mn-ps">${inline((s.contact.ps as Extract<Block, { t: "p" }>).inline, ctx).value}</p>` : ""}
  </div>`;
}

function renderBlock(b: Block, ctx: RenderContext): string {
  switch (b.t) {
    case "p":
      return `<p${pm({ src: b.src }, ctx).value}>${inline(b.inline, ctx).value}</p>`;
    case "h":
      return `<h${b.depth}${pm(b.text, ctx).value}>${esc(b.text.text)}</h${b.depth}>`;
    case "img":
      return `<figure>${img(b.img, ctx).value}${b.img.title ? `<figcaption>${esc(b.img.title)}</figcaption>` : ""}</figure>`;
    case "gallery":
      return `<div class="mn-gallery" data-cols="${b.cols}">${b.imgs.map((i) => img(i, ctx).value).join("")}</div>`;
    case "quote":
      return `<blockquote>${inline(b.inline, ctx).value}${b.cite ? `<cite>— ${esc(b.cite.text)}</cite>` : ""}</blockquote>`;
    case "list": {
      const tag = b.ordered ? "ol" : "ul";
      const items = b.items.map((it) => `<li>${inline(it.inline, ctx).value}</li>`).join("");
      return `${b.title ? `<p><strong>${esc(b.title.text)}</strong></p>` : ""}<${tag}>${items}</${tag}>`;
    }
    case "md":
      return b.html;
  }
}

function collectProjects(doc: PortfolioDoc): Entry[] {
  return doc.byId.projects?.entries ?? [];
}

function renderDialog(e: Entry, ctx: RenderContext, present: string): string {
  const meta = [e.meta.year?.text, e.meta.role?.text, e.meta.client?.text, formatDates(e.dates, present)]
    .filter(Boolean)
    .join(" · ");
  const cover = e.cover ? img(e.cover, ctx).value : "";
  const summary = e.summary ? `<p>${inline(e.summary.inline, ctx).value}</p>` : "";
  const body = e.body.map((b) => renderBlock(b, ctx)).join("");
  const facts = e.facts.length
    ? `<dl class="mn-facts">${e.facts
        .map((f) => `<dt>${esc(f.label.text)}</dt><dd>${esc(f.value.text)}</dd>`)
        .join("")}</dl>`
    : "";
  const links = e.links.length
    ? `<p class="mn-dialog-links">${e.links
        .map((l) => `<a href="${esc(url(l.url, ctx))}" target="_blank" rel="noopener noreferrer">${esc(l.label.text)} ↗</a>`)
        .join(" ")}</p>`
    : "";
  return `<dialog data-work="${esc(e.slug)}" class="mn-dialog" aria-label="${esc(e.title.text)}">
    <form method="dialog"><button class="mn-dialog-close" aria-label="Close">✕</button></form>
    ${cover}
    <h3>${esc(e.title.text)}</h3>
    ${meta ? `<p class="mn-meta">${esc(meta)}</p>` : ""}
    ${facts}
    ${summary}
    ${body}
    ${links}
  </dialog>`;
}

function renderFooter(doc: PortfolioDoc, ctx: RenderContext): Safe {
  const fm = doc.fm;
  const year = ctx.now.getFullYear();
  const bits = [fm.footer.note, `© ${year} ${fm.footer.copyright}`].filter(Boolean);
  const credit = fm.footer.credit
    ? ` · <a href="${esc(url("/", ctx))}">Made with Portfolio Maker</a>`
    : "";
  return raw(`<footer class="mn-footer">${bits.map(esc).join(" · ")}${credit}</footer>`);
}
