/**
 * Directory data for posts: defaults, draft handling, and front matter
 * validation.
 *
 * Adapted from tufte-like-astro-blog (MIT License; see THIRD_PARTY_NOTICES.md).
 */

/** Optional fields and their checks. Unknown keys are allowed. */
const FIELDS = {
  subtitle: "string",
  description: "string",
  // The link-preview image (og:image): relative to the post, or root-relative.
  image: "string",
  ai: "string",
  categories: "list",
  tags: "list",
  toc: "boolean",
  math: "boolean",
  draft: "boolean",
  wide: "boolean",
};

const EXPECTED = {
  string: "a string",
  list: "a list of non-empty strings",
  boolean: "true or false",
};

const CHECKS = {
  string: (value) => typeof value === "string",
  list: (value) => Array.isArray(value) && value.every((item) => typeof item === "string" && item.trim() !== ""),
  boolean: (value) => typeof value === "boolean",
};

/**
 * Validates a post's data (`eleventyDataSchema`). Throws one error that names
 * the post's input file and lists every problem.
 *
 * Not exported: Eleventy uses a data file's default export as data only when
 * it is the sole export. Tests call it as `eleventyDataSchema`.
 *
 * @param {Record<string, any>} data
 */
function validatePost(data) {
  const problems = [];

  if (typeof data.title !== "string" || data.title.trim() === "") {
    problems.push(`"title" is ${data.title === undefined ? "missing" : "not a non-empty string"}`);
  }
  if (!(data.date instanceof Date) || Number.isNaN(data.date.getTime())) {
    problems.push(
      `"date" is ${data.date === undefined ? "missing" : "not a date"}; write it unquoted, as YYYY-MM-DD`,
    );
  }
  for (const [key, type] of Object.entries(FIELDS)) {
    if (data[key] !== undefined && !CHECKS[type](data[key])) {
      problems.push(`"${key}" must be ${EXPECTED[type]}`);
    }
  }

  if (problems.length > 0) {
    throw new Error(`Invalid post front matter in ${data.page?.inputPath}: ${problems.join("; ")}.`);
  }
}

/**
 * Whether a draft is left out of this build. Drafts render under
 * `npm start` (`serve`) but are never written by a build.
 */
function isHiddenDraft(data) {
  return data.draft === true && data.eleventy?.env?.runMode !== "serve";
}

export default {
  layout: "layouts/post.njk",
  categories: [],
  tags: [],
  toc: false,
  math: false,
  draft: false,
  wide: false,
  eleventyComputed: {
    permalink: (data) => (isHiddenDraft(data) ? false : data.permalink),
    // Drafts never appear in collections, in any run mode.
    eleventyExcludeFromCollections: (data) => data.draft === true || data.eleventyExcludeFromCollections,
  },
  eleventyDataSchema: validatePost,
};
