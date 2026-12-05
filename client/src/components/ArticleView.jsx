import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import ReactPlayer from "react-player";
import MarkdownContent from "./MarkdownContent";
import DrawingBoard from "./DrawingBoard";
import ArticleNotes from "./ArticleNotes";
import useSyncedAnnotation from "../hooks/useSyncedAnnotation";
import useBookmarks from "../hooks/useBookmarks";
import { caretRectAt, offsetFromRange, textLength, textOffsetAt } from "../utils/textPosition";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Long-form article view for kind === "article" (e.g. LangChain track).
// Body comes from `content` (markdown); diagrams from `exampleImages`.
// Place an image mid-article with ![](image:N) — unreferenced images
// are appended as figures at the end.
const ArticleView = ({ data, bookmarked, onToggleBookmark }) => {
  const navigate = useNavigate();
  const [showVideo, setShowVideo] = useState(true);
  const [notesOpen, setNotesOpen] = useState(false);
  const [markerTop, setMarkerTop] = useState(null);
  const cardRef = useRef(null);

  const key = String(data?._id || data?.id || data?.title || "");

  // Notes and the "read up to here" mark are per-reader annotations, so they
  // follow the same local-first + account-sync path as highlights/drawings.
  const [notes, setNotes, notesStatus] = useSyncedAnnotation("notes", key, []);
  const [progress, setProgress] = useSyncedAnnotation("progress", key, null);

  // TrackDocs owns the bookmark set so the sidebar star and the article star
  // stay in step; direct article pages fall back to their own copy.
  const ownBookmarks = useBookmarks({ enabled: !onToggleBookmark });
  const isSaved = onToggleBookmark
    ? Boolean(bookmarked)
    : ownBookmarks.isBookmarked(key);

  const noteCount = Array.isArray(notes) ? notes.length : 0;
  const hasProgress = Number.isFinite(progress?.offset);
  const percent = hasProgress ? clamp(Math.round(progress.percent || 0), 0, 100) : 0;

  const images = (data.exampleImages || []).filter(Boolean);
  const referenced = new Set(
    [...(data.content || "").matchAll(/!\[.*?\]\(image:(\d+)\)/g)].map((m) =>
      Number(m[1])
    )
  );
  const trailing = images.filter((_, i) => !referenced.has(i));

  const getRoot = () => cardRef.current?.querySelector(".markdown-body") || null;

  useEffect(() => {
    setNotesOpen(false);
    setMarkerTop(null);
  }, [key]);

  // Place the "read up to here" line at the stored character, then keep it
  // aligned through resizes, font swaps, image loads, and sidebar reflow.
  useEffect(() => {
    if (!hasProgress) {
      setMarkerTop(null);
      return undefined;
    }

    const place = () => {
      const card = cardRef.current;
      const root = card?.querySelector(".markdown-body");
      if (!card || !root) {
        setMarkerTop(null);
        return;
      }
      const rect = caretRectAt(root, progress.offset);
      if (!rect) {
        setMarkerTop(null);
        return;
      }
      const cardRect = card.getBoundingClientRect();
      const top = rect.top - cardRect.top - card.clientTop + card.scrollTop;
      setMarkerTop(top > 0 ? top : 0);
    };

    const frame = window.requestAnimationFrame(place);
    const timer = window.setTimeout(place, 300);
    window.addEventListener("resize", place);
    document.fonts?.ready.then(place);

    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(place);
      const card = cardRef.current;
      const root = card?.querySelector(".markdown-body");
      if (card) observer.observe(card);
      if (root) observer.observe(root);
    }

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("resize", place);
      observer?.disconnect();
    };
  }, [hasProgress, progress?.offset, key, data?.content]);

  const markHere = () => {
    const root = getRoot();
    if (!root) return;

    let offset = null;
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0 && !selection.isCollapsed) {
      offset = offsetFromRange(root, selection.getRangeAt(0));
    }

    if (offset == null) {
      const rootRect = root.getBoundingClientRect();
      const cardRect = cardRef.current?.getBoundingClientRect();
      const top = clamp(
        Math.max(0, cardRect?.top ?? 0) + 56,
        rootRect.top + 4,
        Math.max(rootRect.top + 4, rootRect.bottom - 4)
      );
      const left = rootRect.left + Math.min(48, Math.max(12, rootRect.width / 2));
      offset = textOffsetAt(root, left, top);
    }

    const total = textLength(root);
    if (offset == null && total > 0) {
      // Last resort: estimate from how far the article is scrolled.
      const card = cardRef.current;
      const scrollable = card && card.scrollHeight > card.clientHeight + 8;
      let fraction = 0;
      if (scrollable) {
        fraction = card.scrollTop / Math.max(1, card.scrollHeight - card.clientHeight);
      } else {
        const rootRect = root.getBoundingClientRect();
        fraction = (window.innerHeight * 0.35 - rootRect.top) / Math.max(1, rootRect.height);
      }
      offset = Math.round(total * clamp(fraction, 0, 1));
    }

    if (offset == null) return;

    const pct = total > 0 ? clamp(Math.round((offset / total) * 100), 0, 100) : 0;
    setProgress({
      offset: clamp(offset, 0, total),
      percent: pct,
      updatedAt: new Date().toISOString(),
    });
    window.getSelection()?.removeAllRanges();
  };

  const scrollToProgress = () => {
    const card = cardRef.current;
    const root = getRoot();
    if (!card || !root || !hasProgress) return;
    const rect = caretRectAt(root, progress.offset);
    if (!rect) return;

    if (card.scrollHeight > card.clientHeight + 8) {
      const cardRect = card.getBoundingClientRect();
      card.scrollTo({
        top: Math.max(0, card.scrollTop + rect.top - cardRect.top - 72),
        behavior: "smooth",
      });
    } else {
      window.scrollTo({
        top: Math.max(0, window.scrollY + rect.top - 96),
        behavior: "smooth",
      });
    }
  };

  const toggleBookmark = async () => {
    const result = onToggleBookmark
      ? await onToggleBookmark(key)
      : await ownBookmarks.toggle(key);
    if (result?.needsLogin) navigate("/login");
  };

  const actionBtn =
    "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400";

  return (
    <div
      ref={cardRef}
      className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 lg:p-8 lg:overflow-y-auto lg:min-h-0"
    >
      <div className="sticky top-14 z-20 -mx-4 -mt-4 mb-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:-mx-6 sm:-mt-6 sm:px-6 lg:-mx-8 lg:-mt-8 lg:px-8">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Reading
        </span>
        {hasProgress && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {percent}%
          </span>
        )}

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={toggleBookmark}
            title={isSaved ? "Remove bookmark" : "Bookmark this article"}
            aria-pressed={isSaved}
            className={`${actionBtn} ${
              isSaved
                ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <span aria-hidden="true">{isSaved ? "★" : "☆"}</span>
            {isSaved ? "Saved" : "Save"}
          </button>

          <button
            type="button"
            onClick={() => setNotesOpen(true)}
            title="Open my notes for this article"
            className={`${actionBtn} border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800`}
          >
            <span aria-hidden="true">✎</span>
            Notes
            <span className="rounded-full bg-slate-200 px-1.5 text-[10px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
              {noteCount}
            </span>
          </button>

          {hasProgress && (
            <button
              type="button"
              onClick={scrollToProgress}
              title="Jump back to where you stopped reading"
              className={`${actionBtn} border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40`}
            >
              <span aria-hidden="true">↧</span>
              Resume
            </button>
          )}

          <button
            type="button"
            onClick={markHere}
            title="Mark the current reading position"
            className={`${actionBtn} border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-500`}
          >
            <span aria-hidden="true">⚑</span>
            {hasProgress ? "Update mark" : "Mark here"}
          </button>
        </div>
      </div>

      <h1 className="break-words text-3xl font-bold text-slate-900 sm:text-4xl dark:text-white">
        {data.title}
      </h1>
      {(data.tags || []).length > 0 && (
        <div className="text-sm text-slate-500 dark:text-slate-400 mt-2 mb-4">
          {(data.tags || []).join(" · ")}
        </div>
      )}
      {data.desc && (
        <p className="mb-4 whitespace-normal break-words text-lg font-medium leading-relaxed text-slate-700 dark:text-slate-200">
          {data.desc}
        </p>
      )}

      {data.content && (
        <MarkdownContent
          content={data.content}
          images={images}
          className="mt-2 text-[17px] sm:text-lg"
          storageKey={key}
        />
      )}

      {trailing.length > 0 && (
        <div className="mt-6 space-y-4">
          {trailing.map((src) => {
            const i = images.indexOf(src);
            return (
              <figure key={src.slice(0, 32) + i}>
                <img
                  src={src}
                  alt={`${data.title} diagram ${i + 1}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 w-full"
                  loading="lazy"
                />
                <figcaption className="text-xs text-slate-500 dark:text-slate-400 mt-1 text-center">
                  Figure {i + 1}
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      <div className="flex gap-4 mt-6 text-sm">
        {data.link && (
          <a
            href={data.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            Reference link →
          </a>
        )}
        {data.videoUrl && (
          <button
            onClick={() => setShowVideo((v) => !v)}
            className="text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            {showVideo ? "Hide video" : "Watch video"}
          </button>
        )}
      </div>

      {showVideo && data.videoUrl && (
        <div className="mt-4 aspect-video bg-black rounded-lg overflow-hidden">
          <ReactPlayer
            url={data.videoUrl}
            controls
            width="100%"
            height="100%"
          />
        </div>
      )}

      {hasProgress && markerTop != null && (
        <div
          style={{ top: markerTop }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 z-10 -translate-y-1/2 border-t-2 border-dashed border-emerald-500/80 sm:inset-x-4"
        >
          <span className="absolute -left-1 -top-[7px] h-3 w-3 rounded-full border-2 border-white bg-emerald-500 shadow dark:border-slate-900" />
          <span className="absolute -top-3 right-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            Read to here · {percent}%
          </span>
        </div>
      )}

      <DrawingBoard storageKey={key} />

      <ArticleNotes
        open={notesOpen}
        onClose={() => setNotesOpen(false)}
        notes={notes}
        setNotes={setNotes}
        status={notesStatus}
        title={data.title}
      />
    </div>
  );
};

export default ArticleView;
