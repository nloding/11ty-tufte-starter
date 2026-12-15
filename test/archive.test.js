import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { categories } from "../lib/collections.js";
import { format, groupByYear, head, plural } from "../lib/filters.js";
import { buildFixture, fixtureInput, projectRoot, userFilesFixture } from "./helpers/build.js";
import { brokenLinks } from "./helpers/links.js";
import { withoutColorSchemeScript } from "./helpers/scripts.js";
import { TITLE } from "./helpers/site.js";

// --- Unit tests -------------------------------------------------------------

test("head returns the first items, or all of them for 0", () => {
  const items = [1, 2, 3];
  assert.deepEqual(head(items, 2), [1, 2]);
  assert.deepEqual(head(items, 3), [1, 2, 3]);
  assert.deepEqual(head(items, 8), [1, 2, 3]);
  assert.deepEqual(head(items, 0), [1, 2, 3]);
  assert.deepEqual(head([], 8), []);
  for (const limit of [-1, 1.5, "8", undefined, null, Number.NaN]) {
    assert.throws(() => head(items, limit), /head filter: expected a non-negative integer limit/, String(limit));
  }
});

test("plural selects the Intl.PluralRules form for 0, 1, and 2 in en-US", () => {
  const forms = { one: "{count} post", other: "{count} posts" };
  const line = (count) => format(plural(forms, count, "en-US"), { count });
  assert.deepEqual([0, 1, 2].map(line), ["0 posts", "1 post", "2 posts"]);
});

test("plural uses a string form for every count", () => {
  for (const count of [0, 1, 2]) assert.equal(plural("{count} posts", count, "en-US"), "{count} posts");
});

test("plural falls back to other for a category without a form", () => {
  assert.equal(plural({ other: "{count} posts" }, 1, "en-US"), "{count} posts");
  // Polish: 2 is "few", 5 is "many"; only "one" and "many" are given.
  const polish = { one: "{count} wpis", many: "{count} wpisów", other: "{count} wpisu" };
  assert.deepEqual([1, 2, 5].map((count) => plural(polish, count, "pl-PL")), ["{count} wpis", "{count} wpisu", "{count} wpisów"]);
});

test("plural rejects forms without other, unknown categories, and other types", () => {
  for (const forms of [{ one: "a" }, { other: "a", One: "b" }, { other: 1 }, { other: "a", one: null }, ["a"], null, undefined, 3]) {
    assert.throws(() => plural(forms, 1, "en-US"), /plural filter: expected a string, or an object of strings keyed by zero, one, two, few, many, other/, JSON.stringify(forms));
  }
});

test("groupByYear groups by UTC year, newest year first, keeping the order within a year", () => {
  const post = (iso) => ({ date: new Date(iso) });
  const posts = [
    post("2016-03-01T00:00:00Z"),
    post("2016-01-01T00:00:00Z"), // UTC midnight: 2016, even west of Greenwich
    post("2015-12-31T23:30:00Z"), // 2015, even east of Greenwich
    post("2017-06-01T00:00:00Z"),
  ];
  assert.deepEqual(groupByYear(posts), [
    { year: 2017, posts: [posts[3]] },
    { year: 2016, posts: [posts[0], posts[1]] },
    { year: 2015, posts: [posts[2]] },
  ]);
  assert.deepEqual(groupByYear([]), []);
});

/** A collection item stand-in. */
const item = (name, ...names) => ({ name, inputPath: `./src/posts/${name}/index.md`, data: { categories: names } });
const slugify = (name) =>
  name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

