// Adapted from tufte-like-astro-blog (MIT License; see THIRD_PARTY_NOTICES.md).

import { createHash } from "node:crypto";
import { escapeHtml, escapeInlineText } from "./escape.js";

/**
 * Shortcodes. `noteShortcodes` and `figureShortcodes`
 * create the shortcode functions for unit tests; the default export registers
 * them.
 */

/** A blank line: a line holding only spaces or tabs (CRLF-tolerant). */
const BLANK_LINE = /\n[ \t\r]*\n/;

/** A line break with the spaces and tabs around it. */
const LINE_BREAK = /[ \t]*\r?\n[ \t]*/g;

/** Builds an error that names the shortcode and the page. */
function shortcodeError(name, page, problem) {
  return new Error(`${name} shortcode in ${page?.inputPath ?? "an unknown page"}: ${problem}`);
}

/**
 * Tracks the element IDs that shortcodes emit on each output page, so that a
 * duplicate fails the build. Pages are keyed by input path and URL:
 * Eleventy 3.1.8 renders a page's content once per output page and build,
 * and a paginated template renders once per URL under the same input path.
 * Reset it before each build (`eleventy.before`), so that rebuilds under
 * `--serve` start empty.
 */
export function createIdRegistry() {
  const pages = new Map();
  return {
    reset() {
      pages.clear();
    },
    /**
     * Records `id` for `page`; returns false when the page already has it.
     *
     * @param {{ inputPath?: string, url?: string | false } | undefined} page
     * @param {string} id
     */
    claim(page, id) {
      const key = `${page?.inputPath}\n${page?.url}`;
      if (!pages.has(key)) pages.set(key, new Set());
      const ids = pages.get(key);
      if (ids.has(id)) return false;
      ids.add(id);
      return true;
    },
  };
}

/**
 * Validates an inline note's arguments and content. Returns the content on
 * one line and the id: the positional id, or, when omitted, a short hash of
 * the content.
 *
 * @param {string} name The shortcode name, for error messages.
 * @param {{ inputPath?: string } | undefined} page
 * @param {string} content
 * @param {unknown[]} args
 */
function noteParts(name, page, content, args) {
  if (args.some((arg) => arg?.__keywords)) {
    throw shortcodeError(name, page, `keyword arguments are not supported; pass only an id, as in {% ${name} "my-id" %}`);
  }
  if (args.length > 1) {
    throw shortcodeError(name, page, `expected at most one argument (the id), got ${args.length}`);
  }
  // Leading and trailing blank lines vanish with the trim, so they are allowed.
  const trimmed = String(content ?? "").trim();
  if (BLANK_LINE.test(trimmed)) {
    throw shortcodeError(
      name,
      page,
      "the content contains a blank line, which would split the paragraph; a note must be a single paragraph",
    );
  }
  // One line, so that no continuation line can start a Markdown block (a
  // list, heading, or quote) and end the paragraph inside the note.
  const text = trimmed.replace(LINE_BREAK, " ");
  return { text, ...elementId(name, page, args[0], text) };
}

/**
 * Returns the explicit `id`, or, when it is omitted, the first 8 hexadecimal
 * digits of the SHA-256 of `hashed`.
 *
 * @param {string} name The shortcode name, for error messages.
 * @param {{ inputPath?: string } | undefined} page
 * @param {unknown} id
 * @param {string} hashed The note's text or the figure's `src`.
 */
function elementId(name, page, id, hashed) {
  if (id === undefined || id === null) {
    return { id: createHash("sha256").update(hashed).digest("hex").slice(0, 8), explicit: false };
  }
  if ((typeof id !== "string" && typeof id !== "number") || !/^\S+$/.test(String(id))) {
    throw shortcodeError(name, page, `the id must be a non-empty string without whitespace, got ${JSON.stringify(id)}`);
  }
  return { id: String(id), explicit: true };
}

/**
 * Markup per note kind: `toggle` and `note` prefix the checkbox and note IDs.
 */
const NOTES = {
  sidenote: { label: "sidenote-number", labelText: "", toggle: "sn", note: "sidenote" },
  marginnote: { label: "marginnote-toggle-label", labelText: "+", toggle: "mn", note: "marginnote" },
};

/**
 * Creates the `sidenote` and `marginnote` shortcodes, which record their IDs
 * in `registry`. Each is called with the shortcode context as `this`.
 *
 * `{% sidenote "id" %}Markdown…{% endsidenote %}` is a numbered note in the
 * margin column; `{% marginnote "id" %}…{% endmarginnote %}` is an
 * unnumbered one, behind a `+` toggle on small screens. The id is
 * optional.
 *
 * @param {ReturnType<typeof createIdRegistry>} registry
 */
