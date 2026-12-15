import assert from "node:assert/strict";
import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { sitemap } from "../lib/collections.js";
import { stripNoteToggles } from "../lib/filters.js";
import { noteShortcodes } from "../lib/shortcodes.js";
import { EMPTY_SITE_URL_WARNING, siteOrigin } from "../lib/site-url.js";
import { build, buildFixture, fixtureInput, themeInput, userFilesFixture } from "./helpers/build.js";
import { brokenLinks, remoteResources } from "./helpers/links.js";
import { escapeNunjucks, site } from "./helpers/site.js";
import { child, children, parseXml } from "./helpers/xml.js";

// The site URL, SITE_URL, the feed, the sitemap, and social metadata.

// --- Unit tests -------------------------------------------------------------

test("siteOrigin accepts an empty value or an http(s) origin, and returns the origin", () => {
  for (const value of [undefined, null, "", "  "]) assert.equal(siteOrigin(value), "", String(value));
  assert.equal(siteOrigin("https://example.com"), "https://example.com");
  assert.equal(siteOrigin("https://example.com/"), "https://example.com");
  assert.equal(siteOrigin(" HTTPS://Example.COM/ "), "https://example.com");
  assert.equal(siteOrigin("http://localhost:8080"), "http://localhost:8080");
  assert.equal(siteOrigin("https://user.github.io"), "https://user.github.io");
});

test("siteOrigin rejects anything but an origin, naming the field", () => {
  const values = [
    "example.com",
    "//example.com",
    "ftp://example.com",
    "https://",
    "https://example.com/blog",
    "https://example.com/blog/",
    "https://example.com?x=1",
    "https://example.com/?",
    "https://example.com#top",
    "https://user:secret@example.com",
    "/blog/",
    42,
    true,
    {},
  ];
  for (const value of values) {
    assert.throws(
      () => siteOrigin(value),
      /^Error: site\.url in src\/_data\/site\.js must be empty or the site's origin, such as https:\/\/example\.com, with no path \(set PATH_PREFIX for a subpath\); got /,
      String(value),
    );
  }
});

test("siteOrigin names the setting it is given", () => {
  assert.equal(siteOrigin("https://example.com/", "SITE_URL"), "https://example.com");
  assert.throws(
    () => siteOrigin("https://example.com/blog/", "SITE_URL"),
    /^Error: SITE_URL must be empty or the site's origin, such as https:\/\/example\.com, with no path \(set PATH_PREFIX for a subpath\); got "https:\/\/example\.com\/blog\/"\.$/,
  );
});

test("stripNoteToggles removes each note's label and checkbox, and keeps the note", () => {
  const { sidenote, marginnote } = noteShortcodes({ claim: () => true });
  const page = { page: { inputPath: "./src/posts/a/index.md", url: "/posts/a/" } };
  const html = [
    `<p>Text.${sidenote.call(page, "A sidenote.", "s")} More.${marginnote.call(page, "A margin note.", "m")}</p>`,
    '<span class="marginfigure-wrapper"><label class="marginfigure-toggle-label" for="mf-x">&#9633;</label>' +
      '<input type="checkbox" id="mf-x" class="marginfigure-toggle"><span class="marginfigure" role="figure"><img src="a.svg" alt="A"></span></span>',
    '<p>A <label for="q">form label</label> and <input type="checkbox" id="q"> stay.</p>',
  ].join("\n");
  assert.equal(
    stripNoteToggles(html),
    [
      '<p>Text.<span class="sidenote-wrapper"><span class="sidenote" id="sidenote-s" role="note">A sidenote.</span></span> More.' +
        '<span class="marginnote-wrapper"><span class="marginnote" id="marginnote-m" role="note">A margin note.</span></span></p>',
      '<span class="marginfigure-wrapper"><span class="marginfigure" role="figure"><img src="a.svg" alt="A"></span></span>',
      '<p>A <label for="q">form label</label> and <input type="checkbox" id="q"> stay.</p>',
    ].join("\n"),
  );
  assert.equal(stripNoteToggles(undefined), "");
});

test("the sitemap collection lists HTML pages by URL, without the 404 page, fixtures, or drafts", () => {
  const item = (url, outputPath = `_site${url}index.html`, data = {}) => ({ url, outputPath, data });
  const items = [
    item("/posts/b/"),
    item("/"),
    item("/404.html", "_site/404.html"),
    item("/style-guide/base/"),
    item("/assets/css/site.css", "_site/assets/css/site.css"),
    item("/posts/draft/", undefined, { draft: true }),
    item(false, false),
    item("/about/"),
    item("/posts/a/"),
  ];
  assert.deepEqual(
    sitemap(items).map(({ url }) => url),
    ["/", "/about/", "/posts/a/", "/posts/b/"],
  );
});