test("categories are sorted by count, then by name in the locale, and keep their posts in order", () => {
  const posts = [
    item("a", "Zeta", "Engineering"),
    item("b", "apple"),
    item("c", "Engineering", "Äpfel"),
    item("d"),
    { name: "e", data: {} },
  ];
  const result = categories(posts, { locale: "en-US", slugify });
  assert.deepEqual(
    result.map(({ name, slug, count, posts: list }) => [name, slug, count, list.map((post) => post.name)]),
    [
      ["Engineering", "engineering", 2, ["a", "c"]],
      // Code point order would put "Zeta" first and "Äpfel" last.
      ["Äpfel", "apfel", 1, ["c"]],
      ["apple", "apple", 1, ["b"]],
      ["Zeta", "zeta", 1, ["a"]],
    ],
  );
  assert.deepEqual(categories([], { locale: "en-US", slugify }), []);
});

test("a category listed twice in one post counts that post once", () => {
  const [only] = categories([item("a", "Go", "Go")], { locale: "en-US", slugify });
  assert.equal(only.count, 1);
  assert.equal(only.posts.length, 1);
});

test("a category with an empty slug throws, naming the category and a post", () => {
  assert.throws(
    () => categories([item("a", "Fine"), item("b", "!!!")], { locale: "en-US", slugify }),
    /^Error: Category "!!!" \(in \.\/src\/posts\/b\/index\.md\) has an empty URL slug/,
  );
});

test("categories with colliding slugs throw, naming both", () => {
  assert.throws(
    () => categories([item("a", "C-Sharp"), item("b", "C Sharp")], { locale: "en-US", slugify }),
    /^Error: Categories "C-Sharp" and "C Sharp" share the URL slug "c-sharp"; rename one of them\.$/,
  );
});

test("brokenLinks finds internal links without a built target", async (t) => {
  const outputDir = await mkdtemp(path.join(tmpdir(), "links-"));
  t.after(() => rm(outputDir, { recursive: true, force: true }));
  const pages = {
    "index.html": [
      '<a href="/a/">', '<a href="/a">', '<a href="a/">', '<a href="/a/?x=1#top">', '<img src="/img.svg">',
      '<a href="https://example.com/x">', '<a href="mailto:x@example.com">', '<a href="#top">',
      '<a href="/missing/">', '<img src="./gone.png">', '<a href="/100%-done/">',
    ].join(""),
    "a/index.html": '<a href="../">up</a><a href="b.html">sibling</a><a href="/caf%C3%A9/">encoded</a><a href="/a/?q=1&amp;r=2">',
    "a/b.html": '<a href="./">index</a>',
    "café/index.html": "",
    "img.svg": "",
  };
  for (const [file, content] of Object.entries(pages)) {
    await mkdir(path.dirname(path.join(outputDir, file)), { recursive: true });
    await writeFile(path.join(outputDir, file), content);
  }
  assert.deepEqual(await brokenLinks(outputDir, Object.keys(pages)), [
    { page: "index.html", link: "/missing/" },
    { page: "index.html", link: "./gone.png" },
    { page: "index.html", link: "/100%-done/" },
  ]);
});

test("brokenLinks checks stylesheet URLs, and resolves links inside a path prefix", async (t) => {
  const outputDir = await mkdtemp(path.join(tmpdir(), "links-"));
  t.after(() => rm(outputDir, { recursive: true, force: true }));
  const files = {
    "index.html": [
      '<a href="/blog/a/">', '<a href="a/">', '<link href="/blog/assets/css/site.css">',
      '<a href="/a/">', '<a href="/blog">', '<a href="../a/">',
    ].join(""),
    "a/index.html": '<a href="../">up</a><a href="/blog/">home</a>',
    "assets/css/site.css": [
      'src: url("../fonts/a.woff2");', "src: url(../fonts/b.woff2);", 'url("data:image/svg+xml,x")',
      'src: url("/fonts/a.woff2");', 'src: url("../fonts/missing.woff2");',
    ].join("\n"),
    "assets/fonts/a.woff2": "",
    "assets/fonts/b.woff2": "",
  };
  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(outputDir, file)), { recursive: true });
    await writeFile(path.join(outputDir, file), content);
  }
  assert.deepEqual(await brokenLinks(outputDir, Object.keys(files), { pathPrefix: "/blog/" }), [
    { page: "index.html", link: "/a/" },
    { page: "index.html", link: "/blog" },
    { page: "index.html", link: "../a/" },
    { page: "assets/css/site.css", link: "/fonts/a.woff2" },
    { page: "assets/css/site.css", link: "../fonts/missing.woff2" },
  ]);
  // Without the prefix, the same files are served from the root.
  assert.deepEqual(
    (await brokenLinks(outputDir, Object.keys(files))).map(({ link }) => link),
    ["/blog/a/", "/blog/assets/css/site.css", "/blog", "/blog/", "/fonts/a.woff2", "../fonts/missing.woff2"],
  );
});

