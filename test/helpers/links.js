import { readFile } from "node:fs/promises";
import path from "node:path";

/** `href` and `src` attribute values, double-quoted as Eleventy writes them. */
const LINK = /\s(?:href|src)="([^"]*)"/g;

/** Links that leave the site or stay on the page; they are not checked. */
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

/** The URL path a built file is served at: "a/index.html" → "/a/". */
function servedPath(file) {
  return `/${file}`.replace(/(^|\/)index\.html$/, "$1");
}

/**
 * Returns the internal links in the built HTML pages and stylesheets whose
 * target is not a built file, as `{ page, link }`: `href` and `src` values in
 * HTML, and `url()` and `@import` in CSS. A link resolves when its path,
 * relative to the page, names a file, or a directory with an `index.html` (a
 * static host serves `/about` and `/about/` from `about/index.html`). Query
 * strings and fragments are ignored; external, `data:`, `mailto:`, and
 * `#fragment` links are not checked. A link that cannot be decoded (a
 * malformed percent sequence) is broken.
 *
 * With `pathPrefix` (normalized, for example "/blog/"), the output is served
 * under that path, as a build with `PATH_PREFIX` expects: a link resolves only
 * inside the prefix, so a root-absolute `/about/` is broken.
 *
 * @param {string} outputDir
 * @param {string[]} files Built files relative to `outputDir`, POSIX-separated.
 * @param {{ pathPrefix?: string }} [options]
 * @returns {Promise<{ page: string, link: string }[]>}
 */
export async function brokenLinks(outputDir, files, { pathPrefix = "/" } = {}) {
  const built = new Set(files);
  const broken = [];
  for (const page of files.filter((file) => /\.(html|css)$/.test(file))) {
    const text = await readFile(path.join(outputDir, page), "utf8");
    const values = page.endsWith(".css") ? cssUrls(text) : [...text.matchAll(LINK)].map(([, value]) => value);
    const base = `https://site.invalid${pathPrefix.slice(0, -1)}${servedPath(page)}`;
    for (const value of values) {
      const link = value.replaceAll("&amp;", "&");
      if (link === "" || EXTERNAL.test(link)) continue;
      let target;
      try {
        target = decodeURIComponent(new URL(link, base).pathname);
      } catch {
        // A malformed URL or percent sequence ("/100%-done/") names no file.
        broken.push({ page, link: value });
        continue;
      }
      if (!target.startsWith(pathPrefix)) {
        broken.push({ page, link: value });
        continue;
      }
      target = target.slice(pathPrefix.length);
      const candidates = target === "" || target.endsWith("/") ? [`${target}index.html`] : [target, `${target}/index.html`];
      if (!candidates.some((candidate) => built.has(candidate))) broken.push({ page, link: value });
    }
  }
  return broken;
}

/** A URL that names another origin: a scheme other than `data:`, or `//host`. */
const REMOTE = /^\s*(?:(?!data:)[a-z][a-z0-9+.-]*:|\/\/)/i;

/** An attribute value: double-quoted, single-quoted, or unquoted. */
const VALUE = String.raw`\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))`;

/** Attributes through which an element other than `<a>` loads a resource. */
const RESOURCE_ATTRIBUTE = new RegExp(String.raw`\s(?:src|srcset|poster|data|href|xlink:href)` + VALUE, "gi");

/** The `style` attribute. */
const STYLE_ATTRIBUTE = new RegExp(String.raw`\sstyle` + VALUE, "gi");

/** The `rel` attribute. */
const REL_ATTRIBUTE = new RegExp(String.raw`\srel` + VALUE, "gi");

/** `<link>` relations that name a page or file without loading it. */
const LINK_RELATIONS = new Set(["canonical", "alternate", "image_src"]);

/**
 * Whether an element only links to its target: `<a>`, `<area>`, and a
 * `<link>` whose every relation is in `LINK_RELATIONS` (`rel="alternate
 * stylesheet"` loads a stylesheet).
 */
function linksOnly(name, attributes) {
  if (/^(a|area)$/i.test(name)) return true;
  if (!/^link$/i.test(name)) return false;
  const relations = (attributeValues(attributes, REL_ATTRIBUTE)[0] ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return relations.length > 0 && relations.every((relation) => LINK_RELATIONS.has(relation));
}

/** The values of the attributes that `pattern` matches, however quoted. */
function attributeValues(attributes, pattern) {
  return [...attributes.matchAll(pattern)].map((match) => match[1] ?? match[2] ?? match[3]);
}

/** `url(…)` and `@import "…"` in CSS. */
const CSS_URL = /url\(\s*(['"]?)(.*?)\1\s*\)|@import\s+(['"])(.*?)\3/gi;

/** The URLs that CSS text loads. */
function cssUrls(css) {
  return [...css.matchAll(CSS_URL)].map((match) => match[2] ?? match[4]);
}

/**
 * Returns the resources in the built HTML, SVG, and CSS files that would load
 * from another origin (a CDN, for example), as `{ file, url }`: element
 * attributes that fetch something (`src`, `srcset`, `href` on any element but
 * `<a>`, `<area>`, and a canonical, alternate, or image_src `<link>`, …), and
 * `url()` and `@import` in stylesheets, `<style>` elements, and `style`
 * attributes. Links to other sites are not resources.
 * `data:` URLs are local.
 *
 * @param {string} outputDir
 * @param {string[]} files Built files relative to `outputDir`, POSIX-separated.
 * @returns {Promise<{ file: string, url: string }[]>}
 */
export async function remoteResources(outputDir, files) {
  const remote = [];
  for (const file of files) {
    const extension = path.extname(file);
    if (![".html", ".svg", ".css"].includes(extension)) continue;
    const text = await readFile(path.join(outputDir, file), "utf8");
    const urls = [];
    if (extension === ".css") {
      urls.push(...cssUrls(text));
    } else {
      for (const [, name, attributes] of text.matchAll(/<([a-z][\w:-]*)\b([^>]*)>/gi)) {
        if (!linksOnly(name, attributes)) {
          for (const value of attributeValues(attributes, RESOURCE_ATTRIBUTE)) {
            urls.push(...value.split(",").map((candidate) => candidate.trim().split(/\s+/)[0]));
          }
        }
        for (const style of attributeValues(attributes, STYLE_ATTRIBUTE)) urls.push(...cssUrls(style));
      }
      for (const [, css] of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) urls.push(...cssUrls(css));
    }
    for (const url of urls) {
      if (REMOTE.test(url.replaceAll("&amp;", "&"))) remote.push({ file, url });
    }
  }
  return remote;
}
