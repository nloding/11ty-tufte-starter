import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { before, after, test } from "node:test";
import { copyrightLines } from "../lib/filters.js";
import { build, buildFixture, fixtureInput, projectRoot } from "./helpers/build.js";
import { withoutColorSchemeScript } from "./helpers/scripts.js";
import { escapeNunjucks, site, TITLE } from "./helpers/site.js";

// Built with the style-guide fixtures and the shipped site data;
// src/style-guide/chrome.md overrides parts of `site` for its own page only.
let result;
const pages = {};

before(async () => {
  result = await build({ fixtures: true });
  for (const [name, file] of Object.entries({
    home: "index.html",
    about: "about/index.html",
    chrome: "style-guide/chrome/index.html",
    wide: "style-guide/wide/index.html",
  })) {
    pages[name] = await readFile(path.join(result.outputDir, file), "utf8");
  }
});

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

/** Returns the markup of the first `<tag …>…</tag>` whose opening tag matches `attrs`. */
function element(html, tag, attrs = "") {
  const match = new RegExp(`<${tag}\\b[^>]*${attrs}[^>]*>[\\s\\S]*?</${tag}>`).exec(html);
  assert.ok(match, `no <${tag}> matching ${attrs || "anything"}`);
  return match[0];
}

/** Returns the opening tags of the nav links, keyed by href. */
function navLinks(html) {
  const nav = element(html, "nav", 'class="site-nav"');
  return Object.fromEntries([...nav.matchAll(/<a href="([^"]*)"[^>]*>/g)].map(([tag, href]) => [href, tag]));
}

/** Returns the text of each footer copyright row. */
function copyrightRows(html) {
  return [...html.matchAll(/<p class="footer-row copyright">[\s\S]*?<span>([^<]*)<\/span>\s*<\/p>/g)].map(
    ([, text]) => text,
  );
}

test("every page declares lang en-US and contains no script element but the color-scheme toggle's", async () => {
  const html = result.files.filter((file) => file.endsWith(".html"));
  assert.ok(html.length >= 5, `pages: ${html.join(", ")}`);
  for (const file of html) {
    const source = await readFile(path.join(result.outputDir, file), "utf8");
    assert.match(source, /^<!doctype html>\n<html lang="en-US">/, file);
    assert.doesNotMatch(withoutColorSchemeScript(source, file), /<script/i, file);
  }
});

test("the home page title is the site title; other pages append it", () => {
  assert.match(pages.home, new RegExp(`<title>${TITLE}</title>`));
  assert.match(pages.about, new RegExp(`<title>About - ${TITLE}</title>`));
  assert.match(pages.chrome, new RegExp(`<title>Style guide: site chrome - ${TITLE}</title>`));
});

test("the meta description comes from the page and is omitted when empty", () => {
  assert.match(
    pages.chrome,
    /<meta name="description" content="Fixture for the header, the footer, and the page title\.">/,
  );
  assert.equal(site.description, "");
  assert.doesNotMatch(pages.about, /<meta name="description"/);
});

test("the favicon link is rendered only when site.favicon is set", () => {
  assert.equal(site.favicon, "");
  assert.doesNotMatch(pages.about, /rel="icon"/);
  assert.match(pages.chrome, /<link rel="icon" href="data:,">/);
});

test("pages wrap header, article, and footer in the container", () => {
  for (const html of Object.values(pages)) {
    assert.match(
      html,
      /<div class="tufte-container( wide)?">\n<header class="site-header">[\s\S]*<hr class="header-divider">\s*<main class="tufte-article">[\s\S]*<\/main>\s*<hr class="footer-divider">\s*<footer class="site-footer">[\s\S]*<\/footer>\s*<\/div>\s*<\/body>/,
    );
  }
});

test("wide: true adds the wide class to the container", () => {
  assert.match(pages.wide, /<div class="tufte-container wide">/);
  for (const name of ["home", "about", "chrome"]) {
    assert.match(pages[name], /<div class="tufte-container">/, name);
  }
});

test("the header shows the site title, and the tagline only when set", async (t) => {
  assert.match(pages.about, new RegExp(`<a class="site-title" href="/">${TITLE}</a>`));
  assert.match(pages.chrome, /<p class="site-description">A tagline set in italics under the site title<\/p>/);

  // Without a tagline, the header has no empty paragraph.
  const input = await fixtureInput(t, {
    "untagged.md": "---\nlayout: layouts/page.njk\ntitle: Untagged\nsite:\n  tagline: \"\"\n---\n\nBody.\n",
  });
  const fixture = await buildFixture(t, input);
  const html = await readFile(path.join(fixture.outputDir, "untagged/index.html"), "utf8");
  assert.match(html, new RegExp(`<a class="site-title" href="/">${TITLE}</a>`));
  assert.doesNotMatch(html, /site-description/);
});

test("the default nav has HOME, POSTS, and ABOUT with glyphs, and no /links/ entry", () => {
  const nav = element(pages.home, "nav", 'class="site-nav"');
  const items = [...nav.matchAll(/<a href="([^"]*)"[^>]*><svg class="nav-icon"[^>]*><path d="[^"]+"><\/path><\/svg>([^<]+)<\/a>/g)];
  assert.deepEqual(
    items.map(([, href, label]) => [href, label]),
    [
      ["/", "HOME"],
      ["/archive/", "POSTS"],
      ["/about/", "ABOUT"],
    ],
  );
  assert.doesNotMatch(nav, /links/);
});