export function noteShortcodes(registry) {
  const shortcode = (name) =>
    /**
     * @this {{ page?: { inputPath?: string, url?: string | false } } | undefined}
     * @param {string} content
     * @param {...unknown} args An optional id.
     * @returns {string}
     */
    function (content, ...args) {
      const page = this?.page;
      const { label, labelText, toggle, note } = NOTES[name];
      const { text, id, explicit } = noteParts(name, page, content, args);
      const safeId = escapeHtml(id);
      const toggleId = `${toggle}-${safeId}`;
      const noteId = `${note}-${safeId}`;
      if (!registry.claim(page, toggleId)) {
        throw shortcodeError(
          name,
          page,
          explicit
            ? `the id "${id}" is already used by another ${name} on this page; give each ${name} a distinct id`
            : `another ${name} on this page has the same text, so both get the id "${id}"; give one of them an explicit id, as in {% ${name} "my-id" %}`,
        );
      }
      // One line that starts with `<span`, so markdown-it keeps it inside the
      // surrounding paragraph and renders the Markdown in `text`.
      return (
        `<span class="${note}-wrapper">` +
        `<label class="${label}" for="${toggleId}" aria-describedby="${noteId}">${labelText}</label>` +
        `<input type="checkbox" id="${toggleId}" class="${note}-toggle">` +
        `<span class="${note}" id="${noteId}" role="note">${text}</span>` +
        `</span>`
      );
    };
  return { sidenote: shortcode("sidenote"), marginnote: shortcode("marginnote") };
}

/** One or more line breaks with the spaces and tabs around them. */
const LINE_BREAKS = /[ \t]*(?:\r?\n[ \t]*)+/g;

/**
 * Keyword arguments and their types per shortcode. The
 * `id` type is checked by `elementId`.
 */
const KEYWORDS = {
  figure: { src: "string", alt: "string", caption: "string", credit: "string", creditUrl: "string", fullwidth: "boolean", bleed: "boolean", backdrop: "boolean" },
  marginfigure: { id: "id", src: "string", alt: "string", caption: "string", credit: "string", creditUrl: "string", backdrop: "boolean" },
  blockquote: { author: "string", source: "string", url: "string", epigraph: "boolean" },
};

/**
 * Validates a shortcode's keyword arguments and returns them, without the
 * ones that are `undefined` or `null`. Runs of line breaks in string values
 * become single spaces, so that the markup stays on one line.
 *
 * @param {keyof typeof KEYWORDS} name
 * @param {{ inputPath?: string } | undefined} page
 * @param {unknown[]} args
 * @param {string} example An example call, for error messages.
 * @returns {Record<string, any>}
 */
function keywordOptions(name, page, args, example) {
  const allowed = KEYWORDS[name];
  if (args.some((arg) => !arg?.__keywords)) {
    throw shortcodeError(name, page, `positional arguments are not supported; use keyword arguments, as in ${example}`);
  }
  const options = {};
  for (const [key, value] of Object.entries(args[0] ?? {})) {
    if (key === "__keywords") continue;
    if (!Object.hasOwn(allowed, key)) {
      throw shortcodeError(name, page, `unknown keyword argument "${key}"; expected ${Object.keys(allowed).join(", ")}`);
    }
    if (value === undefined || value === null) continue;
    // The id is checked with the notes' rules (elementId).
    if (allowed[key] !== "id" && typeof value !== allowed[key]) {
      throw shortcodeError(name, page, `${key} must be a ${allowed[key]}, got ${JSON.stringify(value)}`);
    }
    options[key] = typeof value === "string" ? value.replace(LINE_BREAKS, " ") : value;
  }
  return options;
}

/**
 * Validates a figure shortcode's keyword arguments and returns them, as
 * `keywordOptions` does.
 *
 * @param {"figure" | "marginfigure"} name
 * @param {{ inputPath?: string } | undefined} page
 * @param {unknown[]} args
 * @returns {Record<string, any>}
 */
function figureOptions(name, page, args) {
  const example = `{% ${name} src="./image.svg", alt="…" %}`;
  const options = keywordOptions(name, page, args, example);
  if (!options.src) {
    throw shortcodeError(name, page, `the src argument is required and must not be empty, as in ${example}`);
  }
  if (options.creditUrl !== undefined && !options.credit) {
    throw shortcodeError(name, page, "creditUrl requires credit, the text of the link");
  }
  if (options.fullwidth && options.bleed) {
    throw shortcodeError(name, page, "fullwidth and bleed cannot be combined; pass one of them");
  }
  return options;
}

/**
 * The caption's inner HTML: the caption, then the credit in `span.credit`,
 * comma-joined when both are present and linked in a new tab when `creditUrl`
 * is set. Empty when there is neither caption nor credit. `escapeText`
 * escapes the caption and the credit.
 */
