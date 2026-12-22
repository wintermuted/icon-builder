import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";

let server, browser, context, page, root, manifestPath;
const fixture = {
  projects: [
    {
      name: "Fixture Project",
      slug: "fixture-project",
      organization: {
        collections: [
          { id: "roundels", name: "Roundels", assetIds: ["fixture", "other"], tags: ["existing"] },
          { id: "signals", name: "Signals", assetIds: ["other"], tags: [] },
        ],
        tags: ["existing", "untouched"],
        assetTags: { fixture: ["existing"], other: ["untouched"] },
      },
    },
    {
      name: "Foreign Project",
      organization: {
        collections: [{ id: "foreign", name: "Foreign", assetIds: [], tags: [] }],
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
      id: "foreign",
      label: "Foreign asset",
      source: "assets/svg/fixture.svg",
      project: "Foreign Project",
    },
  ],
};

before(async () => {
  root = await mkdtemp(join(tmpdir(), "icon-builder-organize-modal-"));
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
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({ body: "window.mermaid={initialize(){}}", contentType: "text/javascript" }),
  );
});
afterEach(async () => {
  await context?.close();
});
const read = async () => JSON.parse(await readFile(manifestPath, "utf8"));
const dialog = () => page.getByRole("dialog", { name: "Organize Editor fixture", exact: true });
async function open() {
  await page.goto(`${server.url}/preview/index.html#project/Fixture%20Project`);
  const card = page.locator("#project-asset-grid article").first();
  await card.getByRole("button", { name: "Organize", exact: true }).click();
  await dialog().waitFor();
}

test("one asset organization submission validates atomically and preserves unrelated assignments", async () => {
  const original = await readFile(manifestPath, "utf8");
  const mutation = {
    action: "set-asset-organization",
    assetId: "fixture",
    collectionIds: ["signals"],
    newCollections: [" Fresh ", "fresh", "SIGNALS"],
    tags: ["EXISTING", " New ", "NEW"],
  };
  const post = (body) =>
    fetch(`${server.url}/~project-organization`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project: "Fixture Project", mutation: body }),
    });
  for (const invalid of [
    { ...mutation, assetId: "foreign" },
    { ...mutation, collectionIds: ["foreign"] },
    { ...mutation, collectionIds: ["missing"] },
    { ...mutation, collectionIds: null },
    { ...mutation, newCollections: null },
    { ...mutation, newCollections: ["staged", " "] },
    { ...mutation, newCollections: ["staged", "x".repeat(101)] },
    { ...mutation, tags: "existing" },
    { ...mutation, tags: ["staged", " "] },
    { ...mutation, tags: ["staged", "x".repeat(61)] },
  ]) {
    const response = await post(invalid);
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.match(body.code, /^[a-z_]+$/);
    assert.equal(body.error, undefined, "Errors are codes, not English text");
    assert.equal(await readFile(manifestPath, "utf8"), original);
  }
  const response = await post(mutation);
  assert.equal(response.status, 200);
  const manifest = await read();
  const organization = manifest.projects[0].organization;
  assert.deepEqual(organization.collections[0].assetIds, ["other"]);
  assert.deepEqual(organization.collections[1].assetIds, ["other", "fixture"]);
  assert.deepEqual(organization.collections[0].tags, ["existing"]);
  assert.equal(organization.collections.length, 3);
  assert.equal(organization.collections[2].name, "Fresh");
  assert.deepEqual(organization.collections[2].assetIds, ["fixture"]);
  assert.deepEqual(organization.tags, ["existing", "untouched", "New"]);
  assert.deepEqual(organization.assetTags, { fixture: ["existing", "New"], other: ["untouched"] });
  assert.deepEqual(manifest.projects[1], fixture.projects[1]);
  assert.deepEqual(manifest.assets, fixture.assets);
});