// --- Build tests --------------------------------------------------------------

/**
 * Ten published posts and a draft. Counts: Engineering 4, Data & Design 2,
 * Typography 2, and one each for Äpfel, apple, and Zeta.
 */
const POSTS = [
  ["p01", "2024-12-31", ["Engineering"], "The last post of a year."],
  ["p02", "2024-06-15", ["Engineering", "Data & Design"], "Two categories."],
  ["p03", "2024-01-01", ["Typography"], ""],
  ["p04", "2023-11-02", ["Engineering"], "Fourth."],
  ["p05", "2023-07-04", ["Data & Design"], "Fifth."],
  ["p06", "2023-03-09", [], "No category."],
  ["p07", "2022-12-25", ["Typography", "Engineering"], "Seventh."],
  ["p08", "2022-05-05", ["Äpfel"], "Eighth."],
  ["p09", "2021-02-28", ["apple"], "Ninth."],
  ["p10", "2021-01-01", ["Zeta"], "Tenth."],
];

function postFile([slug, date, names, description], extra = "") {
  const lines = [`title: "Post ${slug}"`, `date: ${date}`, `categories: ${JSON.stringify(names)}`];
  if (description) lines.push(`description: "${description}"`);
  return `---\n${lines.join("\n")}${extra}\n---\n\nBody of ${slug}.\n`;
}

/**
 * The site's listing pages, a site data override, and the posts above, with
 * the shipped user files (`userFilesFixture`). `complete` adds the rest of the
 * site that pages link to: the about page and the stylesheet.
 */
async function siteInput(t, { site = {}, intro = "", posts = POSTS, complete = false } = {}) {
  const files = {};
  const pages = ["archive.njk", "archive-category.njk"];
  if (complete) pages.push("assets/css/site.css");
  for (const page of pages) {
    files[page] = await readFile(path.join(projectRoot, "src", page), "utf8");
  }
  if (complete) files["about.md"] = await readFile(path.join(userFilesFixture, "about.md"), "utf8");
  // The home page with `intro` as its body; the shipped index.md's front matter.
  const index = await readFile(path.join(userFilesFixture, "index.md"), "utf8");
  files["index.md"] = `${/^---\n[\s\S]*?\n---\n/.exec(index)[0]}${intro}`;
  const siteModule = pathToFileURL(path.join(userFilesFixture, "_data/site.js")).href;
  files["_data/site.js"] = [
    `import site from ${JSON.stringify(siteModule)};`,
    `const override = ${JSON.stringify(site)};`,
    "export default { ...site, ...override, home: { ...site.home, ...override.home }, text: { ...site.text, ...override.text } };",
    "",
  ].join("\n");
  for (const post of posts) files[`posts/${post[0]}/index.md`] = postFile(post);
  files["posts/secret/index.md"] = postFile(["secret", "2025-01-01", ["Secret", "Engineering"], "A draft."], "\ndraft: true");
  return fixtureInput(t, files);
}

async function buildSite(t, options) {
  const fixture = await buildFixture(t, await siteInput(t, options));
  const read = (file) => readFile(path.join(fixture.outputDir, file), "utf8");
  return { ...fixture, read };
}

