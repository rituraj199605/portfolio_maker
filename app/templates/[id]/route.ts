// app/templates/[id]/route.ts — full-size sample render in one template.
// Public, used by the gallery "Preview" and as the Figma capture source. C.6 / scope §2.

import { siteUrl } from "@/src/lib/supabase/env";
import { SAMPLE } from "@/src/core/sample/sample";
import { setTemplateInSource } from "@/src/editor/preview/build";
import { parse } from "@/src/core/parse";
import { getTemplate, isImplemented } from "@/src/templates";
import { buildDocument } from "@/src/core/render/document";
import { csp } from "@/src/core/render/csp";
import type { RenderContext, TemplateId } from "@/src/templates/types";

export const dynamic = "force-dynamic";

const IDS: TemplateId[] = ["sketchbook", "minimal", "bento", "editorial"];

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;
  const open = new URL(req.url).searchParams.get("open");
  if (!IDS.includes(id as TemplateId) || !isImplemented(id as TemplateId)) {
    return new Response("Not found", { status: 404 });
  }
  const SITE = siteUrl();
  const source = setTemplateInSource(SAMPLE, id);
  const r = parse(source, { origin: SITE });
  if (!r.ok) return new Response("error", { status: 500 });
  const ctx: RenderContext = {
    mode: "public",
    origin: SITE,
    now: new Date(0),
    editable: false,
  };
  const t = getTemplate(id as TemplateId);
  const out = t.render(r.doc, ctx);
  let html = buildDocument(r.doc, out, ctx);
  if (open) {
    // Open the Sketchbook to its contents spread for a finished capture (ignored by other templates).
    html = html.replace(
      "</head>",
      `<script>window.__PM_PREVIEW={skipIntro:true,route:"#/contents"}</script></head>`
    );
  }
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": await csp(html),
      "x-content-type-options": "nosniff",
    },
  });
}
