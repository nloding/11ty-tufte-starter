import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { before, after, test } from "node:test";
import postcss from "postcss";
import css from "../lib/css.js";
import { build, buildFixture, fixtureInput, projectRoot, userFilesFixture } from "./helpers/build.js";

// The utilities named in the entry stylesheet's `@source inline(…)`.
const SAFELIST = ["max-w-none", "prose", "prose-lg"];

// Relative to the stylesheet, so that they work under a path prefix.
const FONT_URLS = [
  "../fonts/eb-garamond/EBGaramond-Italic-VariableFont_wght.woff2",
  "../fonts/eb-garamond/EBGaramond-VariableFont_wght.woff2",
  "../fonts/et-book/et-book-bold-line-figures.woff2",
  "../fonts/et-book/et-book-display-italic-old-style-figures.woff2",
  "../fonts/et-book/et-book-roman-line-figures.woff2",
  "../fonts/et-book/et-book-roman-old-style-figures.woff2",
  "../fonts/et-book/et-book-semi-bold-old-style-figures.woff2",
];

let result;
let stylesheet;
let root;
/** The light values of the color tokens (color-schemes.css), by name. */
let lightTokens;

before(async () => {
  result = await build({ fixtures: true });
  stylesheet = await readFile(path.join(result.outputDir, "assets/css/site.css"), "utf8");
  root = postcss.parse(stylesheet);
  lightTokens = new Map();
  root.walkDecls(/^--color-/, (decl) => {
    const inMedia = (node) => node && (node.type === "atrule" && node.name === "media" ? true : inMedia(node.parent));
    if (!inMedia(decl.parent) && /^:root\b/.test(decl.parent.selector) && !lightTokens.has(decl.prop)) {
      lightTokens.set(decl.prop, decl.value);
    }
  });
});

/**
 * Replaces each color token in `value` with its light value, so that rules
 * compare as literal colors.
 */
function resolveTokens(value) {
  return value.replace(/var\((--color-[\w-]+)\)/g, (match, name) => {
    assert.ok(lightTokens.has(name), `no light value for ${name}`);
    return lightTokens.get(name);
  });
}

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

/** Returns the top-level `@layer <name> { … }` block. */
function layer(name) {
  const node = root.nodes.find(
    (child) => child.type === "atrule" && child.name === "layer" && child.params === name,
  );
  assert.ok(node, `no @layer ${name} block`);
  return node;
}

test("only site.css is written to assets/css, and no partial is output", () => {
  // KaTeX's stylesheet is copied, not compiled (math.test.js).
  assert.deepEqual(
    result.files.filter((file) => file.endsWith(".css")),
    ["assets/css/site.css", "assets/katex/katex.min.css"],
  );
  assert.deepEqual(
    result.files.filter((file) => file.includes("_includes")),
    [],
  );
});

