import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { before, after, test } from "node:test";
import userSite from "../src/_data/site.js";
import { build, projectRoot, themeInput } from "./helpers/build.js";
import { brokenLinks, remoteResources } from "./helpers/links.js";
import { withoutColorSchemeScript } from "./helpers/scripts.js";
import { escapeNunjucks, escapeRegExp, TITLE } from "./helpers/site.js";

// `result` is the production build of the user's site (`src/`), so its tests
// must hold for any site: they check the theme's output, not the content.
// `theme` is the production build of the theme with the shipped user files
// (`themeInput`), for tests that depend on that content.
let result;
let theme;

before(async () => {
  result = await build();
  theme = await build({ input: await themeInput() });
});

after(async () => {
  for (const site of [result, theme]) if (site) await rm(site.outputDir, { recursive: true, force: true });
});

test("build writes index.html", () => {
  assert.ok(result.files.includes("index.html"), `files: ${result.files.join(", ")}`);
});

test("style-guide pages are excluded without TUFTE_FIXTURES", async () => {
  for (const site of [result, theme]) {
    assert.deepEqual(
      site.files.filter((file) => file.startsWith("style-guide/")),
      [],
    );
  }
  // Nothing links to a fixture either, and no fixture post's image is copied.
  for (const file of theme.files.filter((name) => /\.(html|css|svg)$/.test(name))) {
    assert.doesNotMatch(await readFile(path.join(theme.outputDir, file), "utf8"), /style-guide/, file);
  }
});

test("every page is a complete HTML document with lang, title, the color schemes, and the color-scheme script", async () => {
  const pages = result.files.filter((file) => file.endsWith(".html"));
  for (const file of ["404.html", "archive/index.html", "index.html"]) assert.ok(pages.includes(file), `missing ${file}`);
  // The theme's own pages are these, the about page, posts, and category pages.
  const themePages = theme.files.filter((file) => file.endsWith(".html"));
  assert.deepEqual(
    themePages.filter((file) => !/^(404\.html|index\.html|(about|archive)\/index\.html|(posts|archive\/category)\/[^/]+\/index\.html)$/.test(file)),
    [],
  );
  const lang = new RegExp(`<html lang="${escapeRegExp(escapeNunjucks(userSite.lang))}">`);
  for (const file of pages) {
    const html = await readFile(path.join(result.outputDir, file), "utf8");
    assert.match(html, /^<!doctype html>/i, file);
    assert.match(html, lang, file);
    assert.match(html, /<meta charset="utf-8">/, file);
    assert.match(html, /<meta name="color-scheme" content="light dark">/, file);
    assert.match(html, /<title>[^<]+<\/title>/, file);
    assert.match(html, /<link rel="stylesheet" href="\/assets\/css\/site\.css">/, file);
    // The toggle's script runs before the stylesheet loads.
    const script = html.indexOf("<script>");
    assert.ok(script > 0 && script < html.indexOf('<link rel="stylesheet"'), file);
    // Present once; a site's own pages may add scripts of their own.
    withoutColorSchemeScript(html, file);
  }
});

test("every internal link in the build resolves", async () => {
  assert.deepEqual(await brokenLinks(result.outputDir, result.files), []);
});

// The theme's guarantees, checked on its own build: a site's content may add
// scripts, or images and embeds from other origins.
test("the theme ships no script file, and no <script> element but the pages' color-scheme script", async () => {
  assert.deepEqual(theme.files.filter((file) => /\.(m?js|cjs)$/.test(file)), []);
  for (const file of theme.files.filter((name) => /\.(html|svg|css)$/.test(name))) {
    const source = await readFile(path.join(theme.outputDir, file), "utf8");
    assert.doesNotMatch(file.endsWith(".html") ? withoutColorSchemeScript(source, file) : source, /<script/i, file);
  }
});

test("nothing in the theme's build loads from another origin, such as a CDN", async () => {
  assert.deepEqual(await remoteResources(theme.outputDir, theme.files), []);
});

test("the fixture pages load nothing from another origin either", async (t) => {
  // The theme's production build has no posts, so the fixtures exercise
  // math, code, figures, and the favicon link.
  const fixtures = await build({ fixtures: true });
  t.after(() => rm(fixtures.outputDir, { recursive: true, force: true }));
  assert.ok(fixtures.files.includes("style-guide/posts/math/index.html"));
  assert.deepEqual(await remoteResources(fixtures.outputDir, fixtures.files), []);
});

