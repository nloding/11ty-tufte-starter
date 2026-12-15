import { rmSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Eleventy from "@11ty/eleventy";

export const projectRoot = fileURLToPath(new URL("../../", import.meta.url));

/**
 * The theme's own copies of the user-owned files that theme tests need
 * (`site.js`, `custom.css`, and the home, about, and 404 pages), as the
 * starter ships them. Theme tests build with these instead of the user's
 * files, so that a site's own settings, styles, and pages do not change what
 * the theme tests see.
 */
export const userFilesFixture = path.join(projectRoot, "test", "fixtures", "user-files");

/** The theme-owned entries of `src/` that `themeInput` copies. */
const THEME_ENTRIES = [
  "_includes",
  "assets",
  "style-guide",
  "archive.njk",
  "archive-category.njk",
  "feed.xml.njk",
  "sitemap.xml.njk",
  "posts/posts.11tydata.js",
];

let themeInputDir;

/**
 * An input directory with the theme's files from `src/` and the shipped
 * user files from `userFilesFixture`, but none of the site's own content:
 * no posts, no `public/` files, and no pages the user added. Created once per
 * test file under `test/tmp-input-*`, and removed when the process exits.
 * `build({ fixtures: true })` uses it, so the style-guide pages render with
 * the theme's defaults.
 *
 * @returns {Promise<string>}
 */
export function themeInput() {
  themeInputDir ??= (async () => {
    const input = await mkdtemp(path.join(projectRoot, "test", "tmp-input-theme-"));
    process.on("exit", () => rmSync(input, { recursive: true, force: true }));
    for (const entry of THEME_ENTRIES) {
      await cp(path.join(projectRoot, "src", entry), path.join(input, entry), { recursive: true });
    }
    await cp(userFilesFixture, input, { recursive: true });
    return input;
  })();
  return themeInputDir;
}

/**
 * Builds the site with the project's Eleventy config into a new temporary
 * directory. The caller removes `outputDir` when done. If the build fails, the
 * directory is removed and the error is rethrown.
 *
 * @param {{ input?: string, fixtures?: boolean, pathPrefix?: string, siteUrl?: string, runMode?: "build" | "serve", dryRun?: boolean }} [options]
 *   `input` replaces the `src` directory, for example with a test fixture.
 *   Without it, the build reads `src/`, the user's site, or with `fixtures`
 *   the `themeInput()`. `fixtures` sets `TUFTE_FIXTURES=1` during the build,
 *   so the style-guide pages render. `pathPrefix` sets `PATH_PREFIX` during
 *   the build; without it the variable is cleared, so a prefix in the
 *   environment does not leak into tests. `siteUrl` sets `SITE_URL` in the
 *   same way. `runMode` is Eleventy's run mode (default "build");
 *   "serve" renders as `npm start` does, for example drafts, but writes only
 *   once and starts no server. `dryRun` builds without writing anything; use it for
 *   builds expected to fail in their templates (for example in
 *   `eleventyDataSchema`). Such a build rejects while Eleventy's passthrough
 *   copies are still writing, and its copy step never completes, so removing
 *   the output directory under them would leave failing copies behind.
 * @returns {Promise<{ outputDir: string, files: string[] }>} `files` lists
 *   every written file relative to `outputDir`, POSIX-separated and sorted.
 */
export async function build({
  input,
  fixtures = false,
  pathPrefix,
  siteUrl,
  runMode = "build",
  dryRun = false,
} = {}) {
  input ??= fixtures ? await themeInput() : path.join(projectRoot, "src");
  const outputDir = await mkdtemp(path.join(tmpdir(), "eleventy-build-"));
  // Eleventy 3.1.8 finds directory data files (`posts/posts.11tydata.js`)
  // only when the input directory is given relative to, and lies inside, the
  // working directory: otherwise it compares an absolute input directory with
  // relative template paths. Inputs inside the project are passed relative.
  const relativeInput = path.relative(process.cwd(), input);
  const eleventyInput = relativeInput.startsWith("..") || path.isAbsolute(relativeInput) ? input : relativeInput || ".";
  const eleventy = new Eleventy(eleventyInput, outputDir, {
    configPath: path.join(projectRoot, "eleventy.config.js"),
    quietMode: true,
    // Only "cli" makes the input and output given here take precedence over
    // the config's `dir`; with the default "script", Eleventy 3.1.8
    // writes to `_site/` instead.
    source: "cli",
    runMode,
  });
  eleventy.setDryRun(dryRun);

  // The config reads TUFTE_FIXTURES, PATH_PREFIX, and SITE_URL when
  // `write()` loads it.
  const fixturesEnv = process.env.TUFTE_FIXTURES;
  const pathPrefixEnv = process.env.PATH_PREFIX;
  const siteUrlEnv = process.env.SITE_URL;
  if (fixtures) process.env.TUFTE_FIXTURES = "1";
  else delete process.env.TUFTE_FIXTURES;
  if (pathPrefix !== undefined) process.env.PATH_PREFIX = pathPrefix;
  else delete process.env.PATH_PREFIX;
  if (siteUrl !== undefined) process.env.SITE_URL = siteUrl;
  else delete process.env.SITE_URL;

  // With source "cli", a failed build also sets `process.exitCode = 1`, which
  // would fail the whole test file even when a test expects the failure.
  const exitCode = process.exitCode;
  try {
    await eleventy.write();
  } catch (error) {
    process.exitCode = exitCode;
    await rm(outputDir, { recursive: true, force: true });
    throw error;
  } finally {
    if (fixturesEnv === undefined) delete process.env.TUFTE_FIXTURES;
    else process.env.TUFTE_FIXTURES = fixturesEnv;
    if (pathPrefixEnv === undefined) delete process.env.PATH_PREFIX;
    else process.env.PATH_PREFIX = pathPrefixEnv;
    if (siteUrlEnv === undefined) delete process.env.SITE_URL;
    else process.env.SITE_URL = siteUrlEnv;
  }

  const entries = await readdir(outputDir, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(outputDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"),
    )
    .sort();

  return { outputDir, files };
}

/**
 * Creates a fixture input directory with the theme's layouts, the shipped
 * site data and `custom.css` (`userFilesFixture`), and the posts data file,
 * plus `files` (path → content). Removed after the test
 * `t`. It lies inside the project, because Eleventy reads directory data
 * files only for inputs inside the working directory (see `build`);
 * test/.gitignore hides leftovers from git.
 *
 * @param {import("node:test").TestContext} t
 * @param {Record<string, string | Buffer>} files
 * @returns {Promise<string>} The input directory.
 */
export async function fixtureInput(t, files) {
  const input = await mkdtemp(path.join(projectRoot, "test", "tmp-input-"));
  t.after(() => rm(input, { recursive: true, force: true }));
  await cp(path.join(projectRoot, "src", "_includes"), path.join(input, "_includes"), { recursive: true });
  for (const file of ["_data/site.js", "_includes/css/custom.css"]) {
    await cp(path.join(userFilesFixture, file), path.join(input, file), { recursive: true });
  }
  await mkdir(path.join(input, "posts"));
  await cp(path.join(projectRoot, "src/posts/posts.11tydata.js"), path.join(input, "posts/posts.11tydata.js"));
  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(input, file)), { recursive: true });
    await writeFile(path.join(input, file), content);
  }
  return input;
}

/**
 * Builds `input` (see `build` for the options) and removes the output after
 * the test `t`.
 *
 * @param {import("node:test").TestContext} t
 * @param {string} input
 * @param {Parameters<typeof build>[0]} [options]
 */
export async function buildFixture(t, input, options = {}) {
  const fixture = await build({ input, ...options });
  t.after(() => rm(fixture.outputDir, { recursive: true, force: true }));
  return fixture;
}
