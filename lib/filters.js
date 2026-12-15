/**
 * Nunjucks filters. Each filter is exported on its own
 * for unit tests; the default export registers them all.
 */

/**
 * The footer's copyright rows. `copyright` is a string or an array
 * with one row per entry; empty entries are dropped. With no rows left, the
 * default is "<year> <title>.", where the year is the build year.
 *
 * @param {string | string[] | undefined} copyright
 * @param {string} title
 * @param {number} [year]
 * @returns {string[]}
 */
export function copyrightLines(copyright, title, year = new Date().getFullYear()) {
  const lines = [copyright].flat().filter(Boolean);
  return lines.length > 0 ? lines : [`${year} ${title}.`];
}

/**
 * `Intl.DateTimeFormat` options per date style: `short` for the home
 * list, `long` for the post header, `MM/DD` for the archive.
 */
const DATE_STYLES = {
  short: { year: "numeric", month: "short", day: "numeric" },
  long: { year: "numeric", month: "long", day: "numeric" },
  "MM/DD": { month: "2-digit", day: "2-digit" },
};

/**
 * Formats a date in UTC, so that a YAML date (UTC midnight) shows the same
 * day in every time zone.
 *
 * @param {Date} value
 * @param {"short" | "long" | "MM/DD"} style
 * @param {string} locale
 * @returns {string}
 */
export function formatDate(value, style, locale) {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new TypeError(`date filter: expected a valid Date, got ${String(value)}`);
  }
  if (!Object.hasOwn(DATE_STYLES, style)) {
    throw new RangeError(`date filter: unknown style "${style}"; use ${Object.keys(DATE_STYLES).join(", ")}`);
  }
  return new Intl.DateTimeFormat(locale, { ...DATE_STYLES[style], timeZone: "UTC" }).format(value);
}

/**
 * Replaces `{name}` placeholders in a UI string (`site.text`), for example
 * `{count}` and `{category}`. Placeholders without a value stay unchanged.
 *
 * @param {string} template
 * @param {Record<string, unknown>} values
 * @returns {string}
 */
export function format(template, values = {}) {
  return String(template).replace(/\{(\w+)\}/g, (placeholder, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : placeholder,
  );
}

/** The plural categories `Intl.PluralRules` selects from. */
const PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"];

/**
 * The form of a count string (`site.text`) for `count` in `locale`. `forms`
 * is a string, used for every count, or an object keyed by
 * `Intl.PluralRules` categories, such as
 * `{ one: "{count} post", other: "{count} posts" }`. A category without a
 * form uses `other`, which is required.
 *
 * @param {string | Partial<Record<Intl.LDMLPluralRule, string>>} forms
 * @param {number} count
 * @param {string} locale
 * @returns {string}
 */
export function plural(forms, count, locale) {
  if (typeof forms === "string") return forms;
  const valid =
    forms !== null &&
    typeof forms === "object" &&
    !Array.isArray(forms) &&
    typeof forms.other === "string" &&
    Object.entries(forms).every(([key, value]) => PLURAL_CATEGORIES.includes(key) && typeof value === "string");
  if (!valid) {
    throw new TypeError(
      `plural filter: expected a string, or an object of strings keyed by ${PLURAL_CATEGORIES.join(", ")} ` +
        `that includes "other"; got ${JSON.stringify(forms)}`,
    );
  }
  return forms[new Intl.PluralRules(locale).select(count)] ?? forms.other;
}

/**
 * The first `limit` items of a list, or all of them when `limit` is 0
 * (`site.home.limit`).
 *
 * @template T
 * @param {T[]} items
 * @param {number} limit A non-negative integer.
 * @returns {T[]}
 */
export function head(items, limit) {
  if (!Number.isInteger(limit) || limit < 0) {
    throw new RangeError(`head filter: expected a non-negative integer limit (0 = all), got ${String(limit)}`);
  }
  return limit > 0 ? items.slice(0, limit) : items;
}

/**
 * The mobile toggles of sidenotes, margin notes, and margin figures:
 * each label and its checkbox, exactly as the shortcodes write them.
 */
const NOTE_TOGGLE =
  /<label class="(?:sidenote-number|marginnote-toggle-label|marginfigure-toggle-label)"[^>]*>[^<]*<\/label>|<input type="checkbox" id="[^"]*" class="(?:sidenote|marginnote|marginfigure)-toggle">/g;