/** The home page's list entries as [href, title, date text, datetime, description]. */
function homeEntries(html) {
  return [...html.matchAll(/<li class="post-item">([\s\S]*?)<\/li>/g)].map(([, entry]) => {
    const match =
      /^\n<a href="([^"]+)" class="post-link">\n<span class="post-title">([^<]*)<\/span>\n<time class="post-date" datetime="([^"]+)">([^<]+)<\/time>\n<\/a>(?:\n<p class="post-description">([^<]*)<\/p>)?\n$/.exec(entry);
    assert.ok(match, `unexpected entry markup: ${entry}`);
    const [, href, title, datetime, text, description = null] = match;
    return [href, title, text, datetime, description];
  });
}

/** The archive's year groups as [year, [[MM/DD, datetime, href, title], …]]. */
function archiveYears(html) {
  return [...html.matchAll(/<section class="archive-year">\n<h2>(\d+)<\/h2>\n<ul class="archive-list">([\s\S]*?)<\/ul>\n<\/section>/g)].map(
    ([, year, list]) => [
      Number(year),
      [...list.matchAll(/<li>\n<time datetime="([^"]+)">([^<]+)<\/time>\n<a href="([^"]+)">([^<]*)<\/a>\n<\/li>/g)].map(
        ([, datetime, text, href, title]) => [text, datetime, href, title],
      ),
    ],
  );
}

/** The category index as [href, name, count, current]. */
function indexEntries(html) {
  const nav = /<nav class="category-index" aria-label="Categories">\n<p class="category-index-title">Categories<\/p>\n<ul>([\s\S]*?)<\/ul>\n<\/nav>/.exec(html);
  assert.ok(nav, "no category index");
  return [...nav[1].matchAll(/<li>\n<a href="([^"]+)"( aria-current="page")?>([^<]*)<\/a>\n<span class="category-count">(\d+)<\/span>\n<\/li>/g)].map(
    ([, href, current, name, count]) => [href, name, Number(count), Boolean(current)],
  );
}

const main = (html) => /<main class="tufte-article">([\s\S]*)<\/main>/.exec(html)[1];
const activeNav = (html) => [...html.matchAll(/<a href="([^"]+)" class="active">/g)].map(([, href]) => href);

test("the home page lists site.home.limit posts, newest first, and links to the archive", async (t) => {
  const site = await buildSite(t);
  const html = await site.read("index.html");
  assert.match(html, new RegExp(`<title>${TITLE}</title>`));
  assert.deepEqual(activeNav(html), ["/"]);
  assert.match(main(html), /^\n\n<section class="recent-posts">\n<h2>Recent Posts<\/h2>\n<ul class="post-list">\n<li class="post-item">/);
  assert.doesNotMatch(html, /class="intro"/);
  assert.deepEqual(homeEntries(html), [
    ["/posts/p01/", "Post p01", "Dec 31, 2024", "2024-12-31T00:00:00.000Z", "The last post of a year."],
    ["/posts/p02/", "Post p02", "Jun 15, 2024", "2024-06-15T00:00:00.000Z", "Two categories."],
    ["/posts/p03/", "Post p03", "Jan 1, 2024", "2024-01-01T00:00:00.000Z", null],
    ["/posts/p04/", "Post p04", "Nov 2, 2023", "2023-11-02T00:00:00.000Z", "Fourth."],
    ["/posts/p05/", "Post p05", "Jul 4, 2023", "2023-07-04T00:00:00.000Z", "Fifth."],
    ["/posts/p06/", "Post p06", "Mar 9, 2023", "2023-03-09T00:00:00.000Z", "No category."],
    ["/posts/p07/", "Post p07", "Dec 25, 2022", "2022-12-25T00:00:00.000Z", "Seventh."],
    ["/posts/p08/", "Post p08", "May 5, 2022", "2022-05-05T00:00:00.000Z", "Eighth."],
  ]);
  assert.match(html, /<\/ul>\n<p class="more-posts"><a href="\/archive\/">More posts<\/a><\/p>\n<\/section>/);
});

