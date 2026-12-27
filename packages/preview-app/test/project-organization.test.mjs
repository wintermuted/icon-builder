import assert from "node:assert/strict";
import { after, before, beforeEach, afterEach, test } from "node:test";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";

let server, browser, context, page, root, manifestPath, errors;
const fixture = {
  projects: [
    { name: "Fixture Project", slug: "fixture-project", agentSteer: { notes: ["Preserve notes"] } },
    { name: "Second Project", slug: "second-project" },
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
      id: "foreign",
      label: "Foreign asset",
      source: "assets/svg/fixture.svg",
      project: "Second Project",
    },
  ],
};
before(async () => {
  root = await mkdtemp(join(tmpdir(), "icon-builder-organization-"));
  await mkdir(join(root, "manifests"));
  manifestPath = join(root, "manifests", "assets.json");
  server = await startPreviewTestServer({ backendRoot: root });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
  if (root) await rm(root, { recursive: true, force: true });
});
beforeEach(async () => {
  await writeFile(manifestPath, JSON.stringify(fixture));
  context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  page = await context.newPage();
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({
      body: "window.mermaid={initialize(){},async render(){return {svg:'<svg></svg>'}}}",
      contentType: "text/javascript",
    }),
  );
});
afterEach(async () => {
  await context?.close();
  assert.deepEqual(errors, [], "No browser runtime errors");
});
const read = async () => JSON.parse(await readFile(manifestPath, "utf8"));
async function post(mutation, project = "Fixture Project") {
  return fetch(`${server.url}/~project-organization`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project, mutation }),
  });
}
async function update(mutation, project) {
  const response = await post(mutation, project);
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  return result.organization;
}
async function openProject(name = "Fixture Project") {
  await page.goto(`${server.url}/preview/index.html#project/${encodeURIComponent(name)}`);
  await page.locator("#project-assets-heading").waitFor();
}
async function check(locator) {
  await locator.click();
  await locator.and(page.locator(":checked")).waitFor();
}

test("organization API validates project ownership and leaves rejected changes unwritten", async () => {
  const group = (await update({ action: "create-collection", name: " Roundels " })).collections[0];
  assert.equal(group.name, "Roundels");
  await update({ action: "create-tag", name: " Minimal " });
  const original = await readFile(manifestPath, "utf8");
  for (const [mutation, project] of [
    [{ action: "create-collection", name: "roundels" }],
    [{ action: "create-collection", name: " " }],
    [{ action: "create-collection", name: "Stray", assetId: "foreign" }],
    [{ action: "create-tag", name: "MINIMAL" }],
    [{ action: "create-tag", name: "x".repeat(61) }],
    [{ action: "set-membership", collectionId: group.id, assetId: "foreign", selected: true }],
    [{ action: "set-membership", collectionId: group.id, assetId: "fixture", selected: "true" }],
    [
      {
        action: "set-tag",
        target: { type: "asset", id: "foreign" },
        tag: "Minimal",
        selected: true,
      },
    ],
    [
      {
        action: "set-tag",
        target: { type: "asset", id: "fixture" },
        tag: "missing",
        selected: true,
      },
    ],
    [
      {
        action: "set-tag",
        target: { type: "collection", id: group.id },
        tag: "Minimal",
        selected: true,
      },
      "Second Project",
    ],
    [{ action: "create-tag", name: "Rollback", target: { type: "asset", id: "foreign" } }],
    [{ action: "delete-collection", collectionId: "missing" }],
    [{ action: "unknown" }],
    [null],
    [{ action: "create-tag", name: "Unknown" }, "Unknown"],
  ]) {
    const response = await post(mutation, project);
    assert.equal(response.status, 400, JSON.stringify(mutation));
    const body = await response.json();
    assert.match(body.code, /^[a-z_]+$/);
    assert.equal(body.error, undefined, "Errors are codes, not English text");
    assert.equal(
      await readFile(manifestPath, "utf8"),
      original,
      "Rejected mutations never change the manifest",
    );
  }
  const malformed = await fetch(`${server.url}/~project-organization`, {
    method: "POST",
    body: "bad JSON",
  });
  assert.equal(malformed.status, 400);
});

