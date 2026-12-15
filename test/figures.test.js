import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import shortcodes, { blockquote, createIdRegistry, dedent, figureShortcodes, fullwidth, noteShortcodes } from "../lib/shortcodes.js";
import { escapeHtml } from "../lib/escape.js";
import { build, buildFixture, fixtureInput } from "./helpers/build.js";

// Built with the style-guide fixtures in build mode.
let result;
let body;

before(async () => {
  result = await build({ fixtures: true });
  const html = await readFile(path.join(result.outputDir, "style-guide/posts/figures/index.html"), "utf8");
  const match = /<div class="prose prose-lg max-w-none">([\s\S]*?)<\/div>\s*<\/main>/.exec(html);
  assert.ok(match, "no prose body");
  body = match[1];
});

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

// Shortcode context as Eleventy passes it as `this`.
const context = { page: { inputPath: "./src/posts/a/index.md", url: "/posts/a/" } };

/** Figure shortcodes with a new ID registry and a recorded `warn`. */
function fresh() {
  const warnings = [];
  const registry = createIdRegistry();
  return { warnings, registry, ...figureShortcodes(registry, { warn: (message) => warnings.push(message) }) };
}
/** Nunjucks keyword arguments, as Eleventy passes them. */
const kw = (options) => ({ ...options, __keywords: true });
// One call on the page `context`; each starts a new registry.
const figure = (options) => fresh().figure.call(context, kw(options));
const marginfigure = (options) => fresh().marginfigure.call(context, kw(options));
const block = (content, ...args) => fullwidth.call(context, content, ...args);

const post = (text) => `---\ntitle: A\ndate: 2016-01-01\n---\n\n${text}\n`;
const prose = (html) => /<div class="prose prose-lg max-w-none">([\s\S]*?)<\/div>\s*<\/main>/.exec(html)[1];

/** Collects the messages of an error and the errors it wraps. */
function messages(error) {
  const found = [];
  for (let current = error; current; current = current.originalError ?? current.cause) {
    found.push(current.message);
  }
  return found.join("\n");
}

const IMG = '<img src="./a.svg" alt="A chart" loading="lazy">';
const LINK = '<a href="https://example.com/" target="_blank" rel="noopener noreferrer">Ann</a>';
// Caption variants: arguments and the caption's inner HTML.
const CAPTIONS = [
  ["caption only", { caption: "A caption." }, "A caption."],
  ["credit only", { credit: "Ann" }, '<span class="credit">Ann</span>'],
  ["caption and credit", { caption: "A caption", credit: "Ann" }, 'A caption<span class="credit">, Ann</span>'],
  ["linked credit", { caption: "A caption", credit: "Ann", creditUrl: "https://example.com/" }, `A caption<span class="credit">, ${LINK}</span>`],
  ["linked credit only", { credit: "Ann", creditUrl: "https://example.com/" }, `<span class="credit">${LINK}</span>`],
];

test("a default figure puts the caption in the margin, before the image", () => {
  for (const [name, args, inner] of CAPTIONS) {
    assert.equal(
      figure({ src: "./a.svg", alt: "A chart", ...args }),
      `<figure class="tufte-figure"><figcaption class="margin-caption">${inner}</figcaption>${IMG}</figure>`,
      name,
    );
  }
  assert.equal(figure({ src: "./a.svg", alt: "A chart" }), `<figure class="tufte-figure">${IMG}</figure>`);
  // An empty caption counts as none.
  assert.equal(figure({ src: "./a.svg", alt: "A chart", caption: "", credit: "" }), `<figure class="tufte-figure">${IMG}</figure>`);
});

test("full-width and bleed figures put the caption below the image", () => {
  for (const mode of ["fullwidth", "bleed"]) {
    for (const [name, args, inner] of CAPTIONS) {
      assert.equal(
        figure({ src: "./a.svg", alt: "A chart", [mode]: true, ...args }),
        `<figure class="tufte-figure ${mode}">${IMG}<figcaption class="below-caption">${inner}</figcaption></figure>`,
        `${mode}, ${name}`,
      );
    }
    assert.equal(figure({ src: "./a.svg", alt: "A chart", [mode]: true }), `<figure class="tufte-figure ${mode}">${IMG}</figure>`);
    // false is the default.
    assert.equal(figure({ src: "./a.svg", alt: "A chart", [mode]: false }), `<figure class="tufte-figure">${IMG}</figure>`);
  }
});

