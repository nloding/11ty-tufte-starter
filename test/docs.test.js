// Every relative link in README.md and docs/**/*.md resolves, including its
// #fragment.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { slugify } from "../lib/markdown.js";
import { projectRoot } from "./helpers/build.js";

/** `source` with the lines of fenced code blocks emptied. */
function withoutFences(source) {
  const lines = [];
  let fence = null;
  for (const line of source.split("\n")) {
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !line.trim().slice(marker.length)) fence = null;
      lines.push("");
    } else if (marker) {
      fence = marker;
      lines.push("");
    } else {
      lines.push(line);
    }
  }
  return lines.join("\n");
}

/** `source` without fenced code blocks and code spans. */
function withoutCode(source) {
  return withoutFences(source).replace(/(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, "");
}

/** The link and image targets in Markdown `source`, outside code. */
function markdownLinks(source) {
  const text = withoutCode(source);
  const targets = [
    ...[...text.matchAll(/\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/g)].map((match) => match[1]),
    ...[...text.matchAll(/^\s{0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?/gm)].map((match) => match[1]),
    ...[...text.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((match) => match[1]),
    ...[...text.matchAll(/\ssrcset="([^"]*)"/g)].flatMap((match) =>
      match[1].split(",").map((candidate) => candidate.trim().split(/\s+/)[0]),
    ),
  ];
  return targets.filter((target) => target && !/^[a-z][a-z\d+.-]*:|^\/\//i.test(target));
}

/** The fragment ids of the headings in Markdown `source`, as GitHub makes them. */
function headingIds(source) {
  const ids = new Set();
  const counts = new Map();
  for (const [, heading] of withoutFences(source).matchAll(/^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/gm)) {
    const text = heading
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/[`*]/g, "");
    const base = slugify(text);
    const count = counts.get(base) ?? 0;
    counts.set(base, count + 1);
    ids.add(count ? `${base}-${count}` : base);
  }
  return ids;
}

/** The broken relative links in the Markdown `files`, as "file: target". */
async function brokenDocLinks(root, files) {
  const broken = [];
  for (const file of files) {
    const source = await readFile(path.join(root, file), "utf8");
    for (const target of markdownLinks(source)) {
      const [pathPart, fragment] = target.split("#", 2);
      const resolved = pathPart ? path.resolve(path.dirname(path.join(root, file)), decodeURI(pathPart)) : path.join(root, file);
      const info = await stat(resolved).catch(() => null);
      let ok = Boolean(info) && path.relative(root, resolved).split(path.sep)[0] !== "..";
      if (ok && fragment !== undefined && info.isFile() && resolved.endsWith(".md")) {
        ok = headingIds(await readFile(resolved, "utf8")).has(decodeURIComponent(fragment));
      }
      if (!ok) broken.push(`${file}: ${target}`);
    }
  }
  return broken;
}

/** README.md and every Markdown file under docs/, relative to `root`. */
async function documentationFiles(root) {
  const entries = await readdir(path.join(root, "docs"), { recursive: true, withFileTypes: true });
  const docs = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)));
  return ["README.md", ...docs.sort()];
}

test("every relative link in README.md and docs/ resolves", async () => {
  const files = await documentationFiles(projectRoot);
  assert.ok(files.includes("docs/writing.md"), files.join(", "));
  assert.deepEqual(await brokenDocLinks(projectRoot, files), []);
});

test("the documentation link checker reads links, images, references, and HTML, outside code", () => {
  const source = [
    "[a](a.md) ![b](./img/b.png \"Title\") [c](https://example.com) [d](#local) [e](mailto:x@example.com)",
    "[ref]: ref.md",
    '<img src="c.png" alt=""> <source srcset="d.png 1x, e.png 2x"> <a href="//cdn.example.com/x">x</a>',
    "`[code](code.md)` and ``[more](more.md)``",
    "```md",
    "[fenced](fenced.md)",
    "```",
    "~~~~",
    "[tilde](tilde.md)",
    "```",
    "~~~~",
  ].join("\n");
  assert.deepEqual(markdownLinks(source).sort(), ["#local", "./img/b.png", "a.md", "c.png", "d.png", "e.png", "ref.md"]);
});

test("the documentation link checker reports missing files, missing headings, and links out of the root", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "docs-links-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "docs"));
  await writeFile(path.join(root, "outside.md"), "# Outside\n");
  await writeFile(path.join(root, "README.md"), "# Title\n\n[ok](docs/a.md#a-heading) [self](#title) [dir](docs/)\n");
  await writeFile(
    path.join(root, "docs", "a.md"),
    "## A heading\n\n[gone](b.md) [anchor](../README.md#missing) [up](../../x.md) [self](#nope) [ok](../outside.md#outside)\n",
  );
  assert.deepEqual(await brokenDocLinks(root, await documentationFiles(root)), [
    "docs/a.md: b.md",
    "docs/a.md: ../README.md#missing",
    "docs/a.md: ../../x.md",
    "docs/a.md: #nope",
  ]);
});

test("heading ids follow GitHub: lowercase, punctuation removed, numbered repeats", () => {
  const source = [
    "# Updating",
    "## 6.1 Site data: `src/_data/site.js`",
    "## `custom.css`",
    "### A [linked](x.md) *heading* ##",
    "## Notes",
    "## Notes",
    "```",
    "## Not a heading",
    "```",
  ].join("\n");
  assert.deepEqual([...headingIds(source)], [
    "updating",
    "61-site-data-src_datasitejs",
    "customcss",
    "a-linked-heading",
    "notes",
    "notes-1",
  ]);
});
