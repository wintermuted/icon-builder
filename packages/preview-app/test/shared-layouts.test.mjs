import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, beforeEach, afterEach, test } from "node:test";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";

let server;
let browser;
let context;
let page;
let errors;
before(async () => {
  server = await startPreviewTestServer({ bundle: process.env.PREVIEW_TEST_BUNDLE === "1" });
  try {
    browser = await chromium.launch();
  } catch (error) {
    await server.close();
    throw error;
  }
});
after(async () => {
  await browser?.close();
  await server?.close();
});
beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: 1440, height: 1024 } });
  page = await context.newPage();
  page.setDefaultTimeout(30000);
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({
      body: "window.mermaid = { initialize() {}, async render() { return { svg: '<svg></svg>' }; } };",
      contentType: "text/javascript",
    }),
  );
});
afterEach(async () => {
  await context?.close();
  assert.deepEqual(errors, [], "No browser runtime errors");
});

const columns = (locator) =>
  locator.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);

test("the preview footer stays at the viewport bottom while the project scrolls", async () => {
  await page.goto(`${server.url}/preview/index.html#project/Fixture%20Project`);
  await page.locator("#project-asset-grid article").first().waitFor();
  const footer = page.locator(".app-footer");

  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 500 });
    for (const fraction of [0, 0.5, 1]) {
      const layout = await footer.evaluate((element, fraction) => {
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        window.scrollTo(0, maxScroll * fraction);
        const { top, bottom } = element.getBoundingClientRect();
        return {
          maxScroll,
          scrollY: window.scrollY,
          bottomGap: window.innerHeight - bottom,
          contentGap: top - document.querySelector(".preview-shell").getBoundingClientRect().bottom,
        };
      }, fraction);
      assert.ok(layout.maxScroll > 0, `Project scrolls at ${width}px`);
      assert.ok(Math.abs(layout.scrollY - layout.maxScroll * fraction) <= 1);
      assert.ok(Math.abs(layout.bottomGap) <= 1, `Footer stays pinned at ${width}px`);
      if (fraction === 1)
        assert.ok(layout.contentGap >= -1, "The footer clears the end of the page");
    }
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  const toggle = footer.getByRole("button", { name: "Switch to dark theme" });
  const toggleBox = await toggle.boundingBox();
  assert.ok(toggleBox);
  await page.mouse.click(toggleBox.x + toggleBox.width / 2, toggleBox.y + toggleBox.height / 2);
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  assert.equal(await page.evaluate(() => window.scrollY), 0);
});

test("the footer links to the English accessibility statement and stays one row on a phone", async () => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(`${server.url}/preview/index.html#logos`);
  const footer = page.locator(".app-footer");
  const statement = footer.getByRole("link", { name: "Accessibility", exact: true });
  assert.equal(
    await statement.getAttribute("href"),
    "https://github.com/wintermuted/icon-builder/blob/main/docs/accessibility.md",
  );
  assert.equal(await statement.getAttribute("hreflang"), "en");
  assert.ok(existsSync(new URL("../../../docs/accessibility.md", import.meta.url)));
  // The repository link shows only its icon here, so the sticky footer doesn't grow a second row.
  const controls = [
    footer.getByRole("link", { name: "wintermuted/icon-builder", exact: true }),
    statement,
    footer.getByRole("button", { name: "Apps", exact: true }),
    footer.getByRole("button", { name: "Switch to dark theme" }),
  ];
  const middles = await Promise.all(
    controls.map(async (control) => {
      const { y, height } = await control.boundingBox();
      return Math.round(y + height / 2);
    }),
  );
  assert.ok(Math.max(...middles) - Math.min(...middles) <= 4, `One row: ${middles}`);
});

