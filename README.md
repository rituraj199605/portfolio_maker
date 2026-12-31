# Portfolio Maker

A free, multi-user web app to build a good-looking portfolio from plain **Markdown + YAML
front matter**. Pick a template, edit in an Overleaf-style editor with a live preview, and
publish to `your-site.vercel.app/<username>` — or download a self-contained HTML file.
Switching template never loses a word: all templates read the same content model.

Templates: **Sketchbook**, **Minimal Developer**, **Bento Grid**, **Editorial CV**.

See `docs/brief.md`, `docs/scope.md` and `docs/design-spec.md` for the full product, content
contract and architecture.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript (strict)
- CSS Modules + one design-token file (`app/globals.css`) — no Tailwind
- Supabase (Auth + Postgres + Storage), `@supabase/ssr` cookie sessions; **publishable key only**
- CodeMirror 6 editor; `yaml` + `mdast-util-from-markdown` for the isomorphic parser
- Vitest (unit) + Playwright (e2e)

Everything under `src/core` and `src/templates` is **isomorphic** (no DOM, no Next imports):
the same code renders the editor preview, the server-rendered public page, the HTML download
and the gallery thumbnails.

## Local setup

```bash
npm install
cp .env.example .env.local   # fill in the values below
npm run dev                  # http://localhost:3000
```

### Environment variables

| Name | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe publishable key (never a service-role/secret key) |
| `NEXT_PUBLIC_SITE_URL` | Canonical/OG base URL. On Vercel, falls back to `https://$VERCEL_PROJECT_PRODUCTION_URL`, then `http://localhost:3000` |

### Database

Schema lives in versioned migrations under `supabase/migrations/`. Apply `0001_init.sql`
to the Supabase project (SQL editor or MCP `apply_migration`). It creates the `portfolios`
(owner-only draft) and `published_pages` (public snapshot) tables with **RLS enabled on every
table**, the publish/unpublish RPCs, and the `portfolio-images` storage bucket with owner-folder
policies. After applying, run the security + performance advisors and fix anything flagged.

> Auth: "Confirm email" is turned off for v1, so `signUp` returns a session immediately. The
> sign-up UI still shows a "check your inbox" fallback in case confirmation is ever turned on.

## Scripts

- `npm run dev` / `npm run build` / `npm run start`
- `npm test` — Vitest unit tests (`tests/unit`)
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint`
- `npm run test:e2e` — Playwright (`tests/e2e`; needs `npx playwright install` once)

`scripts/build-assets.mjs` (run by `predev`/`prebuild`/`pretest`) minifies each template's
`styles.css`/`script.js` and the preview runtime into TS string modules under
`src/templates/generated/` (git-ignored).

## How to add a template

1. Create `src/templates/<id>/styles.css` (+ optional `script.js`). The build step turns them
   into `src/templates/generated/<id>.ts` exporting `CSS` and `JS` strings.
2. Create `src/templates/<id>/render.ts` exporting `render(doc, ctx): TemplateOutput` (see
   `src/templates/types.ts` and the Minimal template for the pattern). Build markup only with the
   `html\`\`` tagged template so everything is escaped; put `data-pm` attributes via `pm()` so
   click-to-edit works in preview mode.
3. Add its metadata to `src/templates/meta.ts` (name, description, `bestFor`, the 4.6 `shows`
   matrix) and register it in `src/templates/index.ts`.
4. Add the template id to the `portfolios_template_valid` / `published_pages` checks if new.

Every template is a pure function; `buildDocument()` (`src/core/render/document.ts`) is the only
place that writes `<!doctype html>` for all four consumers.

## Design file

Figma — "Portfolio Maker — Templates": https://www.figma.com/design/7NC8d6U6upmTYw5r9dSFrD
(the 4 templates captured from `/templates/<id>`).

## License

MIT — see `LICENSE`.