function captionHtml({ caption, credit, creditUrl }, escapeText) {
  const text = caption ? escapeText(caption) : "";
  if (!credit) return text;
  const separator = caption ? ", " : "";
  const label = escapeText(credit);
  const inner = creditUrl
    ? `<a href="${escapeHtml(creditUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>`
    : label;
  return `${text}<span class="credit">${separator}${inner}</span>`;
}

/**
 * Creates the `figure` and `marginfigure` shortcodes; `marginfigure` records
 * its IDs in `registry`. Each is called with the shortcode context as `this`.
 *
 * `{% figure src="./a.svg", alt="…", caption="…", credit="…", creditUrl="…" %}`
 * is an image at text width with its caption in the margin column;
 * `fullwidth=true` or `bleed=true` widens it and puts the caption below.
 * `{% marginfigure id="…", src="…", alt="…", … %}` is an image in the margin
 * column, behind a `□` toggle on small screens; the id is optional.
 * On either, `backdrop=true` adds the class `has-backdrop`, which puts the
 * image on the light page background in the dark scheme.
 * Without `alt`, both emit `alt=""` and call `warn`.
 *
 * @param {ReturnType<typeof createIdRegistry>} registry
 * @param {{ warn?: (message: string) => void }} [options]
 */
export function figureShortcodes(registry, { warn = console.warn } = {}) {
  /** Returns the `<img>` for `options`, warning when `alt` is missing. */
  const image = (name, page, { src, alt }) => {
    if (alt === undefined) {
      warn(
        `${name} shortcode in ${page?.inputPath ?? "an unknown page"}: no alt text for "${src}"; ` +
          'emitting alt="". Describe the image with alt="…", or pass alt="" if it is decorative.',
      );
    }
    return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt ?? "")}" loading="lazy">`;
  };

  return {
    /**
     * @this {{ page?: { inputPath?: string, url?: string | false } } | undefined}
     * @param {...unknown} args Keyword arguments.
     * @returns {string}
     */
    figure(...args) {
      const page = this?.page;
      const options = figureOptions("figure", page, args);
      const below = Boolean(options.fullwidth || options.bleed);
      const classes = ["tufte-figure", options.fullwidth && "fullwidth", options.bleed && "bleed", options.backdrop && "has-backdrop"].filter(Boolean);
      const caption =
        options.caption || options.credit
          ? `<figcaption class="${below ? "below-caption" : "margin-caption"}">${captionHtml(options, escapeHtml)}</figcaption>`
          : "";
      // One line that starts with `<figure`, a block-level tag, so markdown-it
      // passes it through as an HTML block.
      return (
        `<figure class="${classes.join(" ")}">` +
        (below ? "" : caption) +
        image("figure", page, options) +
        (below ? caption : "") +
        `</figure>`
      );
    },

    /**
     * @this {{ page?: { inputPath?: string, url?: string | false } } | undefined}
     * @param {...unknown} args Keyword arguments.
     * @returns {string}
     */
    marginfigure(...args) {
      const page = this?.page;
      const options = figureOptions("marginfigure", page, args);
      const { id, explicit } = elementId("marginfigure", page, options.id, options.src);
      const toggleId = `mf-${escapeHtml(id)}`;
      if (!registry.claim(page, toggleId)) {
        throw shortcodeError(
          "marginfigure",
          page,
          explicit
            ? `the id "${id}" is already used by another marginfigure on this page; give each marginfigure a distinct id`
            : `another marginfigure on this page has the same src, so both get the id "${id}"; give one of them an explicit id, as in {% marginfigure id="my-id", src="…" %}`,
        );
      }
      // The caption is plain text inside a paragraph, so its Markdown
      // punctuation is encoded too: an unbalanced `*` or backtick would
      // otherwise pair with one later in the paragraph.
      const caption =
        options.caption || options.credit ? `<span class="caption">${captionHtml(options, escapeInlineText)}</span>` : "";
      // One line that starts with `<span`, so markdown-it keeps it inside the
      // surrounding paragraph.
      return (
        `<span class="marginfigure-wrapper">` +
        `<label class="marginfigure-toggle-label" for="${toggleId}">&#9633;</label>` +
        `<input type="checkbox" id="${toggleId}" class="marginfigure-toggle">` +
        `<span class="${options.backdrop ? "marginfigure has-backdrop" : "marginfigure"}" role="figure">${image("marginfigure", page, options)}${caption}</span>` +
        `</span>`
      );
    },
  };
}

/** A line holding only spaces and tabs. */
const BLANK = /^[ \t]*$/;

