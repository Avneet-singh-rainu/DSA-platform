import React from "react";
import { useTheme } from "../hooks/useTheme";
import {
  APP_FONT_SIZES,
  DEFAULT_FONT_SIZE,
  useAppFontSize,
} from "../hooks/useAppFontSize";

const Section = ({ title, description, children }) => (
  <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
      {title}
    </h2>
    {description && (
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {description}
      </p>
    )}
    <div className="mt-4">{children}</div>
  </section>
);

const Settings = () => {
  const { theme, setTheme } = useTheme();
  const { size, setSize } = useAppFontSize();

  return (
    <div className="mx-auto max-w-2xl py-8">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
        Settings
      </h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Appearance preferences are saved on this device.
      </p>

      <div className="mt-6 space-y-4">
        <Section
          title="Theme"
          description="Light is the default; dark is easier at night."
        >
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            {[
              { key: "light", label: "Light", preview: "bg-white text-slate-900", dot: "bg-amber-400" },
              { key: "dark", label: "Dark", preview: "bg-slate-900 text-slate-100", dot: "bg-indigo-400" },
            ].map((option) => {
              const active = theme === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setTheme(option.key)}
                  aria-pressed={active}
                  className={`rounded-lg border p-3 text-left transition ${
                    active
                      ? "border-emerald-500 ring-1 ring-emerald-500"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600"
                  }`}
                >
                  <span
                    className={`flex h-12 items-center gap-2 rounded-md px-3 text-xs font-semibold ${option.preview}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${option.dot}`} />
                    Aa
                  </span>
                  <span className="mt-2 flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200">
                    {option.label}
                    {active && (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        ✓
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>

        <Section
          title="Text size"
          description="Changes every screen in EatCode — menus, articles and code."
        >
          <div
            role="radiogroup"
            aria-label="Application text size"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {APP_FONT_SIZES.map((option) => {
              const active = size === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSize(option.key)}
                  className={`rounded-lg border px-3 py-3 text-center transition ${
                    active
                      ? "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500 dark:bg-emerald-950/40"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600"
                  }`}
                >
                  <span
                    className="block font-semibold leading-none text-slate-900 dark:text-white"
                    style={{ fontSize: `${option.px}px` }}
                  >
                    Aa
                  </span>
                  <span className="mt-2 block text-xs font-medium text-slate-700 dark:text-slate-200">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-slate-400 dark:text-slate-500">
                    {option.hint}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Current:{" "}
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                {APP_FONT_SIZES.find((s) => s.key === size)?.label}
              </strong>
            </span>
            {size !== DEFAULT_FONT_SIZE && (
              <button
                type="button"
                onClick={() => setSize(DEFAULT_FONT_SIZE)}
                className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Reset to default
              </button>
            )}
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Preview: this paragraph scales with the setting. Headings, tables
              and code follow along, so the reading view stays balanced no
              matter which size you pick.
            </p>
          </div>
        </Section>
      </div>
    </div>
  );
};

export default Settings;
