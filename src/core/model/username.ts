// src/core/model/username.ts
// Username rules, mirrored from the SQL migration (kept in parity by U10).
// scope 4.9 / design-spec F.

export const RESERVED_USERNAMES: string[] = [
  "login", "logout", "signin", "sign-in", "signup", "sign-up", "register", "auth", "callback", "verify",
  "reset", "reset-password", "forgot-password", "account", "settings", "profile", "dashboard", "editor",
  "edit", "start", "new", "preview", "publish", "templates", "template", "samples", "api", "admin",
  "administrator", "root", "system", "app", "www", "mail", "email", "support", "help", "docs", "about",
  "terms", "privacy", "legal", "contact", "pricing", "blog", "status", "health", "download", "export",
  "static", "assets", "public", "images", "img", "fonts", "css", "js", "cdn", "_next", "_vercel", "vercel",
  "supabase", "null", "undefined", "me", "user", "users", "u", "p", "portfolio", "portfolios", "robots",
  "sitemap", "favicon",
];

const RESERVED_SET = new Set(RESERVED_USERNAMES);

const USERNAME_RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;

export function isValidUsername(u: string): boolean {
  return USERNAME_RE.test(u) && !u.includes("--");
}

export function isReservedUsername(u: string): boolean {
  return RESERVED_SET.has(u);
}

export type UsernameStatus = "ok" | "invalid" | "reserved" | "taken";

/** Local pre-check (the DB RPC remains authoritative for 'taken'). */
export function localUsernameStatus(u: string): Exclude<UsernameStatus, "taken"> {
  if (!u || !isValidUsername(u)) return "invalid";
  if (isReservedUsername(u)) return "reserved";
  return "ok";
}

/** Suggest a valid username from a display name. */
export function suggestUsername(name: string): string {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 28) || "me";
  let candidate = base.length < 3 ? `${base}-portfolio`.slice(0, 30) : base;
  if (!isValidUsername(candidate)) candidate = "my-portfolio";
  return candidate;
}
