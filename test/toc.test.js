import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import Eleventy from "@11ty/eleventy";
import markdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import { buildTree, extractHeadings, toc } from "../lib/filters.js";
import { anchorOptions, options, slugify } from "../lib/markdown.js";
import { build, buildFixture, fixtureInput, projectRoot } from "./helpers/build.js";

// Built with the style-guide fixtures in build mode.
let result;
let html;
let css;

before(async () => {
  result = await build({ fixtures: true });
  html = await readFile(path.join(result.outputDir, "style-guide/posts/toc/index.html"), "utf8");
  css = await readFile(path.join(result.outputDir, "assets/css/site.css"), "utf8");
});

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

const md = markdownIt(options).use(anchor, anchorOptions);
const heading = (depth, slug, text = slug) => ({ depth, slug, text });
const node = (depth, slug, children = []) => ({ depth, slug, text: slug, children });
const post = (frontMatter, text) => `---\ntitle: A\ndate: 2016-01-01\n${frontMatter}\n---\n\n${text}\n`;

/** Returns the TOC markup of a page, or undefined. */
function tocMarkup(page) {
  return /<details class="toc">[\s\S]*?<\/details>/.exec(page)?.[0];
}

// --- Heading ids ---

test("slugify lowercases, drops punctuation, and keeps non-ASCII letters", () => {
  assert.equal(slugify("Hello, World!"), "hello-world");
  assert.equal(slugify("Markup in headings & code<T>"), "markup-in-headings--codet");
  assert.equal(slugify("Überblick: 目次"), "überblick-目次");
  assert.equal(slugify("snake_case and kebab-case"), "snake_case-and-kebab-case");
  assert.equal(slugify("“Quotes” — dashes…"), "quotes--dashes");
  assert.equal(slugify("  Version 2.0  "), "version-20");
});

test("slugify falls back to \"section\" when nothing is left", () => {
  assert.equal(slugify("!!!"), "section");
  assert.equal(slugify(""), "section");
});

test("every heading gets an id, with no tabindex and no permalink symbol", () => {
  assert.equal(
    md.render("# One\n\n## Two\n\n### Three\n\n#### Four\n\n##### Five\n\n###### Six"),
    [
      '<h1 id="one">One</h1>',
      '<h2 id="two">Two</h2>',
      '<h3 id="three">Three</h3>',
      '<h4 id="four">Four</h4>',
      '<h5 id="five">Five</h5>',
      '<h6 id="six">Six</h6>',
      "",
    ].join("\n"),
  );
});

test("duplicate heading texts get unique ids, including the fallback", () => {
  const out = md.render("## Notes\n\n### Notes\n\n## Notes\n\n## !!!\n\n## ???");
  assert.deepEqual(
    [...out.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id),
    ["notes", "notes-1", "notes-2", "section", "section-1"],
  );
});

test("a heading's id comes from its text, without markup, after entities and the typographer", () => {
  assert.equal(
    md.render("## *Emphasis*, `code<T>` & [a link](https://example.com) &mdash; \"quoted\""),
    '<h2 id="emphasis-codet--a-link--quoted"><em>Emphasis</em>, <code>code&lt;T&gt;</code> &amp; <a href="https://example.com">a link</a> — “quoted”</h2>\n',
  );
});

test("each render starts with no used ids", () => {
  assert.equal(md.render("## Notes"), '<h2 id="notes">Notes</h2>\n');
  assert.equal(md.render("## Notes"), '<h2 id="notes">Notes</h2>\n');
});

// --- The toc filter ---

test("extractHeadings reads the level, id, and text of headings with an id", () => {
  assert.deepEqual(
    extractHeadings(
      [
        '<h2 id="a">A</h2>',
        "<h2>No id</h2>",
        '<p>Text with <span id="b">an id</span>.</p>',
        '<h3 class="x" id="c">C <em>em</em> &amp; <code>&lt;T&gt;</code></h3>',
        '<h4 id="d">D</h4>',
      ].join("\n"),
    ),
    [heading(2, "a", "A"), heading(3, "c", "C em &amp; &lt;T&gt;"), heading(4, "d", "D")],
  );
});

