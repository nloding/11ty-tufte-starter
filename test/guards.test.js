import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import shortcodes from "../lib/shortcodes.js";
import { projectRoot } from "./helpers/build.js";

/** Lists files and symlinks (not followed) at or below `target`. */
async function listEntries(target) {
  let info;
  try {
    info = await lstat(target);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  if (!info.isDirectory()) return [target];
  const entries = await readdir(target, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() || entry.isSymbolicLink())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

const FONTS_DIR = path.join("src", "assets", "fonts");
const NOTICES = "THIRD_PARTY_NOTICES.md";
const LICENSE_FILE = /^(LICENSE|LICENCE|COPYING|OFL)(\.(md|txt))?$/i;

/**
 * Checks every non-license file under `src/assets/fonts/` for a license file
 * in the same directory and for a mention of its file name in the notices.
 * Returns the checked font files and the problems, both relative to `root`.
 */
async function checkFontLicenses(root) {
  const notices = await readFile(path.join(root, NOTICES), "utf8");
  const fonts = [];
  const problems = [];
  for (const file of await listEntries(path.join(root, FONTS_DIR))) {
    const name = path.basename(file);
    if (LICENSE_FILE.test(name)) continue;
    const relative = path.relative(root, file);
    fonts.push(relative);
    const siblings = await readdir(path.dirname(file), { withFileTypes: true });
    if (!siblings.some((entry) => entry.isFile() && LICENSE_FILE.test(entry.name))) {
      problems.push(`${relative}: no license file beside it`);
    }
    // The name must stand alone, so `a.woff2` does not match `extra.woff2`.
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`(?<![\\w.-])${escaped}(?![\\w.-])`).test(notices)) {
      problems.push(`${relative}: not named in ${NOTICES}`);
    }
  }
  return { fonts: fonts.sort(), problems: problems.sort() };
}

test("every font file has a license file beside it and a notices entry", async () => {
  const { fonts, problems } = await checkFontLicenses(projectRoot);
  assert.ok(fonts.length > 0, `no font files found under ${FONTS_DIR}`);
  assert.deepEqual(problems, []);
});

test("the font license guard detects a missing license file and a missing notices entry", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "font-guard-"));
  t.after(() => rm(root, { recursive: true, force: true }));

  const fonts = path.join(root, FONTS_DIR);
  for (const dir of ["licensed", "unlicensed", "unlisted"]) {
    await mkdir(path.join(fonts, dir), { recursive: true });
  }
  await writeFile(path.join(fonts, "licensed", "licensed.woff2"), "");
  await writeFile(path.join(fonts, "licensed", "LICENSE"), "");
  await writeFile(path.join(fonts, "unlicensed", "unlicensed.woff2"), "");
  await writeFile(path.join(fonts, "unlisted", "unlisted.woff2"), "");
  await writeFile(path.join(fonts, "unlisted", "OFL.txt"), "");
  await writeFile(
    path.join(root, NOTICES),
    "- `licensed.woff2`\n- `unlicensed.woff2`\n- `not-unlisted.woff2`\n",
  );

  assert.deepEqual(await checkFontLicenses(root), {
    fonts: [
      path.join(FONTS_DIR, "licensed", "licensed.woff2"),
      path.join(FONTS_DIR, "unlicensed", "unlicensed.woff2"),
      path.join(FONTS_DIR, "unlisted", "unlisted.woff2"),
    ],
    problems: [
      `${path.join(FONTS_DIR, "unlicensed", "unlicensed.woff2")}: no license file beside it`,
      `${path.join(FONTS_DIR, "unlisted", "unlisted.woff2")}: not named in ${NOTICES}`,
    ],
  });
});

test("npm run build empties _site/ before Eleventy writes to it", async () => {
  // Eleventy never deletes output, so pages from a serve or TUFTE_FIXTURES=1
  // run would otherwise ship with the next production build.
  const { scripts } = JSON.parse(await readFile(path.join(projectRoot, "package.json"), "utf8"));
  assert.equal(scripts.build, "npm run clean && eleventy");
  assert.match(scripts.clean, /rmSync\('_site', \{ recursive: true, force: true \}\)/);
});

// The MIT text with one or more copyright lines of any holder: a user of the
// starter keeps the theme's line and may add their own.
const MIT_LICENSE =
  /^MIT License\n\n(?:Copyright \(c\) \d{4}(?:[-–]\d{4})? \S[^\n]*\n)+\nPermission is hereby granted, free of charge,/;

test("the LICENSE guard accepts added copyright lines and rejects a missing one", () => {
  const grant = "\nPermission is hereby granted, free of charge, to any person";
  assert.match(`MIT License\n\nCopyright (c) 2026 A\n${grant}`, MIT_LICENSE);
  assert.match(`MIT License\n\nCopyright (c) 2026 A\nCopyright (c) 2027–2028 B\n${grant}`, MIT_LICENSE);
  assert.doesNotMatch(`MIT License\n\n${grant}`, MIT_LICENSE);
  assert.doesNotMatch(`MIT License\n\nCopyright (c) A\n${grant}`, MIT_LICENSE);
});

test("the project is MIT-licensed and the notices exclude EB Garamond from the grant", async () => {
  const pkg = JSON.parse(await readFile(path.join(projectRoot, "package.json"), "utf8"));
  assert.equal(pkg.license, "MIT");

  const license = await readFile(path.join(projectRoot, "LICENSE"), "utf8");
  assert.match(license, MIT_LICENSE);
  assert.ok(license.replace(/\s+/g, " ").includes("THE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND"));

  const notices = (await readFile(path.join(projectRoot, NOTICES), "utf8")).replace(/\s+/g, " ");
  assert.ok(
    notices.includes(
      "the EB Garamond font files are licensed under the SIL Open Font License, " +
        "Version 1.1, and are excluded from the project's MIT grant.",
    ),
  );
});

