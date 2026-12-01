import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const HIGHLIGHT_COLORS = [
  { key: "yellow", label: "Yellow", swatch: "#fde68a" },
  { key: "green", label: "Green", swatch: "#bbf7d0" },
  { key: "blue", label: "Blue", swatch: "#bfdbfe" },
  { key: "pink", label: "Pink", swatch: "#fbcfe8" },
  { key: "orange", label: "Orange", swatch: "#fed7aa" },
];

const STORAGE_PREFIX = "eatcode-highlights:";
const highlightName = (color) => `hl-${color}`;

const isHighlightSupported = () =>
  typeof window !== "undefined" &&
  typeof window.Highlight !== "undefined" &&
  typeof CSS !== "undefined" &&
  !!CSS.highlights;

const clearHighlights = () => {
  if (!isHighlightSupported()) return;
  HIGHLIGHT_COLORS.forEach((color) => CSS.highlights.delete(highlightName(color.key)));
};

const loadHighlights = (key) => {
  if (!key) return {};
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const saveHighlights = (key, data) => {
  if (!key) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(data));
  } catch {
    // Storage can be unavailable in private/incognito contexts.
  }
};

const rangeFromOffsets = (root, start, end) => {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
    return null;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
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

const applyStoredHighlights = (root, stored) => {
  if (!isHighlightSupported() || !root) return;
  HIGHLIGHT_COLORS.forEach((color) => {
    const name = highlightName(color.key);
    const ranges = (stored[color.key] || [])
      .map((range) => rangeFromOffsets(root, range.start, range.end))
      .filter(Boolean);
    if (ranges.length > 0) {
      CSS.highlights.set(name, new Highlight(...ranges));
    } else {
      CSS.highlights.delete(name);
    }
  });
};

const selectionOffsets = (root, range) => {
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null;
  }
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const end = start + range.toString().length;
  return end > start ? { start, end } : null;
};

