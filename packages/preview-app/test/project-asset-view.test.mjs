import assert from "node:assert/strict";
import { before, after, beforeEach, afterEach, test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";

let server, browser, context, page, root;
const tag = "black & white / code";
const fixture = {
  projects: [
    {
      name: "Fixture Project",
      slug: "fixture-project",
      organization: {
        collections: [{ id: "roundels", name: "Roundels", assetIds: ["fixture"], tags: [] }],
        tags: [tag],
        assetTags: { fixture: [tag] },
      },
    },
    {
      name: "Second Project",
      slug: "second-project",
      organization: {
        collections: [{ id: "second", name: "Second collection", assetIds: ["second"], tags: [] }],
        tags: [],
        assetTags: {},
      },
    },
  ],
  assets: [
    {
      id: "fixture",
      label: "Editor fixture",
      source: "assets/svg/fixture.svg",
      project: "Fixture Project",
    },
    {
      id: "other",
      label: "Other asset",
      source: "assets/svg/other.svg",
      project: "Fixture Project",
    },
    {
      id: "second",
      label: "Second asset",
      source: "assets/svg/fixture.svg",
      project: "Second Project",
    },
  ],
};

before(async () => {
  root = await mkdtemp(join(tmpdir(), "icon-builder-asset-view-"));
  await mkdir(join(root, "manifests"));
  server = await startPreviewTestServer({ backendRoot: root });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
  if (root) await rm(root, { recursive: true, force: true });
});
beforeEach(async () => {
  await writeFile(join(root, "manifests", "assets.json"), JSON.stringify(fixture));
  context = await browser.newContext();
  page = await context.newPage();
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({ body: "window.mermaid={initialize(){}}", contentType: "text/javascript" }),
  );
});
afterEach(async () => {
  await context?.close();
});

async function open(query = "theme=dark&keep=original") {
  await page.goto(`${server.url}/preview/index.html?${query}#project/Fixture%20Project`);
  await page.locator("#project-all-assets-heading").waitFor();
}
async function groupBy(name) {
  await page.getByRole("button", { name: /^Group by:/ }).click();
  await page.getByRole("menuitemradio", { name, exact: true }).click();
}
async function assertQuery(expected) {
  await page.waitForFunction((expected) => {
    const url = new URL(location.href);
    return Object.entries(expected).every(([key, value]) => url.searchParams.get(key) === value);
  }, expected);
}
const collection = () => page.getByLabel("Collection", { exact: true });
const tags = () => page.getByLabel("Asset tag", { exact: true });

test("view controls write shareable query parameters and restore on reload and history navigation", async () => {
  await open();
  await groupBy("Collections");
  await collection().selectOption("roundels");
  await tags().selectOption(tag);
  await assertQuery({
    groupBy: "collections",
    collection: "roundels",
    tag,
    theme: "dark",
    keep: "original",
  });
  assert.equal(new URL(page.url()).hash, "#project/Fixture%20Project");
  assert.equal(await page.locator("#project-deep-link").getAttribute("href"), page.url());
  assert.equal(await page.locator("#project-asset-grid article").count(), 1);
  const savedUrl = page.url();

  await page.reload();
  await page.getByRole("button", { name: "Group by: Collections", exact: true }).waitFor();
  assert.equal(await collection().inputValue(), "roundels");
  assert.equal(await tags().inputValue(), tag);
  assert.equal(page.url(), savedUrl);

  await page.goBack();
  await assertQuery({ groupBy: "collections", collection: "roundels", tag: null });
  await page.waitForFunction(
    () => document.getElementById("project-asset-tag-filter")?.value === "",
  );
  await page.goBack();
  await assertQuery({ groupBy: "collections", collection: null, tag: null });
  await page.waitForFunction(
    () => document.getElementById("project-collection-filter")?.value === "",
  );
  await page.goForward();
  await page.goForward();
  await assertQuery({ collection: "roundels", tag });
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await assertQuery({ groupBy: "collections", collection: null, tag: null, theme: "dark" });
  await page.goBack();
  await assertQuery({ collection: "roundels", tag });
  assert.equal(await collection().inputValue(), "roundels", "Clear filters is one history entry");
  assert.equal(await tags().inputValue(), tag);
  await groupBy("None");
  await assertQuery({ groupBy: null, collection: "roundels", tag });
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await assertQuery({
    groupBy: null,
    collection: null,
    tag: null,
    theme: "dark",
    keep: "original",
  });
});

test("direct links restore filters, invalid values are removed, and project navigation keeps valid destinations", async () => {
  const query = new URLSearchParams({
    theme: "dark",
    keep: "original",
    groupBy: "collections",
    collection: "roundels",
    tag,
  });
  await open(query.toString());
  assert.equal(await collection().inputValue(), "roundels");
  assert.equal(await tags().inputValue(), tag);
  assert.equal(await page.locator("#project-asset-grid section").count(), 1);

  await open("theme=light&keep=original&groupBy=unsupported&collection=missing&tag=missing");
  await assertQuery({
    groupBy: null,
    collection: null,
    tag: null,
    theme: "light",
    keep: "original",
  });
  await page.getByRole("button", { name: "Group by: None", exact: true }).waitFor();
  assert.equal(await page.locator("#project-asset-grid > article").count(), 2);

  await page.evaluate(() => {
    history.pushState(
      null,
      "",
      "?theme=dark&collection=second&groupBy=collections#project/Second%20Project",
    );
    dispatchEvent(new HashChangeEvent("hashchange"));
  });
  await page.locator("#project-detail-title").filter({ hasText: "Second Project" }).waitFor();
  await assertQuery({ collection: "second", groupBy: "collections", theme: "dark" });
  assert.equal(
    await collection().inputValue(),
    "second",
    "Old project does not clear a destination's collection",
  );
});

test("renaming a selected tag or deleting a selected collection removes stale query values", async () => {
  await open(
    new URLSearchParams({
      theme: "dark",
      groupBy: "collections",
      collection: "roundels",
      tag,
    }).toString(),
  );
  await page.locator(".project-organization-manager > summary").click();
  const rename = page.locator(".organization-tag-manager form").filter({
    has: page.getByRole("textbox", { name: `Rename tag ${tag}`, exact: true }),
  });
  await rename.getByRole("textbox").fill("renamed");
  await rename.getByRole("button", { name: "Rename tag", exact: true }).click();
  await assertQuery({ tag: null, collection: "roundels", groupBy: "collections" });
  await page.locator(".organization-collection-editor > summary").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete collection", exact: true }).click();
  await assertQuery({ collection: null, tag: null, groupBy: "collections", theme: "dark" });
  assert.equal(await page.locator("#project-deep-link").getAttribute("href"), page.url());
});
