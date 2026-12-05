# EatCode.io — Work Summary Log

> Rule: every response ends with a summary of what was done and which files
> changed, and that summary is appended here.
>
> Code-specific summaries live in `CODE_SUMMARY.md`.

## 2026-12-05 — Overall summary (full session)

- **Reading UX redesign:** simplified article header (thin progress bar, icon-only bookmark star, no heavy pills); reading mark auto-advances to furthest line read, is draggable to correct without scrolling to top, with a floating Resume pill only when off-screen; expanded highlight/pen/markdown colour palettes.
- **Notes rework:** highlight-attached notes and the separate notes panel were replaced by standalone notes — right-click/long-press a paragraph → "Add Note" — anchored to that block and rendered inline as full Markdown. Notes are local-first (localStorage) and sync to Postgres per user via the existing `notes` annotation API; legacy panel notes are migrated onto the block instead of dropped. Note text is excluded from text-offset math, so highlights/progress never shift.
- **iOS-style note UI:** SF/system font, frosted-glass 20px-radius cards, yellow Notes-style icon chip, blue capsule Save, system-red Delete, native-feeling frosted context menu.
- **Content format decision:** moved articles from raw Markdown to a TipTap visual editor (toolbar, colours, tables, paste/drag images) saving HTML in the same `content` field; untouched Markdown still renders, opening one converts it one-way; problems stay Markdown. BlockNote/Notion-style was considered and deferred (TipTap chosen; hybrid BlockNote-on-HTML proposed later, user dismissed the choice).
- **Upload API:** `POST /api/upload` (admin only, 5MB, JPEG/PNG/WebP/GIF/AVIF, SVG excluded) storing into `server/uploads` served at `/uploads`; editor compresses to JPEG ≤1600px before upload with data-URL fallback. Everything remains 100% free (MIT libraries: TipTap core, multer, unified/remark; local disk + Neon free tier; no paid services).
- **SOLID migration:** script `server/scripts/migrate-solid-to-html.mjs` created and run — 5 SOLID articles converted Markdown → HTML in the DB, JSON backup saved to temp first, idempotent with `--dry-run`.
- **Code readability overhaul:** dark editor-style blocks on all surfaces, no mid-token wrapping (horizontal scroll), syntax highlighting (rehype-highlight/lowlight) on Markdown, HTML-converter, and notes paths, language label + Copy button, bigger 15px JetBrains Mono with ligatures.
- **PRs:** #9 (per-article notes v1, bookmarks, palettes) merged; #10 (standalone notes + iOS UI) merged; #11 (TipTap editor + upload API) open and mergeable on `feat/tiptap-editor-upload-api`. Code-readability changes are built but uncommitted on that branch pending user's local test.
- **Standing rules:** assistant does not test the app in-browser (user tests locally first, then commit); everything used must be free; every response ends with a summary + files changed, logged in this file.

### Files changed (full session)

- `client/src/components/MarkdownContent.jsx` — highlights, standalone inline notes, HTML converter, CodeBlock + highlighting, fonts
- `client/src/components/ArticleView.jsx` — simplified header, auto-tracking draggable reading mark, progress bar, note hint
- `client/src/components/TipTapEditor.jsx` — new visual editor (toolbar, palettes, image paste/drop/upload)
- `client/src/components/ArticleNotes.jsx` — deleted (panel replaced by inline notes)
- `client/src/pages/Admin.jsx` — TipTap editor for articles, image manager retained for problems
- `client/src/utils/textPosition.js` — text walkers ignore note UI
- `client/src/utils/contentFormat.js`, `client/src/utils/markdownToHtml.js` — new: HTML detection + Markdown→HTML conversion
- `client/src/utils/annotations.js` — notes annotation prefix restored
- `client/src/index.css` — `.font-code`/`.font-ios`, hl-noted layer, TipTap editor styles, code-block overrides
- `client/index.html` — JetBrains Mono font link
- `client/package.json`, `client/package-lock.json` — TipTap, unified/remark pipeline, rehype-highlight, lowlight
- `server/index.js` — upload route mount + `/uploads` static serving
- `server/routes/uploadRoutes.js` — new upload API
- `server/scripts/migrate-solid-to-html.mjs` — new SOLID migration script (run; DB updated)
- `server/package.json`, `server/package-lock.json` — multer
- `server/.gitignore` — restored original ignores + uploads rules; `server/uploads/.gitkeep` added
- `client/build/**` — rebuilt production assets (tracked)
- `SUMMARY.md` — this log
- Database: 5 SOLID articles migrated to HTML (backup in OS temp)

