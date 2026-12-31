// src/core/render/mdast-html.ts
// Convert leftover mdast block/phrasing nodes to safe HTML for 'md' blocks
// (tables, code, etc. in custom sections). Raw HTML is escaped, never executed.
// URLs go through the allow-list. Design-spec C.4/C.5.

import { esc, raw, type Safe } from "./html";
import { safeUrl } from "./urls";

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  alt?: string | null;
  title?: string | null;
  lang?: string | null;
  depth?: number;
  ordered?: boolean;
  align?: (string | null)[];
  children?: MdNode[];
}

export interface MdastHtmlCtx {
  origin: string;
  onDropUrl?: (url: string) => void;
}

export function mdastToHtml(nodes: MdNode[], ctx: MdastHtmlCtx): Safe {
  return raw(nodes.map((n) => block(n, ctx)).join(""));
}

function block(n: MdNode, ctx: MdastHtmlCtx): string {
  switch (n.type) {
    case "paragraph":
      return `<p>${inline(n.children, ctx)}</p>`;
    case "heading": {
      const d = Math.min(Math.max(n.depth ?? 4, 4), 6);
      return `<h${d}>${inline(n.children, ctx)}</h${d}>`;
    }
    case "blockquote":
      return `<blockquote>${(n.children ?? []).map((c) => block(c, ctx)).join("")}</blockquote>`;
    case "list": {
      const tag = n.ordered ? "ol" : "ul";
      return `<${tag}>${(n.children ?? []).map((c) => block(c, ctx)).join("")}</${tag}>`;
    }
    case "listItem":
      return `<li>${(n.children ?? []).map((c) => block(c, ctx)).join("")}</li>`;
    case "code":
      return `<pre><code>${esc(n.value ?? "")}</code></pre>`;
    case "thematicBreak":
      return "<hr>";
    case "table": {
      const rows = n.children ?? [];
      const align = n.align ?? [];
      const head = rows[0];
      const body = rows.slice(1);
      const cell = (c: MdNode, i: number, tag: "th" | "td") => {
        const a = align[i] ? ` style="text-align:${esc(align[i]!)}"` : "";
        return `<${tag}${a}>${inline(c.children, ctx)}</${tag}>`;
      };
      const thead = head
        ? `<thead><tr>${(head.children ?? []).map((c, i) => cell(c, i, "th")).join("")}</tr></thead>`
        : "";
      const tbody = `<tbody>${body
        .map((r) => `<tr>${(r.children ?? []).map((c, i) => cell(c, i, "td")).join("")}</tr>`)
        .join("")}</tbody>`;
      return `<table>${thead}${tbody}</table>`;
    }
    case "html":
      // Raw HTML is escaped (shown as text), never executed.
      return esc(n.value ?? "");
    default:
      if (n.children) return n.children.map((c) => block(c, ctx)).join("");
      return n.value ? esc(n.value) : "";
  }
}

function inline(nodes: MdNode[] | undefined, ctx: MdastHtmlCtx): string {
  if (!nodes) return "";
  return nodes
    .map((n) => {
      switch (n.type) {
        case "text":
          return esc(n.value ?? "");
        case "strong":
          return `<strong>${inline(n.children, ctx)}</strong>`;
        case "emphasis":
          return `<em>${inline(n.children, ctx)}</em>`;
        case "delete":
          return `<del>${inline(n.children, ctx)}</del>`;
        case "inlineCode":
          return `<code>${esc(n.value ?? "")}</code>`;
        case "break":
          return "<br>";
        case "link": {
          const u = safeUrl(n.url ?? "", ctx.origin);
          if (!u) {
            ctx.onDropUrl?.(n.url ?? "");
            return inline(n.children, ctx);
          }
          return `<a href="${esc(u)}">${inline(n.children, ctx)}</a>`;
        }
        case "image": {
          const u = safeUrl(n.url ?? "", ctx.origin);
          if (!u) {
            ctx.onDropUrl?.(n.url ?? "");
            return "";
          }
          return `<img src="${esc(u)}" alt="${esc(n.alt ?? "")}">`;
        }
        case "html":
          return esc(n.value ?? "");
        default:
          return n.children ? inline(n.children, ctx) : esc(n.value ?? "");
      }
    })
    .join("");
}
