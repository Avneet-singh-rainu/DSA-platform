// One-way data migration: convert the SOLID track's articles from Markdown
// to HTML (the format produced by the TipTap visual editor), reusing the
// exact conversion the editor applies when opening a Markdown article.
//
// - Only topics whose `track` matches "SOLID" (case-insensitive) are touched.
// - Only kind === "article" rows with Markdown content are converted;
//   problems stay Markdown, and already-HTML articles are skipped.
// - A JSON backup of every original body is written to the OS temp dir
//   before any row is updated.
//
// Usage (from server/):
//   node scripts/migrate-solid-to-html.mjs --dry-run   # preview only
//   node scripts/migrate-solid-to-html.mjs             # backup + migrate
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import prisma from "../utils/prisma.js";
import { markdownToHtml } from "../../client/src/utils/markdownToHtml.js";
import { isHtmlContent } from "../../client/src/utils/contentFormat.js";

const dryRun = process.argv.includes("--dry-run");

async function main() {
  let topics = await prisma.topic.findMany({
    where: { track: { contains: "SOLID", mode: "insensitive" } },
    select: {
      id: true,
      track: true,
      kind: true,
      title: true,
      content: true,
      exampleImages: true,
    },
    orderBy: { title: "asc" },
  });

  if (topics.length === 0) {
    topics = await prisma.topic.findMany({
      where: { title: { contains: "SOLID", mode: "insensitive" } },
      select: {
        id: true,
        track: true,
        kind: true,
        title: true,
        content: true,
        exampleImages: true,
      },
      orderBy: { title: "asc" },
    });
    if (topics.length > 0) {
      console.log(
        "No topics matched track=SOLID; falling back to title match."
      );
    }
  }

  console.log(`\nSOLID topics found: ${topics.length}`);
  for (const t of topics) {
    const format = !t.content
      ? "empty"
      : isHtmlContent(t.content)
      ? "html"
      : "markdown";
    console.log(
      `- [${t.track}] ${t.title} (${t.kind}, ${format}, ${t.content?.length || 0} chars, ${
        t.exampleImages?.length || 0
      } images)`
    );
  }

  const plan = [];
  for (const t of topics) {
    if (t.kind !== "article") continue;
    if (!t.content || isHtmlContent(t.content)) continue;
    const converted = markdownToHtml(t.content);
    if (!isHtmlContent(converted)) {
      console.warn(`! Skipping "${t.title}": conversion did not produce HTML`);
      continue;
    }
    plan.push({ topic: t, before: t.content, after: converted });
  }

  console.log(`\nArticles to migrate: ${plan.length}`);
  if (plan.length === 0) {
    console.log("Nothing to do.");
    return;
  }

  const first = plan[0];
  console.log(`\nSample conversion — "${first.topic.title}"`);
  console.log("BEFORE:", first.before.slice(0, 220).replace(/\n/g, "\\n"));
  console.log("AFTER: ", first.after.slice(0, 220).replace(/\n/g, "\\n"));

  if (dryRun) {
    console.log("\nDry run only — no rows changed. Re-run without --dry-run to apply.");
    return;
  }

  const backupPath = path.join(
    os.tmpdir(),
    `eatcode-solid-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`
  );
  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        migratedAt: new Date().toISOString(),
        items: plan.map((p) => ({
          id: p.topic.id,
          title: p.topic.title,
          contentBefore: p.before,
        })),
      },
      null,
      2
    )
  );
  console.log(`\nBackup written to ${backupPath}`);

  await prisma.$transaction(
    plan.map((p) =>
      prisma.topic.update({
        where: { id: p.topic.id },
        data: { content: p.after },
      })
    )
  );
  console.log(`Migrated ${plan.length} article(s) to HTML.`);
}

main()
  .catch((err) => {
    console.error("Migration failed:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
