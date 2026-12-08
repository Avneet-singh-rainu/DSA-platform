import api from "./authApi";
import { API_BASE } from "./apiBase";

// Per-article annotations (pen drawings, text highlights, reader notes).
// localStorage is always the fast local copy; when the reader is signed in the
// same JSON is mirrored to Postgres so it follows them across devices.
const PREFIX = {
  drawing: "eatcode-drawings:",
  highlight: "eatcode-highlights:",
  notes: "eatcode-notes:",
  progress: "eatcode-progress:",
  format: "eatcode-formats:",
};

export const annotationKey = (kind, topicId) =>
  `${PREFIX[kind] || "eatcode-annotations:"}${topicId}`;

export function readLocal(kind, topicId) {
  if (!topicId) return null;
  try {
    const raw = localStorage.getItem(annotationKey(kind, topicId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeLocal(kind, topicId, data) {
  if (!topicId) return;
  try {
    localStorage.setItem(annotationKey(kind, topicId), JSON.stringify(data));
  } catch {
    // Storage can be unavailable in private/incognito contexts.
  }
}

export function canSync() {
  try {
    return Boolean(sessionStorage.getItem("token"));
  } catch {
    return false;
  }
}

export function hasContent(data) {
  if (!data) return false;
  if (Array.isArray(data)) return data.length > 0;
  if (typeof data === "object") {
    return Object.values(data).some((value) =>
      Array.isArray(value) ? value.length > 0 : Boolean(value)
    );
  }
  return false;
}

export function annotationStatusLabel(status, signedIn = canSync()) {
  if (status === "loading") return "Loading saved work…";
  if (status === "saving") return "Saving…";
  if (status === "synced") return "Synced to your account";
  if (status === "full") return "Too large to sync — kept on this device";
  return signedIn
    ? "Saved on this device"
    : "Saved on this device · sign in to sync";
}

export async function fetchAnnotation(kind, topicId) {
  if (!topicId || !canSync()) return null;
  const { data } = await api.get(
    `${API_BASE}/api/annotations/${encodeURIComponent(topicId)}/${kind}`
  );
  return data?.data ?? null;
}

export async function pushAnnotation(kind, topicId, data) {
  if (!topicId) return { ok: false, reason: "missing" };
  if (!canSync()) return { ok: false, reason: "anonymous" };
  try {
    const { data: body } = await api.put(
      `${API_BASE}/api/annotations/${encodeURIComponent(topicId)}/${kind}`,
      { data }
    );
    return { ok: true, ...body };
  } catch (error) {
    const code = error.response?.data?.code;
    return { ok: false, reason: code || "error" };
  }
}
