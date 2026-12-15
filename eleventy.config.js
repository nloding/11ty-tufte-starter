import { HtmlBasePlugin } from "@11ty/eleventy";
import { rssPlugin } from "@11ty/eleventy-plugin-rss";
import collections from "./lib/collections.js";
import css from "./lib/css.js";
import filters from "./lib/filters.js";
import markdown from "./lib/markdown.js";
import pathPrefix from "./lib/path-prefix.js";
import shortcodes from "./lib/shortcodes.js";
import siteUrl from "./lib/site-url.js";

// Image types copied from post directories.
const POST_IMAGES = "*.{jpg,jpeg,png,gif,webp,avif,svg}";

export default async function (eleventyConfig) {
  // Content paths follow the input directory ("./src/"), so a test build with
  // another input copies its own images.
  const input = eleventyConfig.directories.input;
  eleventyConfig.addPassthroughCopy({
    "src/assets/fonts": "assets/fonts",
    "THIRD_PARTY_NOTICES.md": "THIRD_PARTY_NOTICES.txt",
    // KaTeX's stylesheet, fonts, and license, from the `katex` package that
    // renders the math, and the fonts' OFL text.
    "node_modules/katex/dist/katex.min.css": "assets/katex/katex.min.css",
    "node_modules/katex/dist/fonts": "assets/katex/fonts",
    "node_modules/katex/LICENSE": "assets/katex/LICENSE",
    "src/assets/katex/fonts/OFL.txt": "assets/katex/fonts/OFL.txt",
  });
  // Static files for the site root. `.gitkeep` keeps the empty directory in
  // git and is not copied; other dotfiles (`.well-known/`) are.
  eleventyConfig.addPassthroughCopy({ [`${input}public`]: "/" }, { filter: ["**", "!**/.gitkeep"] });
  // Co-located post images, copied only when a page references them. The
  // globs are matched against paths without a leading "./".
  const contentRoot = input.replace(/^\.\//, "");
  eleventyConfig.addPassthroughCopy(
    [`${contentRoot}posts/**/${POST_IMAGES}`, `${contentRoot}style-guide/posts/**/${POST_IMAGES}`],
    { mode: "html-relative" },
  );

  // Deployment under a subpath: `PATH_PREFIX=/blog/ npm run build`.
  // HtmlBasePlugin adds the prefix to root-absolute `href` and `src` values in
  // the HTML output; with the default "/" it changes nothing. CSS is not
  // rewritten, so stylesheets use relative URLs (fonts.css).
  eleventyConfig.addPlugin(HtmlBasePlugin);
  // The Atom feed's date filters. Absolute URLs come from Eleventy's
  // `htmlBaseUrl`, `addPathPrefixToFullUrl`, and `renderTransforms` filters,
  // which add the path prefix.
  eleventyConfig.addPlugin(rssPlugin);
  // `site.url`, or the SITE_URL environment variable, which overrides it.
  eleventyConfig.addPlugin(siteUrl, { env: process.env.SITE_URL });
  eleventyConfig.addPlugin(markdown);
  eleventyConfig.addPlugin(shortcodes);
  eleventyConfig.addPlugin(css);
  eleventyConfig.addPlugin(filters);
  eleventyConfig.addPlugin(collections);

  // Fixture pages render under `npm start` and in tests, never in a build.
  if (process.env.ELEVENTY_RUN_MODE !== "serve" && process.env.TUFTE_FIXTURES !== "1") {
    eleventyConfig.ignores.add(`${contentRoot}style-guide/**`);
  }
  // Invalid front matter fails the build; only a test builds this fixture.
  eleventyConfig.ignores.add(`${contentRoot}style-guide/posts/invalid/**`);

  // Returned rather than exported, so that each build reads the environment
  // when it loads the config (tests build with and without a prefix in one
  // process). Plugins run after this function, so HtmlBasePlugin sees it.
  return { pathPrefix: pathPrefix(process.env.PATH_PREFIX) };
}

// Exported rather than returned, so that `eleventyConfig.directories` already
// holds the input directory while the function above runs.
export const config = {
  dir: {
    input: "src",
    output: "_site",
    includes: "_includes",
    data: "_data",
  },
  markdownTemplateEngine: "njk",
  htmlTemplateEngine: "njk",
};
