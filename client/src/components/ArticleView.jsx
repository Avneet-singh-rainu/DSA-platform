import React, { useState } from "react";
import ReactPlayer from "react-player";
import MarkdownContent from "./MarkdownContent";
import DrawingBoard from "./DrawingBoard";

// Long-form article view for kind === "article" (e.g. LangChain track).
// Body comes from `content` (markdown); diagrams from `exampleImages`.
// Place an image mid-article with ![](image:N) — unreferenced images
// are appended as figures at the end.
const ArticleView = ({ data }) => {
  const [showVideo, setShowVideo] = useState(true);
  const images = (data.exampleImages || []).filter(Boolean);
  const referenced = new Set(
    [...(data.content || "").matchAll(/!\[.*?\]\(image:(\d+)\)/g)].map((m) =>
      Number(m[1])
    )
  );
  const trailing = images.filter((_, i) => !referenced.has(i));
  return (
    <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 lg:p-8 lg:overflow-y-auto lg:min-h-0">
      <h1 className="break-words text-3xl font-bold text-slate-900 sm:text-4xl dark:text-white">
        {data.title}
      </h1>
      {(data.tags || []).length > 0 && (
        <div className="text-sm text-slate-500 dark:text-slate-400 mt-2 mb-4">
          {(data.tags || []).join(" · ")}
        </div>
      )}
      {data.desc && (
        <p className="mb-4 whitespace-normal break-words text-lg font-medium leading-relaxed text-slate-700 dark:text-slate-200">
          {data.desc}
        </p>
      )}

      {data.content && (
        <MarkdownContent
          content={data.content}
          images={images}
          className="mt-2 text-[17px] sm:text-lg"
          storageKey={data._id || data.id || data.title}
        />
      )}

      {trailing.length > 0 && (
        <div className="mt-6 space-y-4">
          {trailing.map((src) => {
            const i = images.indexOf(src);
            return (
              <figure key={src.slice(0, 32) + i}>
                <img
                  src={src}
                  alt={`${data.title} diagram ${i + 1}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 w-full"
                  loading="lazy"
                />
                <figcaption className="text-xs text-slate-500 dark:text-slate-400 mt-1 text-center">
                  Figure {i + 1}
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      <div className="flex gap-4 mt-6 text-sm">
        {data.link && (
          <a
            href={data.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            Reference link →
          </a>
        )}
        {data.videoUrl && (
          <button
            onClick={() => setShowVideo((v) => !v)}
            className="text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            {showVideo ? "Hide video" : "Watch video"}
          </button>
        )}
      </div>

      {showVideo && data.videoUrl && (
        <div className="mt-4 aspect-video bg-black rounded-lg overflow-hidden">
          <ReactPlayer
            url={data.videoUrl}
            controls
            width="100%"
            height="100%"
          />
        </div>
      )}

      <DrawingBoard storageKey={data._id || data.id || data.title} />
    </div>
  );
};

export default ArticleView;
