import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { codeToHtml } from "shiki";
import { COLOR_REPLACEMENTS, KNOWN_LANGUAGES, LANGUAGES, shiki, THEMES } from "../lib/shiki.js";
import { expandRanges, parseMeta, shikiMetaTransformer } from "../lib/shiki-meta-transformer.js";
import { build, buildFixture, fixtureInput } from "./helpers/build.js";
import { withoutColorSchemeScript } from "./helpers/scripts.js";

// Built with the style-guide fixtures in build mode.
let result;
let html;
let body;

const prose = (page) => /<div class="prose prose-lg max-w-none">([\s\S]*?)<\/div>\s*<\/main>/.exec(page)[1];

before(async () => {
  result = await build({ fixtures: true });
  html = await readFile(path.join(result.outputDir, "style-guide/posts/code/index.html"), "utf8");
  body = prose(html);
});

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

const PRE = '<pre class="shiki shiki-themes github-light github-dark" style="background-color:#fff;--shiki-dark-bg:#24292e;color:#24292e;--shiki-dark:#e1e4e8" tabindex="0"';

/** The `<pre>` blocks in `markup`, each with its attributes and lines. */
function blocks(markup) {
  return [...markup.matchAll(/<pre([^>]*)><code([^>]*)>([\s\S]*?)<\/code><\/pre>/g)].map(([, pre, code, inner]) => ({
    pre,
    code,
    lines: inner.split("\n"),
    // The class of each line, for example "line highlighted".
    classes: [...inner.matchAll(/<span class="(line[^"]*)">/g)].map(([, name]) => name),
    text: inner.replace(/<[^>]+>/g, "").replaceAll("&#x3C;", "<").replaceAll("&#x26;", "&"),
  }));
}

/** The 1-based numbers of the highlighted lines. */
const highlighted = (block) => block.classes.flatMap((name, i) => (name === "line highlighted" ? [i + 1] : []));

/** Highlights `code` with the meta transformer and the meta string `raw`. */
const highlight = (code, raw, lang = "go") =>
  codeToHtml(code, {
    lang,
    themes: THEMES,
    defaultColor: "light",
    colorReplacements: COLOR_REPLACEMENTS,
    meta: { __raw: raw },
    transformers: [shikiMetaTransformer()],
  });

const post = (text) => `---\ntitle: A\ndate: 2016-01-01\n---\n\n${text}\n`;
const NINE_LINES = Array.from({ length: 9 }, (_, i) => `x${i + 1} := ${i + 1}`).join("\n");

test("parseMeta reads booleans, arrays, and strings from the braces", () => {
  assert.deepEqual(parseMeta('{wrap=true,lineno=true,hl_lines=["2-5","8"],linenostart=199}'), {
    wrap: true,
    lineno: true,
    hl_lines: ["2-5", "8"],
    linenostart: "199",
  });
  assert.deepEqual(parseMeta('{ lineno = false , title="a b" , hl_lines=[ 1 , "3-4" ] }'), {
    lineno: false,
    title: "a b",
    hl_lines: ["1", "3-4"],
  });
  // Text around the braces is ignored, and so are tokens without "=".
  assert.deepEqual(parseMeta('title {wrap=true,lineno} more'), { wrap: true });
});

test("parseMeta returns nothing for malformed or missing braces", () => {
  for (const meta of ["", "wrap=true", "{}", "{wrap=true", "wrap=true}", "{lineno}", "{,,}"]) {
    assert.deepEqual(parseMeta(meta), {}, meta);
  }
  // An empty array holds one empty entry, which expandRanges ignores.
  assert.deepEqual(parseMeta("{hl_lines=[]}"), { hl_lines: [""] });
  // An unclosed array swallows the rest of the braces, and loses its last
  // character; "wrap=tru" is then a malformed range.
  assert.deepEqual(parseMeta('{hl_lines=["2-3",wrap=true}'), { hl_lines: ["2-3", "wrap=tru"] });
});

test("expandRanges expands line numbers and inclusive ranges", () => {
  assert.deepEqual([...expandRanges(["2-5", "8"])], [2, 3, 4, 5, 8]);
  assert.deepEqual([...expandRanges(["3", "3-4", " 6 - 7 "])], [3, 4, 6, 7]);
  assert.deepEqual([...expandRanges(["202-205"])], [202, 203, 204, 205]);
  // A reversed range is empty.
  assert.deepEqual([...expandRanges(["5-2"])], []);
  assert.deepEqual([...expandRanges([])], []);
});

