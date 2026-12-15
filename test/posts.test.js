import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { before, after, test } from "node:test";
import { format, formatDate } from "../lib/filters.js";
import postsData from "../src/posts/posts.11tydata.js";
import { build, buildFixture, fixtureInput, projectRoot } from "./helpers/build.js";
import { TITLE } from "./helpers/site.js";

const FIXTURES = path.join(projectRoot, "src/style-guide/posts");
const validatePost = postsData.eleventyDataSchema;

// Built with the style-guide fixtures in build mode.
let result;
const pages = {};

before(async () => {
  result = await build({ fixtures: true });
  for (const name of ["complete", "minimal"]) {
    pages[name] = await readFile(path.join(result.outputDir, `style-guide/posts/${name}/index.html`), "utf8");
  }
});

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

/** Returns the post header's markup. */
function postHeader(html) {
  const match = /<header class="post-header">[\s\S]*?<\/header>/.exec(html);
  assert.ok(match, "no post header");
  return match[0];
}

/** Returns the displayed tags, without their leading "#". */
function renderedTags(html) {
  return [...html.matchAll(/<span class="post-tag">#([^<]*)<\/span>/g)].map(([, tag]) => tag);
}

const post = (frontMatter) => `---\n${frontMatter}\n---\n\nBody.\n`;

test("the complete post renders the full header before the prose body", () => {
  assert.match(
    pages.complete,
    new RegExp(
      [
        '<main class="tufte-article">',
        '<header class="post-header">',
        "<h1>Style guide: a complete post</h1>",
        '<p class="post-subtitle">An italic subtitle under the title, [^<]+</p>',
        '<p class="post-meta">',
        '<time datetime="2016-02-20T00:00:00.000Z">February 20, 2016</time>',
        '<span class="meta-sep" aria-hidden="true">·</span>',
        '<a class="post-category" href="/archive/category/typography/">Typography</a>',
        '<span class="meta-sep" aria-hidden="true">·</span>',
        '<a class="post-category" href="/archive/category/data-and-design/">Data &amp; Design</a>',
        "</p>",
        '<p class="post-ai">',
        '<svg class="post-ai-glyph" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="[^"]+"></path></svg>',
        "<span>A disclosure line in the author&#39;s own words, [^<]+</span>",
        "</p>",
        '<div class="post-tags">',
        '<span class="post-tag">#tufte</span>',
        '<span class="post-tag">#layout</span>',
        "</div>",
        "</header>",
        '<div class="prose prose-lg max-w-none">',
      ].join("\\n"),
    ),
  );
});

test("a post's title and description fill the document head", () => {
  assert.match(pages.complete, new RegExp(`<title>Style guide: a complete post - ${TITLE}</title>`));
  assert.match(
    pages.complete,
    /<meta name="description" content="Fixture for the post header with every optional field set\.">/,
  );
});

test("a post without optional fields renders only the title and date", () => {
  assert.equal(
    postHeader(pages.minimal),
    [
      '<header class="post-header">',
      "<h1>Style guide: a post with only the required fields</h1>",
      '<p class="post-meta">',
      '<time datetime="2016-03-01T00:00:00.000Z">March 1, 2016</time>',
      "</p>",
      "</header>",
    ].join("\n"),
  );
  assert.doesNotMatch(pages.minimal, /<meta name="description"/);
});

test("rendered tags are exactly the author's tags", () => {
  assert.deepEqual(renderedTags(pages.complete), ["tufte", "layout"]);
  assert.deepEqual(renderedTags(pages.minimal), []);
});

test("drafts and the invalid fixture are not written in build mode", () => {
  assert.deepEqual(
    result.files.filter((file) => file.startsWith("style-guide/posts/")),
    [
      "style-guide/posts/code/index.html",
      "style-guide/posts/complete/index.html",
      "style-guide/posts/figures/chart.svg",
      "style-guide/posts/figures/index.html",
      "style-guide/posts/figures/scatter.svg",
      "style-guide/posts/figures/timeline.svg",
      "style-guide/posts/markdown/diagram.svg",
      "style-guide/posts/markdown/index.html",
      "style-guide/posts/math/index.html",
      "style-guide/posts/minimal/index.html",
      "style-guide/posts/notes/index.html",
      "style-guide/posts/quotations/index.html",
      "style-guide/posts/toc/index.html",
    ],
  );
});

test("drafts are rendered in serve mode", async () => {
  const served = await build({ fixtures: true, runMode: "serve" });
  try {
    const html = await readFile(path.join(served.outputDir, "style-guide/posts/draft/index.html"), "utf8");
    assert.match(html, /<h1>Style guide: a draft post<\/h1>/);
    assert.ok(!served.files.includes("style-guide/posts/invalid/index.html"));
  } finally {
    await rm(served.outputDir, { recursive: true, force: true });
  }
});

test("drafts stay out of every collection in serve mode", async (t) => {
  const input = await fixtureInput(t, {
    "posts/published/index.md": post("title: Published\ndate: 2016-02-20\ntags: [shared]"),
    "posts/unfinished/index.md": post("title: Unfinished\ndate: 2018-01-01\ndraft: true\ntags: [shared]"),
    "list.njk": [
      "all:{% for item in collections.all %} {{ item.url }}{% endfor %}",
      "shared:{% for item in collections.shared %} {{ item.url }}{% endfor %}",
      "posts:{% for item in collections.posts %} {{ item.url }}{% endfor %}",
      "",
    ].join("\n"),
  });
  const fixture = await buildFixture(t, input, { runMode: "serve" });

  // The draft is rendered, but no collection lists it.
  assert.ok(fixture.files.includes("posts/unfinished/index.html"), `files: ${fixture.files.join(", ")}`);
  const list = await readFile(path.join(fixture.outputDir, "list/index.html"), "utf8");
  const listed = Object.fromEntries(
    list.trim().split("\n").map((line) => {
      const [name, urls] = line.split(":");
      return [name, urls.trim().split(" ").sort()];
    }),
  );
  assert.deepEqual(listed, {
    all: ["/list/", "/posts/published/"],
    shared: ["/posts/published/"],
    posts: ["/posts/published/"],
  });
});

test("posts/<slug>/index.md renders at /posts/<slug>/ and the collection lists published posts, newest first", async (t) => {
  const input = await fixtureInput(t, {
    "posts/older/index.md": post("title: Older\ndate: 2016-02-20\ntags: [alpha, beta]"),
    "posts/newer/index.md": post("title: Newer\ndate: 2017-01-01"),
    "posts/unfinished/index.md": post("title: Unfinished\ndate: 2018-01-01\ndraft: true"),
    "list.njk":
      "{% for post in collections.posts %}{{ post.url }} {{ post.data.tags | join(',') }}\n{% endfor %}",
  });
  const fixture = await buildFixture(t, input);

  assert.deepEqual(
    fixture.files.filter((file) => file.endsWith(".html")),
    ["list/index.html", "posts/newer/index.html", "posts/older/index.html"],
  );
  const list = await readFile(path.join(fixture.outputDir, "list/index.html"), "utf8");
  assert.equal(list, "/posts/newer/ \n/posts/older/ alpha,beta\n");
  const older = await readFile(path.join(fixture.outputDir, "posts/older/index.html"), "utf8");
  assert.deepEqual(renderedTags(older), ["alpha", "beta"]);
});

test("the invalid fixture fails the build with an error naming the file", async (t) => {
  const input = await fixtureInput(t, {
    "posts/invalid/index.md": await readFile(path.join(FIXTURES, "invalid/index.md"), "utf8"),
  });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(error.message, /posts\/invalid\/index\.md/);
    assert.match(error.originalError.message, /^Invalid post front matter in \S*posts\/invalid\/index\.md: "title" is missing\.$/);
    return true;
  });
});

