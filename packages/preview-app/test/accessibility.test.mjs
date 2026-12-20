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
