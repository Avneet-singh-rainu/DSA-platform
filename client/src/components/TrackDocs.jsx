import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ArticleView from "./ArticleView";
import useBookmarks from "../hooks/useBookmarks";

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
  const [sidebarWidth, setSidebarWidth] = useState(260);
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

  // Every group starts collapsed. Tap a group name to expand it.
  const [openGroups, setOpenGroups] = useState(() => new Set());

  useEffect(() => {
    const onResize = () => setSidebarWidth((width) => clampWidth(width));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const selected =
    all.find((a) => (a._id || a.id) === selectedId) || all[0] || null;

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
      <div className="shrink-0 border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Guides
            </h2>
            <p className="truncate text-sm text-slate-500 dark:text-slate-400">
              {all.length} article{all.length !== 1 ? "s" : ""}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close topics"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white lg:hidden"
          >
            ✕
          </button>
          <button
            type="button"
            aria-label="Collapse topics sidebar"
            title="Collapse sidebar"
            onClick={() => setCollapsed(true)}
            className="hidden shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white lg:block"
          >
            «
          </button>
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search guides..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto p-2" aria-label="Guide topics">
        {visibleGroups.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No guides match “{query}”.
          </p>
        ) : (
          visibleGroups.map((group) => {
            const expanded = query ? true : openGroups.has(group.name);
            return (
              <section key={group.name} className="mb-2">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.name)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm font-bold uppercase tracking-wide text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <span className="min-w-0 break-words">
                    {expanded ? "▾" : "▸"} {group.name}
                  </span>
                  <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                    {group.items.length}
                  </span>
                </button>

                {expanded && (
                  <div className="mt-1 space-y-0.5">
                    {group.items.map((item, index) => {
                      const id = item._id || item.id;
                      const active = (selected._id || selected.id) === id;
                      const saved = isBookmarked(id);
                      return (
                        <div
                          key={id}
                          className={`flex items-stretch rounded-md ${
                            active
                              ? "bg-emerald-50 dark:bg-emerald-950/60"
                              : "hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => choose(id)}
                            className={`min-w-0 flex-1 rounded-md px-2 py-2 text-left text-base leading-snug break-words whitespace-normal ${
                              active
                                ? "font-semibold text-emerald-900 dark:text-emerald-200"
                                : "text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {group.items.length > 1 && (
                              <span className="mr-1.5 text-slate-400 dark:text-slate-500">
                                {index + 1}.
                              </span>
                            )}
                            {item.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleArticleBookmark(id)}
                            title={saved ? "Remove bookmark" : "Bookmark this guide"}
                            aria-label={saved ? "Remove bookmark" : "Bookmark this guide"}
                            aria-pressed={saved}
                            className={`shrink-0 self-center rounded-md px-1.5 py-1 text-base leading-none transition ${
                              saved
                                ? "text-amber-500 hover:text-amber-600"
                                : "text-slate-300 hover:text-amber-500 dark:text-slate-600 dark:hover:text-amber-400"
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
      className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-5"
      style={{ "--sidebar-w": `${sidebarWidth}px` }}
    >
      {!mobileOpen && (
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open topics"
          className="sticky top-[3.75rem] z-30 flex w-fit items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden"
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
        className={`fixed inset-y-0 left-0 z-50 w-[85%] max-w-sm transform border-r border-slate-200 bg-white shadow-xl transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-[4.5rem] lg:z-auto lg:h-[calc(100vh-6rem)] lg:max-h-[calc(100vh-6rem)] lg:max-w-none lg:flex-col lg:w-72 lg:w-[var(--sidebar-w)] lg:translate-x-0 lg:overflow-hidden lg:border lg:shadow-none ${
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
            className="mb-2 hidden w-fit items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 lg:sticky lg:top-[3.75rem] lg:z-30 lg:flex"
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
