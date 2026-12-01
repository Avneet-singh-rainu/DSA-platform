import { useEffect, useRef, useState } from "react";
import {
  canSync,
  fetchAnnotation,
  hasContent,
  pushAnnotation,
  readLocal,
  writeLocal,
} from "../utils/annotations";

const SAVE_DELAY = 700;

// Keeps one annotation kind (drawing or highlight) for one article in sync.
// Order of truth: the account copy when signed in, otherwise localStorage.
// Status is exposed so the UI can say where the work is saved.
export default function useSyncedAnnotation(kind, topicId, emptyValue) {
  const emptyRef = useRef(emptyValue);
  const [value, setValue] = useState(emptyValue);
  const [status, setStatus] = useState("local");
  const readyRef = useRef(false);
  const valueRef = useRef(emptyValue);
  const timerRef = useRef(null);
  const id = topicId || "";

  valueRef.current = value;

  useEffect(() => {
    readyRef.current = false;
    clearTimeout(timerRef.current);

    const local = id ? readLocal(kind, id) : null;
    const initial = local ?? emptyRef.current;
    setValue(initial);

    if (!id) {
      readyRef.current = true;
      return undefined;
    }

    if (!canSync()) {
      readyRef.current = true;
      setStatus("local");
      return undefined;
    }

    let cancelled = false;
    setStatus("loading");

    fetchAnnotation(kind, id)
      .then((remote) => {
        if (cancelled) return;
        // If the reader already drew or highlighted while this request was in
        // flight, their new work wins over the older account copy.
        const untouched = valueRef.current === initial;
        if (hasContent(remote) && untouched) {
          setValue(remote);
          writeLocal(kind, id, remote);
          setStatus("synced");
        } else if (hasContent(remote)) {
          setStatus("synced");
        } else if (hasContent(initial)) {
          pushAnnotation(kind, id, initial).then((result) => {
            if (!cancelled) {
              setStatus(result.ok ? "synced" : statusFor(result));
            }
          });
        } else {
          setStatus("synced");
        }
        readyRef.current = true;
      })
      .catch(() => {
        if (!cancelled) {
          readyRef.current = true;
          setStatus("local");
        }
      });

    return () => {
      cancelled = true;
      clearTimeout(timerRef.current);
    };
  }, [kind, id]);

  useEffect(() => {
    if (!readyRef.current || !id) return undefined;
    writeLocal(kind, id, value);

    if (!canSync()) {
      setStatus("local");
      return undefined;
    }

    setStatus("saving");
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      pushAnnotation(kind, id, valueRef.current).then((result) => {
        setStatus(result.ok ? "synced" : statusFor(result));
      });
    }, SAVE_DELAY);

    return () => clearTimeout(timerRef.current);
  }, [value, kind, id]);

  return [value, setValue, status];
}

function statusFor(result) {
  if (result.reason === "too_large" || result.reason === "account_full") {
    return "full";
  }
  if (result.reason === "anonymous") return "local";
  return "local";
}
