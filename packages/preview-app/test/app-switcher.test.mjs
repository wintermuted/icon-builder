import assert from "node:assert/strict";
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
  context = await browser.newContext({ viewport: { width: 320, height: 740 } });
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

/** Asserts the open list is a popup that sits above its button, inside the window. */
const assertPopup = async (list, trigger, label) => {
  const box = await list.boundingBox();
  const button = await trigger.boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= button.y, `${label}: above the button`);
  assert.ok(box.x >= 0 && box.x + box.width <= 320, `${label}: inside the window`);
};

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
  await page.goto(`${server.url}/preview/index.html#logos`);
  const trigger = page.getByRole("button", { name: "Apps", exact: true });
  await trigger.waitFor();
  const triggerStart = (await trigger.boundingBox()).x;
  for (const item of await page.locator(".app-footer a:visible, .app-footer button:visible").all())
    assert.ok((await item.boundingBox()).x >= triggerStart, "The picker is leftmost in the footer");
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
    await page.evaluate(
      (value) => document.documentElement.setAttribute("data-theme", value),
      theme,
    );
    await page.waitForTimeout(500);
    await assertPopup(page.getByRole("navigation", { name: "Apps" }), trigger, theme);
    const results = await new AxeBuilder({ page })
      .include(".app-footer")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    assert.deepEqual(results.violations, [], `${theme} theme accessibility`);
  }
  const scrolled = await page.evaluate(() => scrollY);
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => scrollY), scrolled, "Closing doesn't move the page");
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

test("the app switcher popup is translated and fits in both pseudo-locales", async () => {
  await page.route("https://jnyeholt.io/apps.json", (route) => route.abort());
  for (const language of ["en-XA", "en-Arab"]) {
    await page.goto(`${server.url}/preview/index.html?lng=${language}#logos`);
    const switcher = page.locator(".app-footer wm-app-switcher");
    const trigger = switcher.locator('[part="button"]');
    await trigger.click();
    await assertPopup(switcher.getByRole("navigation"), trigger, language);
    assert.notEqual(await trigger.getAttribute("aria-label"), "Apps", language);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    assert.equal(await trigger.isVisible(), true);
  }
});
