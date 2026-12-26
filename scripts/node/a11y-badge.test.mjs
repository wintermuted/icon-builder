import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { badgeFor } from "./a11y-badge.mjs";

// A file URL, because Node reads an absolute Windows path as a URL with a "c:" scheme.
const reporter = new URL("./a11y-report.mjs", import.meta.url).href;
const cli = fileURLToPath(new URL("./a11y-badge.mjs", import.meta.url));
let directory;
before(async () => (directory = await mkdtemp(join(tmpdir(), "a11y-badge-"))));
after(() => rm(directory, { recursive: true, force: true }));

// Runs a test file through the reporter, as CI runs the page scans, and returns its report.
async function report(source) {
  const file = join(directory, `scans-${Math.random().toString(36).slice(2)}.test.mjs`);
  const out = `${file}.json`;
  await writeFile(file, `import { describe, test } from "node:test";\n${source}`);
  // Without NODE_TEST_CONTEXT, the nested run uses its own reporters instead of reporting to this one.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  spawnSync(
    process.execPath,
    ["--test", `--test-reporter=${reporter}`, `--test-reporter-destination=${out}`, file],
    { env },
  );
  return JSON.parse(await readFile(out, "utf8"));
}

function badgeFile(args) {
  const out = join(directory, `badge-${Math.random().toString(36).slice(2)}.json`);
  const result = spawnSync(process.execPath, [cli, ...args, "--out", out]);
  return readFile(out, "utf8").then((text) => ({ status: result.status, ...JSON.parse(text) }));
}

test("counts the top-level tests that ran, leaving out skipped and todo tests", async () => {
  const results = await report(`
test("home", () => {});
test("about", (t) => { t.test("a subtest", () => {}); });
test("skipped", { skip: "not yet" }, () => {});
test("todo", { todo: true }, () => { throw new Error("unfinished"); });
describe("dialogs", () => { test("organize", () => {}); });`);
  assert.deepEqual(
    results.tests.map(({ name, status }) => `${name} ${status}`),
    ["home passed", "about passed", "skipped skipped", "todo skipped", "organize passed"],
  );
  assert.deepEqual(badgeFor(results), {
    schemaVersion: 1,
    label: "WCAG 2.2 AA checks",
    message: "passing · 3 tests",
    color: "1a7f37",
  });
});

test("a failing scan turns the badge red with the count", async () => {
  const results = await report(`
test("home", () => {});
test("asset editor", () => { throw new Error("color-contrast"); });
describe("dialogs", () => { test("organize", () => { throw new Error("label"); }); });`);
  assert.deepEqual(badgeFor(results), {
    schemaVersion: 1,
    label: "WCAG 2.2 AA checks",
    message: "failing · 2 of 3 tests",
    color: "cf222e",
  });
});

test("a scan file that fails to load fails the badge", async () => {
  const results = await report(`throw new Error("no server");`);
  assert.equal(badgeFor(results).message, "failing · 1 of 1 test");
});

test("a failed run fails the badge even when every scan passed", () => {
  const results = { tests: [{ name: "home", status: "passed" }] };
  assert.equal(badgeFor(results, "success").message, "passing · 1 test");
  assert.equal(badgeFor(results, "failure").message, "failing · run error");
  assert.equal(badgeFor(results, "failure").color, "cf222e");
});

test("no report, or no scans, writes 'no scans ran' and fails with --exit-code", async () => {
  const missing = await badgeFile(["--report", join(directory, "missing.json"), "--exit-code"]);
  assert.equal(missing.message, "failing · no scans ran");
  assert.equal(missing.color, "cf222e");
  assert.equal(missing.status, 1);
  assert.equal(badgeFor({ tests: [] }).message, "failing · no scans ran");
});

test("a passing badge exits 0 with --exit-code", async () => {
  const path = join(directory, "passing.json");
  await writeFile(path, JSON.stringify({ tests: [{ name: "home", status: "passed" }] }));
  const passing = await badgeFile(["--report", path, "--outcome", "success", "--exit-code"]);
  assert.equal(passing.message, "passing · 1 test");
  assert.equal(passing.status, 0);
});
