import React, { useEffect, useMemo, useState } from "react";
import { annotationStatusLabel, canSync } from "../utils/annotations";

const newId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function timeLabel(iso) {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const diff = Date.now() - then;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return new Date(then).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: new Date(then).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

// Private notes for one article. Notes are local-first and mirror to the
// account through the same annotation API as highlights and drawings.
const ArticleNotes = ({ open, onClose, notes, setNotes, status, title }) => {
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");

  const list = useMemo(() => {
    const safe = Array.isArray(notes) ? notes : [];
    return [...safe].sort((a, b) =>
      String(b.updatedAt || b.createdAt || "").localeCompare(
        String(a.updatedAt || a.createdAt || "")
      )
    );
  }, [notes]);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setEditingId(null);
      setEditText("");
    }
  }, [open]);

  const addNote = () => {
    const text = draft.trim();
    if (!text) return;
    const now = new Date().toISOString();
    setNotes((previous) => [
      { id: newId(), text, createdAt: now, updatedAt: now },
      ...(Array.isArray(previous) ? previous : []),
    ]);
    setDraft("");
  };

  const startEdit = (note) => {
    setEditingId(note.id);
    setEditText(note.text || "");
  };

  const saveEdit = () => {
    const text = editText.trim();
    if (!text) return;
    const now = new Date().toISOString();
    setNotes((previous) =>
      (Array.isArray(previous) ? previous : []).map((note) =>
        note.id === editingId ? { ...note, text, updatedAt: now } : note
      )
    );
    setEditingId(null);
    setEditText("");
  };

  const removeNote = (id) => {
    if (!window.confirm("Delete this note?")) return;
    setNotes((previous) =>
      (Array.isArray(previous) ? previous : []).filter((note) => note.id !== id)
    );
    if (editingId === id) setEditingId(null);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] print:hidden">
      <div
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-label="My notes for this article"
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <header className="shrink-0 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                <span aria-hidden="true">✎</span> My notes
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                  {list.length}
                </span>
              </h2>
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {title || "This article"} · only you can see these
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notes"
              title="Close notes"
              className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              ✕
            </button>
          </div>
          <p className="mt-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            {annotationStatusLabel(status, canSync())}
          </p>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {list.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-slate-700">
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                No notes yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Jot down questions, takeaways, or a reminder of where you
                stopped. They stay attached to this article.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {list.map((note) => {
                const editing = editingId === note.id;
                return (
                  <li
                    key={note.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    {editing ? (
                      <div>
                        <textarea
                          autoFocus
                          value={editText}
                          onChange={(event) => setEditText(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                              saveEdit();
                            }
                          }}
                          rows={4}
                          className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={saveEdit}
                            disabled={!editText.trim()}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                          {note.text}
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span
                            className="text-[11px] text-slate-400 dark:text-slate-500"
                            title={note.updatedAt || note.createdAt || ""}
                          >
                            {timeLabel(note.updatedAt || note.createdAt)}
                          </span>
                          <span className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(note)}
                              aria-label="Edit note"
                              title="Edit note"
                              className="rounded-md px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => removeNote(note.id)}
                              aria-label="Delete note"
                              title="Delete note"
                              className="rounded-md px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                            >
                              Delete
                            </button>
                          </span>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="shrink-0 border-t border-slate-200 p-4 dark:border-slate-800">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) addNote();
            }}
            rows={3}
            placeholder="Add a note for yourself..."
            className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              Ctrl/⌘ + Enter to add
            </span>
            <button
              type="button"
              onClick={addNote}
              disabled={!draft.trim()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-emerald-600/30 hover:bg-emerald-500 disabled:opacity-40"
            >
              Add note
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
};

export default ArticleNotes;