// --- Builds ------------------------------------------------------------------

/**
 * The theme's pages and the shipped home, about, and 404 pages, which a
 * fixture input lacks.
 */
async function sitePages() {
  const input = await themeInput();
  const pages = {};
  for (const entry of await readdir(input, { withFileTypes: true })) {
    if (entry.isFile() && /\.(md|njk)$/.test(entry.name)) {
      pages[entry.name] = await readFile(path.join(input, entry.name), "utf8");
    }
  }
  return pages;
}

/** The shipped `site.js` with `overrides`. */
function siteData(overrides) {
  const original = pathToFileURL(path.join(userFilesFixture, "_data/site.js")).href;
  return `import site from ${JSON.stringify(original)};\nexport default { ...site, ...${JSON.stringify(overrides)} };\n`;
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>\n';

/** Twenty-one plain posts, p01 (2026-01-01) to p21 (2026-01-21). */
function plainPosts() {
  const posts = {};
  for (let day = 1; day <= 21; day++) {
    const slug = `p${String(day).padStart(2, "0")}`;
    const categories = day % 2 ? "[Odd]" : "[Even]";
    posts[`posts/${slug}/index.md`] =
      `---\ntitle: Post ${slug}\ndate: 2026-01-${String(day).padStart(2, "0")}\ncategories: ${categories}\n---\n\nBody of ${slug}.\n`;
  }
  return posts;
}

/** The newest post: notes, images, links, and a link-preview image. */
const NOTES_POST = `---
title: "Notes & <figures>"
date: 2026-02-01
description: A post with notes.
categories: [Notes]
image: cover.svg
---

Text.{% sidenote "s1" %}The sidenote text.{% endsidenote %} More.{% marginnote "m1" %}The margin note text.{% endmarginnote %}

A figure.{% marginfigure id="mf", src="./chart.svg", alt="A chart" %}

![An image](chart.svg)

A [root link](/archive/), a [relative link](../p01/), and a [fragment](#s1).
`;

/**
 * Builds a fixture with the site's pages, the posts above, a draft, a
 * style-guide page, and a page with the default image, using `site` overrides.
 */
async function buildSite(t, overrides, options = {}) {
  const input = await fixtureInput(t, {
    ...(await sitePages()),
    "_data/site.js": siteData(overrides),
    ...plainPosts(),
    "posts/notes/index.md": NOTES_POST,
    "posts/notes/chart.svg": SVG,
    "posts/notes/cover.svg": SVG,
    "posts/draft/index.md": "---\ntitle: A draft\ndate: 2026-03-01\ndraft: true\n---\n\nDraft.\n",
    "style-guide/page.md": "---\nlayout: layouts/page.njk\ntitle: A fixture page\n---\n\nFixture.\n",
    "default-image.md": "---\nlayout: layouts/page.njk\ntitle: Default image\nsite:\n  image: /default.svg\n---\n\nText.\n",
    "public/default.svg": SVG,
  });
  return buildFixture(t, input, options);
}

const read = (fixture, file) => readFile(path.join(fixture.outputDir, file), "utf8");

/** The `<link>` relations and `<meta>` properties checked here, besides `og:` and `article:`. */
const META_TAGS = new Set(["canonical", "alternate", "image_src", "twitter:card"]);

/**
 * The link and meta tags in the `<head>` of a built page, by relation or
 * property, as written (HTML-escaped). Throws if one appears twice.
 */
function headTags(html) {
  const head = /<head>([\s\S]*?)<\/head>/.exec(html)[1];
  const found = [
    ...[...head.matchAll(/<link rel="([^"]+)"(?: type="[^"]+")? href="([^"]*)"/g)].map(([, rel, href]) => [rel, href]),
    ...[...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)">/g)].map(([, key, content]) => [key, content]),
  ].filter(([key]) => META_TAGS.has(key) || /^(og|article):/.test(key));
  const tags = Object.fromEntries(found);
  assert.equal(Object.keys(tags).length, found.length, `a tag appears twice: ${JSON.stringify(found)}`);
  return tags;
}

const ORIGIN = "https://example.com";

