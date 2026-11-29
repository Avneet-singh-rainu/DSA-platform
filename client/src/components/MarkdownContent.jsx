import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Shared markdown renderer with visible headings and full text wrapping.
// TODO: keep image placeholders as `![](image:N)` and pass `images` from the topic.
const MarkdownContent = ({ content, images = [], className = "" }) => {
  if (!content) return null;

  return (
    <div
      className={`markdown-body break-words [overflow-wrap:anywhere] leading-7 text-slate-700 dark:text-slate-300 ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => url}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-8 mb-3 text-3xl font-bold text-slate-900 dark:text-white">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-7 mb-3 text-2xl font-bold text-slate-900 dark:text-white">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-6 mb-2 text-xl font-semibold text-slate-900 dark:text-white">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-5 mb-2 text-lg font-semibold text-slate-900 dark:text-white">
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className="my-3 break-words whitespace-normal">{children}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-900 dark:text-white">
              {children}
            </strong>
          ),
          ul: ({ children }) => (
            <ul className="my-3 list-disc space-y-1 pl-6">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-3 list-decimal space-y-1 pl-6">{children}</ol>
          ),
          li: ({ children }) => (
            <li className="break-words whitespace-normal pl-1">{children}</li>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-600 dark:text-emerald-400 dark:decoration-emerald-700"
            >
              {children}
            </a>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-4 border-l-4 border-emerald-500 bg-emerald-50/60 px-4 py-2 italic text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
              {children}
            </blockquote>
          ),
          code: ({ className: codeClass, children }) => {
            const isBlock = /language-/.test(codeClass || "");
            return (
              <code
                className={
                  isBlock
                    ? "font-mono text-sm text-slate-900 dark:text-slate-100"
                    : "rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.95em] text-emerald-800 dark:bg-slate-800 dark:text-emerald-300"
                }
              >
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="my-4 overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-100 p-4 font-mono text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100">
              {children}
            </pre>
          ),
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-sm">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-slate-300 px-3 py-2 font-semibold text-slate-900 dark:border-slate-700 dark:text-white">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-slate-200 px-3 py-2 align-top dark:border-slate-800">
              {children}
            </td>
          ),
          img: ({ src, alt }) => {
            const match = /^image:(\d+)$/.exec(src || "");
            const resolved =
              match && images[Number(match[1])]
                ? images[Number(match[1])]
                : src;
            return (
              <img
                src={resolved}
                alt={alt || "diagram"}
                loading="lazy"
                className="my-4 w-full rounded-lg border border-slate-200 dark:border-slate-800"
              />
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

export default MarkdownContent;
