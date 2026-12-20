import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { replaceFile } from "../../preview-server/src/manifest.ts";

async function fixture(t, run) {
  const root = await fs.mkdtemp(join(tmpdir(), "icon-builder-manifest-write-"));
  const path = join(root, "assets.json");
  await fs.writeFile(path, "original");
  try {
    await run({ root, path });
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
    await fs.rm(root, { recursive: true, force: true });
  }
}

test("atomic replacement retries transient rename locks without changing the original early", async (t) => {
  await fixture(t, async ({ root, path }) => {
    const rename = fs.rename;
    const codes = ["EPERM", "EACCES", "EBUSY"];
    let attempts = 0;
    t.mock.method(fs, "rename", async (source, destination) => {
      assert.equal(destination, path);
      assert.equal(await fs.readFile(source, "utf8"), "updated");
      assert.equal(await fs.readFile(path, "utf8"), "original");
      const code = codes[attempts++];
      if (code) throw Object.assign(new Error("File is locked"), { code });
      await rename(source, destination);
    });
    syncBuiltinESMExports();

    await replaceFile(path, "updated");

    assert.equal(attempts, 4);
    assert.equal(await fs.readFile(path, "utf8"), "updated");
    assert.deepEqual(await fs.readdir(root), ["assets.json"]);
  });
});

test("persistent rename locks report the error and preserve the original with no temp files", async (t) => {
  await fixture(t, async ({ root, path }) => {
    const error = Object.assign(new Error("File remains locked"), { code: "EPERM" });
    const rename = t.mock.method(fs, "rename", async () => {
      throw error;
    });
    syncBuiltinESMExports();

    await assert.rejects(replaceFile(path, "updated"), (actual) => actual === error);

    assert.equal(rename.mock.callCount(), 7);
    assert.equal(await fs.readFile(path, "utf8"), "original");
    assert.deepEqual(await fs.readdir(root), ["assets.json"]);
  });
});

test("unrelated rename errors fail immediately without modifying the original", async (t) => {
  await fixture(t, async ({ root, path }) => {
    const error = Object.assign(new Error("I/O failure"), { code: "EIO" });
    const rename = t.mock.method(fs, "rename", async () => {
      throw error;
    });
    syncBuiltinESMExports();

    await assert.rejects(replaceFile(path, "updated"), (actual) => actual === error);

    assert.equal(rename.mock.callCount(), 1);
    assert.equal(await fs.readFile(path, "utf8"), "original");
    assert.deepEqual(await fs.readdir(root), ["assets.json"]);
  });
});