test("with site.url empty, the build has no feed, sitemap, canonical, og:url, or og:image, and warns once", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  // The theme with the shipped site data, whose url is empty, and the
  // style-guide pages.
  const fixture = await build({ fixtures: true });
  t.after(() => rm(fixture.outputDir, { recursive: true, force: true }));
  assert.equal(site.url, "", "the shipped site.url is empty");

  assert.deepEqual(
    warn.mock.calls.map((call) => call.arguments.join(" ")),
    [EMPTY_SITE_URL_WARNING],
  );
  assert.ok(!fixture.files.includes("feed.xml"));
  assert.ok(!fixture.files.includes("sitemap.xml"));
  const pages = fixture.files.filter((file) => file.endsWith(".html"));
  assert.ok(pages.length > 5);
  for (const page of pages) {
    const html = await read(fixture, page);
    const tags = headTags(html);
    for (const key of ["canonical", "alternate", "image_src", "og:url", "og:image"]) {
      assert.ok(!(key in tags), `${page}: ${key}`);
    }
    assert.equal(tags["twitter:card"], "summary", page);
    assert.equal(tags["og:site_name"], escapeNunjucks(site.title), page);
  }
});

test("an invalid site.url fails the build with a message naming the field", async (t) => {
  const input = await fixtureInput(t, { ...(await sitePages()), "_data/site.js": siteData({ url: "example.com/blog" }) });
  await assert.rejects(buildFixture(t, input, { dryRun: true }), (error) => {
    let cause = error;
    while (cause && !/site\.url/.test(cause.message)) cause = cause.originalError ?? cause.cause;
    assert.ok(cause, String(error));
    assert.match(cause.message, /site\.url in src\/_data\/site\.js must be empty or the site's origin.*got "example\.com\/blog"/);
    return true;
  });
});

/** Every `href` and `src` in an HTML fragment. */
const urlsIn = (html) => [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map(([, url]) => url);

for (const pathPrefix of [undefined, "/blog/"]) {
  const base = `${ORIGIN}${pathPrefix ?? "/"}`;
  const label = pathPrefix ? ` under PATH_PREFIX=${pathPrefix}` : "";

  test(`with site.url set${label}, the feed is valid Atom with the 20 newest posts in full`, async (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const fixture = await buildSite(
      t,
      { url: `${ORIGIN}/`, description: "A test site", author: { name: "A. Author", email: "a@example.com" } },
      { pathPrefix },
    );
    assert.deepEqual(warn.mock.calls, [], "no warning with a URL");

    const feed = parseXml(await read(fixture, "feed.xml"));
    assert.equal(feed.name, "feed");
    assert.equal(feed.attributes.xmlns, "http://www.w3.org/2005/Atom");
    assert.equal(feed.attributes["xml:lang"], site.lang);
    assert.equal(child(feed, "title").text, site.title);
    assert.equal(child(feed, "subtitle").text, "A test site");
    assert.equal(child(feed, "id").text, base);
    assert.deepEqual(
      children(feed, "link").map(({ attributes }) => attributes),
      [
        { href: `${base}feed.xml`, rel: "self", type: "application/atom+xml" },
        { href: base, rel: "alternate", type: "text/html" },
      ],
    );
    assert.equal(child(feed, "updated").text, "2026-02-01T00:00:00Z");
    const author = child(feed, "author");
    assert.equal(child(author, "name").text, "A. Author");
    assert.equal(child(author, "email").text, "a@example.com");

    const entries = children(feed, "entry");
    const expected = ["Notes & <figures>"];
    for (let day = 21; day >= 3; day--) expected.push(`Post p${String(day).padStart(2, "0")}`);
    assert.deepEqual(
      entries.map((entry) => child(entry, "title").text),
      expected,
      "the 20 newest posts, newest first, without the draft",
    );

    const [notes, p21] = entries;
    assert.equal(child(notes, "id").text, `${base}posts/notes/`);
    assert.deepEqual(child(notes, "link").attributes, { href: `${base}posts/notes/`, rel: "alternate", type: "text/html" });
    assert.equal(child(notes, "published").text, "2026-02-01T00:00:00Z");
    assert.equal(child(notes, "updated").text, "2026-02-01T00:00:00Z");
    assert.equal(child(notes, "summary").text, "A post with notes.");
    assert.deepEqual(children(notes, "category").map(({ attributes }) => attributes.term), ["Notes"]);
    assert.equal(children(p21, "summary").length, 0);
    for (const entry of entries) assert.equal(child(entry, "content").attributes.type, "html");

    for (const entry of entries) {
      const content = child(entry, "content").text;
      assert.doesNotMatch(content, /<input|<label|-toggle/, "no note toggles");
      for (const url of urlsIn(content)) assert.ok(url.startsWith(base), `${url} is absolute and under ${base}`);
    }
    const content = child(notes, "content").text;
    assert.match(content, /The sidenote text\./);
    assert.match(content, /The margin note text\./);
    assert.deepEqual(urlsIn(content), [
      `${base}posts/notes/chart.svg`,
      `${base}posts/notes/chart.svg`,
      `${base}archive/`,
      `${base}posts/p01/`,
      `${base}posts/notes/#s1`,
    ]);
  });

  test(`with site.url set${label}, the sitemap lists every page but the 404 page, fixtures, and drafts`, async (t) => {
    t.mock.method(console, "warn", () => {});
    // With the fixture's style-guide page rendered, as under `npm start`.
    const fixture = await buildSite(t, { url: ORIGIN }, { pathPrefix, fixtures: true });

    const urlset = parseXml(await read(fixture, "sitemap.xml"));
    assert.equal(urlset.name, "urlset");
    assert.equal(urlset.attributes.xmlns, "http://www.sitemaps.org/schemas/sitemap/0.9");
    const locs = children(urlset, "url").map((url) => child(url, "loc").text);

    const expected = fixture.files
      .filter((file) => file.endsWith(".html") && file !== "404.html" && !file.startsWith("style-guide/"))
      .map((file) => `${base}${file.replace(/index\.html$/, "")}`)
      .sort();
    assert.deepEqual(locs, expected);
    for (const url of ["", "about/", "archive/", "archive/category/odd/", "posts/notes/", "posts/p01/", "default-image/"]) {
      assert.ok(locs.includes(`${base}${url}`), url);
    }
    assert.ok(fixture.files.includes("style-guide/page/index.html"));
    assert.ok(!locs.some((loc) => /404|style-guide|draft/.test(loc)), locs.join("\n"));
  });

  test(`with site.url set${label}, pages have canonical, feed, and Open Graph tags`, async (t) => {
    t.mock.method(console, "warn", () => {});
    const fixture = await buildSite(t, { url: ORIGIN }, { pathPrefix });
    const prefix = pathPrefix ?? "/";

    const notes = headTags(await read(fixture, "posts/notes/index.html"));
    assert.deepEqual(notes, {
      canonical: `${base}posts/notes/`,
      alternate: `${prefix}feed.xml`,
      image_src: "cover.svg",
      "og:site_name": escapeNunjucks(site.title),
      "og:title": "Notes &amp; &lt;figures&gt;",
      "og:description": "A post with notes.",
      "og:url": `${base}posts/notes/`,
      "og:locale": site.locale.replace("-", "_"),
      "og:type": "article",
      "article:published_time": "2026-02-01T00:00:00.000Z",
      "og:image": `${base}posts/notes/cover.svg`,
      "twitter:card": "summary_large_image",
    });
    assert.ok(fixture.files.includes("posts/notes/cover.svg"), "the image used only for og:image is copied");

    const home = headTags(await read(fixture, "index.html"));
    assert.equal(home.canonical, base);
    assert.equal(home["og:url"], base);
    assert.equal(home["og:type"], "website");
    assert.equal(home["og:title"], escapeNunjucks(site.title));
    assert.equal(home["twitter:card"], "summary");
    assert.ok(!("og:image" in home) && !("article:published_time" in home));

    const archive = headTags(await read(fixture, "archive/category/odd/index.html"));
    assert.equal(archive.canonical, `${base}archive/category/odd/`);

    const withDefault = headTags(await read(fixture, "default-image/index.html"));
    assert.equal(withDefault["og:image"], `${base}default.svg`);
    assert.ok(!("image_src" in withDefault));
    assert.equal(withDefault["twitter:card"], "summary_large_image");

    const notFound = headTags(await read(fixture, "404.html"));
    assert.ok(!("canonical" in notFound) && !("og:url" in notFound), "no canonical URL on the 404 page");
    assert.equal(notFound.alternate, `${prefix}feed.xml`);

    // A fixture input has no stylesheet template (test/helpers/build.js).
    const broken = await brokenLinks(fixture.outputDir, fixture.files, { pathPrefix: prefix });
    assert.deepEqual(broken.filter(({ link }) => link !== `${prefix}assets/css/site.css`), []);
    assert.deepEqual(await remoteResources(fixture.outputDir, fixture.files), []);
  });
}

// SITE_URL: the environment variable overrides site.url.

/** The cause in an error chain whose message matches `pattern`. */
function causeMatching(error, pattern) {
  let cause = error;
  while (cause && !pattern.test(cause.message)) cause = cause.originalError ?? cause.cause;
  assert.ok(cause, String(error));
  return cause;
}

test("with site.url empty and SITE_URL set, the build has the feed, sitemap, and absolute URLs, and no warning", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  // The shipped site data, whose url is empty; the prefix as
  // `actions/configure-pages` gives it in `base_path`.
  const fixture = await buildSite(t, {}, { siteUrl: ORIGIN, pathPrefix: "/blog" });
  const base = `${ORIGIN}/blog/`;

  assert.deepEqual(warn.mock.calls, []);
  const home = headTags(await read(fixture, "index.html"));
  assert.equal(home.canonical, base);
  assert.equal(home["og:url"], base);
  assert.equal(headTags(await read(fixture, "posts/notes/index.html"))["og:image"], `${base}posts/notes/cover.svg`);

  const feed = parseXml(await read(fixture, "feed.xml"));
  assert.equal(child(feed, "id").text, base);
  assert.ok(children(feed, "entry").length > 0);
  const locs = children(parseXml(await read(fixture, "sitemap.xml")), "url").map((url) => child(url, "loc").text);
  assert.ok(locs.includes(base), locs.join("\n"));
  assert.ok(locs.every((loc) => loc.startsWith(base)), locs.join("\n"));
});

test("SITE_URL overrides site.url", async (t) => {
  t.mock.method(console, "warn", () => {});
  const fixture = await buildSite(t, { url: "https://site-js.example" }, { siteUrl: ` ${ORIGIN}/ ` });
  const home = headTags(await read(fixture, "index.html"));
  assert.equal(home.canonical, `${ORIGIN}/`);
  assert.equal(child(parseXml(await read(fixture, "feed.xml")), "id").text, `${ORIGIN}/`);
});

test("an empty or blank SITE_URL counts as unset", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  for (const siteUrl of ["", "  "]) {
    const fixture = await build({ fixtures: true, siteUrl });
    t.after(() => rm(fixture.outputDir, { recursive: true, force: true }));
    assert.ok(!fixture.files.includes("feed.xml") && !fixture.files.includes("sitemap.xml"), JSON.stringify(siteUrl));
  }
  assert.deepEqual(
    warn.mock.calls.map((call) => call.arguments.join(" ")),
    [EMPTY_SITE_URL_WARNING, EMPTY_SITE_URL_WARNING],
  );
});

