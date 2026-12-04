import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import test from "node:test";

const execute = promisify(execFile);
const script = fileURLToPath(new URL("./browser-bundle-size.mjs", import.meta.url));

test("badge totals include lazy chunks but exclude maps and metadata", async () => {
  const directory = await mkdtemp(join(tmpdir(), "icon-builder-bundle-size-"));
  try {
    const bundle = join(directory, "app");
    const files = {
      "preview/index.html": "<html><script src='./assets/main.js'></script></html>",
      "preview/assets/main.js": "console.log('hello');",
      "preview/assets/lazy.js": "export const diagram = 'lazy';",
      "preview/assets/style.css": "body { color: red; }",
      "preview/assets/font.woff2": Buffer.from([0, 1, 2, 3]),
    };
    for (const [path, content] of Object.entries({
      ...files,
      "preview/assets/main.js.map": "not downloaded",
      ".vite/manifest.json": "build metadata",
    })) {
      await mkdir(dirname(join(bundle, path)), { recursive: true });
      await writeFile(join(bundle, path), content);
    }
    await mkdir(join(directory, "storybook"));
    await writeFile(join(directory, "storybook/index.html"), "separate application");
    const badgePath = join(directory, "site/badges/browser-size.json");
    const summaryPath = join(directory, "summary.md");
    const { stdout } = await execute(process.execPath, [script, bundle, badgePath], {
      env: { ...process.env, GITHUB_STEP_SUMMARY: summaryPath },
    });
    const expectedGzip = Object.values(files).reduce(
      (total, content) => total + gzipSync(content).length,
      0,
    );
    const badge = JSON.parse(await readFile(badgePath, "utf8"));
    assert.deepEqual(badge, {
      schemaVersion: 1,
      label: "browser bundle (gzip)",
      message: `${expectedGzip} B`,
      color: "blue",
    });
    assert.match(stdout, /across 5 files/);
    assert.equal(await readFile(summaryPath, "utf8"), stdout);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("badge sizes scale to readable units", async () => {
  const directory = await mkdtemp(join(tmpdir(), "icon-builder-bundle-units-"));
  try {
    await mkdir(join(directory, "preview"));
    const content = Buffer.alloc(8000);
    for (let index = 0; index < content.length; index += 1) {
      content[index] = (index * 37 + (index >> 3)) % 256;
    }
    await writeFile(join(directory, "preview/index.html"), content);
    const badgePath = join(directory, "badge.json");
    await execute(process.execPath, [script, directory, badgePath], {
      env: { ...process.env, GITHUB_STEP_SUMMARY: "" },
    });
    const badge = JSON.parse(await readFile(badgePath, "utf8"));
    const size = gzipSync(content).length;
    assert.ok(size >= 1000 && size < 1_000_000);
    assert.equal(badge.message, `${(size / 1000).toFixed(2)} KB`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("missing build output fails rather than publishing a zero-size badge", async () => {
  const directory = await mkdtemp(join(tmpdir(), "icon-builder-bundle-missing-"));
  try {
    const badgePath = join(directory, "badge.json");
    await assert.rejects(execute(process.execPath, [script, directory, badgePath]), /ENOENT/);
    await assert.rejects(readFile(badgePath), /ENOENT/);
    await assert.rejects(execute(process.execPath, [script]), /Usage:/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