test("a margin figure is one line of markup with a □ toggle", () => {
  for (const [name, args, inner] of CAPTIONS) {
    assert.equal(
      marginfigure({ id: "fig", src: "./a.svg", alt: "A chart", ...args }),
      '<span class="marginfigure-wrapper">' +
        '<label class="marginfigure-toggle-label" for="mf-fig">&#9633;</label>' +
        '<input type="checkbox" id="mf-fig" class="marginfigure-toggle">' +
        // Text punctuation is encoded (escapeInlineText); see the escaping tests.
        `<span class="marginfigure" role="figure">${IMG}<span class="caption">${inner.replace("A caption.", "A caption&#46;")}</span></span>` +
        "</span>",
      name,
    );
  }
  assert.match(marginfigure({ id: "fig", src: "./a.svg", alt: "A chart" }), new RegExp(`role="figure">${IMG}</span></span>$`));
});

test("backdrop=true adds has-backdrop to the figure or the margin figure", () => {
  assert.equal(figure({ src: "./a.svg", alt: "A chart", backdrop: true }), `<figure class="tufte-figure has-backdrop">${IMG}</figure>`);
  assert.equal(
    figure({ src: "./a.svg", alt: "A chart", caption: "A caption.", fullwidth: true, backdrop: true }),
    `<figure class="tufte-figure fullwidth has-backdrop">${IMG}<figcaption class="below-caption">A caption.</figcaption></figure>`,
  );
  assert.equal(
    figure({ src: "./a.svg", alt: "A chart", bleed: true, backdrop: true }),
    `<figure class="tufte-figure bleed has-backdrop">${IMG}</figure>`,
  );
  assert.equal(
    marginfigure({ id: "fig", src: "./a.svg", alt: "A chart", backdrop: true }),
    '<span class="marginfigure-wrapper">' +
      '<label class="marginfigure-toggle-label" for="mf-fig">&#9633;</label>' +
      '<input type="checkbox" id="mf-fig" class="marginfigure-toggle">' +
      `<span class="marginfigure has-backdrop" role="figure">${IMG}</span>` +
      "</span>",
  );
  // false is the default.
  assert.equal(figure({ src: "./a.svg", alt: "A chart", backdrop: false }), `<figure class="tufte-figure">${IMG}</figure>`);
  assert.match(marginfigure({ src: "./a.svg", alt: "A chart", backdrop: false }), /<span class="marginfigure" role="figure">/);
});

test('attribute values and text containing ", <, and & are escaped', () => {
  const nasty = `a"b<c>&d'e`;
  const safe = "a&quot;b&lt;c&gt;&amp;d&#39;e";
  const options = { src: nasty, alt: nasty, caption: nasty, credit: nasty, creditUrl: nasty };
  const html = figure(options);
  assert.ok(!html.includes(nasty));
  assert.equal(
    html,
    `<figure class="tufte-figure"><figcaption class="margin-caption">${safe}<span class="credit">, ` +
      `<a href="${safe}" target="_blank" rel="noopener noreferrer">${safe}</a></span></figcaption>` +
      `<img src="${safe}" alt="${safe}" loading="lazy"></figure>`,
  );
  const margin = marginfigure({ id: nasty, ...options });
  assert.ok(!margin.includes(nasty));
  assert.equal(margin.split(`"mf-${safe}"`).length - 1, 2, "for and id");
  assert.ok(margin.includes(`<img src="${safe}" alt="${safe}" loading="lazy">`));
  assert.ok(margin.includes(`<span class="caption">${safe}<span class="credit">, <a href="${safe}" `));
  assert.ok(block("Text.", `x"y<z>&`).startsWith('<div class="fullwidth x&quot;y&lt;z&gt;&amp;">\n\n'));
});