test("with home.limit 0 the home page lists every post and no archive link", async (t) => {
  const site = await buildSite(t, { site: { home: { limit: 0 } } });
  const html = await site.read("index.html");
  assert.deepEqual(
    homeEntries(html).map(([href]) => href),
    POSTS.map(([slug]) => `/posts/${slug}/`),
  );
  assert.doesNotMatch(html, /more-posts/);
});

test("a limit equal to the number of posts shows no archive link", async (t) => {
  const site = await buildSite(t, { site: { home: { limit: 10 } } });
  const html = await site.read("index.html");
  assert.equal(homeEntries(html).length, 10);
  assert.doesNotMatch(html, /more-posts/);
});

test("an invalid home.limit fails the build", async (t) => {
  const input = await siteInput(t, { site: { home: { limit: "8" } } });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(collectMessages(error), /head filter: expected a non-negative integer limit \(0 = all\), got 8/);
    return true;
  });
});

test("the home intro, the body of index.md, renders as Markdown before the list", async (t) => {
  const site = await buildSite(t, { intro: "\nHello, *reader*.\n\nA second paragraph.\n" });
  const html = await site.read("index.html");
  assert.match(
    main(html),
    /^\n+<section class="intro">\n<p>Hello, <em>reader<\/em>\.<\/p>\n<p>A second paragraph\.<\/p>\n<\/section>\n<section class="recent-posts">/,
  );
  assert.equal(homeEntries(html).length, 8);
});

test("a home page body of only whitespace renders no intro", async (t) => {
  const site = await buildSite(t, { intro: "\n  \n\n" });
  const html = await site.read("index.html");
  assert.match(main(html), /^\n\n<section class="recent-posts">/);
  assert.doesNotMatch(html, /class="intro"/);
});

test("the shipped index.md has a one-paragraph intro and only front matter besides", async () => {
  const source = await readFile(path.join(userFilesFixture, "index.md"), "utf8");
  assert.match(source, /^---\nlayout: layouts\/home\.njk\n---\n\n[^\n]/);
  const body = source.replace(/^---\n[\s\S]*?\n---\n/, "").trim();
  assert.ok(body.length > 0);
  assert.doesNotMatch(body, /\n\s*\n/, "more than one paragraph");
});

test("the archive groups every post by year, newest first, with MM/DD dates", async (t) => {
  const site = await buildSite(t);
  const html = await site.read("archive/index.html");
  assert.match(html, new RegExp(`<title>Posts - ${TITLE}</title>`));
  assert.deepEqual(activeNav(html), ["/archive/"]);
  assert.match(main(html), /^\n<h1>Posts<\/h1>\n<p class="archive-count">10 posts<\/p>\n<div class="archive">\n<nav class="category-index"/);
  const entry = (slug, date) => [`${date.slice(5, 7)}/${date.slice(8)}`, `${date}T00:00:00.000Z`, `/posts/${slug}/`, `Post ${slug}`];
  const expected = new Map();
  for (const [slug, date] of POSTS) {
    const year = Number(date.slice(0, 4));
    expected.set(year, [...(expected.get(year) ?? []), entry(slug, date)]);
  }
  assert.deepEqual(archiveYears(html), [...expected]);
  // A UTC-midnight New Year's Day stays in its year.
  assert.deepEqual(archiveYears(html)[0][1].at(-1), ["01/01", "2024-01-01T00:00:00.000Z", "/posts/p03/", "Post p03"]);
});

test("the archive's category index lists All, then categories by count and name", async (t) => {
  const site = await buildSite(t);
  assert.deepEqual(indexEntries(await site.read("archive/index.html")), [
    ["/archive/", "All", 10, true],
    ["/archive/category/engineering/", "Engineering", 4, false],
    ["/archive/category/data-and-design/", "Data &amp; Design", 2, false],
    ["/archive/category/typography/", "Typography", 2, false],
    ["/archive/category/aepfel/", "Äpfel", 1, false],
    ["/archive/category/apple/", "apple", 1, false],
    ["/archive/category/zeta/", "Zeta", 1, false],
  ]);
});

