import { useCallback, useEffect, useRef, useState } from "react";
import api from "../utils/authApi";
import { API_BASE } from "../utils/apiBase";
import fetchUserByid from "../utils/fetchUserById";

function storedUserId() {
  try {
    const raw = sessionStorage.getItem("user");
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    const user = Array.isArray(parsed) ? parsed[0] : parsed;
    return user?._id || user?.id || "";
  } catch {
    return "";
  }
}

// Track/article bookmarks live in the existing User.bookmarks array, so a
// guide saved here also shows up in the profile and the problem-list filters.
// `enabled` lets a parent own the state (TrackDocs) while standalone article
// pages still get their own copy.
export default function useBookmarks({ enabled = true } = {}) {
  const [userId] = useState(storedUserId);
  const [bookmarks, setBookmarks] = useState(() => new Set());
  const bookmarksRef = useRef(bookmarks);
  bookmarksRef.current = bookmarks;

  const commit = useCallback((next) => {
    bookmarksRef.current = next;
    setBookmarks(next);
  }, []);

  useEffect(() => {
    if (!enabled || !userId) return undefined;
    let cancelled = false;
    fetchUserByid(userId)
      .then((user) => {
        if (!cancelled && user) commit(new Set(user.bookmarks || []));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled, userId, commit]);

  const toggle = useCallback(
    async (topicId) => {
      if (!topicId) return { ok: false, reason: "missing" };
      if (!userId) return { ok: false, needsLogin: true };

      const wasSaved = bookmarksRef.current.has(topicId);
      const optimistic = new Set(bookmarksRef.current);
      if (wasSaved) optimistic.delete(topicId);
      else optimistic.add(topicId);
      commit(optimistic);

      try {
        await api.post(`${API_BASE}/user/${userId}/${topicId}`);
        return { ok: true, saved: !wasSaved };
      } catch (error) {
        const rollback = new Set(bookmarksRef.current);
        if (wasSaved) rollback.add(topicId);
        else rollback.delete(topicId);
        commit(rollback);
        return {
          ok: false,
          needsLogin: error.response?.status === 401,
          reason: "request_failed",
        };
      }
    },
    [userId, commit]
  );

  return {
    bookmarks,
    userId,
    signedIn: Boolean(userId),
    isBookmarked: (topicId) => bookmarks.has(topicId),
    toggle,
  };
}
