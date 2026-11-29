import React, { useMemo, useState } from "react";
import ArticleView from "./ArticleView";

// Docs layout for article tracks: organised, collapsible topic sidebar + article.
// groups: [{ name, items: [{...article}] }]
const TrackDocs = ({ groups = [] }) => {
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
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(288);
  const [openGroups, setOpenGroups] = useState(
    () => new Set(groups.map((g) => g.name))
  );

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
  };

  const startResize = (event) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    const onMove = (moveEvent) => {
      const next = startWidth + moveEvent.clientX - startX;
      setSidebarWidth(Math.min(420, Math.max(220, next)));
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
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Guides
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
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
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search guides..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
      </div>

      <nav className="flex-1 overflow-y-auto p-2" aria-label="Guide topics">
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
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs font-bold uppercase tracking-wide text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <span className="min-w-0 break-words">
                    {expanded ? "▾" : "▸"} {group.name}
                  </span>
                  <span className="shrink-0 rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                    {group.items.length}
                  </span>
                </button>

                {expanded && (
                  <div className="mt-1 space-y-0.5">
                    {group.items.map((item, index) => {
                      const id = item._id || item.id;
                      const active = (selected._id || selected.id) === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => choose(id)}
                          className={`w-full rounded-md px-2 py-2 text-left text-sm leading-snug break-words whitespace-normal ${
                            active
                              ? "bg-emerald-50 font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
                              : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          }`}
                        >
                          {group.items.length > 1 && (
                            <span className="mr-1.5 text-slate-400 dark:text-slate-500">
                              {index + 1}.
                            </span>
                          )}
                          {item.title}
                        </button>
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
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden"
        >
          ☰ Topics
        </button>
        <button
          type="button"
          onClick={() => setDesktopCollapsed((value) => !value)}
          className="hidden rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 lg:inline-flex"
        >
          {desktopCollapsed ? "Show topics →" : "← Hide topics"}
        </button>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {selected.title}
        </p>
      </div>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[85%] max-w-sm -translate-x-full transform border-r border-slate-200 bg-white shadow-xl transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-[4.5rem] lg:z-auto lg:max-h-[calc(100vh-6rem)] lg:w-72 lg:w-[var(--sidebar-w)] lg:translate-x-0 lg:overflow-hidden lg:border lg:shadow-none ${
          mobileOpen ? "translate-x-0" : ""
        } ${desktopCollapsed ? "lg:hidden" : ""}`}
      >
        {sidebar}
        {!desktopCollapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize topics sidebar"
            onPointerDown={startResize}
            className="absolute right-0 top-0 hidden h-full w-1.5 cursor-col-resize touch-none hover:bg-emerald-400/60 lg:block"
          />
        )}
      </aside>

      <div className="min-w-0 flex-1">
        <ArticleView data={selected} />
      </div>
    </div>
  );
};

export default TrackDocs;