test("each category has a static page with only its posts, its count, and its index entry current", async (t) => {
  const site = await buildSite(t);
  const pages = site.files.filter((file) => file.startsWith("archive/category/"));
  const expected = {
    engineering: ["Engineering", "4 posts in “Engineering”"],
    "data-and-design": ["Data & Design", "2 posts in “Data &amp; Design”"],
    typography: ["Typography", "2 posts in “Typography”"],
    aepfel: ["Äpfel", "1 post in “Äpfel”"],
    apple: ["apple", "1 post in “apple”"],
    zeta: ["Zeta", "1 post in “Zeta”"],
  };
  assert.deepEqual(pages.sort(), Object.keys(expected).map((slug) => `archive/category/${slug}/index.html`).sort());

  // The same index as the archive's, with only the page's own entry current.
  const archiveIndex = indexEntries(await site.read("archive/index.html"));
  for (const [slug, [name, count]] of Object.entries(expected)) {
    const html = await site.read(`archive/category/${slug}/index.html`);
    assert.match(html, new RegExp(`<title>Posts - ${TITLE}</title>`), slug);
    assert.deepEqual(activeNav(html), ["/archive/"], slug);
    assert.match(main(html), new RegExp(`^\\n<h1>Posts</h1>\\n<p class="archive-count">${count}</p>\\n`), slug);
    const href = `/archive/category/${slug}/`;
    assert.deepEqual(indexEntries(html), archiveIndex.map(([link, shown, n]) => [link, shown, n, link === href]), slug);
    const listed = archiveYears(html).flatMap(([, list]) => list.map(([, , link]) => link));
    const own = POSTS.filter(([, , names]) => names.includes(name)).map(([post]) => `/posts/${post}/`);
    assert.deepEqual(listed, own, slug);
  }
});

test("the archive title is escaped once in <title> and <h1>", async (t) => {
  const site = await buildSite(t, { site: { text: { archiveTitle: "Posts & <Notes>" } } });
  for (const file of ["archive/index.html", "archive/category/engineering/index.html"]) {
    const html = await site.read(file);
    assert.match(html, new RegExp(`<title>Posts &amp; &lt;Notes&gt; - ${TITLE}</title>`), file);
    assert.match(html, /<h1>Posts &amp; &lt;Notes&gt;<\/h1>/, file);
  }
});

test("the category order follows site.locale", async (t) => {
  const posts = [
    ["p01", "2024-01-01", ["Zeta"], ""],
    ["p02", "2024-02-01", ["Äpfel"], ""],
    ["p03", "2024-03-01", ["apple"], ""],
  ];
  const names = async (locale) => {
    const site = await buildSite(t, { site: { locale }, posts });
    return indexEntries(await site.read("archive/index.html")).slice(1).map(([, name]) => name);
  };
  // Swedish sorts "Ä" after "Z".
  assert.deepEqual(await names("sv-SE"), ["apple", "Zeta", "Äpfel"]);
  assert.deepEqual(await names("en-US"), ["Äpfel", "apple", "Zeta"]);
});

test("count strings read 1 post and 2 posts on the archive and category pages", async (t) => {
  const posts = [
    ["p01", "2024-01-01", ["Go"], ""],
    ["p02", "2024-02-01", ["Go", "Rust"], ""],
  ];
  const count = (html) => /<p class="archive-count">([^<]*)<\/p>/.exec(html)[1];
  const site = await buildSite(t, { posts });
  assert.equal(count(await site.read("archive/index.html")), "2 posts");
  assert.equal(count(await site.read("archive/category/go/index.html")), "2 posts in “Go”");
  assert.equal(count(await site.read("archive/category/rust/index.html")), "1 post in “Rust”");
  const single = await buildSite(t, { posts: posts.slice(0, 1) });
  assert.equal(count(await single.read("archive/index.html")), "1 post");
});