test("the stylesheet starts with Tailwind's license banner", () => {
  assert.match(stylesheet, /^\/\*! tailwindcss v4\.\d+\.\d+ \| MIT License \| https:\/\/tailwindcss\.com \*\//);
});

/** Returns the declarations of the first rule in `container` with `selector`. */
function declarations(container, selector) {
  let found;
  container.walkRules((rule) => {
    if (!found && rule.selector === selector) {
      found = Object.fromEntries(
        rule.nodes.filter((node) => node.type === "decl").map((decl) => [decl.prop, resolveTokens(decl.value)]),
      );
    }
  });
  assert.ok(found, `no rule for ${selector}`);
  return found;
}

test("the stylesheet contains Tailwind's preflight in the base layer", () => {
  const base = layer("base");
  // Selectors as Lightning CSS writes them.
  const expected = {
    "*, :after, :before, ::backdrop": {
      "box-sizing": "border-box",
      border: "0 solid",
      margin: "0",
      padding: "0",
    },
    "html, :host": { "line-height": "1.5" },
    "ol, ul, menu": { "list-style": "none" },
    "img, svg, video, canvas, audio, iframe, embed, object": { display: "block" },
  };
  for (const [selector, subset] of Object.entries(expected)) {
    const actual = declarations(base, selector);
    for (const [prop, value] of Object.entries(subset)) {
      assert.equal(actual[prop], value, `${selector} { ${prop} }`);
    }
  }
});

/** Color functions, as in `rgb(…)`, `hsl(…)`, `oklch(…)`, or `color(…)`. */
const COLOR_FUNCTION = /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i;
/** Properties that take a color, alone or inside a shorthand. */
const COLOR_PROPERTY = /^(color|background(-color)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline(-color)?|text-decoration(-color)?|text-emphasis(-color)?|column-rule(-color)?|caret-color|accent-color|fill|stroke|box-shadow|text-shadow|scrollbar-color)$/i;
/** Words a color property may hold without naming a color. */
const NON_COLOR_WORDS = new Set([
  "transparent", "currentcolor", "inherit", "initial", "unset", "revert", "revert-layer", "none", "auto",
  "solid", "dashed", "dotted", "double", "groove", "ridge", "inset", "outset", "hidden",
  "underline", "overline", "line-through", "wavy", "thin", "medium", "thick",
]);

test("no partial but color-schemes.css and the user's custom.css contains a color value", async () => {
  const dir = "src/_includes/css";
  const exempt = new Set(["color-schemes.css", "custom.css"]);
  const files = [
    "src/assets/css/site.css",
    ...(await readdir(dir)).filter((name) => name.endsWith(".css") && !exempt.has(name)).map((name) => path.join(dir, name)),
  ];
  assert.ok(files.length >= 6, `expected the entry and the partials, got ${files.join(", ")}`);
  const found = [];
  for (const file of files) {
    postcss.parse(await readFile(file, "utf8"), { from: file }).walkDecls((decl) => {
      const where = `${file}:${decl.source.start.line} ${decl.prop}: ${decl.value}`;
      // Comments and strings (content: "#1"; url("…#id")) are not colors.
      const value = decl.value.replace(/"[^"]*"|'[^']*'/g, '""');
      if (/#[0-9a-f]{3,8}\b/i.test(value) || COLOR_FUNCTION.test(value)) found.push(where);
      else if (COLOR_PROPERTY.test(decl.prop)) {
        // Words, not numbers or lengths such as 3px.
        const words = value.replace(/var\([^)]*\)/g, "").split(/[\s,/()]+/).filter((token) => /^-?[a-z]/i.test(token));
        if (words.some((word) => !NON_COLOR_WORDS.has(word.toLowerCase()))) found.push(where);
      }
    });
  }
  assert.deepEqual(found, []);
});

test("color-schemes.css defines every color token the stylesheet uses", () => {
  const used = new Set(stylesheet.match(/var\(--color-[\w-]+\)/g).map((match) => match.slice(4, -1)));
  assert.deepEqual([...used].filter((name) => !lightTokens.has(name)), []);
});

test("the @font-face rules point to the built font files", () => {
  const faces = [];
  root.walkAtRules("font-face", (rule) => faces.push(rule));
  assert.equal(faces.length, FONT_URLS.length);

  const urls = faces.map((face) => {
    const decls = Object.fromEntries(
      face.nodes.filter((node) => node.type === "decl").map((decl) => [decl.prop, decl.value]),
    );
    assert.equal(decls["font-display"], "swap");
    const match = /^url\("([^"]+)"\)/.exec(decls.src);
    assert.ok(match, `unexpected src: ${decls.src}`);
    return match[1];
  });
  assert.deepEqual(urls.sort(), FONT_URLS);
  for (const url of urls) {
    const file = new URL(url, "https://site.invalid/assets/css/site.css").pathname.slice(1);
    assert.ok(result.files.includes(file), `${url} is not in the build output`);
  }
});

