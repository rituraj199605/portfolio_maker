# Portfolio Maker v1: Architecture, UX and Template Design Spec

Owner: **Rishab** (UX/UI + System Architect) | Build/Test: **Ritu Raj** | Product: **Raj**
Status: **v1.0, decision-ready** | Date: 2026-12-31
Inputs: `docs/brief.md` (owner decisions, fixed), `docs/scope.md` (stories, content contract; edited alongside this doc, see its changelog), the Sketchbook in `c:\Users\risha\Desktop\portfolio\` (read-only; copy from it, never modify it).

This doc owns **how**: stack, architecture, two-way sync, pop-out protocol, data model and SQL, publish, editor UX, template visuals and the build order. `scope.md` owns **what** and the content contract. If they disagree, raise it; don't guess.

---

## Contents
A. Answers to Raj's 7 questions + verdicts on D-PM-1..9
B. Tech stack
C. Architecture and the renderer contract
D. Two-way sync (click-to-edit and write-back)
E. Pop-out editor window
F. Data model + migration `0001_init.sql`
G. Publish, public page, HTML download
H. Editor UX + app design system
I. Template design specs (Minimal Developer, Bento Grid, Editorial CV) + Sketchbook adaptation + Figma naming
J. Build plan + test plan
K. Risks, mitigations, owner actions

---

## A. Answers and verdicts

### A.1 Raj's 7 open questions

| # | Question | Answer |
|---|---|---|
| Q1 | Render contract; does Sketchbook fit; SEO? | **Yes, with one change.** Every template is a pure function `render(doc, ctx) -> TemplateOutput {htmlAttrs, head, body, css, js}`, and one `buildDocument()` turns that into a full HTML file for all 4 consumers (preview, public, download, thumbnail). Sketchbook fits as **static shell + inlined bundle + `window.CONTENT` JSON**. For SEO, its output also carries a **server-rendered semantic baseline** (`#pm-ssr`: headline, intro, projects, about, experience, contact as plain HTML) that is visible without JS and removed when the book boots. So crawlers and link previews get real content (S-PB-3 AC1 met). |
| Q2 | `data-src` through Sketchbook? | **Feasible in one session, but not with offsets passed through the adapter.** The new templates print `data-pm="<id>"` directly. For Sketchbook, my copy of its `dom.js` gets a 6-line hook: whenever `h()`/`richText()` sets a text value that exactly equals a registered source string, it tags the element. Ambiguous values (same text twice in the source) are settled by the page's entry range. Anything that doesn't match exactly (rotating headline, derived labels) falls back to **jump to source** at page level. So Sketchbook ships with in-place edit for most plain strings, and jump-to-source for everything else (D.6). |
| Q3 | Draft vs published storage; HTML or re-render? | **Agree on a separate `published_pages` table**, public-select, written only by the `publish_portfolio()` SECURITY DEFINER RPC. **Store the source snapshot, re-render on request. Never store HTML**: client-produced HTML served on our origin would be stored XSS, and re-rendering means renderer fixes reach every page. Rendering costs a few ms; the CDN caches it for 5 s. |
| Q4 | Image metadata: table or path? | **Change: encode it in the file path**, `<uid>/<id>_<w>x<h>_<rrggbb>.<ext>`. No `assets` table, no join, no metadata copy at publish. The URL carries its metadata into the public page, the download and copy-paste. The parser reads it with a regex. Sample images get a built-in map. External URLs fall back to 4/3. The quota is enforced by the storage insert policy. |
| Q5 | Email confirmation off? | **Agree.** Off in v1. **Owner action:** Supabase Dashboard, Authentication, Sign In / Providers, Email: turn off "Confirm email", set minimum password length 8. Password reset stays Should, within the built-in SMTP limit. |
| Q6 | Who owns the document when popped out? | **The window that holds the CodeMirror editor owns it**: the pop-out while popped, the main window when docked. The owner applies every change, keeps undo history, autosaves and broadcasts the text. The preview window is a replica that sends **commit intents**. Ownership moves through an explicit handoff that carries the full `EditorState` JSON, history included (E). |
| Q7 | Publish freshness ≤ 10 s on Hobby? | **Dynamic route handler + CDN cache header**: `Cache-Control: public, max-age=0, s-maxage=5, stale-while-revalidate=5`. Worst-case staleness is about 10 s, with no revalidation plumbing, no tags and no secrets. 404s get the same header; errors get `no-store`. |

### A.2 Verdicts on D-PM-1..9

| # | Verdict | Note |
|---|---|---|
| D-PM-1 one portfolio per user | **Agree** | `portfolios.owner_id` is UNIQUE. |
| D-PM-2 template in the document | **Agree** | `portfolios.template` / `published_pages.template` are **mirrors** written on save/publish (for the gallery redirect and stats only). The renderer always uses the parsed `template:`. |
| D-PM-3 publish = snapshot | **Agree** | The snapshot is the source text plus `published_version`, so the editor can show "Unpublished changes". |
| D-PM-4 username at first publish | **Agree** | |
| D-PM-5 `key: value` metadata lines | **Agree + clarify** | The paragraph **directly** after a `###` is a metadata block if its **first** line matches the pattern. At the first non-matching line, that line and the rest of the paragraph become the summary, with a warning "Add a blank line between metadata and summary (line N)". No text is ever dropped. Edited into scope 4.4. |
| D-PM-6 template decides image size | **Agree** | |
| D-PM-7 spreads keyed by slug | **Agree** | |
| D-PM-8 plain-text click-to-edit only | **Agree + small extension** | The headline's `{word}` token is shown in the preview as an atomic, non-editable chip, so the **headline (the h1) stays editable in place** in Minimal/Bento/Editorial. Commits happen on Enter/blur, not on every keystroke (D.3). Edited into scope S-ED-3. |
| D-PM-9 single page + dialogs | **Agree** | Dialogs open from `#/work/<slug>` in every template, so deep links behave the same everywhere. |

### A.3 Other scope changes I made (all listed in the `scope.md` changelog)
1. **Sketchbook preview latency ≤ 800 ms** instead of 300 ms (S-ED-2 AC1). Its renderer builds the whole book in JS. A re-render is a double-buffered iframe reload, so the time goes to the book booting, not to our parser. The other 3 templates keep ≤ 300 ms.
2. **Two-tab conflict warning moves from Should to Must.** It comes free with the optimistic `version` check that autosave needs anyway (F, E.6).
3. Image metadata in the file name (Q4), so S-ED-8 AC3/AC4 are reworded.
4. The repo name in the DoD is `rituraj199605/portfolio_maker` (underscore, per brief).
5. Routes gain `/forgot-password`, `/reset-password`, `/auth/confirm` (Should) and `/templates/<id>` (full-size sample preview; also the Figma capture source).

---

## B. Tech stack

Chosen for Vercel Hobby + Supabase free + Windows/Node 24/npm + TypeScript. All MIT/ISC/Apache unless noted. Install the latest of each **major** listed. If `next@16` gives trouble on day 1, fall back to `next@15` (then `proxy.ts` is called `middleware.ts`; nothing else in this spec changes).

| Area | Package (major) | Why |
|---|---|---|
| Framework | `next@16`, `react@19`, `react-dom@19`, `typescript@5`, `@types/react@19`, `@types/node@24` | App Router; route handlers for the public page; Vercel-native |
| Auth/DB | `@supabase/supabase-js@2`, `@supabase/ssr` (latest 0.x) | Cookie sessions in server + browser. **Publishable key only. No service-role or secret key anywhere, ever.** |
| Editor | `@codemirror/state@6`, `@codemirror/view@6`, `@codemirror/commands@6`, `@codemirror/language@6`, `@codemirror/search@6`, `@codemirror/lint@6`, `@codemirror/autocomplete@6`, `@codemirror/lang-markdown@6`, `@codemirror/lang-yaml@6` (its `yamlFrontmatter()` wraps markdown) | Standard, modular, history serialisable to JSON |
| YAML | `yaml@2` (`parseDocument`, `LineCounter`, node `.range`, CST errors with positions) | Exact source ranges for every scalar; good error messages |
| Markdown | `mdast-util-from-markdown@2`, `micromark-extension-gfm@3`, `mdast-util-gfm@3`, `mdast-util-to-string@4` | mdast with `position.start/end.offset`; GFM for tables/strikethrough/autolinks in custom sections |
| Preview DOM patching | `morphdom@2` (bundled into the iframe runtime) | Patches the preview in place and keeps scroll |
| Bundling of template assets + iframe runtime | `esbuild@0` (devDependency) | Minifies the Sketchbook classic scripts and our runtime into strings at build time |
| Tests | `vitest@3`, `@playwright/test@1`, `@axe-core/playwright@4` | Unit + e2e + a11y |
| Lint | `eslint@9`, `eslint-config-next` (matching major) | |
| App fonts | `next/font/google`: **Inter** (UI), **JetBrains Mono** (editor). Both OFL | |

Not used, on purpose: Tailwind (CSS Modules + one tokens file is enough), React for templates (templates are string functions shared by server and browser), a state library (React state + two small classes), Zod (inputs are tiny), Vercel KV/Blob (Supabase covers storage).

