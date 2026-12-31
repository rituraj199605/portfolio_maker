// src/core/parse/markdown.ts
// Parse the Markdown body to mdast and convert nodes to our Block model.
// Offsets are made absolute (+ bodyFrom). Design-spec C.3/C.4.

import { fromMarkdown } from "mdast-util-from-markdown";
import { gfm } from "micromark-extension-gfm";
import { gfmFromMarkdown } from "mdast-util-gfm";
import type { ParseContext } from "./ctx";
import { parseInline } from "./inline";
import { resolveImage } from "./images";
import { mdastToHtml } from "../render/mdast-html";
import { safeUrl } from "../render/urls";
import type { Block, Img, InlineNode, Src, Txt } from "../model/types";

export interface MdNode {
  type: string;
  value?: string;
  url?: string;
  alt?: string | null;
  title?: string | null;
  depth?: number;
  ordered?: boolean;
  lang?: string | null;
  align?: (string | null)[];
  children?: MdNode[];
  position?: { start: { offset: number }; end: { offset: number } };
}

export interface HeadingInfo {
  text: string;
  id: string;
  explicitId: boolean;
  from: number; // visible-text range (excludes ##, trailing {#id})
  to: number;
}

const HEADING_ID_RE = /\s*\{#([a-z0-9-]+)\}\s*$/i;

export function toMdast(body: string): MdNode {
  return fromMarkdown(body, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  }) as unknown as MdNode;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "section";
}

export class BodyReader {
  constructor(
    readonly ctx: ParseContext,
    readonly bodyFrom: number,
    readonly origin: string = "",
    readonly tileColor: string = "#c9c9c4"
  ) {}

  absFrom(n: MdNode): number {
    return (n.position?.start.offset ?? 0) + this.bodyFrom;
  }
  absTo(n: MdNode): number {
    return (n.position?.end.offset ?? 0) + this.bodyFrom;
  }

  /** Extract heading text (raw source slice), id, and the visible-text range. */
  headingInfo(n: MdNode, fallbackHeadingText?: string): HeadingInfo {
    const kids = n.children ?? [];
    let from: number;
    let to: number;
    if (kids.length > 0) {
      from = this.absFrom(kids[0]);
      to = this.absTo(kids[kids.length - 1]);
    } else {
      from = this.absFrom(n);
      to = this.absTo(n);
    }
    // Raw source text (so click-to-edit writes back verbatim).
    let rawText = this.ctx.source.slice(from, to);
    let id = "";
    let explicitId = false;
    const m = HEADING_ID_RE.exec(rawText);
    if (m) {
      explicitId = true;
      id = m[1].toLowerCase();
      rawText = rawText.slice(0, m.index);
      to -= m[0].length;
    }
    const text = rawText.replace(/\s+$/, "");
    to -= rawText.length - text.length;
    if (!explicitId) id = slugify(text || fallbackHeadingText || "");
    return { text, id, explicitId, from, to };
  }

  registerHeading(info: HeadingInfo, path: string): Txt {
    const src = this.ctx.addSrc(info.from, info.to, "heading", path, info.text);
    return { text: info.text, src };
  }

  /** Convert a paragraph node to a p/img/gallery block. */
  paragraphBlock(n: MdNode, path: string): Block {
    const imgs = collectImages(n);
    const nonImgText = (n.children ?? [])
      .filter((c) => c.type !== "image" && c.type !== "break")
      .map((c) => nodePlain(c))
      .join("")
      .trim();

    if (imgs.length >= 1 && nonImgText === "") {
      if (imgs.length === 1) {
        const img = this.toImg(imgs[0]);
        img.src = this.ctx.jump(this.absFrom(n), this.absTo(n), `${path}.img`, img.alt);
        return { t: "img", img };
      }
      if (imgs.length <= 6) {
        const resolved = imgs.map((im) => this.toImg(im));
        const cols: 2 | 3 = imgs.length === 2 || imgs.length === 4 ? 2 : 3;
        const src = this.ctx.jump(this.absFrom(n), this.absTo(n), `${path}.gallery`, "");
        return { t: "gallery", imgs: resolved, cols, src };
      }
    }

    const res = parseInline(n.children, this.tileColor);
    const from = this.absFrom(n);
    const to = this.absTo(n);
    const kind = res.isPlain ? "inline" : "jump";
    const src = this.ctx.addSrc(from, to, kind, path, res.plain);
    return { t: "p", inline: res.nodes, plain: res.plain, src };
  }

