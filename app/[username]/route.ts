// app/[username]/route.ts — PUBLIC PAGE. Design-spec G.2.

import { anonClient } from "@/src/lib/supabase/anon";
import { siteUrl } from "@/src/lib/supabase/env";
import { isValidUsername, isReservedUsername } from "@/src/core/model/username";
import { parse } from "@/src/core/parse";
import { getTemplate } from "@/src/templates";
import { buildDocument } from "@/src/core/render/document";
import { csp } from "@/src/core/render/csp";
import type { RenderContext } from "@/src/templates/types";

export const dynamic = "force-dynamic";

const CACHE = "public, max-age=0, s-maxage=5, stale-while-revalidate=5";

function notFoundResponse(): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Not found</title><style>body{font-family:ui-sans-serif,system-ui,sans-serif;background:#fafaf9;color:#1c1c1a;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;text-align:center}main{max-width:32rem;padding:2rem}a{color:#3451d1}</style></head><body><main><h1>Nothing here yet</h1><p>This page isn&#39;t published, or the address is wrong.</p><p><a href="/">Make your own portfolio</a></p></main></body></html>`;
  return new Response(html, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": CACHE },
  });
}

function errorResponse(): Response {
  return new Response(
    `<!doctype html><title>Temporarily unavailable</title><body style="font-family:sans-serif;text-align:center;padding:4rem"><h1>Temporarily unavailable</h1><p>Please try again in a moment.</p></body>`,
    { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
  );
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ username: string }> }
): Promise<Response> {
  const { username } = await params;
  if (!isValidUsername(username) || isReservedUsername(username)) return notFoundResponse();

  const { data, error } = await anonClient()
    .from("published_pages")
    .select("source,template,published_at")
    .eq("username", username)
    .maybeSingle();

  if (error) return errorResponse();
  if (!data) return notFoundResponse();

  const SITE = siteUrl();
  const r = parse(data.source, { origin: SITE });
  if (!r.ok) {
    // Published source shouldn't be invalid; fail soft.
    return errorResponse();
  }
  const ctx: RenderContext = {
    mode: "public",
    origin: SITE,
    canonicalUrl: `${SITE}/${username}`,
    now: new Date(),
    updatedAt: data.published_at,
    editable: false,
  };
  const t = getTemplate(r.doc.template);
  const out = t.render(r.doc, ctx);
  const html = buildDocument(r.doc, out, ctx);

  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": CACHE,
      "content-security-policy": await csp(html),
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
    },
  });
}