test("collections overlap, tags stay independent, and concurrent updates preserve metadata", async () => {
  let organization = await update({ action: "create-collection", name: "Roundels" });
  const first = organization.collections[0].id;
  organization = await update({ action: "create-collection", name: "Signals" });
  const second = organization.collections[1].id;
  await Promise.all([
    update({ action: "set-membership", collectionId: first, assetId: "fixture", selected: true }),
    update({ action: "set-membership", collectionId: second, assetId: "fixture", selected: true }),
    update({ action: "create-tag", name: "concept", target: { type: "collection", id: first } }),
    update({ action: "create-tag", name: "minimal", target: { type: "asset", id: "fixture" } }),
  ]);
  let manifest = await read();
  organization = manifest.projects[0].organization;
  assert.deepEqual(
    organization.collections.map((item) => item.assetIds),
    [["fixture"], ["fixture"]],
  );
  assert.deepEqual(organization.collections[0].tags, ["concept"]);
  assert.deepEqual(
    organization.assetTags.fixture,
    ["minimal"],
    "Collection tags are not copied to members",
  );
  await update({
    action: "set-tag",
    target: { type: "collection", id: second },
    tag: "minimal",
    selected: true,
  });
  organization = await update({ action: "rename-tag", tag: "minimal", name: "geometric" });
  assert.deepEqual(organization.assetTags.fixture, ["geometric"]);
  assert.deepEqual(organization.collections[1].tags, ["geometric"]);
  organization = await update({ action: "delete-tag", tag: "geometric" });
  assert.deepEqual(organization.assetTags.fixture, []);
  assert.deepEqual(organization.collections[1].tags, []);
  await update({
    action: "set-membership",
    collectionId: second,
    assetId: "fixture",
    selected: false,
  });
  organization = await update({ action: "delete-collection", collectionId: first });
  assert.deepEqual(
    organization.collections.map((item) => item.assetIds),
    [[]],
  );
  manifest = await read();
  assert.deepEqual(
    manifest.assets,
    fixture.assets,
    "Grouping never rewrites SVGs or asset metadata",
  );
  assert.deepEqual(manifest.projects[0].agentSteer, fixture.projects[0].agentSteer);
  assert.deepEqual(manifest.projects[1], fixture.projects[1], "Other projects remain untouched");
  const legacy = { assets: [{ ...fixture.assets[0], project: "Legacy" }] };
  await writeFile(manifestPath, JSON.stringify(legacy));
  await update({ action: "create-collection", name: "Archive" }, "Legacy");
  assert.equal((await read()).projects[0].organization.collections[0].name, "Archive");
});

