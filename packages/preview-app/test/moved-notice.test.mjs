import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { buildMovedPages } from "../src/landing-page.ts";
import { expectPseudoLocalized } from "./pseudo-locale-page.ts";

// The notice pages, served at the old address as GitHub Pages serves them: each page at its path,
// and the 404 page, with a 404 status, for every other address. No request leaves the browser.
const OLD = "https://wintermuted.github.io/icon-builder/";
const NEW = "https://icon-builder.jnyeholt.io/";
const file = (path) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));
const pages = new Map(
  buildMovedPages({
    template: await readFile(file("site/moved.html"), "utf8"),
    pseudo: true,
    siteUrl: OLD,
    movedTo: NEW,
  }).map(({ path, html }) => [path, html]),
);
// The only other files the notice site keeps are the images its pages show.
const images = new Set(
  [...pages.values()].flatMap((html) =>
    [...html.matchAll(/(?:src|href)="\/icon-builder\/(assets\/svg\/[^"]+)"/g)].map(
      ([, path]) => path,
    ),
  ),
);

let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

/** Opens a page whose requests to the old address get the notice pages, and records the rest. */
async function openNotice(options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const elsewhere = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (!url.href.startsWith(OLD)) {
      elsewhere.push(url.href);
      return route.abort();
    }
    const path = url.pathname
      .slice(new URL(OLD).pathname.length)
      .replace(/(^|\/)$/, "$1index.html");
    if (images.has(path)) return route.fulfill({ path: file(path), contentType: "image/svg+xml" });
    const html = pages.get(path);
    return route.fulfill({
      status: html ? 200 : 404,
      body: html ?? pages.get("404.html"),
      contentType: "text/html",
    });
  });
  return { context, page, elsewhere };
}

test("each old address links to the same page, query and fragment at the new address", async () => {
  const { context, page, elsewhere } = await openNotice();
  try {
    for (const [from, to, status] of [
      ["", "", 200],
      ["preview/#asset/wm-spark", "preview/#asset/wm-spark", 200],
      ["preview/index.html?theme=dark#diagrams", "preview/?theme=dark#diagrams", 200],
      [
        "storybook/?path=/story/shared-actiongroup--start",
        "storybook/?path=/story/shared-actiongroup--start",
        200,
      ],
      [
        "storybook/iframe.html?id=a--b&viewMode=story",
        "storybook/iframe.html?id=a--b&viewMode=story",
        200,
      ],
      ["manifests/assets.json", "manifests/assets.json", 404],
      [
        "assets/svg/wintermuted-brand/wm-spark.svg",
        "assets/svg/wintermuted-brand/wm-spark.svg",
        404,
      ],
      // A path that would start another host stays on the new one.
      ["/evil.example/page", "evil.example/page", 404],
    ]) {
      const response = await page.goto(`${OLD}${from}`);
      assert.equal(response.status(), status, from);
      const link = page.getByRole("link", { name: "Open this page at the new address" });
      assert.equal(await link.getAttribute("href"), `${NEW}${to}`, from);
      assert.equal(await page.locator("main h1").textContent(), "This site has moved");
    }
    // Nothing redirects: the page stays put until the reader follows the link.
    await page.waitForTimeout(1500);
    assert.equal(page.url(), `${OLD}/evil.example/page`);
    assert.deepEqual(elsewhere, []);
  } finally {
    await context.close();
  }
});

test("without JavaScript, each page links to its own page at the new address", async () => {
  const { context, page } = await openNotice({ javaScriptEnabled: false });
  try {
    for (const [from, to] of [
      ["preview/#asset/wm-spark", "preview/"],
      ["storybook/iframe.html?id=a--b", "storybook/iframe.html"],
      ["manifests/assets.json", ""],
    ]) {
      await page.goto(`${OLD}${from}`);
      const link = page.getByRole("link", { name: "Open this page at the new address" });
      assert.equal(await link.getAttribute("href"), `${NEW}${to}`, from);
    }
  } finally {
    await context.close();
  }
});

for (const locale of ["en-XA", "en-Arab"]) {
  test(`the notice page is fully localized, fits and passes axe in ${locale}`, async () => {
    const { context, page } = await openNotice();
    try {
      await expectPseudoLocalized(page, `${OLD}${locale}/`, {
        locale,
        ready: () => page.locator("main h1").waitFor(),
      });
      // WCAG 2.2 Level AA, per the wintermuted accessibility standard.
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const found = violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target)}`);
      assert.deepEqual(found, [], `axe on the ${locale} notice page`);
    } finally {
      await context.close();
    }
  });
}