test("the active class marks exactly the current page's nav link", () => {
  const expected = {
    home: "/",
    about: "/about/",
    // The fixture's nav entry has no trailing slash; its URL has one.
    chrome: "/style-guide/chrome",
  };
  for (const [name, activeHref] of Object.entries(expected)) {
    const links = navLinks(pages[name]);
    assert.ok(activeHref in links, `${name}: no link to ${activeHref}`);
    for (const [href, tag] of Object.entries(links)) {
      assert.equal(tag.includes('class="active"'), href === activeHref, `${name}: ${tag}`);
    }
  }
  // A page that is not in the nav has no active link.
  assert.doesNotMatch(element(pages.wide, "nav", 'class="site-nav"'), /active/);
});

test("the default copyright row is the build year and the site title", () => {
  assert.equal(site.footer.copyright, "");
  assert.deepEqual(copyrightRows(pages.about), [`${new Date().getFullYear()} ${escapeNunjucks(site.title)}.`]);
});

/** Returns the path data of each footer copyright row's glyph ("" when empty). */
function copyrightGlyphs(html) {
  return [...html.matchAll(/<p class="footer-row copyright">\s*<span class="footer-glyph">(?:<svg [^>]*><path d="([^"]+)"><\/path><\/svg>)?<\/span>/g)].map(
    ([, d]) => d ?? "",
  );
}

// The `copyright` glyph's path data in icon.njk.
const COPYRIGHT_GLYPH = "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20z M14.7 9.3a3.8 3.8 0 1 0 0 5.4";

test("an array copyright produces one row per entry, each with the copyright glyph", () => {
  const rows = copyrightRows(pages.chrome);
  assert.equal(rows.length, 2);
  assert.match(rows[0], /^The first copyright row/);
  assert.equal(rows[1], "The second copyright row.");
  assert.equal(copyrightGlyphs(pages.chrome).length, 2);
});

test("an unknown copyrightIcon falls back to the copyright glyph", () => {
  assert.deepEqual(copyrightGlyphs(pages.about), [COPYRIGHT_GLYPH]);
  // src/style-guide/chrome.md sets `copyrightIcon: cc`, which is not included.
  assert.deepEqual(copyrightGlyphs(pages.chrome), [COPYRIGHT_GLYPH, COPYRIGHT_GLYPH]);
});

