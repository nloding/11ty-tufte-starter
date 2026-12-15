import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import pathPrefix from "../lib/path-prefix.js";
import { build } from "./helpers/build.js";
import { brokenLinks } from "./helpers/links.js";

// Deployment under a subpath.

test("pathPrefix defaults to / and adds missing slashes", () => {
  for (const value of [undefined, "", "  ", "/", "//"]) assert.equal(pathPrefix(value), "/", String(value));
  for (const value of ["blog", "/blog", "blog/", "/blog/", " /blog/ ", "//blog//"]) {
    assert.equal(pathPrefix(value), "/blog/", value);
  }
  assert.equal(pathPrefix("a/b"), "/a/b/");
  assert.equal(pathPrefix("/my-site.v2/"), "/my-site.v2/");
});

test("pathPrefix rejects values that are not a URL path", () => {
  for (const value of ["https://example.com/blog/", "/blog?x", "/blog#top", "/my blog/", "\\blog", "/a/../b", "./blog"]) {
    assert.throws(() => pathPrefix(value), /^Error: PATH_PREFIX must be a URL path such as \/blog\/, not /, value);
  }
});

test("an invalid PATH_PREFIX fails the build, naming the variable", async () => {
  await assert.rejects(build({ pathPrefix: "https://example.com/blog/", dryRun: true }), (error) => {
    let cause = error;
    while (cause && !/PATH_PREFIX/.test(cause.message)) cause = cause.originalError ?? cause.cause;
    assert.ok(cause, String(error));
    return true;
  });
});

/**
 * The production build of the user's site and the fixture build (the theme's
 * style-guide pages, with the shipped user files), prefixed.
 */
let result;
let fixtures;

before(async () => {
  // Unnormalized, as a user or `actions/configure-pages` may set it.
  result = await build({ pathPrefix: "blog" });
  fixtures = await build({ fixtures: true, pathPrefix: "/blog" });
});

after(async () => {
  for (const site of [result, fixtures]) if (site) await rm(site.outputDir, { recursive: true, force: true });
});

/** The `href` and `src` values of a built page. */
async function links(file, site = result) {
  const html = await readFile(path.join(site.outputDir, file), "utf8");
  return [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map(([, value]) => value);
}

test("with PATH_PREFIX, every root-absolute href and src is under the prefix", async () => {
  for (const site of [result, fixtures]) {
    const pages = site.files.filter((file) => file.endsWith(".html"));
    let rootAbsolute = 0;
    for (const page of pages) {
      for (const link of await links(page, site)) {
        if (!link.startsWith("/") || link.startsWith("//")) continue;
        rootAbsolute += 1;
        assert.ok(link.startsWith("/blog/"), `${page}: ${link}`);
      }
    }
    assert.ok(rootAbsolute > pages.length, `${rootAbsolute} root-absolute links in ${pages.length} pages`);
  }
  assert.ok(fixtures.files.some((file) => file.startsWith("style-guide/")));
});

test("with PATH_PREFIX, every internal link, image, and stylesheet URL resolves under the prefix", async () => {
  assert.deepEqual(await brokenLinks(result.outputDir, result.files, { pathPrefix: "/blog/" }), []);
});

test("with PATH_PREFIX, the font URLs in the stylesheet resolve under the prefix", async () => {
  const css = await readFile(path.join(fixtures.outputDir, "assets/css/site.css"), "utf8");
  const fonts = [...css.matchAll(/url\("([^"]+\.woff2)"\)/g)].map(([, url]) => url);
  assert.equal(fonts.length, 7);
  for (const url of fonts) {
    const served = new URL(url, "https://site.invalid/blog/assets/css/site.css").pathname;
    assert.ok(served.startsWith("/blog/"), url);
    assert.ok(fixtures.files.includes(served.slice("/blog/".length)), `${url} is not in the build output`);
  }
});

test("with PATH_PREFIX, the 404 page uses only absolute, prefixed URLs", async () => {
  // Hosts serve it at any missing path, so a relative URL would break.
  for (const site of [result, fixtures]) {
    const internal = (await links("404.html", site)).filter((link) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(link));
    assert.ok(internal.includes("/blog/assets/css/site.css") && internal.includes("/blog/"), internal.join(", "));
    for (const link of internal) assert.ok(link.startsWith("/blog/"), link);
  }
  assert.ok((await links("404.html", fixtures)).includes("/blog/archive/"));
});

test("with PATH_PREFIX, the header still marks the current page", async () => {
  const html = await readFile(path.join(fixtures.outputDir, "archive/index.html"), "utf8");
  assert.match(html, /<a href="\/blog\/archive\/" class="active"/);
});