test("the app switcher loads the live directory and works with the keyboard in both themes", async () => {
  const apps = [
    { id: "example", name: "Example App", url: "https://example.jnyeholt.io/" },
    { id: "another", name: "Another App", url: "https://another.jnyeholt.io/" },
  ];
  let requests = 0;
  await page.route("https://jnyeholt.io/apps.json", (route) => {
    requests++;
    return route.fulfill({ json: apps, headers: { "Access-Control-Allow-Origin": "*" } });
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(`${server.url}/preview/index.html#logos`);
  const trigger = page.getByRole("button", { name: "Apps", exact: true });
  assert.equal(requests, 0);
  await trigger.focus();
  await page.keyboard.press("Enter");
  const link = page.getByRole("link", { name: "Example App", exact: true });
  await link.waitFor();
  assert.equal(await link.getAttribute("href"), apps[0].url);
  assert.equal(requests, 1);
  assert.equal(await trigger.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Tab");
  assert.equal(await link.evaluate((element) => element.matches(":focus")), true);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    await page.waitForTimeout(500);
    const box = await page.getByRole("navigation", { name: "Apps" }).boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0);
    const results = await new AxeBuilder({ page })
      .include(".app-footer")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    assert.deepEqual(results.violations, [], `${theme} theme accessibility`);
  }
  await page.keyboard.press("Escape");
  assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  assert.equal(await trigger.evaluate((element) => element.matches(":focus")), true);
});

test("the app switcher retains its built-in list when the directory is offline", async () => {
  await page.route("https://jnyeholt.io/apps.json", (route) => route.abort());
  await page.goto(`${server.url}/preview/index.html#logos`);
  await page.getByRole("button", { name: "Apps", exact: true }).click();
  const link = page.getByRole("link", { name: "Icon Builder", exact: true });
  await link.waitFor();
  assert.equal(await link.getAttribute("href"), "https://icon-builder.jnyeholt.io/");
});

test("the app switcher fits the footer and viewport in both pseudo-locales", async () => {
  await page.route("https://jnyeholt.io/apps.json", (route) => route.abort());
  await page.setViewportSize({ width: 320, height: 740 });
  for (const language of ["en-XA", "en-Arab"]) {
    await page.goto(`${server.url}/preview/index.html?lng=${language}#logos`);
    const footer = page.locator(".app-footer");
    const switcher = footer.locator("wm-app-switcher");
    await switcher.getByRole("button").click();
    const box = await switcher.getByRole("navigation").boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0, language);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await switcher.getByRole("button").isVisible(), true);
  }
});

/** Returns the focused control, whether a sticky bar covers its center, and how much the bars cover. */
const focusedControl = (page) =>
  page.evaluate(() => {
    const control = document.activeElement;
    const box = control.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const bars = [".docs-topbar", ".app-footer", "#project-detail > .project-detail-header"];
    const barsOnScreen = bars
      .map((bar) => document.querySelector(bar).getBoundingClientRect())
      .reduce(
        (sum, bar) => sum + Math.max(0, Math.min(bar.bottom, innerHeight) - Math.max(bar.top, 0)),
        0,
      );
    const covered = bars.some((bar) => document.querySelector(bar).contains(hit));
    return { id: control.id, covered, barsOnScreen };
  });

async function renameFixtureProject(viewport) {
  await page.setViewportSize(viewport);
  await page.goto(`${server.url}/preview/index.html#project/Fixture%20Project`);
  await page.locator("#project-asset-grid article").first().waitFor();
  await page.locator("#project-rename-button").click();
  await page.locator("#project-rename-input").waitFor();
}

// WCAG 2.4.11 Focus Not Obscured: the renaming header is taller, and Tab scrolls up to Generate New.
test("tabbing up to Generate New while renaming leaves it below the sticky header", async () => {
  await renameFixtureProject({ width: 1280, height: 720 });
  await page.evaluate(() => {
    // Just past the top of the window, as on a real project, so Tab scrolls up only to the edge.
    const generate = document.getElementById("project-generate-new");
    window.scrollTo(0, generate.getBoundingClientRect().top + window.scrollY + 10);
    const controls = [
      ...document.querySelectorAll("a[href], button:not([disabled]), input"),
    ].filter((control) => control.getClientRects().length);
    controls[controls.indexOf(generate) - 1].focus({ preventScroll: true });
  });
  await page.keyboard.press("Tab");
  const focused = await focusedControl(page);
  assert.equal(focused.id, "project-generate-new");
  assert.equal(focused.covered, false, "Generate New isn't behind the top bar or header");
});

