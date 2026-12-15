import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import Eleventy from "@11ty/eleventy";
import { escapeHtml } from "../lib/escape.js";
import shortcodes, { createIdRegistry, noteShortcodes } from "../lib/shortcodes.js";
import { build, buildFixture, fixtureInput, projectRoot } from "./helpers/build.js";

// Built with the style-guide fixtures in build mode.
let result;
let body;

before(async () => {
  result = await build({ fixtures: true });
  const html = await readFile(path.join(result.outputDir, "style-guide/posts/notes/index.html"), "utf8");
  const match = /<div class="prose prose-lg max-w-none">([\s\S]*?)<\/div>\s*<\/main>/.exec(html);
  assert.ok(match, "no prose body");
  body = match[1];
});

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

// Shortcode context as Eleventy passes it as `this`.
const context = { page: { inputPath: "./src/posts/a/index.md", url: "/posts/a/" } };

/** Shortcodes with a new ID registry, as at the start of a build. */
const fresh = () => noteShortcodes(createIdRegistry());
// One note on the page `context`; each call starts a new registry.
const sidenote = (...args) => fresh().sidenote.call(context, ...args);
const marginnote = (...args) => fresh().marginnote.call(context, ...args);

const post = (text) => `---\ntitle: A\ndate: 2016-01-01\n---\n\n${text}\n`;

/** Collects the messages of an error and the errors it wraps. */
function messages(error) {
  const found = [];
  for (let current = error; current; current = current.originalError ?? current.cause) {
    found.push(current.message);
  }
  return found.join("\n");
}

test("escapeHtml escapes &, <, >, both quotes, the backtick, and the dollar sign, and stringifies its argument", () => {
  assert.equal(escapeHtml(`a & b < c > d "e" 'f'`), "a &amp; b &lt; c &gt; d &quot;e&quot; &#39;f&#39;");
  assert.equal(escapeHtml("&amp;"), "&amp;amp;");
  // The backtick, which markdown-it pairs across inline HTML tags.
  assert.equal(escapeHtml("a`b"), "a&#96;b");
  // The dollar sign, which the math plugin pairs across inline HTML tags.
  assert.equal(escapeHtml("a$b"), "a&#36;b");
  assert.equal(escapeHtml(42), "42");
});

test("sidenote is one line of markup", () => {
  assert.equal(
    sidenote("A *note*.", "why"),
    '<span class="sidenote-wrapper">' +
      '<label class="sidenote-number" for="sn-why" aria-describedby="sidenote-why"></label>' +
      '<input type="checkbox" id="sn-why" class="sidenote-toggle">' +
      '<span class="sidenote" id="sidenote-why" role="note">A *note*.</span>' +
      "</span>",
  );
});

test("marginnote is one line of markup with a + label", () => {
  assert.equal(
    marginnote("A note.", "aside"),
    '<span class="marginnote-wrapper">' +
      '<label class="marginnote-toggle-label" for="mn-aside" aria-describedby="marginnote-aside">+</label>' +
      '<input type="checkbox" id="mn-aside" class="marginnote-toggle">' +
      '<span class="marginnote" id="marginnote-aside" role="note">A note.</span>' +
      "</span>",
  );
});

test("note content is trimmed, joined into one line, and passed through unescaped", () => {
  for (const shortcode of [sidenote, marginnote]) {
    const html = shortcode("\n\n  First line with <b>HTML</b> & *Markdown*  \n\t- second line\r\n1. third.  \n\n", "x");
    assert.doesNotMatch(html, /[\r\n]/);
    assert.match(html, /role="note">First line with <b>HTML<\/b> & \*Markdown\* - second line 1\. third\.<\/span><\/span>$/);
  }
});

test("the id is escaped in every attribute", () => {
  const id = `a"b<c>&d'e`;
  const safe = "a&quot;b&lt;c&gt;&amp;d&#39;e";
  const html = sidenote("Note.", id);
  assert.ok(!html.includes(id));
  assert.equal(html.split(`"sn-${safe}"`).length - 1, 2, "for and id");
  assert.equal(html.split(`"sidenote-${safe}"`).length - 1, 2, "aria-describedby and id");
  assert.ok(marginnote("Note.", id).includes(`id="marginnote-${safe}"`));
});

test("a backtick in a note id is encoded in every attribute", () => {
  const html = sidenote("Note.", "a`b");
  assert.ok(!html.includes("`"));
  assert.equal(html.split("a&#96;b").length - 1, 4, "for, aria-describedby, and both ids");
  assert.ok(marginnote("Note.", "a`b").includes('id="marginnote-a&#96;b"'));
});