## 2026-12-05 — Code summary separated + sidebar hierarchy

- Code summaries moved to `CODE_SUMMARY.md`; `SUMMARY.md` now holds the overall log only (pointer added in the intro).
- Sidebar hierarchy fixed: main section headers are now 13px bold uppercase with wider tracking and stronger colour; sub-menu guide items are indented 16px behind a vertical guide line at 15px — a clear indentation and font-size difference between main groups and their items (applies to desktop sidebar and mobile drawer). Verified by production build only; uncommitted pending local test.

### Files changed

- `CODE_SUMMARY.md` — created with the code readability entries, plus sidebar entry
- `SUMMARY.md` — code sections removed, pointer added, this entry appended
- `client/src/components/TrackDocs.jsx` — sidebar group/item classes (see CODE_SUMMARY.md)
- `client/build/**` — rebuilt production assets

## 2026-12-05 — Sidebar: active group stays open, main header +2px

- The group containing the active article is always expanded in the sidebar: an effect adds it to `openGroups` whenever the selection changes, and the render pins it expanded even if manually toggled. Other groups still collapse/expand freely.
- Sidebar main (section) headings increased from 13px to 15px (+2px), still bold uppercase — distinct from the 15px regular indented guide items by weight/case/indent.
- Verified by production build only; uncommitted pending local test.

### Files changed

- `client/src/components/TrackDocs.jsx` — active-group open effect + expanded pin, main header text 13px → 15px
- `client/build/**` — rebuilt production assets
- `SUMMARY.md` — this entry appended

## 2026-12-05 — Sidebar font size decreased a bit

- Sidebar section headers 15px → 14px and guide items 15px → 14px (hierarchy kept via weight/case/indent). Verified by production build only; uncommitted pending local test.

### Files changed

- `client/src/components/TrackDocs.jsx` — sidebar header/item text 15px → 14px
- `client/build/**` — rebuilt production assets
- `SUMMARY.md`, `CODE_SUMMARY.md` — entries appended

## 2026-12-05 — Article body text increased

- Main article body text increased by 2px: 17px → 19px on mobile, 18px → 20px on ≥sm screens. Verified by production build only; uncommitted pending local test.

### Files changed

- `client/src/components/ArticleView.jsx` — body text classes text-[17px] sm:text-lg → text-[19px] sm:text-[20px]
- `client/build/**` — rebuilt production assets
- `SUMMARY.md`, `CODE_SUMMARY.md` — entries appended

## 2026-12-05 — Sidebar redesign

- Modern docs-style sidebar: header with compact title + count pill and circular icon buttons; pill search with magnifier icon; section headers as small bold uppercase labels with rotating chevron and muted count badge; guide items indented behind a guide line with numbered chips, pill rows, an emerald indicator bar + soft background on the active guide; bookmark stars reveal on hover (desktop) / stay faintly visible (touch); desktop panel gets rounded-2xl corners and the Topics toggle buttons become pills.
- Behaviour unchanged (toggle/search/bookmarks/resize/collapse, active group pinned open). Verified by production build only; uncommitted pending local test.

### Files changed

- `client/src/components/TrackDocs.jsx` — sidebar header/search/nav/group/item/aside classes and markup
- `client/build/**` — rebuilt production assets
- `SUMMARY.md`, `CODE_SUMMARY.md` — entries appended

## 2026-12-05 — Sidebar surrounding spacing removed/tightened

