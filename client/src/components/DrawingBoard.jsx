import React, { useEffect, useRef, useState } from "react";
import useSyncedAnnotation from "../hooks/useSyncedAnnotation";
import { canSync, annotationStatusLabel } from "../utils/annotations";

const DRAW_COLORS = [
  { label: "Ink", value: "#0f172a" },
  { label: "White", value: "#ffffff" },
  { label: "Red", value: "#dc2626" },
  { label: "Blue", value: "#2563eb" },
  { label: "Green", value: "#16a34a" },
  { label: "Orange", value: "#ea580c" },
];

const WIDTHS = [
  { label: "Thin", value: 2 },
  { label: "Medium", value: 4 },
  { label: "Thick", value: 8 },
];

const prepareCanvas = (canvas) => {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.round(rect.width * dpr));
  const height = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);
  return { ctx, rect };
};

// The article body the pen is drawn over. Anchoring strokes to it is what
// keeps them on the same words after the text rewraps at another width.
const contentRoot = (canvas) => {
  const card = canvas?.parentElement;
  return card ? card.querySelector(".markdown-body") : null;
};

const caretRectAt = (root, offset) => {
  if (!root || !Number.isFinite(offset) || offset < 0) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let position = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const length = node.nodeValue.length;
    if (offset <= position + length) {
      const local = Math.max(0, Math.min(length, offset - position));
      const range = document.createRange();
      range.setStart(node, local);
      range.setEnd(node, local);
      const rect = range.getBoundingClientRect();
      if (rect && (rect.height || rect.width || rect.top || rect.left)) {
        return rect;
      }
      const parent = node.parentElement;
      return parent ? parent.getBoundingClientRect() : null;
    }
    position += length;
  }
  return null;
};

