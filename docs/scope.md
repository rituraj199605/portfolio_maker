# Portfolio Maker v1 - Scope, Stories and Content Model

Owner: Raj (Product Owner) | Architecture/UX: Rishab | Build/Test: Ritu Raj
Status: **v1.1, reviewed by Rishab** (see `docs/design-spec.md`) | Date: 2026-12-31
Source of truth for owner decisions: `docs/brief.md` (not re-opened here).

### Changelog
- **v1.1 (Rishab, 2026-12-31)**: architecture review. D-PM-1..9 confirmed (D-PM-5 and D-PM-8 clarified).
  1. S-ED-2 AC1: Sketchbook preview target is **<= 800 ms** (it rebuilds the book in a double-buffered iframe); other templates stay <= 300 ms.
  2. S-ED-3 AC3/AC4: click-to-edit writes back **on commit (Enter / blur)**, not per keystroke. Shift+Enter in a paragraph splits it into two paragraphs. The headline's `{word}` shows as an atomic chip, so the headline stays editable. Emptying a metadata value deletes that metadata line. Text that is a default or derived (not literally in the source) is jump-to-source.
  3. S-ED-8 AC3/AC4 + 4.1: image width/height/colour are **encoded in the uploaded file name** (`<uid>/<id>_<w>x<h>_<rrggbb>.<ext>`); no assets table. The quota is enforced by the storage upload policy (may overshoot by one file).
  4. 1.3 Should #3 (conflict warning for two tabs) moves to **Must** (S-ED-5 AC5); it comes with the save version check.
  5. 4.4: metadata block rule clarified (D-PM-5): first line decides; a later non-matching line starts the summary, with a warning.
  6. Section 2: routes `/templates/<id>`, and (Should) `/forgot-password`, `/reset-password`, `/auth/confirm` added. DoD repo name fixed to `rituraj199605/portfolio_maker`.

> A **free, multi-user web app**: sign up, pick one of 4 templates, edit a portfolio as
> **Markdown + YAML front matter** in an Overleaf-style editor (source, live preview, click-to-edit,
> pop-out window), publish to `<app>.vercel.app/<username>`, or download it as one HTML file.
> No pricing, business or marketing work applies (owner decision).

This doc owns **what** ships, **how we know it works**, and **the content contract** (section 4).
Rishab owns system architecture, UX flows and the visual specs of the 3 new templates.
Section 4 is the contract every template, the parser, click-to-edit and the export are built against: change it only through a decision record (section 6).

---

## 1. Goal and MVP boundary

### 1.1 Goal
Someone with no web skills goes from sign-up to a published, good-looking portfolio in **under 10 minutes**, and someone who likes text files never has to leave the source view. The source is a plain, human-readable document they own: the same text renders in all 4 templates, so switching template is free.

| # | Success check for v1 |
|---|---|
| G1 | New user: sign up -> pick template -> change name, headline and one project -> publish, in <= 10 min, with no help text needed beyond the sample document itself |
| G2 | The same document renders correctly in all 4 templates; switching loses nothing |
| G3 | Editing feels like Overleaf: preview updates while typing, click-to-edit writes back to the source, the pop-out window stays in sync |
| G4 | Nothing the user typed is ever lost: autosave, broken YAML never blanks the preview, reload restores the draft |
| G5 | The public page is fast, accessible and looks the same as the editor preview |

### 1.2 In v1 (Must)
- Email + password sign up / sign in / sign out (Supabase Auth).
- **One portfolio per user.** First-run template gallery (4 live thumbnails, shared sample content).
- Editor: CodeMirror source view (Markdown + YAML highlighting, line numbers), live preview, click-to-edit on plain-text elements, pop-out source window synced live, autosave, error-tolerant parsing with a warnings panel, template switcher, image upload.
- Username (chosen at first publish), publish / unpublish, public page at `/<username>`.
- Download as a single HTML file. Editorial CV print-to-PDF via the browser print dialog.
- Empty, loading and error states; phone support as defined in S-ED-9.
- 4 templates: **Sketchbook** (adapted from the parent folder), **Minimal Developer**, **Bento Grid**, **Editorial CV**, each in light and dark (Editorial CV: light only on screen and print).

### 1.3 Should (v1 if time allows, in this order)
1. Password reset by email. 2. Delete account (removes all rows and files). 3. ~~Conflict warning when the same portfolio is open in two editor tabs~~ (moved to Must, S-ED-5 AC5). 4. Preview follows the cursor (Sketchbook turns to the spread of the section being edited; other templates scroll).

### 1.4 Later (explicitly out of v1)
Custom domains or subdomains; several portfolios per user; OAuth/magic-link sign-in; real-time collaboration or CRDTs; version history / restore; JSON Resume import/export; custom CSS or user-made templates; drag-to-reorder sections in the preview; a rich-text toolbar; inline formatting edits in click-to-edit (bold/links); images embedded inside the HTML download; image cropping/resizing; PDF export for templates other than Editorial CV; analytics, contact forms, blog, i18n of the app UI; username redirects after a rename; custom SMTP and email confirmation (see Q5); AI writing help.

---

## 2. Screens and routes (product view; Rishab owns the flow design)

| Route | Who | Shows |
|---|---|---|
| `/` | everyone | Landing: one-line pitch, the 4 template thumbnails, "Get started" / "Sign in" |
| `/signup`, `/login` | signed out | Email + password forms |
| `/start` | signed in, no portfolio yet | Template gallery (first run) |
| `/editor` | signed in | The editor (split: source + preview) |
| `/editor/source` | signed in | The popped-out source window |
| `/settings` | signed in | Username, account email, sign out, (Should) delete account |
| `/templates/<id>` | everyone | Full-size render of the sample document in one template (gallery "Preview", Figma capture) |
| `/forgot-password`, `/reset-password`, `/auth/confirm` | signed out | (Should) password reset flow |
| `/<username>` | everyone | The published portfolio, or a 404 page |

Signed-in users hitting `/`, `/login` or `/signup` go to `/editor` (or `/start` if they have no portfolio). Signed-out users hitting `/editor*`, `/start` or `/settings` go to `/login?next=...`.

---

## 3. User stories and acceptance criteria

Personas: **Maker** (signed-in user editing their portfolio, desktop first, sometimes on a phone), **Visitor** (anyone viewing `/<username>`), **Ritu Raj** (dev/tester).
Priority: **Must** = v1 cannot ship without it. **Should** = section 1.3. **Could** = only if everything else is done.