test("backticks are encoded in every attribute, and Markdown punctuation in a margin figure's text", () => {
  // markdown-it pairs backticks across inline HTML tags, and a margin figure
  // sits inside a paragraph.
  const tick = "a`b";
  const options = { src: tick, alt: tick, credit: "c", creditUrl: tick };
  assert.ok(figure(options).includes('<img src="a&#96;b" alt="a&#96;b" loading="lazy">'));
  assert.ok(figure(options).includes('<a href="a&#96;b" '));
  const margin = marginfigure({ id: tick, ...options, caption: tick });
  assert.ok(!margin.includes("`"));
  assert.ok(margin.includes('for="mf-a&#96;b"') && margin.includes('id="mf-a&#96;b"'));
  assert.ok(margin.includes('<span class="caption">a&#96;b<span class="credit">, <a href="a&#96;b" '));
  const text = "`*_[]()!?,~-+.#|=:$\\ & <x> \"q\" 'q' 1";
  assert.ok(
    marginfigure({ src: "./a.svg", alt: "A", caption: text }).includes(
      '<span class="caption">&#96;&#42;&#95;&#91;&#93;&#40;&#41;&#33;&#63;&#44;&#126;&#45;&#43;&#46;&#35;&#124;&#61;&#58;&#36;&#92; ' +
        "&amp; &lt;x&gt; &quot;q&quot; &#39;q&#39; 1</span>",
    ),
  );
  // A figure is an HTML block, which markdown-it does not parse: HTML escaping only.
  assert.ok(figure({ src: "./a.svg", alt: "A", caption: "a *b* -- c." }).includes(">a *b* -- c.</figcaption>"));
});

test('a missing alt emits alt="" and warns with the page and the src', () => {
  for (const name of ["figure", "marginfigure"]) {
    const shortcodes = fresh();
    const html = shortcodes[name].call(context, kw({ src: "./a.svg", caption: "A caption." }));
    assert.ok(html.includes('<img src="./a.svg" alt="" loading="lazy">'), name);
    assert.deepEqual(shortcodes.warnings, [
      `${name} shortcode in ./src/posts/a/index.md: no alt text for "./a.svg"; emitting alt="". ` +
        'Describe the image with alt="…", or pass alt="" if it is decorative.',
    ]);
    // An explicit empty alt marks a decorative image: no warning.
    shortcodes[name].call(context, kw({ src: "./b.svg", alt: "" }));
    assert.equal(shortcodes.warnings.length, 1, name);
  }
});

test("without an id, a margin figure's id is a short deterministic hash of its src", () => {
  const hash = createHash("sha256").update("./a.svg").digest("hex").slice(0, 8);
  const html = marginfigure({ src: "./a.svg", alt: "A chart" });
  assert.ok(html.includes(`for="mf-${hash}"`) && html.includes(`id="mf-${hash}"`));
  // Deterministic, and independent of the page and the other arguments.
  assert.equal(
    fresh().marginfigure.call({ page: { inputPath: "./other.md", url: "/other/" } }, kw({ src: "./a.svg", alt: "A chart" })),
    html,
  );
  assert.ok(marginfigure({ src: "./a.svg", alt: "Other", caption: "C" }).includes(`id="mf-${hash}"`));
  assert.ok(marginfigure({ src: "./a.svg", alt: "A chart", id: null }).includes(`id="mf-${hash}"`));
  assert.ok(!marginfigure({ src: "./b.svg", alt: "A chart" }).includes(hash));
  assert.ok(marginfigure({ src: "./a.svg", alt: "A chart", id: 7 }).includes('id="mf-7"'));
});

