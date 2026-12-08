import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { common, createLowlight } from "lowlight";
import "highlight.js/styles/github-dark-dimmed.css";
import useSyncedAnnotation from "../hooks/useSyncedAnnotation";
import remarkColorText from "../utils/remarkColorText";
import { annotationStatusLabel } from "../utils/annotations";
import { isHtmlContent } from "../utils/contentFormat";
import {
  createTextWalker,
  textOffsetAt,
  textOffsetOfPoint,
} from "../utils/textPosition";

export const HIGHLIGHT_COLORS = [
  { key: "yellow", label: "Yellow", swatch: "#fde68a" },
  { key: "green", label: "Green", swatch: "#bbf7d0" },
  { key: "blue", label: "Blue", swatch: "#bfdbfe" },
  { key: "pink", label: "Pink", swatch: "#fbcfe8" },
  { key: "orange", label: "Orange", swatch: "#fed7aa" },
  { key: "purple", label: "Purple", swatch: "#ddd6fe" },
  { key: "teal", label: "Teal", swatch: "#99f6e4" },
  { key: "red", label: "Red", swatch: "#fecaca" },
];

const PALETTE_WIDTH = 344;

// Shared highlighter for HTML articles (the Markdown path goes through
// rehype-highlight with the same language subset).
const highlighter = createLowlight(common);

const highlightName = (color) => `hl-${color}`;

const supportsHighlights = () =>
  typeof window !== "undefined" &&
  typeof window.Highlight !== "undefined" &&
  typeof CSS !== "undefined" &&
  !!CSS.highlights;

const clearHighlightLayers = () => {
  if (!supportsHighlights()) return;
  HIGHLIGHT_COLORS.forEach((color) =>
    CSS.highlights.delete(highlightName(color.key))
  );
};

const rangeFromOffsets = (root, start, end) => {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
    return null;
  }
  const walker = createTextWalker(root);
  let position = 0;
  let startNode = null;
  let startOffset = 0;
  let endNode = null;
  let endOffset = 0;

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const length = node.nodeValue.length;
    if (!startNode && start <= position + length) {
      startNode = node;
      startOffset = start - position;
    }
    if (!endNode && end <= position + length) {
      endNode = node;
      endOffset = end - position;
    }
    if (startNode && endNode) break;
    position += length;
  }

  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, Math.max(0, Math.min(startOffset, startNode.nodeValue.length)));
  range.setEnd(endNode, Math.max(0, Math.min(endOffset, endNode.nodeValue.length)));
  return range.collapsed ? null : range;
};

// Stored shape is { color: [{ start, end }] }. Older saves may also carry a
// note left over from the highlight-attached note experiment; extras are
// preserved but ignored by the painter.
const normalizeStored = (stored) => {
  const entries = [];
  HIGHLIGHT_COLORS.forEach(({ key }) => {
    const list = Array.isArray(stored?.[key]) ? stored[key] : [];
    list.forEach((range) => {
      if (
        Number.isFinite(range?.start) &&
        Number.isFinite(range?.end) &&
        range.end > range.start
      ) {
        entries.push({ ...range, color: key });
      }
    });
  });
  return entries;
};

const replaceEntries = (entries) => {
  const next = {};
  HIGHLIGHT_COLORS.forEach(({ key }) => {
    next[key] = [];
  });
  entries.forEach(({ color, ...range }) => {
    next[color] = [...(next[color] || []), range];
  });
  return next;
};

const withoutOverlap = (stored, start, end) => {
  const next = {};
  HIGHLIGHT_COLORS.forEach((color) => {
    next[color.key] = (stored?.[color.key] || []).filter(
      (range) => !(start < range.end && end > range.start)
    );
  });
  return next;
};

const addRange = (stored, color, start, end) => {
  const next = withoutOverlap(stored, start, end);
  next[color] = [...(next[color] || []), { start, end }];
  return next;
};

const findEntryContaining = (stored, start, end) =>
  normalizeStored(stored).find(
    (entry) => entry.start <= start && entry.end >= end
  ) || null;

const findEntryAt = (stored, offset) =>
  normalizeStored(stored).find(
    (entry) => offset >= entry.start && offset <= entry.end
  ) || null;

const offsetsFromRange = (root, range) => {
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null;
  }
  const start = textOffsetOfPoint(
    root,
    range.startContainer,
    range.startOffset
  );
  const end = textOffsetOfPoint(root, range.endContainer, range.endOffset);
  if (start == null || end == null || end <= start) return null;
  return { start, end };
};

const paintHighlights = (root, stored) => {
  if (!supportsHighlights() || !root) return;
  const entries = normalizeStored(stored);

  HIGHLIGHT_COLORS.forEach(({ key }) => {
    const ranges = entries
      .filter((entry) => entry.color === key)
      .map((entry) => rangeFromOffsets(root, entry.start, entry.end))
      .filter(Boolean);
    if (ranges.length > 0) {
      CSS.highlights.set(highlightName(key), new Highlight(...ranges));
    } else {
      CSS.highlights.delete(highlightName(key));
    }
  });
};

