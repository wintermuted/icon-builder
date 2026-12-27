import assert from "node:assert/strict";
import { before, after, beforeEach, afterEach, test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";
import { focusChange } from "./focus-change.mjs";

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
      id: "second-mark",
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
const dropTray = () => page.getByRole("complementary", { name: "Collection drop targets" });

async function startDrag(source) {
  await source.hover();
  const box = await source.boundingBox();
  assert.ok(box);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 16, box.y + box.height / 2, { steps: 4 });
  await dropTray().waitFor();
}

async function hoverDropTarget(target) {
  await target.hover();
  await target.hover({ position: { x: 8, y: 8 } });
}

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

test("asset search matches partial names and IDs across grouped results and favorites", async () => {
  await open("groupBy=collections&theme=dark");
  const search = page.getByRole("searchbox", { name: "Search assets", exact: true });
  const grid = page.locator("#project-asset-grid");
  const favorites = page.locator("#project-favorites-grid");
  await grid.getByRole("button", { name: "Add Editor fixture to favorites" }).click();

  await search.fill("  EdiTor  ");
  await grid.getByRole("heading", { name: "Roundels (1)", exact: true }).waitFor();
  assert.equal(await grid.locator("article").count(), 1);
  assert.equal(await favorites.locator("article").count(), 1);

  await search.fill("-MARK");
  await grid.getByRole("heading", { name: "Other asset", exact: true }).waitFor();
  assert.equal(await grid.locator("article").count(), 1);
  assert.equal(await favorites.count(), 0);
  await assertQuery({ q: "-MARK", groupBy: "collections", theme: "dark" });
  await page.reload();
  await search.waitFor();
  assert.equal(await search.inputValue(), "-MARK");

  await collection().selectOption("roundels");
  await page.getByText("No assets match your search.", { exact: false }).waitFor();
  assert.equal(await grid.locator("article").count(), 0);
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await assertQuery({ q: null, collection: null, groupBy: "collections", theme: "dark" });
  assert.equal(await search.inputValue(), "");
  assert.equal(await grid.locator("article").count(), 2);
  assert.equal(await favorites.locator("article").count(), 1);
});

test("grouped asset sections expand and collapse independently", async () => {
  await open("groupBy=collections");
  const grid = page.locator("#project-asset-grid");
  const roundels = grid.getByRole("region", { name: "Roundels (1)", exact: true });
  const uncollected = grid.getByRole("region", { name: "Uncollected (1)", exact: true });
  const roundelsAsset = roundels.getByRole("heading", { name: "Editor fixture", exact: true });
  const uncollectedAsset = uncollected.getByRole("heading", { name: "Other asset", exact: true });
  await roundelsAsset.waitFor();
  await uncollectedAsset.waitFor();

  await roundels.locator("summary").press("Enter");
  await roundelsAsset.waitFor({ state: "hidden" });
  assert.ok(await uncollectedAsset.isVisible());

  await uncollected.locator("summary").click();
  await uncollectedAsset.waitFor({ state: "hidden" });
  await roundels.locator("summary").press("Space");
  await roundelsAsset.waitFor();
  assert.equal(await uncollectedAsset.isVisible(), false);
});

test("dragging into collapsed and empty collections adds and persists memberships", async () => {
  const response = await fetch(`${server.url}/~project-organization`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      project: "Fixture Project",
      mutation: { action: "create-collection", name: "Empty collection" },
    }),
  });
  assert.equal(response.status, 200);
  await open("groupBy=collections");

  const grid = page.locator("#project-asset-grid");
  const preview = (group, assetLabel) =>
    grid
      .getByRole("region", { name: group, exact: true })
      .locator(".asset-preview-link")
      .filter({ has: page.getByRole("img", { name: assetLabel, exact: true }) });
  const tray = dropTray();

  const roundels = grid.getByRole("region", { name: "Roundels (1)", exact: true });
  await roundels.locator("summary").click();
  await startDrag(preview("Uncollected (1)", "Other asset"));
  await hoverDropTarget(roundels.locator("summary"));
  assert.equal(await roundels.getAttribute("data-drag-over"), "true");
  await page.mouse.up();
  const updatedRoundels = grid.getByRole("region", { name: "Roundels (2)", exact: true });
  await updatedRoundels.locator("summary").waitFor();
  assert.equal(await updatedRoundels.locator("details").getAttribute("open"), null);
  await updatedRoundels.locator("summary").click();
  await preview("Roundels (2)", "Other asset").waitFor();
  assert.equal(await grid.getByText("Uncollected (1)", { exact: true }).count(), 0);

  await startDrag(preview("Roundels (2)", "Editor fixture"));
  const name = tray.getByText("Empty collection", { exact: true });
  const target = tray.locator("li", {
    has: page.getByText("Empty collection", { exact: true }),
  });
  await hoverDropTarget(name);
  assert.equal(await target.getAttribute("data-drag-over"), "true");
  assert.equal(await tray.getByText("Roundels", { exact: true }).count(), 0);
  await page.mouse.up();
  await preview("Empty collection (1)", "Editor fixture").waitFor();
  await tray.waitFor({ state: "hidden" });

  await page.reload();
  await preview("Empty collection (1)", "Editor fixture").waitFor();
  assert.equal(await preview("Roundels (2)", "Editor fixture").count(), 1);
  assert.equal(await preview("Roundels (2)", "Other asset").count(), 1);
});