test("count strings may be plain strings", async (t) => {
  const text = { archiveCount: "Count: {count}", archiveCategoryCount: "{category}: {count}" };
  const site = await buildSite(t, { site: { text }, posts: [["p01", "2024-01-01", ["Go"], ""]] });
  assert.match(await site.read("archive/index.html"), /<p class="archive-count">Count: 1<\/p>/);
  assert.match(await site.read("archive/category/go/index.html"), /<p class="archive-count">Go: 1<\/p>/);
});

test("a count string object without other fails the build", async (t) => {
  const input = await siteInput(t, { site: { text: { archiveCount: { one: "{count} post" } } } });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(collectMessages(error), /plural filter: expected a string, or an object of strings/);
    return true;
  });
});

test("drafts appear in no listing and create no category page", async (t) => {
  const site = await buildSite(t);
  assert.ok(!site.files.some((file) => file.includes("secret")), site.files.join(", "));
  for (const file of ["index.html", "archive/index.html", "archive/category/engineering/index.html"]) {
    const html = await site.read(file);
    assert.doesNotMatch(html, /secret|Secret/, file);
  }
});

test("every link of a site with posts resolves, including the posts' category links", async (t) => {
  const site = await buildSite(t, { complete: true });
  assert.deepEqual(await brokenLinks(site.outputDir, site.files), []);
  const post = await site.read("posts/p02/index.html");
  assert.deepEqual(
    [...post.matchAll(/<a class="post-category" href="([^"]+)">/g)].map(([, href]) => href),
    ["/archive/category/engineering/", "/archive/category/data-and-design/"],
  );
});

test("without posts, the listing pages are empty and no category page is written", async (t) => {
  // The fixture's only post is a draft, which a build leaves out.
  const site = await buildSite(t, { posts: [] });
  const home = await site.read("index.html");
  assert.match(home, /<section class="recent-posts">\n<h2>Recent Posts<\/h2>\n<ul class="post-list">\n<\/ul>\n<\/section>/);
  assert.doesNotMatch(home, /class="(intro|more-posts)"/);
  const archive = await site.read("archive/index.html");
  assert.match(archive, /<h1>Posts<\/h1>\n<p class="archive-count">0 posts<\/p>\n<div class="archive">\n<\/div>/);
  assert.deepEqual(site.files.filter((file) => file.startsWith("archive/category/")), []);
});

test("listing pages have unique ids and no script but the color-scheme toggle's", async (t) => {
  const site = await buildSite(t);
  for (const file of site.files.filter((name) => name.endsWith(".html"))) {
    const html = await site.read(file);
    assert.doesNotMatch(withoutColorSchemeScript(html, file), /<script/i, file);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    assert.deepEqual(ids, [...new Set(ids)], file);
  }
});

test("a category with an empty slug fails the build", async (t) => {
  const input = await siteInput(t, { posts: [["p01", "2024-01-01", ["!!!"], ""]] });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(collectMessages(error), /Category "!!!" \(in \S*posts\/p01\/index\.md\) has an empty URL slug/);
    return true;
  });
});

test("categories whose slugs collide fail the build", async (t) => {
  const input = await siteInput(t, {
    posts: [
      ["p01", "2024-01-01", ["Go"], ""],
      ["p02", "2024-02-01", ["go"], ""],
    ],
  });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    assert.match(collectMessages(error), /Categories "(Go|go)" and "(go|Go)" share the URL slug "go"/);
    return true;
  });
});

/** The messages of an error and its causes. */
function collectMessages(error) {
  const messages = [];
  for (let current = error; current; current = current.originalError ?? current.cause) {
    messages.push(current.message);
  }
  return messages.join("\n");
}
