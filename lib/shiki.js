import { fromHighlighter } from "@shikijs/markdown-it/core";
import { transformerNotationHighlight } from "@shikijs/transformers";
import { createHighlighter, isSpecialLang } from "shiki";
import { shikiMetaTransformer } from "./shiki-meta-transformer.js";

// Build-time code highlighting with Shiki.

/**
 * The light and dark themes. Light is the default: its colors are
 * inline `color` styles, and the dark theme's are `--shiki-dark*` variables,
 * which color-schemes.css applies in the dark scheme.
 */
export const THEMES = { light: "github-light", dark: "github-dark" };

/**
 * Token colors below WCAG AA's 4.5:1.
 *
 * github-dark colors its comments #6a737d, 3.8:1 against the dark page
 * background. They take #959da5 instead, the theme's own
 * `descriptionForeground`, which has 6.7:1 there and 5.0:1 on a highlighted
 * line.
 *
 * github-light's red, orange, green, and comment grey fall below 4.5:1 on the
 * light page background, the mobile note background, or a highlighted line.
 * Each takes a darker shade of the same hue, at least 4.6:1 on all three.
 */
export const COLOR_REPLACEMENTS = {
  "github-dark": { "#6a737d": "#959da5" },
  "github-light": {
    "#d73a49": "#c62d3d",
    "#e36209": "#bc4c00",
    "#22863a": "#1e7b34",
    "#6a737d": "#5e6670",
  },
};

/**
 * Preloaded languages, with their aliases (`js`, `sh`, `md`, …). `text` and
 * `txt` are built into Shiki and need no grammar. Fences in any other language
 * render as plain text with a warning; add the language here to highlight it.
 */
export const LANGUAGES = [
  "js",
  "ts",
  "jsx",
  "tsx",
  "json",
  "go",
  "bash",
  "shell",
  "css",
  "html",
  "xml",
  "yaml",
  "md",
  "python",
  "rust",
  "sql",
  "dockerfile",
  "jinja",
];

/**
 * Fence names for languages Shiki has no grammar for, mapped to a loaded one.
 * Nunjucks follows Jinja's syntax; `jinja-html`, which the `jinja` grammar
 * loads, also colors the HTML around the tags.
 */
export const LANGUAGE_ALIASES = { nunjucks: "jinja-html", njk: "jinja-html" };

/** The fence names the unknown-language warning lists. */
export const KNOWN_LANGUAGES = [...LANGUAGES, ...Object.keys(LANGUAGE_ALIASES)];

/** Shared by every build in a process: Shiki warns about many instances. */
let highlighter;

/**
 * Creates a markdown-it plugin that highlights fences with Shiki. The fence's
 * text after the language (its meta string) reaches the transformers as
 * `this.options.meta.__raw`.
 *
 * @param {{ warn?: (message: string) => void }} [options] `warn` receives the
 *   warning for a fence in an unknown language.
 * @returns {Promise<(md: import("markdown-it").default) => void>}
 */
export async function shiki({ warn = console.warn } = {}) {
  highlighter ??= createHighlighter({
    themes: Object.values(THEMES),
    langs: LANGUAGES,
    langAlias: LANGUAGE_ALIASES,
  });
  const instance = await highlighter;
  const loaded = new Set(instance.getLoadedLanguages());
  const highlight = fromHighlighter(instance, {
    themes: THEMES,
    defaultColor: "light",
    colorReplacements: COLOR_REPLACEMENTS,
    fallbackLanguage: "text",
    transformers: [transformerNotationHighlight(), shikiMetaTransformer()],
  });
  return (md) => {
    md.use(highlight);
    const render = md.options.highlight;
    md.options.highlight = (code, lang, attrs) => {
      if (lang && !loaded.has(lang) && !isSpecialLang(lang)) {
        warn(`Code fence in unknown language "${lang}": rendered as plain text. Known: ${KNOWN_LANGUAGES.join(", ")}.`);
      }
      return render(code, lang, attrs);
    };
  };
}
