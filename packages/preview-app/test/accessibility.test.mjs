import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";

// WCAG 2.2 Level AA, per the wintermuted accessibility standard.
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const file = (path) => fileURLToPath(new URL(path, import.meta.url));
// Serves the pinned Mermaid build instead of the CDN copy so diagrams render offline.
const mermaid = file("../../../node_modules/mermaid/dist/mermaid.min.js");
const landingPage = file("../../../site/index.html");
const projectHash = "project/Fixture%20Project";
const pages = [
  { name: "home", path: "/preview/index.html#logos", ready: "#new-project-btn" },
  { name: "about", path: "/preview/index.html#diagrams", ready: "#diagram-grid .mermaid svg" },
  {
    name: "project",
    path: `/preview/index.html#${projectHash}`,
    ready: "#project-asset-grid article",
  },
  {
    name: "asset editor",
    path: "/preview/index.html#asset/fixture",
    ready: "#asset-detail-layers .asset-layer-number",
  },
  {
    name: "steering source",
    path: `/preview/index.html#source/Fixture%20Project/${encodeURIComponent("assets/svg/steering.svg")}`,
    ready: "#source-detail-image",
  },
  {
    name: "new project dialog",
    path: "/preview/index.html#logos",
    ready: "#new-project-btn",
    async open(page) {
      await page.locator("#new-project-btn").click();
      await page.getByRole("dialog").waitFor();
    },
  },
  {
    name: "asset organization dialog",
    path: `/preview/index.html#${projectHash}`,
    ready: "#project-asset-grid article",
    async open(page) {
      const card = page.locator("#project-asset-grid article").first();
      await card.getByRole("button", { name: "Organize", exact: true }).click();
      await page.getByRole("dialog").waitFor();
    },
  },
  { name: "landing page", path: "/index.html", ready: ".primary" },
];

let server;
let browser;
before(async () => {
  server = await startPreviewTestServer({ bundle: process.env.PREVIEW_TEST_BUNDLE === "1" });
  try {
    browser = await chromium.launch();
    // Load the app once so the dev server's first compile doesn't count against a page's timeout.
    const page = await browser.newPage();
    await page.goto(`${server.url}/preview/index.html#logos`, { timeout: 180000 });
    await page.locator("#new-project-btn").waitFor({ timeout: 180000 });
    await page.close();
  } catch (error) {
    await browser?.close();
    await server.close();
    throw error;
  }
});
after(async () => {
  await browser?.close();
  await server?.close();
});

test("the asset editor's Colors section only stops on visible controls, and adds a color from the keyboard", async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1024 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    // Headless Chromium has no color picker UI, so record that the add button asked for one.
    await page.addInitScript(() => {
      window.pickerRequests = [];
      HTMLInputElement.prototype.showPicker = function () {
        window.pickerRequests.push(this.id);
      };
    });
    await page.goto(`${server.url}/preview/index.html#asset/fixture`);
    await page.locator("#asset-detail-colors .asset-color").first().waitFor();

    await page.locator("#asset-detail-colors-section > summary").focus();
    const stops = [];
    for (let index = 0; index < 20; index += 1) {
      await page.keyboard.press("Tab");
      const stop = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element?.closest("#asset-detail-colors-section")) return null;
        const rect = element.getBoundingClientRect();
        const visible =
          element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
          rect.width > 1 &&
          rect.height > 1;
        return { id: element.id || element.className, visible };
      });
      if (!stop) break;
      stops.push(stop);
    }
    assert.ok(
      stops.some(({ id }) => id === "asset-custom-color-add"),
      JSON.stringify(stops),
    );
    assert.deepEqual(
      stops.filter(({ visible }) => !visible),
      [],
      "Every focus stop in the Colors section is visible",
    );

    await page.locator("#asset-custom-color-add").focus();
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.evaluate(() => window.pickerRequests), [
      "asset-custom-color-input",
    ]);
    // The picker reports the chosen color as a change on the hidden input.
    await page.locator("#asset-custom-color-input").evaluate((input) => {
      input.value = "#abcdef";
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.locator("#asset-custom-colors").filter({ hasText: "#ABCDEF" }).waitFor();
    assert.equal(
      await page.evaluate(() => document.activeElement?.id),
      "asset-custom-color-add",
      "Focus stays on the add button",
    );
  } finally {
    await context.close();
  }
});

/** Lists each axe violation with its impact and the selectors and failure details of its elements. */
function describe(violations) {
  return violations.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.help} at ${violation.nodes
        .map((node) => {
          const details = [...node.any, ...node.all, ...node.none].map((check) => check.message);
          return `${node.target.join(" ")}${details.length ? ` [${details.join("; ")}]` : ""}`;
        })
        .join(", ")}`,
  );
}

for (const theme of ["light", "dark"]) {
  for (const { name, path, ready, open } of pages) {
    test(`${name} has no WCAG 2.2 AA axe violations in the ${theme} theme`, async () => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1024 },
        colorScheme: theme,
      });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(30000);
        await page.route("https://cdn.jsdelivr.net/**", (route) =>
          route.fulfill({ path: mermaid, contentType: "text/javascript" }),
        );
        const landing = `${new URL(server.url).pathname.replace(/\/$/, "")}/index.html`;
        await page.route(
          (url) => url.pathname === landing,
          (route) => route.fulfill({ path: landingPage, contentType: "text/html" }),
        );
        const [pathname, hash = ""] = path.split("#");
        await page.goto(`${server.url}${pathname}?theme=${theme}${hash ? `#${hash}` : ""}`, {
          waitUntil: "domcontentloaded",
        });
        await page.locator(ready).first().waitFor({ state: "attached" });
        await open?.(page);
        await page.waitForLoadState("networkidle");
        const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
        assert.deepEqual(describe(violations), [], `Accessibility violations on the ${name} page`);
      } finally {
        await context.close();
      }
    });
  }
}