test("a post without a date fails the build with an error naming the file", async (t) => {
  const complete = await readFile(path.join(FIXTURES, "complete/index.md"), "utf8");
  const undated = complete.replace(/^date: .*\n/m, "");
  assert.notEqual(undated, complete);
  const input = await fixtureInput(t, { "posts/undated/index.md": undated });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(error.message, /posts\/undated\/index\.md/);
    assert.match(error.originalError.message, /posts\/undated\/index\.md: "date" is missing/);
    return true;
  });
});

test("a post dated 2016-02-20 displays February 20 in every time zone", async (t) => {
  const originalTz = process.env.TZ;
  t.after(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });
  const complete = await readFile(path.join(FIXTURES, "complete/index.md"), "utf8");
  const input = await fixtureInput(t, { "posts/dated/index.md": complete });

  for (const [tz, localDay] of [
    ["America/Los_Angeles", 19],
    ["Asia/Tokyo", 20],
  ]) {
    process.env.TZ = tz;
    // The time zone is in effect: UTC midnight falls on this local day.
    assert.equal(new Date("2016-02-20T00:00:00Z").getDate(), localDay, tz);
    const fixture = await build({ input });
    try {
      const html = await readFile(path.join(fixture.outputDir, "posts/dated/index.html"), "utf8");
      assert.match(html, /<time datetime="2016-02-20T00:00:00\.000Z">February 20, 2016<\/time>/, tz);
    } finally {
      await rm(fixture.outputDir, { recursive: true, force: true });
    }
  }
});

