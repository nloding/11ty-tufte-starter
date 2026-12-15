/**
 * The site's deployed origin, `site.url`, or the
 * `SITE_URL` environment variable that overrides it, and the
 * filters that build absolute URLs from it.
 */

const SITE_URL_FIELD = "site.url in src/_data/site.js";

/**
 * Validates `site.url`, or another setting named by `name`, and returns its
 * origin, for example "https://example.com", or "" when it is empty. A
 * trailing slash is allowed. Anything else (another scheme, a path, a query,
 * a fragment, or credentials) throws an error naming the setting.
 *
 * @param {unknown} value
 * @param {string} [name]
 * @returns {string}
 */
export function siteOrigin(value, name = SITE_URL_FIELD) {
  if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) return "";
  const fail = () => {
    throw new Error(
      `${name} must be empty or the site's origin, such as https://example.com, with no path (set PATH_PREFIX for a subpath); got ${JSON.stringify(value)}.`,
    );
  };
  if (typeof value !== "string") fail();
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    fail();
  }
  const valid =
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.username === "" &&
    url.password === "" &&
    url.pathname === "/" &&
    url.search === "" &&
    url.hash === "" &&
    // `new URL` drops an empty query or fragment ("https://example.com/?").
    !/[?#]/.test(value);
  if (!valid) fail();
  return url.origin;
}

/** The warning printed once per build when no site URL is set. */
export const EMPTY_SITE_URL_WARNING =
  "site.url in src/_data/site.js is empty and SITE_URL is not set, so the build has no feed, no sitemap, no canonical links, and no og:url or og:image. Set either to the site's origin, such as https://example.com.";

/**
 * Registers the site URL.
 *
 * - The `siteOrigin` filter: `{{ site.url | siteOrigin }}` validates
 *   `site.url` and returns the origin of `SITE_URL` when it is set, or else
 *   that of `site.url`. When both are empty, it returns "" and warns once per
 *   build.
 * - The global data `siteUrlFromEnv`, the origin of `SITE_URL` or "", for
 *   templates that need to know whether a URL is set before they render
 *   (the feed's and sitemap's permalinks).
 *
 * `SITE_URL` is passed in as `env` rather than read here, so that the config
 * reads it each time a build loads it, as it does `PATH_PREFIX`.
 *
 * @param {import("@11ty/eleventy").UserConfig} eleventyConfig
 * @param {{ env?: string, warn?: (message: string) => void }} [options]
 */
export default function siteUrl(eleventyConfig, { env, warn = console.warn } = {}) {
  const fromEnv = siteOrigin(env, "SITE_URL");
  eleventyConfig.addGlobalData("siteUrlFromEnv", fromEnv);
  let warned = false;
  eleventyConfig.on("eleventy.before", () => {
    warned = false;
  });
  eleventyConfig.addFilter("siteOrigin", (value) => {
    // Validated even when SITE_URL wins, so that a mistake in `site.url`
    // fails every build, not only those without SITE_URL.
    const fromSite = siteOrigin(value);
    const origin = fromEnv || fromSite;
    if (origin === "" && !warned) {
      warned = true;
      warn(EMPTY_SITE_URL_WARNING);
    }
    return origin;
  });
}
