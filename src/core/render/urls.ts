// src/core/render/urls.ts
// URL allow-list + absolutisation. Design-spec C.4.
// Allow http(s), mailto, #fragments, and /app-relative paths. Drop everything else.

export function isSafeUrl(url: string): boolean {
  const u = url.trim();
  if (u === "") return false;
  if (u.startsWith("#")) return true;
  if (u.startsWith("/") && !u.startsWith("//")) return true;
  // Relative path without scheme or leading slash (e.g. "samples/x.svg").
  if (/^[a-z0-9._~-]/i.test(u) && !/^[a-z][a-z0-9+.-]*:/i.test(u)) return true;
  return /^(https?:|mailto:)/i.test(u);
}

/** Return the absolutised URL, or null if the URL is not allowed. */
export function safeUrl(url: string, origin: string): string | null {
  const u = url.trim();
  if (!isSafeUrl(u)) return null;
  if (u.startsWith("#")) return u;
  if (u.startsWith("/")) return origin.replace(/\/$/, "") + u;
  if (/^(https?:|mailto:)/i.test(u)) return u;
  // bare relative path
  return origin.replace(/\/$/, "") + "/" + u;
}