test("project UI creates collections, assigns reusable tags, and retains organization after reload", async () => {
  await openProject();
  const manager = page.locator(".project-organization-manager");
  await manager.locator("summary").click();
  async function createCollection(name) {
    await page.getByRole("textbox", { name: "New collection name", exact: true }).fill(name);
    await page.getByRole("button", { name: "Create collection", exact: true }).click();
    await page.waitForFunction(
      (name) =>
        document
          .querySelector(".project-organization-filters select")
          ?.selectedOptions[0]?.textContent.startsWith(`\u2068${name}\u2069`),
      name,
    );
    return (await read()).projects[0].organization.collections.find((item) => item.name === name)
      .id;
  }
  const roundels = await createCollection("Roundels");
  await page.locator(".organization-collection-editor > summary").click();
  await check(
    page.getByRole("checkbox", { name: "Include Editor fixture in Roundels", exact: true }),
  );
  await page.locator("#project-asset-grid article").waitFor();
  await page
    .getByRole("textbox", { name: "New tag for collection Roundels", exact: true })
    .fill("concept");
  await page
    .locator(".organization-collection-editor")
    .getByRole("button", { name: "Add tag", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "concept tag for collection Roundels", exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByRole("checkbox", { name: "concept tag for collection Roundels", exact: true })
      .isChecked(),
    true,
  );
  const signals = await createCollection("Signals");
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  const card = page
    .locator("#project-asset-grid > article")
    .filter({ has: page.locator('.asset-title-link[href="#asset/fixture"]') });
  await card.getByRole("button", { name: "Organize", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Organize Editor fixture", exact: true });
  assert.equal(
    await dialog
      .getByRole("checkbox", { name: "Editor fixture in Roundels", exact: true })
      .isChecked(),
    true,
  );
  await check(dialog.getByRole("checkbox", { name: "Editor fixture in Signals", exact: true }));
  assert.equal(
    await dialog
      .getByRole("checkbox", { name: "concept tag for Editor fixture", exact: true })
      .isChecked(),
    false,
  );
  await dialog
    .getByRole("textbox", { name: "New tag for Editor fixture", exact: true })
    .fill("minimal");
  await dialog.getByRole("button", { name: "Add tag", exact: true }).click();
  await dialog.getByRole("button", { name: "Submit", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  await card.locator(".organization-tag-labels").filter({ hasText: "minimal" }).waitFor();
  await page.getByLabel("Collection", { exact: true }).selectOption(roundels);
  await page.getByLabel("Asset tag", { exact: true }).selectOption("concept");
  assert.equal(
    await page.locator("#project-asset-grid article").count(),
    0,
    "Collection tags do not act as asset tags",
  );
  await page.getByLabel("Asset tag", { exact: true }).selectOption("minimal");
  assert.equal(await page.locator("#project-asset-grid article").count(), 1);
  await page.reload();
  await card.locator(".organization-tag-labels").filter({ hasText: "minimal" }).waitFor();
  await page.getByLabel("Collection", { exact: true }).selectOption(signals);
  assert.equal(await page.locator("#project-asset-grid article").count(), 1);
  await page.locator(".organization-collection-editor > summary").click();
  await page.getByRole("textbox", { name: "Collection name", exact: true }).fill("Signal studies");
  await page.getByRole("button", { name: "Rename collection", exact: true }).click();
  await page.locator("#project-all-assets-heading").filter({ hasText: "Signal studies" }).waitFor();
  await page.locator(".project-organization-manager > summary").click();
  const renameTag = page.locator(".organization-tag-manager > form").filter({
    has: page.getByRole("textbox", { name: "Rename tag minimal", exact: true }),
  });
  await renameTag.getByRole("textbox").fill("geometric");
  await renameTag.getByRole("button", { name: "Rename tag", exact: true }).click();
  await card.locator(".organization-tag-labels").filter({ hasText: "geometric" }).waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete collection", exact: true }).click();
  await page.locator("#project-all-assets-heading").filter({ hasText: "All Assets" }).waitFor();
  assert.equal(await page.locator("#project-asset-grid article").count(), 2);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete tag geometric", exact: true }).click();
  await page
    .getByLabel("Asset tag", { exact: true })
    .locator('option[value="geometric"]')
    .waitFor({ state: "detached" });
  assert.equal(await card.locator(".organization-tag-labels").count(), 0);
  await openProject("Second Project");
  assert.equal(await page.getByLabel("Collection", { exact: true }).locator("option").count(), 1);
  assert.equal(await page.getByLabel("Asset tag", { exact: true }).locator("option").count(), 1);
});

test("organization failures stay visible and editable; mobile controls fit long names", async () => {
  await openProject();
  await page.locator(".project-organization-manager > summary").click();
  const input = page.getByRole("textbox", { name: "New collection name", exact: true });
  await input.fill("Retry collection");
  await page.route("**/~project-organization", (route) =>
    route.fulfill({
      status: 400,
      json: { code: "invalid_collection_name", values: { maximum: 100 } },
    }),
  );
  await page.getByRole("button", { name: "Create collection", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Enter a collection name of 1 to 100 characters." })
    .waitFor();
  assert.equal(await input.inputValue(), "Retry collection");
  assert.equal(await input.isEnabled(), true);
  assert.equal((await read()).projects[0].organization, undefined);
  await page.unroute("**/~project-organization");
  await page.getByRole("button", { name: "Create collection", exact: true }).click();
  await page.locator(".organization-collection-editor").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  const tagName = "algorithmic-explorations-with-a-very-long-text-tag";
  await page.getByRole("textbox", { name: "New tag for project", exact: true }).fill(tagName);
  await page.getByRole("button", { name: "Create tag", exact: true }).click();
  await page.getByRole("button", { name: `Delete tag ${tagName}`, exact: true }).waitFor();
  const layout = await page.locator(".project-organization-controls").evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      fits: rect.left >= 0 && rect.right <= innerWidth,
      overflow: element.scrollWidth > element.clientWidth + 1,
    };
  });
  assert.deepEqual(layout, { fits: true, overflow: false });
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  const card = page.locator("#project-asset-grid article").first();
  await card.getByRole("button", { name: "Organize", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Organize Editor fixture", exact: true });
  const checkbox = dialog.getByRole("checkbox", {
    name: `${tagName} tag for Editor fixture`,
    exact: true,
  });
  await check(checkbox);
  assert.equal(await checkbox.isChecked(), true);
  assert.ok((await checkbox.boundingBox()).width <= 24, "Theme styles do not stretch checkboxes");
  assert.ok(
    (await checkbox.locator("..").locator("span").boundingBox()).width > 100,
    "Assignment text stays visible beside the checkbox",
  );
  assert.equal(
    await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
    true,
  );
  await dialog.getByRole("button", { name: "Submit", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  await card.locator(".organization-tag-labels").filter({ hasText: tagName }).waitFor();
});

test("removing a filtered asset tag retains favorites and restores keyboard focus", async () => {
  await update({
    action: "create-tag",
    name: "shortlisted",
    target: { type: "asset", id: "fixture" },
  });
  await openProject();
  const grid = page.locator("#project-asset-grid");
  await grid.getByRole("button", { name: "Add Editor fixture to favorites", exact: true }).click();
  await page.locator("#project-favorites-grid article").waitFor();
  await page.getByLabel("Asset tag", { exact: true }).selectOption("shortlisted");
  const card = grid.locator("article").first();
  await card.getByRole("button", { name: "Organize", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Organize Editor fixture", exact: true });
  await dialog
    .getByRole("checkbox", { name: "shortlisted tag for Editor fixture", exact: true })
    .click();
  assert.equal(await grid.locator("article").count(), 1, "Edits stay pending before Submit");
  await dialog.getByRole("button", { name: "Submit", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  await grid.locator("article").waitFor({ state: "detached" });
  await page.waitForFunction(() => document.activeElement?.id === "project-collection-filter");
  assert.equal(await page.locator("#project-favorites-grid").count(), 0);
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await page.locator("#project-favorites-grid article").waitFor();
  assert.equal(await grid.locator("article").count(), 2);
});

test("All Assets groups overlapping collections and uncollected assets without grouping favorites", async () => {
  const first = (await update({ action: "create-collection", name: "Roundels" })).collections[0].id;
  const second = (await update({ action: "create-collection", name: "Signals" })).collections[1].id;
  const empty = (await update({ action: "create-collection", name: "Empty" })).collections[2].id;
  for (const collectionId of [first, second])
    await update({ action: "set-membership", collectionId, assetId: "fixture", selected: true });
  await update({
    action: "create-tag",
    name: "selected",
    target: { type: "asset", id: "fixture" },
  });
  await openProject();
  const grid = page.locator("#project-asset-grid");
  await grid.getByRole("button", { name: "Add Editor fixture to favorites", exact: true }).click();
  const trigger = page.getByRole("button", { name: "Group by: None", exact: true });
  await trigger.click();
  const menu = page.getByRole("menu", { name: "Group assets by" });
  const none = menu.getByRole("menuitemradio", { name: "None", exact: true });
  await none.waitFor();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("role") === "menuitemradio",
  );
  await none.press("ArrowDown");
  await page.keyboard.press("Enter");
  await grid.getByRole("heading", { name: "Roundels (1)", exact: true }).waitFor();
  assert.equal(await grid.getByRole("heading", { name: "Signals (1)", exact: true }).count(), 1);
  assert.equal(
    await grid.getByRole("heading", { name: "Uncollected (1)", exact: true }).count(),
    1,
  );
  assert.equal(await grid.getByRole("heading", { name: "Empty (0)", exact: true }).count(), 0);
  assert.equal(
    await grid.locator("article").count(),
    3,
    "Overlapping asset appears in both groups",
  );
  assert.equal(await page.locator("#project-favorites-grid article").count(), 1);
  assert.equal(await page.locator("#project-favorites-grid section").count(), 0);
  const groupedTrigger = page.getByRole("button", { name: "Group by: Collections", exact: true });
  assert.equal(
    await groupedTrigger.evaluate((element) => element === document.activeElement),
    true,
  );
  await groupedTrigger.click();
  await menu.getByRole("menuitemradio", { name: "Collections" }).press("Escape");
  await menu.waitFor({ state: "hidden" });
  assert.equal(
    await groupedTrigger.evaluate((element) => element === document.activeElement),
    true,
  );

  await grid.getByRole("button", { name: "Remove Editor fixture from favorites" }).first().click();
  assert.equal(await page.locator("#project-favorites-grid").count(), 0);
  assert.equal(
    await grid.getByRole("button", { name: "Add Editor fixture to favorites" }).count(),
    2,
    "Both grouped copies stay synchronized",
  );
  await page.getByLabel("Asset tag", { exact: true }).selectOption("selected");
  assert.equal(await grid.locator("article").count(), 2);
  assert.equal(await grid.getByRole("heading", { name: "Uncollected (1)" }).count(), 0);
  await page.getByLabel("Collection", { exact: true }).selectOption(first);
  assert.equal(await grid.locator("article").count(), 2, "Collection and tag filters stay active");
  await page.getByLabel("Collection", { exact: true }).selectOption(empty);
  await page.getByText("No matching assets.", { exact: false }).waitFor();
  assert.equal(await grid.locator("section").count(), 0);
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await groupedTrigger.click();
  await page.waitForFunction(() => {
    const menu = document.getElementById("project-asset-grouping-menu");
    const bounds = menu?.getBoundingClientRect();
    return menu?.matches(":popover-open") && bounds.left >= 0 && bounds.right <= innerWidth;
  });
  assert.equal(
    await menu.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth;
    }),
    true,
    "Dropdown stays inside the mobile viewport",
  );
  await menu.getByRole("menuitemradio", { name: "None", exact: true }).click();
  assert.equal(await grid.locator(":scope > article").count(), 2, "Flat grid removes duplicates");
  assert.equal(await grid.locator("section").count(), 0);
});
