import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";
import { newSpacedPhoneContext } from "./phone-context.mjs";
import { buildLandingPages, buildNotFoundPages } from "../src/landing-page.ts";
import { siteUrl } from "../src/site-url.ts";

// WCAG 2.2 Level AA, per the wintermuted accessibility standard.
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const file = (path) => fileURLToPath(new URL(path, import.meta.url));
// Serves the pinned Mermaid build instead of the CDN copy so diagrams render offline.
const mermaid = file("../../../node_modules/mermaid/dist/mermaid.min.js");
// The English landing page as a production build renders it from site/index.html and the catalog.
const landingPage = buildLandingPages({
  template: await readFile(file("../../../site/index.html"), "utf8"),
  pseudo: false,
}).find(({ path }) => path === "index.html").html;
const notFoundTemplate = await readFile(file("../../../site/404.html"), "utf8");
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
    // Adds a custom palette color so the check covers every color list in the editor.
    open: addCustomColor,
  },
  {
    name: "element editor",
    path: "/preview/index.html#asset/fixture",
    ready: "#asset-detail-layers .asset-layer-number",
    open: (page) => page.locator("#asset-detail-layers .asset-layer-edit-button").first().click(),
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
      // Found by its place rather than its name, which is pseudo-localized in the reflow check.
      const card = page.locator("#project-asset-grid article").first();
      await card.locator(".asset-organization > button").click();
      await page.getByRole("dialog").waitFor();
    },
  },
  {
    name: "asset grouping menu",
    path: `/preview/index.html#${projectHash}`,
    ready: "#project-asset-grid article",
    open: (page) => openGroupingMenu(page),
  },
  { name: "landing page", path: "/index.html", ready: ".primary" },
  { name: "not found page", path: "/404.html", ready: ".primary" },
];

const groupingTrigger = '[popovertarget="project-asset-grouping-menu"]';

/** Opens the project page's Group by menu with a key and waits for focus to move into it. */
async function openGroupingMenu(page, key = "ArrowDown") {
  await page.locator(groupingTrigger).press(key);
  await page.waitForFunction(() =>
    document.activeElement?.closest("#project-asset-grouping-menu:popover-open"),
  );
}

/** Picks a custom palette color in the asset editor, as the native color picker would. */
async function addCustomColor(page) {
  await page.locator("#asset-custom-color-input").evaluate((input) => {
    input.value = "#abcdef";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.locator("#asset-custom-colors .asset-color").waitFor();
}

/** Returns the value text each swatch shows, or null where it isn't readable on screen. */
function shownColorValues(swatches) {
  return swatches.evaluateAll((items) =>
    items.map((item) => {
      const value = item.querySelector(".asset-color-value");
      const box = value?.getBoundingClientRect();
      const readable =
        value?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        box.width > 8 &&
        value.scrollWidth <= Math.ceil(box.width);
      return readable ? value.textContent : null;
    }),
  );
}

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
    assert.equal(
      await page.locator("#asset-save-button").isDisabled(),
      true,
      "The asset palette isn't part of the SVG, so adding to it leaves nothing to save",
    );
  } finally {
    await context.close();
  }
});

test("the Group by button opens its menu from the arrow keys and reports whether it is open", async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1024 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await page.goto(`${server.url}/preview/index.html#${projectHash}`);
    const trigger = page.locator(groupingTrigger);
    const menu = page.locator("#project-asset-grouping-menu");
    const expanded = () => trigger.getAttribute("aria-expanded");
    const focused = () => page.evaluate(() => document.activeElement?.textContent);
    await trigger.waitFor();
    assert.equal(await expanded(), "false");
    assert.equal(await trigger.getAttribute("aria-controls"), "project-asset-grouping-menu");

    await openGroupingMenu(page);
    assert.equal(await focused(), "None", "ArrowDown focuses the first item");
    assert.equal(await expanded(), "true");
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    await page.waitForFunction((selector) => {
      const button = document.querySelector(selector);
      return button?.getAttribute("aria-expanded") === "false" && document.activeElement === button;
    }, groupingTrigger);

    await openGroupingMenu(page, "ArrowUp");
    assert.equal(await focused(), "Collections", "ArrowUp focuses the last item");
    assert.equal(await expanded(), "true");
    await page.keyboard.press("Home");
    assert.equal(await focused(), "None");
    await page.keyboard.press("End");
    assert.equal(await focused(), "Collections");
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

/** Opens `entry` from `pages` with `query` in its URL, and waits until it's ready and settled. */
async function openPage(page, { path, ready, open }, query) {
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({ path: mermaid, contentType: "text/javascript" }),
  );
  const prefix = new URL(server.url).pathname.replace(/\/$/, "");
  await page.route(
    (url) => url.pathname === `${prefix}/index.html`,
    (route) => route.fulfill({ body: landingPage, contentType: "text/html" }),
  );
  // The English 404 page, with its links starting at the test server's root, and its status.
  const [notFound] = buildNotFoundPages({
    template: notFoundTemplate,
    pseudo: false,
    siteUrl: siteUrl(server.url),
  });
  await page.route(
    (url) => url.pathname === `${prefix}/404.html`,
    (route) => route.fulfill({ status: 404, body: notFound.html, contentType: "text/html" }),
  );
  const [pathname, hash = ""] = path.split("#");
  await page.goto(`${server.url}${pathname}?${query}${hash ? `#${hash}` : ""}`, {
    waitUntil: "domcontentloaded",
  });
  await page.locator(ready).first().waitFor({ state: "attached" });
  await open?.(page);
  await page.waitForLoadState("networkidle");
}

