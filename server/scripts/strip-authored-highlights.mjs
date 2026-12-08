// Removes authoring highlights (==text== / ==colour:text==) from topic copy.
//
// These are content highlights baked into the article source, not the reader's
// own saved highlights (those live in the Annotation table and are untouched).
// The words stay; only the highlight wrapper is removed, and Markdown emphasis
// such as **bold** inside a highlight is preserved.
//
// Fenced code blocks and inline `code` are never modified, so equality checks
// like `langchain-core==1.0.5` or `if (env == "prod")` keep their `==`.
//
// Usage (from server/):
//   node scripts/strip-authored-highlights.mjs            # dry run
//   node scripts/strip-authored-highlights.mjs --apply    # write + backup
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import prisma from "../utils/prisma.js";

const apply = process.argv.includes("--apply");

// Same colour names the reader understands. An unknown name is left visible,
// exactly like the renderer does (==foo:bar== shows as "foo:bar").
const COLORS = new Set([
  "yellow",
  "green",
  "blue",
  "pink",
  "orange",
  "red",
  "emerald",
  "purple",
  "teal",
  "indigo",
  "lime",
  "rose",
]);

const TOKEN = /(==)(?:([a-zA-Z]+):)?([\s\S]+?)\1/g;

const stripInline = (text) =>
  text.replace(TOKEN, (whole, delimiter, named, body) => {
    if (!named) return body;
    const colour = named.toLowerCase();
    return COLORS.has(colour) ? body : `${named}:${body}`;
  });

// Split a line into inline-code and normal segments so `==` inside backticks
// (equality checks, pinned package versions) is preserved.
const segments = (line) => {
  const out = [];
  let buffer = "";
  let i = 0;
  while (i < line.length) {
    if (line[i] !== "`") {
      buffer += line[i];
      i += 1;
      continue;
    }
    let run = 0;
    while (line[i + run] === "`") run += 1;
    const fence = "`".repeat(run);
    const close = line.indexOf(fence, i + run);
    if (close === -1) {
      buffer += line.slice(i);
      break;
    }
    if (buffer) out.push({ code: false, text: buffer });
    buffer = "";
    out.push({ code: true, text: line.slice(i, close + run) });
    i = close + run;
  }
  if (buffer) out.push({ code: false, text: buffer });
  return out;
};

const stripHighlights = (markdown) => {
  let fenced = false;
  let removed = 0;
  const linewise = String(markdown).split(/\r?\n/);

  const next = linewise.map((line) => {
    if (/^\s{0,3}(```|~~~)/.test(line)) {
      fenced = !fenced;
      return line;
    }
    if (fenced) return line;

    return segments(line)
      .map((part) => {
        if (part.code) return part.text;
        const before = part.text;
        const after = stripInline(before);
        removed += (before.match(/==/g) || []).length - (after.match(/==/g) || []).length;
        return after;
      })
      .join("");
  });

  return { content: next.join("\n"), removed };
};

const dir = path.dirname(fileURLToPath(import.meta.url));
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupFile = path.join(dir, "backups", `strip-highlights-${stamp}.json`);

const main = async () => {
  const topics = await prisma.topic.findMany({
    where: { content: { contains: "==" } },
    select: { id: true, track: true, title: true, content: true },
    orderBy: [{ track: "asc" }, { title: "asc" }],
  });

  const changes = [];
  for (const topic of topics) {
    const { content, removed } = stripHighlights(topic.content || "");
    if (content === topic.content) continue;
    // Anything still paired after the pass would be a token we cannot read
    // safely; report it instead of leaving a surprise in the article.
    const leftover = (content.match(/==/g) || []).length;
    changes.push({
      id: topic.id,
      track: topic.track,
      title: topic.title,
      removed,
      leftover,
      before: topic.content,
      after: content,
    });
  }

  const tokens = changes.reduce((sum, row) => sum + row.removed, 0);
  console.log(
    `${apply ? "APPLY" : "DRY RUN"}: ${changes.length} topics, ~${tokens} highlight delimiters`
  );

  for (const row of changes.slice(0, 10)) {
    console.log(`- [${row.track}] ${row.title} (removed ${row.removed}, leftover ${row.leftover})`);
  }
  if (changes.length > 10) console.log(`… and ${changes.length - 10} more`);

  const suspicious = changes.filter((row) => row.leftover > 0);
  if (suspicious.length) {
    console.log(`\n${suspicious.length} topics still contain "==" after stripping:`);
    for (const row of suspicious.slice(0, 10)) {
      const line = (row.after.split("\n").find((l) => l.includes("==")) || "").slice(0, 160);
      console.log(`- ${row.title}: ${line}`);
    }
  }

  if (!apply) {
    if (changes.length) {
      const sample = changes[0];
      console.log("\nSample diff:");
      const beforeLine = sample.before.split("\n").find((l) => l.includes("==")) || "";
      const afterLine = sample.after.split("\n").find((l) => l.includes("==")) ||
        sample.after.split("\n")[0] ||
        "";
      console.log(`- ${beforeLine.slice(0, 160)}`);
      console.log(`+ ${afterLine.slice(0, 160)}`);
    }
    console.log("\nNothing written. Re-run with --apply to update the topics table.");
    return;
  }

  if (!changes.length) {
    console.log("Nothing to update.");
    return;
  }

  fs.mkdirSync(path.dirname(backupFile), { recursive: true });
  fs.writeFileSync(
    backupFile,
    JSON.stringify(
      changes.map(({ id, track, title, before }) => ({ id, track, title, content: before })),
      null,
      2
    )
  );
  console.log(`\nBackup: ${backupFile}`);

  for (const row of changes) {
    await prisma.topic.update({
      where: { id: row.id },
      data: { content: row.after },
    });
  }
  console.log(`Updated ${changes.length} topics.`);
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