test("an invalid SITE_URL fails the build with a message naming the variable", async () => {
  await assert.rejects(build({ fixtures: true, siteUrl: "https://example.com/blog/", dryRun: true }), (error) => {
    assert.match(causeMatching(error, /SITE_URL/).message, /^SITE_URL must be empty or the site's origin.*got "https:\/\/example\.com\/blog\/"/);
    return true;
  });
});

test("with SITE_URL set, an invalid site.url still fails the build", async (t) => {
  const input = await fixtureInput(t, { ...(await sitePages()), "_data/site.js": siteData({ url: "example.com/blog" }) });
  await assert.rejects(buildFixture(t, input, { siteUrl: ORIGIN, dryRun: true }), (error) => {
    assert.match(causeMatching(error, /site\.url/).message, /got "example\.com\/blog"/);
    return true;
  });
});

test("with no posts, the feed is valid Atom with no entries", async (t) => {
  t.mock.method(console, "warn", () => {});
  const input = await fixtureInput(t, { ...(await sitePages()), "_data/site.js": siteData({ url: ORIGIN }) });
  const fixture = await buildFixture(t, input);
  const feed = parseXml(await read(fixture, "feed.xml"));
  assert.equal(children(feed, "entry").length, 0);
  assert.match(child(feed, "updated").text, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.equal(child(child(feed, "author"), "name").text, site.title);
  assert.equal(children(feed, "subtitle").length, site.description ? 1 : 0);
});

test("the XML helper rejects malformed documents", () => {
  for (const text of [
    "<a><b></a></b>",
    "<a>",
    "<a/><b/>",
    "<a>x & y</a>",
    '<a x="1" x="2"/>',
    "<a x=1/>",
    "text<a/>",
    "",
  ]) {
    assert.throws(() => parseXml(text), /XML: /, text);
  }
  const root = parseXml('<?xml version="1.0" encoding="utf-8"?>\n<a k="&lt;&#38;&#x41;">x &amp; <b/>y<!-- c --></a>\n');
  assert.deepEqual(root, {
    name: "a",
    attributes: { k: "<&A" },
    children: [{ name: "b", attributes: {}, children: [], text: "" }],
    text: "x & y",
  });
});