test("a duplicate margin figure id on one page fails with the page and the id", () => {
  const shortcodes = fresh();
  shortcodes.marginfigure.call(context, kw({ src: "./a.svg", alt: "A" }));
  assert.throws(
    () => shortcodes.marginfigure.call(context, kw({ src: "./a.svg", alt: "B" })),
    /^Error: marginfigure shortcode in \.\/src\/posts\/a\/index\.md: another marginfigure on this page has the same src, so both get the id "[0-9a-f]{8}"; give one of them an explicit id/,
  );
  // An explicit id makes the second one valid.
  shortcodes.marginfigure.call(context, kw({ id: "second", src: "./a.svg", alt: "B" }));
  assert.throws(
    () => shortcodes.marginfigure.call(context, kw({ id: "second", src: "./c.svg", alt: "C" })),
    /^Error: marginfigure shortcode in \.\/src\/posts\/a\/index\.md: the id "second" is already used by another marginfigure on this page/,
  );
  // Another page is separate, and so is a note with the same id (other prefixes).
  shortcodes.marginfigure.call({ page: { inputPath: "./b.md", url: "/b/" } }, kw({ id: "second", src: "./a.svg", alt: "B" }));
  const notes = noteShortcodes(shortcodes.registry);
  notes.sidenote.call(context, "Note.", "second");
  notes.marginnote.call(context, "Note.", "second");
  // A reset (the next build) starts empty.
  shortcodes.registry.reset();
  shortcodes.marginfigure.call(context, kw({ id: "second", src: "./c.svg", alt: "C" }));
});

test("invalid figure arguments fail with the shortcode and the page", () => {
  const cases = [
    ["figure", ["./a.svg"], /positional arguments are not supported; use keyword arguments/],
    ["figure", ["./a.svg", kw({ alt: "A" })], /positional arguments are not supported/],
    ["figure", [], /the src argument is required/],
    ["figure", [kw({ alt: "A" })], /the src argument is required/],
    ["figure", [kw({ src: "" })], /the src argument is required/],
    ["figure", [kw({ src: "./a.svg", dark: true })], /unknown keyword argument "dark"; expected src, alt, caption, credit, creditUrl, fullwidth, bleed, backdrop/],
    ["figure", [kw({ src: "./a.svg", backdrop: "true" })], /backdrop must be a boolean, got "true"/],
    ["figure", [kw({ src: "./a.svg", id: "x" })], /unknown keyword argument "id"/],
    ["figure", [kw({ src: "./a.svg", fullwidth: "true" })], /fullwidth must be a boolean, got "true"/],
    ["figure", [kw({ src: "./a.svg", caption: 3 })], /caption must be a string, got 3/],
    ["figure", [kw({ src: "./a.svg", fullwidth: true, bleed: true })], /fullwidth and bleed cannot be combined/],
    ["figure", [kw({ src: "./a.svg", creditUrl: "https://example.com/" })], /creditUrl requires credit/],
    ["marginfigure", ["x", kw({ src: "./a.svg" })], /positional arguments are not supported/],
    ["marginfigure", [kw({ src: "./a.svg", dark: true })], /unknown keyword argument "dark"; expected id, src, alt, caption, credit, creditUrl, backdrop/],
    ["marginfigure", [kw({ src: "./a.svg", backdrop: 1 })], /backdrop must be a boolean, got 1/],
    ["marginfigure", [kw({ src: "./a.svg", fullwidth: true })], /unknown keyword argument "fullwidth"/],
    ["marginfigure", [kw({ src: "./a.svg", id: "" })], /the id must be a non-empty string without whitespace, got ""/],
    ["marginfigure", [kw({ src: "./a.svg", id: "two words" })], /the id must be a non-empty string without whitespace/],
    ["marginfigure", [kw({ src: "./a.svg", id: true })], /the id must be a non-empty string without whitespace, got true/],
    ["marginfigure", [kw({ alt: "A" })], /the src argument is required/],
  ];
  for (const [name, args, message] of cases) {
    assert.throws(() => fresh()[name].call(context, ...args), (error) => {
      assert.match(error.message, new RegExp(`^${name} shortcode in \\./src/posts/a/index\\.md: `));
      assert.match(error.message, message);
      return true;
    }, `${name} ${JSON.stringify(args)}`);
  }
});

test("line breaks in figure arguments become spaces, so the markup stays on one line", () => {
  for (const name of ["figure", "marginfigure"]) {
    const html = fresh()[name].call(context, kw({ src: "./a.svg", alt: "One\n  two", caption: "Three\r\n\nfour", credit: "Five\n- six" }));
    assert.doesNotMatch(html, /[\r\n]/, name);
    const dash = name === "figure" ? "-" : "&#45;";
    assert.ok(html.includes('alt="One two"') && html.includes("Three four") && html.includes(`Five ${dash} six`), name);
  }
});

