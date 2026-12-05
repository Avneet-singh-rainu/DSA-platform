import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import useSyncedAnnotation from "../hooks/useSyncedAnnotation";
import remarkColorText from "../utils/remarkColorText";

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

const POPOVER_WIDTH = 304;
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

const paintHighlights = (root, stored) => {
  if (!supportsHighlights() || !root) return;
  HIGHLIGHT_COLORS.forEach((color) => {
    const name = highlightName(color.key);
    const ranges = (stored?.[color.key] || [])
      .map((range) => rangeFromOffsets(root, range.start, range.end))
      .filter(Boolean);
    if (ranges.length > 0) {
      CSS.highlights.set(name, new Highlight(...ranges));
    } else {
      CSS.highlights.delete(name);
    }
  });
};

const offsetsFromRange = (root, range) => {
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

// Shared markdown renderer. Selecting text pops up a small colour palette so
// highlighting never needs a separate tool button.
const MarkdownContent = ({ content, images = [], className = "", storageKey }) => {
  const contentRef = useRef(null);
  const selectionTimer = useRef(null);
  const [highlights, setHighlights] = useSyncedAnnotation(
    "highlight",
    storageKey || "",
    {}
  );
  const [popover, setPopover] = useState(null);
  const [activeColor, setActiveColor] = useState("yellow");
  const supported = supportsHighlights();

  // Stable component map: re-rendering with new function identities would
  // remount the markdown and detach the ranges backing the highlights.
  const components = useMemo(
    () => ({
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

  const rendered = useMemo(
    () => (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkColorText]}
        urlTransform={(url) => url}
        components={components}
      >
        {content}
      </ReactMarkdown>
    ),
    [components, content]
  );

  useEffect(() => {
    paintHighlights(contentRef.current, highlights);
  }, [highlights, content]);

  // Anything that re-renders the article (toggling the video, images loading)
  // replaces the text nodes a highlight range points at. Repaint when that
  // happens so the colour never silently disappears.
  useEffect(() => {
    const root = contentRef.current;
    if (!supported || !root) return undefined;
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        paintHighlights(root, highlights);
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
  }, [highlights, supported, content]);

  useEffect(() => () => clearHighlightLayers(), []);

  const showForSelection = useCallback(() => {
    if (!supported) return;
    const root = contentRef.current;
    const selection = window.getSelection();
    if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed) {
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
    const left = Math.max(
      8,
      Math.min(
        window.innerWidth - POPOVER_WIDTH - 8,
        rect.left + rect.width / 2 - POPOVER_WIDTH / 2
      )
    );
    const top = rect.top > 72 ? rect.top - 52 : rect.bottom + 12;
    setPopover({ ...offsets, left, top });
  }, [supported]);

  useEffect(() => {
    if (!supported) return undefined;

    const onSelectionChange = () => {
      if (selectionTimer.current) clearTimeout(selectionTimer.current);
      selectionTimer.current = setTimeout(showForSelection, 160);
    };
    const hide = () => setPopover(null);
    const onKeyDown = (event) => {
      if (event.key === "Escape") setPopover(null);
    };

    document.addEventListener("selectionchange", onSelectionChange);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      if (selectionTimer.current) clearTimeout(selectionTimer.current);
      document.removeEventListener("selectionchange", onSelectionChange);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [showForSelection, supported]);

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

  if (!content) return null;

  return (
    <>
      <div
        ref={contentRef}
        onMouseUp={showForSelection}
        className={`markdown-body font-reading break-words [overflow-wrap:anywhere] leading-[1.75] text-slate-700 dark:text-slate-300 ${className}`}
      >
        {rendered}
      </div>

      {popover && supported && (
        <div
          role="toolbar"
          aria-label="Highlight selected text"
          onMouseDown={(event) => event.preventDefault()}
          style={{ top: popover.top, left: popover.left, width: POPOVER_WIDTH }}
          className="fixed z-[60] flex items-center justify-between gap-1 rounded-full border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-center gap-1">
            {HIGHLIGHT_COLORS.map((color) => (
              <button
                key={color.key}
                type="button"
                title={`${color.label} highlight`}
                aria-label={`${color.label} highlight`}
                onClick={() => applyColor(color.key)}
                className={`h-7 w-7 rounded-full border border-black/10 transition-transform hover:scale-110 ${
                  activeColor === color.key
                    ? "ring-2 ring-slate-400 ring-offset-1 dark:ring-slate-500 dark:ring-offset-slate-900"
                    : ""
                }`}
                style={{ backgroundColor: color.swatch }}
              />
            ))}
          </div>
          <span className="h-6 w-px bg-slate-300 dark:bg-slate-700" />
          <button
            type="button"
            title="Remove highlight"
            aria-label="Remove highlight"
            onClick={() => applyColor("eraser")}
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            ⌫
          </button>
        </div>
      )}
    </>
  );
};

export default MarkdownContent;