// Shared markdown renderer with visible headings, full wrapping, and
// selection-based multi-color highlights stored per article.
const MarkdownContent = ({ content, images = [], className = "", storageKey }) => {
  const contentRef = useRef(null);
  const [palette, setPalette] = useState(null);
  const supported = isHighlightSupported();
  const key = storageKey || "";

  useEffect(() => {
    if (!supported) return undefined;
    const root = contentRef.current;
    if (!root || !key) {
      clearHighlights();
      return undefined;
    }
    applyStoredHighlights(root, loadHighlights(key));
    return () => clearHighlights();
  }, [content, key, supported, palette]);

  useEffect(() => {
    if (!palette) return undefined;
    const hide = () => setPalette(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [palette]);

  if (!content) return null;

  const showPalette = () => {
    if (!supported) return;
    const root = contentRef.current;
    const selection = window.getSelection();
    if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed) {
      setPalette(null);
      return;
    }
    const range = selection.getRangeAt(0);
    const offsets = selectionOffsets(root, range);
    if (!offsets) {
      setPalette(null);
      return;
    }
    const rect = range.getBoundingClientRect();
    const width = 270;
    const left = Math.min(
      window.innerWidth - width - 8,
      Math.max(8, rect.left + rect.width / 2 - width / 2)
    );
    const top = rect.top > 56 ? rect.top - 48 : rect.bottom + 10;
    setPalette({ ...offsets, top, left });
  };

  const applyColor = (colorKey) => {
    if (!palette || !key) return;
    const stored = loadHighlights(key);
    stored[colorKey] = [
      ...(stored[colorKey] || []),
      { start: palette.start, end: palette.end },
    ];
    saveHighlights(key, stored);
    if (contentRef.current) applyStoredHighlights(contentRef.current, stored);
    window.getSelection()?.removeAllRanges();
    setPalette(null);
  };

  const eraseHighlight = () => {
    if (!palette || !key) return;
    const stored = loadHighlights(key);
    HIGHLIGHT_COLORS.forEach((color) => {
      stored[color.key] = (stored[color.key] || []).filter(
        (range) => !(palette.start < range.end && palette.end > range.start)
      );
    });
    saveHighlights(key, stored);
    if (contentRef.current) applyStoredHighlights(contentRef.current, stored);
    window.getSelection()?.removeAllRanges();
    setPalette(null);
  };

  return (
    <>
      <div
        ref={contentRef}
        onMouseUp={showPalette}
        className={`markdown-body font-reading break-words [overflow-wrap:anywhere] leading-[1.75] text-slate-700 dark:text-slate-300 ${className}`}
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          urlTransform={(url) => url}
          components={{
            h1: ({ children }) => (
              <h1 className="mt-8 mb-3 font-sans text-3xl font-bold text-slate-900 dark:text-white">
                {children}
              </h1>
            ),
            h2: ({ children }) => (
              <h2 className="mt-7 mb-3 font-sans text-2xl font-bold text-slate-900 dark:text-white">
                {children}
              </h2>
            ),
            h3: ({ children }) => (
              <h3 className="mt-6 mb-2 font-sans text-xl font-semibold text-slate-900 dark:text-white">
                {children}
              </h3>
            ),
            h4: ({ children }) => (
              <h4 className="mt-5 mb-2 font-sans text-lg font-semibold text-slate-900 dark:text-white">
                {children}
              </h4>
            ),
            p: ({ children }) => (
              <p className="my-3 break-words whitespace-normal">{children}</p>
            ),
            strong: ({ children }) => (
              <strong className="font-semibold text-slate-900 dark:text-white">
                {children}
              </strong>
            ),
            ul: ({ children }) => (
              <ul className="my-3 list-disc space-y-1 pl-6">{children}</ul>
            ),
            ol: ({ children }) => (
              <ol className="my-3 list-decimal space-y-1 pl-6">{children}</ol>
            ),
            li: ({ children }) => (
              <li className="break-words whitespace-normal pl-1">{children}</li>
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
            blockquote: ({ children }) => (
              <blockquote className="my-4 border-l-4 border-emerald-500 bg-emerald-50/60 px-4 py-2 italic text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                {children}
              </blockquote>
            ),
            code: ({ className: codeClass, children }) => {
              const isBlock = /language-/.test(codeClass || "");
              return (
                <code
                  className={
                    isBlock
                      ? "font-mono text-sm text-slate-900 dark:text-slate-100"
                      : "rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.95em] text-emerald-800 dark:bg-slate-800 dark:text-emerald-300"
                  }
                >
                  {children}
                </code>
              );
            },
            pre: ({ children }) => (
              <pre className="my-4 overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-100 p-4 font-mono text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100">
                {children}
              </pre>
            ),
            table: ({ children }) => (
              <div className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-sm">{children}</table>
              </div>
            ),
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
                match && images[Number(match[1])]
                  ? images[Number(match[1])]
                  : src;
              return (
                <img
                  src={resolved}
                  alt={alt || "diagram"}
                  loading="lazy"
                  className="my-4 w-full rounded-lg border border-slate-200 dark:border-slate-800"
                />
              );
            },
          }}
        >
          {content}
        </ReactMarkdown>
      </div>

      {palette && supported && (
        <div
          className="fixed z-[60] flex items-center gap-1 rounded-full border border-slate-300 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
          style={{ top: palette.top, left: palette.left }}
          onMouseDown={(event) => event.preventDefault()}
        >
          {HIGHLIGHT_COLORS.map((color) => (
            <button
              key={color.key}
              type="button"
              title={`Highlight ${color.label}`}
              aria-label={`Highlight ${color.label}`}
              onClick={() => applyColor(color.key)}
              className="h-7 w-7 rounded-full border border-black/10 transition-transform hover:scale-110"
              style={{ backgroundColor: color.swatch }}
            />
          ))}
          <span className="mx-0.5 h-6 w-px bg-slate-300 dark:bg-slate-700" />
          <button
            type="button"
            title="Remove highlight"
            aria-label="Remove highlight"
            onClick={eraseHighlight}
            className="rounded-full px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            ⌫
          </button>
          <button
            type="button"
            title="Close"
            aria-label="Close highlight toolbar"
            onClick={() => setPalette(null)}
            className="rounded-full px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
};

export default MarkdownContent;