- Removed excess padding/margin around the sidebar: article gap lg:gap-5 → lg:gap-3, header px-4/pt-4/pb-3 → px-3/pt-3/pb-2.5, nav px-3/py-3 → px-2/py-2. Hierarchy indentation inside the sidebar unchanged. Verified by production build only; uncommitted pending local test.

### Files changed

- `client/src/components/TrackDocs.jsx` — root gap, sidebar header/nav padding classes
- `client/build/**` — rebuilt production assets
- `SUMMARY.md`, `CODE_SUMMARY.md` — entries appended

## 2026-12-05 — Sidebar default width full + persisted

- Sidebar now opens at full width by default (420px, still capped at 40% of the viewport) instead of 260px, and a dragged width is remembered in localStorage (`eatcode-docs-sidebar-width`) across reloads. Verified by production build only; uncommitted pending local test.

### Files changed

- `client/src/components/TrackDocs.jsx` — sidebarWidth init (stored ?? 420, clamped) + persistence effect
- `client/build/**` — rebuilt production assets
- `SUMMARY.md`, `CODE_SUMMARY.md` — entries appended

## 2026-12-05 — LinkedIn cover photo captured

- Captured a real screenshot of the app (SOLID track → Dependency Inversion article, redesigned sidebar + article header) via the in-app browser and saved it as `eatcode-linkedin-cover.jpg` in the repo root for use as the LinkedIn Featured section thumbnail. No code changes.

### Files changed

- `eatcode-linkedin-cover.jpg` — new cover/thumbnail image (untracked asset, not committed)
- `SUMMARY.md` — this entry appended

## 2026-12-05 — LinkedIn cover switched to AI section

- Replaced the cover photo with a real screenshot of the Agentic AI track (LangChain Basics article, full phase curriculum 1–5B visible in the sidebar) — better targeted at AI recruiters. Saved over `eatcode-linkedin-cover.jpg`. No code changes.

### Files changed

- `eatcode-linkedin-cover.jpg` — updated cover image (Agentic AI section; untracked asset, not committed)
- `SUMMARY.md` — this entry appended

## 2026-12-05 — LinkedIn cover switched to RAG guide

- Replaced the cover photo with a real screenshot of the "Core RAG pipeline" guide (Phase 5A, RAG Architecture & Patterns) — sidebar shows the RAG guide list and the article tags (LangChain · RAG · Pipeline · LCEL · Citations). Saved over `eatcode-linkedin-cover.jpg`. No code changes.

### Files changed

- `eatcode-linkedin-cover.jpg` — updated cover image (RAG guide; untracked asset, not committed)
- `SUMMARY.md` — this entry appended

## 2026-12-05 — Pushed readability + sidebar polish to PR #11

- Committed and pushed everything since PR #11 was opened: code readability overhaul (dark blocks, highlighting on all paths, JetBrains Mono 15px, copy button), sidebar redesign + hierarchy/spacing/width fixes (active group pinned open, 14px fonts, tightened spacing, full default width persisted), article body +2px, and the SUMMARY/CODE_SUMMARY logs. LinkedIn cover JPG intentionally left untracked/uncommitted.

### Files changed

- `client/src/components/MarkdownContent.jsx`, `client/src/components/ArticleView.jsx`, `client/src/components/TrackDocs.jsx` — see CODE_SUMMARY.md entries
- `client/src/index.css`, `client/index.html`, `client/package.json`, `client/package-lock.json` — fonts/highlighter deps
- `client/build/**` — rebuilt production assets
- `SUMMARY.md`, `CODE_SUMMARY.md` — logs (including this entry)

## 2026-12-05 — PR #11 merged; readability/sidebar work opened as new PR

- PR #11 (TipTap editor + upload API) was merged into master as `7f7dd53` before the readability/sidebar commit landed on the old branch, so that commit was cherry-picked onto a fresh branch (`feat/code-readability-sidebar`, clean apply) and opened as a new PR. LinkedIn cover JPG remains untracked by design.

### Files changed

- `SUMMARY.md`, `CODE_SUMMARY.md` — this entry appended (docs commit on the new branch)