const clampLeft = (centerX, width) =>
  Math.max(8, Math.min(window.innerWidth - width - 8, centerX - width / 2));

// ---------------------------------------------------------------------------
// Standalone reader notes
// ---------------------------------------------------------------------------

const NotesContext = createContext({
  notes: [],
  status: "local",
  statusLabel: "",
  saveNote: () => {},
  deleteNote: () => {},
});

const makeId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `note-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

// A note is anchored to the markdown block it was written on, by the block's
// source position (`line:column`). That keeps notes in place through reflows,
// font swaps, and sidebar resizes.
const normalizeNotes = (stored) => {
  const list = Array.isArray(stored)
    ? stored
    : Array.isArray(stored?.notes)
    ? stored.notes
    : [];
  return list
    .map((note, index) => {
      if (!note || typeof note !== "object") return null;
      const md =
        typeof note.md === "string"
          ? note.md
          : typeof note.text === "string"
          ? note.text
          : typeof note.content === "string"
          ? note.content
          : "";
      const anchor =
        typeof note.anchor === "string" && note.anchor
          ? note.anchor
          : Number.isFinite(note.line)
          ? `${note.line}:1`
          : null;
      // Notes from the old per-article panel have no anchor. Keep them (with a
      // null anchor) so the component can migrate them onto the first block
      // instead of silently discarding the reader's words.
      if (!anchor && !md.trim()) return null;
      return {
        id: note.id ? String(note.id) : `legacy-${anchor}-${index}`,
        anchor,
        md,
        createdAt: note.createdAt || null,
        updatedAt: note.updatedAt || null,
      };
    })
    .filter(Boolean);
};

const anchorFor = (node) => {
  const start = node?.position?.start;
  return start ? `${start.line}:${start.column}` : null;
};

// Editor-style code block: always dark, never wraps mid-token, with a
// language label and copy button. Extra props (e.g. data-note-anchor from
// the HTML converter's cloneElement) land on the root element.
function CodeBlock({ children, ...rest }) {
  const [copied, setCopied] = useState(false);
  const preRef = useRef(null);
  const child = React.Children.toArray(children)[0];
  const lang =
    /language-([\w-]+)/.exec(child?.props?.className || "")?.[1] || "";
  const copy = async () => {
    const text = preRef.current?.querySelector("code")?.textContent || "";
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable (permissions / insecure context).
    }
  };
  return (
    <div
      {...rest}
      className="group relative my-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-sm"
    >
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-4 py-1.5">
        <span className="font-code text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {lang || "code"}
        </span>
        <button
          type="button"
          onClick={copy}
          title="Copy code"
          aria-label="Copy code"
          className="rounded-md px-2 py-0.5 font-code text-[11px] font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white active:scale-95"
        >
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>
      <pre
        ref={preRef}
        className="overflow-x-auto whitespace-pre p-4 font-code text-[0.9375rem] leading-7 text-slate-100"
      >
        {children}
      </pre>
    </div>
  );
}

const NOTE_MARKDOWN_COMPONENTS = {
  p: ({ children }) => (
    <p className="my-1 break-words whitespace-normal">{children}</p>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-slate-900 dark:text-slate-50">
      {children}
    </strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  ul: ({ children }) => (
    <ul className="my-1 list-disc space-y-0.5 pl-5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-1 list-decimal space-y-0.5 pl-5">{children}</ol>
  ),
  li: ({ children }) => <li className="break-words">{children}</li>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-[#007AFF] underline decoration-[#007AFF]/40 underline-offset-2 hover:decoration-[#007AFF] dark:text-[#0A84FF] dark:decoration-[#0A84FF]/50"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-1.5 border-l-[3px] border-[#FFCC00] pl-3 italic text-slate-500 dark:border-[#FFD60A] dark:text-slate-400">
      {children}
    </blockquote>
  ),
  code: ({ className: codeClass, children }) => {
    const isBlock = /language-/.test(codeClass || "");
    return (
      <code
        className={
          isBlock
            ? "font-code text-[0.9375rem] leading-7 text-slate-100"
            : "rounded-md bg-black/[0.06] px-1.5 py-0.5 font-code text-[1em] text-slate-800 dark:bg-white/10 dark:text-slate-100"
        }
      >
        {children}
      </code>
    );
  },
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  h1: ({ children }) => (
    <h3 className="my-1.5 text-[1.0625rem] font-bold tracking-tight text-slate-900 dark:text-slate-50">{children}</h3>
  ),
  h2: ({ children }) => (
    <h3 className="my-1.5 text-[1.0625rem] font-bold tracking-tight text-slate-900 dark:text-slate-50">{children}</h3>
  ),
  h3: ({ children }) => (
    <h4 className="my-1 text-[0.9375rem] font-bold tracking-tight text-slate-900 dark:text-slate-50">{children}</h4>
  ),
  h4: ({ children }) => (
    <h4 className="my-1 text-[0.9375rem] font-bold tracking-tight text-slate-900 dark:text-slate-50">{children}</h4>
  ),
  hr: () => <hr className="my-2.5 border-black/[0.08] dark:border-white/10" />,
};

const NoteMarkdown = ({ children }) => (
  <div className="text-[15px] leading-[1.55] text-slate-800 dark:text-slate-100">
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkColorText]}
      rehypePlugins={[[rehypeHighlight, { detect: false, languages: common }]]}
      urlTransform={(url) => url}
      components={NOTE_MARKDOWN_COMPONENTS}
    >
      {children}
    </ReactMarkdown>
  </div>
);

function NoteCard({ note }) {
  const { status, statusLabel, saveNote, deleteNote } = useContext(NotesContext);
  const [editing, setEditing] = useState(!note.md);
  const [draft, setDraft] = useState(note.md || "");
  const textareaRef = useRef(null);
  const lastMd = useRef(note.md || "");

  useEffect(() => {
    if (!note.md) setEditing(true);
  }, [note.md]);

  useEffect(() => {
    if (lastMd.current === (note.md || "")) return;
    lastMd.current = note.md || "";
    setDraft(note.md || "");
  }, [note.md]);

  useEffect(() => {
    if (!editing) return undefined;
    const timer = window.setTimeout(() => textareaRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [editing]);

  const save = () => {
    const text = draft.trim();
    if (!text) return;
    saveNote(note.id, text);
    setEditing(false);
  };

  const cancel = () => {
    if (!note.md) {
      deleteNote(note.id);
      return;
    }
    setDraft(note.md);
    setEditing(false);
  };

  const statusText =
    status === "saving"
      ? "Saving…"
      : status === "loading"
      ? "Loading…"
      : status === "synced"
      ? "Synced to your account"
      : status === "full"
      ? "Too large to sync"
      : "Saved on this device";

  return (
    <div
      data-note-ui="true"
      data-note-card="true"
      className="font-ios overflow-hidden rounded-[20px] border border-black/[0.06] bg-white/85 shadow-[0_10px_40px_rgba(0,0,0,0.10),0_2px_10px_rgba(0,0,0,0.06)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:bg-slate-800/80 dark:shadow-[0_10px_40px_rgba(0,0,0,0.45)]"
    >
      <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-3">
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-[22px] w-[22px] items-center justify-center rounded-[7px] bg-[#FFCC00] text-[11px] leading-none text-slate-900 shadow-sm"
          >
            ✎
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
            Note
          </span>
        </span>
        <div className="flex items-center gap-1">
          {!editing && note.md && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              title="Edit note"
              aria-label="Edit note"
              className="rounded-full px-2.5 py-1 text-[13px] font-medium text-[#007AFF] transition hover:bg-black/[0.04] active:scale-95 dark:text-[#0A84FF] dark:hover:bg-white/[0.08]"
            >
              Edit
            </button>
          )}
          <button
            type="button"
            onClick={() => deleteNote(note.id)}
            title="Delete note"
            aria-label="Delete note"
            className="rounded-full px-2.5 py-1 text-[13px] font-medium text-[#FF3B30] transition hover:bg-[#FF3B30]/10 active:scale-95 dark:text-[#FF453A]"
          >
            Delete
          </button>
        </div>
      </div>

      <div className="px-4 pb-2 pt-1">
        {editing ? (
          <>
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  cancel();
                }
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  save();
                }
              }}
              rows={4}
              placeholder="Write a note… Markdown works."
              className="w-full resize-y rounded-[14px] border-0 bg-slate-100/90 px-3.5 py-2.5 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/60 dark:bg-black/30 dark:text-slate-50 dark:placeholder:text-slate-500 dark:focus:ring-[#0A84FF]/70"
            />
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="hidden text-[11px] text-slate-400 dark:text-slate-500 sm:inline">
                Markdown · ⌘↵ to save
              </span>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancel}
                  className="rounded-full bg-slate-100 px-4 py-1.5 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-200/80 active:scale-95 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/[0.16]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={save}
                  disabled={!draft.trim()}
                  className="rounded-full bg-[#007AFF] px-4 py-1.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#0071EB] active:scale-95 disabled:opacity-40 dark:bg-[#0A84FF] dark:hover:bg-[#409CFF]"
                >
                  Save
                </button>
              </div>
            </div>
          </>
        ) : (
          <NoteMarkdown>{note.md}</NoteMarkdown>
        )}
      </div>

      <div
        className="flex items-center gap-1.5 px-4 pb-3 pt-0.5 text-[11px] text-slate-400 dark:text-slate-500"
        title={statusLabel}
      >
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${
            status === "synced"
              ? "bg-[#34C759]"
              : status === "full"
              ? "bg-[#FF3B30]"
              : "bg-[#FF9500]"
          }`}
        />
        {statusText}
      </div>
    </div>
  );
}