test("expandRanges ignores malformed entries instead of adding NaN", () => {
  const malformed = ["a", "2,3", "1.2.3", "a-b", "2-", "2-x", "x-3"];
  for (const range of malformed) assert.deepEqual([...expandRanges([range])], [], JSON.stringify(range));
  const lines = expandRanges([...malformed, "4"]);
  assert.deepEqual([...lines], [4]);
  assert.ok(![...lines].some(Number.isNaN));
});

test("expandRanges reads empty, open, and long ranges", () => {
  // Number("") is 0, so an empty entry adds line 0, and "-3" adds 0–3.
  assert.deepEqual([...expandRanges([""])], [0]);
  assert.deepEqual([...expandRanges(["-3"])], [0, 1, 2, 3]);
  // Only the first two parts of a range count.
  assert.deepEqual([...expandRanges(["2-5-7"])], [2, 3, 4, 5]);
  assert.deepEqual([...expandRanges(["+4", "1.5"])], [4, 1.5]);
});

test("the transformer sets data-lineno and counter-reset on <code> from linenostart", async () => {
  const [block] = blocks(await highlight("a\nb", "{lineno=true,linenostart=199}"));
  assert.match(block.pre, /\sdata-lineno=""/);
  assert.doesNotMatch(block.pre, /data-wrap/);
  assert.match(block.code, /style="counter-reset: line 198;"/);

  // Without linenostart, numbering starts at 1.
  const [fromOne] = blocks(await highlight("a", "{lineno=true}"));
  assert.match(fromOne.code, /style="counter-reset: line 0;"/);
});

test("the transformer sets data-wrap only for wrap=true", async () => {
  const [wrapped] = blocks(await highlight("a", "{wrap=true}"));
  assert.match(wrapped.pre, /\sdata-wrap=""/);
  assert.doesNotMatch(wrapped.pre, /data-lineno/);
  assert.doesNotMatch(wrapped.code, /style=/);
  const [unwrapped] = blocks(await highlight("a", "{wrap=false,lineno=false}"));
  assert.doesNotMatch(unwrapped.pre, /data-wrap|data-lineno/);
});

test("hl_lines are displayed line numbers, offset by linenostart", async () => {
  const offset = blocks(await highlight(NINE_LINES, '{lineno=true,hl_lines=["202-205"],linenostart=199}'))[0];
  assert.deepEqual(highlighted(offset), [4, 5, 6, 7]);
  // Without linenostart, they are source line numbers, and need no lineno.
  const plain = blocks(await highlight(NINE_LINES, '{hl_lines=["2-3","9"]}'))[0];
  assert.deepEqual(highlighted(plain), [2, 3, 9]);
  assert.doesNotMatch(plain.pre, /data-lineno/);
  // Malformed ranges are ignored; the valid ones still apply.
  const malformed = blocks(await highlight(NINE_LINES, '{hl_lines=["x","3-","y-2","5"]}'))[0];
  assert.deepEqual(highlighted(malformed), [5]);
});

test("without a meta string, the transformer changes nothing", async () => {
  for (const raw of [undefined, "", "title"]) {
    const [block] = blocks(await highlight("a\nb", raw));
    assert.equal(block.pre, PRE.slice("<pre".length), String(raw));
    assert.equal(block.code, "", String(raw));
    assert.deepEqual(block.classes, ["line", "line"], String(raw));
  }
});