const ADAPTED = "Adapted from tufte-like-astro-blog (MIT License; see THIRD_PARTY_NOTICES.md).";

test("the notices list exactly the files marked as adapted from tufte-like-astro-blog", async () => {
  const marked = [];
  for (const dir of ["lib", "src"]) {
    for (const file of await listEntries(path.join(projectRoot, dir))) {
      const relative = path.relative(projectRoot, file).split(path.sep).join("/");
      // The user's own file, which may no longer carry the mark.
      if (relative === "src/_data/site.js") continue;
      if (/\.(js|css|njk)$/.test(file) && (await readFile(file, "utf8")).includes(ADAPTED)) marked.push(relative);
    }
  }
  const notices = await readFile(path.join(projectRoot, NOTICES), "utf8");
  const section = notices.slice(notices.indexOf("\n## tufte-like-astro-blog\n"));
  const listed = [...section.matchAll(/^- `([^`]+)`$/gm)].map(([, file]) => file);
  assert.deepEqual(marked.sort(), listed.filter((file) => file !== "src/_data/site.js").sort());
});

test("the dark scheme's Tufte CSS values are attributed in color-schemes.css and the notices", async () => {
  const css = (await readFile(path.join(projectRoot, "src/_includes/css/color-schemes.css"), "utf8")).replace(/\s+/g, " ");
  assert.ok(css.includes("from Tufte CSS (MIT License, Copyright (c) 2014 Dave Liepmann; see THIRD_PARTY_NOTICES.md)."));
  const notices = await readFile(path.join(projectRoot, NOTICES), "utf8");
  assert.match(notices, /^## Tufte CSS$/m);
  assert.ok(notices.includes("```\nThe MIT License (MIT)\n\nCopyright (c) 2014 Dave Liepmann\n\nPermission is hereby granted"));
});

test("the notices reproduce the license of each Tailwind package in the stylesheet", async () => {
  const notices = await readFile(path.join(projectRoot, NOTICES), "utf8");
  for (const pkg of ["tailwindcss", "@tailwindcss/typography"]) {
    const license = await readFile(path.join(projectRoot, "node_modules", pkg, "LICENSE"), "utf8");
    assert.ok(notices.includes(`\`\`\`\n${license}\`\`\``), `${NOTICES} lacks the ${pkg} license text`);
  }
});

// The user-owned Markdown pages: content only, so that theme updates never
// conflict with them. A site may delete some of them, and all of its posts.
const USER_PAGES = ["src/index.md", "src/about.md", "src/404.md"];

/** The shortcodes registered by lib/shortcodes.js, and paired `end…` tags. */
function shortcodeTags() {
  const names = [];
  shortcodes(new Proxy({}, {
    get: (_, method) => (name) => {
      if (method === "addShortcode") names.push(name);
      if (method === "addPairedShortcode") names.push(name, `end${name}`);
    },
  }));
  return new Set(names);
}

/**
 * The Nunjucks in `source`'s body that is not a shortcode, as strings.
 * `{% raw %}` blocks, which keep `{{` and `{%` in prose and code literal,
 * are content: they and their text are skipped.
 */
function templateLogic(source, allowed) {
  const body = source
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/\{%-?\s*raw\s*-?%\}[\s\S]*?\{%-?\s*endraw\s*-?%\}/g, "");
  const found = [...body.matchAll(/\{\{[\s\S]*?\}\}/g)].map(([match]) => match);
  for (const [match, name] of body.matchAll(/\{%-?\s*(\w+)[\s\S]*?%\}/g)) {
    if (!allowed.has(name)) found.push(match);
  }
  return found;
}

test("user-owned pages and posts hold no template logic beyond front matter and shortcodes", async () => {
  const allowed = shortcodeTags();
  assert.ok(allowed.has("sidenote") && allowed.has("endsidenote") && allowed.has("figure"), [...allowed].join(", "));
  const posts = (await listEntries(path.join(projectRoot, "src/posts")))
    .map((file) => path.relative(projectRoot, file))
    .filter((file) => file.endsWith(".md"));
  const pages = [];
  for (const file of USER_PAGES) {
    if (await lstat(path.join(projectRoot, file)).catch(() => null)) pages.push(file);
  }
  for (const file of [...pages, ...posts]) {
    assert.deepEqual(templateLogic(await readFile(path.join(projectRoot, file), "utf8"), allowed), [], file);
  }
});

test("the template-logic guard detects output and tags other than shortcodes", () => {
  const allowed = new Set(["sidenote", "endsidenote", "figure"]);
  const source = [
    "---",
    "title: {{ not checked }}",
    "---",
    "Text{% sidenote %}a{% endsidenote %} {%- figure \"a.svg\" %}",
    "{{ site.title }} {% if x %}y{% endif %} {%- set z = 1 -%} {% include \"a.njk\" %}",
    "{% raw %}`{{ title }}`{% endraw %} {%- raw -%}",
    "{% if literal %}{{ code }}",
    "{%- endraw %} {{ after }}",
  ].join("\n");
  assert.deepEqual(templateLogic(source, allowed), [
    "{{ site.title }}",
    "{{ after }}",
    "{% if x %}",
    "{% endif %}",
    "{%- set z = 1 -%}",
    '{% include "a.njk" %}',
  ]);
});
