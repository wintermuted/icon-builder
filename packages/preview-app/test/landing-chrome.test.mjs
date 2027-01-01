import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";

test("the landing page follows the system theme until one is chosen", async () => {
  const server = await startPreviewTestServer({ bundle: true, bundleDir: "dist/preview-app-e2e" });
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ colorScheme: "dark" });
    await page.route("https://jnyeholt.io/apps.json", (route) => route.abort());
    await page.goto(`${server.url}/`);
    const toggle = page.locator("#theme-toggle");
    await toggle.waitFor();
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    await toggle.click();
    await page.reload();
    await toggle.waitFor();
    assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
  } finally {
    await browser?.close();
    await server.close();
  }
});

test("the built landing page uses the editor header and interactive footer", async () => {
  const server = await startPreviewTestServer({ bundle: true, bundleDir: "dist/preview-app-e2e" });
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.route("https://jnyeholt.io/apps.json", (route) => route.abort());
    await page.goto(`${server.url}/`);
    await page.locator(".docs-topbar").waitFor();
    assert.equal(await page.locator('.docs-topbar a[href="./preview/#logos"]').count(), 1);
    assert.equal(await page.locator(".app-footer a[href$='/docs/accessibility.md']").count(), 1);
    await page.locator(".app-footer wm-app-switcher [part=button]").click();
    await page.getByRole("link", { name: "Icon Builder", exact: true }).waitFor();
    await page.locator("#theme-toggle").click();
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    await page.reload();
    await page.locator(".app-footer").waitFor();
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    await page.goto(`${server.url}/en-Arab/`);
    await page.locator(".docs-topbar").waitFor();
    assert.equal(
      await page.locator('.docs-topbar a[href="../preview/?lng=en-Arab#logos"]').count(),
      1,
    );
    assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
    await page.setViewportSize({ width: 320, height: 640 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
    );
    await page.locator(".app-footer wm-app-switcher [part=button]").click();
    await page.getByRole("link", { name: "Icon Builder", exact: true }).waitFor();
  } finally {
    await browser?.close();
    await server.close();
  }
});
