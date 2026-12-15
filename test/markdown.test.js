import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import anchor from "markdown-it-anchor";
import markdown, { anchorOptions, math, options } from "../lib/markdown.js";
import { build, buildFixture, fixtureInput, projectRoot } from "./helpers/build.js";

const FIXTURE = path.join(projectRoot, "src/style-guide/posts/markdown");

// Built with the style-guide fixtures in build mode.
let result;
let html;
let body;
let css;

before(async () => {
  result = await build({ fixtures: true });
  html = await readFile(path.join(result.outputDir, "style-guide/posts/markdown/index.html"), "utf8");
  const match = /<div class="prose prose-lg max-w-none">([\s\S]*?)<\/div>\s*<\/main>/.exec(html);
  assert.ok(match, "no prose body");
  body = match[1];
  css = await readFile(path.join(result.outputDir, "assets/css/site.css"), "utf8");
});

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

/** Returns the section of the fixture body under the `<h2>` titled `title`. */
function section(title) {
  const match = new RegExp(`<h2 id="[^"]+">${title}</h2>\\n([\\s\\S]*?)(?=<h2 |$)`).exec(body);
  assert.ok(match, `no section "${title}"`);
  return match[1];
}

/** Returns the declarations of the unlayered rule for exactly `selector`. */
function unlayeredRule(selector) {
  const start = css.indexOf(`\n${selector} {\n`);
  assert.ok(start >= 0, `no unlayered rule for ${selector}`);
  return css.slice(start, css.indexOf("}", start));
}

const post = (frontMatter, text) => `---\n${frontMatter}\n---\n\n${text}\n`;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>\n';

test("markdown-it allows raw HTML, enables the typographer, and disables linkify", async () => {
  assert.deepEqual(options, { html: true, typographer: true, linkify: false });

  // The plugin applies them, then Shiki, KaTeX math, and
  // markdown-it-anchor, to Eleventy's own markdown-it instance.
  const applied = [];
  const md = {
    set(value) {
      applied.push(["set", value]);
      return this;
    },
    use(plugin, pluginOptions) {
      if (plugin === anchor) applied.push(["use", "anchor", pluginOptions]);
      else applied.push(["use", plugin === math ? "math" : typeof plugin]);
      return this;
    },
  };
  await markdown({
    amendLibrary(name, callback) {
      applied.push(["amend", name]);
      callback(md);
    },
  });
  assert.deepEqual(applied, [
    ["amend", "md"],
    ["set", options],
    ["use", "function"],
    ["use", "math"],
    ["use", "anchor", anchorOptions],
  ]);
});

test("quotes, dashes, and ellipses render typographically", () => {
  assert.equal(
    /^<p>([\s\S]*?)<\/p>/.exec(section("Typography"))[1],
    [
      "“Double quotes” and ‘single quotes’ curl, and so does the apostrophe in",
      "it’s. Two hyphens make an en dash, as in pages 10–12; three make an em",
      "dash—like this—and three dots make an ellipsis…",
    ].join("\n"),
  );
});