// WCAG 1.4.3 Contrast for the SVG Diagnostics editors, which the page checks don't open. Apply is
// checked at rest, hovered and focused.
for (const theme of ["light", "dark"]) {
  test(`the Diagnostics editors have enough contrast in the ${theme} theme`, async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1024 },
      colorScheme: theme,
    });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      await page.goto(`${server.url}/preview/index.html?theme=${theme}#asset/fixture`);
      await page.locator("#asset-detail-layers .asset-layer-number").first().waitFor();
      const contrast = async () =>
        describe(
          (
            await new AxeBuilder({ page })
              .include("#asset-viewbox-form")
              .include(".asset-accessibility-editor")
              .withRules(["color-contrast"])
              .analyze()
          ).violations,
        );
      const results = [];
      for (const name of [
        "Edit ViewBox",
        "Edit source size",
        "Edit accessible title and description",
      ]) {
        await page.getByRole("button", { name, exact: true }).click();
        const apply = page.getByRole("button", { name: "Apply", exact: true });
        await apply.waitFor();
        results.push({ name, state: "rest", violations: await contrast() });
        await apply.hover();
        results.push({ name, state: "hover", violations: await contrast() });
        await page.mouse.move(0, 0);
        await page.getByRole("button", { name: "Cancel", exact: true }).focus();
        await page.keyboard.press("Tab");
        assert.equal(await apply.evaluate((button) => button === document.activeElement), true);
        results.push({ name, state: "focus", violations: await contrast() });
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await apply.waitFor({ state: "hidden" });
      }
      assert.deepEqual(
        results,
        results.map(({ name, state }) => ({ name, state, violations: [] })),
      );
    } finally {
      await context.close();
    }
  });
}

for (const theme of ["light", "dark"]) {
  for (const entry of pages) {
    test(`${entry.name} has no WCAG 2.2 AA axe violations in the ${theme} theme`, async () => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1024 },
        colorScheme: theme,
      });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(30000);
        await openPage(page, entry, `theme=${theme}`);
        const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
        assert.deepEqual(
          describe(violations),
          [],
          `Accessibility violations on the ${entry.name} page`,
        );
      } finally {
        await context.close();
      }
    });
  }
}

// WCAG 1.4.10 Reflow, with WCAG 1.4.12's text spacing so a layout that only just fits CI's fonts
// fails. The landing and 404 pages are left out because they're static pages in one language here,
// not the app.
for (const width of [360, 320]) {
  for (const locale of ["en", "en-Arab"]) {
    test(`app pages fit a ${width}px touch phone without scrolling sideways in ${locale}`, async () => {
      // A phone widens its layout to fit a page that's wider than the screen, so innerWidth would
      // grow with the page. Compare against the phone's own width instead.
      const context = await newSpacedPhoneContext(browser, width);
      try {
        const results = [];
        for (const entry of pages.filter(({ path }) => path.startsWith("/preview/"))) {
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          await openPage(page, entry, `lng=${locale}`);
          const fit = await page.evaluate((width) => {
            const popups = document.querySelectorAll("dialog[open], [role=dialog], :popover-open");
            return {
              layoutWidth: innerWidth,
              pageWidth: document.documentElement.scrollWidth,
              scrolledBy: Math.round(scrollX),
              popupsOffScreen: [...popups]
                .map((popup) => popup.getBoundingClientRect())
                .filter((box) => box.left < 0 || box.right > width)
                .map((box) => `${Math.round(box.left)} to ${Math.round(box.right)}`),
            };
          }, width);
          results.push({ name: entry.name, ...fit });
          await page.close();
        }
        assert.deepEqual(
          results,
          results.map(({ name }) => ({
            name,
            layoutWidth: width,
            pageWidth: width,
            scrolledBy: 0,
            popupsOffScreen: [],
          })),
        );
      } finally {
        await context.close();
      }
    });
  }
}

