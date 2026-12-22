import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { createServer as createNetServer } from "node:net";
import { promisify } from "node:util";
import { stripTypeScriptTypes, syncBuiltinESMExports } from "node:module";
import fs from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "vite";
import { buildSpecIndex } from "../../workflows/src/build-spec-index.ts";
import { createReloadGuard } from "../../preview-server/src/reload.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const execute = promisify(execFile);

async function freePort() {
  const probe = createNetServer().listen(0);
  await once(probe, "listening");
  const { port } = probe.address();
  await new Promise((done) => probe.close(done));
  return port;
}

// Creates a repository root whose built preview server is `serverSource`.
async function captureFixture(t, serverSource) {
  const fixture = await mkdtemp(join(tmpdir(), "icon-builder-capture-"));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const entry = join(fixture, "dist/packages/preview-server/src/index.js");
  await mkdir(join(entry, ".."), { recursive: true });
  await writeFile(entry, serverSource);
  return fixture;
}

// A stand-in preview server that starts listening after `startDelay` milliseconds.
function slowPreviewServer(startDelay) {
  return `
const { createServer } = require("node:http");
const port = Number(process.argv[process.argv.indexOf("--port") + 1]);
setTimeout(() => {
  createServer((request, response) => {
    response.writeHead(200, { "Content-Type": "text/html" });
    response.end('<div id="logo-groups"><div class="logo-group">Logo</div></div>');
  }).listen(port);
}, ${startDelay});
`;
}

