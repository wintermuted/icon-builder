import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let loader, i18n, serverErrorMessage, PREVIEW_ERROR_CODES, errorMessage, fetchServer;
let LocalizedError, readServerResponse;
before(async () => {
  // The i18n config sets <html lang> and dir when it loads.
  globalThis.document ??= { documentElement: {} };
  loader = await createServer({
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  ({ default: i18n } = await loader.ssrLoadModule("/packages/preview-app/src/i18n/config.ts"));
  ({ serverErrorMessage, errorMessage, fetchServer, LocalizedError, readServerResponse } =
    await loader.ssrLoadModule("/packages/preview-app/src/server-errors.ts"));
  ({ PREVIEW_ERROR_CODES } = await loader.ssrLoadModule("/packages/preview-server/src/errors.ts"));
  await i18n.changeLanguage("en");
});
after(async () => loader?.close());

const values = {
  assetId: "brand-mark",
  project: "Overworld",
  color: "#257375",
  name: "Signals",
  maximum: 1000,
};

test("every preview server error code has its own catalog message", () => {
  const messages = new Set();
  for (const code of PREVIEW_ERROR_CODES) {
    const message = serverErrorMessage({ code, values }, "fallback");
    assert.notEqual(message, "fallback", code);
    assert.doesNotMatch(message, /\{\{|serverErrors\./, code);
    messages.add(message);
  }
  assert.equal(messages.size, PREVIEW_ERROR_CODES.length, "Each code has a distinct message");
});

test("error messages fill in the values the server sends, formatted for the language", () => {
  const message = (code) => serverErrorMessage({ code, values }, "fallback");
  assert.equal(message("asset_not_found"), "No asset has the ID brand-mark.");
  assert.equal(message("project_not_found"), "There's no project named Overworld.");
  assert.equal(
    message("color_unavailable"),
    "#257375 isn't in this project's image palettes or custom colors.",
  );
  assert.equal(message("duplicate_tag"), "A tag named Signals already exists in this project.");
  assert.equal(message("invalid_tag_name"), "Enter a tag name of 1 to 1,000 characters.");
  assert.equal(
    serverErrorMessage({ code: "invalid_project" }, "fallback"),
    "Enter a project name of 1 to 100 characters.",
  );
});

test("responses without a known code use the caller's fallback message", () => {
  for (const body of [undefined, null, "Bad gateway", { error: "English" }, { code: "future" }])
    assert.equal(serverErrorMessage(body, "Rename failed"), "Rename failed");
});

test("the browser's own error text is replaced with the action's catalog message", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  // fetch's TypeError and JSON.parse's SyntaxError carry the browser's English text.
  const replaced = [new TypeError("Failed to fetch"), new SyntaxError("Unexpected token")];
  for (const error of replaced) assert.equal(errorMessage(error, "Rename failed"), "Rename failed");
  // The replaced error stays available for debugging in the console.
  assert.deepEqual(
    logged.mock.calls.map((call) => call.arguments),
    replaced.map((error) => [error]),
  );
  const response = new Response(JSON.stringify({ code: "duplicate_tag", values }), { status: 409 });
  const rejection = await readServerResponse(response, "fallback").catch((error) => error);
  assert.ok(rejection instanceof LocalizedError);
  assert.equal(
    errorMessage(rejection, "Rename failed"),
    "A tag named Signals already exists in this project.",
  );
  assert.equal(logged.mock.callCount(), replaced.length);
});

test("a request that can't reach the server fails with a catalog message", async (t) => {
  t.mock.method(globalThis, "fetch", () => Promise.reject(new TypeError("Failed to fetch")));
  const rejection = await fetchServer("/~asset").catch((error) => error);
  assert.ok(rejection instanceof LocalizedError);
  assert.equal(rejection.message, i18n.t("serverErrors.unreachable"));
  assert.doesNotMatch(rejection.message, /Failed to fetch|serverErrors\./);
});

test("a missing or malformed data file fails with a catalog message", async (t) => {
  const { loadJson } = await loader.ssrLoadModule("/packages/preview-app/src/app-shell.ts");
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 404 }));
  const load = () => loadJson("../manifests/assets.json").catch((error) => error);
  let rejection = await load();
  assert.ok(rejection instanceof LocalizedError);
  assert.equal(
    rejection.message,
    "Couldn't load ../manifests/assets.json. The server responded with status 404.",
  );
  fetch.mock.mockImplementation(async () => new Response("{oops", { status: 200 }));
  rejection = await load();
  assert.ok(rejection instanceof LocalizedError);
  assert.equal(rejection.message, "../manifests/assets.json isn't valid JSON.");
});

test("the page title follows the active language", async () => {
  const { appState } = await loader.ssrLoadModule("/packages/preview-app/src/app-state.ts");
  const { showRouteTitle } = await loader.ssrLoadModule("/packages/preview-app/src/page-title.ts");
  appState.projectMetaByName.set("Overworld", { name: "Overworld" });
  try {
    showRouteTitle({ tab: "logos", page: "project", projectName: "Overworld" });
    assert.equal(document.title, "Overworld | Icon Builder");
    await i18n.changeLanguage("en-XA");
    assert.equal(
      document.title,
      i18n.t("app.pageTitle", { page: "Overworld", app: i18n.t("app.productName") }),
    );
    assert.notEqual(document.title, "Overworld | Icon Builder");
    showRouteTitle({ tab: "diagrams", page: "collection" });
    assert.equal(
      document.title,
      i18n.t("app.pageTitle", { page: i18n.t("app.nav.about"), app: i18n.t("app.productName") }),
    );
  } finally {
    await i18n.changeLanguage("en");
    appState.projectMetaByName.delete("Overworld");
  }
  assert.equal(document.title, "About | Icon Builder");
});
