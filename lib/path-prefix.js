/**
 * Normalizes the `PATH_PREFIX` environment variable into Eleventy's
 * `pathPrefix`: unset or empty is "/", and a missing leading or trailing
 * slash is added ("blog" → "/blog/"). Repeated slashes collapse.
 *
 * A value that is not a plain URL path (a full URL, a query, a fragment,
 * whitespace, a backslash, or a "." or ".." segment) fails the build rather
 * than producing broken links.
 *
 * @param {string | undefined} value
 * @returns {string}
 */
export default function pathPrefix(value) {
  const prefix = (value ?? "").trim();
  const segments = prefix.split("/").filter(Boolean);
  if (/[\s:?#\\]/.test(prefix) || segments.some((segment) => segment === "." || segment === "..")) {
    throw new Error(`PATH_PREFIX must be a URL path such as /blog/, not ${JSON.stringify(value)}.`);
  }
  return segments.length ? `/${segments.join("/")}/` : "/";
}