test("dedent removes the common indentation and the surrounding blank lines", () => {
  assert.equal(dedent("\n    | a |\n    |---|\n\n      nested\n  \n"), "| a |\n|---|\n\n  nested");
  // Tabs count as indentation characters, compared literally.
  assert.equal(dedent("\t\tx\n\t\t\ty"), "x\n\ty");
  assert.equal(dedent("\t x\n\t  y"), "x\n y");
  // Mixed indentation keeps only the common prefix.
  assert.equal(dedent("  x\n\ty"), "  x\n\ty");
  // Blank lines inside keep any whitespace beyond the common indentation.
  assert.equal(dedent("    a\n      \n    b"), "a\n  \nb");
  assert.equal(dedent("    a\n  \n    b"), "a\n\nb");
  // CRLF becomes LF; unindented content is unchanged.
  assert.equal(dedent("a\r\n\r\nb\r\n"), "a\n\nb");
  assert.equal(dedent(""), "");
  assert.equal(dedent(" \n\t\n"), "");
});

test("the fullwidth block sets its dedented content off with blank lines", () => {
  assert.equal(block("\n  | a |\n  |---|\n  | 1 |\n"), '<div class="fullwidth">\n\n| a |\n|---|\n| 1 |\n\n</div>');
  assert.equal(block("Text.", "wide-table"), '<div class="fullwidth wide-table">\n\nText.\n\n</div>');
  assert.equal(block("Text.", "  one   two "), '<div class="fullwidth one two">\n\nText.\n\n</div>');
  assert.equal(block("Text.", ""), '<div class="fullwidth">\n\nText.\n\n</div>');
  assert.equal(block("Text.", null), '<div class="fullwidth">\n\nText.\n\n</div>');
});

test("invalid fullwidth arguments fail with the page", () => {
  const cases = [
    [[kw({ class: "x" })], /keyword arguments are not supported; pass only a class name/],
    [["a", "b"], /expected at most one argument \(a class name\), got 2/],
    [[3], /the class must be a string, got 3/],
  ];
  for (const [args, message] of cases) {
    assert.throws(() => block("Text.", ...args), (error) => {
      assert.match(error.message, /^fullwidth shortcode in \.\/src\/posts\/a\/index\.md: /);
      assert.match(error.message, message);
      return true;
    });
  }
});

test("the plugin registers the figure and blockquote shortcodes and resets the margin figure ids before each build", () => {
  const single = [];
  const paired = [];
  const events = {};
  shortcodes({
    addShortcode: (name, fn) => single.push([name, fn]),
    addPairedShortcode: (name, fn) => paired.push([name, fn]),
    on: (event, fn) => (events[event] = fn),
  });
  assert.deepEqual(single.map(([name]) => name), ["figure", "marginfigure"]);
  assert.deepEqual(paired.map(([name]) => name), ["sidenote", "marginnote", "fullwidth", "blockquote"]);
  assert.equal(paired[2][1], fullwidth);
  assert.equal(paired[3][1], blockquote);
  const registered = single[1][1];
  registered.call(context, kw({ id: "x", src: "./a.svg", alt: "A" }));
  assert.throws(() => registered.call(context, kw({ id: "x", src: "./a.svg", alt: "A" })), /already used/);
  events["eleventy.before"]();
  registered.call(context, kw({ id: "x", src: "./a.svg", alt: "A" }));
});

// Build integration: the style-guide fixture page.