test("the only utilities are the safelisted prose classes", () => {
  const classes = new Set();
  layer("utilities").walkRules((rule) => {
    for (const selector of rule.selectors) {
      const leading = /^\.([\w-]+)/.exec(selector);
      assert.ok(leading, `utility selector without a leading class: ${selector}`);
      classes.add(leading[1]);
    }
  });
  assert.deepEqual([...classes].sort(), SAFELIST);

  const components = root.nodes.filter(
    (node) => node.type === "atrule" && node.name === "layer" && node.params === "components",
  );
  assert.ok(components.every((node) => !node.nodes?.length), "the components layer has rules");
});

test("theme rules are unlayered and follow the Tailwind layers", () => {
  const layers = root.nodes.filter((node) => node.type === "atrule" && node.name === "layer");
  const lastLayer = root.index(layers.at(-1));
  assert.equal(layers.at(-1).params, "utilities");

  const theme = ["html", "body", "a", "h2", "pre", ":not(pre) > code", "blockquote"];
  for (const selector of theme) {
    const rule = root.nodes.find((node) => node.type === "rule" && node.selector === selector);
    assert.ok(rule, `no top-level rule for ${selector}`);
    assert.ok(root.index(rule) > lastLayer, `${selector} precedes the Tailwind layers`);
  }
  root.walkAtRules("font-face", (rule) => {
    assert.equal(rule.parent, root, "@font-face is nested");
    assert.ok(root.index(rule) > lastLayer, "@font-face precedes the Tailwind layers");
  });
});

test("layout rules are unlayered and follow the Tailwind layers", () => {
  const layers = root.nodes.filter((node) => node.type === "atrule" && node.name === "layer");
  const lastLayer = root.index(layers.at(-1));
  for (const selector of [".tufte-container", ".tufte-article", ".site-header", ".site-nav a.active", ".footer-divider", ".site-footer"]) {
    const rule = root.nodes.find((node) => node.type === "rule" && node.selector === selector);
    assert.ok(rule, `no top-level rule for ${selector}`);
    assert.ok(root.index(rule) > lastLayer, `${selector} precedes the Tailwind layers`);
  }
});

/** Returns the value of `prop` in any top-level rule for `selector`. */
function findDeclaration(selector, prop) {
  for (const node of root.nodes) {
    if (node.type !== "rule" || node.selector !== selector) continue;
    const decl = node.nodes.find((child) => child.type === "decl" && child.prop === prop);
    if (decl) return decl.value;
  }
  return undefined;
}

test("the sidenote counter resets on main and counts the number labels", () => {
  const layers = root.nodes.filter((node) => node.type === "atrule" && node.name === "layer");
  const lastLayer = root.index(layers.at(-1));
  const main = root.nodes.find((node) => node.type === "rule" && node.selector === "main");
  assert.ok(main && root.index(main) > lastLayer, "no unlayered main rule");
  assert.deepEqual(
    main.nodes.filter((node) => node.type === "decl").map((decl) => [decl.prop, decl.value]),
    [["counter-reset", "sidenote-counter"]],
  );
  assert.equal(findDeclaration(".sidenote-number", "counter-increment"), "sidenote-counter");
  assert.equal(findDeclaration(".sidenote-number:after", "content"), "counter(sidenote-counter)");
  assert.equal(findDeclaration(".sidenote:before", "content"), 'counter(sidenote-counter) ". "');

  // Nothing else touches the counter.
  const uses = [];
  root.walkDecls(/^counter-(reset|increment|set)$/, (decl) => {
    if (decl.value.includes("sidenote-counter")) uses.push(`${decl.parent.selector} { ${decl.prop} }`);
  });
  assert.deepEqual(uses.sort(), [".sidenote-number { counter-increment }", "main { counter-reset }"]);
});

test("the full-width block's image rule does not reach a full-width figure's image", () => {
  // A full-width figure's image keeps its natural width.
  const selectors = [];
  root.walkRules((rule) => selectors.push(...rule.selectors));
  assert.ok(!selectors.includes(".fullwidth img"), "an unscoped .fullwidth img rule");
  assert.ok(selectors.includes(".fullwidth:not(.tufte-figure) img"));
});

