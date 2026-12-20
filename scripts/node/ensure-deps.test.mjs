import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = (await readFile(new URL("./ensure-deps.mjs", import.meta.url), "utf8")).replace(
  /^import .*;\r?\n/gm,
  "",
);

function checkDependencies({
  linked = false,
  installLinks = true,
  installStatus = 0,
  checkOnly = false,
} = {}) {
  const installs = [];
  const checks = [];
  const messages = [];
  let exitCode = 0;
  const exit = {};
  try {
    runInNewContext(source, {
      join,
      existsSync: () => true,
      createRequire: () => ({
        resolve(name) {
          if (name === "@wm-asset-workflows/ui-components" && !linked) {
            throw Object.assign(new Error("Workspace link missing"), { code: "MODULE_NOT_FOUND" });
          }
          return name;
        },
      }),
      process: {
        cwd: () => "fixture",
        platform: "win32",
        execPath: "node",
        argv: ["node", "ensure-deps.mjs", ...(checkOnly ? ["--check-only"] : [])],
        exit(code) {
          exitCode = code;
          throw exit;
        },
      },
      console: {
        log: (message) => messages.push(message),
        error: (message) => messages.push(message),
      },
      environmentRegistryArgs: () => [],
      spawnSync(command, args, options) {
        if (command === "npm") {
          installs.push({ command, args });
          return { status: installStatus };
        }
        checks.push({ command, args, options });
        const fresh = checkDependencies({ linked: installLinks, checkOnly: true });
        messages.push(...fresh.messages);
        return { status: fresh.exitCode };
      },
    });
  } catch (error) {
    if (error !== exit) throw error;
  }
  return { installs, checks, messages, exitCode };
}

test("an existing install missing only the UI workspace link installs and rechecks dependencies", () => {
  const result = checkDependencies();
  assert.equal(result.exitCode, 0);
  assert.equal(result.installs.length, 1);
  assert.equal(result.installs[0].command, "npm");
  assert.equal(result.installs[0].args[0], "install");
  assert.equal(result.checks.length, 1);
  assert.equal(result.checks[0].command, "node");
  assert.deepEqual(Array.from(result.checks[0].args), ["ensure-deps.mjs", "--check-only"]);
  assert.equal(result.checks[0].options.cwd, "fixture");
  assert.equal(result.checks[0].options.shell, undefined);
  assert.match(result.messages[0], /missing @wm-asset-workflows\/ui-components/);
});

test("an existing UI workspace link skips installation", () => {
  const result = checkDependencies({ linked: true });
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.installs, []);
  assert.deepEqual(result.checks, []);
});

test("startup fails explicitly if installation does not restore the UI workspace link", () => {
  const result = checkDependencies({ installLinks: false });
  assert.equal(result.exitCode, 1);
  assert.match(
    result.messages.at(-1),
    /still missing after install: @wm-asset-workflows\/ui-components/,
  );
});

test("startup preserves a failed install's exit status", () => {
  const result = checkDependencies({ installStatus: 2 });
  assert.equal(result.exitCode, 2);
  assert.match(result.messages.at(-1), /npm install failed/);
  assert.deepEqual(result.checks, []);
});

test("check-only reports missing dependencies without attempting another install", () => {
  const result = checkDependencies({ checkOnly: true });
  assert.equal(result.exitCode, 1);
  assert.deepEqual(result.installs, []);
  assert.deepEqual(result.checks, []);
  assert.match(result.messages.at(-1), /still missing after install/);
});