test("a numeric id is accepted as a string", () => {
  assert.match(sidenote("Note.", 3), /id="sidenote-3"/);
});

test("without an id, the id is a short deterministic hash of the trimmed content", () => {
  const ids = (html) => [...html.matchAll(/(?:id|for|aria-describedby)="([^"]*)"/g)].map(([, value]) => value);

  const first = sidenote("Same text.");
  assert.match(first, /for="sn-[0-9a-f]{8}"/);
  const [hash] = /[0-9a-f]{8}/.exec(ids(first)[0]);
  assert.deepEqual(ids(first), [`sn-${hash}`, `sidenote-${hash}`, `sn-${hash}`, `sidenote-${hash}`]);

  // Deterministic, independent of surrounding whitespace, and of the page.
  assert.equal(fresh().sidenote.call({ page: { inputPath: "./other.md", url: "/other/" } }, "  Same text.\n"), first);
  // Line breaks count as spaces.
  assert.equal(sidenote("Same\n  text."), sidenote("Same text."));
  // Null counts as omitted.
  assert.equal(sidenote("Same text.", null), first);
  // Different content, different id.
  assert.notEqual(sidenote("Other text."), first);
  // The prefixes keep a sidenote and a margin note with the same text apart.
  assert.ok(marginnote("Same text.").includes(`id="mn-${hash}"`));
});

test("a blank line inside a note fails with the shortcode and the page", () => {
  for (const [name, shortcode] of [["sidenote", sidenote], ["marginnote", marginnote]]) {
    for (const content of ["One.\n\nTwo.", "One.\n   \nTwo.", "One.\n\t\nTwo.", "One.\r\n\r\nTwo."]) {
      assert.throws(
        () => fresh()[name].call(context, content, "x"),
        new RegExp(`^Error: ${name} shortcode in \\./src/posts/a/index\\.md: the content contains a blank line`),
        JSON.stringify(content),
      );
    }
  }
});

test("keyword arguments, extra arguments, and invalid ids fail with the page", () => {
  const cases = [
    [["x", { id: "y", __keywords: true }], /keyword arguments are not supported/],
    [[{ id: "y", __keywords: true }], /keyword arguments are not supported/],
    [["x", "y"], /expected at most one argument \(the id\), got 2/],
    [[""], /the id must be a non-empty string without whitespace, got ""/],
    [["two words"], /the id must be a non-empty string without whitespace, got "two words"/],
    [[["x"]], /the id must be a non-empty string without whitespace, got \["x"\]/],
  ];
  for (const shortcode of [sidenote, marginnote]) {
    for (const [args, message] of cases) {
      assert.throws(() => shortcode("Note.", ...args), (error) => {
        assert.match(error.message, /^\w+ shortcode in \.\/src\/posts\/a\/index\.md: /);
        assert.match(error.message, message);
        return true;
      });
    }
  }
});

test("a duplicate id on one page fails with the shortcode, the page, and the id", () => {
  for (const name of ["sidenote", "marginnote"]) {
    const notes = fresh();
    notes[name].call(context, "Same text.");
    assert.throws(
      () => notes[name].call(context, " Same text.\n"),
      new RegExp(`^Error: ${name} shortcode in \\./src/posts/a/index\\.md: another ${name} on this page has the same text, so both get the id "[0-9a-f]{8}"; give one of them an explicit id`),
    );
    notes[name].call(context, "Note.", "x");
    assert.throws(
      () => notes[name].call(context, "Other note.", "x"),
      new RegExp(`^Error: ${name} shortcode in \\./src/posts/a/index\\.md: the id "x" is already used by another ${name} on this page`),
    );
  }
});

test("ids are unique per output page and kind, and the registry resets", () => {
  const registry = createIdRegistry();
  const notes = noteShortcodes(registry);
  notes.sidenote.call(context, "Same text.", "x");
  // A margin note may reuse a sidenote's id: their element ids differ.
  notes.marginnote.call(context, "Same text.", "x");
  // Another page, or another URL of a paginated template, is a separate page.
  notes.sidenote.call({ page: { inputPath: "./src/posts/b/index.md", url: "/posts/b/" } }, "Same text.", "x");
  notes.sidenote.call({ page: { ...context.page, url: "/posts/a/2/" } }, "Same text.", "x");
  assert.throws(() => notes.sidenote.call(context, "Same text.", "x"), /already used/);
  // After a reset (the next build), the page starts empty.
  registry.reset();
  notes.sidenote.call(context, "Same text.", "x");
});

