import site from "../fixtures/user-files/_data/site.js";

/**
 * The shipped site data, which theme tests build with (`userFilesFixture` in
 * `build.js`), rather than the user's `src/_data/site.js`.
 */
export { site };

/**
 * Text as Nunjucks autoescaping writes it into HTML, for comparing values from
 * `src/_data/site.js` with built pages.
 */
export function escapeNunjucks(text) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(text).replace(/[&<>"']/g, (char) => entities[char]);
}

/** `text`, matching itself literally inside a regular expression. */
export function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/**
 * The shipped `site.title` as it appears in built HTML, escaped for a regular
 * expression.
 */
export const TITLE = escapeRegExp(escapeNunjucks(site.title));