test("validatePost accepts complete and minimal posts and allows unknown keys", () => {
  const page = { inputPath: "./src/posts/ok/index.md" };
  const date = new Date("2016-02-20T00:00:00Z");
  validatePost({ page, title: "T", date });
  validatePost({
    page,
    title: "T",
    date,
    subtitle: "S",
    description: "D",
    image: "cover.png",
    ai: "A",
    categories: ["C"],
    tags: [],
    toc: true,
    math: false,
    draft: false,
    wide: true,
    series: "an unknown key",
  });
});

test("validatePost names the file and lists every problem", () => {
  const page = { inputPath: "./src/posts/bad/index.md" };
  const cases = [
    [{ date: new Date() }, /"title" is missing/],
    [{ title: " ", date: new Date() }, /"title" is not a non-empty string/],
    [{ title: 1, date: new Date() }, /"title" is not a non-empty string/],
    [{ title: "T" }, /"date" is missing; write it unquoted, as YYYY-MM-DD/],
    [{ title: "T", date: "2016-02-20" }, /"date" is not a date/],
    [{ title: "T", date: new Date("nope") }, /"date" is not a date/],
    [{ title: "T", date: new Date(), categories: "C" }, /"categories" must be a list of non-empty strings/],
    [{ title: "T", date: new Date(), tags: ["a", 2] }, /"tags" must be a list of non-empty strings/],
    [{ title: "T", date: new Date(), tags: [""] }, /"tags" must be a list of non-empty strings/],
    [{ title: "T", date: new Date(), draft: "yes" }, /"draft" must be true or false/],
    [{ title: "T", date: new Date(), subtitle: 3 }, /"subtitle" must be a string/],
    [{ title: "T", date: new Date(), image: ["a.png"] }, /"image" must be a string/],
  ];
  for (const [data, message] of cases) {
    assert.throws(() => validatePost({ page, ...data }), message);
    assert.throws(() => validatePost({ page, ...data }), /^Error: Invalid post front matter in \.\/src\/posts\/bad\/index\.md: /);
  }
  assert.throws(
    () => validatePost({ page }),
    { message: 'Invalid post front matter in ./src/posts/bad/index.md: "title" is missing; "date" is missing; write it unquoted, as YYYY-MM-DD.' },
  );
});

test("the date filter formats short, long, and MM/DD styles in UTC", () => {
  const date = new Date("2016-02-20T00:00:00Z");
  assert.equal(formatDate(date, "short", "en-US"), "Feb 20, 2016");
  assert.equal(formatDate(date, "long", "en-US"), "February 20, 2016");
  assert.equal(formatDate(date, "MM/DD", "en-US"), "02/20");
  // The last instant of a UTC day stays on that day.
  assert.equal(formatDate(new Date("2016-02-20T23:59:59Z"), "long", "en-US"), "February 20, 2016");
  assert.throws(() => formatDate(date, "medium", "en-US"), /unknown style "medium"/);
  assert.throws(() => formatDate("2016-02-20", "long", "en-US"), /expected a valid Date/);
  assert.throws(() => formatDate(new Date("nope"), "long", "en-US"), /expected a valid Date/);
});

test("the format filter replaces {count} and {category} placeholders", () => {
  assert.equal(format("{count} posts", { count: 3 }), "3 posts");
  assert.equal(format("{count} posts in “{category}”", { count: 0, category: "Design" }), "0 posts in “Design”");
  assert.equal(format("{count} of {count}", { count: 2 }), "2 of 2");
  // A placeholder without a value stays unchanged.
  assert.equal(format("{count} posts in “{category}”", { count: 1 }), "1 posts in “{category}”");
  assert.equal(format("No placeholders"), "No placeholders");
});