### 3.1 Account

**S-AU-1 (Must) Sign up.** As a new Maker, I create an account with email and password.
- AC1: Given valid email + password (>= 8 chars), when I submit, then I am signed in and land on `/start`.
- AC2: Invalid email, short password or an already-registered email show an inline error next to the field (announced via `aria-live`), and the form keeps my email.
- AC3: The submit button shows a busy state and cannot double-submit.

**S-AU-2 (Must) Sign in / sign out.**
- AC1: Correct credentials -> `/editor` (or the `next` URL if it is a same-origin path). Wrong credentials -> one generic message "Email or password is incorrect" (no hint which one).
- AC2: The session survives a reload and a browser restart until sign out or expiry.
- AC3: Sign out (in the editor menu and `/settings`) ends the session, clears any locally cached draft for that user, and goes to `/`.
- AC4: Signed-in / signed-out redirects in section 2 hold for every listed route.

**S-AU-3 (Should) Password reset.** "Forgot password?" sends a Supabase reset email; the link opens a "Set new password" form; afterwards I am signed in. The request page always says "If that email has an account, we sent a link" (no account enumeration).

**S-AU-4 (Should) Delete account.** In `/settings`, typing my username (or "delete" if none) confirms; my portfolio row, published page, uploaded files and auth user are removed; `/<username>` returns 404 within 1 minute.

### 3.2 First run: choose a template

**S-ON-1 (Must) Template gallery.** As a new Maker, I start from a template that already looks finished.
- AC1: `/start` shows 4 cards: name, one-line description, best-for tag (e.g. "Designers, illustrators" / "Developers" / "Designers and devs" / "CVs, academics"), and a **live thumbnail**: the real template rendering the shared sample document (section 4.8), scaled down, not interactive, `inert` and `aria-hidden` (the card text is the accessible name).
- AC2: Each card has "Preview" (full-size, scrollable, in a dialog, Esc closes, focus returns) and "Use this template".
- AC3: "Use this template" creates my portfolio from the sample document with `template:` set to that template and opens `/editor`. It happens once: returning to `/start` with a portfolio redirects to `/editor`.
- AC4: Thumbnails reserve their space (no layout shift) and show a neutral skeleton until rendered; a thumbnail that fails to render shows the template name on a plain tile, and "Use this template" still works.
- AC5: Keyboard: cards are reachable in order; Enter on "Use this template" works.

### 3.3 The editor

Layout (Overleaf model): toolbar on top (template switcher, image upload, pop out, save status, publish, menu), **source pane** left, **preview pane** right, draggable divider (keyboard-resizable, min 280px each side), each pane collapsible.

**S-ED-1 (Must) Source view.**
- AC1: CodeMirror 6 with line numbers, soft wrap on, Markdown highlighting in the body and YAML highlighting between the `---` fences, bracket matching, undo/redo (Ctrl/Cmd+Z, Shift+Z / Y), search (Ctrl/Cmd+F).
- AC2: The source pane has an accessible label ("Portfolio source, Markdown"), and Esc then Tab moves focus out of the editor (no keyboard trap).
- AC3: Documents up to 200 KB stay responsive (typing latency not noticeable on a mid-range laptop). Above 200 KB, saving is refused with a clear message.

**S-ED-2 (Must) Live preview.**
- AC1: The preview re-renders **<= 300 ms after I stop typing** (debounced) for the sample document (**Sketchbook: <= 800 ms**), without a full-page flash and keeping its scroll position (Sketchbook: keeps the current spread).
- AC2: The preview is the same renderer as the public page: what I see is what visitors get (checked by DoD diff, section 5).
- AC3: Links inside the preview do not navigate the editor; external links open in a new tab.
- AC4: A device toggle (Desktop / Phone width) resizes the preview frame so I can check the mobile layout.

