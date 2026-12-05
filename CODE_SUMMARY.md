# EatCode.io — Code Summary

> Code-change summaries, kept separate from the overall log in `SUMMARY.md`.

## 2026-12-05 — Code readability overhaul (Markdown + HTML articles)

### What was done

Code in articles/problems looked poor and was hard to read: lines wrapped
mid-token, blocks were light gray with weak contrast, plain fenced blocks
(no language) got inline-code styling, and there was no syntax colouring,
language label, or copy button. Fixed on all rendering surfaces (Markdown
articles, HTML/TipTap articles, and reader notes):

- **Dark editor-style code blocks everywhere:** always `slate-950`
  background in both light and dark mode, rounded corners, header bar with
  the block's language label and a **Copy** button ("Copied ✓" feedback).
- **No mid-token wrapping:** `white-space: pre` with horizontal scrolling
  and a thin scrollbar, so long lines stay intact.
- **Syntax highlighting:** free `rehype-highlight` + `lowlight` (common
  language subset: JS/TS, Python, Java, C/C++, Go, Rust, SQL, Bash, JSON…)
  with the GitHub-dark token theme — keywords, strings, functions, numbers
  and comments each get their own colour. The HTML converter path (SOLID
  migrated articles, TipTap articles) highlights via lowlight directly,
  auto-detecting the language when a block has none; notes got the same
  plugin. Plain ``` fences deliberately stay uncoloured — specify a
  language (e.g. ```js) for colours.
- **Bigger text, better font:** block code 13px → 15px (line-height 28px),
  inline code bumped to full text size, all in **JetBrains Mono** (free/OFL
  via Google Fonts) with ligatures (`=>`, `===`, `!=` render as single
  glyphs). Applied to reader code, note code, and the TipTap editor surface.

### Verification

- Production build passes (`npm run build`); no in-browser testing (per
  standing instruction — user tests locally first).