test("modal stages changes, discards dismissals, and submits all choices in one request", async () => {
  const mutations = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/~project-organization"))
      mutations.push(request.postDataJSON().mutation);
  });
  await open();
  assert.equal(
    await dialog().getByRole("img", { name: "Editor fixture", exact: true }).getAttribute("src"),
    "../assets/svg/fixture.svg",
  );
  const initial = await readFile(manifestPath, "utf8");
  const trigger = page
    .locator("#project-asset-grid article")
    .first()
    .getByRole("button", { name: "Organize", exact: true });
  for (const dismiss of ["Cancel", "Close", "Escape"]) {
    await dialog()
      .getByRole("checkbox", { name: "Editor fixture in Signals", exact: true })
      .check();
    await dialog()
      .getByRole("textbox", { name: "New tag for Editor fixture", exact: true })
      .fill("draft");
    await dialog().getByRole("button", { name: "Add tag", exact: true }).click();
    await dialog()
      .getByRole("textbox", { name: "New collection for Editor fixture", exact: true })
      .fill("Draft collection");
    await dialog().getByRole("button", { name: "Add collection", exact: true }).click();
    assert.equal(
      await dialog()
        .getByRole("checkbox", { name: "Editor fixture in Draft collection", exact: true })
        .isChecked(),
      true,
    );
    assert.equal(
      await dialog()
        .getByRole("checkbox", { name: "draft tag for Editor fixture", exact: true })
        .isChecked(),
      true,
    );
    if (dismiss === "Escape") await page.keyboard.press("Escape");
    else await dialog().getByRole("button", { name: dismiss, exact: true }).click();
    await dialog().waitFor({ state: "detached" });
    await page.waitForFunction(() => document.activeElement?.textContent === "Organize");
    assert.equal(await readFile(manifestPath, "utf8"), initial);
    assert.equal(mutations.length, 0);
    await trigger.click();
    assert.equal(
      await dialog()
        .getByRole("checkbox", { name: "Editor fixture in Signals", exact: true })
        .isChecked(),
      false,
    );
    assert.equal(
      await dialog()
        .getByRole("checkbox", { name: "draft tag for Editor fixture", exact: true })
        .count(),
      0,
    );
    assert.equal(
      await dialog()
        .getByRole("checkbox", { name: "Editor fixture in Draft collection", exact: true })
        .count(),
      0,
    );
  }
  await dialog()
    .getByRole("checkbox", { name: "Editor fixture in Roundels", exact: true })
    .uncheck();
  await dialog().getByRole("checkbox", { name: "Editor fixture in Signals", exact: true }).check();
  await dialog()
    .getByRole("checkbox", { name: "existing tag for Editor fixture", exact: true })
    .uncheck();
  await dialog()
    .getByRole("textbox", { name: "New tag for Editor fixture", exact: true })
    .fill("pending");
  await dialog()
    .getByRole("textbox", { name: "New collection for Editor fixture", exact: true })
    .fill("Pending collection");
  await dialog().getByRole("button", { name: "Submit", exact: true }).click();
  await dialog().waitFor({ state: "detached" });
  assert.deepEqual(mutations, [
    {
      action: "set-asset-organization",
      assetId: "fixture",
      collectionIds: ["signals"],
      newCollections: ["Pending collection"],
      tags: ["pending"],
    },
  ]);
  const organization = (await read()).projects[0].organization;
  assert.deepEqual(organization.assetTags.fixture, ["pending"]);
  assert.deepEqual(
    organization.collections.map((item) => item.assetIds),
    [["other"], ["other", "fixture"], ["fixture"]],
  );
  await page.reload();
  await trigger.click();
  assert.equal(
    await dialog()
      .getByRole("checkbox", { name: "pending tag for Editor fixture", exact: true })
      .isChecked(),
    true,
  );
  assert.equal(
    await dialog()
      .getByRole("checkbox", { name: "Editor fixture in Pending collection", exact: true })
      .isChecked(),
    true,
  );
  assert.equal(
    await dialog()
      .getByRole("checkbox", { name: "Editor fixture in Signals", exact: true })
      .isChecked(),
    true,
  );
});