test("external footer links open in a new tab; other links do not", () => {
  const links = element(pages.chrome, "ul", 'class="footer-links"');
  const tags = Object.fromEntries([...links.matchAll(/<a href="([^"]*)"([^>]*)>/g)].map(([, href, rest]) => [href, rest]));
  assert.deepEqual(tags, {
    "https://example.com/": ' target="_blank" rel="noopener noreferrer"',
    "mailto:someone@example.com": "",
    "/about/": "",
  });
  // Each row keeps its glyph column, even without a glyph.
  assert.equal(links.match(/<span class="footer-glyph"><\/span>\s*<span class="footer-label">/g)?.length, 3);
});

test("the footer has no link list when site.footer.links is empty", () => {
  assert.deepEqual(site.footer.links, []);
  assert.doesNotMatch(pages.about, /footer-links/);
});

test("the credit row links to Eleventy and Tufte CSS in new tabs", () => {
  const credit = element(pages.about, "p", 'class="footer-row credit"');
  assert.match(credit, /<span class="footer-glyph"><svg /);
  assert.match(
    credit,
    /<span>Built with <a href="https:\/\/www\.11ty\.dev\/" target="_blank" rel="noopener noreferrer">Eleventy<\/a>, inspired by <a href="https:\/\/edwardtufte\.github\.io\/tufte-css\/" target="_blank" rel="noopener noreferrer">Tufte CSS<\/a><\/span>/,
  );
});

test("a page's h1 and subtitle are direct children of the article, before the prose body", () => {
  assert.match(
    pages.about,
    /<main class="tufte-article">\n<h1>About<\/h1>\n<p class="page-subtitle">A placeholder subtitle<\/p>\n<div class="prose prose-lg max-w-none">/,
  );
  // Without a subtitle, the prose body follows the h1.
  assert.match(pages.wide, /<h1>Style guide: wide page<\/h1>\n<div class="prose prose-lg max-w-none">/);
});

test("copyrightLines normalizes strings and arrays and defaults to the year and title", () => {
  assert.deepEqual(copyrightLines("2020 Me.", "Site", 2030), ["2020 Me."]);
  assert.deepEqual(copyrightLines(["One.", "", "Two."], "Site", 2030), ["One.", "Two."]);
  assert.deepEqual(copyrightLines("", "Site", 2030), ["2030 Site."]);
  assert.deepEqual(copyrightLines([], "Site", 2030), ["2030 Site."]);
  assert.deepEqual(copyrightLines(undefined, "Site", 2030), ["2030 Site."]);
  assert.deepEqual(copyrightLines("", "Site"), [`${new Date().getFullYear()} Site.`]);
});

test("a page without a title renders no empty h1", async (t) => {
  const input = await fixtureInput(t, {
    "untitled.md": "---\nlayout: layouts/page.njk\nsubtitle: Only a subtitle\n---\n\nBody.\n",
  });
  const fixture = await buildFixture(t, input);

  const html = await readFile(path.join(fixture.outputDir, "untitled/index.html"), "utf8");
  assert.doesNotMatch(html, /<h1/);
  assert.match(html, /<main class="tufte-article">\n<p class="page-subtitle">Only a subtitle<\/p>\n<div class="prose/);
  assert.match(html, new RegExp(`<title>${TITLE}</title>`));
});

/** Returns the glyph names defined in partials/icon.njk. */
async function definedGlyphs() {
  const source = await readFile(path.join(projectRoot, "src/_includes/partials/icon.njk"), "utf8");
  const block = /\{%-? set glyphs = \{([\s\S]*?)\} -?%\}/.exec(source);
  assert.ok(block, "no glyphs object in icon.njk");
  return [...block[1].matchAll(/^ {2}(\w+): \{/gm)].map(([, name]) => name).sort();
}

test("the nav ends with the color-scheme toggle, hidden until its script runs", () => {
  const nav = element(pages.home, "nav", 'class="site-nav"');
  assert.match(
    nav,
    /<\/ul>\n {4}<button type="button" class="scheme-toggle" aria-label="Dark mode" title="Dark mode" aria-pressed="false" hidden(="")?><svg class="nav-icon" [^>]*><path d="[^"]+" fill="currentColor" stroke="none"><\/path><path d="[^"]+"><\/path><\/svg><\/button>\n {2}<\/nav>$/,
  );
  assert.equal(site.text.darkMode, "Dark mode");
});

test("icon.njk defines the glyphs the shipped site data uses", async () => {
  // `contrast` is the color-scheme toggle's glyph. Users may add
  // glyphs, so further glyphs are allowed.
  const used = new Set(["credit", "contrast", site.footer.copyrightIcon]);
  for (const item of [...site.nav, ...site.footer.links]) {
    if (item.icon) used.add(item.icon);
  }
  const defined = await definedGlyphs();
  assert.deepEqual([...used].filter((name) => !defined.includes(name)), []);
});