/**
 * Removes leading and trailing blank lines and the indentation common to all
 * other lines, so that indented content does not
 * stop being a table or a fence. Blank lines inside lose the common
 * indentation, or all of theirs when they have less. Line endings become
 * `\n`.
 *
 * @param {string} text
 * @returns {string}
 */
export function dedent(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  while (lines.length && BLANK.test(lines[0])) lines.shift();
  while (lines.length && BLANK.test(lines.at(-1))) lines.pop();
  const indents = lines.filter((line) => !BLANK.test(line)).map((line) => /^[ \t]*/.exec(line)[0]);
  let common = indents[0] ?? "";
  for (const indent of indents) {
    while (!indent.startsWith(common)) common = common.slice(0, -1);
  }
  return lines
    .map((line) => (line.startsWith(common) ? line.slice(common.length) : ""))
    .join("\n");
}

/**
 * `{% fullwidth %}Markdown…{% endfullwidth %}` spans the container's content
 * width and clears floats; `{% fullwidth "my-class" %}` adds classes.
 * The wrapper tags are set off from the dedented content by blank lines, so
 * markdown-it renders the content, including tables and fences with blank
 * lines, as Markdown.
 *
 * @this {{ page?: { inputPath?: string } } | undefined}
 * @param {string} content
 * @param {...unknown} args An optional class name, or several separated by spaces.
 * @returns {string}
 */
export function fullwidth(content, ...args) {
  const page = this?.page;
  if (args.some((arg) => arg?.__keywords)) {
    throw shortcodeError("fullwidth", page, 'keyword arguments are not supported; pass only a class name, as in {% fullwidth "my-class" %}');
  }
  if (args.length > 1) {
    throw shortcodeError("fullwidth", page, `expected at most one argument (a class name), got ${args.length}`);
  }
  const [extra] = args;
  if (extra !== undefined && extra !== null && typeof extra !== "string") {
    throw shortcodeError("fullwidth", page, `the class must be a string, got ${JSON.stringify(extra)}`);
  }
  const classes = ["fullwidth", ...(extra ?? "").split(/\s+/).filter(Boolean)].map(escapeHtml);
  return `<div class="${classes.join(" ")}">\n\n${dedent(content)}\n\n</div>`;
}

/**
 * `{% blockquote author="…", source="…", url="…", epigraph=true %}Markdown…
 * {% endblockquote %}` is a quotation with an optional footer, `— Author,
 * Source`, whose source is linked in a new tab when `url` is set;
 * `epigraph=true` makes it a centered epigraph. Every argument is optional.
 * The opening tags and the closing ones are set off from the dedented
 * content by blank lines, so markdown-it renders the content as Markdown and
 * passes the footer through as part of an HTML block.
 *
 * @this {{ page?: { inputPath?: string } } | undefined}
 * @param {string} content
 * @param {...unknown} args Keyword arguments.
 * @returns {string}
 */
export function blockquote(content, ...args) {
  const page = this?.page;
  const example = '{% blockquote author="…", source="…" %}';
  const { author, source, url, epigraph } = keywordOptions("blockquote", page, args, example);
  if (url !== undefined && !source) {
    throw shortcodeError("blockquote", page, "url requires source, the text of the link");
  }
  // An empty author or source counts as absent.
  let footer = "";
  if (author || source) {
    let cite = "";
    if (source) {
      const label = escapeHtml(source);
      const inner = url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
      cite = `${author ? '<span class="separator">, </span>' : ""}<cite>${inner}</cite>`;
    }
    const name = author ? `<span class="author">${escapeHtml(author)}</span>` : "";
    footer = `\n<footer class="quote-footer">${name}${cite}</footer>`;
  }
  const classes = epigraph ? "tufte-blockquote epigraph" : "tufte-blockquote";
  return (
    `<blockquote class="${classes}">\n<div class="quote-content">\n\n${dedent(content)}\n\n</div>` +
    `${footer}\n</blockquote>`
  );
}

/** @param {import("@11ty/eleventy").UserConfig} eleventyConfig */
export default function shortcodes(eleventyConfig) {
  const registry = createIdRegistry();
  eleventyConfig.on("eleventy.before", () => registry.reset());
  const { sidenote, marginnote } = noteShortcodes(registry);
  eleventyConfig.addPairedShortcode("sidenote", sidenote);
  eleventyConfig.addPairedShortcode("marginnote", marginnote);
  const { figure, marginfigure } = figureShortcodes(registry);
  eleventyConfig.addShortcode("figure", figure);
  eleventyConfig.addShortcode("marginfigure", marginfigure);
  eleventyConfig.addPairedShortcode("fullwidth", fullwidth);
  eleventyConfig.addPairedShortcode("blockquote", blockquote);
}