test(".quote-content collapses markdown-it's newlines between its children, which keep pre-line", () => {
  const quoteContent = [];
  root.walkRules(".tufte-blockquote .quote-content", (found) => quoteContent.push(found));
  const whiteSpace = quoteContent.flatMap((found) => found.nodes.filter((node) => node.prop === "white-space").map((node) => node.value));
  assert.deepEqual(whiteSpace, ["normal"]);
  // Without specificity, so that pre { white-space: pre } still wins.
  assert.equal(findDeclaration(":where(.tufte-blockquote .quote-content) > *", "white-space"), "pre-line");
});

test("the style-guide page wraps its content in the prose classes", async () => {
  assert.ok(result.files.includes("style-guide/base/index.html"));
  const html = await readFile(path.join(result.outputDir, "style-guide/base/index.html"), "utf8");
  assert.match(html, /<link rel="stylesheet" href="\/assets\/css\/site\.css">/);
  assert.match(html, /<div class="prose prose-lg max-w-none">/);
  for (const element of ['<h1 id="', '<h2 id="', '<h3 id="', "<a href=", "<em>", "<ul>", "<ol>", "<code>", '<pre class="shiki']) {
    assert.ok(html.includes(element), `missing ${element}`);
  }
});

/** Collects the messages of an error and the errors it wraps. */
function messages(error) {
  const found = [];
  for (let current = error; current; current = current.originalError ?? current.cause) {
    found.push(`${current.name}: ${current.message}`);
  }
  return found.join("\n");
}

/**
 * Builds a fixture whose entry stylesheet imports one partial. The fixture
 * cannot import "tailwindcss", because it lives outside the project and
 * cannot resolve its node_modules.
 */
async function buildStylesheetFixture(t, { entry, partial }) {
  const input = await mkdtemp(path.join(tmpdir(), "css-fixture-"));
  t.after(() => rm(input, { recursive: true, force: true }));
  await mkdir(path.join(input, "assets", "css"), { recursive: true });
  await mkdir(path.join(input, "_includes", "css"), { recursive: true });
  await writeFile(path.join(input, "assets", "css", "site.css"), entry);
  await writeFile(path.join(input, "_includes", "css", "partial.css"), partial);
  return build({ input });
}

test("a syntax error in the entry stylesheet fails the build with the PostCSS message", async (t) => {
  await assert.rejects(
    buildStylesheetFixture(t, { entry: "h1 { color: red\n", partial: "" }),
    (error) => {
      assert.match(messages(error), /CssSyntaxError: .*site\.css:1:1: Unclosed block/);
      return true;
    },
  );
});

test("a syntax error in a partial fails the build with the PostCSS message", async (t) => {
  await assert.rejects(
    buildStylesheetFixture(t, {
      entry: '@import "../../_includes/css/partial.css";\n',
      partial: "h1 { color: red\n",
    }),
    (error) => {
      assert.match(messages(error), /CssSyntaxError: .*partial\.css:1:1: Missing closing \} at h1/);
      return true;
    },
  );
});

test("a syntax error in a partial with url() fails the build with the PostCSS message", async (t) => {
  // Tailwind's URL rewriting loses the partial's location, so the message
  // names only the entry file.
  await assert.rejects(
    buildStylesheetFixture(t, {
      entry: '@import "../../_includes/css/partial.css";\n',
      partial: '@font-face { font-family: X; src: url("/x.woff2"); }\nh1 { color: red\n',
    }),
    (error) => {
      assert.match(messages(error), /CssSyntaxError: .*site\.css:1:1: Missing closing \} at h1/);
      return true;
    },
  );
});

test("a valid fixture stylesheet inlines its partial", async (t) => {
  const fixture = await buildStylesheetFixture(t, {
    entry: '@import "../../_includes/css/partial.css";\n',
    partial: "h1 { color: red; }\n",
  });
  t.after(() => rm(fixture.outputDir, { recursive: true, force: true }));
  assert.deepEqual(
    fixture.files.filter((file) => file.endsWith(".css") && !file.startsWith("assets/katex/")),
    ["assets/css/site.css"],
  );
  const output = await readFile(path.join(fixture.outputDir, "assets/css/site.css"), "utf8");
  assert.match(output, /h1 \{\s*color: red;\s*\}/);
});

