/**
 * HTML escaping shared by the shortcodes.
 */

// The backtick and the dollar sign are encoded because markdown-it looks for a
// code span's closing backtick, and the math plugin for a closing `$`, in the
// raw text, across inline HTML tags: either in an attribute could close a
// code span or math opened earlier in the paragraph and swallow the tag.
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;", $: "&#36;" };

/**
 * Escapes a value for use as HTML text or as a quoted attribute value.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"'`$]/g, (character) => ENTITIES[character]);
}

/**
 * Escapes plain text that inline shortcode output places inside a Markdown
 * paragraph: as `escapeHtml`, and ASCII punctuation that Markdown,
 * markdown-it's typographer (replacements act on `+ - . ? ! , ( )`, smart
 * quotes on `" '`), or math (`$`) acts on becomes a numeric character
 * reference. markdown-it treats such references as literal text, never as
 * syntax or a replacement, so the text renders as written.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeInlineText(value) {
  return String(value).replace(/[&<>"'`\\*_[\]()!?,~\-+.#|=:$]/g, (character) =>
    ENTITIES[character] ?? `&#${character.charCodeAt(0)};`,
  );
}
