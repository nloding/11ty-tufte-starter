import markdownItKatex from "@vscode/markdown-it-katex";
import katex from "katex";
import anchor from "markdown-it-anchor";
import { shiki } from "./shiki.js";

/**
 * Markdown settings. Amends Eleventy's own markdown-it
 * instance, so Eleventy's defaults (for example, indented code blocks
 * disabled) still apply. Tables and strikethrough are built into markdown-it.
 */

/** markdown-it options. */
export const options = {
  // Raw HTML in posts and in shortcode output.
  html: true,
  // Curly quotes, dashes, and ellipses.
  typographer: true,
  // No GFM autolinks: write links explicitly.
  linkify: false,
};

/**
 * A heading's id: the heading text in lower case, without the
 * characters that are not letters, marks, numbers, connector punctuation,
 * hyphens, or whitespace, and with each whitespace character replaced by a
 * hyphen. Non-ASCII letters are kept, not percent-encoded. A heading with no
 * such character gets "section". markdown-it-anchor makes the result unique
 * on the page by appending "-1", "-2", ….
 *
 * @param {string} title The heading's text, without markup.
 * @returns {string}
 */
export function slugify(title) {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\s-]/gu, "")
    .replace(/\s/gu, "-");
  return slug || "section";
}

/** markdown-it-anchor options: ids only, no permalink symbols. */
export const anchorOptions = {
  slugify,
  tabIndex: false,
};

/**
 * KaTeX options for `$…$` and `$$…$$`. The plugin
 * renders with this `katex`, the package whose CSS and fonts the build copies
 * to /assets/katex/, rather than with whichever copy it resolves itself.
 * With `throwOnError: false`, KaTeX renders invalid LaTeX as its visible
 * error markup (the source in red, the message in `title`) instead of
 * throwing.
 */
export const katexOptions = { katex, throwOnError: false };

/**
 * The text of line `line` of a markdown-it block state, without its
 * indentation and trailing whitespace.
 *
 * @param {any} state
 * @param {number} line
 */
function lineText(state, line) {
  return state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]).trimEnd();
}

/**
 * Build-time math: @vscode/markdown-it-katex with three changes.
 *
 * 1. The plugin skips a `$` whose preceding token is an opening inline HTML
 *    tag, so that math inside raw HTML stays literal. Text not yet pushed as
 *    a token does not count, so this skipped all math inside a sidenote's or
 *    margin note's `<span>`. A rule ahead of the plugin's pushes an empty
 *    text token before such a `$` (pushing a token first pushes any pending
 *    text), so the preceding token is never the tag and the math renders.
 * 2. `$$…$$` within a line renders as inline math. The plugin rendered it
 *    as a display block in a `<p>`, nested inside the surrounding one.
 * 3. The plugin's block rule is wrapped. A line that starts with `$$…$$`
 *    followed by text is left to the paragraph, where (2) renders it inline;
 *    the plugin would have searched the following lines for a closing `$$`,
 *    across blank lines, and turned the rest of the document into one
 *    formula. A line that is only `$$…$$` is a display block, also with
 *    trailing whitespace, which the plugin mistook for an opening line.
 *    Display math opened by `$$` that is never closed, or whose closing line
 *    has text after the `$$`, which the plugin dropped, fails the build.
 *
 * @param {import("markdown-it").default} md
 */
export function math(md) {
  md.use(markdownItKatex.default, katexOptions);

  // markdown-it's Ruler has no public getter; __find__ and __rules__ are its
  // internal index (stable through markdown-it 14). Fail loudly if missing.
  const index = md.block.ruler.__find__("math_block");
  if (index < 0) throw new Error("@vscode/markdown-it-katex registered no math_block rule");
  const { fn: displayMath, alt } = md.block.ruler.__rules__[index];
  md.block.ruler.at(
    "math_block",
    (state, start, end, silent) => {
      const line = lineText(state, start);
      if (!line.startsWith("$$")) return false;
      const closing = line.indexOf("$$", 2);
      if (closing >= 0) {
        // Text after the closing `$$`: a paragraph with inline math.
        if (closing !== line.length - 2) return false;
        if (!silent) {
          const token = state.push("math_block", "math", 0);
          token.block = true;
          token.content = line.slice(2, -2).trim();
          token.map = [start, start + 1];
          token.markup = "$$";
        }
        state.line = start + 1;
        return true;
      }
      if (!displayMath(state, start, end, silent)) return false;
      if (silent) return true;
      const last = state.line - 1;
      const closingLine = last < end ? lineText(state, last) : "";
      const page = state.env?.page?.inputPath ?? "a Markdown page";
      if (!closingLine.includes("$$")) {
        throw new Error(`Display math in ${page} opened by "${line}" has no closing $$.`);
      }
      if (!closingLine.endsWith("$$")) {
        throw new Error(
          `Display math in ${page} closes on "${closingLine}": the text after $$ would be dropped. Put it on its own line.`,
        );
      }
      return true;
    },
    { alt },
  );

  md.inline.ruler.before("math_inline", "math_after_inline_html", (state, silent) => {
    if (!silent && state.src[state.pos] === "$" && state.tokens.at(-1)?.type === "html_inline") {
      state.push("text", "", 0);
    }
    return false;
  });
  // The plugin's inline `$$` rule emits `math_block` tokens, which render as
  // display blocks; within a paragraph's inline tokens, render them inline.
  md.core.ruler.after("inline", "math_block_in_line", (state) => {
    for (const token of state.tokens) {
      for (const child of token.children ?? []) {
        if (child.type === "math_block") child.type = "math_inline";
      }
    }
  });
}

/**
 * Asynchronous, because the Shiki highlighter must exist before Markdown
 * renders; Eleventy awaits async plugins.
 *
 * @param {import("@11ty/eleventy").UserConfig} eleventyConfig
 */
export default async function markdown(eleventyConfig) {
  const highlight = await shiki();
  eleventyConfig.amendLibrary("md", (md) =>
    md.set(options).use(highlight).use(math).use(anchor, anchorOptions),
  );
}