// Character offset of the caret nearest a viewport point. Same coordinate
// system as text highlights, so both stay glued to the copy.
const textOffsetAt = (root, clientX, clientY) => {
  let range = null;
  if (document.caretRangeFromPoint) {
    range = document.caretRangeFromPoint(clientX, clientY);
  } else if (document.caretPositionFromPoint) {
    const position = document.caretPositionFromPoint(clientX, clientY);
    if (position) {
      range = document.createRange();
      range.setStart(position.offsetNode, position.offset);
    }
  }
  if (!range || !root.contains(range.startContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(range.startContainer, range.startOffset);
  return before.toString().length;
};

const roundPoints = (points) =>
  points.map((point) => ({
    x: Math.round(point.x * 1000) / 1000,
    y: Math.round(point.y * 1000) / 1000,
  }));

// A stroke is kept twice: a stable text anchor plus pixel offsets from that
// caret. Legacy strokes (normalized points only) still paint as before.
const anchorStroke = (canvas, stroke) => {
  const root = contentRoot(canvas);
  const rect = canvas.getBoundingClientRect();
  const first = stroke.points[0];
  if (!root || !first || !rect.width || !rect.height) {
    return { ...stroke, points: roundPoints(stroke.points) };
  }

  const clientX = rect.left + first.x * rect.width;
  const clientY = rect.top + first.y * rect.height;

  // Hit testing would return the canvas itself while the pen is active.
  const previousEvents = canvas.style.pointerEvents;
  canvas.style.pointerEvents = "none";
  const offset = textOffsetAt(root, clientX, clientY);
  canvas.style.pointerEvents = previousEvents;

  const anchorRect = offset == null ? null : caretRectAt(root, offset);
  if (offset == null || !anchorRect) {
    return { ...stroke, points: roundPoints(stroke.points) };
  }

  return {
    tool: stroke.tool,
    color: stroke.color,
    width: stroke.width,
    anchor: offset,
    anchorPoints: stroke.points.map((point) => [
      Math.round((rect.left + point.x * rect.width - anchorRect.left) * 10) / 10,
      Math.round((rect.top + point.y * rect.height - anchorRect.top) * 10) / 10,
    ]),
  };
};

const paintStroke = (ctx, rect, stroke, root) => {
  let points = null;

  if (
    root &&
    typeof stroke.anchor === "number" &&
    Array.isArray(stroke.anchorPoints)
  ) {
    const anchorRect = caretRectAt(root, stroke.anchor);
    if (anchorRect) {
      points = stroke.anchorPoints.map(([dx, dy]) => ({
        x: anchorRect.left - rect.left + dx,
        y: anchorRect.top - rect.top + dy,
      }));
    }
  }

  if (!points) {
    points = (stroke.points || []).map((point) => ({
      x: point.x * rect.width,
      y: point.y * rect.height,
    }));
  }
  if (!points.length) return;

  ctx.save();
  ctx.globalCompositeOperation =
    stroke.tool === "eraser" ? "destination-out" : "source-over";
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (points.length === 1) {
    const point = points[0];
    ctx.beginPath();
    ctx.arc(point.x, point.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) {
      ctx.lineTo(points[index].x, points[index].y);
    }
    ctx.stroke();
  }
  ctx.restore();
};

const paintStrokes = (canvas, strokes) => {
  if (!canvas) return;
  const prepared = prepareCanvas(canvas);
  if (!prepared) return;
  const root = contentRoot(canvas);
  strokes.forEach((stroke) =>
    paintStroke(prepared.ctx, prepared.rect, stroke, root)
  );
};

const drawLiveSegment = (canvas, stroke, from, to) => {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = window.devicePixelRatio || 1;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation =
    stroke.tool === "eraser" ? "destination-out" : "source-over";
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(from.x * rect.width, from.y * rect.height);
  ctx.lineTo(to.x * rect.width, to.y * rect.height);
  ctx.stroke();
  ctx.restore();
};

const pointFromEvent = (canvas, event) => {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  return {
    x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
  };
};

// Transparent pen layer over the article. Strokes are stored as normalized
// coordinates so they survive resizes and can be replayed on return.
const DrawingBoard = ({ storageKey, onActivate }) => {
  const key = storageKey ? String(storageKey) : "";
  const canvasRef = useRef(null);
  const [strokes, setStrokes, syncStatus] = useSyncedAnnotation("drawing", key, []);
  const strokesRef = useRef([]);
  const currentStrokeRef = useRef(null);
  const [mode, setMode] = useState(false);
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState(DRAW_COLORS[0].value);
  const [width, setWidth] = useState(4);

  useEffect(() => {
    setMode(false);
    setTool("pen");
    currentStrokeRef.current = null;
  }, [key]);

  useEffect(() => {
    const safeStrokes = Array.isArray(strokes) ? strokes : [];
    strokesRef.current = safeStrokes;
    const canvas = canvasRef.current;
    if (canvas) paintStrokes(canvas, safeStrokes);
  }, [strokes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const redraw = () => paintStrokes(canvas, strokesRef.current);
    const observer = new ResizeObserver(redraw);
    observer.observe(canvas);
    if (canvas.parentElement) observer.observe(canvas.parentElement);
    window.addEventListener("resize", redraw);
    // Web fonts swap in after first paint and rewrap the text underneath.
    document.fonts?.ready.then(redraw);
    redraw();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", redraw);
    };
  }, []);

  const updateStrokes = (next) => {
    strokesRef.current = next;
    setStrokes(next);
  };

  const toggleMode = () => {
    if (!mode) onActivate?.();
    setMode((value) => {
      if (!value) setTool("pen");
      return !value;
    });
  };

  const handlePointerDown = (event) => {
    if (!mode) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    const canvas = canvasRef.current;
    const point = canvas ? pointFromEvent(canvas, event) : null;
    if (!canvas || !point) return;
    paintStrokes(canvas, strokesRef.current);
    const stroke = {
      tool,
      color,
      width: tool === "eraser" ? 22 : width,
      points: [point],
    };
    currentStrokeRef.current = stroke;
    paintStroke(canvas.getContext("2d"), canvas.getBoundingClientRect(), stroke);
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic/touch pointers may not support capture.
    }
  };

  const handlePointerMove = (event) => {
    const stroke = currentStrokeRef.current;
    const canvas = canvasRef.current;
    if (!stroke || !canvas) return;
    event.preventDefault();
    const point = pointFromEvent(canvas, event);
    if (!point) return;
    const previous = stroke.points[stroke.points.length - 1];
    if (Math.hypot(point.x - previous.x, point.y - previous.y) < 0.0015) return;
    stroke.points.push(point);
    drawLiveSegment(canvas, stroke, previous, point);
  };

  const finishStroke = (event) => {
    const stroke = currentStrokeRef.current;
    const canvas = canvasRef.current;
    if (!stroke) return;
    currentStrokeRef.current = null;
    if (canvas) {
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        // Nothing to release.
      }
    }
    // Store the stroke anchored to the text under it so it survives resizes
    // and rewrapping instead of drifting with the page.
    updateStrokes([...strokesRef.current, anchorStroke(canvas, stroke)]);
  };

  const undo = () => {
    if (!strokesRef.current.length) return;
    updateStrokes(strokesRef.current.slice(0, -1));
  };

  const clear = () => {
    updateStrokes([]);
    const canvas = canvasRef.current;
    if (canvas) paintStrokes(canvas, []);
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        className={`absolute inset-0 z-20 h-full w-full ${
          mode ? "pointer-events-auto cursor-crosshair touch-none" : "pointer-events-none"
        }`}
      />

      <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2 print:hidden">
        {mode && (
          <div className="flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-1.5 rounded-2xl border border-slate-300 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <span className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Pen
            </span>
            {DRAW_COLORS.map((option) => (
              <button
                key={option.value}
                type="button"
                title={`${option.label} pen`}
                aria-label={`${option.label} pen`}
                onClick={() => {
                  setColor(option.value);
                  setTool("pen");
                }}
                className={`h-7 w-7 rounded-full border border-black/20 transition-transform hover:scale-110 ${
                  tool === "pen" && color === option.value
                    ? "ring-2 ring-emerald-500 ring-offset-1 dark:ring-offset-slate-900"
                    : ""
                }`}
                style={{ backgroundColor: option.value }}
              />
            ))}

            <span className="mx-0.5 h-6 w-px bg-slate-300 dark:bg-slate-700" />
            {WIDTHS.map((option) => (
              <button
                key={option.value}
                type="button"
                title={`${option.label} stroke`}
                aria-label={`${option.label} stroke`}
                onClick={() => {
                  setWidth(option.value);
                  setTool("pen");
                }}
                className={`flex h-7 w-7 items-center justify-center rounded-full border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800 ${
                  width === option.value && tool === "pen"
                    ? "ring-2 ring-emerald-500"
                    : ""
                }`}
              >
                <span
                  className="rounded-full bg-current"
                  style={{ width: option.value + 2, height: option.value + 2 }}
                />
              </button>
            ))}

            <span className="mx-0.5 h-6 w-px bg-slate-300 dark:bg-slate-700" />
            <button
              type="button"
              title="Eraser"
              aria-label="Eraser"
              onClick={() => setTool("eraser")}
              className={`rounded-full px-2.5 py-1 text-sm font-semibold ${
                tool === "eraser"
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              Erase
            </button>
            <button
              type="button"
              title="Undo last stroke"
              aria-label="Undo last stroke"
              onClick={undo}
              disabled={strokes.length === 0}
              className="rounded-full px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Undo
            </button>
            <button
              type="button"
              title="Clear all drawings"
              aria-label="Clear all drawings"
              onClick={clear}
              disabled={strokes.length === 0}
              className="rounded-full px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Clear
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={toggleMode}
          className={`rounded-full px-4 py-2 text-sm font-bold text-white shadow-lg transition ${
            mode
              ? "bg-rose-600 hover:bg-rose-500"
              : "bg-emerald-600 hover:bg-emerald-500"
          }`}
        >
          {mode ? "Done drawing" : "✏️ Draw"}
        </button>

        {(mode || strokes.length > 0) && (
          <span className="rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-slate-500 shadow dark:bg-slate-900/95 dark:text-slate-400">
            {annotationStatusLabel(syncStatus, canSync())}
          </span>
        )}
      </div>
    </>
  );
};

export default DrawingBoard;