function NoteSlot({ anchor }) {
  const { notes } = useContext(NotesContext);
  const list = useMemo(
    () => notes.filter((note) => note.anchor === anchor),
    [notes, anchor]
  );
  if (list.length === 0) return null;
  return (
    <div data-note-ui="true" className="relative z-10 my-3 space-y-2.5">
      {list.map((note) => (
        <NoteCard key={note.id} note={note} />
      ))}
    </div>
  );
}

const blockWithNotes = (Tag, className, { noteInside = false } = {}) => {
  const Block = ({ children, node }) => {
    const anchor = anchorFor(node);
    const slot = anchor ? <NoteSlot anchor={anchor} /> : null;
    if (noteInside) {
      return (
        <Tag className={className} data-note-anchor={anchor || undefined}>
          {children}
          {slot}
        </Tag>
      );
    }
    return (
      <>
        <Tag className={className} data-note-anchor={anchor || undefined}>
          {children}
        </Tag>
        {slot}
      </>
    );
  };
  Block.displayName = `Block(${Tag})`;
  return Block;
};

// Anchors are on real blocks only. Parent/child pairs that would share the
// exact same source position (ul/li, table/tr) are avoided so a note can never
// be rendered in two places.
const preWithNotes = ({ children, node }) => {
  const anchor = anchorFor(node);
  return (
    <>
      <CodeBlock data-note-anchor={anchor || undefined}>{children}</CodeBlock>
      {anchor ? <NoteSlot anchor={anchor} /> : null}
    </>
  );
};