// Loads the capture workflow through Vite and records every browser it launches.
async function loadCapturePreview(t) {
  const loader = await createServer({
    root,
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => loader.close());
  const browsers = [];
  const launch = chromium.launch.bind(chromium);
  t.mock.method(chromium, "launch", async (options) => {
    const browser = await launch(options);
    browsers.push(browser);
    return browser;
  });
  t.after(() => Promise.all(browsers.map((browser) => browser.close())));
  const { capturePreview } = await loader.ssrLoadModule(
    "/packages/workflows/src/capture-preview.ts",
  );
  return { capturePreview, browsers };
}

test("reload suppression covers overlapping slow mutations without shortening the drain window", (t) => {
  let now = 0;
  t.mock.method(Date, "now", () => now);
  const guard = createReloadGuard();
  const finishFirst = guard.beginMutation();
  const finishSecond = guard.beginMutation();
  now = 10_000;
  assert.equal(guard.isSuppressed(), true);
  guard.suppressFor(2000);
  finishFirst();
  now = 13_000;
  assert.equal(guard.isSuppressed(), true, "Another save is still running");
  guard.suppressFor(2000);
  guard.suppressFor(1000);
  finishSecond();
  now = 14_500;
  assert.equal(guard.isSuppressed(), true, "A shorter request must not shorten suppression");
  now = 15_000;
  assert.equal(guard.isSuppressed(), false);
});

test("the compatibility spec-index entrypoint rebuilds and reports errors", async () => {
  const source = await readFile(join(root, "packages/workflows/src/build-spec-index.ts"), "utf8");
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(
    stripTypeScriptTypes(source, { mode: "strip" }),
  ).toString("base64")}`;
  const wrapper = (await readFile(join(root, "scripts/node/build-spec-index.mjs"), "utf8")).replace(
    "../../dist/packages/workflows/src/build-spec-index.js",
    moduleUrl,
  );
  const fixture = await mkdtemp(join(tmpdir(), "icon-builder-spec-entrypoint-"));
  try {
    await mkdir(join(fixture, "specs"));
    await mkdir(join(fixture, "preview"));
    await writeFile(join(fixture, "specs/example.md"), "# Example\n\n```mermaid\nA-->B\n```\n");
    await execute(process.execPath, ["--input-type=module", "--eval", wrapper], { cwd: fixture });
    const index = JSON.parse(await readFile(join(fixture, "preview/spec-index.json"), "utf8"));
    assert.equal(index.diagrams[0].code, "A-->B");
    await rm(join(fixture, "specs/example.md"));
    await rmdir(join(fixture, "specs"));
    await assert.rejects(
      execute(process.execPath, ["--input-type=module", "--eval", wrapper], { cwd: fixture }),
      (error) => error.code === 1 && /Spec index build failed/.test(error.stderr),
    );
  } finally {
    await rm(fixture, { recursive: true });
  }
});

test("spec files with CRLF line endings are indexed like LF files", async (t) => {
  const fixture = await mkdtemp(join(tmpdir(), "icon-builder-spec-crlf-"));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  await mkdir(join(fixture, "specs"));
  await mkdir(join(fixture, "preview"));
  const spec = "# Flow\n\n```mermaid\nflowchart LR\n  A-->B\n```\n";
  await writeFile(join(fixture, "specs/lf.md"), spec);
  await writeFile(join(fixture, "specs/crlf.md"), spec.replaceAll("\n", "\r\n"));
  await buildSpecIndex(fixture);
  const index = JSON.parse(await readFile(join(fixture, "preview/spec-index.json"), "utf8"));
  const diagrams = index.diagrams
    .map(({ id, title, code }) => ({ id, title, code }))
    .sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(diagrams, [
    { id: "crlf-1", title: "Flow", code: "flowchart LR\n  A-->B" },
    { id: "lf-1", title: "Flow", code: "flowchart LR\n  A-->B" },
  ]);
});

test("preview capture waits for a server that is slower than 900 ms to start", async (t) => {
  const { capturePreview } = await loadCapturePreview(t);
  const fixture = await captureFixture(t, slowPreviewServer(1500));
  await capturePreview({ root: fixture, port: await freePort() });
  await access(join(fixture, "outputs/screenshots/preview-light.png"));
  await access(join(fixture, "outputs/screenshots/preview-dark.png"));
});

test("a failed preview capture still closes the browser", async (t) => {
  const { capturePreview, browsers } = await loadCapturePreview(t);
  const fixture = await captureFixture(t, slowPreviewServer(0));
  // A directory where the screenshot goes makes the first capture fail.
  await mkdir(join(fixture, "outputs/screenshots/preview-light.png"), { recursive: true });
  await assert.rejects(capturePreview({ root: fixture, port: await freePort() }));
  assert.equal(browsers.length, 1);
  assert.equal(browsers[0].isConnected(), false, "An open browser keeps the process alive");
});

test("preview capture fails fast when the server exits before it answers", async (t) => {
  const { capturePreview, browsers } = await loadCapturePreview(t);
  const fixture = await captureFixture(t, "process.exit(3);");
  await assert.rejects(
    capturePreview({ root: fixture, port: await freePort() }),
    /preview server exited \(3\)/,
  );
  assert.equal(browsers.length, 0);
});

test("API writes suppress watcher reloads before the write promise resolves but external edits still reload", async (t) => {
  const fixture = await mkdtemp(join(tmpdir(), "icon-builder-reload-race-"));
  const loader = await createServer({
    root,
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  let server;
  try {
    for (const directory of ["manifests", "specs", "preview"])
      await mkdir(join(fixture, directory));
    const manifest = join(fixture, "manifests", "assets.json");
    await writeFile(
      manifest,
      JSON.stringify({
        projects: [{ name: "Fixture", slug: "fixture" }],
        assets: [{ id: "mark", project: "Fixture", source: "assets/svg/mark.svg" }],
      }),
    );
    const { createPreviewBackend } = await loader.ssrLoadModule(
      "/packages/preview-app/vite-backend.ts",
    );
    server = await createServer({
      root: fixture,
      configFile: false,
      plugins: [createPreviewBackend(fixture)],
      server: { host: "127.0.0.1", port: 0, hmr: false },
      optimizeDeps: { noDiscovery: true },
    });
    const messages = [];
    server.ws.send = (message) => messages.push(message);
    await server.listen();
    const url = `http://127.0.0.1:${server.httpServer.address().port}`;
    const rename = fs.rename;
    t.mock.method(fs, "rename", async (source, destination) => {
      await rename(source, destination);
      if (destination === manifest) {
        server.watcher.emit("change", manifest);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    });
    syncBuiltinESMExports();
    const response = await fetch(`${url}/~project-organization`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project: "Fixture",
        mutation: { action: "create-collection", name: "Signals" },
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(
      JSON.parse(await readFile(manifest, "utf8")).projects[0].organization.collections[0].name,
      "Signals",
    );
    assert.equal(
      messages.filter((message) => message.type === "full-reload").length,
      0,
      "A filesystem event can arrive before await writeManifest returns",
    );
    await new Promise((resolve) => setTimeout(resolve, 1100));
    server.watcher.emit("change", manifest);
    assert.equal(
      messages.filter((message) => message.type === "full-reload").length,
      1,
      "External changes still refresh other browser views",
    );
    const invalid = await fetch(`${url}/~project-organization`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project: "Fixture",
        mutation: { action: "create-collection", name: "" },
      }),
    });
    assert.equal(invalid.status, 400);
    server.watcher.emit("change", manifest);
    assert.equal(
      messages.filter((message) => message.type === "full-reload").length,
      2,
      "Failed requests must release mutation suppression",
    );
    server.watcher.emit("change", join(fixture, "assets", "svg", "mark.svg"));
    assert.equal(
      messages.filter((message) => message.type === "full-reload").length,
      3,
      "External SVG edits still refresh the preview",
    );
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
    await server?.close();
    await loader.close();
    await rm(fixture, { recursive: true, force: true });
  }
});

