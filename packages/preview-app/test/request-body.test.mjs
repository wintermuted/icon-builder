import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { createServer as createHttpServer, request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

// The preview server holds each request body in memory, so it reads at most 3 MB of one, or 32 MB of
// a steering image upload, and answers anything larger with request_too_large and the limit.
const MB = 1024 * 1024;
const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="8" height="8"/></svg>\n';
let vite, createRequestHandler, CanvasService, canvasHttp, cache;
before(async () => {
  cache = await mkdtemp(join(tmpdir(), "request-body-cache-"));
  vite = await createServer({
    cacheDir: cache,
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  ({ createRequestHandler } = await vite.ssrLoadModule("/packages/preview-server/src/routes.ts"));
  ({ CanvasService } = await vite.ssrLoadModule("/packages/preview-server/src/canvas-service.ts"));
  ({ canvasHttp } = await vite.ssrLoadModule("/packages/preview-server/src/canvas-http.ts"));
});
after(async () => {
  await vite?.close();
  if (cache) await rm(cache, { recursive: true, force: true });
});

/**
 * Serves a fixture repository with the preview server's routes, or in `canvas` mode with the
 * canvas's, and runs `work` with its origin and a token for an open canvas panel.
 */
async function serve(work, { canvas = false } = {}) {
  const root = await mkdtemp(join(tmpdir(), "icon-builder-request-body-"));
  await mkdir(join(root, "assets", "svg", "fixture"), { recursive: true });
  await mkdir(join(root, "manifests"));
  await writeFile(join(root, "assets", "svg", "fixture", "mark.svg"), svg);
  await writeFile(
    join(root, "manifests", "assets.json"),
    JSON.stringify({
      projects: [{ name: "Fixture", slug: "fixture" }],
      assets: [{ id: "mark", source: "assets/svg/fixture/mark.svg", project: "Fixture" }],
    }),
  );
  const legacy = createRequestHandler({
    root,
    reload: { suppressFor() {}, beginMutation: () => () => {} },
  });
  const service = new CanvasService(root);
  const handler = canvas ? canvasHttp(service, legacy) : legacy;
  const server = createHttpServer((req, res) => void handler(req, res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  service.origin = origin;
  const token = canvas
    ? new URL((await service.invoke("open", { instanceId: "body" })).url).searchParams.get("panel")
    : "";
  try {
    await work({ root, origin, token });
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
}

/**
 * Posts `parts` to a URL, the next after the one before has gone, and resolves to the response's
 * status and JSON body. A `length` sets the Content-Length; the request then waits for the
 * response instead of sending the rest.
 */
function post(url, parts, { token, length } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["x-icon-canvas-token"] = token;
    if (length !== undefined) headers["Content-Length"] = length;
    const req = httpRequest(url, { method: "POST", headers }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        resolve({ status: res.statusCode, data: JSON.parse(body) });
        req.destroy();
      });
    });
    req.on("error", reject);
    req.setTimeout(10000, () => req.destroy(new Error("No response within 10 seconds")));
    const [first, ...rest] = parts;
    req.write(first);
    if (length !== undefined) return;
    let index = 0;
    const next = () => {
      if (index < rest.length) req.write(rest[index++], () => setTimeout(next, 20));
      else req.end();
    };
    setTimeout(next, 20);
  });
}

/** Returns a JSON request body that saves `text` as the fixture's SVG, padded to `size` bytes. */
function assetBody(text, size = 0) {
  const body = JSON.stringify({ id: "mark", svg: text });
  return body.replace("</svg>", `</svg>${" ".repeat(Math.max(0, size - body.length))}`);
}

test("a body over 3 MB is refused with its limit, and the server keeps answering", () =>
  serve(async ({ origin }) => {
    const tooLarge = { status: 413, data: { code: "request_too_large", values: { maximum: 3 } } };
    assert.deepEqual(await post(`${origin}/~asset`, [assetBody(svg, 3 * MB + 1)]), tooLarge);
    // A Content-Length over the limit is refused before the body arrives.
    assert.deepEqual(
      await post(`${origin}/~asset`, ['{"id":"mark"'], { length: 3 * MB + 1 }),
      tooLarge,
    );
    assert.deepEqual(await post(`${origin}/~asset`, [assetBody(svg)]), {
      status: 200,
      data: { ok: true, source: "assets/svg/fixture/mark.svg" },
    });
  }));

test("a steering image upload may be up to 32 MB", () =>
  serve(async ({ origin }) => {
    const upload = JSON.stringify({
      project: "Missing",
      filename: "large.png",
      dataUrl: `data:image/png;base64,${"A".repeat(4 * MB)}`,
    });
    // The body is read, so the request fails on the project instead.
    const read = await post(`${origin}/~grounding-image`, [upload]);
    assert.equal(read.data.code, "project_not_found");
    assert.deepEqual(await post(`${origin}/~grounding-image`, ["{"], { length: 32 * MB + 1 }), {
      status: 413,
      data: { code: "request_too_large", values: { maximum: 32 } },
    });
  }));

test("a canvas request over 3 MB is refused with its limit", () =>
  serve(
    async ({ origin, token }) => {
      assert.deepEqual(await post(`${origin}/~asset`, [assetBody(svg, 3 * MB + 1)], { token }), {
        status: 413,
        data: { code: "request_too_large", values: { maximum: 3 } },
      });
    },
    { canvas: true },
  ));

test("a character split between two parts of a body is kept", () =>
  serve(async ({ root, origin }) => {
    const unicode = '<svg xmlns="http://www.w3.org/2000/svg"><text>🧭 日本語</text></svg>\n';
    const bytes = Buffer.from(assetBody(unicode));
    const split = bytes.indexOf(Buffer.from("🧭")) + 1;
    const saved = await post(`${origin}/~asset`, [bytes.subarray(0, split), bytes.subarray(split)]);
    assert.equal(saved.status, 200);
    assert.equal(
      await readFile(join(root, "assets", "svg", "fixture", "mark.svg"), "utf8"),
      unicode,
    );
  }));