test("the fixture's figures are HTML blocks, and its images are copied", () => {
  const figures = [...body.matchAll(/^<figure class="([^"]+)">.*<\/figure>$/gm)].map(([, classes]) => classes);
  assert.deepEqual(figures, [
    ...Array(4).fill("tufte-figure"),
    ...Array(4).fill("tufte-figure fullwidth"),
    ...Array(4).fill("tufte-figure bleed"),
    // Backdrops.
    "tufte-figure",
    "tufte-figure has-backdrop",
  ]);
  assert.doesNotMatch(body, /<p><figure/);
  for (const image of ["chart.svg", "scatter.svg", "timeline.svg"]) {
    assert.ok(result.files.includes(`style-guide/posts/figures/${image}`), image);
  }
  // Every caption variant appears in each mode.
  for (const caption of ["margin-caption", "below-caption"]) {
    const captions = [...body.matchAll(new RegExp(`<figcaption class="${caption}">(.*?)</figcaption>`, "g"))].map(([, inner]) => inner);
    assert.ok(captions.some((inner) => !inner.includes("credit")), `${caption}: caption only`);
    assert.ok(captions.some((inner) => inner.startsWith('<span class="credit">')), `${caption}: credit only`);
    assert.ok(captions.some((inner) => /^[^<]+<span class="credit">, [^<]/.test(inner)), `${caption}: caption and credit`);
    assert.ok(captions.some((inner) => inner.includes('<span class="credit">, <a href="https://example.com/" target="_blank" rel="noopener noreferrer">')), `${caption}: linked credit`);
  }
});

test("the fixture's margin figures sit inside paragraphs, the own-line one in its own", () => {
  assert.ok(
    body.includes(
      '<p>A margin figure floats into the margin column beside the paragraph that holds\nit.<span class="marginfigure-wrapper">' +
        '<label class="marginfigure-toggle-label" for="mf-inline">□</label><input type="checkbox" id="mf-inline" class="marginfigure-toggle">' +
        '<span class="marginfigure" role="figure"><img src="./scatter.svg" alt="A scatter plot of eight points" loading="lazy">' +
        '<span class="caption">A margin figure with a caption and a linked credit<span class="credit">, ' +
        '<a href="https://example.com/" target="_blank" rel="noopener noreferrer">example.com</a></span></span></span></span>\nOn small screens',
    ),
  );
  const hash = createHash("sha256").update("./scatter.svg").digest("hex").slice(0, 8);
  assert.match(
    body,
    new RegExp(`</p>\\n<p><span class="marginfigure-wrapper"><label class="marginfigure-toggle-label" for="mf-${hash}">□</label>[^\\n]*</span></span></p>\\n<p>A paragraph after the margin figure`),
  );
});

test("the fixture's full-width blocks render a table and a fence with blank lines", () => {
  assert.match(body, /<div class="fullwidth">\n<table>\n<thead>\n<tr>\n<th style="text-align:left">Band<\/th>[\s\S]*?<\/table>\n<\/div>/);
  assert.ok(
    body.includes(
      '<div class="fullwidth listing">\n<pre class="shiki shiki-themes github-light github-dark" style="background-color:#fff;--shiki-dark-bg:#24292e;color:#24292e;--shiki-dark:#e1e4e8" tabindex="0">' +
        '<code class="language-js"><span class="line"><span style="color:#5e6670;--shiki-dark:#959da5">// The blank lines below stay inside the fence.</span></span>\n',
    ),
  );
  // Highlighted by Shiki: one line element per source line, blank ones included.
  const fence = /<div class="fullwidth listing">\n<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>\n<\/div>/.exec(body)[1];
  assert.equal(
    fence.replace(/<[^>]+>/g, ""),
    "// The blank lines below stay inside the fence.\nfunction widths(viewport) {\n\n  const container = Math.min(viewport, 1000);\n\n  return { container };\n}",
  );
});

test("every margin figure label in the fixture build points to its checkbox", async () => {
  // Duplicate ids on any page are checked in test/shortcodes.test.js.
  const html = await readFile(path.join(result.outputDir, "style-guide/posts/figures/index.html"), "utf8");
  const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map(([, id]) => id);
  const labels = [...html.matchAll(/<label class="marginfigure-toggle-label" for="([^"]+)">/g)].map(([, id]) => id);
  assert.equal(labels.length, 3);
  for (const id of labels) assert.ok(ids.includes(id), id);
});