test("dropping onto New collection asks for a name and only writes on confirmation", async () => {
  const requests = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/~project-organization"))
      requests.push(request.postDataJSON().mutation);
  });
  await open("groupBy=collections");
  const grid = page.locator("#project-asset-grid");
  const roundels = grid.getByRole("region", { name: "Roundels (1)", exact: true });
  const source = roundels
    .getByRole("link", { name: "Editor fixture", exact: true })
    .and(roundels.locator(".asset-preview-link"));
  const dialog = page.getByRole("dialog", { name: "New collection", exact: true });
  const name = dialog.getByRole("textbox", { name: "Collection name", exact: true });
  const submit = dialog.getByRole("button", { name: "Create collection", exact: true });
  const openNewCollection = async () => {
    await startDrag(source);
    await hoverDropTarget(dropTray().getByText("New collection", { exact: true }));
    await page.mouse.up();
    await dialog.waitFor();
  };

  await openNewCollection();
  await page.waitForFunction(() => document.activeElement?.matches("dialog input"));
  assert.ok(await submit.isDisabled());
  await name.fill("Discarded");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(requests, []);

  await openNewCollection();
  await name.fill("Roundels");
  await submit.click();
  await dialog
    .getByText("A collection named Roundels already exists in this project.", { exact: true })
    .waitFor();
  assert.equal(await name.inputValue(), "Roundels");
  await name.fill("  Featured  ");
  await name.press("Enter");
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(requests, [
    { action: "create-collection", name: "Roundels", assetId: "fixture" },
    { action: "create-collection", name: "Featured", assetId: "fixture" },
  ]);
  await page.reload();
  const featured = grid.getByRole("region", { name: "Featured (1)", exact: true });
  await featured.getByRole("heading", { name: "Editor fixture", exact: true }).waitFor();
  assert.ok(
    await roundels.getByRole("heading", { name: "Editor fixture", exact: true }).isVisible(),
  );
  assert.ok(await featured.getByText(tag, { exact: true }).isVisible());
});

test("a collection name that looks like markup stays whole in its untranslated name", async () => {
  // Collection names allow `<` and `/`, so a name can contain the catalog's own `</name>` tag.
  const collection = "A</name>B";
  await open("groupBy=collections");
  const roundels = page
    .locator("#project-asset-grid")
    .getByRole("region", { name: "Roundels (1)", exact: true });
  const dialog = page.getByRole("dialog", { name: "New collection", exact: true });
  const create = async () => {
    await startDrag(
      roundels
        .getByRole("link", { name: "Editor fixture", exact: true })
        .and(roundels.locator(".asset-preview-link")),
    );
    await hoverDropTarget(dropTray().getByText("New collection", { exact: true }));
    await page.mouse.up();
    await dialog.getByRole("textbox", { name: "Collection name", exact: true }).fill(collection);
    await dialog.getByRole("button", { name: "Create collection", exact: true }).click();
  };
  await create();
  const toast = page.locator("#app-toast").filter({ hasText: "Editor fixture added to A" });
  await toast.waitFor();
  assert.deepEqual(await toast.locator("[translate=no]").allTextContents(), [
    "Editor fixture",
    collection,
  ]);
  assert.match(await toast.textContent(), /Editor fixture added to A<\/name>B\./);
  await create();
  const taken = dialog.getByRole("alert");
  await taken.filter({ hasText: "already exists" }).waitFor();
  assert.deepEqual(await taken.locator("[translate=no]").allTextContents(), [collection]);
});

test("a steering image shows its first 10 valid palette colors, skipping malformed ones", async () => {
  const colors = Array.from(
    { length: 11 },
    (_, index) => `#0000${index.toString(16).padStart(2, "0")}`,
  );
  const palette = ["#GGGGGG", "teal", ...colors].map((hex) => ({ hex, percentage: 5 }));
  const [project, ...projects] = fixture.projects;
  await writeFile(
    join(root, "manifests", "assets.json"),
    JSON.stringify({
      ...fixture,
      projects: [
        {
          ...project,
          agentSteer: {
            sources: [
              { kind: "image", src: "assets/svg/steering.svg", title: "Reference", palette },
            ],
          },
        },
        ...projects,
      ],
    }),
  );
  await open();
  const swatches = page.locator("#project-steer-sources .source-material-swatch");
  await swatches.first().waitFor({ state: "attached" });
  assert.deepEqual(
    await swatches.evaluateAll((items) => items.map((item) => item.dataset.color)),
    colors.slice(0, 10).map((color) => color.toUpperCase()),
  );
});

// WCAG 2.4.7 Focus Visible for a favorite palette swatch, whose pressed outline is in the focus
// ring's color.
for (const theme of ["light", "dark"]) {
  test(`a favorite palette swatch shows keyboard focus in the ${theme} theme`, async () => {
    const palette = ["#445566", "#A1B2C3"].map((hex) => ({ hex, percentage: 40 }));
    const source = { kind: "image", src: "assets/svg/steering.svg", title: "Reference", palette };
    const [project, ...projects] = fixture.projects;
    const agentSteer = { sources: [source], favoriteColors: ["#445566"] };
    await writeFile(
      join(root, "manifests", "assets.json"),
      JSON.stringify({ ...fixture, projects: [{ ...project, agentSteer }, ...projects] }),
    );
    await open(`theme=${theme}`);
    const swatches = page.locator("#project-steer-sources .source-material-swatch");
    const favorite = swatches.first();
    assert.equal(await favorite.getAttribute("aria-pressed"), "true");
    const { width, height } = await favorite.boundingBox();
    // At least a 1 px ring around the swatch.
    const perimeter = Math.round(2 * (width + height));
    const changed = await focusChange(page, favorite, swatches.nth(1));
    assert.ok(changed >= perimeter, `${changed} pixels change by 3:1; a 1 px ring is ${perimeter}`);
  });
}
