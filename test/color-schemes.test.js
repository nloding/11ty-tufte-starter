import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import postcss from "postcss";
import { build } from "./helpers/build.js";
import { withoutColorSchemeScript } from "./helpers/scripts.js";

// The color schemes, checked in the built stylesheet and the style-guide pages.

/** The two branches of the `scheme-dark` variant (color-schemes.css). */
const CHOSEN = ':where([data-theme="dark"], [data-theme="dark"] *)';
const SYSTEM = ':where(:not([data-theme="light"], [data-theme="light"] *))';
const DARK_MEDIA = "(prefers-color-scheme: dark)";

let result;
let root;
/** Token values by name: the light scheme's and the dark scheme's. */
let light;
let dark;
/** The dark rules, by selector without the variant's suffix: those for a
    reader's choice, and those for the system preference. */
let darkRules;
let systemRules;

before(async () => {
  result = await build({ fixtures: true });
  root = postcss.parse(await readFile(path.join(result.outputDir, "assets/css/site.css"), "utf8"));
  light = new Map();
  darkRules = new Map();
  systemRules = new Map();
  root.walkRules((rule) => {
    const media = rule.parent.type === "atrule" && rule.parent.name === "media" ? rule.parent.params : null;
    // The theme layer's `:root, :host` counts as the light scheme.
    if (media === null && (rule.selector === ":root" || rule.selector === ":root, :host")) {
      rule.walkDecls(/^--color-/, (decl) => {
        if (!light.has(decl.prop)) light.set(decl.prop, decl.value);
      });
    }
    if (media === null && rule.selector.endsWith(CHOSEN)) darkRules.set(rule.selector.slice(0, -CHOSEN.length), rule);
    if (media === DARK_MEDIA && rule.selector.endsWith(SYSTEM)) systemRules.set(rule.selector.slice(0, -SYSTEM.length), rule);
  });
  dark = new Map(darkRules.get(":root").nodes.filter((node) => node.type === "decl").map((decl) => [decl.prop, decl.value]));
});

after(async () => {
  if (result) await rm(result.outputDir, { recursive: true, force: true });
});

