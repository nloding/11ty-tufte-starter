import tailwindcss from "@tailwindcss/postcss";
import postcss from "postcss";

/**
 * Compiles `.css` templates with Tailwind CSS v4 inside the Eleventy build.
 * Only `src/assets/css/site.css` is a template; the partials under
 * `src/_includes/css/` are pulled in through `@import` and are never written
 * on their own.
 *
 * @param {import("@11ty/eleventy").UserConfig} eleventyConfig
 */
export default function css(eleventyConfig) {
  eleventyConfig.addTemplateFormats("css");
  eleventyConfig.addExtension("css", {
    outputFileExtension: "css",
    compile(inputContent, inputPath) {
      // PostCSS runs at render time, so a rebuild triggered by a changed
      // partial recompiles even though the entry file itself is unchanged.
      return async () => {
        // Always optimize, so that the output does not depend on NODE_ENV:
        // Lightning CSS flattens nesting and adds vendor prefixes.
        // Minification stays off for readability.
        const plugin = tailwindcss({ optimize: { minify: false } });
        const result = await postcss([plugin]).process(inputContent, { from: inputPath });
        return result.css;
      };
    },
  });
  eleventyConfig.addWatchTarget("src/_includes/css/");
}