test("the plugin registers both note shortcodes and resets the ids before each build", () => {
  const calls = [];
  const events = {};
  shortcodes({
    addShortcode: () => {},
    addPairedShortcode: (name, fn) => calls.push([name, fn]),
    on: (event, fn) => (events[event] = fn),
  });
  // The figure shortcodes are checked in test/figures.test.js.
  assert.deepEqual(calls.map(([name]) => name).slice(0, 2), ["sidenote", "marginnote"]);
  const [[, registeredSidenote]] = calls;
  registeredSidenote.call(context, "Note.", "x");
  assert.throws(() => registeredSidenote.call(context, "Note.", "x"), /already used/);
  events["eleventy.before"]();
  registeredSidenote.call(context, "Note.", "x");
});

test("inline notes stay inside their paragraph, and their Markdown is rendered", () => {
  // Every note on the fixture page sits inside a <p>.
  const paragraphs = [...body.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(([, text]) => text).join("\n");
  assert.equal(
    (paragraphs.match(/<span class="(?:sidenote|marginnote)-wrapper">/g) ?? []).length,
    (body.match(/<span class="(?:sidenote|marginnote)-wrapper">/g) ?? []).length,
  );
  assert.ok(
    body.includes(
      '<p>A sidenote follows this clause,<span class="sidenote-wrapper"><label class="sidenote-number" for="sn-inline" ' +
        'aria-describedby="sidenote-inline"></label><input type="checkbox" id="sn-inline" class="sidenote-toggle">' +
        '<span class="sidenote" id="sidenote-inline" role="note">A numbered note that floats into the margin column on wide ' +
        "screens.</span></span> and a margin\nnote follows this one.",
    ),
  );
  assert.ok(
    body.includes(
      '<span class="sidenote" id="sidenote-markdown" role="note">This note has <em>emphasis</em>, a ' +
        '<a href="/">link to the home page</a>, and <code>inline code</code>.</span></span>',
    ),
  );
});

test("a margin note on its own line is wrapped in its own paragraph", () => {
  assert.match(
    body,
    /<\/p>\n<p><span class="marginnote-wrapper"><label class="marginnote-toggle-label" for="mn-own-line" [^\n]* between two paragraphs\.<\/span><\/span><\/p>\n<p>A paragraph after/,
  );
});

test("the fixture's sidenotes are numbered in document order, one label each", () => {
  // The numbers are CSS counters (test/css.test.js); here the labels appear
  // once per sidenote, in order, all inside the page's single <main>.
  const labels = [...body.matchAll(/<label class="sidenote-number" for="sn-([^"]+)"/g)].map(([, id]) => id);
  assert.deepEqual(labels.slice(0, 4), ["inline", "markdown", "first", "second"]);
  assert.equal(labels.length, 5);
  assert.match(labels[4], /^[0-9a-f]{8}$/);
});

test("no page in the fixture build has duplicate ids, and every note label points to its toggle and note", async () => {
  const pages = result.files.filter((file) => file.endsWith(".html"));
  assert.ok(pages.includes("style-guide/posts/notes/index.html"));
  for (const file of pages) {
    const html = await readFile(path.join(result.outputDir, file), "utf8");
    const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map(([, id]) => id);
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
    assert.deepEqual(duplicates, [], `${file} has duplicate ids`);
    assert.equal((html.match(/<main\b/g) ?? []).length, 1, `${file} has one <main>`);
    for (const [, forId, describedBy] of html.matchAll(/<label class="(?:sidenote-number|marginnote-toggle-label)" for="([^"]+)" aria-describedby="([^"]+)">/g)) {
      assert.ok(ids.includes(forId), `${file}: no element with id ${forId}`);
      assert.ok(ids.includes(describedBy), `${file}: no element with id ${describedBy}`);
    }
  }
});

test("a blank line inside a note fails the build with the page path", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md":
      "---\ntitle: A\ndate: 2016-01-01\n---\n\nText.{% sidenote \"x\" %}First paragraph.\n\nSecond paragraph.{% endsidenote %}\n",
  });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(
      messages(error),
      /sidenote shortcode in \.\/test\/tmp-input-[^/]+\/posts\/a\/index\.md: the content contains a blank line/,
    );
    return true;
  });
});