test("Vite serves the preview URL, repository data, and existing backend API", async () => {
  const cache = await mkdtemp(join(tmpdir(), "icon-builder-vite-cache-"));
  const server = await createServer({
    cacheDir: cache,
    configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
    server: { host: "127.0.0.1", port: 0, strictPort: true },
    optimizeDeps: { noDiscovery: true },
  });

  try {
    await server.listen();
    const address = server.httpServer.address();
    const url = `http://127.0.0.1:${address.port}`;
    const redirect = await fetch(`${url}/?theme=dark`, { redirect: "manual" });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get("location"), "/preview/index.html?theme=dark");
    const html = await (await fetch(`${url}/preview/index.html`)).text();
    assert.match(html, /@vite\/client/);
    assert.match(html, /main\.tsx/);
    const manifest = await (await fetch(`${url}/manifests/assets.json`)).json();
    const expected = JSON.parse(await readFile(`${root}manifests/assets.json`, "utf8"));
    assert.deepEqual(manifest, expected);
    const response = await fetch(`${url}/~asset`, { method: "POST", body: "not JSON" });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Invalid JSON" });
    const specs = await (await fetch(`${url}/preview/spec-index.json`)).json();
    assert.ok(Array.isArray(specs.diagrams));

    const { serveStaticFile, parseServerArgs } = await server.ssrLoadModule(
      "/packages/preview-server/src/config.ts",
    );
    assert.equal(parseServerArgs(["--built"]).built, true);
    const fixture = await mkdtemp(join(tmpdir(), "icon-builder-vite-output-"));
    try {
      const files = {
        "dist/preview-app/preview/index.html": "<html><body>Built app</body></html>",
        "dist/preview-app/preview/assets/app.js": "export const built = true;",
        "preview/spec-index.json": '{"diagrams":[]}',
        "assets/svg/example.svg": "<svg></svg>",
      };
      for (const [path, content] of Object.entries(files)) {
        const target = join(fixture, path);
        await mkdir(join(target, ".."), { recursive: true });
        await writeFile(target, content);
      }
      for (const [path, expectedBody] of [
        ["/preview/index.html", files["dist/preview-app/preview/index.html"]],
        ["/preview/assets/app.js", files["dist/preview-app/preview/assets/app.js"]],
        ["/preview/spec-index.json", files["preview/spec-index.json"]],
        ["/assets/svg/example.svg", files["assets/svg/example.svg"]],
      ]) {
        const response = {
          body: "",
          writeHead(status) {
            assert.equal(status, 200);
          },
          end(body) {
            this.body = String(body);
          },
        };
        await serveStaticFile({ url: path }, response, {
          root: fixture,
          built: true,
          reloadSnippet: "",
        });

        assert.equal(response.body, expectedBody);
      }
    } finally {
      await rm(fixture, { recursive: true });
    }
  } finally {
    await server.close();
    await rm(cache, { recursive: true, force: true });
  }
});