Env vars (Vercel + `.env.local`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` (e.g. `https://portfolio-maker.vercel.app`; used for canonical/OG URLs and absolutising `/samples/` paths). Add the third to `.env.example`.

---

## C. Architecture

### C.1 System overview

```mermaid
flowchart LR
  subgraph Browser["Browser (editor)"]
    CM[CodeMirror owner] -->|text, rev| P[parse()]
    P --> M[PortfolioDoc + SrcMap + warnings]
    M --> R[template.render()]
    R --> B[buildDocument mode=preview]
    B -->|srcdoc / pm:render| IF[(sandboxed preview iframe)]
    IF -->|pm:commit / pm:reveal| WB[writeback()] --> CM
    CM -->|autosave| SB[(Supabase: portfolios)]
    M -->|Download| DL[buildDocument mode=download -> Blob]
  end
  subgraph Vercel
    RH["app/[username]/route.ts"] -->|select| PP[(published_pages)]
    RH --> P2[parse + render + buildDocument mode=public] --> CDN[Vercel CDN s-maxage=5]
  end
  CM -->|rpc publish_portfolio| PP
  Visitor --> CDN
```

Everything under `src/core` and `src/templates` is **isomorphic** (no DOM, no Next imports), so the same code renders in the browser (preview, download) and on the server (public page).

### C.2 Repo layout (`c:\Users\risha\Desktop\portfolio\portfolio-maker\`)

```
app/
  layout.tsx                 # fonts, tokens, <html data-theme>
  globals.css                # app design tokens (H.6)
  page.tsx                   # landing (static; sample thumbnails pre-rendered at build)
  login/page.tsx  signup/page.tsx
  forgot-password/page.tsx  reset-password/page.tsx  auth/confirm/route.ts   # Should
  start/page.tsx             # template gallery (first run)
  editor/page.tsx            # main editor (client island)
  editor/source/page.tsx     # popped-out source window
  settings/page.tsx
  templates/[id]/route.ts    # full-size sample render (public, static-ish)
  [username]/route.ts        # PUBLIC PAGE (route handler, returns full HTML)
  robots.ts  sitemap.ts  not-found.tsx
proxy.ts                     # Supabase session refresh + route guards (middleware.ts on Next 15)
src/
  core/                      # isomorphic
    parse/  frontmatter.ts yaml.ts markdown.ts sections.ts entries.ts inline.ts images.ts index.ts
    model/  types.ts defaults.ts validate.ts warnings.ts
    writeback/ writeback.ts yamlScalar.ts mdEscape.ts
    render/ html.ts (esc, attr, tagged html``) mdast-html.ts document.ts csp.ts icons.ts urls.ts
    sample/ sample.md  sample.ts  sampleImages.ts
  templates/
    types.ts  index.ts (registry)
    minimal/   render.ts styles.css script.js
    bento/     render.ts styles.css script.js
    editorial/ render.ts styles.css print.ts
    sketchbook/ adapter.ts shell.ts baseline.ts src/(copied css/ + js/) preview-hook.js
    generated/  *.ts  (git-ignored; written by scripts/build-assets.mjs)
  editor/                    # browser only
    EditorApp.tsx Toolbar.tsx SourcePane.tsx PreviewPane.tsx WarningsPanel.tsx
    PublishDialog.tsx TemplateSwitcher.tsx StatusPill.tsx
    cm/ setup.ts lint.ts flash.ts keymap.ts
    doc/ owner.ts replica.ts revlog.ts bus.ts      # E
    save/ autosave.ts mirror.ts
    preview/ host.ts  runtime/runtime.ts edit.ts overlay.css  # runtime bundled into a string
    upload/ upload.ts imageMeta.ts
  lib/supabase/ browser.ts server.ts anon.ts database.types.ts
  ui/  Button Dialog Field Menu Toast Tabs Splitter Skeleton (CSS Modules)
public/samples/*.svg  public/samples/cv.pdf
scripts/build-assets.mjs     # predev/prebuild/pretest
supabase/migrations/0001_init.sql
tests/unit/*.test.ts  tests/e2e/*.spec.ts  tests/fixtures/*.md
```

`scripts/build-assets.mjs` (run by `predev`, `prebuild`, `pretest`) does this:
1. For each template, reads `styles.css` (+ `script.js`), minifies with esbuild and writes `src/templates/generated/<id>.ts` exporting `CSS` and `JS` strings.
2. Concatenates the Sketchbook's copied scripts **in the parent's `index.html` order** (content.js excluded) into one classic script, minifies it (`esbuild --minify --target=es2019`, script format, no bundling), and writes `SKETCHBOOK_JS` and `SKETCHBOOK_CSS` (its 6 CSS files in `index.html` order).
3. Bundles `src/editor/preview/runtime/runtime.ts` (+ morphdom) to an IIFE string `PREVIEW_RUNTIME_JS` and `PREVIEW_OVERLAY_CSS`.

### C.3 Pipeline

```
source (LF-normalised string, the CodeMirror doc)
  -> splitFrontMatter()       {fmText, fmFrom, fmTo, bodyFrom}      (only if line 1 is exactly '---')
  -> parseYaml(fmText)        yaml.parseDocument(+LineCounter); errors -> {yamlError:{line,col,message}}
  -> parseMarkdown(body)      fromMarkdown(body,{extensions:[gfm()],mdastExtensions:[gfmFromMarkdown()]})
                              all offsets += bodyFrom (absolute)
  -> buildModel()             sections (4.3), entries (4.4), facts, images, defaults (4.2), warnings
  -> PortfolioDoc  + SrcMap (array of editable/jumpable ranges, index = data-pm id)
  -> templates[doc.template].render(doc, ctx)  -> TemplateOutput
  -> buildDocument(out, ctx)  -> full HTML string
```

Rules:
- **Offsets are UTF-16 code units** of the LF-normalised string, the same unit as CodeMirror positions. The editor normalises CRLF on load and paste (CodeMirror does this by default), and the DB stores LF.
- **Never throw.** A parse failure in one section becomes a warning; a YAML error makes `parse()` return `{ok:false, yamlError}`, and the editor keeps the last good render (S-ED-6).
- `parse()` must take **≤ 30 ms** for the sample and ≤ 150 ms at 200 KB on a mid laptop (unit benchmark). If not, move it to a Web Worker (Could; same API).

### C.4 Document model (`src/core/model/types.ts`)

```ts
export type EditKind =
  | 'yaml'        // plain/quoted single-line YAML scalar in front matter
  | 'heading'     // ##/### heading text (excludes '#'s and a trailing {#id})
  | 'inline'      // plain paragraph / list item text (no inline markup inside)
  | 'meta'        // value of an entry metadata line or a 'Label: value' fact
  | 'jump';       // not editable in place: click moves the source cursor here

export interface Src { id: number }                  // index into SrcMap
export interface SrcEntry {
  id: number; from: number; to: number;              // exact value range in source
  kind: EditKind; path: string;                      // e.g. 'fm.name', 'projects[1].title', 'about.p[0]'
  raw: string;                                       // source slice at parse time (verification)
  value: string;                                     // the plain value the template displays
  tokens?: { word: boolean };                        // headline contains {word}
}
export interface Txt { text: string; src?: Src }     // a plain string with an optional source link

export interface Img { url: string; alt: string; title?: string; w?: number; h?: number;
  ratio: string; color: string; decorative: boolean; src?: Src }
export interface Link { label: Txt; url: string; src?: Src }
export type Block =
  | { t: 'p'; inline: InlineNode[]; plain: string; src?: Src }   // src.kind 'inline' if no markup, else 'jump'
  | { t: 'h'; depth: 4|5|6; text: Txt }
  | { t: 'img'; img: Img } | { t: 'gallery'; imgs: Img[]; cols: 2|3; src?: Src }
  | { t: 'quote'; inline: InlineNode[]; cite?: Txt; src?: Src }
  | { t: 'list'; ordered: boolean; title?: Txt; items: { inline: InlineNode[]; plain: string; src?: Src }[] }
  | { t: 'md'; html: string; src?: Src };                           // anything else, pre-rendered safe HTML
export type InlineNode = { t:'text'; v:string } | { t:'em'|'strong'|'del'; c:InlineNode[] }
  | { t:'code'; v:string } | { t:'link'; url:string; c:InlineNode[] } | { t:'br' } | { t:'img'; img: Img };

export interface Fact { label: Txt; value: Txt }
export interface Entry {
  kind: 'project'|'experience'|'education'; title: Txt; slug: string; range: { from:number; to:number };
  meta: Record<string, Txt>;        // known keys, lower-cased (year, role, client, discipline, dates, location, degree, score)
  tags: Txt[]; links: Link[]; cover?: Img; featured: boolean;
  dates?: { start?: string; end?: string; present: boolean; text: Txt };
  facts: Fact[]; summary?: Block & { t:'p' }; body: Block[]; highlights: Block[];
}
export interface Section { id: string; known: boolean; heading: Txt; range:{from:number;to:number};
  intro: Block[]; entries: Entry[]; blocks: Block[];
  facts?: Fact[]; skills?: { group?: Txt; items: Txt[] }[];
  contact?: { heading: Txt; text: Block[]; ps?: Block } }
export interface PortfolioDoc {
  template: TemplateId; fm: CoreFields;   // every scalar is a Txt; lists are Txt[]; links: Link[]
  options: { sketchbook: any; minimal: any; bento: any; editorial: any };  // validated, defaults applied
  intro: Block[]; sections: Section[]; byId: Record<string, Section>;
  warnings: Warning[]; srcmap: SrcEntry[]; fmRange: {from:number;to:number} | null;
}
export interface Warning { code: string; message: string; line: number; from?: number; to?: number; severity: 'warning'|'info' }
```

Defaults are applied in the model (e.g. `headline` missing gives `Hi, I'm Alex Morgan.`). A **defaulted or derived** `Txt` gets `src.kind = 'jump'`, pointing at the front-matter end (or at the section heading for section-derived values). So a click always lands somewhere sensible, and never "edits" text that isn't in the source.

Image metadata (`src/core/parse/images.ts`): `/_(\d{2,5})x(\d{2,5})_([0-9a-f]{6})\.(jpe?g|png|webp|gif)$/i` on the URL path gives w, h, color, and `ratio = w/h`. `/samples/*` use the `sampleImages.ts` map. Otherwise `ratio '4/3'` and the template's neutral tile colour.

URL safety (`src/core/render/urls.ts`): allow `http:`, `https:`, `mailto:`, `#…`, and `/…` app-relative paths (absolutised with `ctx.origin`). Anything else is dropped with a warning on its line. Raw HTML nodes in Markdown are rendered as **escaped text**.

### C.5 The renderer contract (`src/templates/types.ts`)

```ts
export type TemplateId = 'sketchbook' | 'minimal' | 'bento' | 'editorial';
export interface RenderContext {
  mode: 'preview' | 'public' | 'download' | 'thumbnail';
  origin: string;              // NEXT_PUBLIC_SITE_URL in public/download; location.origin in editor
  canonicalUrl?: string;       // public only: `${origin}/${username}`
  now: Date;                   // injected; renderers never call Date.now()
  updatedAt?: string;          // ISO; publish time (public) or last save (preview/download)
  editable: boolean;           // preview && click-to-edit on && not paused
}
export interface TemplateOutput {
  htmlAttrs: Record<string, string>;   // lang, data-theme ('light'|'dark'|absent=auto), class
  bodyAttrs: Record<string, string>;
  head: string;                        // template <link>s (Google Fonts), theme-color meta. NO <title>/OG (buildDocument does those)
  body: string;                        // markup; every string escaped via html`` helper
  css: string;                         // full template CSS (generated string) + per-doc CSS (e.g. @page size, accent var)
  js: string;                          // classic script, may be ''. Must be idempotent + morph-safe (below)
}
export interface Template {
  id: TemplateId; name: string; description: string; bestFor: string;
  previewStrategy: 'morph' | 'reload';  // sketchbook = 'reload'
  shows: Record<string, boolean>;       // scope 4.6 matrix -> "not shown" warnings after a switch
  printable: boolean;                   // editorial only
  render(doc: PortfolioDoc, ctx: RenderContext): TemplateOutput;
}
```

`buildDocument(doc, out, ctx)` (`src/core/render/document.ts`) is the **only** place that writes `<!doctype html>`:

```
<!doctype html><html {htmlAttrs}><head>
  <meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
  <title>{site.title}</title><meta name=description content="{site.description}">
  [public] <link rel=canonical href="{canonicalUrl}">
  <meta property=og:type content=website> og:title og:description og:image(absolute) og:url[public]
  <meta name=twitter:card content="summary_large_image">
  <link rel=icon href="{site.favicon | template default}">
  {out.head}
  <style>{out.css}</style>
  [preview] <style>{PREVIEW_OVERLAY_CSS}</style>
</head><body {bodyAttrs}>
  {out.body}
  [footer credit link unless footer.credit: no]  (inside out.body; templates place it)
  <script>{out.js}</script>                       (omitted if empty; omitted in thumbnail mode)
  [preview] <script>{PREVIEW_RUNTIME_JS}</script>
</body></html>
```

Mode differences (nothing else differs, which is what makes preview equal public, G5):

| | preview | public | download | thumbnail |
|---|---|---|---|---|
| `data-pm` attributes | yes | no | no | no |
| runtime + overlay CSS | yes | no | no | no |
| template JS | yes | yes | yes | **no** (static, `inert`) |
| canonical / og:url | no | yes | no | no |
| URLs | absolute | absolute | absolute | absolute |
| CSP | iframe sandbox | response header (G.3) | none (file) | iframe sandbox without scripts |

**Template JS rules** (so morphing works): (1) wrap in an IIFE and use event delegation on `document`; (2) expose `window.__pmInit()`, which is idempotent and called on load and again by the runtime after each morph (re-scan observers, dialogs); (3) no `document.write`, no network calls, no storage except `try`-wrapped `localStorage` for the visitor's theme toggle; (4) the hash router handles `#/work/<slug>` by opening the case-study `<dialog>`.

**Escaping:** templates build markup only with the tagged template `html\`...\``, which escapes every interpolated value unless it is a `Safe` value returned by `html` itself or by `mdast-html.ts`. JSON embedded in `<script>` (Sketchbook CONTENT) is serialised with `JSON.stringify(x).replace(/</g,'\\u003c').replace(/\u2028|\u2029/g, …)`.

### C.6 Where each consumer gets its HTML

| Consumer | Where it runs | How |
|---|---|---|
| Live preview | Editor browser | `buildDocument(mode:'preview')`: first load via `iframe.srcdoc`; later changes via `postMessage({type:'pm:render'})` + morphdom (`morph` templates) or double-buffered `srcdoc` swap (Sketchbook) |
| Public page `/<username>` | Vercel Function | `app/[username]/route.ts`: select snapshot, parse, render, `buildDocument(mode:'public')`, `Response` with headers (G) |
| HTML download | Editor browser | `buildDocument(mode:'download')` of the **current draft**, then `Blob` and `<a download>`. No server round trip |
| Gallery thumbnails, landing, `/templates/<id>` | Build time (server component / route) | Sample doc rendered once (`mode:'thumbnail'`) and embedded as `srcdoc` in `<iframe sandbox inert aria-hidden tabindex=-1 loading=lazy>` scaled with `transform: scale(.25)` inside a fixed-ratio box (no CLS). `/templates/<id>` serves `mode:'public'`-like full HTML of the sample (no canonical) |

### C.7 Sketchbook in the contract

- **Copy, don't move**: `css/*.css` and `js/**/*.js` go into `src/templates/sketchbook/src/` unchanged, except (a) a hook in `js/lib/dom.js` (D.6) and (b) `app.js` reading `window.__PM_PREVIEW` (route to restore, `skipIntro`). Record both diffs in a header comment.
- `render()` returns:
  - `head`: the 4 Google Fonts (Caveat, Courier Prime, Instrument Serif, Inter) + the parent's theme-before-paint inline `<script>`. It must run before first paint, so it stays in `head` (not in `out.js`); `csp()` hashes it like every other inline script.
  - `body`: `shell.ts`, the parent `index.html` body markup ported to a string function. The static closed cover gets the real cover title/colours from the doc (correct first paint). Then `<div id="pm-ssr">{baseline}</div>`, then `<script>window.CONTENT = {adapter JSON}</script>`.
  - `css`: `SKETCHBOOK_CSS` + `.js #pm-ssr{display:none}` + `#pm-ssr` plain styles (readable without JS: system serif, 65ch column).
  - `js`: `SKETCHBOOK_JS`. The parent's `app.js` boots on `DOMContentLoaded`; inline scripts at the end of `body` run before that, so order is preserved.
- **Baseline (`baseline.ts`)**: semantic HTML of h1 headline, intro, About, Projects (title, year, role, summary, cover `<img>` with alt), Experience, Skills, Contact (email, links). This is what crawlers without JS and the no-JS visitor see, and what `<noscript>`-only readers get.
- **Images in the book** come from `CONTENT` (absolute URLs, `aspectRatio` + `color` from C.4).
- `previewStrategy: 'reload'` (D.4).

---

## D. Two-way sync (click-to-edit)

### D.1 Source links in the preview

- In `mode:'preview'` the template helper `pm(txt)` returns ` data-pm="17"` for a `Txt` whose `src` exists (empty string in other modes). Templates put it on the **innermost element whose entire text content is that value** (e.g. `<h3 class="title"${pm(e.title)}>${e.title.text}</h3>`, never on a wrapper that also holds a date).
- The `<body>` gets `data-pm-rev="<rev>"`: the owner revision the render came from.
- The host keeps the `SrcMap` for the last **8 renders**, keyed by rev. `data-pm` is just an index. No offsets or raw text go into the DOM.
- Block-level fallbacks: every section wrapper gets `data-pm-block="<id>"` (kind `jump`, range = section heading), every entry wrapper likewise. A click on content with no `data-pm` of its own jumps to the closest block. **Every visible element routes to source** (S-ED-3 AC5).

### D.2 What the preview runtime does (`src/editor/preview/runtime`)

| Event | Behaviour |
|---|---|
| hover over `[data-pm]` (edit mode on) | Overlay CSS: `outline: 1.5px dashed var(--pm-accent); outline-offset: 3px; cursor: text` (kind ≠ jump) or `cursor: pointer` + tooltip "Show in source" (jump). Respect `forced-colors` (use `Highlight`) |
| click on editable `[data-pm]` | `preventDefault` + `stopPropagation` in **capture** phase (template links/turns don't fire). Set `contenteditable="plaintext-only"` (fallback `true` + paste handler that inserts `text/plain`). Place caret at the click point (`caretPositionFromPoint`/`caretRangeFromPoint`). Store `original = serialize(el)`. Add `.pm-editing` (solid outline). `post('pm:begin', {id})` |
| click on `jump` (or an element without `data-pm` inside a `data-pm-block`) | `post('pm:reveal', {id, rev})` |
| Enter | Commit (`'inline'` kind and Shift+Enter: see D.3) |
| Esc | Restore `original`, exit, `post('pm:cancel')` |
| blur | Commit if `serialize(el) !== original`, else exit |
| paste | Plain text only; strip newlines for every kind except `inline` (newlines become paragraph splits there) |
| typing | **Nothing is sent per keystroke** (decided; scope S-ED-3 updated). Text in the element only |
| `pm:render` arrives while editing | Queued. Applied right after commit/cancel |
| `pm:render` otherwise | `morphdom(document.body, newBody, {childrenOnly:true, onBeforeElUpdated:(a,b)=>!a.isEqualNode(b)})`, then `window.__pmInit?.()`. Scroll is untouched because the document isn't replaced. If `htmlAttrs` changed (theme, lang), set them directly |
| `pm:mode {edit, paused}` | Toggles `html.pm-edit` / `html.pm-paused` (paused: no outlines, click shows tooltip "Preview paused: fix the YAML error first") |
| `pm:flash {id}` | Brief background pulse on the element (after a source-side change, optional) |
| `pm:print` | `window.print()` (Editorial "Download PDF") |
| links | Internal `#…` links work in-page; external links get `target=_blank rel=noopener` in preview via a capture-phase click handler (`window.open`; sandbox has `allow-popups allow-popups-to-escape-sandbox`). `mailto:` is blocked in preview with a toast |
| scroll | Throttled `post('pm:scroll', {y})` (host stores it for the next srcdoc reload) |

`serialize(el)`: concatenate text nodes; a `[data-pm-token="word"]` chip serialises to `{word}`; `<br>` and block breaks inside `plaintext-only` serialise to `\n`. Then trim trailing whitespace and replace NBSP with a space.

Iframe element: `<iframe title="Portfolio preview" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals">`. **No `allow-same-origin`**: opaque origin, so template code can't read the app's cookies or localStorage (DoD security). Host to frame: `postMessage(msg, '*')`. Frame to host: the host accepts only `event.source === iframe.contentWindow` and `msg.type` starting with `pm:`.

### D.3 Commit becomes a CodeMirror transaction

Flow:

```
frame: pm:commit {id, rev, value}
host : e = srcmaps[rev][id]          (gone -> reject 'stale')
       base = texts[rev]             (host keeps the text for each of the last 8 revs)
       r = writeback(base, e, value)  -> {from, to, insert, expected} | {error}
       owner.applyCommit({baseRev: rev, from, to, expected, insert, origin:'preview', editId})
owner: (from', to') = revlog.map(baseRev, from, to)   (assoc: from +1, to -1)
       if from' == null || doc.sliceString(from', to') !== expected -> reject 'changed'
       dispatch({changes:{from:from', to:to', insert}, userEvent:'input.preview',
                 annotations: Transaction.addToHistory.of(true), scrollIntoView:true,
                 effects: flashRange.of({from: from', to: from'+insert.length})})
       -> one undo step (isolateHistory 'full' annotation so it never merges with typing)
```

`writeback(base, e, value)` (pure, unit-tested; `src/core/writeback/writeback.ts`):

1. `value === e.value`: no-op.
2. Per kind:
   - **`yaml`** (single-line plain, single- or double-quoted scalar, block scalars excluded because they are `jump`):
     candidates in order: (a) same style as original (plain stays plain, `'…'` doubles `'`, `"…"` escapes `\` and `"`), (b) double-quoted JSON-style (`JSON.stringify(value)`). Accept the first candidate where **re-parsing the whole front matter with the candidate spliced in** gives no errors and `String(doc.getIn(path)) === value`. Context is handled automatically, including flow sequences like `rotating_words: [a, b]` where `,` forces quotes. Values like `007`, `yes`, `null`, `1e3` and values containing `: `, ` #`, a leading `-`, `[`, `{`, `&`, `*`, `!`, `|`, `>`, `'`, `"`, `%` or `@` all fall to (b) through the check.
   - **`heading`**: single line. **Implementation note (Ritu Raj, M2):** the parser reads heading text as **raw source** (not Markdown-decoded), so write-back inserts the value **verbatim** — Markdown-escaping would break the round-trip (e.g. `a_b_c` would come back as `a\_b\_c`). A value containing a newline is refused (`unsafe`); everything else is written as typed and then verified by re-parse. The range still excludes the `#`s and a trailing ` {#id}`; a value that re-parses to a different heading text (e.g. one ending in `{#id}`) fails verification and falls back to jump-to-source.
   - **`inline`** (plain paragraph or list item): split `value` on `\n` into paragraphs (each Shift+Enter makes a new paragraph, so the insert joins with `\n\n`; for a list item, a newline becomes a new `- ` item at the same indent). In each paragraph, escape the inline set above. At the **start of the paragraph** also escape `#`, `>`, `-`/`+`/`*` followed by a space, `\d+[.)]` followed by a space, a 4+ space indent (trimmed), and a line made only of `=`/`-` (setext).
   - **`meta`**: single line, written raw (metadata values are read as raw text, not Markdown). Empty value means **delete the whole line** (including its `\n`). A value that would start with whitespace is trimmed.
3. **Verify**: parse the result (`parse(spliced)`) and check `srcmap entry at the same path` now has `value === newValue` and the section/entry count is unchanged (plus N-1 paragraphs for a split). If verification fails: `{error:'unsafe'}`, the host sends `pm:reveal` instead, and the toast says "Couldn't write that safely; edit it in the source."
4. Return `{from: e.from, to: e.to, insert, expected: e.raw}`.

### D.4 Re-render without losing caret or scroll

| Trigger | Debounce | Strategy |
|---|---|---|
| Source typing (owner) | render **150 ms** after the last change (trailing); owner broadcasts text at most every 100 ms | `morph` templates: `pm:render` + morphdom (scroll and focus kept, the element being edited protected). Sketchbook: below |
| Template switch, `theme.mode` change, first load | none | full `srcdoc` (scroll restored from the last `pm:scroll` once, for same-template reloads) |
| YAML error | n/a | no render; `pm:mode {paused:true}`; banner "Preview paused: line 7, unclosed quote" in the preview pane header; lint diagnostic in CodeMirror |

**Sketchbook (reload, double-buffered):** debounce **500 ms**. The host keeps two iframes stacked. It builds the new document with `window.__PM_PREVIEW = {route: <current hash from pm:scroll/pm:route>, skipIntro: true}`, sets the hidden iframe's `srcdoc`, waits for `pm:ready` (sent by the runtime after the book's `folio:ready`/first `folio:turn`, timeout 3 s), then swaps visibility (opacity cross-fade 120 ms; instant under reduced motion) and discards the old one. The current spread is kept (S-ED-2 AC1, ≤ 800 ms).

The CodeMirror caret is never touched by renders. Preview-origin commits move the selection to the end of the inserted text **only if** the editor isn't focused (the user is in the preview); otherwise they keep the selection mapped.

### D.5 Stale range detection (summary)
- The render's `rev` plus `SrcEntry.raw` (`expected`) are sent with every commit.
- The owner maps `from/to` through `revlog` (ring buffer of the last 200 `ChangeSet`s keyed by rev; `ChangeSet.mapPos`).
- **Reject** if: the rev is older than the log, mapping deletes the range, or the current slice ≠ `expected`. On reject: toast "The source changed while you were editing; nothing was overwritten" with an action **Copy my text** (puts the rejected value on the clipboard), plus `pm:reveal` of the mapped position.

### D.6 Sketchbook specifics (inside the book)

**Tagging hook** (only active when `window.__PM_SRC` exists, i.e. preview):
```js
// copied dom.js, inside h() after `if (k === 'text') { el.textContent = v; ... }`
if (window.__PM_SRC) window.__PM_SRC.tag(el, v);
// and in richText() for each text part
```
`__PM_SRC` is defined by an inline script emitted **before** the bundle in preview mode. It holds `Map<string value, id[]>` built from `doc.srcmap` (kinds ≠ jump, values ≥ 2 chars). `tag(el, v)`: no match, nothing; one id, `data-pm=id`; several ids, `data-pm-cands="3,9,14"`.

**Disambiguation at click time**: the runtime reads `Folio.book.pages()` once after boot and stamps each page element with `data-pm-block` from the adapter's page map (`'work-<slug>'` to entry range, `'about'`, `'experience'`, `'contact'`, `'hello'` to section/front-matter ranges). For `data-pm-cands`, it picks the candidate whose range lies inside the page's block range. Exactly one gives an edit; otherwise it jumps to the first.

**Book interaction rules in preview**: in edit mode, a click on a tagged element edits (capture phase stops the book's click-to-turn). Drag/swipe on untagged areas still turns. Edit mode is disabled while `.is-turning`. Preview toolbar toggle **Edit / Interact** (Alt+E) for when you just want to flip pages. After a commit, the reload keeps the spread.

### D.7 Editable matrix per template (v1)

E = edit in place, J = jump to source, chip = `{word}` atomic chip.

| Content | Minimal | Bento | Editorial | Sketchbook |
|---|---|---|---|---|
| name, role, eyebrow, location, pronouns, availability | E | E | E | E where shown verbatim (cover title, hello page), else J |
| headline | E (chip) | E (chip) | E (chip) | J (rotating word animates) |
| email / phone / website | E (link text shows the raw value) | E | E | J |
| links (social) | J | J | J | J |
| intro / about / now paragraphs | E if plain, else J | same | same | same (exact-match) |
| section headings | E | E (card titles) | E (labels; CSS uppercase is fine) | E (page titles) |
| entry title (`###`) | E | E | E | E (spread title) |
| metadata values (year, role, client, dates, location, degree, discipline) | E | E | E | E where verbatim (stamps with formatted dates: J) |
| tags (list) | J | J | J | J |
| facts `Label: value` | E (value), J (label) | same | n/a | E (sticky note when verbatim) |
| summary | E if plain | E if plain | E if plain | E if plain |
| case-study body (dialog/insert) | E for plain paragraphs/list items, J otherwise | same | n/a | same (inside the insert) |
| images, covers, galleries | J (S-ED-3 AC7) | J | J | J |
| skills items | E per item (each item has its own range in the bullet) | E | E | J (stickers) |
| contact heading, text, P.S. | E | E | n/a | E (letter) / J (postcard) |
| defaults/derived text (`Hi, I'm…`, `(c) 2026 …`, "Present", nav labels) | J | J | J | J |
| template option values (`sketchbook.*` etc.) | n/a | n/a | n/a | J (cover subtitle E if verbatim) |

---

## E. Pop-out editor window

### E.1 Roles
- **Owner**: the window with the live CodeMirror `EditorView`. It applies all changes, keeps the undo history, runs autosave, keeps the localStorage mirror, assigns `rev`, and broadcasts text.
- **Replica**: the other window (the main window while popped). It renders the preview from the received text and sends commit and reveal intents.
- Docked mode uses the same `DocOwner`/`DocReplica` classes over an in-memory bus, so there is **one code path**.

### E.2 Channel and envelope
`new BroadcastChannel('pm:editor:' + portfolioId)`; every message:
```ts
{ v: 1, type: string, from: windowId /* crypto.randomUUID() per page load */, epoch: number, seq: number, ...payload }
```
`seq` increments per sender. Receivers drop messages with `seq ≤ last seq seen from that sender`. `epoch` = ownership generation; messages from an owner whose `epoch` < the current one are ignored.

| type | from to | payload | meaning |
|---|---|---|---|
| `hello` | any to all | `{role:'main'|'source'}` | I just loaded |
| `owner-here` | owner to all | `{rev, text, saveStatus}` | reply to `hello`: I own the doc |
| `handoff` | main to source | `{state: EditorState.toJSON({history: historyField}), rev, epoch: n+1, version}` | you are now the owner |
| `handoff-ack` | source to main | `{epoch}` | took ownership; main destroys its view, enters popped mode |
| `doc` | owner to all | `{rev, text}` (throttled 100 ms, leading + trailing) | latest text |
| `status` | owner to all | `{save:'saving'|'saved'|'offline'|'conflict'|'error', at, published:'yes'|'changes'|'no'}` | toolbar mirrors |
| `commit` | replica to owner | `{editId, baseRev, from, to, expected, insert}` | apply a click-to-edit commit |
| `commit-result` | owner to replica | `{editId, ok, reason?, rev}` | |
| `reveal` | replica to owner | `{baseRev, from, to}` | select and flash the range, focus the editor |
| `cursor` | owner to replica | `{pos}` | (Should #4) preview follows cursor |
| `dock` | source to main | `{state JSON, rev, epoch: n+1}` | I'm closing; you own it again |
| `claim` | main to source | `{epoch: n+1}` | main took ownership (after a reload with no reply) |
| `ping` / `pong` | both | `{}` | heartbeat every 2 s |
| `bye` | any | `{}` | sent on `pagehide` |

### E.3 Sequences

**Pop out**:
```
user clicks Pop out (Alt+Shift+P)
main: w = window.open('/editor/source','pm-source','popup,width=760,height=940')   // synchronous in the click handler
      w == null  -> toast "Your browser blocked the pop-out. Allow pop-ups for this site (icon in the address bar), then try again." stay docked
      already open (named target) -> w.focus(), done (AC6)
source loads: post hello{role:'source'}
main (owner): flush pending text, post handoff{state, rev, epoch+1}
source: EditorState.fromJSON(state, config, {history: historyField}); new EditorView; post handoff-ack
main: destroy its EditorView, layout = preview full width + "Dock editor" button; becomes replica
```
**Dock** (button in either window, or the pop-out closes): source posts `dock{state}` and, if triggered by the button, `window.close()`. Main rebuilds the view from the state (history kept), becomes owner, flushes autosave. Cursor and selection come with the state (AC3).

**Pop-out closed without `dock`** (crash, OS kill): main polls `w.closed` every 1 s (and heartbeat: 3 missed pings). Main reads `localStorage['pm:draft:'+uid]` (the owner mirrors every change within 300 ms), takes ownership with that text (history lost; toast "Editor window closed unexpectedly; your text is safe"), and saves.

**Main closed or reloaded while popped**: main posts `bye` on `pagehide`. The source shows a banner "Main window closed. **Reopen preview**" (button `window.open('/editor')`). Source keeps owning and saving (AC4). The reloaded main posts `hello{role:'main'}` and waits **400 ms**: `owner-here` gives popped mode (replica). No reply: main loads from server + mirror, becomes owner, posts `claim`. A late source receiving `claim` sends `dock{state}` (main adopts it if `rev`/text is newer than what it loaded) and shows "The main window took over. **Pop out again** / Close".

**Conflict rule**: exactly one owner per epoch. The owner is authoritative; replica intents are validated (D.5). If two owners ever exist (both think `epoch` n), the one that receives the other's `doc` with a **higher epoch** yields; on equal epochs the `role:'main'` window wins and the other docks its state. The DB `version` check (E.6) is the last line of defence.

### E.4 Pop-out window UI (`/editor/source`)
Toolbar (40 px): app mark, doc name (`name` from FM), save status, warnings count, `Image`, `Dock editor`, `Show preview` (focuses main). Body: CodeMirror full height + warnings panel. Title: `Source: <name> · Portfolio Maker`. Under 768 px wide, the pop-out is just the same layout.

### E.5 Autosave + mirror (owner only)
- Mirror: `localStorage['pm:draft:<uid>'] = JSON {text, rev, baseVersion, at}` 300 ms after each change.
- Save: 1.5 s after the last change, on `blur` and on `visibilitychange:hidden`/`pagehide` (best effort). At most one request in flight; later edits set a dirty flag.
- Call: `supabase.from('portfolios').update({source, template}).eq('id', id).eq('version', baseVersion).select('version, updated_at').single()`. 0 rows (PGRST116) means **conflict**.
- Refuse > 200 KB (UTF-8 bytes) with a status "Too large to save (212 KB of 200 KB)".
- 401/session expired: pause saving, show the sign-in dialog, retry after sign-in (S-ST-1 AC5).
- Offline (`fetch` TypeError / `navigator.onLine === false`): status "Offline; changes kept on this device"; retry with backoff 2, 4, 8 … 30 s and on `online`.
- `beforeunload` warning while dirty or failed.
- On load: if the mirror exists, `mirror.text !== server.source` and `mirror.at > server.updated_at`, restore it into the editor and save (S-ED-5 AC2). If `mirror.baseVersion !== server.version`, it's a conflict (E.6).
- Sign-out clears `pm:draft:<uid>`.

### E.6 Two tabs (now Must)
On a conflict: a banner "This portfolio was changed in another tab or window." with **Load latest** (replace the editor text with the server text as one undoable change, so Ctrl+Z brings mine back) or **Keep mine** (re-read the version, save with it). BroadcastChannel also lets a second `/editor` tab notice `owner-here` from a different main and show the same banner proactively.

---

## F. Data model and migration

### F.1 Shape

```
auth.users 1---1 portfolios (draft, owner-only)  1---0..1 published_pages (public-read snapshot)
                    |                                    username FK ON UPDATE CASCADE
storage.objects (bucket portfolio-images, folder = auth.uid())
```

Drafts are **never** publicly readable: `portfolios` has owner-only policies and no anon grants. `published_pages` holds only snapshot columns, granted column by column (no owner id).

### F.2 `supabase/migrations/0001_init.sql` (apply via the Supabase MCP `apply_migration` with name `0001_init`, then save this exact text to the file)

```sql
-- 0001_init.sql  Portfolio Maker v1
-- Project ref: erjaapjvrwvwkyjoyimt. No service-role usage anywhere; all writes go through RLS or SECURITY DEFINER RPCs.

-------------------------------------------------------------------------------
-- 1. Username rules
-------------------------------------------------------------------------------
create or replace function public.is_reserved_username(u text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select u = any (array[
    'login','logout','signin','sign-in','signup','sign-up','register','auth','callback','verify',
    'reset','reset-password','forgot-password','account','settings','profile','dashboard','editor',
    'edit','start','new','preview','publish','templates','template','samples','api','admin',
    'administrator','root','system','app','www','mail','email','support','help','docs','about',
    'terms','privacy','legal','contact','pricing','blog','status','health','download','export',
    'static','assets','public','images','img','fonts','css','js','cdn','_next','_vercel','vercel',
    'supabase','null','undefined','me','user','users','u','p','portfolio','portfolios','robots',
    'sitemap','favicon'
  ]::text[]);
$$;

create or replace function public.is_valid_username(u text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select u ~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' and position('--' in u) = 0;
$$;

-------------------------------------------------------------------------------
-- 2. Drafts: portfolios (one per user, owner-only)
-------------------------------------------------------------------------------
create table public.portfolios (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null unique default auth.uid()
                      references auth.users (id) on delete cascade,
  username          text unique,
  source            text not null default '',
  template          text not null default 'minimal',
  version           integer not null default 1,
  published_version integer,
  published_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint portfolios_username_valid    check (username is null or public.is_valid_username(username)),
  constraint portfolios_username_reserved check (username is null or not public.is_reserved_username(username)),
  constraint portfolios_template_valid    check (template in ('sketchbook','minimal','bento','editorial')),
  constraint portfolios_source_size       check (octet_length(source) <= 262144)
);
comment on table public.portfolios is 'Draft portfolio source. Owner-only. Never publicly readable.';

create or replace function public.portfolios_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.id         := old.id;
  new.owner_id   := old.owner_id;
  new.created_at := old.created_at;
  new.updated_at := now();
  if new.source is distinct from old.source then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end;
$$;

create trigger portfolios_before_update
  before update on public.portfolios
  for each row execute function public.portfolios_before_update();

alter table public.portfolios enable row level security;

revoke all on table public.portfolios from anon, authenticated;
grant select, delete                  on table public.portfolios to authenticated;
grant insert (source, template)       on table public.portfolios to authenticated;
grant update (source, template, username) on table public.portfolios to authenticated;

create policy "portfolios: owner can select" on public.portfolios
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "portfolios: owner can insert" on public.portfolios
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "portfolios: owner can update" on public.portfolios
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "portfolios: owner can delete" on public.portfolios
  for delete to authenticated using ((select auth.uid()) = owner_id);

-------------------------------------------------------------------------------
-- 3. Published snapshots (public read, written only by RPCs)
-------------------------------------------------------------------------------
create table public.published_pages (
  portfolio_id uuid primary key references public.portfolios (id) on delete cascade,
  username     text not null unique
                 references public.portfolios (username) on update cascade,
  source       text not null,
  template     text not null,
  published_at timestamptz not null default now(),
  constraint published_pages_source_size check (octet_length(source) <= 262144)
);
comment on table public.published_pages is 'Public snapshot of a published portfolio. Written only by publish_portfolio()/unpublish_portfolio().';

alter table public.published_pages enable row level security;

revoke all on table public.published_pages from anon, authenticated;
grant select (username, source, template, published_at) on table public.published_pages to anon, authenticated;

create policy "published_pages: anyone can read" on public.published_pages
  for select to anon, authenticated using (true);
-- no insert/update/delete policies: only SECURITY DEFINER functions below can write.

-------------------------------------------------------------------------------
-- 4. RPCs
-------------------------------------------------------------------------------
create or replace function public.username_status(candidate text)
returns text            -- 'ok' | 'invalid' | 'reserved' | 'taken'
language sql stable
security definer
set search_path = ''
as $$
  select case
    when candidate is null or not public.is_valid_username(candidate) then 'invalid'
    when public.is_reserved_username(candidate) then 'reserved'
    when exists (select 1 from public.portfolios p
                 where p.username = candidate and p.owner_id <> (select auth.uid())) then 'taken'
    else 'ok'
  end;
$$;

create or replace function public.publish_portfolio()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.portfolios%rowtype;
  ts timestamptz := now();
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into p from public.portfolios where owner_id = (select auth.uid()) for update;
  if not found then
    raise exception 'no portfolio' using errcode = 'P0002';
  end if;
  if p.username is null then
    raise exception 'username required' using errcode = 'P0001', hint = 'choose_username';
  end if;

  insert into public.published_pages (portfolio_id, username, source, template, published_at)
  values (p.id, p.username, p.source, p.template, ts)
  on conflict (portfolio_id) do update
    set username = excluded.username, source = excluded.source,
        template = excluded.template, published_at = excluded.published_at;

  update public.portfolios
     set published_version = p.version, published_at = ts
   where id = p.id;

  return jsonb_build_object('username', p.username, 'published_at', ts, 'published_version', p.version);
end;
$$;

create or replace function public.unpublish_portfolio()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.published_pages pp
   using public.portfolios p
   where pp.portfolio_id = p.id and p.owner_id = (select auth.uid());
  update public.portfolios
     set published_version = null, published_at = null
   where owner_id = (select auth.uid());
end;
$$;

-- Should (S-AU-4). Client deletes its Storage files first (Storage API), then calls this.
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = (select auth.uid());   -- cascades to portfolios -> published_pages
end;
$$;

revoke execute on function public.username_status(text)   from public, anon;
revoke execute on function public.publish_portfolio()     from public, anon;
revoke execute on function public.unpublish_portfolio()   from public, anon;
revoke execute on function public.delete_account()        from public, anon;
grant  execute on function public.username_status(text)   to authenticated;
grant  execute on function public.publish_portfolio()     to authenticated;
grant  execute on function public.unpublish_portfolio()   to authenticated;
grant  execute on function public.delete_account()        to authenticated;

-------------------------------------------------------------------------------
-- 5. Storage: bucket + owner-folder policies + quota
-------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-images', 'portfolio-images', true, 5242880,
        array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.storage_bytes_used()
returns bigint
language sql stable
security definer
set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)
    from storage.objects o
   where o.bucket_id = 'portfolio-images'
     and o.owner_id = (select auth.uid())::text;
$$;

create or replace function public.storage_quota_ok()
returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select public.storage_bytes_used() < 26214400;   -- 25 MB; may overshoot by at most one file (<= 5 MB)
$$;

revoke execute on function public.storage_bytes_used() from public, anon;
revoke execute on function public.storage_quota_ok()   from public, anon;
grant  execute on function public.storage_bytes_used() to authenticated;
grant  execute on function public.storage_quota_ok()   to authenticated;

-- Public bucket: files are readable by URL without a select policy.
-- The select policy below only allows owners to LIST their own folder (settings / delete account).
create policy "portfolio-images: owner can list" on storage.objects
  for select to authenticated
  using (bucket_id = 'portfolio-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "portfolio-images: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and lower(storage.extension(name)) in ('jpg','jpeg','png','webp','gif')
              and public.storage_quota_ok());

create policy "portfolio-images: owner can update" on storage.objects
  for update to authenticated
  using (bucket_id = 'portfolio-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'portfolio-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "portfolio-images: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
```

Post-apply checks (Ritu Raj, via MCP `execute_sql` / `get_advisors`):
1. `get_advisors(security)`: no errors. **Observed after applying 0001 (2026-12-31):** performance clean; security = 6 `authenticated_security_definer_function_executable` WARN. Migration `0002_private_helpers.sql` moves `storage_bytes_used`/`storage_quota_ok` into a non-exposed `private` schema (clearing 2 of them). The remaining 4 — `username_status`, `publish_portfolio`, `unpublish_portfolio`, `delete_account` — are the app's intended RPC surface (called with the publishable key from the browser) and are **accepted by design**: each checks `auth.uid()` and only ever touches the caller's own rows. `delete_account` (Should) touches `auth.users`; keep it only if the platform allows, else move S-AU-4 to Later.
2. RLS test script `tests/rls.sql` (run as two test users via `set local role authenticated; set local request.jwt.claims = '{"sub":"<A>"}'`): B can't select, update or delete A's portfolio; anon `select * from portfolios` gives a permission error; anon can select from `published_pages` only the 4 columns; `insert into published_pages` as authenticated fails.
3. Rename while published: `update portfolios set username='new'` as owner moves `published_pages.username` (the FK cascade runs as the table owner). Setting `username = null` while published **fails** with a not-null violation; the UI blocks it first ("Unpublish before removing your username").
4. If `delete_account()` fails with permission denied on `auth.users` (platform restriction), mark S-AU-4 as Later. No service key workaround.
5. Generate types: MCP `generate_typescript_types` into `src/lib/supabase/database.types.ts`.

### F.3 Client access patterns

| Action | Call |
|---|---|
| Load editor | `from('portfolios').select('id,source,template,username,version,published_version,published_at,updated_at').maybeSingle()` (no row means redirect to `/start`) |
| Create from gallery | `insert({source: SAMPLE, template}).select().single()`. On a unique violation (double click or second tab), redirect to `/editor` |
| Save | E.5 |
| Username check (debounced 300 ms) | `rpc('username_status', {candidate})` |
| Set username | `update({username}).eq('id', id)`; unique violation means "Already taken" |
| Publish / unpublish | `rpc('publish_portfolio')` / `rpc('unpublish_portfolio')` |
| Upload | `storage.from('portfolio-images').upload(`${uid}/${id}_${w}x${h}_${hex}.${ext}`, file, {contentType, upsert:false, cacheControl:'31536000'})`, then `getPublicUrl` |
| Public page | anon client (no cookies): `from('published_pages').select('source,template,published_at').eq('username', u).maybeSingle()` |

---

## G. Publish, public page, download

### G.1 Publish flow
```
[Publish] -> if YAML invalid: disabled (tooltip "Fix the YAML error on line N first")
          -> if no username: Publish dialog step 1 "Choose your address"
                portfolio-maker.vercel.app/[alex-morgan____]   live status: checking / ok / "'admin' is reserved" / "Already taken" / format hint
                prefilled: slugify(name) (valid + status ok, else +"-1".."-9")
          -> flush autosave (await save; the snapshot must equal what the user sees)
          -> rpc publish_portfolio
          -> success state: "Published. It can take up to 10 seconds to update."  [link] [Copy link] [Open]
Toolbar badge: Not published | Published | Unpublished changes (version != published_version)
Publish menu: Publish changes · Copy link · Open page · Unpublish… (confirm dialog: "Your page will show 'not found' within 10 seconds. Your draft is kept.")
Settings > Username: change (warning if published: "Your old link will stop working right away. No redirect.")
```

### G.2 Public route `app/[username]/route.ts`
```ts
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!isValidUsername(username) || isReservedUsername(username)) return notFoundResponse();   // no DB call
  const { data, error } = await anonClient().from('published_pages')
    .select('source,template,published_at').eq('username', username).maybeSingle();
  if (error) return errorResponse();             // 503, Cache-Control: no-store, friendly "Try again"
  if (!data) return notFoundResponse();          // 404 page, Cache-Control: public, s-maxage=5
  const doc = parse(data.source);                // invalid YAML (shouldn't happen): render with defaults
  const ctx = { mode: 'public', origin: SITE_URL, canonicalUrl: `${SITE_URL}/${username}`, now: new Date(), updatedAt: data.published_at, editable: false };
  const out = templates[doc.template].render(doc, ctx);
  const html = buildDocument(doc, out, ctx);
  return new Response(html, { status: 200, headers: {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'public, max-age=0, s-maxage=5, stale-while-revalidate=5',
    'content-security-policy': csp(html),        // G.3
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
  }});
}
```
- Static routes (`/editor`, `/login` …) win over `[username]` in Next routing; the reserved list keeps future routes safe.
- **404 page** is a small self-contained HTML (app tokens): "Nothing here yet. This page isn't published, or the address is wrong." with a link "Make your own portfolio" to `/`. Real 404 status.
- `#/work/<slug>` deep links are hash-only, so they're handled client-side (S-PB-3 AC3).

### G.3 Security headers for public pages
`csp(html)` computes `sha256` of every inline `<script>` body:
```
default-src 'none'; script-src 'sha256-…' 'sha256-…'; style-src 'unsafe-inline' https://fonts.googleapis.com;
font-src https://fonts.gstatic.com; img-src https: data:; connect-src 'none'; frame-ancestors 'self';
base-uri 'none'; form-action 'none'; object-src 'none'
```
Content is already escaped; this is defence in depth, so an escaping bug can't run script on the app origin (where the Supabase session cookie lives). `frame-ancestors 'self'` allows our own gallery/preview framing only.

### G.4 robots + sitemap (Could, cheap)
`app/robots.ts`: allow `/`, disallow `/editor`, `/start`, `/settings`, `/api`, `/login`, `/signup`. `app/sitemap.ts`: `/` + every `published_pages.username` (anon select; `revalidate = 3600`).

### G.5 HTML download
Menu, **Download HTML**: owner/replica holds the current doc, then `buildDocument(mode:'download', origin: NEXT_PUBLIC_SITE_URL)`, then `new Blob([html], {type:'text/html'})` and an `<a download="${username || slugify(name)}-portfolio.html">` click. One file, CSS/JS inlined, images and `/samples/` absolute, fonts from Google (system fallbacks offline), no runtime, no `data-pm`, no keys/ids (a unit test greps the output for `sb_`, `supabase.co/auth`, the user id and `data-pm`). Sketchbook works on `file://` because it is classic scripts (the parent's design goal).

Editorial **Download PDF**: posts `pm:print` to the preview iframe (`allow-modals`), and the user saves as PDF from the browser's print dialog.

---

## H. Editor UX

### H.1 Routes and redirects

| Route | Guard | Screen |
|---|---|---|
| `/` | signed in: to `/editor` (or `/start`) | Landing: pitch, 4 thumbnails, Get started / Sign in |
| `/signup`, `/login` | signed in: to `/editor` | Centered card 400 px: email, password (show/hide), submit, link to the other, "Forgot password?" (Should) |
| `/start` | signed out: `/login?next=/start`; has portfolio: `/editor` | Gallery |
| `/editor` | signed out: login; no portfolio: `/start` | Editor |
| `/editor/source` | same | Pop-out |
| `/settings` | signed out: login | Username, email (read-only), sign out, delete account (Should) |
| `/templates/<id>` | public | Full-size sample render (gallery "Preview" + Figma capture) |
| `/<username>` | public | G.2 |

Guards live in `proxy.ts` (session refresh with `@supabase/ssr` `createServerClient` + `getAll/setAll` cookies, `supabase.auth.getUser()`). The "has portfolio" redirect is done in the page's server component (one select). `next` is honoured only if it starts with `/` and not `//`.

### H.2 Template gallery (`/start`)

```
+--------------------------------------------------------------------------------+
| [PM] Portfolio Maker                                          alex@… [Sign out] |
+--------------------------------------------------------------------------------+
|  Pick a starting point                                                         |
|  Everything is filled with sample content. You can switch templates any time.  |
|                                                                                |
|  +-----------------+ +-----------------+ +-----------------+ +-----------------+|
|  | [live thumb 4:3]| | [live thumb]    | | [live thumb]    | | [live thumb]    ||
|  | Sketchbook      | | Minimal Dev     | | Bento Grid      | | Editorial CV    ||
|  | A hardcover     | | Dark, two-col…  | | Modular cards…  | | Big serif type… ||
|  | diary you flip  | |                 | |                 | |                 ||
|  | (Designers,     | | (Developers)    | | (Designers and  | | (CVs, academics)||
|  |  illustrators)  | |                 | |  devs)          | |                 ||
|  | [Preview] [Use] | | [Preview] [Use] | | [Preview] [Use] | | [Preview] [Use] ||
|  +-----------------+ +-----------------+ +-----------------+ +-----------------+|
+--------------------------------------------------------------------------------+
```
4 columns ≥ 1200, 2 columns ≥ 640, 1 below. Preview opens a `<dialog>` (90 vw x 90 vh) with an iframe of `/templates/<id>`, Desktop/Phone toggle, "Use this template", and Esc closes with focus returned. "Use" shows a busy state, inserts, then goes to `/editor`.

### H.3 Editor, desktop (≥ 768 px)

```
+-----------------------------------------------------------------------------------------------+
| [PM] | Template: Sketchbook v | [img] Image | [^] Pop out |  Saved 14:02 . |  [Not published] [Publish v] [...] |
+-----------------------------------------------+--+---------------------------------------------+
| SOURCE                         [<] collapse   |::| PREVIEW  [Desktop|Phone]  [Edit|Interact] [>]|
|  1 ---                                        |::| +-----------------------------------------+ |
|  2 template: sketchbook                       |::| |                                         | |
|  3 name: Alex Morgan                          |::| |   (sandboxed iframe: rendered portfolio) | |
|  4 role: Product Designer & Front-end Dev...  |::| |    hover = dashed outline, click = edit  | |
|  5 headline: I design and build calm {word}.  |::| |                                         | |
|  …                                            |::| |                                         | |
|  7 ●location: "Lisbon     <- error marker     |::| |                                         | |
|  …                                            |::| +-----------------------------------------+ |
+-----------------------------------------------+--+ [!] Preview paused: line 7, unclosed quote  |
| ^ 2 warnings  .  1 error                     (collapsed bar; expands to the list)            |
|   L7  error    Unclosed quote. Close it with " or remove the quote.                    [Go]  |
|   L42 warning  Add alt text: "Describe this image" is still the placeholder.          [Go]  |
+-----------------------------------------------------------------------------------------------+
```
- **Toolbar** (48 px, left to right): app mark (menu to editor home); **Template** switcher (menu with a 64x48 thumb per template; selecting rewrites the `template:` line, one undo step); **Image** (file picker, also drag-drop/paste onto the source); **Pop out** (hidden < 768); **save status** pill (`Saving…` spinner, `Saved` + time tooltip, `Offline - kept on this device`, `Conflict` (opens banner), `Not saved - retry`); spacer; **publish state** badge; **Publish** split button (main = Publish / Publish changes; menu = Copy link, Open page, Unpublish…); **…** menu: Download HTML, Download PDF (Editorial only), Keyboard shortcuts, Settings, Sign out.
- **Split**: CSS grid `[source] 8px [preview]`, default 45/55, min 280 px each, stored in `localStorage pm:split`. The divider is `role="separator" aria-orientation="vertical" aria-valuenow` with a focusable handle (←/→ 16 px, Shift 64 px, Home/End collapse). Double-click resets. Each pane collapses (`[<]`/`[>]`) to a 32 px rail with a vertical label; you can't collapse both.
- **Preview header**: Desktop/Phone segmented control (phone = iframe 390 px wide centered on a neutral backdrop, scaled down if the pane is narrower); Edit/Interact toggle (Alt+E); paused banner area.
- **Warnings panel**: a collapsed bar at the bottom of the source pane showing counts; it expands (max 40 % height, resizable) to a list `L{line} {severity} {message} [Go]`. Go (or Enter) moves the cursor and flashes the range. Errors first, then warnings in line order. Also exposed as CodeMirror lint gutter markers.
- **Empty doc**: the preview shows "Start typing, or restore the sample" + [Restore sample] (inserts the sample as one undoable change).
- **Loading**: skeleton toolbar + two grey panes with 6 line skeletons (shown after 300 ms). **Load error**: centered "Couldn't load your portfolio." [Retry]; if a mirror exists, "Open the copy saved on this device (read-only)".
- **Session expiry**: modal "You were signed out. Sign in to keep saving" (email prefilled); editing continues behind it, and saves resume after.

### H.4 Editor, mobile (< 768 px)

```
+------------------------------+
| [PM]  Saved .  [Publish] [..]|   48px
+------------------------------+
| [ Source | Preview ]  T: Sk v|   40px tab switch + template
+------------------------------+
|  1 ---                       |
|  2 template: sketchbook      |
|  3 name: Alex Morgan         |
|  …  (CodeMirror, full width) |
|                              |
+------------------------------+
| ^ 2 warnings      [img] Image|   44px bottom bar (above keyboard)
+------------------------------+
```
- One pane at a time; tabs keep their own scroll. Preview tab: iframe full width, tap to edit; the runtime calls `el.scrollIntoView({block:'center'})` on focus and on `visualViewport` resize, so the keyboard doesn't cover the element (S-ED-9 AC2).
- No Pop out. Download HTML/PDF stay in the `..` menu. Image upload accepts camera roll (`accept="image/*"`).
- Everything usable at 360x640 with no horizontal scroll (the toolbar drops labels to icons with `aria-label`).

### H.5 Keyboard shortcuts (shown in the Shortcuts dialog; Mod = Ctrl/Cmd)

| Keys | Action |
|---|---|
| Mod+S | Save now |
| Mod+Z / Mod+Shift+Z / Mod+Y | Undo / redo (source; preview commits are single undo steps) |
| Mod+F, Mod+G | Search, next |
| Mod+I | Insert image |
| Mod+Enter | Re-render preview now |
| Alt+E | Toggle Edit / Interact in the preview |
| Alt+Shift+P | Pop out / Dock |
| Mod+\ | Collapse/expand source pane |
| F6 / Shift+F6 | Move focus between toolbar, source, preview, warnings |
| Esc then Tab | Leave the editor (no trap; CodeMirror `indentWithTab` off by default, Tab moves focus unless the user turns "Tab indents" on) |
| Enter / Shift+Enter / Esc | Preview edit: commit / new paragraph (paragraphs only) / revert |

### H.6 App design system (calm, tool-like; Overleaf-meets-Linear)

CSS custom properties in `app/globals.css`; `[data-theme=dark]` and `prefers-color-scheme` (the app has its own light/dark/system toggle in the `..` menu).

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#FAFAF9` | `#111113` |
| `--surface` | `#FFFFFF` | `#18181B` |
| `--surface-2` (panes, rails) | `#F4F4F2` | `#1F1F23` |
| `--border` | `#E4E4E0` | `#2E2E33` |
| `--border-strong` | `#CFCFC9` | `#3F3F46` |
| `--text` | `#1C1C1A` | `#ECECEE` |
| `--text-2` | `#5C5C57` | `#A1A1AA` |
| `--text-3` (meta, ≥4.5:1 on bg) | `#6E6E68` | `#8B8B94` |
| `--accent` (buttons, focus, links) | `#3451D1` | `#8197F7` |
| `--accent-contrast` | `#FFFFFF` | `#0E1230` |
| `--accent-soft` (selection, flash) | `#E6EAFB` | `#25294A` |
| `--success` | `#2B7A3D` | `#5BC97A` |
| `--warning` | `#A15C00` | `#F0A84B` |
| `--danger` | `#C0362C` | `#FF7B72` |
| `--focus-ring` | `0 0 0 2px var(--bg), 0 0 0 4px var(--accent)` | same |

Type: UI **Inter** (`--font-ui`), 13 px/20 (toolbar, panels), 14/22 (body, forms), 16/24 (dialog titles 600), 24/32 (page titles 600), letter-spacing -0.01em at ≥ 24. Editor **JetBrains Mono** 13.5/22 (mobile 14/22); line numbers `--text-3`. Weights 400/500/600.

Spacing: 4 px scale `--s-1:4 --s-2:8 --s-3:12 --s-4:16 --s-5:24 --s-6:32 --s-7:48`. Radius `--r-1:4` (inputs, pills) `--r-2:6` (buttons) `--r-3:10` (dialogs, cards). Shadows: `--shadow-1: 0 1px 2px rgb(0 0 0 / .06)`; `--shadow-pop: 0 8px 28px -8px rgb(0 0 0 / .25)`. Toolbar height 48, controls 32 px tall (hit area ≥ 44 via padding on touch, `@media (pointer:coarse)` 40 px). Motion: 120 ms ease-out for UI; none under reduced motion.

Components (CSS Modules, `src/ui`): Button (primary / secondary / ghost / danger; busy state with spinner, `aria-busy`, disabled while busy), IconButton (always `aria-label` + tooltip), Field (label above, hint, inline error `aria-describedby` + `aria-invalid`), Menu (roving tabindex, Esc closes, focus returns), Dialog (native `<dialog>`, focus first field), Toast (polite live region bottom-left, 5 s, with optional action), StatusPill, SegmentedControl, Splitter, Skeleton.

CodeMirror theme: background `--surface`, gutter `--surface-2`, selection `--accent-soft`, active line `color-mix(in srgb, var(--accent) 5%, transparent)`. Syntax: YAML keys `--accent`, strings `--success`-ish (`#2F7D59` / `#7FD1A6`), Markdown headings 600 `--text`, links `--accent`, comments `--text-3` italic. Flash decoration: `--accent-soft` background fading out over 1.2 s.

Copy tone: plain, short, and it says what happened and what to do ("Couldn't upload: photo.heic isn't a supported type. Use JPG, PNG, WebP or GIF.").

---

## I. Template design specs

Shared rules for all four:
- Read the same `PortfolioDoc`; follow the scope 4.6 matrix; never print empty wrappers (S-ST-1 AC4).
- One `h1` = the headline. Landmarks `header`, `nav`, `main`, `footer`. `lang` from `site.lang`.
- Images: `width`/`height` attributes from metadata, `aspect-ratio` box with `background: <color>` tile, `loading="lazy"` except the first above-the-fold image (`fetchpriority="high"`). Error, so tile + "Image unavailable" caption.
- Theme: tokens on `:root`; `[data-theme=dark]` and `@media (prefers-color-scheme: dark) { :root:not([data-theme=light]) {…} }`. `theme.mode` sets `data-theme` (absent = auto). A visitor theme toggle is optional (Sketchbook has one; the new three don't, to stay simple).
- Accent: `--accent` from `theme.accent` preset or `#RRGGBB`. Custom hex: the renderer computes contrast against `--bg` and, if < 4.5:1, uses the accent only for fills/borders and keeps text in `--text` (warning "Accent #… is low-contrast; used for decoration only").
- Reduced motion: every transition/animation is behind `@media (prefers-reduced-motion: no-preference)`.
- Fonts via Google Fonts CSS2 with `display=swap` and system fallbacks; all OFL.
- Case-study dialog (Minimal, Bento): native `<dialog>` per project (rendered in body, hidden), opened via `#/work/<slug>`; closing restores the hash. Content: cover, title, meta row, facts as `<dl>`, body blocks, links.
- Footer credit: "Made with Portfolio Maker" linking to `/` (small, `--text-3`).
- Icons: lift the SVG paths from the parent's `js/lib/dom.js` ICONS map (our own drawings) into `src/core/render/icons.ts`. Networks without an icon (gitlab, youtube, figma, medium, substack, custom keys) get the generic `website` glyph plus their label.

### I.1 Minimal Developer (`minimal`)

Concept: **"Quiet terminal."** Warm graphite dark (not navy), a sticky identity column that reads like an editor status bar, mono labels and a soft cursor spotlight. Original details: the left column ends with a `status` block (location · pronouns · local time · availability dot); the active nav item gets a `›` caret, not a line; experience/project rows get a 2 px accent bar that grows on hover/focus; covers sit on the **right** of project rows.

**Fonts:** IBM Plex Sans (400, 500, 600) + IBM Plex Mono (400, 500). OFL.

**Tokens**

| Token | Dark (default look) | Light |
|---|---|---|
| `--bg` | `#101214` | `#F6F6F3` |
| `--bg-raise` (dialog, chips) | `#171A1D` | `#FFFFFF` |
| `--text` | `#E6E8EA` | `#16181A` |
| `--text-2` | `#A4ACB3` | `#4C545B` |
| `--text-3` | `#838B93` (≥4.6:1) | `#636B72` |
| `--rule` | `#252A2F` | `#E1E2DE` |
| accent `teal` (default) | `#3CCBB4` | `#0A7A6B` |
| accent `amber` | `#EBA845` | `#995A06` |
| accent `violet` | `#A794FF` | `#6247D0` |
| `--spot` | accent at 7 % | accent at 6 % |

**Type scale (desktop / mobile)**

| Role | Spec |
|---|---|
| name (`p.mn-name`) | Plex Sans 600, 46/48, -0.02em / 34/38 |
| role | Plex Sans 500, 18/26, `--accent` / 16/24 |
| headline `h1` | Plex Sans 400, 17/27, `--text-2`, max 34ch / 16/26 |
| section label `h2` | Plex Mono 500, 12/16, uppercase, 0.14em, `--text-3` |
| body | Plex Sans 400, 16/27 (`--text-2`; strong/links `--text`) / 15/25 |
| row title `h3` | Plex Sans 500, 16/24, `--text` |
| meta (dates, year, tags) | Plex Mono 400, 12.5/18, `--text-3` |
| nav | Plex Mono 400, 13/20 |

**Layout**
- **1440**: container 1200 centered, padding-inline 64. Grid `5fr 7fr`, gap 96. Left `position: sticky; top: 0; height: 100vh; padding-block: 96px; display:flex; flex-direction:column; justify-content:space-between`. Right `padding-block: 96px`; sections spaced 112 px; `scroll-margin-top: 96px`.
  - Left top-down: eyebrow (mono 12) → name → role → headline h1 → availability pill (mono 12, 8 px dot in accent, `pulse` 2 s loop under no-preference) → nav (vertical, 8 px gap, items = section headings in doc order; active `›` + `--text`, others `--text-3`; IntersectionObserver) → **bottom**: status block (mono 12, `--text-3`: `◷ Lisbon · they/them · 14:02 local` (time only if `timezone`)), social icon row (20 px glyphs in 40 px targets, `--text-3` to `--text` on hover), `Download CV ↓` (if `resume`).
  - Right: intro (body 17/28 `--text`), then sections.
- **768**: one column, padding-inline 40. The left column becomes a non-sticky header (status + socials in a row). The nav turns into a sticky top bar (48 px, `--bg` 85 % + `backdrop-filter: blur(8px)`, horizontal scroll of mono links, active underlined 2 px accent).
- **390**: padding-inline 20; sections 80 px apart; rows stack.

**Components**
- **Experience row**: grid `132px 1fr`, gap 24, padding 20 0, border-top 1px `--rule`. Left: dates (mono, `2019-04 – 2023-01` formatted `Apr 2019 – Jan 2023`, `Present` = `ui.present`). Right: `h3` "Role · Org ↗" (org linked when `link`), location (meta), summary, highlights (`–` markers, 14/24). Hover/focus-within: `::before` 2 px accent bar at left edge `scaleY(0→1)` 200 ms; title colour to accent; ↗ translates (2px,-2px). 390: dates move above the title.
- **Project row**: whole row is `<a href="#/work/slug">`. Grid `1fr 168px`, gap 24. Left: year · discipline (meta), `h3` title, summary (2-line clamp in list, full in dialog), tags as mono chips (`border:1px solid --rule; radius 999; padding 2px 8px; 12px`). Right: cover 168x126 (ratio-kept `object-fit: cover`), radius 6, 1 px `--rule` border, `filter: saturate(.9)` to 1 on hover. 390: cover goes above the text at full width, ratio from metadata. `featured: no` projects go into an "Also" compact list (title · year).
- **Now**: label + paragraphs + mono "updated {Mon YYYY}" (from `updatedAt`).
- **Skills**: per group, a row `group (meta) | items joined by " · "` (16/26).
- **Education**: same as experience (degree as title).
- **Custom sections**: label + Markdown (`.mn-prose`: lists, quotes with 2 px left rule, code in mono on `--bg-raise`).
- **Contact**: h2 label, `h3` contact heading 28/34 600, text, email as mono 18 link + Copy icon button (`aria-label="Copy email"`, toast "Copied"), P.S. italic `--text-2`.
- **Dialog**: `max-width 760px; max-height 88vh; --bg-raise; radius 12; padding 40`; close button top-right 40 px; cover full width radius 8; facts `<dl>` 2-col grid (mono dt).
- **Spotlight**: `body::before` fixed full-viewport `radial-gradient(560px circle at var(--x) var(--y), var(--spot), transparent 70%)`, `pointer-events:none`, updated on `pointermove` via rAF; only when `minimal.spotlight` ≠ no, `(hover:hover) and (pointer:fine)`, and no-preference motion.
- Footer: mono 12, `--text-3`: note · `© 2026 name` · credit.

### I.2 Bento Grid (`bento`)

Concept: **"Desk of index cards."** A tight modular grid of rounded cards with one inverted (dark) contact card and one accent-filled "Now" card. Original details: a CSS-only "map" card made of a dotted grid with a pin and a city label (no map API); a links card laid out as a 3x2 keypad; featured cards with a caption strip that slides up on hover.

**Fonts:** Bricolage Grotesque (display; 600, 700; opsz) + Inter (400, 500, 600). OFL.

**Tokens**

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#EEEDE8` | `#0C0D0F` |
| `--card` | `#FFFFFF` | `#16181B` |
| `--card-2` (inner wells, chips) | `#F5F4F0` | `#1E2125` |
| `--text` | `#141414` | `#F2F2EF` |
| `--text-2` | `#5A5955` | `#A6A9AE` |
| `--rule` | `rgb(20 20 20 / .08)` | `rgb(255 255 255 / .08)` |
| `--shadow` | `0 1px 2px rgb(0 0 0/.04), 0 10px 30px -14px rgb(0 0 0/.18)` | `0 0 0 1px rgb(255 255 255/.06)` |
| `--on-accent` | `#141414` | `#141414` |
| accent `lime` (default) | `#C9F160` | `#C9F160` |
| accent `coral` | `#FF8A66` | `#FF8A66` |
| accent `sky` | `#7CCBFF` | `#7CCBFF` |
| `--inverse-bg` / `--inverse-text` (contact) | `#141414` / `#F2F2EF` | `#F2F2EF` / `#141414` |

Accents are **fills only** (text on them is always `--on-accent`, ≥ 12:1).

**Type scale**

| Role | Desktop | Mobile |
|---|---|---|
| headline `h1` (intro card) | Bricolage 700, 52/54, -0.025em | 36/40 |
| name | Inter 600 15/20 (above h1, with avatar 36 px if photo) | same |
| card title `h2` | Inter 600, 13/16, uppercase 0.08em, `--text-2` | same |
| big card text (project title on featured) | Bricolage 600, 26/30 | 22/26 |
| body | Inter 400, 15/24 | 15/23 |
| meta | Inter 500, 12/16, `--text-2` | same |

**Grid**
- **1440**: container 1232 (padding 32), `grid-template-columns: repeat(4, 1fr); grid-auto-rows: minmax(184px, auto); gap: 16px; grid-auto-flow: row dense`. Card padding 24, radius 24, inner media radius 16.
- **768**: 2 columns, auto-rows minmax(168px, auto), gap 14, padding 24.
- **390**: 1 column, gap 12, padding 16; all spans become 1x auto; featured cards `aspect-ratio: 4/5`.

**Card catalogue (span at 1440 / 768; order = document order, intro first)**

| Card | Source | Span | Content |
|---|---|---|---|
| Intro | name, headline, role, intro, cta, availability | 2x2 / 2x2 | avatar+name row, h1, role (`--text-2`), intro (2 lines), CTA button (accent fill, radius 999, 44 px), availability pill |
| Photo | `photo` / About image | 1x2 / 1x2 | full-bleed image, no padding |
| Location | `location` (+`timezone`) | 1x1 / 1x1 | dotted map art (radial-gradient dots on `--card-2`), pin (accent), city 20/24 600, local time meta |
| Links | `links`, `email`, `resume` | 1x1 / 1x1 | 3x2 grid of 44 px icon buttons (`--card-2`, radius 14), labels as `aria-label` + visible tooltip; "CV ↓" if resume |
| Featured project (x≤3) | `bento.featured` or first 2 featured | 2x2 / 2x2 | full-bleed cover, bottom caption strip (`--card` 92 %, blur): title (Bricolage 26), year · discipline, 3 tags; whole card links `#/work/slug` |
| Project | other featured projects | 1x1 / 1x1 | cover top 62 % (radius 16), title 16/22 600, year meta |
| About | About paragraphs | 2x1 / 2x1 | title, bio (up to 6 lines; overflow becomes "Read more" opening an About dialog) |
| Facts | About `Label: value` bullets | 1x1 | `<dl>` rows label (meta) / value |
| Now | `## Now` | 1x1 | **accent fill**, `--on-accent` text, title "Now", text |
| Stack | `## Skills` | 2x1 | per group: meta label + chips (`--card-2`, radius 999, 13 px, 6x12) |
| Experience | `## Experience` | 2x1 | up to 4 rows: org 600 · role / dates right-aligned meta; "+2 more" opens a dialog |
| Custom section | any custom | 2x1 | title + Markdown |
| Contact | `## Contact` | 4x1 / 2x1 | **inverse** card: heading Bricolage 40/44, text, email big link + Copy, P.S. |

Education is not shown (scope 4.6); a switch warning covers it.

**Motion**: card hover `translateY(-2px)` + stronger shadow 180 ms; featured cover `scale(1.03)` 400 ms and caption strip `translateY(4px→0)`; first paint stagger fade-up 40 ms per card, max 400 ms total (no-preference only). Focus: 2 px accent ring with 3 px offset on cards that are links.

### I.3 Editorial CV (`editorial`)

Concept: **"The broadsheet résumé."** Big serif name, a hairline-ruled two-column grid (label column + content), black on white, generous whitespace. Prints like a LaTeX résumé. Original details: an oversized name with the role in italic on the same baseline at desktop; section labels set in small spaced capitals hanging in the left margin; right-aligned tabular dates.

**Font:** Newsreader (variable: opsz 6..72, wght 300..700, italic). OFL. Lining tabular numerals for dates (`font-variant-numeric: lining-nums tabular-nums`), oldstyle in prose.

**Tokens (light only; `theme.*` ignored)**: `--paper #FFFFFF`, `--ink #111111`, `--ink-2 #4A4A4A` (8.9:1), `--rule #111111` (screen 1 px; print 0.5 pt), `--rule-soft #DADADA`. Links: ink, underline 1 px offset 3 px.

**Type scale**

| Role | Screen 1440 | 390 | Print (pt) |
|---|---|---|---|
| name | 92/0.95, wght 400, opsz 72, -0.025em | 48/1 | 26 |
| role | italic 26/1.2 | 20 | 12.5 italic |
| contact line | 15/1.5 `--ink-2` | 14 | 9 |
| headline `h1` (summary line) | 22/1.45 wght 400 | 18 | 10.5 |
| section label `h2` | 12/1.3 wght 600 uppercase 0.14em | 11 | 7.5 |
| entry org/title | 18/1.35 wght 600 | 17 | 10.5 bold |
| role/degree | italic 17/1.35 | 16 | 10 italic |
| dates/location | 15/1.35 `--ink-2` tabular | 14 | 9 |
| body / bullets | 16.5/1.55 | 16 | 9.5/1.35 |

**Layout**
- **1440**: page column `max-width: 920px; margin: 0 auto; padding: 120px 0 160px`. Header: name, then a row with role (left) + contact line (right, wrapping), then h1 headline under a 1 px rule (padding-top 24). Sections: `display:grid; grid-template-columns: 176px 1fr; column-gap: 40px; border-top: 1px solid var(--rule); padding-top: 20px; margin-top: 48px`. Label in col 1 (sticky not needed). Entry: grid `1fr auto` lines: (org | dates), (role | location), then summary + bullets (`–` hanging markers, 4 px gap). Entries 24 px apart.
- **768**: label column 120 px, gap 24, name 68.
- **390**: label above content (single column, label 11 with rule above), name 48, the dates line moves under the role (left-aligned), padding 20.
- **Contact line**: `email · phone · website-host · location · github.com/alex · …` (links shown as host+path text, all real `<a>`).
- **Projects** (`editorial.show_projects`): compact "Selected projects" list: `Title — role (year)` + summary one line; no images.
- **Skills**: one row per group: label (600) + items joined with ", ".
- **Photo** (`editorial.show_photo: yes`): 112x140 grayscale-free portrait top-right of the header (print 26x32 mm).
- No dialogs, no JS (`js: ''`), except the preview runtime (preview mode only).

**Print CSS** (renderer emits `@page { size: A4 | letter; margin: 14mm 16mm }` from `editorial.paper`):
- `html { font-size: 9.5pt }`, everything black, no backgrounds, footer credit hidden, `a { text-decoration: none }`. Inline Markdown links in prose get `a[data-host]::after { content: " (" attr(data-host) ")"; font-size: 8pt }` (the renderer adds `data-host` when label ≠ URL).
- Label column 30 mm, gap 6 mm; section spacing 5 mm; entry spacing 3 mm.
- `section, .ed-entry, li { break-inside: avoid }`, `h2 { break-after: avoid }`, `orphans: 3; widows: 3`.
- The sample must fit ≤ 2 pages on A4 and Letter (DoD).
- **Page-count estimate** (for the `max_pages` warning): in preview, the runtime clones `main` into an off-screen container at print width (A4: 178 mm = 672.8 CSS px; Letter: 183.9 mm = 695 px) with `html.pm-print-sim` (applies the print rules in screen), measures height / page content height (A4 269 mm = 1016.7 px; Letter 251.4 mm = 950 px), and posts `pm:pages {estimate}`. The host warns "About 2.3 pages; `max_pages: 2`" (±10 %, stated in the tooltip).

### I.4 Sketchbook adaptation plan (`sketchbook`)

**Reused as-is**: all of the parent's CSS, book/turn/intro/insert/variants/decor/pages/router/tabs/theme/motion/media/validate JS, the placeholder art and the design spec. Its quality bar (turns, crossfade under reduced motion, plain list view, inert pages, live region) is unchanged; Rishab does visual QA against the parent `docs/screenshots/v2/`.

**Changed in the copy only**: `dom.js` tagging hook (D.6); `app.js` reads `window.__PM_PREVIEW` (`route` → `location.replace(route)` before `startBook`, `skipIntro` → treat as returning visit); `validate.js` warnings are suppressed in public mode (our parser already warned in the editor).

**Adapter** `toSketchbookContent(doc, ctx): CONTENT` (`src/templates/sketchbook/adapter.ts`), field by field per scope 4.7:

| CONTENT | from |
|---|---|
| `book.coverTitle/coverSubtitle/coverYear/coverColor/bandColor/ownerLine/autoOpen/startAt/wheelTurns` | `sketchbook.cover_title ?? name`, `cover_subtitle ?? 'sketchbook'`, `cover_year ?? 'Vol. '+year`, `cover_color ?? (accent if colour) ?? 'indigo'`, `band_color`, `owner_line`, `auto_open` (forced false in preview after first render), `start_at`, `wheel_turns` |
| `site.*` | `site.title/description/lang/favicon/og_image` (+ derived `url`, `themeColor` `{light:'#F3EEE4', dark:'#14130F'}`) |
| `person.*` | `name, short_name, role, location, availability, email, pronouns, timezone` |
| `sections[]` | doc sections mapped to ids `hero` (always first), `work` (= projects), `about`, `experience`, `contact`; `label` = heading text; order = doc order; absent = not listed. Skills ride on the experience spread (as in parent); a doc with Skills but no Experience still renders the skills page (adapter adds `experience: []` and `sections` entry labelled with the Skills heading) |
| `nav[]` | generated from `sections` |
| `hero` | `eyebrow`, `headline` (with `{word}`), `rotatingWords` = `sketchbook.rotating_words`, `subline` = intro as RichText, `cta` (`target projects` → `work`), `media` = `hero_image` |
| `work` | `intro` = Projects intro paragraph, `filterOrder`, `showFilters` |
| `projects[]` | per entry: `id` = slug, `slug`, `title`, `year` (string), `role`, `client`, `discipline ?? 'Projects'`, `tags`, `summary` (RichText), `featured`, `order` = index, `cover` `{src, alt, aspectRatio, color}`, `links[] {label, href}`, `body[]` (blocks mapped: h→heading, p→text RichText, img→image, gallery→gallery, quote→quote, list→list, md→text fallback), `facts` → body `facts` block, `spread` = `sketchbook.spreads[slug]` (camelCased) with `note` default = first fact |
| `about` | `portrait` = `photo` or first About image, `paragraphs` RichText[], `facts` `[{label, value}]`, `doodles` = `about_doodles`, `resume` = `resume` link |
| `experience[]` | `organisation` = title, `role`, `start/end` from `dates`, `location`, `summary` (first paragraph + highlights joined), `href` = first link |
| `skills[]` | `{group, items}` |
| `contact` | `heading` = `### heading ?? ui default`, `text` RichText, `email`, `socials` from `links` (`{label, href, icon}`), `postscript`, `signature` = `sketchbook.signature ?? short_name` |
| `footer` | `note`, `copyright`, `updated` = `ctx.updatedAt` |
| `ui` | `ui.*` snake_case → camelCase |

RichText: our `InlineNode[]` → `string | (string | {text, href})[]`; emphasis/strong/code flatten to text (lossy by design; the source keeps the formatting for other templates).

**Click-to-edit / jump inside the book**: D.6 and D.7. `pm:reveal` for a page with no tagged element uses the page's `data-pm-block` (spread → entry heading line). Should #4 (preview follows cursor): the owner's `cursor` message → runtime finds the entry/section block containing `pos` → `location.replace('#/work/<slug>')` (book turns).

**Gallery thumbnail**: thumbnail mode has no scripts, so the static closed cover from `shell.ts` (real title, colours, cloth) shows. That's the right first impression.

### I.5 Figma file structure (file `7NC8d6U6upmTYw5r9dSFrD`, page **"Templates"**)

One page, 4 Sections laid out left to right, 400 px apart. Each Section holds a Desktop frame (1440 wide, height = full page) and a Mobile frame (390 wide), 120 px apart, both rendering the **sample document**. Capture source: `/templates/<id>` on production (or local `npm run dev`).

| Section | Frames |
|---|---|
| `01 Sketchbook` | `Sketchbook / Desktop 1440` (open on the Contents spread, 1440x900) · `Sketchbook / Desktop 1440 – Cover` (closed cover) · `Sketchbook / Mobile 390` (single-page mode, 390x844) |
| `02 Minimal Developer` | `Minimal Developer / Desktop 1440 – Dark` · `Minimal Developer / Desktop 1440 – Light` · `Minimal Developer / Mobile 390 – Dark` |
| `03 Bento Grid` | `Bento Grid / Desktop 1440 – Light` · `Bento Grid / Desktop 1440 – Dark` · `Bento Grid / Mobile 390 – Light` |
| `04 Editorial CV` | `Editorial CV / Desktop 1440` · `Editorial CV / Mobile 390` · `Editorial CV / Print A4` (794x1123 per page, 2 frames `– p1`, `– p2`) |

Add each template's colour tokens as local variables in a collection per template (`minimal`, `bento`, `editorial`, `sketchbook`) with Light/Dark modes where relevant. This is optional if the Starter plan limits it; the frames are the must.

---

## J. Build plan for Ritu Raj

Every milestone ends with something runnable, a passing test set, and a commit on `main` (no force-push). The vertical slice (M3) is **deployed to Vercel before any breadth work**.

| # | Milestone | Done when |
|---|---|---|
| **M0** | Scaffold: `create-next-app` (TS, App Router, ESLint, no Tailwind, `src/` off: use the layout in C.2), install B packages, `globals.css` tokens, `scripts/build-assets.mjs` skeleton, Vitest + Playwright configured, `.env.example` updated. Apply **0001_init.sql** via MCP + save the file, generate types, run advisors. Set Vercel env vars (3) for Production + Preview. Push; Vercel builds. | `/` renders on the production URL; `npm test` green (1 smoke test); advisors no errors |
| **M1** | Auth: `/signup`, `/login`, sign out, `proxy.ts` guards + `next`. (Owner has turned off Confirm email.) | Playwright: sign up → lands on `/start`; wrong password message; guards redirect |
| **M2** | Core parser + model + source map + warnings + sample doc + `writeback()` (pure). | Unit tests U1–U8 green; sample parses with 0 warnings; parse benchmark ≤ 30 ms |
| **M3** | **Vertical slice**: Minimal template (desktop + mobile CSS, no dialog polish yet), `buildDocument`, `/start` with one card (Minimal), `/editor` docked (CodeMirror + preview iframe with srcdoc/morph, 150 ms render, YAML pause banner), autosave + mirror + version check, Publish dialog (username) + RPC, public route `/<username>` with headers + 404. **Deploy.** | On production: sign up → use Minimal → edit name → publish → open `/<username>` signed out → content in initial HTML → unpublish → 404 within 10 s |
| **M4** | Click-to-edit: preview runtime (hover, edit, commit, Esc, blur, reveal, chip), host srcmap per rev, owner revlog + stale check, flash, warnings panel + lint gutter, Edit/Interact toggle. | Playwright E3–E5 green on Minimal; unit tests for revlog mapping |
| **M5** | Pop-out: bus, owner/replica, handoff with history, dock, close/reload cases, popup-blocked toast, heartbeat. | Playwright E6 (two pages in one context) green; 2-minute manual soak from the DoD |
| **M6** | Bento + Editorial templates (incl. print CSS, page estimate, Download PDF), dialogs for Minimal/Bento, template switcher, 4.6 "not shown" warnings. | Sample renders in 3 templates; A→B→A identical; Editorial prints ≤ 2 pages A4/Letter (Chrome) |
| **M7** | Sketchbook: copy files, asset build, adapter, shell + baseline, preview hook, double-buffered reload, D.6 tagging, `/templates/<id>`, 4-card gallery with thumbnails, landing thumbnails. | Sketchbook preview equals the parent at 1440/390 for the sample (visual QA by Rishab); public page shows baseline without JS; Download HTML opens from `file://` and turns pages |
| **M8** | Image upload (validation, metadata, file naming, placeholder line, quota error, optional ≥2400 px downscale to WebP), Download HTML, `/settings` (username change with warning, sign out), mobile editor (tabs), empty/loading/error states, session-expiry dialog. | Playwright E7–E9; manual 360x640 pass |
| **M9** | Hardening: axe on all routes and 4 templates x themes, keyboard-only run, Lighthouse LCP/CLS on public page, CSP check (no console violations), secret grep, RLS test script, README (setup, env names, "how to add a template", Figma link). Should items in order if time remains: password reset, delete account, preview follows cursor. | DoD checklist complete; Raj acceptance |

Figma push (I.5) happens after M7 by whoever holds the Figma tools (coordinator), from `/templates/<id>`.

### J.1 Test plan

**Unit (Vitest, `tests/unit`)**

| ID | Area | Cases |
|---|---|---|
| U1 | front matter split | no FM; `---` not on line 1; unclosed FM (whole doc = body + warning); CRLF input normalised; empty FM |
| U2 | YAML + source map | every scalar kind (plain, `'`, `"`, flow seq item, block scalar = jump); `range` slices equal `raw`; error line/col for unclosed quote, tab indent, `resume: [My CV](…)` gives the specific hint |
| U3 | sections | aliases, `{#id}`, h1 → h2 warning, duplicate id → custom + warning, empty section omitted, intro before first `##` |
| U4 | entries | metadata block rules incl. D-PM-5 clarification, unknown keys → facts, repeated `link:`, `cover:` image, `dates` formats (`2019-04 - 2023-01`, `Mar 2019 to present`, en dash), slug dedupe `-2`, `featured: no` |
| U5 | body blocks | gallery 2–6 images, quote with `--` cite, `####` + list title, raw HTML escaped, `javascript:` dropped + warning |
| U6 | images | filename metadata regex, sample map, external fallback 4/3 |
| U7 | writeback | per kind: round-trips for tricky values (`a: b`, `#hash`, `- x`, `yes`, `007`, `"quoted"`, `it's`, emoji, `[x]`, `*x*`, `# x` at paragraph start, `1. x`, trailing `#`), paragraph split, meta empty → line deleted, verify-fail → `unsafe`; property test: 500 random strings × kinds → parse(after) value === input or `unsafe` (never a corrupted doc) |
| U8 | renderer | every template renders the sample with no `undefined`/`null`/`[object` in output; empty doc renders; no `data-pm` outside preview; download contains no `sb_`, user id, runtime; JSON in script escapes `</script>`; snapshot of `buildDocument` head |
| U9 | revlog | map through inserts before/inside/after range; deleted range → null; expected mismatch → reject |
| U10 | username | regex + reserved list parity with SQL (test reads the migration file and compares arrays) |

**E2E (Playwright, `tests/e2e`; Chromium + WebKit + Firefox on desktop, Pixel 7 + iPhone 14 emulation for mobile)**: a test user per run (`e2e+<timestamp>@example.com`; cleaned by unpublish; accounts accumulate on the free plan, which is acceptable; prefix makes them findable).

| ID | Flow |
|---|---|
| E1 | Sign up → `/start` → 4 cards visible, thumbnails reserve space |
| E2 | Use Minimal → `/editor` → type in source → preview text updates ≤ 300 ms after pause |
| E3 | Click preview name → type → Enter → source line 3 changed, rest of the document byte-identical; Ctrl+Z restores in one step |
| E4 | Click-to-edit with `a: b #c` into `role` → YAML stays valid (quoted) |
| E5 | Break YAML → paused banner with line number, preview not blank, Publish disabled; fix → resumes |
| E6 | Pop out (`context.waitForEvent('page')`) → type in pop-out → main preview updates; click-to-edit in main → pop-out source updated; close pop-out → main docked with the same text + undo works |
| E7 | Upload a 1200x800 PNG fixture → `![Describe this image](…_1200x800_xxxxxx.png)` inserted with alt selected; 6 MB file refused; SVG refused |
| E8 | Publish (choose username) → new context without cookies visits `/<username>` → 200, `<h1>` in HTML, OG tags present → unpublish → poll until 404 (≤ 15 s) |
| E9 | Download HTML → saved file opened via `file://` → name and a project title visible; no `data-pm`, no `sb_` |
| E10 | Template switch through all 4 and back → document identical; warnings list "not shown" items |
| E11 | Mobile 360x640: Source/Preview tabs; tap-edit works; no horizontal scroll on `/start`, `/login`, `/settings` |
| E12 | Offline: `context.setOffline(true)` → type → reload → draft restored → online → saved |
| A11y | `@axe-core/playwright` on `/`, `/login`, `/start`, `/editor`, and `/templates/<id>` for all 4 templates in light + dark: 0 serious/critical |

---

## K. Risks, mitigations, owner actions

### K.1 Risks

| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| Two-way sync corrupts the source on edge cases | M / H | Pure `writeback` with verify-by-reparse and refusal (`unsafe` → jump); property test U7; stale check with `expected` slice; one undo step per commit |
| Sketchbook in a sandboxed `about:srcdoc` iframe (hash routing, `location.replace`, storage) misbehaves | M / M | **Spike first thing in M7** (30 min): load the bundle in a sandboxed srcdoc iframe, test `location.replace('#/work/x')`, turns, insert dialog. Fallback: the runtime drives `Folio.router` directly (`Folio.book` APIs) instead of the hash |
| Sketchbook re-render too slow / flashes | M / M | Double-buffered swap, 500 ms debounce, scope now says ≤ 800 ms |
| Exact-text tagging in Sketchbook misses strings | H / L | By design: misses fall back to page-level jump; no wrong edits possible because commits are verified against `expected` |
| Pop-out edge cases (crash, reload, two owners) lose text | L / H | localStorage mirror within 300 ms; epoch + `claim`; DB version check; DoD soak test |
| Supabase free project **pauses after ~7 days of no activity**, so public pages fail | M / H | Route returns a friendly 503 (not 404, not cached). Owner: any dashboard visit/API traffic keeps it alive; consider a weekly ping later (would need a cron; Vercel Hobby cron is allowed once a day, Could) |
| Built-in Supabase SMTP rate limit blocks emails | H (if confirm on) / H | Confirm email off (owner action); reset is Should |
| Free plan storage 1 GB / 25 MB per user fills up | L now / M later | Quota policy; optional client downscale to WebP ≥ 2400 px; monitor `storage_bytes_used` totals; lower the quota later if needed |
| Spam sign-ups (no confirmation, no captcha) | M / M | Supabase auth rate limits (defaults); Later: Turnstile/hCaptcha (Supabase supports it) |
| Abuse: someone publishes harmful content under our domain | M / M | v1: "Report" mailto link in the public footer credit area (Could); unpublish by us via SQL. Later: moderation tooling |
| XSS via template bugs on the app origin | L / H | `html` tagged template escaping, URL allow-list, JSON escaping, strict CSP with script hashes on public pages, preview in an opaque-origin sandbox |
| Next 16 / ecosystem changes on day 1 | L / M | Fallback to Next 15 (`middleware.ts`), no other changes |
| `delete_account()` blocked by platform permissions on `auth.users` | M / L | It's Should; move to Later if it fails. No service key |
| Vercel CDN caching misconfigured, so stale > 10 s | L / M | E8 polls the real production URL; header asserted in a test |

**Accepted security-advisor findings (after 0001 + 0002, 2026-12-31):** performance clean; security shows 4 `authenticated_security_definer_function_executable` (the intended RPCs `username_status`, `publish_portfolio`, `unpublish_portfolio`, `delete_account` — each checks `auth.uid()` and touches only the caller's rows) and `auth_leaked_password_protection` (a paid-plan Auth feature). All **accepted for v1**.

### K.2 Owner must do (not possible through our tools)

1. **Supabase Dashboard, Authentication, Sign In / Providers, Email**: turn **off "Confirm email"**; set **minimum password length = 8**.
2. **Supabase Dashboard, Authentication, URL Configuration**: set **Site URL** = the Vercel production URL (needed for password-reset links, Should), and add `http://localhost:3000/**` and `https://<prod>/**` to Redirect URLs.
3. Confirm the **Vercel production URL/project name** (e.g. `portfolio-maker.vercel.app`) so we can set `NEXT_PUBLIC_SITE_URL`. Ritu Raj can set the env vars via the Vercel MCP if the project exists.
4. (Optional) Visit the Supabase project at least weekly, or approve a daily keep-alive cron later, to avoid the free-plan pause.