const ARTICLE_BLOCKS = {
  h1: blockWithNotes(
    "h1",
    "mt-8 mb-3 font-sans text-3xl font-bold text-slate-900 dark:text-white"
  ),
  h2: blockWithNotes(
    "h2",
    "mt-7 mb-3 font-sans text-2xl font-bold text-slate-900 dark:text-white"
  ),
  h3: blockWithNotes(
    "h3",
    "mt-6 mb-2 font-sans text-xl font-semibold text-slate-900 dark:text-white"
  ),
  h4: blockWithNotes(
    "h4",
    "mt-5 mb-2 font-sans text-lg font-semibold text-slate-900 dark:text-white"
  ),
  p: blockWithNotes("p", "my-3 break-words whitespace-normal"),
  ul: blockWithNotes("ul", "my-3 list-disc space-y-1 pl-6"),
  ol: blockWithNotes("ol", "my-3 list-decimal space-y-1 pl-6"),
  li: ({ children }) => (
    <li className="break-words whitespace-normal pl-1">{children}</li>
  ),
  blockquote: blockWithNotes(
    "blockquote",
    "my-4 border-l-4 border-emerald-500 bg-emerald-50/60 px-4 py-2 italic text-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
  ),
  pre: preWithNotes,
};

// ---------------------------------------------------------------------------
// HTML articles (authored in the TipTap visual editor)
// ---------------------------------------------------------------------------

const HTML_BLOCK_CLS = {
  p: "my-3 break-words whitespace-normal",
  h1: "mt-8 mb-3 font-sans text-3xl font-bold text-slate-900 dark:text-white",
  h2: "mt-7 mb-3 font-sans text-2xl font-bold text-slate-900 dark:text-white",
  h3: "mt-6 mb-2 font-sans text-xl font-semibold text-slate-900 dark:text-white",
  h4: "mt-5 mb-2 font-sans text-lg font-semibold text-slate-900 dark:text-white",
  ul: "my-3 list-disc space-y-1 pl-6",
  ol: "my-3 list-decimal space-y-1 pl-6",
  blockquote:
    "my-4 border-l-4 border-emerald-500 bg-emerald-50/60 px-4 py-2 italic text-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
  pre: "my-4 overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-100 p-4 font-mono text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100",
};

const HTML_TOP_BLOCKS = new Set([
  "P", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "BLOCKQUOTE", "PRE",
  "TABLE", "HR", "IMG",
]);

const resolveHtmlImg = (src, images) => {
  const match = /^image:(\d+)$/.exec(src || "");
  return match && images[Number(match[1])] ? images[Number(match[1])] : src;
};

// lowlight returns a hast tree of token spans; render it as React spans
// carrying the hljs-* classes the theme CSS colours.
function tokensToReact(node) {
  if (!node) return null;
  if (node.type === "text") return node.value;
  const children = (node.children || []).map((child, i) => {
    const converted = tokensToReact(child);
    return converted == null ? null : (
      <React.Fragment key={i}>{converted}</React.Fragment>
    );
  });
  if (node.type === "element") {
    const cls = node.properties?.className?.join(" ") || undefined;
    return <span className={cls}>{children}</span>;
  }
  return <>{children}</>;
}