test("Markdown tables and fences with blank lines render inside fullwidth (string test)", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post(
      "Before.\n\n{% fullwidth %}\n    | A | B |\n    |---|--:|\n    | *1* | 2 |\n{% endfullwidth %}\n\n" +
        '{% fullwidth "code" %}\n```text\nfirst\n\n\nlast\n```\n{% endfullwidth %}\n\nAfter.',
    ),
  });
  const fixture = await buildFixture(t, input);
  const html = prose(await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8"));
  assert.equal(
    html.trim(),
    "<p>Before.</p>\n" +
      '<div class="fullwidth">\n<table>\n<thead>\n<tr>\n<th>A</th>\n<th style="text-align:right">B</th>\n</tr>\n</thead>\n' +
      '<tbody>\n<tr>\n<td><em>1</em></td>\n<td style="text-align:right">2</td>\n</tr>\n</tbody>\n</table>\n</div>\n' +
      '<div class="fullwidth code">\n<pre class="shiki shiki-themes github-light github-dark" style="background-color:#fff;--shiki-dark-bg:#24292e;color:#24292e;--shiki-dark:#e1e4e8" tabindex="0"><code class="language-text">' +
      '<span class="line"><span>first</span></span>\n<span class="line"><span></span></span>\n' +
      '<span class="line"><span></span></span>\n<span class="line"><span>last</span></span></code></pre>\n</div>\n' +
      "<p>After.</p>",
  );
});

test("a figure without alt builds with a warning naming the page", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post('{% figure src="https://example.com/a.png", caption="No alt." %}'),
  });
  const warnings = [];
  t.mock.method(console, "warn", (...args) => warnings.push(args.join(" ")));
  const fixture = await buildFixture(t, input);
  t.mock.restoreAll();
  const html = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  assert.ok(html.includes('<img src="https://example.com/a.png" alt="" loading="lazy">'));
  assert.equal(warnings.filter((warning) => warning.includes("no alt text")).length, 1);
  assert.match(warnings.join("\n"), /figure shortcode in \.\/test\/tmp-input-[^/]+\/posts\/a\/index\.md: no alt text for "https:\/\/example\.com\/a\.png"; emitting alt=""/);
});

test("an invalid backdrop argument fails the build with the page path", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post('{% figure src="https://example.com/a.png", alt="A", backdrop="yes" %}'),
  });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(messages(error), /figure shortcode in \.\/test\/tmp-input-[^/]+\/posts\/a\/index\.md: backdrop must be a boolean, got "yes"/);
    return true;
  });
});

test("two id-less margin figures with the same src fail the build with the page and the id", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post(
      'One.{% marginfigure src="https://example.com/a.png", alt="A" %} Two.{% marginfigure src="https://example.com/a.png", alt="B" %}',
    ),
  });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(
      messages(error),
      /marginfigure shortcode in \.\/test\/tmp-input-[^/]+\/posts\/a\/index\.md: another marginfigure on this page has the same src, so both get the id "[0-9a-f]{8}"/,
    );
    return true;
  });
});

test("a co-located figure image is copied, and a missing one fails the build", async (t) => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
  const input = await fixtureInput(t, {
    "posts/a/index.md": post('{% figure src="./a.svg", alt="A" %}\n\nText.{% marginfigure src="./b.svg", alt="B" %}'),
    "posts/a/a.svg": svg,
    "posts/a/b.svg": svg,
  });
  const fixture = await buildFixture(t, input);
  assert.ok(fixture.files.includes("posts/a/a.svg") && fixture.files.includes("posts/a/b.svg"));

  const missing = await fixtureInput(t, { "posts/a/index.md": post('{% figure src="./missing.svg", alt="A" %}') });
  await assert.rejects(buildFixture(t, missing, { dryRun: true }), (error) => {
    assert.match(messages(error), /missing\.svg/);
    return true;
  });
});