**S-ED-3 (Must) Click-to-edit on the preview, written back to the source.**
- AC1: Hovering an editable element in the preview shows a subtle outline; clicking it makes it editable in place (caret at the click point).
- AC2: **Editable in v1** = elements whose source is plain text with no inline Markdown: front-matter scalars (name, role, headline, location, availability...), section and entry headings, metadata values (year, role, tags...), plain paragraphs, plain list items, captions, contact heading.
- AC3: When I **commit** (AC4), the change is written back into exactly that source range (other text, comments and formatting untouched) and the source pane scrolls to and briefly highlights it. Nothing is written per keystroke. Markdown-special characters I type (`*`, `_`, `#` at line start, `[`) are escaped; YAML values are re-quoted when needed (e.g. a value containing `: ` or starting with `-`), so the document stays valid. If a value can't be written safely, or the source changed meanwhile, nothing is written and the source cursor jumps there with a message.
- AC4: Enter commits; Shift+Enter (paragraphs only) splits the paragraph into two; Esc reverts that element; blur commits. One commit = one undo step in the source editor. Emptying a metadata value (e.g. `year:`) removes that metadata line.
- AC4b: The headline is editable in place; its `{word}` token shows as a small non-editable chip and is kept. Text the reader sees but that is not literally in the source (defaults like `Hi, I'm {name}.`, formatted dates, generated labels) is jump-to-source.
- AC5: Clicking a **non-editable** element (a paragraph with a link or bold text, an image, a generated label) moves the source cursor to its source line and highlights it instead, so every visible piece of content has a route to its source.
- AC6: Clicking a source line does nothing to the preview in v1 (cursor-follow is Should #4).
- AC7: Images in the preview: clicking selects the image's source line (replacing an image = editing the URL or using upload).

**S-ED-4 (Must) Pop-out editor window.**
- AC1: "Pop out" opens the source view in its own browser window (`/editor/source`); the main window then shows the preview full width with a "Dock editor" button.
- AC2: Typing in the pop-out updates the main preview **<= 300 ms** after a typing pause; click-to-edit in the main preview updates the pop-out source live. Undo history lives in the pop-out.
- AC3: Exactly one window owns the document and saves it (no double saves, no lost keystrokes): closing the pop-out docks the source back into the main window with the latest text and cursor.
- AC4: Closing or reloading the main window shows the pop-out a banner "Main window closed - Reopen preview" (one click reopens `/editor`); its text is still saved.
- AC5: If the browser blocks the pop-up, a message explains how to allow pop-ups and the editor stays docked.
- AC6: Only one pop-out at a time; pressing "Pop out" again focuses the existing one.

**S-ED-5 (Must) Autosave.**
- AC1: Changes save **1.5 s after the last edit**, plus on blur and on `pagehide`; at most one request in flight (later edits queue).
- AC2: The toolbar shows "Saving...", "Saved" (with time on hover), or "Offline - changes kept on this device". Every edit is also mirrored to local storage; on reload, if the local copy is newer than the server copy, it is restored and saved.
- AC3: Leaving with unsaved changes (save failed or pending) triggers the browser's leave warning.
- AC4: Saving never depends on the document being valid: invalid YAML is saved as typed.
- AC5 (moved from Should): If the portfolio was saved from another tab or window since I loaded it, saving stops and a banner offers "Load latest" (undoable) or "Keep mine"; nothing is overwritten silently.

**S-ED-6 (Must) Error tolerance while typing.**
- AC1: Given I am mid-typing invalid YAML (e.g. an unclosed quote), the preview **keeps the last valid render** with a small non-blocking banner "Preview paused: line 7 - unclosed quote", and the source shows an error marker on that line. It resumes as soon as the YAML parses.
- AC2: Valid YAML with content problems never pauses the preview; it renders with defaults and lists **warnings** in a collapsible panel, each with a line number that jumps to the source. Examples: missing `name`, unknown `template` (falls back to `minimal`), unknown enum value (falls back to the default), Sketchbook spread for an unknown project slug, duplicate project slugs (second gets `-2`), section the current template does not show ("Bento does not show 'Education'").
- AC3: Click-to-edit is disabled while the preview is paused (tooltip explains why).
- AC4: Publish is disabled while the YAML is invalid; warnings do not block publishing.
- AC5: Markdown itself never "fails": anything unrecognised renders as plain Markdown in custom sections or is ignored with a warning. Raw HTML in the source is escaped, never executed.
- AC6: A missing or empty front matter still renders (all defaults; warning "Add your name").

**S-ED-7 (Must) Switch template without losing content.**
- AC1: The toolbar template switcher lists the 4 templates with small thumbnails; choosing one rewrites only the `template:` line (one undo step), re-renders the preview and autosaves.
- AC2: Template-specific blocks (`sketchbook:`, `bento:`, `editorial:`, `minimal:`) are kept even when unused; switching A -> B -> A gives back exactly the same document and render.
- AC3: After a switch, the warnings panel lists content the new template does not show (from the matrix in 4.6), so nothing silently disappears.
- AC4: Typing a different value in the `template:` line has the same effect.

**S-ED-8 (Must) Image upload.**
- AC1: "Image" in the toolbar (and drag-drop or paste onto the source pane) uploads JPG, PNG, WebP or GIF up to **5 MB**; the app stores it under my folder in Supabase Storage and inserts `![Describe this image](<url>)` at the cursor with the alt text selected, ready to type over.
- AC2: While uploading, a placeholder line `![Uploading photo.jpg...]()` is shown; on failure it is removed and an error says why (too big, wrong type, network). SVG and other types are refused in v1.
- AC3: Width, height and dominant colour are measured at upload and **encoded in the file name** (`<user-id>/<id>_<w>x<h>_<rrggbb>.<ext>`), so the URL in the source carries them; templates reserve space and show a colour tile while loading (Sketchbook's `aspectRatio`/`color` contract). App sample images use a built-in table. External image URLs also work, with a 4/3 fallback ratio and a neutral tile.
- AC4: Quota: 25 MB per user, checked by the storage upload policy (the last upload may overshoot by at most one file); at quota, upload is refused with a message. Files can only be written or deleted by their owner; public read.
- AC5: Images with the placeholder alt `Describe this image` raise a warning ("Add alt text, line 42").

**S-ED-9 (Must) Editor on a phone.**
- AC1: Below 768px wide, the editor shows **one pane at a time** with a Source | Preview tab switch; no split, no divider, no pop-out (button hidden).
- AC2: Click-to-edit works by tap in the Preview tab; the on-screen keyboard does not cover the edited element (it scrolls into view).
- AC3: Source editing, image upload (from camera roll), template switch, autosave, publish and settings all work at 360x640.
- AC4: Template gallery, sign-in and settings are fully usable at 360px with no horizontal scroll.
- AC5: Tablets and desktops >= 768px get the split layout.

### 3.4 Publishing

**S-PB-1 (Must) Choose a username.**
- AC1: The first Publish asks for a username (prefilled with a valid suggestion from my name); `/settings` can change it later.
- AC2: Rules in 4.9 are checked as I type: format, length, reserved word, taken. Messages are specific ("'admin' is reserved", "Already taken"). Uniqueness is enforced by the database (case-insensitive), not only the UI.
- AC3: Changing the username of a published portfolio moves it: the new URL works immediately and the old one returns 404 (a warning says so before confirming). No redirects in v1.

**S-PB-2 (Must) Publish / unpublish.**
- AC1: Publish snapshots the **current draft** to the public page; later edits stay private until I publish again. The toolbar shows "Published", "Unpublished changes" or "Not published", and a copyable public link.
- AC2: After Publish, `/<username>` shows the new version within 10 s (no stale cache beyond that).
- AC3: Unpublish (in the publish menu, with a confirmation) makes `/<username>` return 404 within 10 s; my draft is untouched and I can publish again.
- AC4: Publish is blocked while YAML is invalid (S-ED-6) or without a username.

**S-PB-3 (Must) Public page.**
- AC1: `/<username>` renders the published snapshot server-side (content in the initial HTML, so link previews and search engines see it) with `<title>`, meta description and Open Graph tags from section 4.3 `site`.
- AC2: Unknown, unpublished or reserved usernames return a real **404** status with a friendly page and a link to `/`.
- AC3: Case-study deep links work inside the page (`/<username>#/work/<slug>`); no other sub-routes in v1.
- AC4: LCP <= 2.5 s on a fast-4G mobile profile for the sample document; CLS < 0.1.
- AC5: A small, removable-in-Later "Made with Portfolio Maker" link sits in the footer (Could: hidden via `footer.credit: no`).

### 3.5 Export

**S-EX-1 (Must) Download as HTML.**
- AC1: "Download HTML" (menu) saves `<username or name>-portfolio.html`: one self-contained file with the template's CSS and JS inlined and the content rendered from the **current draft**.
- AC2: Opened by double-click (`file://`) in Chrome, Firefox and Edge it looks and behaves like the preview (Sketchbook: the book opens and turns). Images stay absolute URLs to Storage (offline images are Later); fonts fall back to system fonts offline.
- AC3: No app chrome, no editor scripts, no Supabase keys or user IDs in the file.

**S-EX-2 (Must) Editorial CV print to PDF.**
- AC1: With `template: editorial`, the toolbar shows "Download PDF", which opens the browser print dialog on the rendered CV (the user saves as PDF).
- AC2: Print CSS: A4 or Letter (`editorial.paper`), sensible margins, no app chrome, links printed as text, no element split across pages, black on white.
- AC3: The sample document prints to **<= 2 pages** on A4 and Letter in Chrome; a warning appears in the editor if `editorial.max_pages: 1` and the CV overflows.
- AC4: Other templates: Could - a basic print stylesheet; no PDF button in v1.

### 3.6 States

**S-ST-1 (Must) Loading, empty and error states.**
- AC1: Every network-bound view has a loading state (skeleton or spinner with text) shown after 300 ms, never a blank screen.
- AC2: Editor load failure (network/server) shows "Couldn't load your portfolio" with Retry; if a local copy exists, it opens read-only with a banner.
- AC3: Empty document (everything deleted) renders a friendly empty preview "Start typing, or restore the sample" with a button that re-inserts the sample (undoable).
- AC4: An empty section (e.g. `## Projects` with no entries) is simply not rendered; no "undefined", empty boxes or broken headings in any template.
- AC5: Auth/session expiry while editing: saves pause, a sign-in dialog appears, the draft is kept locally and saved after sign-in.
- AC6: Image load errors in templates keep the colour tile + "Image unavailable" (Sketchbook S-LOAD-1 behaviour, now for all templates).

### 3.7 Accessibility (applies to the app and all 4 templates)

**S-AX-1 (Must)** WCAG 2.2 AA basics: every control keyboard-operable with visible focus; labelled form fields and buttons; text contrast >= 4.5:1 (UI >= 3:1) in both themes; `prefers-reduced-motion` honoured (Sketchbook keeps its crossfade mode); public pages have one `h1` (the headline), landmark regions, `lang` from `site.lang`, and image `alt` from the source. Save status and errors are announced via a polite live region.

---

## 4. The content model (the contract)

### 4.1 Document shape
One portfolio = **one UTF-8 text document**:

```
---
<YAML front matter: identity, links, template choice, theme, template options>
---
<Markdown body: intro paragraph, then "## Section" blocks>
```

Principles: (1) every visible string lives in the document (no hidden DB fields except username/publish state); (2) **everything is optional except `name`**: missing parts just disappear; (3) the body reads like a normal Markdown CV; (4) template-only options live in a namespaced block (`sketchbook:`, `minimal:`, `bento:`, `editorial:`) that other templates ignore; (5) front-matter keys are `snake_case`; names follow JSON Resume where one exists (noted as JR).

Value types: `text` (one line), `url` (http(s) URL or app-relative path; anything else, e.g. `javascript:`, is dropped with a warning), `bool` (`yes/no/true/false`), `list` (YAML list `[a, b]` or `- a`), `color` (template preset name or `#RRGGBB`), `link` (URL, or Markdown `[Label](url)`; in front matter the Markdown form must be quoted, `resume: "[My CV](https://...)"`, because YAML reads a leading `[` as a list. The editor's YAML error message says exactly this).

### 4.2 Front matter: core fields

| Field | Type | Req. | Default | Notes / JR name |
|---|---|---|---|---|
| `template` | `sketchbook \| minimal \| bento \| editorial` | - | `minimal` | Written by the gallery/switcher. Unknown value -> `minimal` + warning |
| `name` | text | **yes** | - | JR `basics.name`. Missing -> renders "Your Name" + warning |
| `short_name` | text | - | first word of `name` | Small UI spots, Sketchbook signature fallback |
| `role` | text | - | - | JR `basics.label`, e.g. "Product Designer" |
| `headline` | text | - | `Hi, I'm {name}.` | The page `h1`. May contain one `{word}` token (Sketchbook rotating word; other templates insert `sketchbook.rotating_words[0]`, or drop the token) |
| `eyebrow` | text | - | - | Small line above the headline |
| `location` | text | - | - | JR `basics.location` (free text) |
| `pronouns` | text | - | - | |
| `timezone` | text (IANA) | - | - | Reserved; Bento shows local time if set (Could) |
| `availability` | text | - | - | Status pill / stamp, e.g. "Open to freelance from March" |
| `email` | text | - | - | JR `basics.email`. Shown publicly (mailto + Copy). Optional on purpose: privacy |
| `phone` | text | - | - | Editorial CV only |
| `website` | url | - | - | JR `basics.url` |
| `photo` | url | - | first image in `## About` | JR `basics.image`. Avatar / portrait |
| `resume` | link | - | - | "Download CV" link; label default "Download CV" |
| `cta` | `{label, target}` | - | `{label: "See my work", target: projects}` | `target` = a section id (4.4) |
| `hero_image` | url | - | - | Optional large intro image (Bento intro card, Sketchbook `hero.media`) |
| `links` | map `network: url` | - | - | JR `basics.profiles`, written as a map for easy typing, e.g. `github: https://...`. Order kept. Known keys get an icon: `github, gitlab, linkedin, x, bluesky, mastodon, instagram, dribbble, behance, vimeo, youtube, figma, medium, substack, website`. Any other key = its own label + generic icon (e.g. `Are.na: https://...`) |
| `theme.mode` | `auto \| light \| dark` | - | `auto` | `auto` follows the visitor's OS. Editorial CV ignores (always light) |
| `theme.accent` | color | - | template default | Per-template presets listed in 4.5 |
| `site.title` | text | - | `{name} - {role}` | `<title>`, og:title |
| `site.description` | text | - | intro paragraph, first 160 chars | meta description |
| `site.lang` | text (BCP 47) | - | `en` | `<html lang>` |
| `site.og_image` | url | - | `hero_image` or `photo` | Social preview |
| `site.favicon` | url | - | template default | |
| `footer.note` | text | - | - | |
| `footer.copyright` | text | - | `name` | Rendered "(c) <year> <copyright>" |
| `ui` | map | - | template defaults | Override any template label, keys are the template's label keys in `snake_case` (e.g. `open_book: Open my book`). Unknown keys -> warning |

Derived, not typed: canonical URL (from username), "last updated" (from publish time), theme-color meta (from template + mode).

### 4.3 Markdown body: sections
- Text before the first `##` is the **intro** (hero subline). One or two short paragraphs.
- Each `## Heading` starts a **section**. Its id comes from the heading text (case-insensitive) or an explicit `{#id}` suffix: `## Things I've made {#projects}`. The heading text is the visible label; **document order is display order**; deleting a section hides it (no `visible` flags). Nav menus are generated from section order.

| Section id | Recognised headings | Content rules |
|---|---|---|
| `about` | About, About me, Bio | Paragraphs = bio (inline links/bold allowed). First image = portrait (if `photo` unset). A bullet list of `Label: value` items = personal facts |
| `now` | Now, Currently | Paragraphs and/or bullets |
| `projects` | Projects, Work, Selected work, Portfolio, Case studies | Optional intro paragraph, then one `###` **entry** per project (4.4) |
| `experience` | Experience, Work experience, Career | One `###` entry per role (4.4) |
| `education` | Education | One `###` entry per school (4.4) |
| `skills` | Skills, Stack, Tools, Skills & tools | Bullets `- Group: item, item, item` (JR `skills[].name` + `keywords`). A bullet without `Group:` = an ungrouped list of items |
| `contact` | Contact, Get in touch, Say hello | Optional `### Heading` (default "Get in touch"), paragraphs = invitation text, a paragraph starting `P.S.` = postscript. Email and links come from front matter |
| custom | anything else | Rendered as plain Markdown by templates that support it (4.6); id = slugified heading |

A `#` (h1) in the body is treated as `##` with a warning (the headline lives in front matter). Two sections with the same id: the second is treated as custom + warning.

### 4.4 Entries: projects, experience, education
An **entry** is a `###` heading followed, **on the very next lines**, by optional **metadata lines** `key: value`, ending at the first blank line. Then the entry's Markdown content. The block exists only if the **first** line after the heading matches the metadata pattern. If a later line in that block does not match, that line and the rest of the block become the summary paragraph, with a warning "Add a blank line between metadata and summary (line N)"; no text is dropped. This is the one rule users must learn, and the sample teaches it by example.

```markdown
### Tandem Banking App
year: 2025
role: Product designer
discipline: Product
tags: Mobile, Design system, Research
cover: ![Three phone screens showing a shared budget](/samples/tandem-cover.svg)
link: [Case study](https://example.com)
Timeline: 12 weeks

Redesigning shared accounts for couples and housemates, cutting setup time in half.

The rest is the full case study, in normal Markdown...
```

Parsing rules (all entries):
- A metadata line matches `^[A-Za-z][A-Za-z0-9 &/_-]{0,30}:\s+\S` . Keys are matched case-insensitively. A heading with no metadata lines is valid.
- **Unknown keys become facts**, in order, label as typed: `Timeline: 12 weeks`, `Team: 2 designers`. (Replaces the `facts` body block.)
- `link:` may repeat; value is a URL (label "Visit") or `[Label](url)`.
- Lists in values are comma-separated. Bools: `yes/no/true/false`.

**Project keys** (JR `projects[]`):

| Key | Type | Default | Notes |
|---|---|---|---|
| `year` | text | - | `2025` or `2024-2025`. Sketchbook stamps/date default |
| `role` | text | - | JR `roles` |
| `client` | text | - | JR `entity` |
| `discipline` | text | `Projects` | One per project. Sketchbook Contents grouping + filters |
| `tags` | list | - | JR `keywords` |
| `cover` | image (`![alt](url)` or url) | first image in the entry | Missing everywhere -> template colour tile |
| `link` | link, repeatable | - | JR `url` (first link) |
| `slug` | `a-z0-9-` | slugified title | Deep links `#/work/<slug>`, Sketchbook spread key. Duplicate -> `-2` + warning |
| `featured` | bool | `yes` | `no` = left out of grids/books (Bento: also not a big card) |
| anything else | text | - | Fact |

**Summary** = the first paragraph after the metadata (JR `description`). **Case-study body** = everything after it, mapped to the Sketchbook block types: `####` -> heading; paragraph -> text (inline links kept); a paragraph holding one image -> image (`![alt](url "caption")`: the title is the caption); a paragraph holding 2-6 images on consecutive lines -> gallery (2 or 4 images: 2 columns, else 3); `>` blockquote whose last line starts with `--` or an em dash -> quote + cite; bullets / numbered list -> list (a `####` directly above becomes its title); unknown Markdown (tables, code) -> rendered as plain Markdown.

**Experience keys** (JR `work[]`): heading = organisation (JR `name`); `role` (alias `position`), `dates`, `location`, `link`. Content: paragraphs = summary, bullets = highlights (JR `highlights`).
**Education keys** (JR `education[]`): heading = institution; `degree` (JR `studyType` + `area` as one text), `dates`, `location`, `link`, `score` (optional, Editorial CV only). Content as experience.
**`dates`** = `<start> - <end>` with `-`, en dash or `to` as separator (surrounded by spaces); each side `YYYY`, `YYYY-MM` or `Mon YYYY`; end `present`/`now`/`current` or omitted = Present (label `ui.present`). Order = document order (newest first by convention, not sorted).

### 4.5 Template option blocks (all optional; ignored by other templates)

```yaml
sketchbook:
  cover_title: Alex Morgan          # default name
  cover_subtitle: a working journal # default "sketchbook"
  cover_year: Vol. 2026             # default "Vol. <current year>"
  cover_color: indigo               # indigo | oxblood | olive | #RRGGBB  (default: theme.accent if a colour, else indigo)
  band_color: vermilion             # vermilion | mustard | black | #RRGGBB
  owner_line: This sketchbook belongs to
  auto_open: yes                    # open the cover once per session
  start_at: cover                   # cover | contents
  wheel_turns: yes
  rotating_words: [products, interfaces, websites]   # fills {word} in headline
  signature: Alex                   # default short_name
  about_doodles: [cup, sun]         # max 3
  filters: yes                      # filter chips in the plain list view
  filter_order: [Product, Branding] # default: order of first appearance
  spreads:                          # per project, keyed by project slug
    <slug>:
      layout: collage               # collage | polaroids | hero | screens (default auto)
      paper: dot                    # dot | grid | ruled | plain (default auto)
      date: March 2025              # default year
      tape: kraft                   # mint | pink | mustard | kraft
      highlight: more legible       # exact phrase from the summary
      note: 10 weeks · 2 designers  # sticky note (default: first fact)
      doodles: [star, swirl]        # max 3
      stickers:                     # max 3
        - { text: "2025", shape: circle, color: mustard }   # shape: circle|star|label|stamp
      annotations:                  # max 3; target = image index (0-based) or "title"
        - { text: the sleeve that started it all, target: 0, arrow: curve-left }
      images:                       # default: cover + entry images, de-duplicated
        - { src: /samples/x.svg, alt: "...", frame: tape, caption: first sleeve }  # frame: tape|polaroid|pin|clip|device|plain

minimal:
  spotlight: yes                    # cursor spotlight on desktop (off under reduced motion)
  # theme.accent presets: theme.accent = teal (default) | amber | violet | #RRGGBB

bento:
  featured: [tandem-banking-app]    # project slugs shown as large cards (max 3; default: first 2 featured)
  show_map: yes                     # location card (text + simple static map art; no map API)
  # theme.accent presets: theme.accent = lime (default) | coral | sky | #RRGGBB

editorial:
  paper: a4                         # a4 | letter
  max_pages: 2                      # 1 | 2 (warning if the print overflows)
  show_projects: yes                # projects as a compact "Selected projects" list
  show_photo: no
  # theme.accent presets: none (black only); theme.accent ignored
```
(The `# theme.accent presets` comments list the accent values each template accepts. Sketchbook presets are the `cover_color` names.) Validation follows the Sketchbook validator rules (enums fall back with a warning naming the line).

### 4.6 Template x field matrix
Y = shown, - = ignored (warning after switching, S-ED-7 AC3), (n) = note.

| Field / section | Sketchbook | Minimal Developer | Bento Grid | Editorial CV |
|---|---|---|---|---|
| name, role, headline | Y | Y | Y | Y (headline as summary line) |
| `{word}` rotation | Y (animates) | first word | first word | first word |
| intro | Y | Y | Y (intro card) | Y |
| location, pronouns, availability | Y | Y | Y (own cards) | location only |
| email, links | Y | Y (sidebar icons) | Y (links card) | Y (header line, as text) |
| phone | - | - | - | Y |
| photo / portrait | Y (polaroid) | - | Y | if `show_photo` |
| resume | Y (back pocket) | Y | Y | - (it is the CV) |
| hero_image, cta | Y | cta only | Y | - |
| About (bio, facts) | Y | Y (bio; facts -) | Y (bio card, facts card) | bio as "Profile" |
| Now | - | Y | Y (now card) | - |
| Projects: summary, cover, tags | Y (spreads) | Y (list rows, cover thumbnails) | Y (cards) | Y (title, year, role, summary; no images) |
| Projects: case-study body | Y (insert) | Y (dialog) | Y (dialog) | - |
| Facts (unknown keys) | Y (insert + sticky note) | Y (dialog) | Y (dialog) | - |
| Experience | Y | Y | Y (compact card) | Y (with highlights) |
| Education | - (Later) | Y | - | Y |
| Skills | Y (stickers) | Y | Y (stack card) | Y |
| Contact (heading, text) | Y (letter + postcard) | Y | Y (contact card) | - (email in header) |
| Contact P.S. | Y (postscript) | as text | as text | - |
| Custom sections | - | Y | Y (text card) | Y |
| theme.mode | Y | Y | Y | - (light) |
| theme.accent | Y (cover colour) | Y | Y | - |
| footer | Y (colophon) | Y | Y | - |
| template block | `sketchbook:` | `minimal:` | `bento:` | `editorial:` |

### 4.7 Where every `content.js` field went (Sketchbook adapter)
The Sketchbook keeps reading a `window.CONTENT` object; an adapter builds it from the parsed document.

| `content.js` | New home |
|---|---|
| `book.*` | `sketchbook.*` (snake_case) |
| `site.title/description/lang/favicon/ogImage` | `site.*`; `site.url`, `themeColor` derived |
| `person.name/shortName/role/location/availability/email/pronouns/timezone` | core front matter |
| `sections[]` (order, visible, label) | `##` section order, presence and heading text |
| `nav[]` | generated from sections (label = heading) |
| `hero.eyebrow/headline/rotatingWords/subline/cta/media` | `eyebrow`, `headline`, `sketchbook.rotating_words`, intro, `cta`, `hero_image` |
| `work.intro` / `filterOrder` / `showFilters` | intro paragraph of `## Projects` / `sketchbook.filter_order` / `sketchbook.filters` |
| `projects[].id` | dropped: `slug` is the key |
| `projects[].slug/title/year/role/client/discipline/tags/featured/cover/links` | entry heading + metadata |
| `projects[].order` | document order |
| `projects[].summary` | first paragraph |
| `projects[].body[]` (heading, text, image, gallery, quote, list) | Markdown body (4.4) |
| `body facts` block | unknown metadata keys |
| `image.size` (inline/wide/full) | dropped: the template decides (decision D-PM-6) |
| `image.aspectRatio` / `color` | recorded at upload (S-ED-8 AC3); external images fall back to 4/3 |
| `image.caption` / `alt` / `decorative` | image title / alt / empty alt `![](...)` |
| `projects[].spread.*` | `sketchbook.spreads.<slug>.*` |
| `about.portrait/paragraphs/facts/doodles` | first image / paragraphs / `Label: value` bullets / `sketchbook.about_doodles` |
| `about.resume` | `resume` |
| `experience[]` (organisation, role, start, end, location, summary, href) | `## Experience` entries (`dates` holds start/end, `link` = href) |
| `skills[]` (group, items) | `## Skills` bullets |
| `contact.heading/text/email/socials/postscript/signature` | `### heading`, paragraphs, `email`, `links`, `P.S.` paragraph, `sketchbook.signature` |
| `footer.note/copyright/updated` | `footer.*`; `updated` = publish date |
| `ui.*` | `ui.*` (snake_case keys), defaults built in |

### 4.8 The sample document (every new portfolio starts from this)
Same sample for all 4 templates, so the gallery thumbnails and switching show the same person. Images are app-hosted placeholder SVGs under `/samples/` with a visible "PLACEHOLDER" mark (Ritu Raj creates them, reusing the parent folder's set where they fit).

```markdown
---
template: sketchbook
name: Alex Morgan
short_name: Alex
role: Product Designer & Front-end Developer
headline: I design and build calm, useful {word}.
location: Lisbon, Portugal
pronouns: they/them
availability: Open to freelance from March
email: hello@example.com
resume: /samples/cv.pdf
links:
  github: https://example.com/github
  linkedin: https://example.com/linkedin
  dribbble: https://example.com/dribbble
theme:
  mode: auto
site:
  description: Placeholder portfolio of Alex Morgan, a product designer who also writes front-end code.
footer:
  note: Placeholder footer note. Replace everything here with your own words.
sketchbook:
  cover_subtitle: a working journal
  cover_color: indigo
  band_color: vermilion
  rotating_words: [products, interfaces, tools, websites]
  about_doodles: [cup, sun]
  spreads:
    northwind-coffee-rebrand:
      layout: collage
      paper: dot
      tape: kraft
      date: March 2025
      highlight: more legible
      stickers:
        - { text: "2025", shape: circle, color: mustard }
      annotations:
        - { text: the sleeve that started it all, target: 0, arrow: curve-left }
    tandem-banking-app:
      layout: screens
      paper: grid
      note: setup 9 -> 4 min
bento:
  featured: [tandem-banking-app, quiet-docs]
editorial:
  paper: a4
  max_pages: 2
---

Placeholder intro. I'm a designer who also writes the front-end, usually in small teams. Currently independent, previously at a studio you might know.

## About

![Placeholder portrait of Alex Morgan](/samples/portrait.svg)

Placeholder bio. I move between product design, design systems and front-end code, and I care most about the small details that make software feel calm.

Before going independent I spent four years at [Studio Placeholder](https://example.com).

- Currently: Learning letterpress
- Reading: Placeholder book title
- Based in: Lisbon

## Now

Placeholder: building a small design-system kit for non-profits, and cycling to work every day.

## Projects

A handful of projects from the last few years.

### Tandem Banking App
year: 2025
role: Product designer
discipline: Product
tags: Mobile, Design system, Research
cover: ![Placeholder: three phone screens showing a shared budget](/samples/tandem-cover.svg)
link: [Case study](https://example.com)
Timeline: 12 weeks
Team: 3 designers, 6 engineers

Redesigning shared accounts for couples and housemates, cutting setup time in half.

Placeholder overview of the brief, the constraints and my role across research and UI.

![Placeholder: onboarding screen](/samples/tandem-1.svg)
![Placeholder: shared balance screen](/samples/tandem-2.svg)
![Placeholder: split payment screen](/samples/tandem-3.svg)

#### Outcomes
- Placeholder: setup time down from 9 to 4 minutes in testing.
- Placeholder: 32 components contributed to the design system.

### Northwind Coffee Rebrand
year: 2025
role: Brand designer (lead)
client: Northwind Coffee (placeholder)
discipline: Branding
tags: Identity, Packaging, Type
cover: ![Placeholder: coffee bag with a rounded serif wordmark on terracotta](/samples/northwind-cover.svg)
Timeline: 10 weeks

A warmer, more legible identity for a small-batch roaster, from wordmark to cup sleeves.

Placeholder paragraph. We started with [a week in the roastery](https://example.com) to see how the brand is really used.

![Placeholder: wordmark explorations on a grid](/samples/northwind-1.svg "Early wordmark explorations.")

> Placeholder quote: it finally looks like the coffee tastes.
> -- Owner, Northwind

### Quiet Docs
year: 2024
role: Designer and developer
discipline: Open source
tags: TypeScript, Static sites, Accessibility
cover: ![Placeholder: a documentation page with a calm sidebar](/samples/quietdocs-cover.svg)
link: [GitHub](https://example.com/github)
link: [Live demo](https://example.com)

A tiny documentation-site generator that turns a folder of Markdown into an accessible, fast site.

Placeholder: why I built it, the design decisions, and what 400 GitHub stars taught me about writing READMEs.

### Night Garden
year: 2023
role: Illustrator
discipline: Illustration
tags: Editorial illustration, Print
cover: ![Placeholder: moonlit leaves and moths in dark blue](/samples/nightgarden-cover.svg)

Twelve nocturnal botanical illustrations for a seasonal riso print run.

![Placeholder: moth on a fern](/samples/nightgarden-1.svg)
![Placeholder: night-blooming flower](/samples/nightgarden-2.svg)

## Experience

### Independent
role: Product designer & developer
dates: 2023 - present
location: Lisbon

Product and front-end work for small companies and cultural clients.

### Studio Placeholder
role: Senior Product Designer
dates: 2019-04 - 2023-01
location: London
link: https://example.com

- Led the design system used across six client products.
- Mentored two junior designers.

### Example Product Co.
role: Product Designer
dates: 2017-09 - 2019-03
location: Remote

## Education

### Placeholder School of Design
degree: BA Communication Design
dates: 2013 - 2016
location: Porto

## Skills

- Design: Product / UI, Design systems, Prototyping, Illustration
- Code: HTML, CSS, TypeScript, React
- Tools: Figma, Blender, Procreate

## Contact

### Let's make something.

Placeholder: I'm taking on a small number of projects for spring.

P.S. Open to freelance from March.
```

Sample checks (in the DoD): it parses with **zero warnings**; Sketchbook shows 4 spreads in >= 3 layouts (2 explicit, 2 auto); Editorial CV prints in <= 2 A4 pages; Bento shows 2 large cards; Minimal shows all sections.

### 4.9 Usernames
- Pattern `^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$`: 3-30 chars, lowercase letters, digits and single hyphens, not starting/ending with a hyphen, no `--`. Input is lower-cased and trimmed as typed.
- Unique, case-insensitive, enforced by a DB unique constraint + check; reserved names enforced in the DB too.
- **Reserved:** `login, logout, signin, sign-in, signup, sign-up, register, auth, callback, verify, reset, reset-password, forgot-password, account, settings, profile, dashboard, editor, edit, start, new, preview, publish, templates, template, samples, api, admin, administrator, root, system, app, www, mail, email, support, help, docs, about, terms, privacy, legal, contact, pricing, blog, status, health, download, export, static, assets, public, images, img, fonts, css, js, cdn, _next, _vercel, vercel, supabase, null, undefined, me, user, users, u, p, portfolio, portfolios, robots, sitemap, favicon`. Any username matching a top-level app route added later must be added here first.

---

## 5. Definition of Done (v1)

Tested in latest Chrome, Firefox and Safari (desktop 1440x900) and Chrome Android / iOS Safari emulation at 360x640 and 390x844.

**Product**
- [ ] Every Must story's ACs pass (Ritu Raj's checklist, one line per AC).
- [ ] End-to-end on production: sign up -> gallery -> edit name, headline, one project, upload one image -> publish -> open `/<username>` signed out -> unpublish -> 404. Done in <= 10 min by someone who has not seen the app (G1).
- [ ] The sample document parses with 0 warnings and renders in all 4 templates; switching through all 4 and back returns the identical document (G2).
- [ ] Pop-out: 2 minutes of mixed typing in the pop-out and click-to-edit in the preview, then dock: no lost or duplicated characters; saved text equals the visible text (G3).
- [ ] Offline test: go offline, type, reload: draft restored from local copy and saved when back online. Invalid YAML mid-typing: preview pauses with line number, never blanks (G4).
- [ ] Preview vs public page: same document, same template -> visually identical (screenshot compare at 1440 and 390 wide) (G5).
- [ ] Download HTML opens from `file://` in Chrome, Firefox and Edge for all 4 templates; contains no keys or user IDs.
- [ ] Editorial CV sample prints to <= 2 pages on A4 and Letter.

**Platform**
- [ ] Deployed on **Vercel** (team `ritu-raj-singhs-projects`); production URL works; env vars set in Vercel, not in code.
- [ ] Code on **GitHub** in public repo `rituraj199605/portfolio_maker`, with a README (what it is, local setup, env var names, how to add a template).
- [ ] **Supabase:** schema in versioned migrations; **RLS enabled on every table** with policies: owner-only read/write on drafts; public read only of published pages; usernames readable only via an availability check. Storage bucket: owner-only write/delete under the user's folder, public read. Supabase security advisor shows no errors.
- [ ] RLS tested by hand: user B cannot read or write user A's draft or files via the API with B's session; anon cannot read any draft.
- [ ] **No secrets committed:** only the publishable key client-side; `.env.local` git-ignored; a repo-wide search for `service_role`, `sb_secret`, and the key values finds nothing.
- [ ] **Figma:** a file with the **4 templates** as editable designs, each a desktop (1440) and mobile (390) frame, rendering the sample document; link added to the README.

**Quality**
- [ ] Accessibility (S-AX-1): keyboard-only run of sign up -> edit -> publish; axe: 0 serious/critical violations on `/`, `/login`, `/start`, `/editor` and the public page in all 4 templates (both themes where applicable); reduced motion respected.
- [ ] Public page LCP <= 2.5 s (fast 4G mobile, sample doc), CLS < 0.1. No console errors on any route.
- [ ] Security: raw HTML in the source is escaped; `javascript:` and other non-http(s) URLs dropped; images limited to JPG/PNG/WebP/GIF <= 5 MB; the preview runs isolated from the editor's session (no access to auth tokens from template code).
- [ ] Sign-off: Ritu Raj (checklist), Rishab (visual QA of 4 templates against his specs, Sketchbook quality unchanged from the parent folder), Raj (product acceptance against G1-G5).

---

## 6. Decisions (proposed by Raj, to confirm with Rishab)

| # | Decision | Alternatives | Reason |
|---|---|---|---|
| D-PM-1 | One portfolio per user in v1 | Many per user | Halves the data model and UI; one URL per username anyway |
| D-PM-2 | Template choice is stored **in the document** (`template:`) | DB column only | Source is the single truth; Download HTML and future import round-trip it. The DB may mirror it |
| D-PM-3 | Publish = snapshot of the draft | Live edits go public | Users must be able to experiment safely |
| D-PM-4 | Username asked at first publish, not at sign-up | At sign-up | Less friction before the "wow" moment |
| D-PM-5 | Entry metadata as `key: value` lines under `###`; unknown keys become facts | Per-entry YAML blocks; pipe-separated lines; all projects in front matter | Most typeable, reads naturally in plain Markdown, no indentation rules |
| D-PM-6 | Image size (inline/wide/full) is decided by the template | Custom Markdown attribute syntax | Keeps standard Markdown; the 4 templates lay images out differently anyway |
| D-PM-7 | Sketchbook spread options in front matter keyed by slug | Inline in each entry | Keeps the body clean and template-neutral; renaming a slug raises a warning |
| D-PM-8 | Click-to-edit v1 = plain-text elements only; rich elements jump to source | Full inline rich editing | Writing formatted inline edits back into Markdown is the riskiest part; this keeps 100% of content reachable |
| D-PM-9 | Each template is a single page; case-study bodies open in an in-page dialog | Per-project sub-routes | No route collisions under `/<username>`, and the HTML download stays one file |

**Rishab's review (v1.1):** D-PM-1, 2, 3, 4, 6, 7, 9 agreed as written. D-PM-5 agreed, with the first-line rule added to 4.4. D-PM-8 agreed, with the headline `{word}` chip and commit-on-Enter/blur (S-ED-3). Answers to section 7 are in `design-spec.md` section A.1.

---

## 7. Open questions for Rishab

1. **Template rendering contract.** My default: every template is a pure function `render(parsedPortfolio) -> { html, css, js }`, used identically for the editor preview (sandboxed iframe), the server-rendered public page and the HTML download. The Sketchbook builds its DOM client-side from `window.CONTENT`; does it fit this contract (static shell + its JS), and is its public page then SEO-acceptable (S-PB-3 AC1)?
2. **Source mapping for click-to-edit.** Proposal: the parser keeps source offsets for each editable node and templates emit `data-src="start:end"` on the element. This must survive the Sketchbook's JS-built pages and the adapter in 4.7. Feasible in one build session, or should Sketchbook ship with "click jumps to source" only (no in-place editing) in v1?
3. **Draft vs published storage.** RLS is row-level, so a public-read policy on the drafts table would expose unpublished text. Default: a separate `published_pages` table (username, template, rendered input, published_at) with public select, written only through a publish RPC. Agree, and do we store the rendered HTML or re-render on request?
4. **Image metadata.** Default: width/height/dominant colour computed client-side at upload and stored in an `assets` table; the renderer gets a URL -> metadata map. OK, or encode it in the file path?
5. **Email confirmation.** Supabase's built-in SMTP only sends a few emails per hour, which would block sign-ups. Default: confirmation **off** in v1 (anyone can register any address; acceptable for a free tool), password reset as Should within the SMTP limit, custom SMTP Later. Agree?
6. **Pop-out sync model.** Default: single owner (the window holding the CodeMirror state saves); the other window sends edit intents over `BroadcastChannel`. Who owns the document when the source is popped out: the pop-out (my AC) or always the main window?
7. **Publish freshness.** S-PB-2 needs changes live within 10 s. Dynamic SSR with a short cache, or on-demand revalidation triggered by publish? Your call on what is simplest on Vercel Hobby.