test("an unknown keyword argument fails the build with the page path", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md":
      '---\ntitle: A\ndate: 2016-01-01\n---\n\nText.{% marginnote id="x" %}Note.{% endmarginnote %}\n',
  });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(
      messages(error),
      /marginnote shortcode in \.\/test\/tmp-input-[^/]+\/posts\/a\/index\.md: keyword arguments are not supported/,
    );
    return true;
  });
});

test("continuation lines that look like Markdown blocks stay inside the note", async (t) => {
  const lines = ["- a list item", "# a heading", "1. an ordered item", "> a quote"];
  const input = await fixtureInput(t, {
    "posts/a/index.md": post(
      lines.map((line, i) => `Text ${i}.{% sidenote "n${i}" %}First line\n${line}{% endsidenote %} after.`).join("\n\n"),
    ),
  });
  const fixture = await buildFixture(t, input);
  const html = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  const prose = /<div class="prose prose-lg max-w-none">([\s\S]*?)<\/div>\s*<\/main>/.exec(html)[1];
  assert.doesNotMatch(prose, /<(ul|ol|li|h1|blockquote)\b/);
  lines.forEach((line, i) => {
    const text = line.replace(">", "&gt;");
    assert.ok(
      prose.includes(`<span class="sidenote" id="sidenote-n${i}" role="note">First line ${text}</span></span> after.</p>`),
      line,
    );
  });
});

test("two id-less notes with the same text fail the build with the page and the id", async (t) => {
  const input = await fixtureInput(t, {
    "posts/a/index.md": post("One.{% marginnote %}Same text.{% endmarginnote %} Two.{% marginnote %}Same\ntext.{% endmarginnote %}"),
  });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(
      messages(error),
      /marginnote shortcode in \.\/test\/tmp-input-[^/]+\/posts\/a\/index\.md: another marginnote on this page has the same text, so both get the id "[0-9a-f]{8}"/,
    );
    return true;
  });
});

test("each page of a paginated template may use the same note ids", async (t) => {
  const input = await fixtureInput(t, {
    "paged.md":
      '---\npagination: { data: items, size: 1 }\nitems: [1, 2]\npermalink: "paged/{{ pagination.pageNumber }}/"\n---\n\n' +
      'Item.{% sidenote "x" %}A note.{% endsidenote %}{% marginnote %}Same text.{% endmarginnote %}\n',
  });
  const fixture = await buildFixture(t, input);
  for (const file of ["paged/0/index.html", "paged/1/index.html"]) {
    const html = await readFile(path.join(fixture.outputDir, file), "utf8");
    assert.match(html, /id="sidenote-x"/, file);
  }
});

test("the fixtures build in serve mode", async (t) => {
  // `npm start` renders the style-guide pages, including the notes fixture.
  const fixture = await build({ fixtures: true, runMode: "serve" });
  t.after(() => rm(fixture.outputDir, { recursive: true, force: true }));
  assert.ok(fixture.files.includes("style-guide/posts/notes/index.html"));
});

test("rebuilding with the same Eleventy instance does not report duplicate ids", async (t) => {
  // As under `npm start`, where every change rebuilds with one instance.
  const input = await fixtureInput(t, {
    "posts/a/index.md": post('One.{% sidenote "x" %}A note.{% endsidenote %} Two.{% marginnote %}Another note.{% endmarginnote %}'),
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
  const html = await readFile(path.join(outputDir, "posts/a/index.html"), "utf8");
  assert.match(html, /id="sidenote-x"/);
});

test("inside a > blockquote, a note's continuation lines must omit the > marker", async (t) => {
  // The shortcode joins lines before markdown-it strips the markers, so a
  // marker on a continuation line stays as text.
  const input = await fixtureInput(t, {
    "posts/a/index.md": post(
      '> Marked.{% sidenote "m" %}line one\n> line two{% endsidenote %} after.\n\n' +
        '> Lazy.{% sidenote "l" %}line one\nline two{% endsidenote %} after.',
    ),
  });
  const fixture = await buildFixture(t, input);
  const html = await readFile(path.join(fixture.outputDir, "posts/a/index.html"), "utf8");
  assert.ok(html.includes('<span class="sidenote" id="sidenote-m" role="note">line one &gt; line two</span></span> after.'));
  assert.ok(html.includes('<span class="sidenote" id="sidenote-l" role="note">line one line two</span></span> after.'));
  assert.equal((html.match(/<blockquote>/g) ?? []).length, 2);
});
