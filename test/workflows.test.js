// The GitHub Actions workflows: every action is pinned to a full commit SHA,
// and CI tests and builds on the minimum Node.js version in package.json's
// engines field and on the current LTS.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { projectRoot } from "./helpers/build.js";

const WORKFLOWS = path.join(projectRoot, ".github", "workflows");

/** The `uses:` values in `source` that are neither local nor pinned to a commit SHA. */
function unpinnedActions(source) {
  return [...source.matchAll(/^\s*(?:-\s+)?uses:\s*["']?([^\s"'#]+)/gm)]
    .map(([, ref]) => ref)
    .filter((ref) => !ref.startsWith("./") && !/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/.test(ref));
}

test("every workflow pins its actions to full commit SHAs", async () => {
  const files = (await readdir(WORKFLOWS)).filter((file) => /\.ya?ml$/.test(file));
  assert.ok(files.length > 0, "no workflow found");
  for (const file of files) {
    const source = await readFile(path.join(WORKFLOWS, file), "utf8");
    assert.match(source, /uses:/, `${file} uses no action`);
    assert.deepEqual(unpinnedActions(source), [], file);
  }
});

test("the pin check rejects tags, branches, and short SHAs", () => {
  const source = [
    "      - uses: actions/checkout@v7",
    "      - uses: actions/setup-node@main",
    "        uses: 'owner/repo/path@3d3c42e'",
    "      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1",
    '      - uses: "owner/repo/path@3d3c42e5aac5ba805825da76410c181273ba90b1"',
    "      - uses: ./.github/actions/local",
  ].join("\n");
  assert.deepEqual(unpinnedActions(source), [
    "actions/checkout@v7",
    "actions/setup-node@main",
    "owner/repo/path@3d3c42e",
  ]);
});

test("CI tests and builds on the minimum supported Node.js version and the current LTS", async () => {
  const source = await readFile(path.join(WORKFLOWS, "ci.yml"), "utf8");
  const { engines } = JSON.parse(await readFile(path.join(projectRoot, "package.json"), "utf8"));
  const minimum = engines.node.match(/^>=(\d+)$/)?.[1];
  assert.ok(minimum, `unexpected engines.node: ${engines.node}`);

  const matrix = source.match(/^\s*node-version:\s*\[(.*)\]\s*$/m);
  assert.ok(matrix, "no node-version matrix");
  const versions = matrix[1].split(",").map((version) => version.trim().replace(/^["']|["']$/g, ""));
  assert.deepEqual(versions, [minimum, "lts/*"]);

  const runs = [...source.matchAll(/^\s*-\s+run:\s*(.+?)\s*$/gm)].map(([, command]) => command);
  assert.deepEqual(runs, ["npm ci", "npm test", "npm run build"]);
});
