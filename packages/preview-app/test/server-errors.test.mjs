import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let loader, i18n, serverErrorMessage, PREVIEW_ERROR_CODES, errorMessage, fetchServer;
let LocalizedError, readServerResponse, splitMessage, translateMessage;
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
  ({ splitMessage } = await loader.ssrLoadModule("/packages/ui-components/src/message-text.tsx"));
  ({ translateMessage } = await loader.ssrLoadModule("/packages/preview-app/src/i18n/markup.ts"));
  await i18n.changeLanguage("en");
});
after(async () => loader?.close());

// Shows each name a message marks in the catalog's `<name>` tags, so expectations read like it.
const marked = (text) =>
  splitMessage(text)
    .map((part) => (part.name ? `<name>${part.text}</name>` : part.text))
    .join("");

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
  const message = (code) => marked(serverErrorMessage({ code, values }, "fallback"));
  // Names, IDs and colors are the user's data, so they're marked for the UI to leave untranslated.
  assert.equal(message("asset_not_found"), "No asset has the ID <name>brand-mark</name>.");
  assert.equal(message("project_not_found"), "There's no project named <name>Overworld</name>.");
  assert.equal(
    message("color_unavailable"),
    "<name>#257375</name> isn't in this project's image palettes or custom colors.",
  );
  assert.equal(
    message("duplicate_tag"),
    "A tag named <name>Signals</name> already exists in this project.",
  );
  assert.equal(message("invalid_tag_name"), "Enter a tag name of 1 to 1,000 characters.");
  assert.equal(
    serverErrorMessage({ code: "request_too_large", values: { maximum: "32" } }, "fallback"),
    "The request is too large. The preview server accepts up to 32 MB.",
  );
  assert.equal(
    serverErrorMessage({ code: "invalid_project" }, "fallback"),
    "Enter a project name of 1 to 100 characters.",
  );
});

test("tags and reserved characters in a value stay inside its name", () => {
  // Collection names allow `<` and `/`, and i18next doesn't escape values, because React does.
  const name = "A</name>B<name>C\uFDD1D";
  const message = serverErrorMessage({ code: "duplicate_collection", values: { name } }, "x");
  assert.deepEqual(splitMessage(message), [
    { text: "A collection named ", name: false },
    { text: "A</name>B<name>CD", name: true },
    { text: " already exists in this project.", name: false },
  ]);
  assert.deepEqual(
    splitMessage(
      translateMessage("prompts.addedToCollection", { asset: "<name>", collection: name }),
    ),
    [
      { text: "<name>", name: true },
      { text: " added to ", name: false },
      { text: "A</name>B<name>CD", name: true },
      { text: ".", name: false },
    ],
  );
  // A nested catalog message keeps its own names through `{{- regions}}`.
  const regions = i18n.t("asset.regions.element", { count: 2, name: "foreignObject" });
  assert.equal(
    marked(
      translateMessage("asset.analysis.colorHighlight", { regions, color: "#257375", layers: "x" }),
    ),
    "2 <name>foreignObject</name> elements highlighted for <name>#257375</name>; x.",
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
    marked(errorMessage(rejection, "Rename failed")),
    "A tag named <name>Signals</name> already exists in this project.",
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
    marked(rejection.message),
    "Couldn't load <name>../manifests/assets.json</name>. The server responded with status 404.",
  );
  fetch.mock.mockImplementation(async () => new Response("{oops", { status: 200 }));
  rejection = await load();
  assert.ok(rejection instanceof LocalizedError);
  assert.equal(
    marked(rejection.message),
    "<name>../manifests/assets.json</name> isn't valid JSON.",
  );
});

test("the page title follows the active language", async () => {
  const { appState } = await loader.ssrLoadModule("/packages/preview-app/src/app-state.ts");
  const { showRouteTitle } = await loader.ssrLoadModule("/packages/preview-app/src/page-title.ts");
  appState.projectMetaByName.set("Overworld", { name: "Overworld" });
  const page = "\u2068Overworld\u2069";
  try {
    showRouteTitle({ tab: "logos", page: "project", projectName: "Overworld" });
    assert.equal(document.title, `${page} | Icon Builder`);
    await i18n.changeLanguage("en-XA");
    assert.equal(document.title, i18n.t("app.pageTitle", { page, app: i18n.t("app.productName") }));
    assert.notEqual(document.title, `${page} | Icon Builder`);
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