/** Parses `#rgb`, `#rgba`, `#rrggbb`, or `#rrggbbaa` into [r, g, b, alpha]. */
function rgba(hex) {
  let digits = hex.replace(/^#/, "");
  assert.match(digits, /^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i, `not a hex color: ${hex}`);
  if (digits.length <= 4) digits = [...digits].map((digit) => digit + digit).join("");
  const channels = digits.match(/../g).map((pair) => parseInt(pair, 16));
  return [...channels.slice(0, 3), channels.length === 4 ? channels[3] / 255 : 1];
}

/** Composites `top` over the opaque `bottom`, as `#rrggbb`. */
function over(top, bottom) {
  const [r, g, b, alpha] = rgba(top);
  const base = rgba(bottom);
  return `#${[r, g, b].map((channel, i) => Math.round(channel * alpha + base[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("")}`;
}

/** WCAG 2 relative luminance of an opaque color. */
function luminance(hex) {
  const [r, g, b] = rgba(hex)
    .slice(0, 3)
    .map((channel) => channel / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio of two opaque colors. */
function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** The declarations of `rule`, with `!important` kept. */
function declarations(rule) {
  return Object.fromEntries(rule.nodes.filter((node) => node.type === "decl").map((decl) => [decl.prop, decl.important ? `${decl.value} !important` : decl.value]));
}

/** The declarations of the dark-scheme rule for `selector`, with `!important` kept. */
function darkRule(selector) {
  const rule = darkRules.get(selector);
  assert.ok(rule, `no dark-scheme rule for ${selector}`);
  return declarations(rule);
}

test("the root declares both color schemes, or the reader's choice", () => {
  const declared = [];
  root.walkDecls("color-scheme", (decl) => declared.push(`${decl.parent.selector} { ${decl.value} }`));
  assert.deepEqual(declared, [":root { light dark }", ':root[data-theme="light"] { light }', ':root[data-theme="dark"] { dark }']);
});

test("each dark rule applies to a dark choice, and to the system preference without a choice", () => {
  assert.deepEqual([...darkRules.keys()], [":root", ".prose", ":is(.shiki, .shiki span)", ".has-backdrop img"]);
  assert.deepEqual([...systemRules.keys()], [...darkRules.keys()]);
  for (const [selector, rule] of darkRules) {
    assert.deepEqual(declarations(systemRules.get(selector)), declarations(rule), selector);
  }
  // Nothing else depends on the system preference.
  const other = [];
  root.walkAtRules("media", (media) => {
    if (media.params === DARK_MEDIA) media.walkRules((rule) => rule.selector.endsWith(SYSTEM) || other.push(rule.selector));
  });
  assert.deepEqual(other, []);
});

test("the dark scheme redefines every token but the backdrop, starting from Tufte CSS", () => {
  assert.deepEqual([...dark.keys()].sort(), [...light.keys()].filter((name) => name !== "--color-backdrop").sort());
  // Tufte CSS's dark background and text (tufte-css @ b5d7b7b, tufte.css).
  assert.equal(dark.get("--color-tufte-bg"), "#151515");
  assert.equal(dark.get("--color-tufte-text"), "#ddd");
});

/** Text tokens, which need 4.5:1 against the page background. */
const TEXT_TOKENS = [
  "--color-tufte-text",
  "--color-text-secondary-strong",
  "--color-text-secondary",
  "--color-text-secondary-soft",
  "--color-text-tertiary",
  "--color-chrome-text",
  "--color-chrome-muted",
  "--color-code-inline",
];

/** Asserts each [token, background, minimum] of `minimums` in `scheme`. */
function assertContrast(scheme, minimums) {
  for (const [name, back, minimum] of minimums) {
    const ratio = contrast(scheme.get(name), back);
    assert.ok(ratio >= minimum, `${name} ${scheme.get(name)} on ${back}: ${ratio.toFixed(2)}:1, below ${minimum}:1`);
  }
}

/** Text tokens a page sets on the note background (opened mobile notes)
    or a highlighted code line (line numbers). */
function onOtherBackgrounds(scheme) {
  const note = scheme.get("--color-note-bg");
  const highlight = over(scheme.get("--color-code-highlight"), scheme.get("--color-tufte-bg"));
  return [
    // An opened note's text, caption, credit, and inline code.
    ...["--color-text-secondary-strong", "--color-text-secondary", "--color-text-tertiary", "--color-code-inline"].map((name) => [name, note, 4.5]),
    // Line numbers on a highlighted line.
    ["--color-text-tertiary", highlight, 4.5],
  ];
}

test("the dark tokens meet WCAG AA against the dark background", () => {
  const background = dark.get("--color-tufte-bg");
  assertContrast(dark, [
    ...TEXT_TOKENS.map((name) => [name, background, 4.5]),
    // Rules, borders, separators, and the mobile toggle glyphs: 3:1.
    ...["--color-rule-strong", "--color-rule", "--color-rule-soft", "--color-toggle"].map((name) => [name, background, 3]),
    // The post meta's "·" separator is text in --color-rule-strong.
    ["--color-rule-strong", background, 4.5],
    ...onOtherBackgrounds(dark),
  ]);
});

test("the light text tokens meet WCAG AA against the light background", () => {
  // Borders and separators are not text, and the post meta's "·" is
  // aria-hidden.
  const background = light.get("--color-tufte-bg");
  assertContrast(light, [...TEXT_TOKENS.map((name) => [name, background, 4.5]), ["--color-toggle", background, 4.5], ...onOtherBackgrounds(light)]);
});

/** The distinct colors `pattern` captures in the code fixture, lowercased. */
async function codeColors(pattern) {
  const html = await readFile(path.join(result.outputDir, "style-guide/posts/code/index.html"), "utf8");
  return new Set([...html.matchAll(pattern)].map(([, color]) => color.toLowerCase()));
}

test("github-light's token colors in the code fixture meet 4.5:1, also on a note or a highlighted line", async () => {
  const colors = await codeColors(/[";]color:(#[0-9a-f]+)/gi);
  assert.ok(colors.size >= 6, `only ${[...colors].join(", ")}`);
  // Replaced (lib/shiki.js).
  for (const replaced of ["#d73a49", "#e36209", "#22863a", "#6a737d"]) assert.ok(!colors.has(replaced), replaced);
  const background = light.get("--color-tufte-bg");
  const backgrounds = [background, light.get("--color-note-bg"), over(light.get("--color-code-highlight"), background)];
  for (const color of colors) {
    for (const back of backgrounds) {
      const ratio = contrast(color, back);
      assert.ok(ratio >= 4.5, `${color} on ${back}: ${ratio.toFixed(2)}:1`);
    }
  }
});

test("github-dark's token colors in the code fixture meet 4.5:1, also on a highlighted line", async () => {
  const colors = await codeColors(/--shiki-dark:(#[0-9a-f]+)/gi);
  assert.ok(colors.size >= 6, `only ${[...colors].join(", ")}`);
  // github-dark's comment color, 3.8:1, is replaced (lib/shiki.js).
  assert.ok(!colors.has("#6a737d"));
  const background = dark.get("--color-tufte-bg");
  const highlight = over(dark.get("--color-code-highlight"), background);
  for (const color of colors) {
    for (const back of [background, highlight]) {
      const ratio = contrast(color, back);
      assert.ok(ratio >= 4.5, `${color} on ${back}: ${ratio.toFixed(2)}:1`);
    }
  }
});

test("code blocks take github-dark's colors in the dark scheme, but not its background", () => {
  assert.deepEqual(darkRule(":is(.shiki, .shiki span)"), {
    color: "var(--shiki-dark) !important",
    "font-style": "var(--shiki-dark-font-style) !important",
    "font-weight": "var(--shiki-dark-font-weight) !important",
    // Lightning CSS adds the prefixed property.
    "-webkit-text-decoration": "var(--shiki-dark-text-decoration) !important",
    "text-decoration": "var(--shiki-dark-text-decoration) !important",
  });
  // pre keeps the page background in both schemes (theme.css).
  let pre;
  root.walkRules("pre", (rule) => {
    if (rule.parent.type === "root") pre = rule;
  });
  assert.ok(pre.nodes.some((decl) => decl.prop === "background-color" && decl.value === "var(--color-tufte-bg)" && decl.important));
});

test("every color of the typography plugin maps to a token in the dark scheme", () => {
  const names = new Set();
  root.walkDecls(/^--tw-prose-(?!invert-)/, (decl) => {
    if (decl.parent.parent.type === "atrule" && decl.parent.parent.name === "layer") names.add(decl.prop);
  });
  assert.ok(names.size >= 18, [...names].join(", "));
  const mapped = darkRule(".prose");
  assert.deepEqual(Object.keys(mapped).sort(), [...names].sort());
  for (const [name, value] of Object.entries(mapped)) assert.match(value, /^var\(--color-[\w-]+\)$/, name);
});

test("an image with a backdrop sits on the light background only in the dark scheme", async () => {
  assert.deepEqual(darkRule(".has-backdrop img"), { "background-color": "var(--color-backdrop)", padding: ".5rem" });
  const outside = [];
  root.walkRules(/has-backdrop/, (rule) => {
    if (!rule.selector.endsWith(CHOSEN) && !rule.selector.endsWith(SYSTEM)) outside.push(rule.selector);
  });
  assert.deepEqual(outside, []);
  // The fixture shows the same transparent SVG without and with a backdrop.
  const html = await readFile(path.join(result.outputDir, "style-guide/posts/figures/index.html"), "utf8");
  assert.match(html, /<figure class="tufte-figure"><figcaption class="margin-caption">Without a backdrop\.<\/figcaption><img src="\.\/chart\.svg"/);
  assert.match(html, /<figure class="tufte-figure has-backdrop"><figcaption class="margin-caption">With a backdrop\.<\/figcaption><img src="\.\/chart\.svg"/);
  assert.match(html, /<span class="marginfigure has-backdrop" role="figure"><img src="\.\/chart\.svg"/);
});

test("every style-guide page declares the color schemes and loads no script but the toggle's", () => {
  // The schemes need no client JavaScript; only the toggle does.
  const pages = result.files.filter((file) => file.endsWith(".html"));
  assert.ok(pages.length >= 10);
  return Promise.all(
    pages.map(async (file) => {
      const html = await readFile(path.join(result.outputDir, file), "utf8");
      assert.match(html, /<meta name="color-scheme" content="light dark">/, file);
      assert.doesNotMatch(withoutColorSchemeScript(html, file), /<script/i, file);
    }),
  );
});
