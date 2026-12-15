import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { blockquote } from "../lib/shortcodes.js";
import { build, buildFixture, fixtureInput } from "./helpers/build.js";

// Built with the style-guide fixtures in build mode.
let result;
let body;

const prose = (html) => /<div class="prose prose-lg max-w-none">([\s\S]*?)<\/div>\s*<\/main>/.exec(html)[1];

before(async () => {
  result = await build({ fixtures: true });
  body = prose(await readFile(path.join(result.outputDir, "style-guide/posts/quotations/index.html"), "utf8"));
});

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

// Shortcode context as Eleventy passes it as `this`.
const context = { page: { inputPath: "./src/posts/a/index.md", url: "/posts/a/" } };
/** Nunjucks keyword arguments, as Eleventy passes them. */
const kw = (options) => ({ ...options, __keywords: true });
const quote = (content, ...args) => blockquote.call(context, content, ...args);
/** The shortcode's output around `footer` (which includes its leading newline). */
const wrapped = (content, footer = "", classes = "tufte-blockquote") =>
  `<blockquote class="${classes}">\n<div class="quote-content">\n\n${content}\n\n</div>${footer}\n</blockquote>`;

const post = (text) => `---\ntitle: A\ndate: 2016-01-01\n---\n\n${text}\n`;

/** Collects the messages of an error and the errors it wraps. */
function messages(error) {
  const found = [];
  for (let current = error; current; current = current.originalError ?? current.cause) {
    found.push(current.message);
  }
  return found.join("\n");
}

const LINK = '<a href="https://example.com/" target="_blank" rel="noopener noreferrer">Walden</a>';
const AUTHOR = '<span class="author">Thoreau</span>';
const SEPARATOR = '<span class="separator">, </span>';

test("a blockquote sets its dedented content off with blank lines", () => {
  assert.equal(quote("Text."), wrapped("Text."));
  assert.equal(quote("\n    First.\n\n    Second\n    line.\n  "), wrapped("First.\n\nSecond\nline."));
  assert.equal(quote("Text.", kw({ epigraph: true })), wrapped("Text.", "", "tufte-blockquote epigraph"));
  assert.equal(quote("Text.", kw({ epigraph: false })), wrapped("Text."));
});

test("the footer renders the author, the separator, and the source, linked when url is set", () => {
  const cases = [
    ["author only", { author: "Thoreau" }, AUTHOR],
    ["source only", { source: "Walden" }, "<cite>Walden</cite>"],
    ["author and source", { author: "Thoreau", source: "Walden" }, `${AUTHOR}${SEPARATOR}<cite>Walden</cite>`],
    ["linked source", { author: "Thoreau", source: "Walden", url: "https://example.com/" }, `${AUTHOR}${SEPARATOR}<cite>${LINK}</cite>`],
    ["linked source only", { source: "Walden", url: "https://example.com/" }, `<cite>${LINK}</cite>`],
    // An empty url leaves the source unlinked, and an empty author or source
    // counts as absent.
    ["empty url", { source: "Walden", url: "" }, "<cite>Walden</cite>"],
    ["empty author", { author: "", source: "Walden" }, "<cite>Walden</cite>"],
    ["empty source", { author: "Thoreau", source: "" }, AUTHOR],
    ["epigraph", { author: "Thoreau", source: "Walden", epigraph: true }, `${AUTHOR}${SEPARATOR}<cite>Walden</cite>`],
  ];
  for (const [name, options, inner] of cases) {
    const classes = options.epigraph ? "tufte-blockquote epigraph" : "tufte-blockquote";
    assert.equal(quote("Text.", kw(options)), wrapped("Text.", `\n<footer class="quote-footer">${inner}</footer>`, classes), name);
  }
  assert.equal(quote("Text.", kw({ author: "", source: "" })), wrapped("Text."));
  assert.equal(quote("Text.", kw({ author: undefined, source: null })), wrapped("Text."));
});

test('author, source, and url containing ", <, &, and the backtick are escaped', () => {
  const text = `a "b" <c> & 'd' \`e\``;
  const escaped = "a &quot;b&quot; &lt;c&gt; &amp; &#39;d&#39; &#96;e&#96;";
  assert.equal(
    quote("Text.", kw({ author: text, source: text, url: 'https://example.com/?a="1"&b=<2>`' })),
    wrapped(
      "Text.",
      `\n<footer class="quote-footer"><span class="author">${escaped}</span>${SEPARATOR}` +
        '<cite><a href="https://example.com/?a=&quot;1&quot;&amp;b=&lt;2&gt;&#96;" target="_blank" rel="noopener noreferrer">' +
        `${escaped}</a></cite></footer>`,
    ),
  );
});

test("line breaks in arguments become spaces, so the footer stays on one line", () => {
  assert.equal(
    quote("Text.", kw({ author: "Henry David\n  Thoreau", source: "Walden;\r\n\r\nor, Life\n\nin the Woods" })),
    wrapped(
      "Text.",
      `\n<footer class="quote-footer"><span class="author">Henry David Thoreau</span>${SEPARATOR}<cite>Walden; or, Life in the Woods</cite></footer>`,
    ),
  );
});