- Changes are **uncommitted** on branch `feat/tiptap-editor-upload-api`
  (PR #11), pending user's local test. Bundle grew ~180 KB from the
  highlighter (gzip 399 → 453 KB).

### Files changed

- `client/package.json`, `client/package-lock.json` — added `rehype-highlight`, `lowlight`
- `client/src/components/MarkdownContent.jsx` — `CodeBlock` component (dark block, language label, copy button), `preWithNotes` anchor wrapper, rehype highlighting on Markdown + notes, HTML converter now highlights code via lowlight (`tokensToReact`), JetBrains Mono classes + 15px sizing in all code renderers
- `client/src/index.css` — `.font-code` utility (JetBrains Mono + ligatures), `.markdown-body pre` scroll/override rules so dark blocks win over inline-code chips, JetBrains Mono in TipTap editor styles
- `client/index.html` — JetBrains Mono Google Fonts link (400/500/600)
- `client/build/**` — rebuilt production assets (tracked in repo)

## 2026-12-05 — Code summary in points

- Dark editor-style code blocks (`slate-950`) in both light and dark mode, on all surfaces — Markdown articles, HTML/TipTap articles, notes
- No mid-token wrapping: `white-space: pre` + horizontal scroll with thin scrollbar
- Syntax highlighting via free `rehype-highlight`/`lowlight` — keywords, strings, functions, numbers, comments each coloured (GitHub-dark theme)
- "All words same colour" root cause fixed: HTML converter now highlights via lowlight directly (language class when present, auto-detect otherwise); notes' Markdown got the rehype plugin too
- Header bar on every block: language label + Copy button ("Copied ✓" feedback)
- Bigger text: blocks 13px → 15px, inline code to full text size
- JetBrains Mono (free/OFL via Google Fonts) with ligatures, applied to reader code, note code, and admin editor
- Plain ``` fences stay uncoloured by design — specify a language for colours
- CSS overrides make the dark block win over inline-code chip styling
- Verified by production build only; uncommitted on `feat/tiptap-editor-upload-api` (PR #11) pending local test; bundle +~180 KB from the highlighter

### Files changed

- `CODE_SUMMARY.md` — appended this entry (no code changes this turn)

## 2026-12-05 — Sidebar hierarchy (TrackDocs)

- Main section headers: 13px bold uppercase, tracking 0.08em, stronger slate-800/white colour, px-3 padding
- Sub-menu guide items: indented with ml-4 + border-l guide line + pl-1.5, text 15px (were flush at 16px — bigger than their own section header)
- Clear size + indent difference between main groups and their guides; shared by desktop sidebar and mobile drawer

### Files changed

- `client/src/components/TrackDocs.jsx` — group header, items wrapper, item button classes
- `client/build/**` — rebuilt production assets

## 2026-12-05 — Sidebar: active group stays open, main header +2px

- Effect on `selected.group` adds the active article's group to `openGroups` (union only, never removes)
- Render pins the active group expanded: `expanded = query || group.name === selected.group || openGroups.has(group.name)`
- Main section header font 13px → 15px (bold uppercase kept; sub items stay 15px regular, indented)

### Files changed

- `client/src/components/TrackDocs.jsx` — active-group effect + expanded logic, header text size
- `client/build/**` — rebuilt production assets

## 2026-12-05 — Sidebar font size decreased a bit

- Section headers 15px → 14px, guide items 15px → 14px (bold-uppercase + indent hierarchy unchanged)

### Files changed

- `client/src/components/TrackDocs.jsx` — sidebar header/item text-[15px] → text-[14px]
- `client/build/**` — rebuilt production assets

## 2026-12-05 — Article body text increased

- `ArticleView` passes `text-[19px] sm:text-[20px]` to MarkdownContent (was 17px / text-lg 18px), +2px at both breakpoints; line-height stays 1.75 from `.markdown-body`

### Files changed

- `client/src/components/ArticleView.jsx` — MarkdownContent className bumped +2px
- `client/build/**` — rebuilt production assets

## 2026-12-05 — Sidebar redesign (TrackDocs)

- Header: 15px semibold title + count pill (replaces stacked subtext), circular h-7 icon buttons (close/collapse)
- Search: pill input (rounded-full, gray fill, inline SVG magnifier, emerald focus ring)
- Nav: px-3 py-3, sections mb-3.5; group headers 13px bold uppercase tracking-widest-style with rotating ▸ chevron (rotate-90 when open) and muted count badge
- Items: ml-3 border-l guide line, rounded-lg rows, active row emerald-50 + 3px emerald indicator bar + aria-current; number chips 12px tabular; unsaved stars opacity-40 on touch / hover-reveal on lg
- Panel: lg:rounded-2xl; Topics toggle buttons rounded-full pills

### Files changed

- `client/src/components/TrackDocs.jsx` — sidebar JSX/classes (header, search, nav, groups, items, aside, toggles)
- `client/build/**` — rebuilt production assets

## 2026-12-05 — Sidebar spacing tightened (TrackDocs)

- Root flex gap lg:gap-5 → lg:gap-3 (sidebar ↔ article)
- Sidebar header px-4 pb-3 pt-4 → px-3 pb-2.5 pt-3
- Nav px-3 py-3 → px-2 py-2

### Files changed

- `client/src/components/TrackDocs.jsx` — gap/padding classes only
- `client/build/**` — rebuilt production assets

## 2026-12-05 — Sidebar default width full + persisted (TrackDocs)

- `sidebarWidth` initialiser: stored `eatcode-docs-sidebar-width` else 420, passed through existing `clampWidth` (200–420, ≤40vw)
- New effect persists width changes to localStorage (mirrors collapsed-state persistence)

### Files changed

- `client/src/components/TrackDocs.jsx` — width init + persistence effect
- `client/build/**` — rebuilt production assets

## 2026-12-05 — Pushed to PR #11

- All code-readability and sidebar/body-text changes since PR #11 opened are committed and pushed together (see entries above); LinkedIn cover JPG remains untracked by design.

### Files changed

- `client/src/components/MarkdownContent.jsx`, `client/src/components/ArticleView.jsx`, `client/src/components/TrackDocs.jsx`, `client/src/index.css`, `client/index.html`, `client/package.json`, `client/package-lock.json`, `client/build/**`, `SUMMARY.md`, `CODE_SUMMARY.md`

## 2026-12-05 — PR split after #11 merge

- Cherry-picked `b00f990` (readability + sidebar) onto fresh branch from master (`7f7dd53`) as `6f9ee9a`, clean apply; opened as new PR. No content changes in the split.

### Files changed

- `SUMMARY.md`, `CODE_SUMMARY.md` — this entry appended (docs commit on the new branch)