function convertHtmlNode(node, images, inPre) {
  if (node.nodeType === 3) return node.nodeValue;
  if (node.nodeType !== 1) return null;
  const tag = node.tagName;
  const kids = (childInPre = inPre) =>
    Array.from(node.childNodes).map((child, i) => {
      const converted = convertHtmlNode(child, images, childInPre);
      return converted == null ? null : (
        <React.Fragment key={i}>{converted}</React.Fragment>
      );
    });

  switch (tag) {
    case "BR":
      return <br />;
    case "STRONG":
    case "B":
      return (
        <strong className="font-semibold text-slate-900 dark:text-white">
          {kids()}
        </strong>
      );
    case "EM":
    case "I":
      return <em className="italic">{kids()}</em>;
    case "U":
      return <u>{kids()}</u>;
    case "S":
      return <s>{kids()}</s>;
    case "CODE": {
      if (!inPre) {
        return (
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-code text-[1em] text-emerald-800 dark:bg-slate-800 dark:text-emerald-300">
            {kids()}
          </code>
        );
      }
      const lang = /language-([\w-]+)/.exec(
        node.getAttribute("class") || ""
      )?.[1];
      const text = node.textContent || "";
      try {
        const result =
          lang && highlighter.registered?.(lang)
            ? highlighter.highlight(lang, text)
            : highlighter.highlightAuto(text);
        return (
          <code className="font-code text-[0.9375rem] leading-7 text-slate-100">
            {tokensToReact(result)}
          </code>
        );
      } catch {
        return (
          <code className="font-code text-[0.9375rem] leading-7 text-slate-100">
            {kids()}
          </code>
        );
      }
    }
    case "A":
      return (
        <a
          href={node.getAttribute("href") || undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-700 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-600 dark:text-emerald-400 dark:decoration-emerald-700"
        >
          {kids()}
        </a>
      );
    case "SPAN":
    case "MARK": {
      const style = {};
      if (node.style?.color) style.color = node.style.color;
      if (node.style?.backgroundColor)
        style.backgroundColor = node.style.backgroundColor;
      const cls = node.getAttribute("class") || undefined;
      const Tag = tag === "MARK" ? "mark" : "span";
      return (
        <Tag
          className={cls}
          style={Object.keys(style).length > 0 ? style : undefined}
        >
          {kids()}
        </Tag>
      );
    }
    case "IMG":
      return (
        <img
          src={resolveHtmlImg(node.getAttribute("src"), images)}
          alt={node.getAttribute("alt") || "diagram"}
          loading="lazy"
          className="my-4 w-full rounded-lg border border-slate-200 dark:border-slate-800"
        />
      );
    case "HR":
      return <hr className="my-6 border-slate-200 dark:border-slate-800" />;
    case "H5":
    case "H6":
      return <h4 className={HTML_BLOCK_CLS.h4}>{kids()}</h4>;
    case "H1":
    case "H2":
    case "H3":
    case "H4":
    case "P":
    case "UL":
    case "OL":
      return React.createElement(
        tag.toLowerCase(),
        { className: HTML_BLOCK_CLS[tag.toLowerCase()] },
        kids()
      );
    case "LI":
      return (
        <li className="break-words whitespace-normal pl-1">{kids()}</li>
      );
    case "BLOCKQUOTE":
      return (
        <blockquote className={HTML_BLOCK_CLS.blockquote}>{kids()}</blockquote>
      );
    case "PRE":
      return <CodeBlock>{kids(true)}</CodeBlock>;
    case "TABLE":
      return (
        <div className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-sm">{kids()}</table>
        </div>
      );
    case "THEAD":
    case "TBODY":
    case "TR":
      return React.createElement(tag.toLowerCase(), null, kids());
    case "TH":
      return (
        <th className="border-b border-slate-300 px-3 py-2 font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
          {kids()}
        </th>
      );
    case "TD":
      return (
        <td className="border-b border-slate-200 px-3 py-2 align-top dark:border-slate-800">
          {kids()}
        </td>
      );
    default:
      return <>{kids()}</>;
  }
}

// Converts stored HTML into the same styled React tree (and note anchoring)
// the Markdown path produces. Anchors are block indices ("b0", "b1", …) in
// document order; notes saved against Markdown line:col anchors only appear
// as orphans, which the component renders at the top rather than hiding.
function buildHtmlTree(html, images) {
  const anchors = new Set();
  const out = [];
  let idx = 0;
  const doc = new DOMParser().parseFromString(html, "text/html");

  const pushBlock = (node) => {
    const anchor = `b${idx++}`;
    anchors.add(anchor);
    const converted = convertHtmlNode(node, images, false);
    out.push(
      React.isValidElement(converted)
        ? React.cloneElement(converted, {
            key: `blk-${anchor}`,
            "data-note-anchor": anchor,
          })
        : converted
    );
    out.push(<NoteSlot key={`slot-${anchor}`} anchor={anchor} />);
  };

  const walkTop = (node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === 3) {
        if ((child.nodeValue || "").trim()) out.push(child.nodeValue);
        return;
      }
      if (child.nodeType !== 1) return;
      if (HTML_TOP_BLOCKS.has(child.tagName)) pushBlock(child);
      else walkTop(child);
    });
  };

  walkTop(doc.body);
  return { tree: <>{out}</>, anchors };
}

const noteText = (element) => {
  if (!element) return "";
  const clone = element.cloneNode(true);
  clone.querySelectorAll("[data-note-ui]").forEach((node) => node.remove());
  return (clone.textContent || "").replace(/\s+/g, " ").trim().slice(0, 90);
};