test("invalid blockquote arguments fail with the shortcode and the page", () => {
  const page = /^blockquote shortcode in \.\/src\/posts\/a\/index\.md: /;
  const cases = [
    [["Thoreau"], /positional arguments are not supported; use keyword arguments/],
    [[kw({ author: "A" }), "x"], /positional arguments are not supported/],
    [[kw({ cite: "A" })], /unknown keyword argument "cite"; expected author, source, url, epigraph/],
    [[kw({ author: 1 })], /author must be a string, got 1/],
    [[kw({ source: true })], /source must be a string, got true/],
    [[kw({ url: 1, source: "A" })], /url must be a string, got 1/],
    [[kw({ epigraph: "true" })], /epigraph must be a boolean, got "true"/],
    [[kw({ url: "https://example.com/" })], /url requires source, the text of the link/],
    [[kw({ url: "https://example.com/", source: "" })], /url requires source/],
  ];
  for (const [args, message] of cases) {
    assert.throws(() => quote("Text.", ...args), (error) => {
      assert.match(error.message, page);
      assert.match(error.message, message);
      return true;
    }, JSON.stringify(args));
  }
  assert.throws(() => blockquote.call(undefined, "Text.", "x"), /blockquote shortcode in an unknown page/);
});

test("the fixture's quotations render their content as Markdown inside the blockquote markup", () => {
  assert.ok(
    body.includes(
      '<blockquote class="tufte-blockquote epigraph">\n<div class="quote-content">\n<p>To be great is to be misunderstood.</p>\n</div>\n' +
        '<footer class="quote-footer"><span class="author">Ralph Waldo Emerson</span><span class="separator">, </span><cite>Self-Reliance</cite></footer>\n' +
        "</blockquote>",
    ),
    "epigraph",
  );
  assert.match(
    body,
    /<blockquote class="tufte-blockquote">\n<div class="quote-content">\n<p>I went to the woods [^<]*<\/p>\n<p>Our life is frittered [^<]*<\/p>\n<\/div>\n<footer class="quote-footer"><span class="author">Henry David Thoreau<\/span><span class="separator">, <\/span><cite><a href="https:\/\/example\.com\/walden" target="_blank" rel="noopener noreferrer">Walden<\/a><\/cite><\/footer>\n<\/blockquote>\n<p>A paragraph after the quotation\./,
  );
  assert.ok(body.includes('<footer class="quote-footer"><cite>Walden</cite></footer>'), "source only");
  assert.ok(body.includes('<div class="quote-content">\n<p><em>Simplicity, simplicity, simplicity!</em></p>\n</div>'), "Markdown in a quote");
});

test("the fixture's verse keeps its line breaks, and its indented lines render as prose, not as code", () => {
  // `.quote-content p` has white-space: pre-line, so the newlines show.
  assert.ok(
    body.includes(
      '<div class="quote-content">\n<p>To see a World in a Grain of Sand\nAnd a Heaven in a Wild Flower,\n' +
        "Hold Infinity in the palm of your hand\nAnd Eternity in an hour.</p>\n</div>",
    ),
  );
  assert.doesNotMatch(body, /<pre|<code/);
});

test("the fixture's native cite and ruby pass through, with Markdown inside cite", () => {
  assert.ok(body.includes('<cite><a href="https://example.com/walden">Walden</a></cite>, whose link keeps the text'));
  assert.ok(body.includes("<cite>Self-Reliance</cite>, without a link."));
  assert.ok(body.includes('<ruby lang="ja">漢字<rp>(</rp><rt>かんじ</rt><rp>)</rp></ruby>'));
});

test("indented quotations with several blocks render as Markdown, and the footer as written (string test)", async (t) => {
  // The footer is part of an HTML block, so markdown-it leaves its text alone:
  // no smart quotes, typographer replacements, or emphasis.
  const input = await fixtureInput(t, {
    "posts/a/index.md": post(
      "Before.\n\n" +
        `{% blockquote author="O'Hare -- *x*", source="(c) \\"q\\"", url="https://example.com/a_b" %}\n` +
        "    First *paragraph*\n    on two lines.\n\n    - an item\n\n    ```text\n    code\n\n    more\n    ```\n" +
        "{% endblockquote %}\n\nAfter.",
    ),
  });
  const fixture = await buildFixture(t, input);
  const html = prose(await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8"));
  assert.equal(
    html.trim(),
    "<p>Before.</p>\n" +
      '<blockquote class="tufte-blockquote">\n<div class="quote-content">\n' +
      "<p>First <em>paragraph</em>\non two lines.</p>\n<ul>\n<li>an item</li>\n</ul>\n" +
      '<pre class="shiki shiki-themes github-light github-dark" style="background-color:#fff;--shiki-dark-bg:#24292e;color:#24292e;--shiki-dark:#e1e4e8" tabindex="0"><code class="language-text">' +
      '<span class="line"><span>code</span></span>\n<span class="line"><span></span></span>\n' +
      '<span class="line"><span>more</span></span></code></pre>\n</div>\n' +
      '<footer class="quote-footer"><span class="author">O&#39;Hare -- *x*</span><span class="separator">, </span>' +
      '<cite><a href="https://example.com/a_b" target="_blank" rel="noopener noreferrer">(c) &quot;q&quot;</a></cite></footer>\n' +
      "</blockquote>\n<p>After.</p>",
  );
});

test("a url without a source fails the build with the page path", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post('{% blockquote author="A", url="https://example.com/" %}\nText.\n{% endblockquote %}'),
  });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(messages(error), /blockquote shortcode in \.\/test\/tmp-input-[^/]+\/posts\/a\/index\.md: url requires source/);
    return true;
  });
});
