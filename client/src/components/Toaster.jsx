import React, { useCallback, useEffect, useRef, useState } from "react";
import { TOAST_EVENT } from "../utils/toast";

const MAX_TOASTS = 3;

// Bottom-centre stack, above everything else. Toasts with an undo callback get
// an "Undo" button; the rest just acknowledge the action.
const Toaster = () => {
  const [items, setItems] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    setItems((previous) => previous.filter((item) => item.id !== id));
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  useEffect(() => {
    const onToast = (event) => {
      const detail = event.detail;
      if (!detail?.id) return;
      setItems((previous) => [...previous.slice(-(MAX_TOASTS - 1)), detail]);
      const timer = window.setTimeout(() => dismiss(detail.id), detail.duration);
      timersRef.current.set(detail.id, timer);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    const timers = timersRef.current;
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, [dismiss]);

  if (items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[90] flex flex-col items-center gap-2 px-4 print:hidden"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-sm text-slate-700 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
        >
          <span className="min-w-0 flex-1 break-words">{item.message}</span>
          {item.actionLabel && (
            <button
              type="button"
              onClick={() => {
                item.onAction?.();
                dismiss(item.id);
              }}
              className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
            >
              {item.actionLabel}
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => dismiss(item.id)}
            className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
};

export default Toaster;