test("the remote resource check finds CDN URLs in attributes and CSS, but not links", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "remote-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = {
    "page.html": [
      '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex/dist/katex.min.css">',
      '<link rel="icon" href="data:,">',
      '<img src="//cdn.example.com/a.png" srcset="/b.png 1x, https://cdn.example.com/c.png 2x" alt="">',
      '<div style="background: url(\'https://cdn.example.com/d.png\')"></div>',
      "<style>@import \"https://fonts.googleapis.com/css\";</style>",
      '<a href="https://example.com/">A link</a> <img src="/local.png" alt="">',
      "<img src='https://cdn.example.com/h.png' alt=''>",
      "<link rel=stylesheet href=https://cdn.example.com/i.css>",
      "<div style='background: url(\"https://cdn.example.com/j.png\")'></div>",
      "<a href='https://example.com/'>A link</a> <a href=https://example.com/>Another</a> <img src=/k.png alt=''>",
      '<link rel="canonical" href="https://example.com/a/"><link rel=alternate type="application/atom+xml" href="https://example.com/feed.xml">',
      "<link rel='image_src' href='https://example.com/a/cover.png'><link data-rel=\"canonical\" rel=\"preload\" href=\"https://cdn.example.com/l.png\">",
      '<link rel="alternate stylesheet" href="https://cdn.example.com/m.css">',
    ].join("\n"),
    "image.svg": '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://cdn.example.com/e.png"/></svg>',
    "site.css": "@font-face { src: url(/f.woff2), url(\"https://cdn.example.com/g.woff2\"); }",
    "notes.txt": "https://cdn.example.com/ is mentioned in text only.",
  };
  for (const [name, content] of Object.entries(files)) await writeFile(path.join(dir, name), content);

  assert.deepEqual(await remoteResources(dir, Object.keys(files)), [
    { file: "page.html", url: "https://cdn.jsdelivr.net/npm/katex/dist/katex.min.css" },
    { file: "page.html", url: "//cdn.example.com/a.png" },
    { file: "page.html", url: "https://cdn.example.com/c.png" },
    { file: "page.html", url: "https://cdn.example.com/d.png" },
    { file: "page.html", url: "https://cdn.example.com/h.png" },
    { file: "page.html", url: "https://cdn.example.com/i.css" },
    { file: "page.html", url: "https://cdn.example.com/j.png" },
    { file: "page.html", url: "https://cdn.example.com/l.png" },
    { file: "page.html", url: "https://cdn.example.com/m.css" },
    { file: "page.html", url: "https://fonts.googleapis.com/css" },
    { file: "image.svg", url: "https://cdn.example.com/e.png" },
    { file: "site.css", url: "https://cdn.example.com/g.woff2" },
  ]);
});

test("the 404 page is a minimal page at /404.html that links home", async () => {
  const html = await readFile(path.join(theme.outputDir, "404.html"), "utf8");
  assert.match(html, new RegExp(`<title>Page not found - ${TITLE}</title>`));
  assert.match(html, /<main class="tufte-article">\n<h1>Page not found<\/h1>\n<div class="prose prose-lg max-w-none">/);
  assert.match(html, /<a href="\/">home page<\/a>/);
  assert.match(html, /<a href="\/archive\/">posts<\/a>/);
  // No navigation entry is marked active.
  assert.doesNotMatch(html, /class="active"/);
});

test("the site's 404 page uses only root-absolute URLs, so it renders at any missing path", async () => {
  for (const site of [result, theme]) {
    const html = await readFile(path.join(site.outputDir, "404.html"), "utf8");
    assert.doesNotMatch(html, /(href|src)="(?!\/|https?:|mailto:|#|data:)/);
  }
});

test("every font in the build has a license file beside it, and the KaTeX stylesheet its license", () => {
  const fonts = result.files.filter((file) => /\.(woff2?|ttf|otf)$/.test(file));
  assert.ok(fonts.some((file) => file.startsWith("assets/katex/fonts/")), "the KaTeX fonts are copied");
  for (const dir of new Set(fonts.map((file) => path.posix.dirname(file)))) {
    assert.ok(
      result.files.some((file) => path.posix.dirname(file) === dir && /^(LICENSE|OFL\.txt)$/.test(path.posix.basename(file))),
      `no license file in ${dir}`,
    );
  }
  assert.deepEqual(
    ["assets/katex/LICENSE", "assets/katex/katex.min.css"].filter((file) => !result.files.includes(file)),
    [],
  );
});

test("font license files are copied beside the fonts", async () => {
  for (const file of ["assets/fonts/et-book/LICENSE", "assets/fonts/eb-garamond/OFL.txt"]) {
    assert.ok(result.files.includes(file), `missing ${file}`);
    assert.deepEqual(
      await readFile(path.join(result.outputDir, file)),
      await readFile(path.join(projectRoot, "src", file)),
      file,
    );
  }
});

test("THIRD_PARTY_NOTICES.txt is a copy of THIRD_PARTY_NOTICES.md", async () => {
  assert.ok(result.files.includes("THIRD_PARTY_NOTICES.txt"));
  assert.deepEqual(
    await readFile(path.join(result.outputDir, "THIRD_PARTY_NOTICES.txt")),
    await readFile(path.join(projectRoot, "THIRD_PARTY_NOTICES.md")),
  );
});

test("a failing build rejects, removes its output directory, and keeps the exit code", async (t) => {
  const fixture = await mkdtemp(path.join(tmpdir(), "broken-input-"));
  const scratch = await mkdtemp(path.join(tmpdir(), "build-scratch-"));
  const originalTmpdir = process.env.TMPDIR;
  t.after(async () => {
    process.env.TMPDIR = originalTmpdir;
    await rm(fixture, { recursive: true, force: true });
    await rm(scratch, { recursive: true, force: true });
  });
  await writeFile(path.join(fixture, "index.njk"), '{{ "x" | undefinedFilter }}');

  const exitCode = process.exitCode;
  // os.tmpdir() reads TMPDIR on each call, so the helper's output directory
  // is created inside `scratch`.
  process.env.TMPDIR = scratch;
  await assert.rejects(build({ input: fixture }));
  process.env.TMPDIR = originalTmpdir;

  assert.equal(process.exitCode, exitCode);
  assert.deepEqual(await readdir(scratch), []);
});