test("buildTree: a flat list stays flat", () => {
  assert.deepEqual(buildTree([heading(2, "a"), heading(2, "b"), heading(2, "c")]), [
    node(2, "a"),
    node(2, "b"),
    node(2, "c"),
  ]);
});

test("buildTree: deeper headings nest under the shallower heading before them", () => {
  assert.deepEqual(buildTree([heading(2, "a"), heading(3, "a1"), heading(3, "a2"), heading(2, "b"), heading(3, "b1")]), [
    node(2, "a", [node(3, "a1"), node(3, "a2")]),
    node(2, "b", [node(3, "b1")]),
  ]);
});

test("buildTree: a skipped level (h2 → h4) nests directly", () => {
  assert.deepEqual(buildTree([heading(2, "a"), heading(4, "a1"), heading(3, "a2"), heading(2, "b")]), [
    node(2, "a", [node(4, "a1"), node(3, "a2")]),
    node(2, "b"),
  ]);
});

test("buildTree: an h3 before any h2 is a root", () => {
  assert.deepEqual(buildTree([heading(3, "intro"), heading(2, "a"), heading(3, "a1")]), [
    node(3, "intro"),
    node(2, "a", [node(3, "a1")]),
  ]);
});

test("buildTree: an empty list gives an empty tree", () => {
  assert.deepEqual(buildTree([]), []);
});

test("toc builds the tree of rendered h2 and h3 headings, with inline markup and entities", () => {
  const rendered = md.render(
    [
      "# Title",
      "### Before any h2",
      "## *Emphasis* & `code<T>`",
      "#### Left out",
      "### Child &copy; \"quoted\"",
      "## Plain",
      "```md\n## Not a heading\n```",
    ].join("\n\n"),
  );
  assert.deepEqual(toc(rendered), [
    { depth: 3, slug: "before-any-h2", text: "Before any h2", children: [] },
    {
      depth: 2,
      slug: "emphasis--codet",
      text: "Emphasis &amp; code&lt;T&gt;",
      children: [{ depth: 3, slug: "child--quoted", text: "Child © “quoted”", children: [] }],
    },
    { depth: 2, slug: "plain", text: "Plain", children: [] },
  ]);
});

test("toc is empty without h2 or h3 headings", () => {
  assert.deepEqual(toc(md.render("# Title\n\nText.\n\n#### Deep")), []);
  assert.deepEqual(toc(""), []);
});

// --- Rendering ---

test("the fixture's TOC is a closed <details> between the post header and the body", () => {
  assert.match(
    html,
    /<\/header>\n+<details class="toc">\n<summary>Contents<\/summary>\n<nav aria-label="Contents"><ul>[\s\S]*?<\/ul><\/nav>\n<\/details>\n+<div class="prose prose-lg max-w-none">/,
  );
  assert.doesNotMatch(tocMarkup(html), /\sopen\b/);
});

test("the fixture's TOC nests h3 under h2, leaves out h4, and keeps markup out of the text", () => {
  assert.equal(
    /<nav aria-label="Contents">([\s\S]*?)<\/nav>/.exec(html)[1],
    [
      '<ul><li><a href="#overview">Overview</a>',
      '<ul><li><a href="#scope">Scope</a></li><li><a href="#notes">Notes</a></li></ul></li>',
      '<li><a href="#markup-in-headings--codet">Markup in headings &amp; code&lt;T&gt;</a></li>',
      '<li><a href="#notes-1">Notes</a></li>',
      '<li><a href="#%C3%BCberblick-%E7%9B%AE%E6%AC%A1">Überblick: 目次</a>',
      '<ul><li><a href="#notes-2">Notes</a></li></ul></li></ul>',
    ].join(""),
  );
});

test("every TOC link resolves to a heading on the page", () => {
  const body = html.slice(html.indexOf('<div class="prose'));
  const headingIds = [...body.matchAll(/<h[2-6] id="([^"]+)">/g)].map(([, id]) => id);
  const targets = [...tocMarkup(html).matchAll(/href="#([^"]+)"/g)].map(([, href]) => decodeURIComponent(href));
  assert.equal(targets.length, 7);
  for (const target of targets) assert.ok(headingIds.includes(target), `no heading with id ${target}`);
});