test("the css plugin registers the template format and watches the partials", () => {
  const calls = [];
  const config = new Proxy(
    {},
    { get: (_, method) => (...args) => calls.push([method, ...args]) },
  );
  css(config);
  assert.deepEqual(
    calls.map(([method, first]) => [method, first]),
    [
      ["addTemplateFormats", "css"],
      ["addExtension", "css"],
      ["addWatchTarget", "src/_includes/css/"],
    ],
  );
  assert.equal(calls[1][2].outputFileExtension, "css");
});

/**
 * The last unlayered declaration of `prop` in `css` whose rule matches
 * `where(rule, media)`, where `media` is the enclosing @media params or "".
 */
function lastDeclaration(css, prop, where) {
  let value;
  postcss.parse(css).walkDecls(prop, (decl) => {
    let media = "";
    for (let node = decl.parent; node; node = node.parent) {
      if (node.type === "atrule" && node.name === "layer") return;
      if (node.type === "atrule" && node.name === "media") media = node.params;
    }
    if (where(decl.parent, media)) value = decl.value;
  });
  return value;
}

test("the shipped custom.css holds only comments and is imported last", async () => {
  // The theme's copy (userFilesFixture): the user's own custom.css may hold anything.
  const custom = await readFile(path.join(userFilesFixture, "_includes/css/custom.css"), "utf8");
  assert.ok(postcss.parse(custom).nodes.every((node) => node.type === "comment"));
  const imports = (await readFile(path.join(projectRoot, "src/assets/css/site.css"), "utf8")).match(/^@import "[^"]+"/gm);
  assert.equal(imports.at(-1), '@import "../../_includes/css/custom.css"');
});

test("custom.css overrides a color token in both schemes and a theme rule", async (t) => {
  // The example in the shipped file's comment, plus a rule from pages.css.
  const custom = await readFile(path.join(userFilesFixture, "_includes/css/custom.css"), "utf8");
  const example = /for example:\n([\s\S]*?)\*\//.exec(custom)?.[1];
  assert.ok(example, "custom.css has no example");
  const input = await fixtureInput(t, {
    "assets/css/site.css": await readFile(path.join(projectRoot, "src/assets/css/site.css"), "utf8"),
    "_includes/css/custom.css": `${example}\n.post-title { font-weight: 700; }\n`,
  });
  const fixture = await buildFixture(t, input);
  const output = await readFile(path.join(fixture.outputDir, "assets/css/site.css"), "utf8");

  const isRoot = (rule) => rule.selector === ":root";
  const darkChoice = (rule) => rule.selector.includes('[data-theme="dark"]');
  const darkSystem = (rule, media) => media.includes("prefers-color-scheme: dark") && rule.selector.includes(':not([data-theme="light"]');
  // The theme's values without the override, then the override's.
  assert.equal(lastDeclaration(stylesheet, "--color-toggle", (rule, media) => isRoot(rule) && !media), "#a00");
  assert.equal(lastDeclaration(output, "--color-toggle", (rule, media) => isRoot(rule) && !media), "#0b5cad");
  assert.equal(lastDeclaration(stylesheet, "--color-toggle", darkChoice), "#ff7b72");
  assert.equal(lastDeclaration(output, "--color-toggle", darkChoice), "#6cb6ff");
  assert.equal(lastDeclaration(stylesheet, "--color-toggle", darkSystem), "#ff7b72");
  assert.equal(lastDeclaration(output, "--color-toggle", darkSystem), "#6cb6ff");

  const postTitle = (rule, media) => rule.selector === ".post-title" && !media;
  assert.notEqual(lastDeclaration(stylesheet, "font-weight", postTitle), "700");
  assert.equal(lastDeclaration(output, "font-weight", postTitle), "700");
});