test("the typographer also applies markdown-it's replacements", async (t) => {
  // Pinned so that any change is deliberate.
  const input = await fixtureInput(t, {
    "posts/a/index.md": post(
      "title: A\ndate: 2016-01-01",
      "Options (a), (b), and (c). (r) (tm) +- ?.... !!!! ,, the '90s. Escaped \\(c) stays.",
    ),
  });
  const fixture = await buildFixture(t, input);
  const html = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  assert.match(html, /<p>Options \(a\), \(b\), and ©\. ® ™ ± \?\.\. !!! , the '90s\. Escaped \(c\) stays\.<\/p>/);
});

test("inline code keeps straight quotes and hyphens", () => {
  assert.match(body, /<code>&quot;straight&quot; -- quotes\.\.\.<\/code>/);
});

test("strikethrough is rendered and bare URLs are not linked", () => {
  const typography = section("Typography");
  assert.match(typography, /<s>Struck-through text<\/s>/);
  assert.match(typography, /A bare URL such as\nhttps:\/\/example\.com\/ stays plain text/);
  assert.doesNotMatch(typography, /<a /);
});

test("lists render as nested ul and ol elements", () => {
  assert.equal(
    section("Lists"),
    [
      "<p>An unordered list:</p>",
      "<ul>",
      "<li>The first item, with <em>emphasis</em>.</li>",
      "<li>A second item with <code>inline code</code>.",
      "<ul>",
      "<li>A nested item.</li>",
      "<li>Another nested item.</li>",
      "</ul>",
      "</li>",
      "<li>A third item.</li>",
      "</ul>",
      "<p>An ordered list:</p>",
      "<ol>",
      "<li>Write the post.</li>",
      "<li>Build the site.</li>",
      "<li>Read it once more.</li>",
      "</ol>",
      "",
    ].join("\n"),
  );
});

test("a Markdown > quote renders as a blockquote of paragraphs", () => {
  assert.match(
    section("Blockquote"),
    /^<blockquote>\n<p>A Markdown blockquote [^<]+<\/p>\n<p>It may hold a second paragraph with <strong>strong<\/strong> text\.<\/p>\n<\/blockquote>\n$/,
  );
});

test("tables render as GFM tables with column alignment", () => {
  const table = section("Table");
  assert.match(
    table,
    new RegExp(
      [
        "^<table>",
        "<thead>",
        "<tr>",
        '<th style="text-align:left">Left-aligned</th>',
        '<th style="text-align:center">Centered</th>',
        '<th style="text-align:right">Right-aligned</th>',
        "</tr>",
        "</thead>",
        "<tbody>",
        "<tr>",
        '<td style="text-align:left"><code>alpha</code></td>',
        '<td style="text-align:center"><em>one</em></td>',
        '<td style="text-align:right">1.0</td>',
        "</tr>",
      ].join("\\n"),
    ),
  );
  assert.equal(table.match(/<tr>/g).length, 4);
});

test("tables, blockquotes, and inline code get the theme's rules", () => {
  // Tables use the typography plugin's rules.
  for (const selector of [".prose :where(table)", ".prose :where(thead th)", ".prose :where(tbody td)", ".prose-lg :where(table)"]) {
    assert.ok(css.includes(selector), `missing ${selector}`);
  }
  // The theme's unlayered overrides of prose.
  const blockquote = unlayeredRule("blockquote");
  for (const declaration of ["font-style: italic", "quotes: none", "border: none", "margin: 1.5rem 0 1.5rem 2rem"]) {
    assert.ok(blockquote.includes(`${declaration};`), `blockquote lacks ${declaration}: ${blockquote}`);
  }
  assert.ok(css.includes("\nblockquote:before, blockquote:after, blockquote p:before, blockquote p:after {\n  content: none !important;"));
  const inlineCode = unlayeredRule(":not(pre) > code");
  for (const declaration of ["color: var(--color-code-inline)", "background-color: #0000", "font-size: .75em"]) {
    assert.ok(inlineCode.includes(`${declaration};`), `inline code lacks ${declaration}: ${inlineCode}`);
  }
});

test("raw HTML passes through unchanged", () => {
  const raw = section("Raw HTML");
  assert.match(raw, /<abbr title="HyperText Markup Language">HTML<\/abbr>,\n<kbd>Ctrl<\/kbd>, and H<sub>2<\/sub>O/);
  assert.match(raw, /<dl>\n {2}<dt>Term<\/dt>\n {2}<dd>A definition list written as raw HTML\.<\/dd>\n<\/dl>/);
});

test("{% raw %} keeps Nunjucks syntax in inline code and code fences", () => {
  assert.match(section("Nunjucks syntax in code"), /<code>\{\{ title \}\}<\/code>/);
  // The fence is highlighted; its text is the source's, unrendered.
  const fence = /<pre class="shiki shiki-themes github-light github-dark"[^>]*><code class="language-html">([\s\S]*?)<\/code><\/pre>/.exec(body);
  assert.ok(fence, "no highlighted html fence");
  assert.equal(
    fence[1].replace(/<[^>]+>/g, "").replaceAll("&#x3C;", "<"),
    "<h1>{{ title }}</h1>\n{% for post in collections.posts %}<p>{{ post.data.title }}</p>{% endfor %}",
  );
});

test("the fixture's co-located SVG is copied beside the post, unchanged", async () => {
  assert.match(section("Co-located image"), /<img src="\.\/diagram\.svg" alt="A diagram: [^"]+">/);
  assert.deepEqual(
    await readFile(path.join(result.outputDir, "style-guide/posts/markdown/diagram.svg")),
    await readFile(path.join(FIXTURE, "diagram.svg")),
  );
});

test("a post's referenced images are copied to its URL; unreferenced ones are not", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post("title: A\ndate: 2016-01-01", "![x](./diagram.svg)\n\n![y](./img/nested.svg)"),
    "posts/a/diagram.svg": SVG,
    "posts/a/img/nested.svg": SVG,
    "posts/a/unused.png": "not an image",
    "posts/b/index.md": post("title: B\ndate: 2016-01-02", "No images."),
    "posts/b/orphan.svg": SVG,
  });
  const fixture = await buildFixture(t, input);

  assert.deepEqual(
    fixture.files.filter((file) => file.startsWith("posts/")),
    ["posts/a/diagram.svg", "posts/a/img/nested.svg", "posts/a/index.html", "posts/b/index.html"],
  );
  const html = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  assert.match(html, /<img src="\.\/diagram\.svg" alt="x">/);
  assert.equal(await readFile(path.join(fixture.outputDir, "posts/a/diagram.svg"), "utf8"), SVG);
});