test("every h2–h6 in the Markdown body of every fixture page has an id", async () => {
  // The listing pages' own headings ("Recent Posts", the archive's years)
  // come from templates and have no id.
  let checked = 0;
  for (const file of result.files.filter((file) => file.endsWith(".html"))) {
    const page = await readFile(path.join(result.outputDir, file), "utf8");
    const start = page.indexOf('<div class="prose');
    if (start === -1) continue;
    checked += 1;
    assert.doesNotMatch(page.slice(start), /<h[2-6](?![^>]*\sid=")[^>]*>/, `${file} has a heading without an id`);
  }
  assert.ok(checked > 10, `only ${checked} pages have a Markdown body`);
});

test("the TOC CSS toggles the marker between + and −", () => {
  // Lightning CSS writes ::before as :before.
  assert.match(css, /\n\.toc summary:before \{\n\s*content: "\+";/);
  assert.match(css, /\n\.toc\[open\] summary:before \{\n\s*content: "−";/);
  assert.match(css, /\n\.toc summary::-webkit-details-marker \{\n\s*display: none;/);
  assert.match(css, /\n\.toc summary \{[^}]*list-style: none;/);
});

test("nothing renders without h2 or h3 headings, or without toc: true", async (t) => {
  const input = await fixtureInput(t, {
    "posts/no-headings/index.md": post("toc: true", "Text only.\n\n#### A deep heading"),
    "posts/toc-false/index.md": post("toc: false", "## A heading"),
    "posts/toc-default/index.md": post("", "## A heading"),
  });
  const fixture = await buildFixture(t, input);
  for (const slug of ["no-headings", "toc-false", "toc-default"]) {
    const page = await readFile(path.join(fixture.outputDir, `posts/${slug}/index.html`), "utf8");
    assert.equal(tocMarkup(page), undefined, slug);
    assert.doesNotMatch(page, /class="toc"/, slug);
  }
});

test("the label comes from site.text.contents and is escaped", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post('toc: true\nsite:\n  text:\n    contents: "Q & A"', "## A heading"),
  });
  const fixture = await buildFixture(t, input);
  const page = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  assert.match(tocMarkup(page), /<summary>Q &amp; A<\/summary>\n<nav aria-label="Q &amp; A">/);
});

test("heading ids are unique per page, not across pages", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post("toc: true", "## Notes\n\n## Notes"),
    "posts/b/index.md": post("toc: true", "## Notes"),
  });
  const fixture = await buildFixture(t, input);
  const a = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  const b = await readFile(path.join(fixture.outputDir, "posts/b/index.html"), "utf8");
  assert.match(a, /<h2 id="notes">Notes<\/h2>\n<h2 id="notes-1">Notes<\/h2>/);
  assert.match(b, /<h2 id="notes">Notes<\/h2>/);
  assert.match(tocMarkup(b), /href="#notes"/);
});

test("rebuilding with the same Eleventy instance keeps the heading ids", async (t) => {
  // As under `npm start`, where every change rebuilds with one instance.
  const input = await fixtureInput(t, {
    "posts/a/index.md": post("toc: true", "## Notes"),
  });
  const outputDir = await mkdtemp(path.join(tmpdir(), "eleventy-rebuild-"));
  t.after(() => rm(outputDir, { recursive: true, force: true }));
  const eleventy = new Eleventy(path.relative(process.cwd(), input), outputDir, {
    configPath: path.join(projectRoot, "eleventy.config.js"),
    quietMode: true,
    source: "cli",
    runMode: "serve",
  });
  await eleventy.write();
  await eleventy.write();
  const page = await readFile(path.join(outputDir, "posts/a/index.html"), "utf8");
  assert.match(page, /<h2 id="notes">Notes<\/h2>/);
  assert.match(tocMarkup(page), /href="#notes"/);
});