test("figure and margin figure captions render literally", async (t) => {
  // Caption and credit are plain text. The tricky text comes from front
  // matter: every typographer replacement
  // (+- .. ?.... !!!! ???? ,, -- --- (c) (tm) (r)), smart quotes, Markdown
  // syntax, and every other ASCII punctuation character.
  const tricky =
    `Really???? a,,b +- x... ?.... !!!! a -- b a---b (c) (TM) (r) "q" 'q' it's ` +
    "`x` *y* _z_ **w** [l](u) ![i](u) ~~s~~ <b> &amp; & \\* # | = : $1$ % ; @ ^ / {} ~ end.";
  const yaml = tricky.replaceAll("'", "''");
  const input = await fixtureInput(t, {
    "posts/a/index.md":
      `---\ntitle: A\ndate: 2016-01-01\ntricky: '${yaml}'\n---\n\n` +
      '{% figure src="https://example.com/a.png", alt="A", caption=tricky, credit=tricky %}\n\n' +
      'Text.{% marginfigure src="https://example.com/b.png", alt="B", caption=tricky, credit=tricky %} After.\n\n' +
      '{% figure src="https://example.com/c.png", alt="C", caption="Really???? a,,b", credit="Really???? a,,b", fullwidth=true %}\n\n' +
      'Text.{% marginfigure src="https://example.com/d.png", alt="D", caption="Really???? a,,b", credit="Really???? a,,b" %} After.',
  });
  const fixture = await buildFixture(t, input);
  const html = prose(await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8"));
  // A figure is an HTML block: its text keeps the shortcode's escaping. In a
  // margin figure, markdown-it decodes the references and escapes &, <, >, and ".
  const block = escapeHtml(tricky);
  const inline = tricky.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  assert.ok(html.includes(`<figcaption class="margin-caption">${block}<span class="credit">, ${block}</span></figcaption>`), "figure");
  assert.ok(html.includes(`<span class="caption">${inline}<span class="credit">, ${inline}</span></span></span></span> After.</p>`), "marginfigure");
  assert.ok(html.includes('<figcaption class="below-caption">Really???? a,,b<span class="credit">, Really???? a,,b</span></figcaption>'));
  assert.ok(html.includes('<span class="caption">Really???? a,,b<span class="credit">, Really???? a,,b</span></span>'));
});

test("an unbalanced backtick or asterisk from a shortcode leaves later code spans and emphasis intact", async (t) => {
  // Each argument is followed by a code span and emphasis later in the same
  // paragraph; a raw backtick or asterisk in the output would pair with them.
  const cases = [
    ["caption", 'caption="a `b", src="https://example.com/x.png", alt="X"'],
    ["credit", 'credit="a `b", src="https://example.com/x.png", alt="X"'],
    ["alt", 'alt="a `b", src="https://example.com/x.png"'],
    ["src", 'src="https://example.com/a`b.png", alt="X"'],
    ["emphasis", 'caption="a *b", src="https://example.com/x.png", alt="X"'],
  ];
  const paragraphs = cases.map(([key, args], i) => `Text ${key}.{% marginfigure id="m${i}", ${args} %} and \`code ${i}\` and *em ${i}* here.`);
  paragraphs.push('Text note.{% sidenote "a`b" %}A note.{% endsidenote %} and `code n` here.');
  const input = await fixtureInput(t, { "posts/a/index.md": post(paragraphs.join("\n\n")) });
  const fixture = await buildFixture(t, input);
  const html = prose(await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8"));
  const rendered = [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(([, text]) => text);
  assert.equal(rendered.length, paragraphs.length);
  cases.forEach(([key], i) => {
    const p = rendered[i];
    assert.match(p, new RegExp(`</span></span> and <code>code ${i}</code> and <em>em ${i}</em> here\\.$`), key);
    assert.equal((p.match(/<span/g) ?? []).length, (p.match(/<\/span>/g) ?? []).length, `${key}: spans balanced`);
    assert.doesNotMatch(p, /&lt;\/?span|[“”]/, `${key}: no escaped tags or curled quotes`);
  });
  assert.ok(rendered[0].includes('<span class="caption">a `b</span>'));
  assert.ok(rendered[1].includes('<span class="caption"><span class="credit">a `b</span></span>'));
  // In attributes the backtick stays a character reference, which the
  // browser's HTML parser decodes.
  assert.ok(rendered[2].includes('alt="a &#96;b"'));
  assert.ok(rendered[3].includes('src="https://example.com/a&#96;b.png"'));
  assert.ok(rendered[4].includes('<span class="caption">a *b</span>'));
  const note = rendered.at(-1);
  assert.ok(note.includes('id="sidenote-a&#96;b"') && note.endsWith("</span></span> and <code>code n</code> here."));
});