/**
 * Rendered post HTML without the note toggles, for the feed: feed
 * readers drop the stylesheet and would show them as stray form controls.
 * The notes' text stays where it occurs.
 *
 * @param {string} html
 * @returns {string}
 */
export function stripNoteToggles(html) {
  return String(html ?? "").replace(NOTE_TOGGLE, "");
}

/**
 * Groups posts by the UTC year of their date, newest year first. Posts
 * keep their order within a year, so a list sorted newest first stays so.
 *
 * @template {{ date: Date }} T
 * @param {T[]} posts Collection items.
 * @returns {{ year: number, posts: T[] }[]}
 */
export function groupByYear(posts) {
  const years = new Map();
  for (const post of posts) {
    const year = post.date.getUTCFullYear();
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(post);
  }
  return [...years].sort(([a], [b]) => b - a).map(([year, items]) => ({ year, posts: items }));
}

/**
 * @typedef {{ depth: number, slug: string, text: string }} Heading
 * @typedef {Heading & { children: TocNode[] }} TocNode
 */

/** A heading element: its level, attributes, and inner HTML. */
const HEADING = /<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/g;

/**
 * The headings of rendered HTML that have an `id`, in document order. `text`
 * is the inner HTML without its tags, so entities stay encoded and it is
 * safe to output as HTML. Works on the markup markdown-it generates.
 *
 * @param {string} html
 * @returns {Heading[]}
 */
export function extractHeadings(html) {
  return [...String(html).matchAll(HEADING)].flatMap(([, level, attributes, inner]) => {
    const id = /\sid="([^"]+)"/.exec(attributes)?.[1];
    return id ? [{ depth: Number(level), slug: id, text: inner.replace(/<[^>]*>/g, "").trim() }] : [];
  });
}

// Adapted from tufte-like-astro-blog (MIT License; see THIRD_PARTY_NOTICES.md).
/**
 * Flat heading list → nested tree, tolerating skipped levels (h2 → h4).
 *
 * @param {Heading[]} items
 * @returns {TocNode[]}
 */
export function buildTree(items) {
  /** @type {TocNode[]} */
  const roots = [];
  /** @type {TocNode[]} */
  const stack = [];

  for (const heading of items) {
    const node = { ...heading, children: [] };

    while (stack.length > 0 && stack[stack.length - 1].depth >= node.depth) {
      stack.pop();
    }

    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }

    stack.push(node);
  }

  return roots;
}

/**
 * The table of contents of rendered post HTML: its h2 and h3
 * headings as a tree. Empty when there are none.
 *
 * @param {string} html
 * @returns {TocNode[]}
 */
export function toc(html) {
  return buildTree(extractHeadings(html).filter(({ depth }) => depth >= 2 && depth <= 3));
}

/** @param {import("@11ty/eleventy").UserConfig} eleventyConfig */
export default function filters(eleventyConfig) {
  eleventyConfig.addFilter("copyrightLines", (copyright, title) => copyrightLines(copyright, title));
  eleventyConfig.addFilter("date", formatDate);
  eleventyConfig.addFilter("format", format);
  eleventyConfig.addFilter("groupByYear", groupByYear);
  eleventyConfig.addFilter("head", head);
  eleventyConfig.addFilter("plural", plural);
  eleventyConfig.addFilter("stripNoteToggles", stripNoteToggles);
  eleventyConfig.addFilter("toc", toc);
}
