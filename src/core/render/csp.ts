// src/core/render/csp.ts
// Compute a Content-Security-Policy for a public page by hashing inline scripts.
// Design-spec G.3. Uses Web Crypto (available on Vercel/Edge/Node 20+).

const SCRIPT_RE = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi;

async function sha256Base64(body: string): Promise<string> {
  const data = new TextEncoder().encode(body);
  const digest = await crypto.subtle.digest("SHA-256", data);
  let bin = "";
  const bytes = new Uint8Array(digest);
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export async function csp(html: string): Promise<string> {
  const hashes: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = SCRIPT_RE.exec(html)) !== null) {
    // Only hash scripts with inline bodies (no src=).
    const openTag = html.slice(m.index, m.index + m[0].indexOf(">") + 1);
    if (/\ssrc\s*=/.test(openTag)) continue;
    hashes.push(`'sha256-${await sha256Base64(m[1])}'`);
  }
  const scriptSrc = hashes.length ? hashes.join(" ") : "'none'";
  return [
    "default-src 'none'",
    `script-src ${scriptSrc}`,
    "style-src 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src https: data:",
    "connect-src 'none'",
    "frame-ancestors 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join("; ");
}
