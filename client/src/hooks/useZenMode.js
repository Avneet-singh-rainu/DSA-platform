import { useEffect, useState } from "react";

const EVENT = "eatcode:zen-toggle";

const isTypingTarget = (target) => {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
};

// Zen mode hides the navbar and the guide sidebar so only the article remains.
// It is session-only: leaving the page or pressing Esc/again restores the app.
export default function useZenMode() {
  const [zen, setZen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.zen = zen ? "on" : "off";
    window.dispatchEvent(new CustomEvent("eatcode:zen", { detail: { zen } }));
  }, [zen]);

  useEffect(() => {
    const toggle = () => setZen((previous) => !previous);
    const onKey = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (event.key === "Escape") {
        setZen(false);
        return;
      }
      if (event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        setZen((previous) => !previous);
      }
    };
    window.addEventListener(EVENT, toggle);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(EVENT, toggle);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return zen;
}

export function toggleZen() {
  window.dispatchEvent(new CustomEvent(EVENT));
}
