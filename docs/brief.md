# Portfolio Maker — Owner Brief (source of truth for the team)

Date: 2026-12-31 · Written by: Claude (coordinator) from the owner's answers
Team: **Raj** (Product Owner) · **Rishab** (UX/UI, architecture) · **Ritu Raj** (build + test)
Not involved: Shruti, Chinki (this is a free tool; no business or marketing review).

## 1. What we are building

A **multi-user web app** where anyone can:

1. **Sign up / sign in** (email + password, Supabase Auth).
2. **Pick one of 4 starter templates** (with sample content already filled in).
3. **Edit** their portfolio in a TeX/Overleaf-like editor:
   - a **code view**: Markdown + YAML front matter, with syntax highlighting, line numbers;
   - a **live preview** of the rendered portfolio;
   - **visual click-to-edit** on the preview: click any text in the preview and type; the
     change is written back into the Markdown source. **Both directions are synced.**
   - a **"Pop out"** button that moves the code editor into its **own browser window**
     (the owner's "new editor window"), kept in sync with the preview window live.
   - image uploads (Supabase Storage) that insert a reference into the source.
   - switching template at any time keeps the same content.
4. **Save** drafts automatically (Supabase Postgres).
5. **Publish** to a public URL: `https://<app>.vercel.app/<username>`.
6. **Download as HTML** (a self-contained static export of their portfolio).

## 2. Owner decisions (do not re-open without asking the owner)

| Topic | Decision |
|---|---|
| Audience | Multi-user, free |
| Editing | Code view + visual click-to-edit, **synced both ways**; editor can **pop out** into its own window |
| Source syntax | **Markdown + YAML front matter** |
| Templates | **Sketchbook** (existing), **Minimal Developer**, **Bento Grid**, **Editorial CV** |
| Sign-in | Email + password only |
| Public URL | Path style: `<app>.vercel.app/<username>`; plus "Download as HTML" |
| GitHub | Public repo **https://github.com/rituraj199605/portfolio_maker** (note the underscore), MIT licence, created by the owner. Local folder is already a git clone of it on `main`; commit on top of the existing LICENSE commit, never force-push. Vercel GitHub app has access to it |
| Supabase | Project **`portfolio-maker`**, ref `erjaapjvrwvwkyjoyimt`, region eu-west-2, free plan. URL + publishable key are in `.env.local` (git-ignored) |
| Vercel | Team `ritu-raj-singhs-projects` (Hobby plan), id `team_zREy0jpPIJMOfZQ75OeRFCet` |
| Figma | The **4 templates** pushed to Figma as editable designs (desktop + mobile). File **"Portfolio Maker — Templates"**, key `7NC8d6U6upmTYw5r9dSFrD` (https://www.figma.com/design/7NC8d6U6upmTYw5r9dSFrD), in the owner's drafts. Write access verified. **Starter plan = max 3 pages per file**, so all 4 templates go on the single page "Templates" as 4 Sections (desktop 1440 + mobile 390 frames each) |

## 3. The 4 templates

All four must be **original designs** in these styles — do not copy code or distinctive art
from existing repos (Once UI "Magic Portfolio" is CC BY-NC; Brittany Chiang's v4 asks for credit).
All four read the **same content model**, so a user can switch templates without losing work.

1. **Sketchbook** — the existing diary book in the parent folder
   (`c:\Users\risha\Desktop\portfolio\`: `index.html`, `content.js`, `css/`, `js/`, `docs/`).
   A cloth-cover hardcover that opens, real 3D page turns, scrapbook spreads (polaroids, tape,
   stickers, doodles), plain list view. Built earlier by this same team (see the parent folder's
   `docs/scope.md` and `docs/design-spec.md`). It is plain HTML/CSS/JS reading `window.CONTENT`.
   Adapt it to the new content model; keep its quality. Its optional extras (book cover colour,
   per-project spread layout, stickers, doodles…) should map to optional front-matter fields.
2. **Minimal Developer** — dark, two-column: sticky name / role / nav / social links on the left,
   about, experience, projects scrolling on the right; subtle hover spotlight. The most popular
   developer-portfolio layout style.
3. **Bento Grid** — modular cards of different sizes (intro, about, featured projects, skills/stack,
   location, links, "now"); light/dark; the leading 2026 layout trend; good for designers and devs.
4. **Editorial CV** — big serif typography, black-and-white, generous whitespace, print-ready;
   prints/exports to a clean one-or-two-page PDF like a LaTeX résumé (Jake's Resume feel).

## 4. Research notes (done by Claude before kickoff)

- 2026 portfolio trends: minimal/gallery-first, **bento grids**, oversized editorial type, dark mode,
  and a maximalist scrapbook counter-trend (which the Sketchbook covers).
  Sources: colorlib.com/wp/portfolio-design-trends, godaddy.com web-design-trends, b12.io.
- Popular open-source portfolio templates: Vercel Portfolio Starter (Next.js + Markdown),
  Magic Portfolio (CC BY-NC — not usable for us), Lee Robinson's site, shadcn-portfolio (MIT),
  Brittany Chiang v4 (credit requested). Conclusion: design our own.
- Résumé-as-code precedent: **Jake's Resume** (MIT, most-used Overleaf résumé) and **JSON Resume**
  (open schema, MIT; basics/work/education/skills/projects). Our front matter may borrow JSON
  Resume field names where sensible, for familiarity and a possible import later.
- Editor precedent: **Overleaf** layout (source left, preview right, draggable divider, collapsible
  panes); **CodeMirror 6** is the standard browser code editor (used by RenderMD, open-guide-editor).
  Cross-window sync between two tabs/windows of the same origin: `BroadcastChannel` (fallback
  `postMessage` to `window.opener`).

## 5. Environment

- Windows 11, Node 24, npm 11, git 2.56 (Git Credential Manager configured). No `gh`, no Vercel CLI.
- App code lives in **`c:\Users\risha\Desktop\portfolio\portfolio-maker\`** (its own git repo).
  The parent folder (the original Sketchbook) must stay untouched; copy from it, don't move it.
- Secrets never get committed. Only the Supabase **publishable** key is used client-side.