// WCAG 1.4.10 Reflow and 2.4.11 at 400% zoom on a 1280x1024 screen.
test("at 320 x 256 the bars scroll away, even while renaming, and Tab stops stay visible", async () => {
  await renameFixtureProject({ width: 320, height: 256 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
  assert.ok((await focusedControl(page)).barsOnScreen < 128, "Content gets most of the view");
  await page.locator("#project-rename-form button", { hasText: "Cancel" }).focus();
  for (let stop = 0; stop < 5; stop++) {
    await page.keyboard.press("Tab");
    const focused = await focusedControl(page);
    assert.equal(focused.covered, false, `Tab stop ${stop + 1} (${focused.id}) is behind a bar`);
  }
});

test("shared headers and split layouts preserve direct hooks and exact collapse thresholds", async () => {
  await page.goto(`${server.url}/preview/index.html#project/Fixture%20Project`);
  await page.locator("#project-detail > header #project-detail-title").waitFor();
  assert.equal(
    await page.locator(".wm-app-frame > .wm-app-frame-body > main > #project-detail").count(),
    1,
  );
  const workspace = page.locator(".project-workspace");
  await page.setViewportSize({ width: 900, height: 1024 });
  assert.equal(await columns(workspace), 2);
  await page.setViewportSize({ width: 841, height: 1024 });
  assert.equal(await columns(workspace), 2);
  await page.setViewportSize({ width: 840, height: 1024 });
  assert.equal(await columns(workspace), 1);
  await page.locator("#project-generate-new").click();
  const guidance = page.locator(".project-guidance-grid");
  await page.setViewportSize({ width: 681, height: 1024 });
  assert.equal(await columns(guidance), 2);
  await page.setViewportSize({ width: 680, height: 1024 });
  assert.equal(await columns(guidance), 1);
  await page.locator(".source-material-image-link").first().click();
  await page.locator("#source-detail-title").filter({ hasText: "Reference" }).waitFor();
  const reference = page.locator(".source-detail-layout");
  await page.setViewportSize({ width: 721, height: 1024 });
  assert.equal(await columns(reference), 2);
  await page.setViewportSize({ width: 720, height: 1024 });
  assert.equal(await columns(reference), 1);
});

test("generated assets fill the main column alongside a narrow collapsible guidance sidebar", async () => {
  await page.route("**/manifests/assets.json", async (route) => {
    const response = await route.fetch();
    const manifest = await response.json();
    manifest.assets = Array.from({ length: 16 }, (_, index) => ({
      ...manifest.assets[0],
      id: index === 0 ? "fixture" : `fixture-${index}`,
      label: `Fixture ${index}`,
    }));
    await route.fulfill({ json: manifest });
  });
  await page.goto(`${server.url}/preview/index.html#project/Fixture%20Project`);
  const grid = page.locator("#project-asset-grid");
  await grid.locator("article").nth(15).waitFor();
  for (const width of [390, 900, 1440, 2400]) {
    await page.setViewportSize({ width, height: 1024 });
    const layout = await grid.evaluate((element) => {
      const workspace = document.querySelector(".project-workspace");
      const shell = element.closest(".project-assets-section-shell");
      const shellRect = shell.getBoundingClientRect();
      const gridRect = element.getBoundingClientRect();
      const slotsRect = workspace
        .querySelector(".project-workspace-assets")
        .getBoundingClientRect();
      const sidebarRect = workspace.querySelector("aside").getBoundingClientRect();
      const tiles = [...element.children].map((tile) => tile.getBoundingClientRect());
      const gap = parseFloat(getComputedStyle(element).columnGap);
      return {
        directRow: shell.parentElement === workspace,
        belowSlots: slotsRect.bottom <= shellRect.top,
        sidebarRight: sidebarRect.left >= shellRect.right,
        sidebarBeforeAssets: sidebarRect.bottom <= shellRect.top,
        sidebarWidth: sidebarRect.width,
        mainWidth: slotsRect.width,
        gridWidth: gridRect.width,
        columns: tiles.filter((tile) => Math.abs(tile.top - tiles[0].top) < 1).length,
        expectedColumns: Math.max(1, Math.floor((gridRect.width + gap) / (220 + gap))),
        fits: tiles.every(
          (tile) => tile.left >= gridRect.left - 1 && tile.right <= gridRect.right + 1,
        ),
      };
    });
    assert.ok(layout.directRow && layout.belowSlots, `Own row below icon slots at ${width}px`);
    assert.ok(Math.abs(layout.mainWidth - layout.gridWidth) < 1, `Full main width at ${width}px`);
    assert.ok(
      width > 840 ? layout.sidebarRight && layout.sidebarWidth <= 360 : layout.sidebarBeforeAssets,
      `Guidance is narrow on the right or stacks before assets at ${width}px`,
    );
    assert.equal(layout.columns, layout.expectedColumns, `Fill available columns at ${width}px`);
    assert.ok(layout.fits, `Tiles stay within their row at ${width}px`);
  }
  await page.setViewportSize({ width: 1440, height: 1024 });
  const sidebar = page.getByRole("complementary", { name: "Project guidance" });
  const expandedWidth = (await grid.boundingBox()).width;
  assert.ok((await sidebar.boundingBox()).width < expandedWidth / 2);
  assert.equal(await sidebar.locator("#project-grounding-heading").isVisible(), true);
  assert.equal(await sidebar.locator("#project-colors-heading").isVisible(), true);
  const toggle = sidebar.locator(".asset-detail-sidebar-toggle");
  assert.equal(await toggle.getAttribute("aria-label"), "Collapse project guidance");
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  await toggle.click();
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await sidebar.locator("#project-grounding-heading").isVisible(), false);
  assert.equal(await sidebar.locator("#project-colors-heading").isVisible(), false);
  assert.ok((await grid.boundingBox()).width > expandedWidth + 250, "Collapse reclaims main width");
  assert.ok((await sidebar.boundingBox()).width <= 44, "Only the expand rail remains");
  await page.reload();
  await page.getByRole("button", { name: "Expand project guidance", exact: true }).waitFor();
  await page.getByRole("button", { name: "Expand project guidance", exact: true }).click();
  assert.equal((await grid.boundingBox()).width, expandedWidth);
  await page.locator(".project-assets-section > summary").click();
  assert.equal(await grid.isVisible(), false);
  await page.locator("#project-generate-new").click();
  assert.equal(await grid.isVisible(), true);
  assert.equal(await page.locator("#project-generate-panel").isVisible(), true);
});

test("generated asset favorites stay synchronized, survive reloads, and are project scoped", async () => {
  await page.route("**/manifests/assets.json", async (route) => {
    const response = await route.fetch();
    const manifest = await response.json();
    manifest.projects.push({ name: "Second Project", slug: "second-project" });
    manifest.assets.push({ ...manifest.assets[0], project: "Second Project", id: "second" });
    await route.fulfill({ json: manifest });
  });
  await page.goto(`${server.url}/preview/index.html#project/Fixture%20Project`);
  const allAssets = page.locator("#project-asset-grid");
  const favorites = page.locator("#project-favorites-grid");
  await allAssets.locator("article").nth(1).waitFor();
  assert.equal(await favorites.count(), 0);
  assert.equal(await page.locator(".project-asset-favorites-empty").isVisible(), true);
  await allAssets
    .getByRole("button", { name: "Add Editor fixture to favorites", exact: true })
    .click();
  await favorites.locator("article").waitFor();
  assert.equal(await favorites.locator(".asset-title-link").textContent(), "Editor fixture");
  assert.ok(
    (await favorites.locator("article").first().boundingBox()).width <
      (await favorites.boundingBox()).width / 2,
    "A single favorite stays a compact tile rather than stretching across the full row",
  );
  assert.equal(
    await allAssets.locator("article").count(),
    2,
    "All Assets keeps the full collection",
  );
  for (const grid of [allAssets, favorites]) {
    assert.equal(
      await grid
        .getByRole("button", { name: "Remove Editor fixture from favorites", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(
      await grid.locator(".asset-title-link").first().getAttribute("href"),
      "#asset/fixture",
    );
  }
  await page.locator("#theme-toggle").click();
  assert.equal(await favorites.locator("article").count(), 1);
  await allAssets
    .getByRole("button", { name: "Add Other asset to favorites", exact: true })
    .click();
  assert.equal(await favorites.locator("article").count(), 2);
  await favorites
    .getByRole("button", { name: "Remove Other asset from favorites", exact: true })
    .click();
  assert.equal(await favorites.locator("article").count(), 1);
  await page.reload();
  await favorites.locator("article").waitFor();
  await page.evaluate(() => {
    location.hash = "#project/Second%20Project";
  });
  await page.locator("#project-detail-title").filter({ hasText: "Second Project" }).waitFor();
  assert.equal(await favorites.count(), 0, "Other projects do not inherit favorites");
  await page.evaluate(() => {
    location.hash = "#project/Fixture%20Project";
  });
  await favorites.locator("article").waitFor();
  const remove = favorites.getByRole("button", {
    name: "Remove Editor fixture from favorites",
    exact: true,
  });
  await remove.focus();
  await remove.press("Enter");
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "Add Editor fixture to favorites",
  );
  assert.equal(await favorites.count(), 0);
  assert.equal(
    await allAssets.locator("article").count(),
    2,
    "Unfavoriting never deletes an asset",
  );
  await page.reload();
  await allAssets.locator("article").nth(1).waitFor();
  assert.equal(await favorites.count(), 0, "Removing a favorite persists too");
});

test("asset favorites report corrupt or unwritable storage without pretending a save succeeded", async () => {
  await page.addInitScript(() => {
    localStorage.setItem("wm-assets-project-fixture-project-favorite-assets", '{"invalid":true}');
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith("-favorite-assets"))
        throw new DOMException("Storage is full", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
  });
  await page.goto(`${server.url}/preview/index.html#project/Fixture%20Project`);
  const status = page.locator("#project-asset-favorites-status");
  await status.filter({ hasText: "Unable to load asset favorites" }).waitFor();
  const add = page.getByRole("button", { name: "Add Editor fixture to favorites", exact: true });
  await add.click();
  await status.filter({ hasText: "Unable to save asset favorites" }).waitFor();
  assert.equal(await status.getAttribute("role"), "alert");
  assert.equal(await add.getAttribute("aria-pressed"), "false");
  assert.equal(await page.locator("#project-favorites-grid").count(), 0);
});

test("native editor toggles and field controllers survive parent theme rerenders", async () => {
  await page.goto(`${server.url}/preview/index.html#asset/fixture`);
  await page.locator("#asset-primary-svg svg").waitFor();
  const compare = page.locator("#asset-preview-size-list-toggle");
  const grid = page.locator("#asset-size-grid");
  await compare.click();
  assert.equal(await compare.getAttribute("aria-pressed"), "true");
  assert.equal(await grid.isVisible(), true);
  await page.locator("#theme-toggle").click();
  assert.equal(await compare.getAttribute("aria-pressed"), "true");
  await compare.click();
  assert.equal(await compare.getAttribute("aria-pressed"), "false");
  assert.equal(await grid.isVisible(), false);
  const visibility = page.locator("#asset-grid-visibility-toggle");
  await visibility.click();
  assert.equal(await visibility.getAttribute("aria-pressed"), "true");
  await page.locator("#theme-toggle").click();
  await visibility.click();
  assert.equal(await visibility.getAttribute("aria-pressed"), "false");
  assert.equal(
    await page.getByLabel("Grid spacing in SVG units", { exact: true }).getAttribute("id"),
    "asset-grid-size-input",
  );
  await page.getByRole("button", { name: "Edit ViewBox", exact: true }).click();
  const width = page.getByLabel("ViewBox width", { exact: true });
  assert.equal(await width.getAttribute("id"), "asset-viewbox-width");
  await width.fill("260");
  await page.locator("#asset-viewbox-form button[type=submit]").click();
  assert.equal(await page.locator("#asset-primary-svg svg").getAttribute("viewBox"), "0 0 260 240");
});

// WCAG 2.4.11 Focus Not Obscured: Compare sizes hides the canvas, which must not stay drawn over
// the toolbar and the size cards that Tab reaches.
test("Compare sizes hides the canvas instead of drawing it over the size cards", async () => {
  await page.goto(`${server.url}/preview/index.html#asset/fixture`);
  await page.locator("#asset-primary-svg svg").waitFor();
  const toggle = page.locator("#asset-preview-size-list-toggle");
  await toggle.click();
  const firstCard = page.locator("#asset-size-grid .size-preview-card").first();
  await firstCard.waitFor();
  assert.equal(await page.locator("#asset-primary-canvas").isVisible(), false);
  // The canvas ignores pointer events, so a hit test would see through it; compare boxes instead.
  const box = (locator) => locator.evaluate((element) => element.getBoundingClientRect().toJSON());
  const canvas = await box(page.locator("#asset-primary-canvas"));
  const covers = (target) =>
    canvas.width > 0 &&
    canvas.height > 0 &&
    canvas.left < target.right &&
    target.left < canvas.right &&
    canvas.top < target.bottom &&
    target.top < canvas.bottom;
  assert.equal(covers(await box(toggle)), false, "the canvas covers the Back to canvas toggle");
  assert.equal(covers(await box(firstCard)), false, "the canvas covers the first size card");
});

test("shared form fields retain focus, accessible hints, and scaffold payloads", async () => {
  await page.goto(`${server.url}/preview/index.html#logos`);
  await page.locator("#new-project-btn").click();
  const name = page.getByRole("textbox", { name: "Project Name", exact: true });
  assert.equal(await name.evaluate((input) => input === document.activeElement), true);
  const slug = page.getByRole("textbox", { name: "Directory Slug", exact: true });
  const helpId = await slug.getAttribute("aria-describedby");
  assert.ok(helpId);
  assert.match(
    await page.locator(`[id="${helpId}"]`).textContent(),
    /Lowercase, numbers, hyphens only/,
  );
  await name.fill("New Project");
  await slug.fill("new-project");
  const count = server.requests.length;
  await page.locator("#np-form button[type=submit]").click();
  await page.locator("#np-success-view").waitFor();
  assert.deepEqual(
    server.requests.slice(count).find((request) => request.path === "/~scaffold").payload,
    { name: "New Project", slug: "new-project" },
  );
  const links = page.locator("#np-resource-list a");
  assert.equal(await links.count(), 4);
  assert.equal(await links.first().getAttribute("rel"), "noopener noreferrer");
  assert.equal(await page.locator(".wm-app-frame > footer").count(), 1);
});