// WCAG 1.4.10 Reflow for the project page's color tooltips, which open from their chip's start
// edge and so would run past the screen from a chip at the end of a row.
for (const width of [360, 320]) {
  for (const locale of ["en", "en-XA", "en-Arab"]) {
    test(`a color tooltip at the end of a row stays on a ${width}px phone in ${locale}`, async () => {
      const context = await browser.newContext({
        viewport: { width, height: 740 },
        isMobile: true,
        hasTouch: true,
      });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(30000);
        await openPage(
          page,
          pages.find(({ name }) => name === "project"),
          `lng=${locale}`,
        );
        const chips = page.locator("#project-icon-colors-list .project-icon-color");
        await chips.nth(2).waitFor();
        const tooltip = chips.last().locator(".project-icon-color-tooltip");
        const placement = async () => {
          await tooltip.evaluate(
            (element) =>
              new Promise((resolve) => {
                const check = () =>
                  getComputedStyle(element).opacity === "1"
                    ? resolve()
                    : requestAnimationFrame(check);
                check();
              }),
          );
          return tooltip.evaluate((element, width) => {
            const box = element.getBoundingClientRect();
            return {
              onScreen: box.left >= 0 && box.right <= width,
              layoutWidth: innerWidth,
              pageWidth: document.documentElement.scrollWidth,
              scrolledBy: Math.round(scrollX),
            };
          }, width);
        };
        const fits = { onScreen: true, layoutWidth: width, pageWidth: width, scrolledBy: 0 };

        await chips.last().hover();
        assert.deepEqual(await placement(), fits, "opened by hover");

        await page.mouse.move(0, 0);
        await chips.nth(-2).locator("a").last().focus();
        await page.keyboard.press("Tab");
        assert.equal(
          await chips.last().evaluate((chip) => chip.contains(document.activeElement)),
          true,
        );
        assert.deepEqual(await placement(), fits, "opened by keyboard");
      } finally {
        await context.close();
      }
    });
  }
}

test("color swatches show their values to keyboard users, without hover", async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1024 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await page.goto(`${server.url}/preview/index.html#${projectHash}`, {
      waitUntil: "domcontentloaded",
    });
    const card = page.locator("#project-asset-grid article", { hasText: "Editor fixture" });
    const cardSwatches = card.locator(".asset-colors .asset-color");
    await cardSwatches.first().waitFor();
    assert.deepEqual(await shownColorValues(cardSwatches), ["#112233", "#445566", "#778899"]);

    await page.goto(`${server.url}/preview/index.html#asset/fixture`, {
      waitUntil: "domcontentloaded",
    });
    const palette = page.locator("#asset-detail-colors .asset-color");
    await palette.first().waitFor();
    await addCustomColor(page);
    assert.deepEqual(await shownColorValues(palette), ["#112233", "#445566", "#778899"]);
    assert.deepEqual(await shownColorValues(page.locator("#asset-custom-colors .asset-color")), [
      "#ABCDEF",
    ]);
    assert.deepEqual(await shownColorValues(page.locator("#asset-project-colors .asset-color")), [
      "#112233",
    ]);

    // The asset's own swatches are tab stops that highlight their color; each keeps its value shown.
    await page.locator("#asset-detail-colors-section > summary").focus();
    const reached = [];
    for (let index = await palette.count(); index > 0; index--) {
      await page.keyboard.press("Tab");
      reached.push(
        await page.evaluate(
          () => document.activeElement?.querySelector(".asset-color-value")?.textContent ?? null,
        ),
      );
    }
    assert.deepEqual(reached, ["#112233", "#445566", "#778899"]);
  } finally {
    await context.close();
  }
});
