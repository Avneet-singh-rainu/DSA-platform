import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ArticleView from "./ArticleView";
import useBookmarks from "../hooks/useBookmarks";
import fetchUserByid from "../utils/fetchUserById";

function getStoredUser() {
  try {
    const raw = sessionStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed[0] : parsed;
  } catch {
    return null;
  }
}

// ArticleView announces a completion toggle so the sidebar tick updates without
// a refetch. Name kept in one place for both sides.
const COMPLETED_EVENT = "eatcode:completed";

// Docs layout for article tracks: organised, collapsible topic sidebar + article.
// groups: [{ name, items: [{...article}] }]
const clampWidth = (width) =>
  Math.min(420, Math.max(200, Math.min(width, window.innerWidth * 0.4)));

const TrackDocs = ({ groups = [] }) => {
  const navigate = useNavigate();
  const { isBookmarked, toggle } = useBookmarks();
  const sortedGroups = useMemo(
    () => [...groups].sort((a, b) => a.name.localeCompare(b.name)),
    [groups]
  );

  const all = useMemo(
    () =>
      sortedGroups.flatMap((g) =>
        g.items.map((a) => ({ ...a, group: g.name }))
      ),
    [sortedGroups]
  );

  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [completedIds, setCompletedIds] = useState(() => new Set());
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("eatcode-docs-sidebar-width"));
      return clampWidth(Number.isFinite(saved) && saved > 0 ? saved : 420);
    } catch {
      return clampWidth(420);
    }
  });
  // Desktop users can fold the sidebar away; the choice is remembered.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("eatcode-docs-sidebar") === "collapsed";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        "eatcode-docs-sidebar",
        collapsed ? "collapsed" : "open"
      );
    } catch {
      // Storage can be unavailable in private/incognito contexts.
    }
  }, [collapsed]);

  // Remember a dragged sidebar width; first visit opens at full width.
  useEffect(() => {
    try {
      localStorage.setItem(
        "eatcode-docs-sidebar-width",
        String(Math.round(sidebarWidth))
      );
    } catch {
      // Storage can be unavailable in private/incognito contexts.
    }
  }, [sidebarWidth]);

  // Every group starts collapsed. Tap a group name to expand it.
  const [openGroups, setOpenGroups] = useState(() => new Set());

  useEffect(() => {
    const onResize = () => setSidebarWidth((width) => clampWidth(width));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Completed guides mirror the article header tick: the same completion rows
  // the dashboard and solved filter use, loaded once per track page.
  useEffect(() => {
    const stored = getStoredUser();
    const uid = stored?._id || stored?.id;
    if (!uid) {
      setCompletedIds(new Set());
      return undefined;
    }
    let cancelled = false;
    fetchUserByid(uid)
      .then((user) => {
        if (cancelled || !user) return;
        setCompletedIds(new Set((user.completed || []).map((c) => c.questionId)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onCompleted = (event) => {
      const id = event.detail?.id;
      if (!id) return;
      setCompletedIds((previous) => {
        const next = new Set(previous);
        if (event.detail?.done) next.add(id);
        else next.delete(id);
        return next;
      });
    };
    window.addEventListener(COMPLETED_EVENT, onCompleted);
    return () => window.removeEventListener(COMPLETED_EVENT, onCompleted);
  }, []);

  const selected =
    all.find((a) => (a._id || a.id) === selectedId) || all[0] || null;

  // Keep the active article's group open in the sidebar.
  useEffect(() => {
    const groupName = selected?.group;
    if (!groupName) return;
    setOpenGroups((previous) => {
      if (previous.has(groupName)) return previous;
      const next = new Set(previous);
      next.add(groupName);
      return next;
    });
  }, [selected?.group]);

  const visibleGroups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sortedGroups;
    return sortedGroups
      .map((g) => ({
        ...g,
        items: g.items.filter((a) =>
          `${g.name} ${a.title || ""} ${(a.tags || []).join(" ")}`
            .toLowerCase()
            .includes(needle)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [sortedGroups, query]);

  const toggleGroup = (name) => {
    setOpenGroups((previous) => {
      const next = new Set(previous);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const choose = (id) => {
    setSelectedId(id);
    setMobileOpen(false);
    // Switching guides does not change the route, so reset the scroll here.
    window.scrollTo(0, 0);
  };

  const toggleArticleBookmark = async (id) => {
    const result = await toggle(id);
    if (result?.needsLogin) navigate("/login");
    return result;
  };

  const startResize = (event) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    const onMove = (moveEvent) => {
      const next = startWidth + moveEvent.clientX - startX;
      setSidebarWidth(clampWidth(next));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  if (!selected) {
    return (
      <p className="py-10 text-center text-slate-500 dark:text-slate-400">
        No guides yet — check back soon.
      </p>
    );
  }

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-slate-200/80 px-3 pb-2.5 pt-3 dark:border-slate-800">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-[0.9375rem] font-semibold tracking-tight text-slate-900 dark:text-white">
              Guides
            </h2>
            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[0.75rem] font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {all.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Close topics"
              onClick={() => setMobileOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200 lg:hidden"
            >
              ✕
            </button>
            <button
              type="button"
              aria-label="Collapse topics sidebar"
              title="Collapse sidebar"
              onClick={() => setCollapsed(true)}
              className="hidden h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200 lg:flex"
            >
              «
            </button>
          </div>
        </div>
        <div className="relative">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search guides..."
            className="w-full rounded-full border border-transparent bg-slate-100 py-2 pl-9 pr-3 text-[0.9375rem] text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/60 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-400"
          />
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2" aria-label="Guide topics">
        {visibleGroups.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No guides match “{query}”.
          </p>
        ) : (
          visibleGroups.map((group) => {
            const expanded =
              Boolean(query) ||
              group.name === selected.group ||
              openGroups.has(group.name);
            return (
              <section key={group.name} className="mb-3.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.name)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.875rem] font-medium tracking-normal text-slate-600 transition hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={`inline-block shrink-0 text-[0.625rem] leading-none text-slate-400 transition-transform duration-200 dark:text-slate-500 ${
                        expanded ? "rotate-90" : ""
                      }`}
                    >
                      ▸
                    </span>
                    <span className="min-w-0 break-words">{group.name}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[0.75rem] font-medium tabular-nums text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    {group.items.length}
                  </span>
                </button>

                {expanded && (
                  <div className="ml-3 mt-1 space-y-0.5 border-l border-slate-200/80 pl-2 dark:border-slate-700/60">
                    {group.items.map((item, index) => {
                      const id = item._id || item.id;
                      const active = (selected._id || selected.id) === id;
                      const saved = isBookmarked(id);
                      const done = completedIds.has(id);
                      return (
                        <div
                          key={id}
                          className={`group relative flex items-center rounded-lg transition-colors ${
                            active
                              ? "bg-emerald-50 dark:bg-emerald-950/50"
                              : "hover:bg-slate-100/80 dark:hover:bg-slate-800/70"
                          }`}
                        >
                          {active && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-emerald-500"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => choose(id)}
                            aria-current={active ? "page" : undefined}
                            className={`flex min-w-0 flex-1 items-baseline gap-2 rounded-lg px-2.5 py-2 text-left text-[0.9375rem] leading-snug ${
                              active
                                ? "font-medium text-emerald-900 dark:text-emerald-200"
                                : "font-normal text-slate-700 dark:text-slate-200"
                            }`}
                          >
                            {group.items.length > 1 && (
                              <span className="min-w-4 shrink-0 text-right text-[0.75rem] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                                {index + 1}.
                              </span>
                            )}
                            <span className="min-w-0 break-words whitespace-normal">
                              {item.title}
                            </span>
                          </button>
                          {done && (
                            <span
                              title="Completed"
                              aria-label="Completed"
                              className="ml-1 shrink-0 self-center text-[0.875rem] font-semibold leading-none text-emerald-600 dark:text-emerald-400"
                            >
                              ✓
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleArticleBookmark(id)}
                            title={saved ? "Remove bookmark" : "Bookmark this guide"}
                            aria-label={saved ? "Remove bookmark" : "Bookmark this guide"}
                            aria-pressed={saved}
                            className={`mr-1 shrink-0 self-center rounded-md p-1.5 text-[0.9375rem] leading-none transition ${
                              saved
                                ? "text-amber-500 opacity-100 hover:text-amber-600"
                                : "text-slate-300 opacity-40 hover:text-amber-500 focus:opacity-100 group-hover:opacity-100 dark:text-slate-600 dark:hover:text-amber-400 lg:opacity-0 lg:group-hover:opacity-100"
                            }`}
                          >
                            {saved ? "★" : "☆"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })
        )}
      </nav>
    </div>
  );

  return (
    <div
      className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-3"
      style={{ "--sidebar-w": `${sidebarWidth}px` }}
    >
      {!mobileOpen && (
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open topics"
          className="sticky top-[3.75rem] z-30 flex w-fit items-center gap-2 rounded-full border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden"
        >
          ☰ Topics
        </button>
      )}

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[85%] max-w-sm transform border-r border-slate-200 bg-white shadow-xl transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-[4.5rem] lg:z-auto lg:h-[calc(100vh-6rem)] lg:max-h-[calc(100vh-6rem)] lg:max-w-none lg:flex-col lg:w-72 lg:w-[var(--sidebar-w)] lg:translate-x-0 lg:overflow-hidden lg:rounded-2xl lg:border lg:shadow-none ${
          collapsed ? "lg:hidden" : "lg:flex"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        {sidebar}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Drag to resize topics sidebar"
          title="Drag to resize"
          onPointerDown={startResize}
          className="group absolute right-0 top-0 hidden h-full w-3 cursor-col-resize touch-none lg:block"
        >
          <span className="absolute right-0 top-1/2 h-12 w-1.5 -translate-y-1/2 rounded-full bg-slate-300 transition-colors group-hover:bg-emerald-500 dark:bg-slate-600" />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Show topics sidebar"
            aria-expanded="false"
            className="mb-2 hidden w-fit items-center gap-2 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 lg:sticky lg:top-[3.75rem] lg:z-30 lg:flex"
          >
            ☰ Topics
          </button>
        )}
        <ArticleView
          data={selected}
          bookmarked={isBookmarked(selected._id || selected.id)}
          onToggleBookmark={toggleArticleBookmark}
        />
      </div>
    </div>
  );
};

export default TrackDocs;