  toImg(n: MdNode): Img {
    return resolveImage({
      url: n.url ?? "",
      alt: n.alt ?? "",
      title: n.title ?? undefined,
      tileColor: this.tileColor,
    });
  }

  listBlock(n: MdNode, path: string, title?: Txt): Block {
    const items: { inline: InlineNode[]; plain: string; src?: Src }[] = [];
    const children = n.children ?? [];
    children.forEach((li, i) => {
      // listItem → its first paragraph's phrasing content
      const para = (li.children ?? []).find((c) => c.type === "paragraph");
      const target = para ?? li;
      const res = parseInline(target.children, this.tileColor);
      const from = para ? this.absFrom(para) : this.absFrom(li);
      const to = para ? this.absTo(para) : this.absTo(li);
      const kind = res.isPlain ? "inline" : "jump";
      const src = this.ctx.addSrc(from, to, kind, `${path}.item[${i}]`, res.plain);
      items.push({ inline: res.nodes, plain: res.plain, src });
    });
    return { t: "list", ordered: !!n.ordered, title, items };
  }

  quoteBlock(n: MdNode, path: string): Block {
    // Collect phrasing across child paragraphs; last line starting with -- or em-dash = cite.
    const paras = (n.children ?? []).filter((c) => c.type === "paragraph");
    const all: MdNode[] = [];
    paras.forEach((p, i) => {
      if (i > 0) all.push({ type: "break" });
      (p.children ?? []).forEach((c) => all.push(c));
    });
    // Find a trailing citation: a text segment after the last break starting with -- or —.
    let cite: Txt | undefined;
    const plainWhole = all.map((c) => nodePlain(c)).join("");
    const lines = plainWhole.split("\n");
    const last = lines[lines.length - 1].trim();
    let inlineNodes = parseInline(all, this.tileColor).nodes;
    if (/^(--|—|–)/.test(last)) {
      cite = { text: last.replace(/^(--|—|–)\s*/, "") };
      // Rebuild inline without the citation line.
      const head = lines.slice(0, -1).join("\n");
      inlineNodes = parseInline([{ type: "text", value: head }], this.tileColor).nodes;
    }
    const src = this.ctx.jump(this.absFrom(n), this.absTo(n), `${path}.quote`, "");
    return { t: "quote", inline: inlineNodes, cite, src };
  }

  /** Generic block conversion for intro / custom / about content. */
  genericBlock(n: MdNode, path: string): Block | null {
    switch (n.type) {
      case "paragraph":
        return this.paragraphBlock(n, path);
      case "heading": {
        const info = this.headingInfo(n);
        const depth = Math.min(Math.max(info.explicitId ? 4 : n.depth ?? 4, 4), 6) as 4 | 5 | 6;
        return { t: "h", depth, text: this.registerHeading(info, path) };
      }
      case "list":
        return this.listBlock(n, path);
      case "blockquote":
        return this.quoteBlock(n, path);
      case "thematicBreak":
        return null;
      default: {
        // tables, code, etc. → pre-rendered safe HTML
        const safe = mdastToHtml([n as never], {
          origin: this.origin,
          onDropUrl: (u) =>
            this.ctx.warn("url_dropped", `Removed an unsafe link (${u}).`, this.absFrom(n)),
        });
        const src = this.ctx.jump(this.absFrom(n), this.absTo(n), `${path}.md`, "");
        return { t: "md", html: safe.value, src };
      }
    }
  }
}

export function collectImages(n: MdNode): MdNode[] {
  return (n.children ?? []).filter((c) => c.type === "image");
}

export function nodePlain(n: MdNode): string {
  if (n.type === "text" || n.type === "inlineCode") return n.value ?? "";
  if (n.type === "break") return "\n";
  if (n.type === "image") return n.alt ?? "";
  if (n.children) return n.children.map(nodePlain).join("");
  return n.value ?? "";
}

export { safeUrl };
