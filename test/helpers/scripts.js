import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { projectRoot } from "./build.js";

/** The color-scheme toggle's source, the site's only client JavaScript. */
export const colorSchemeSource = readFileSync(path.join(projectRoot, "src/_includes/js/color-scheme.js"), "utf8");

/** The `<script>` element that base.njk inlines in every page's head. */
export const colorSchemeScript = `<script>\n${colorSchemeSource}</script>`;

/**
 * Returns a page without its color-scheme script, so that a test can check
 * that the page has no other script. Fails unless the page contains the
 * script exactly once, unchanged.
 */
export function withoutColorSchemeScript(html, message = "") {
  const parts = html.split(colorSchemeScript);
  assert.equal(parts.length, 2, `${message}: the color-scheme script is not present exactly once`);
  return parts.join("");
}