test("public files are copied to the site root; absolute and remote image URLs are untouched", async (t) => {
  const input = await fixtureInput(t, {
    "public/images/page.svg": SVG,
    "public/.gitkeep": "",
    "public/images/.gitkeep": "",
    "public/.well-known/security.txt": "Contact: mailto:x@example.com\n",
    "posts/a/index.md": post(
      "title: A\ndate: 2016-01-01",
      "![page](/images/page.svg)\n\n![remote](https://example.com/remote.png)",
    ),
  });
  const fixture = await buildFixture(t, input);

  assert.ok(fixture.files.includes("images/page.svg"), `files: ${fixture.files.join(", ")}`);
  assert.ok(!fixture.files.some((file) => file.startsWith("public/")));
  // `.gitkeep` only keeps an empty directory in git; other dotfiles are copied.
  assert.ok(fixture.files.includes(".well-known/security.txt"), `files: ${fixture.files.join(", ")}`);
  assert.deepEqual(fixture.files.filter((file) => file.endsWith(".gitkeep")), []);
  const html = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  assert.match(html, /<img src="\/images\/page\.svg" alt="page">/);
  assert.match(html, /<img src="https:\/\/example\.com\/remote\.png" alt="remote">/);
});

test("a missing co-located image fails the build with an error naming the file", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post("title: A\ndate: 2016-01-01", "![x](./missing.svg)"),
  });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    const messages = [];
    for (let cause = error; cause; cause = cause.originalError) messages.push(cause.message);
    assert.ok(
      messages.some((message) => /Missing input file for `html-relative` Passthrough Copy file: \S*posts\/a\/missing\.svg$/.test(message)),
      messages.join("\n"),
    );
    return true;
  });
});

test("co-located image names must be URL-safe: percent-encoded names fail the build", async (t) => {
  // markdown-it percent-encodes the URL and html-relative does not decode it.
  for (const [name, encoded] of [
    ["sp ace.svg", "sp%20ace.svg"],
    ["图表.png", "%E5%9B%BE%E8%A1%A8.png"],
  ]) {
    const input = await fixtureInput(t, {
      "posts/a/index.md": post("title: A\ndate: 2016-01-01", `![x](<./${name}>)`),
      [`posts/a/${name}`]: SVG,
    });
    await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
      const messages = [];
      for (let cause = error; cause; cause = cause.originalError) messages.push(cause.message);
      assert.ok(
        messages.some((message) => message.endsWith(`Missing input file for \`html-relative\` Passthrough Copy file: ${input}/posts/a/${encoded}`)),
        messages.join("\n"),
      );
      return true;
    }, name);
  }
});

test("a draft's referenced image is not copied in build mode", async (t) => {
  const input = await fixtureInput(t, {
    "posts/d/index.md": post("title: D\ndate: 2016-01-01\ndraft: true", "![d](./d.svg)"),
    "posts/d/d.svg": SVG,
  });
  const fixture = await buildFixture(t, input);
  assert.deepEqual(fixture.files.filter((file) => file.startsWith("posts/")), []);
});

test("templateEngineOverride: md renders Nunjucks syntax literally", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post("title: A\ndate: 2016-01-01\ntemplateEngineOverride: md", "Literal `{{ title }}` and {% raw %}."),
  });
  const fixture = await buildFixture(t, input);
  const html = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  assert.match(html, /<h1>A<\/h1>/);
  assert.match(html, /<p>Literal <code>\{\{ title \}\}<\/code> and \{% raw %\}\.<\/p>/);
});
