// src/core/parse/inline.ts
// Convert mdast phrasing content to our InlineNode[], a plain-text string,
// and a flag telling whether the run is "plain" (editable in place). C.4, D.7.

import type { InlineNode, Img } from "../model/types";
import { resolveImage } from "./images";

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  alt?: string | null;
  title?: string | null;
  children?: MdNode[];
}

export interface InlineResult {
  nodes: InlineNode[];
  plain: string;
  isPlain: boolean; // only text / soft breaks → editable
  images: Img[]; // inline images encountered (for "paragraph holding one image" detection)
}

export function parseInline(
  children: MdNode[] | undefined,
  tileColor?: string
): InlineResult {
  const nodes: InlineNode[] = [];
  const images: Img[] = [];
  let plain = "";
  let isPlain = true;

  const walk = (kids: MdNode[] | undefined, out: InlineNode[]) => {
    if (!kids) return;
    for (const n of kids) {
      switch (n.type) {
        case "text":
          out.push({ t: "text", v: n.value ?? "" });
          plain += n.value ?? "";
          break;
        case "break":
          out.push({ t: "br" });
          plain += "\n";
          break;
        case "emphasis": {
          isPlain = false;
          const c: InlineNode[] = [];
          walk(n.children, c);
          out.push({ t: "em", c });
          break;
        }
        case "strong": {
          isPlain = false;
          const c: InlineNode[] = [];
          walk(n.children, c);
          out.push({ t: "strong", c });
          break;
        }
        case "delete": {
          isPlain = false;
          const c: InlineNode[] = [];
          walk(n.children, c);
          out.push({ t: "del", c });
          break;
        }
        case "inlineCode":
          isPlain = false;
          out.push({ t: "code", v: n.value ?? "" });
          plain += n.value ?? "";
          break;
        case "link": {
          isPlain = false;
          const c: InlineNode[] = [];
          walk(n.children, c);
          out.push({ t: "link", url: n.url ?? "", c });
          break;
        }
        case "image": {
          isPlain = false;
          const img = resolveImage({
            url: n.url ?? "",
            alt: n.alt ?? "",
            title: n.title ?? undefined,
            tileColor,
          });
          images.push(img);
          out.push({ t: "img", img });
          break;
        }
        case "html":
          // Raw inline HTML is rendered as escaped text (never executed).
          isPlain = false;
          out.push({ t: "text", v: n.value ?? "" });
          plain += n.value ?? "";
          break;
        default:
          // linkReference / imageReference / footnote etc. — flatten text.
          if (n.children) walk(n.children, out);
          else if (n.value) {
            isPlain = false;
            out.push({ t: "text", v: n.value });
            plain += n.value;
          }
      }
    }
  };

  walk(children, nodes);
  return { nodes, plain, isPlain, images };
}

/** Text-only plain string from phrasing content (like mdast-util-to-string). */
export function inlineToPlain(children: MdNode[] | undefined): string {
  return parseInline(children).plain;
}
