// proxy.ts — Supabase session refresh + route guards (Next 16 proxy; was middleware).
// Design-spec H.1.

import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const AUTH_ONLY = ["/editor", "/start", "/settings"]; // signed-out → /login?next=
const GUEST_ONLY = ["/login", "/signup"]; // signed-in → /editor

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response; // env missing: let the page render an error

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet)
          response.cookies.set(name, value, options);
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;

  if (!user && AUTH_ONLY.some((p) => path === p || path.startsWith(p + "/"))) {
    const to = request.nextUrl.clone();
    to.pathname = "/login";
    to.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(to);
  }

  if (user && GUEST_ONLY.some((p) => path === p || path.startsWith(p + "/"))) {
    const to = request.nextUrl.clone();
    to.pathname = "/editor";
    to.search = "";
    return NextResponse.redirect(to);
  }

  return response;
}

export const config = {
  // Run on everything except static assets, Next internals and sample files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|samples/|robots.txt|sitemap.xml).*)"],
};