test("failed submits retain drafts, block dismissal while saving, and retry successfully", async () => {
  await open();
  await dialog().getByRole("checkbox", { name: "Editor fixture in Signals", exact: true }).check();
  await dialog()
    .getByRole("textbox", { name: "New collection for Editor fixture", exact: true })
    .fill("Retry collection");
  await dialog().getByRole("button", { name: "Add collection", exact: true }).click();
  await dialog()
    .getByRole("textbox", { name: "New tag for Editor fixture", exact: true })
    .fill("retry-tag");
  await dialog().getByRole("button", { name: "Add tag", exact: true }).click();
  await page.route("**/~project-organization", (route) =>
    route.fulfill({
      status: 400,
      json: { code: "duplicate_collection", values: { name: "Retry collection" } },
    }),
  );
  await dialog().getByRole("button", { name: "Submit", exact: true }).click();
  await dialog()
    .getByRole("alert")
    .filter({ hasText: "A collection named Retry collection already exists in this project." })
    .waitFor();
  assert.equal(
    await dialog()
      .getByRole("checkbox", { name: "Editor fixture in Signals", exact: true })
      .isChecked(),
    true,
  );
  assert.deepEqual(await read(), fixture);
  await page.unroute("**/~project-organization");
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/~project-organization", async (route) => {
    await gate;
    await route.continue();
  });
  await dialog().getByRole("button", { name: "Submit", exact: true }).click();
  try {
    await dialog().getByRole("button", { name: "Saving...", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await dialog().isVisible(), true);
    assert.equal(
      await dialog().getByRole("button", { name: "Cancel", exact: true }).isDisabled(),
      true,
    );
    assert.equal(
      await dialog()
        .getByRole("checkbox", { name: "Editor fixture in Signals", exact: true })
        .isDisabled(),
      true,
    );
  } finally {
    release();
  }
  await dialog().waitFor({ state: "detached" });
  assert.equal(
    (await read()).projects[0].organization.collections[1].assetIds.includes("fixture"),
    true,
  );
  const saved = (await read()).projects[0].organization;
  assert.deepEqual(saved.collections.find((item) => item.name === "Retry collection").assetIds, [
    "fixture",
  ]);
  assert.equal(saved.assetTags.fixture.includes("retry-tag"), true);
});

test("inline collection and tag creation works from empty lists and deduplicates drafts", async () => {
  const manifest = structuredClone(fixture);
  manifest.projects[0].organization = { collections: [], tags: [], assetTags: {} };
  await writeFile(manifestPath, JSON.stringify(manifest));
  await open();
  const name = dialog().getByRole("textbox", {
    name: "New collection for Editor fixture",
    exact: true,
  });
  const tag = dialog().getByRole("textbox", { name: "New tag for Editor fixture", exact: true });
  for (const value of ["First collection", " first COLLECTION "]) {
    await name.fill(value);
    await name.press("Enter");
  }
  for (const value of ["First tag", " first TAG "]) {
    await tag.fill(value);
    await tag.press("Enter");
  }
  assert.equal(await dialog().getByRole("checkbox").count(), 2);
  assert.deepEqual(await read(), manifest, "Inline additions remain drafts");
  await dialog().getByRole("button", { name: "Submit", exact: true }).click();
  await dialog().waitFor({ state: "detached" });
  const organization = (await read()).projects[0].organization;
  assert.equal(organization.collections.length, 1);
  assert.equal(organization.collections[0].name, "First collection");
  assert.deepEqual(organization.collections[0].assetIds, ["fixture"]);
  assert.deepEqual(organization.tags, ["First tag"]);
  assert.deepEqual(organization.assetTags.fixture, ["First tag"]);
});

test("modal keeps the desktop preview left, stacks on mobile, and traps keyboard focus", async () => {
  await open();
  const layout = () =>
    dialog().evaluate((element) => {
      const preview = element.querySelector(".asset-organization-preview").getBoundingClientRect();
      const fields = element.querySelector(".asset-organization-fields").getBoundingClientRect();
      const panel = element;
      const submit = element.querySelector('button[type="submit"]').getBoundingClientRect();
      return {
        sideBySide: preview.right <= fields.left,
        stacked: preview.bottom <= fields.top,
        fits: panel.scrollWidth <= panel.clientWidth + 1,
        submitVisible: submit.top >= 0 && submit.bottom <= innerHeight,
      };
    });
  assert.deepEqual(await layout(), {
    sideBySide: true,
    stacked: false,
    fits: true,
    submitVisible: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(await layout(), {
    sideBySide: false,
    stacked: true,
    fits: true,
    submitVisible: true,
  });
  await dialog().getByRole("button", { name: "Submit", exact: true }).focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await dialog()
      .getByRole("button", { name: "Close", exact: true })
      .evaluate((element) => element === document.activeElement),
    true,
  );
  await page.keyboard.press("Shift+Tab");
  assert.equal(
    await dialog()
      .getByRole("button", { name: "Submit", exact: true })
      .evaluate((element) => element === document.activeElement),
    true,
  );
});
