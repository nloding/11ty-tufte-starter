import assert from "node:assert/strict";
import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import katex from "katex";
import MarkdownIt from "markdown-it";
import postcss from "postcss";
import { katexOptions, math } from "../lib/markdown.js";
import { build, buildFixture, fixtureInput, projectRoot } from "./helpers/build.js";
import { withoutColorSchemeScript } from "./helpers/scripts.js";

// The installed `katex` package, as `lib/markdown.js` resolves it.
const KATEX_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.resolve("katex"))), "..");
const KATEX_CSS = '<link rel="stylesheet" href="/assets/katex/katex.min.css">';

// Built with the style-guide fixtures in build mode.
let result;
let html;
let body;

before(async () => {
  result = await build({ fixtures: true });
  html = await readFile(path.join(result.outputDir, "style-guide/posts/math/index.html"), "utf8");
  const match = /<div class="prose prose-lg max-w-none">([\s\S]*?)<\/div>\s*<\/main>/.exec(html);
  assert.ok(match, "no prose body");
  body = match[1];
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

/** The TeX sources of the KaTeX formulas in `markup`, in order. */
function formulas(markup) {
  return [...markup.matchAll(/<annotation encoding="application\/x-tex">([\s\S]*?)<\/annotation>/g)].map(
    ([, tex]) => tex,
  );
}

const post = (text) => `---\ntitle: A\ndate: 2016-01-01\nmath: true\n---\n\n${text}\n`;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>\n';

/** Collects the messages of an error and the errors it wraps. */
function messages(error) {
  const found = [];
  for (let current = error; current; current = current.originalError ?? current.cause) {
    found.push(current.message);
  }
  return found.join("\n");
}

/** markdown-it with the project's math plugin and options. */
function renderer() {
  return new MarkdownIt({ html: true, typographer: true }).use(math);
}

test("the math plugin renders with the installed katex and shows errors instead of throwing", () => {
  assert.equal(katexOptions.katex, katex);
  assert.equal(katexOptions.throwOnError, false);
});

test("inline and display math render to KaTeX HTML at build time, with no script", () => {
  const text = section("Inline and display math");
  assert.deepEqual(formulas(text), [
    "ax^2 + bx + c = 0",
    "\\alpha",
    "\\beta",
    "\\gamma",
    "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\n",
    "e^{i\\pi} + 1 = 0",
  ]);
  // KaTeX's HTML (with its MathML for assistive technology); no `$` is left.
  assert.match(text, /<span class="katex"><span class="katex-mathml"><math xmlns="http:\/\/www\.w3\.org\/1998\/Math\/MathML">/);
  assert.match(text, /<span class="katex-html" aria-hidden="true">/);
  assert.doesNotMatch(text, /\$/);
  // `$$` on its own lines is a display block.
  assert.match(text, /<p class="katex-block"><span class="katex-display"><span class="katex">[\s\S]*?\\frac\{-b/);
  assert.doesNotMatch(withoutColorSchemeScript(html), /<script/i);
});

test("$$…$$ within a line renders inline, not as a nested display block", () => {
  const paragraph = /<p>Display math is centred[\s\S]*?<\/p>/.exec(section("Inline and display math"))[0];
  assert.match(paragraph, /inline, as in <span class="katex">/);
  assert.match(paragraph, /, the identity that closes this sentence\.<\/p>$/);
  assert.doesNotMatch(paragraph, /katex-display|katex-block/);

  const md = renderer();
  assert.match(md.render("A $$x$$ b."), /^<p>A <span class="katex">[\s\S]*<\/span> b\.<\/p>\n$/);
  assert.match(md.render("$$\nx\n$$"), /^<p class="katex-block"><span class="katex-display">/);
});

test("a line starting with $$…$$ and more text is a paragraph with inline math, not a display block", () => {
  const md = renderer();
  // In the middle of a paragraph: the plugin alone scanned on for a closing
  // $$ and turned the heading and everything after it into one formula.
  const middle = md.render("Euler wrote the identity\n$$e^{i\\pi}+1=0$$ in 1748.\n\n## Later section\n\nMore prose.");
  assert.match(middle, /^<p>Euler wrote the identity\n<span class="katex">[\s\S]*<\/span> in 1748\.<\/p>\n<h2>Later section<\/h2>\n<p>More prose\.<\/p>\n$/);
  assert.deepEqual(formulas(middle), ["e^{i\\pi}+1=0"]);
  assert.doesNotMatch(middle, /katex-display|katex-block|katex-error/);
  // At the start of a paragraph.
  const first = md.render("$$x$$ and more.\n\nNext.");
  assert.match(first, /^<p><span class="katex">[\s\S]*<\/span> and more\.<\/p>\n<p>Next\.<\/p>\n$/);
  assert.doesNotMatch(first, /katex-display|katex-block/);
});

test("a line that is only $$…$$ is a display block, also with trailing whitespace", () => {
  const md = renderer();
  for (const source of ["$$x$$\n\nNext.", "$$x$$   \n\nNext.", "$$ x $$\n\nNext."]) {
    const output = md.render(source);
    assert.match(output, /^<p class="katex-block"><span class="katex-display">[\s\S]*<\/p>\n<p>Next\.<\/p>\n$/, JSON.stringify(source));
    assert.deepEqual(formulas(output), ["x"], JSON.stringify(source));
  }
  // Multi-line display math, also inside a Markdown quotation.
  assert.match(md.render("Text\n$$\nx\n$$\nAfter."), /^<p>Text<\/p>\n<p class="katex-block">[\s\S]*<\/p>\n<p>After\.<\/p>\n$/);
  assert.match(md.render("> $$\n> y\n> $$\n\nNext."), /^<blockquote>\n<p class="katex-block">[\s\S]*<\/p>\n<\/blockquote>\n<p>Next\.<\/p>\n$/);
});

test("display math with text after its closing $$, or without one, throws instead of losing text", () => {
  const md = renderer();
  assert.throws(
    () => md.render("$$\nx\n$$ trailing text\n\nKept?", { page: { inputPath: "./a.md" } }),
    { message: 'Display math in ./a.md closes on "$$ trailing text": the text after $$ would be dropped. Put it on its own line.' },
  );
  assert.throws(() => md.render("$$\nx\n\nNo closing line."), {
    message: 'Display math in a Markdown page opened by "$$" has no closing $$.',
  });
  assert.throws(() => md.render("> $$\n> x\n\nOutside."), { message: /has no closing \$\$/ });
});

test("display math with text after its closing $$ fails the build with the page path", async (t) => {
  const input = await fixtureInput(t, { "posts/a/index.md": post("$$\nx\n$$ trailing text\n\nKept?") });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(
      messages(error),
      /Display math in \.\/test\/tmp-input-[^/]+\/posts\/a\/index\.md closes on "\$\$ trailing text"/,
    );
    return true;
  });
});

test("a $ in an inline shortcode's attribute does not close math opened earlier in the paragraph", async (t) => {
  // Each paragraph opens with a price, then a shortcode with `$` in an
  // attribute; an unencoded `$` would close math from the price onwards.
  const input = await fixtureInput(t, {
    "posts/a/a.svg": SVG,
    "posts/a/index.md": post(
      [
        'The lamp cost $5.{% marginfigure src="./a.svg", alt="A $ sign" %} More text.',
        'The desk cost $9.{% marginfigure id="m2", src="./a.svg", alt="B", credit="C", creditUrl="https://example.com/?a=$x" %} More.',
        'The pen cost $2.{% sidenote "s$1" %}A note.{% endsidenote %} More.',
      ].join("\n\n"),
    ),
  });
  const fixture = await buildFixture(t, input);
  const page = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  const paragraphs = [...page.matchAll(/<p>(The (?:lamp|desk|pen) cost[\s\S]*?)<\/p>/g)].map(([, text]) => text);
  assert.equal(paragraphs.length, 3);
  for (const text of paragraphs) {
    assert.doesNotMatch(text, /katex|&lt;/, text);
    assert.match(text, /<\/span><\/span> More( text)?\.$/, text);
  }
  assert.ok(paragraphs[0].startsWith("The lamp cost $5.<span class=\"marginfigure-wrapper\">"));
  assert.ok(paragraphs[0].includes('alt="A &#36; sign"'));
  assert.ok(paragraphs[1].includes('href="https://example.com/?a=&#36;x"'));
  assert.ok(paragraphs[2].includes('id="sidenote-s&#36;1"'));
});

test("an aligned environment renders as display math", () => {
  const text = section("An aligned environment");
  assert.deepEqual(formulas(text), ["\\begin{aligned}\nf(x) &amp;= (x + 1)^2 \\\\\n     &amp;= x^2 + 2x + 1\n\\end{aligned}\n"]);
  assert.match(text, /^<p class="katex-block"><span class="katex-display">/);
  assert.match(text, /class="col-align-r"/);
});

test("math renders inside sidenotes and margin notes, also at the start of the note", () => {
  const text = section("Math in notes");
  assert.match(text, /<span class="sidenote" id="sidenote-math-start" role="note"><span class="katex">/);
  assert.match(text, /<span class="marginnote" id="marginnote-math-margin" role="note">The mean is <span class="katex">/);
  assert.match(text, /<span class="sidenote" id="sidenote-math-middle" role="note">In the middle of a note: <span class="katex">/);
  assert.deepEqual(formulas(text), [
    "E = mc^2",
    "\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i",
    "\\int_0^1 x\\,dx = \\tfrac{1}{2}",
  ]);
});

test("math renders inside blockquote shortcodes and Markdown quotations", () => {
  const epigraph = /<blockquote class="tufte-blockquote epigraph">[\s\S]*?<\/blockquote>/.exec(body)[0];
  assert.deepEqual(formulas(epigraph), ["C = 2\\pi r", "\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}"]);

  const text = section("Math in quotations");
  assert.deepEqual(formulas(text), ["A = \\pi r^2", "V = \\tfrac{4}{3}\\pi r^3\n", "\\sqrt{2} \\approx 1.414"]);
  assert.match(text, /<div class="quote-content">\n<p>The area of a circle is <span class="katex">/);
  assert.match(text, /<p class="katex-block"><span class="katex-display">[\s\S]*?<\/p>\n<\/div>\n<footer class="quote-footer">/);
  assert.match(text, /<blockquote>\n<p>A Markdown quotation renders math too: <span class="katex">/);
});

test("currency in tables and prose is not math", () => {
  const text = section("Currency is not math");
  assert.equal(formulas(text).length, 0);
  assert.doesNotMatch(text, /katex/);
  assert.match(text, /the lamp cost \$12 and\nthe desk \$1600\.<\/p>/);
  for (const price of ["$1600", "$12", "$1624"]) {
    assert.ok(text.includes(`<td style="text-align:right">${price}</td>`), price);
  }

  const md = renderer();
  assert.equal(md.render("It cost $5 and $10."), "<p>It cost $5 and $10.</p>\n");
  assert.equal(md.render("| A | B |\n|---|---|\n| $1600 | $12 |"), [
    "<table>", "<thead>", "<tr>", "<th>A</th>", "<th>B</th>", "</tr>", "</thead>",
    "<tbody>", "<tr>", "<td>$1600</td>", "<td>$12</td>", "</tr>", "</tbody>", "</table>", "",
  ].join("\n"));
  // An escaped dollar sign stays literal.
  assert.equal(md.render("\\$x\\$"), "<p>$x$</p>\n");
});

test("math after an inline HTML tag renders, which the plugin alone skips", () => {
  const md = renderer();
  for (const source of ['<span class="note">$x$ and $y$</span>', '<span class="note">Text $x$</span>', "<span>$x$</span>"]) {
    const output = md.render(source);
    assert.equal(formulas(output).length, source.match(/\$/g).length / 2, source);
    assert.doesNotMatch(output.replace(/<annotation[\s\S]*?<\/annotation>/g, ""), /\$/, source);
  }
});

test("a formula containing {{ renders when wrapped in raw", () => {
  const text = section("Nunjucks delimiters in a formula");
  assert.deepEqual(formulas(text), ["x^{{n}} = x^{n}", "a_{{i}}"]);
  assert.match(text, /Nunjucks would read <code>\{\{<\/code> as the start/);
});

test("invalid LaTeX shows KaTeX's visible error and never disappears", () => {
  const text = section("Invalid LaTeX");
  assert.ok(
    text.includes(
      '<span class="katex-error" title="ParseError: KaTeX parse error: Unexpected end of input in a macro argument, ' +
        "expected &#x27;}&#x27; at end of input: \\frac{1}{\" style=\"color:#cc0000\">\\frac{1}{</span>",
    ),
  );
  // An undefined command is rendered in KaTeX's error color within the formula.
  assert.deepEqual(formulas(text), ["\\notacommand{x} + 1"]);
  assert.match(text, /<span class="mord text" style="color:#cc0000;"><span class="mord" style="color:#cc0000;">\\notacommand<\/span><\/span>/);
});

test("only pages with math: true link the KaTeX stylesheet, before site.css", async () => {
  assert.ok(
    html.includes(`${KATEX_CSS}\n<link rel="stylesheet" href="/assets/css/site.css">`),
    "the math page links KaTeX's stylesheet, then site.css",
  );
  const pages = result.files.filter((file) => file.endsWith(".html"));
  assert.ok(pages.length > 10, `pages: ${pages.join(", ")}`);
  // The fixture's math page; the fixture build has no posts of the site.
  const mathPages = new Set(["style-guide/posts/math/index.html"]);
  for (const file of pages) {
    if (mathPages.has(file)) {
      const page = await readFile(path.join(result.outputDir, file), "utf8");
      assert.ok(page.includes(`${KATEX_CSS}\n<link rel="stylesheet" href="/assets/css/site.css">`), file);
      continue;
    }
    const page = await readFile(path.join(result.outputDir, file), "utf8");
    assert.doesNotMatch(page, /katex/i, file);
  }
});

test("the KaTeX stylesheet, fonts, and license are copied from the installed katex", async () => {
  // The package that renders is the package that is copied.
  const pkg = JSON.parse(await readFile(path.join(KATEX_ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, "katex");
  assert.equal(pkg.version, katex.version);
  assert.equal(path.relative(projectRoot, KATEX_ROOT), path.join("node_modules", "katex"));

  const fonts = (await readdir(path.join(KATEX_ROOT, "dist/fonts"))).sort();
  assert.equal(fonts.length, 60);
  const copied = [
    ["assets/katex/katex.min.css", "dist/katex.min.css"],
    ["assets/katex/LICENSE", "LICENSE"],
    ...fonts.map((font) => [`assets/katex/fonts/${font}`, `dist/fonts/${font}`]),
  ];
  assert.deepEqual(
    result.files.filter((file) => file.startsWith("assets/katex/")).sort(),
    [...copied.map(([built]) => built), "assets/katex/fonts/OFL.txt"].sort(),
  );
  for (const [built, source] of copied) {
    assert.deepEqual(
      await readFile(path.join(result.outputDir, built)),
      await readFile(path.join(KATEX_ROOT, source)),
      built,
    );
  }
  assert.deepEqual(
    await readFile(path.join(result.outputDir, "assets/katex/fonts/OFL.txt")),
    await readFile(path.join(projectRoot, "src/assets/katex/fonts/OFL.txt")),
  );
});

test("every font URL in the KaTeX stylesheet resolves to a copied file, and none is remote", async () => {
  const css = await readFile(path.join(result.outputDir, "assets/katex/katex.min.css"), "utf8");
  const urls = [];
  postcss.parse(css).walkDecls("src", (decl) => {
    for (const [, url] of decl.value.matchAll(/url\(([^)]+)\)/g)) urls.push(url.replace(/^["']|["']$/g, ""));
  });
  assert.equal(urls.length, 60);
  assert.equal(css.match(/url\(/g).length, 60, "url() outside @font-face src");
  for (const url of urls) {
    assert.match(url, /^fonts\/KaTeX_[\w-]+\.(woff2|woff|ttf)$/, url);
    assert.ok(result.files.includes(`assets/katex/${url}`), url);
  }
  // No CDN: the page and the stylesheet reference nothing remote but links.
  assert.doesNotMatch(css, /https?:|\/\//);
  assert.doesNotMatch(html, /(src|href)="(https?:)?\/\/[^"]*(cdn|jsdelivr|katex)/i);
});

test("the KaTeX OFL text names every font family as a Reserved Font Name", async () => {
  const ofl = await readFile(path.join(projectRoot, "src/assets/katex/fonts/OFL.txt"), "utf8");
  assert.match(ofl, /^Copyright \(c\) 2009-2010, Design Science, Inc\. \(<www\.mathjax\.org>\)\nCopyright \(c\) 2014-2018 Khan Academy \(<www\.khanacademy\.org>\),\n/);
  assert.match(ofl, /SIL OPEN FONT LICENSE Version 1\.1 - 26 February 2007/);
  const families = new Set((await readdir(path.join(KATEX_ROOT, "dist/fonts"))).map((font) => font.replace(/-.*/, "")));
  assert.equal(families.size, 12);
  const reserved = ofl.slice(0, ofl.indexOf("This Font Software")).replace(/\s+/g, " ");
  for (const family of families) assert.ok(reserved.includes(family), family);
});

test("the stylesheet keeps KaTeX at the text size, unlayered", async () => {
  const root = postcss.parse(await readFile(path.join(result.outputDir, "assets/css/site.css"), "utf8"));
  const layers = root.nodes.filter((node) => node.type === "atrule" && node.name === "layer");
  const rule = root.nodes.find((node) => node.type === "rule" && node.selector === ".katex");
  assert.ok(rule, "no top-level .katex rule");
  assert.ok(root.index(rule) > root.index(layers.at(-1)), ".katex precedes the Tailwind layers");
  assert.deepEqual(
    rule.nodes.map((decl) => [decl.prop, decl.value, decl.important]),
    [["font-size", "1em", true]],
  );
});