// Shared markdown renderer. Selecting text pops up a colour palette; right
// clicking a block adds a standalone note that renders inline as markdown.
const MarkdownContent = ({ content, images = [], className = "", storageKey }) => {
  const contentRef = useRef(null);
  const wrapRef = useRef(null);
  const popoverRef = useRef(null);
  const menuRef = useRef(null);
  const selectionTimer = useRef(null);

  const [highlights, setHighlights] = useSyncedAnnotation(
    "highlight",
    storageKey || "",
    {}
  );
  const highlightsRef = useRef(highlights);
  highlightsRef.current = highlights;

  const [notes, setNotes, notesStatus] = useSyncedAnnotation(
    "notes",
    storageKey || "",
    []
  );
  const noteList = useMemo(() => normalizeNotes(notes), [notes]);

  // One-time migration: anchor legacy (panel-era) notes to the first block of
  // the article so they stay visible inline now.
  const migratedRef = useRef("");
  useEffect(() => {
    if (!noteList.some((note) => !note.anchor)) return;
    const sig = `${storageKey || ""}|${noteList.map((n) => n.id).join(",")}`;
    if (migratedRef.current === sig) return;
    const first = contentRef.current?.querySelector?.("[data-note-anchor]");
    const anchor = first?.getAttribute("data-note-anchor");
    if (!anchor) return;
    migratedRef.current = sig;
    setNotes((previous) =>
      normalizeNotes(previous).map((note) =>
        note.anchor ? note : { ...note, anchor }
      )
    );
  }, [noteList, setNotes, storageKey]);

  const [popover, setPopover] = useState(null);
  const [menu, setMenu] = useState(null);
  const [activeColor, setActiveColor] = useState("yellow");
  const supported = supportsHighlights();

  const saveNote = useCallback(
    (id, md) => {
      const now = new Date().toISOString();
      setNotes((previous) =>
        normalizeNotes(previous).map((note) =>
          note.id === id ? { ...note, md, updatedAt: now } : note
        )
      );
    },
    [setNotes]
  );

  const deleteNote = useCallback(
    (id) => {
      setNotes((previous) =>
        normalizeNotes(previous).filter((note) => note.id !== id)
      );
    },
    [setNotes]
  );

  const notesStatusLabel = annotationStatusLabel(notesStatus);
  const notesApi = useMemo(
    () => ({
      notes: noteList,
      status: notesStatus,
      statusLabel: notesStatusLabel,
      saveNote,
      deleteNote,
    }),
    [noteList, notesStatus, notesStatusLabel, saveNote, deleteNote]
  );

  // Stable component map: re-rendering with new function identities would
  // remount the markdown and detach the ranges backing the highlights.
  const components = useMemo(
    () => ({
      ...ARTICLE_BLOCKS,
      strong: ({ children }) => (
        <strong className="font-semibold text-slate-900 dark:text-white">
          {children}
        </strong>
      ),
      a: ({ href, children }) => (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-700 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-600 dark:text-emerald-400 dark:decoration-emerald-700"
        >
          {children}
        </a>
      ),
      code: ({ className: codeClass, children }) => {
        const isBlock = /language-|hljs/.test(codeClass || "");
        return (
          <code
            className={
              isBlock
                ? `${codeClass || ""} font-code text-[0.9375rem] leading-7 text-slate-100`
                : "rounded bg-slate-100 px-1.5 py-0.5 font-code text-[1em] text-emerald-800 dark:bg-slate-800 dark:text-emerald-300"
            }
          >
            {children}
          </code>
        );
      },
      table: ({ children, node }) => {
        const anchor = anchorFor(node);
        return (
          <>
            <div
              data-note-anchor={anchor || undefined}
              className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800"
            >
              <table className="w-full text-left text-sm">{children}</table>
            </div>
            {anchor && <NoteSlot anchor={anchor} />}
          </>
        );
      },
      th: ({ children }) => (
        <th className="border-b border-slate-300 px-3 py-2 font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
          {children}
        </th>
      ),
      td: ({ children }) => (
        <td className="border-b border-slate-200 px-3 py-2 align-top dark:border-slate-800">
          {children}
        </td>
      ),
      img: ({ src, alt }) => {
        const match = /^image:(\d+)$/.exec(src || "");
        const resolved =
          match && images[Number(match[1])] ? images[Number(match[1])] : src;
        return (
          <img
            src={resolved}
            alt={alt || "diagram"}
            loading="lazy"
            className="my-4 w-full rounded-lg border border-slate-200 dark:border-slate-800"
          />
        );
      },
    }),
    [images]
  );

  const htmlData = useMemo(
    () =>
      isHtmlContent(content) && typeof DOMParser !== "undefined"
        ? buildHtmlTree(content, images)
        : null,
    [content, images]
  );

  const rendered = useMemo(() => {
    if (htmlData) return htmlData.tree;
    return (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkColorText]}
        rehypePlugins={[[rehypeHighlight, { detect: false, languages: common }]]}
        urlTransform={(url) => url}
        components={components}
      >
        {content}
      </ReactMarkdown>
    );
  }, [components, content, htmlData]);

  // Notes anchored to Markdown source positions have no block to attach to in
  // an HTML article (e.g. after the article was converted in the editor).
  // Show them at the top instead of silently hiding the reader's notes.
  const orphanNotes = htmlData
    ? noteList.filter((note) => note.anchor && !htmlData.anchors.has(note.anchor))
    : [];

  // Any change to the rendered article (images loading, video toggling) can
  // replace the text nodes a highlight range points at, so repaint.
  useEffect(() => {
    if (!supported) return undefined;
    const root = contentRef.current;
    if (!root) return undefined;
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        paintHighlights(root, highlightsRef.current);
      });
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [supported, content]);

  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    paintHighlights(root, highlights);
  }, [highlights, content, notes]);

  useEffect(() => {
    const root = contentRef.current;
    if (!root) return undefined;
    const repaint = () => paintHighlights(root, highlightsRef.current);
    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(repaint);
      observer.observe(root);
    }
    window.addEventListener("resize", repaint);
    document.fonts?.ready.then(repaint);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", repaint);
    };
  }, [content]);

  useEffect(() => () => clearHighlightLayers(), []);

  const showForSelection = useCallback(() => {
    if (!supported) return;
    const root = contentRef.current;
    const selection = window.getSelection();
    if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed) {
      setPopover(null);
      return;
    }
    const anchorNode = selection.anchorNode;
    const anchorElement =
      anchorNode?.nodeType === 1 ? anchorNode : anchorNode?.parentElement;
    if (anchorElement?.closest?.("[data-note-ui]")) {
      setPopover(null);
      return;
    }
    const range = selection.getRangeAt(0);
    const offsets = offsetsFromRange(root, range);
    if (!offsets) {
      setPopover(null);
      return;
    }
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      setPopover(null);
      return;
    }
    const existing = findEntryContaining(highlightsRef.current, offsets.start, offsets.end);
    setPopover({
      start: offsets.start,
      end: offsets.end,
      color: existing?.color || activeColor,
      centerX: rect.left + rect.width / 2,
      anchorTop: rect.top,
      anchorBottom: rect.bottom,
    });
  }, [supported, activeColor]);

  useEffect(() => {
    if (!supported) return undefined;

    const onSelectionChange = () => {
      if (selectionTimer.current) clearTimeout(selectionTimer.current);
      selectionTimer.current = setTimeout(showForSelection, 160);
    };
    const hidePalette = () => setPopover(null);
    const onKeyDown = (event) => {
      if (event.key === "Escape") setPopover(null);
    };

    document.addEventListener("selectionchange", onSelectionChange);
    window.addEventListener("scroll", hidePalette, true);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      if (selectionTimer.current) clearTimeout(selectionTimer.current);
      document.removeEventListener("selectionchange", onSelectionChange);
      window.removeEventListener("scroll", hidePalette, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [showForSelection, supported]);

  useEffect(() => {
    if (!popover) return undefined;
    const onPointerDown = (event) => {
      if (popoverRef.current?.contains(event.target)) return;
      setPopover(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [popover]);

  useEffect(() => {
    if (!menu) return undefined;
    const onPointerDown = (event) => {
      if (menuRef.current?.contains(event.target)) return;
      setMenu(null);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setMenu(null);
    };
    const close = () => setMenu(null);
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  const applyColor = (color) => {
    if (!popover) return;
    const { start, end } = popover;
    setHighlights((previous) => {
      const base = previous || {};
      if (color === "eraser") return withoutOverlap(base, start, end);
      return addRange(base, color, start, end);
    });
    if (color !== "eraser") setActiveColor(color);
    window.getSelection()?.removeAllRanges();
    setPopover(null);
  };

  const onContentClick = (event) => {
    if (!supported) return;
    if (event.target.closest?.("[data-note-ui]")) return;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) return;
    const root = contentRef.current;
    if (!root) return;
    const offset = textOffsetAt(root, event.clientX, event.clientY);
    if (offset == null) return;
    const entry = findEntryAt(highlightsRef.current, offset);
    if (!entry) return;
    const range = rangeFromOffsets(root, entry.start, entry.end);
    const rect = range?.getBoundingClientRect();
    if (!rect) return;
    setPopover({
      start: entry.start,
      end: entry.end,
      color: entry.color,
      centerX: rect.left + rect.width / 2,
      anchorTop: rect.top,
      anchorBottom: rect.bottom,
    });
  };

  const anchorAt = (event) => {
    const root = contentRef.current;
    if (!root) return null;
    const direct = event.target.closest?.("[data-note-anchor]");
    if (direct && root.contains(direct)) {
      return { anchor: direct.getAttribute("data-note-anchor"), element: direct };
    }
    const blocks = Array.from(
      root.querySelectorAll("[data-note-anchor]")
    ).filter((element) => element.getClientRects().length > 0);
    let candidate = null;
    for (const block of blocks) {
      if (block.getBoundingClientRect().top <= event.clientY) candidate = block;
      else break;
    }
    if (!candidate) candidate = blocks[0] || null;
    if (!candidate) return null;
    return { anchor: candidate.getAttribute("data-note-anchor"), element: candidate };
  };

  const onContextMenu = (event) => {
    const root = contentRef.current;
    if (!root || !root.contains(event.target)) return;
    if (
      event.target.closest?.(
        "a, img, input, textarea, select, button, [data-note-ui]"
      )
    ) {
      return;
    }
    const found = anchorAt(event);
    if (!found?.anchor) return;

    event.preventDefault();
    setPopover(null);
    const width = 260;
    const height = 58;
    setMenu({
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - height - 8)),
      anchor: found.anchor,
      snippet: noteText(found.element),
    });
  };

  const addNote = () => {
    if (!menu) return;
    const now = new Date().toISOString();
    const note = {
      id: makeId(),
      anchor: menu.anchor,
      md: "",
      createdAt: now,
      updatedAt: now,
    };
    setNotes((previous) => [...normalizeNotes(previous), note]);
    setMenu(null);
  };

  if (!content) return null;

  const paletteTop = popover
    ? Math.min(
        popover.anchorTop > 80
          ? popover.anchorTop - 52
          : popover.anchorBottom + 12,
        window.innerHeight - 56
      )
    : 0;

  return (
    <NotesContext.Provider value={notesApi}>
      <div ref={wrapRef} className="relative">
        <div
          ref={contentRef}
          onMouseUp={(event) => {
            if (event.button === 0) showForSelection();
          }}
          onClick={onContentClick}
          onContextMenu={onContextMenu}
          className={`markdown-body font-reading break-words [overflow-wrap:anywhere] leading-[1.75] text-slate-700 dark:text-slate-300 ${className}`}
        >
          {orphanNotes.length > 0 && (
            <div data-note-ui="true" className="relative z-10 my-3 space-y-2.5">
              {orphanNotes.map((note) => (
                <NoteCard key={note.id} note={note} />
              ))}
            </div>
          )}
          {rendered}
        </div>
      </div>

      {popover && supported && (
        <div
          ref={popoverRef}
          role="toolbar"
          aria-label="Highlight selected text"
          onMouseDown={(event) => event.preventDefault()}
          style={{
            top: paletteTop,
            left: clampLeft(popover.centerX, PALETTE_WIDTH),
            width: PALETTE_WIDTH,
            maxWidth: "calc(100vw - 16px)",
          }}
          className="font-ios fixed z-[60] flex items-center gap-1 rounded-full border border-black/[0.06] bg-white/80 p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.16)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:bg-slate-800/85 dark:shadow-[0_12px_40px_rgba(0,0,0,0.5)]"
        >
          <div className="flex flex-1 items-center gap-1">
            {HIGHLIGHT_COLORS.map((color) => (
              <button
                key={color.key}
                type="button"
                title={`${color.label} highlight`}
                aria-label={`${color.label} highlight`}
                onClick={() => applyColor(color.key)}
                className={`h-6 w-6 shrink-0 rounded-full border border-black/10 transition-transform hover:scale-110 sm:h-7 sm:w-7 ${
                  popover.color === color.key
                    ? "ring-2 ring-slate-400 ring-offset-1 dark:ring-slate-500 dark:ring-offset-slate-900"
                    : ""
                }`}
                style={{ backgroundColor: color.swatch }}
              />
            ))}
          </div>
          <span className="h-6 w-px shrink-0 bg-slate-300 dark:bg-slate-700" />
          <button
            type="button"
            title="Remove highlight"
            aria-label="Remove highlight"
            onClick={() => applyColor("eraser")}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            ⌫
          </button>
        </div>
      )}

      {menu && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Article note"
          style={{ top: menu.y, left: menu.x, width: 260 }}
          className="font-ios fixed z-[70] overflow-hidden rounded-[18px] border border-black/[0.06] bg-white/75 p-1 shadow-[0_16px_50px_rgba(0,0,0,0.20),0_3px_12px_rgba(0,0,0,0.08)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/10 dark:bg-slate-800/75 dark:shadow-[0_16px_50px_rgba(0,0,0,0.55)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={addNote}
            className="flex w-full items-center gap-2.5 rounded-[13px] px-2.5 py-2 text-left transition hover:bg-black/[0.05] active:bg-black/[0.08] dark:hover:bg-white/10 dark:active:bg-white/[0.14]"
          >
            <span
              aria-hidden="true"
              className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[8px] bg-[#FFCC00] text-[13px] leading-none text-slate-900 shadow-sm"
            >
              ✎
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-medium leading-tight text-slate-900 dark:text-slate-50">
                Add Note
              </span>
              <span className="mt-0.5 block truncate text-[12px] leading-tight text-slate-400 dark:text-slate-500">
                {menu.snippet || "This paragraph"}
              </span>
            </span>
          </button>
        </div>
      )}
    </NotesContext.Provider>
  );
};

export default MarkdownContent;