test("the markdown-it plugin passes the meta string, falls back to text, and warns for unknown languages", async () => {
  const warnings = [];
  const plugin = await shiki({ warn: (message) => warnings.push(message) });
  // The part of markdown-it that the plugin uses: options.highlight, which
  // markdown-it calls with the code, the language, and the rest of the info
  // string (its meta string).
  const md = { options: {}, use: (fn) => fn(md) };
  plugin(md);

  const [go] = blocks(md.options.highlight("a := 1\nb := 2\n", "go", '{lineno=true,hl_lines=["2"]}'));
  assert.match(go.pre, /data-lineno=""/);
  assert.match(go.code, /class="language-go"/);
  assert.deepEqual(highlighted(go), [2]);
  // The trailing newline is trimmed: two lines, not three.
  assert.equal(go.lines.length, 2);

  const [unknown] = blocks(md.options.highlight("a <b> & c\n", "klingon", ""));
  assert.equal(unknown.text, "a <b> & c");
  assert.match(unknown.code, /class="language-text"/);
  assert.doesNotMatch(unknown.lines[0], /style="color/);
  assert.deepEqual(warnings, [
    `Code fence in unknown language "klingon": rendered as plain text. Known: ${KNOWN_LANGUAGES.join(", ")}.`,
  ]);

  // Plain text, no language, and preloaded aliases are known: no warning.
  for (const lang of ["text", "txt", "plaintext", "", "sh", "javascript", "go", "tsx", "nunjucks", "njk"]) {
    md.options.highlight("x\n", lang, "");
  }
  assert.equal(warnings.length, 1);
});

test("the common languages are preloaded", () => {
  for (const lang of ["js", "ts", "json", "go", "bash", "shell", "css", "html", "yaml", "md", "python", "rust", "sql"]) {
    assert.ok(LANGUAGES.includes(lang), lang);
  }
});

test("the added languages and the Nunjucks aliases are highlighted", async () => {
  const warnings = [];
  const plugin = await shiki({ warn: (message) => warnings.push(message) });
  const md = { options: {}, use: (fn) => fn(md) };
  plugin(md);
  const samples = {
    jsx: "const a = <b c={1} />;",
    tsx: "const a: number = <b />;",
    xml: '<a b="c"/>',
    dockerfile: "FROM node:22",
    nunjucks: "{% if a %}<p>{{ b }}</p>{% endif %}",
    njk: "{{ a | safe }}",
  };
  for (const [lang, code] of Object.entries(samples)) {
    const [block] = blocks(md.options.highlight(`${code}\n`, lang, ""));
    assert.match(block.code, new RegExp(`class="language-${lang}"`), lang);
    assert.ok(new Set(block.lines.join("").match(/color:#[0-9A-Fa-f]{6}/g)).size > 1, lang);
  }
  assert.deepEqual(warnings, []);
});

test("the fixture's plain block is highlighted, without line numbers, wrapping, or highlighted lines", () => {
  const [plain] = blocks(body);
  assert.ok(plain.pre.startsWith(PRE.slice("<pre".length)));
  assert.doesNotMatch(plain.pre, /data-lineno|data-wrap|has-highlighted/);
  assert.equal(plain.code, ' class="language-js"');
  assert.deepEqual(plain.classes, ["line", "line", "line", "line"]);
  // github-light token colors inline, github-dark's as --shiki-dark:
  // comment and keyword (replaced in both or one, lib/shiki.js), function name.
  assert.match(plain.lines[0], /<span style="color:#5e6670;--shiki-dark:#959da5">\/\/ Counts the words in a sentence\.<\/span>/);
  assert.match(
    plain.lines[1],
    /<span style="color:#c62d3d;--shiki-dark:#F97583">function<\/span><span style="color:#6F42C1;--shiki-dark:#B392F0"> countWords<\/span>/,
  );
});

test("the fixture's Go block numbers its lines from 199 and highlights displayed lines 202–205", () => {
  const go = blocks(body).find((block) => block.code.includes("language-go"));
  assert.match(go.pre, /data-lineno=""/);
  assert.equal(go.code, ' class="language-go" style="counter-reset: line 198;"');
  assert.deepEqual(highlighted(go), [4, 5, 6, 7]);
  assert.equal(go.text.split("\n")[3], "import (");
  assert.equal(go.text.split("\n")[6], ")");
  // Its source lines are unchanged, tabs included.
  assert.match(go.text, /^\/\/ Package main sorts books[\s\S]*\n\tsort\.Slice\(sorted, func\(i, j int\) bool \{\n/);
});

test("the fixture's Python block numbers from 1 and highlights single lines and a range", () => {
  const python = blocks(body).find((block) => block.code.includes("language-python"));
  assert.match(python.code, /style="counter-reset: line 0;"/);
  assert.deepEqual(highlighted(python), [1, 3, 4]);
});

test("the fixture's long lines scroll by default and wrap with wrap=true", () => {
  const [scrolls, wraps] = blocks(body).filter((block) => block.code.includes("language-bash"));
  assert.doesNotMatch(scrolls.pre, /data-wrap/);
  assert.match(wraps.pre, /data-wrap=""/);
  assert.equal(scrolls.text, wraps.text);
});

test("the fixture's [!code highlight] comment highlights its line and is removed", () => {
  const ts = blocks(body).find((block) => block.code.includes("language-ts"));
  assert.match(ts.pre, /class="shiki shiki-themes github-light github-dark has-highlighted"/);
  assert.deepEqual(highlighted(ts), [2]);
  assert.doesNotMatch(ts.text, /\[!code/);
  assert.equal(ts.text.split("\n")[1].trimEnd(), "  return Math.min(Math.max(value, min), max);");
});

test("the fixture's bare fence renders as plain text", () => {
  const plain = blocks(body).filter((block) => block.code === ' class="language-text"');
  assert.deepEqual(plain.map((block) => block.text), ["No language: plain text."]);
  for (const block of plain) {
    assert.ok(block.pre.startsWith(PRE.slice("<pre".length)));
    assert.doesNotMatch(block.lines.join(""), /<span style=/);
  }
});

test("inline code is not highlighted", () => {
  assert.match(body, /<p>Inline code such as <code>fmt\.Println\(&quot;hello&quot;\)<\/code> is set in red/);
});

test("the fixture page has no script but the color-scheme toggle's, and no ids from the highlighter", () => {
  assert.doesNotMatch(withoutColorSchemeScript(html), /<script/i);
  // Only headings have ids.
  assert.doesNotMatch(body, /<(?!h[2-6] )[^>]*\sid="/);
});

test("highlighting a build escapes HTML, keeps {% raw %} text, and leaves shortcodes intact", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post(
      [
        "Before `<b>` and `{{ 1 + 1 }}`.",
        "",
        '```html {hl_lines=["2"]}',
        "<p>a &amp; b</p>",
        '<script>alert("x")</script>',
        "```",
        "",
        "{% raw %}",
        "```js",
        "const t = `{{ title }}`; // {% tag %}",
        "```",
        "{% endraw %}",
        "",
        "```go",
        "x := {{ 1 + 1 }}",
        "```",
        "",
        '{% fullwidth "code" %}',
        "```go {lineno=true,linenostart=10}",
        "a := 1",
        "",
        "b := 2",
        "```",
        "{% endfullwidth %}",
        "",
        "A note.{% sidenote \"n\" %}With `code`.{% endsidenote %}",
      ].join("\n"),
    ),
  });
  const fixture = await buildFixture(t, input);
  const page = prose(await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8"));
  const [htmlBlock, raw, rendered, wide] = blocks(page);

  // Nunjucks renders inline code outside raw blocks before markdown-it.
  assert.match(page, /<p>Before <code>&lt;b&gt;<\/code> and <code>2<\/code>\.<\/p>/);
  // Code text is escaped: no element from the fence reaches the page.
  assert.equal(htmlBlock.text, '<p>a &amp; b</p>\n<script>alert("x")</script>');
  assert.doesNotMatch(page, /<script/);
  assert.deepEqual(highlighted(htmlBlock), [2]);
  // {% raw %} keeps the template syntax; without it, Nunjucks renders it first.
  assert.equal(raw.text, "const t = `{{ title }}`; // {% tag %}");
  assert.equal(rendered.text, "x := 2");
  // A fence with blank lines inside a full-width block keeps its options.
  assert.match(page, /<div class="fullwidth code">\n<pre[^>]* data-lineno=""><code class="language-go" style="counter-reset: line 9;">/);
  assert.equal(wide.text, "a := 1\n\nb := 2");
  // A shortcode after the fences still renders, with its inline code.
  assert.match(page, /<span class="sidenote" id="sidenote-n" role="note">With <code>code<\/code>\.<\/span>/);
});

test("an unknown language builds with a warning", async (t) => {
  const input = await fixtureInput(t, { "posts/a/index.md": post("```nosuchlang\nplain <text>\n```") });
  const warnings = [];
  t.mock.method(console, "warn", (...args) => warnings.push(args.join(" ")));
  const fixture = await buildFixture(t, input);
  const page = prose(await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8"));
  const [block] = blocks(page);
  assert.equal(block.code, ' class="language-text"');
  assert.equal(block.text, "plain <text>");
  assert.ok(block.pre.startsWith(PRE.slice("<pre".length)));
  assert.doesNotMatch(block.lines.join(""), /<span style=/);
  assert.deepEqual(
    warnings.filter((warning) => warning.includes("nosuchlang")),
    [`Code fence in unknown language "nosuchlang": rendered as plain text. Known: ${KNOWN_LANGUAGES.join(", ")}.`],
  );
});
