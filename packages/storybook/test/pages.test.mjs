import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { verifySharedInteractions } from "./shared-interactions.mjs";
import { verifyLayoutInteractions } from "./layout-interactions.mjs";
import { verifyPrimitiveInteractions } from "./primitive-interactions.mjs";
import { verifyEditorControlInteractions } from "./editor-control-interactions.mjs";
import { recordStoryReports, storyAccessibilityFailures } from "./accessibility.mjs";
import { serveStorybook, storybookRoot, waitForStory } from "./static-storybook.mjs";

let browser;
before(async () => {
  await readFile(resolve(storybookRoot, "index.html"));
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

// A site at a domain's root, and a pull request's preview of a site served under a path.
const prefixes = ["/storybook/", "/icons/previews/pr-42/storybook/"];
for (const prefix of prefixes) {
  test(`static Storybook renders at ${prefix}`, async () => {
    const site = await serveStorybook(prefix);
    const context = await browser.newContext();
    await recordStoryReports(context);
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const base = site.url;
    try {
      const indexResponse = await page.request.get(`${base}index.json`);
      assert.equal(indexResponse.status(), 200);
      const index = await indexResponse.json();
      const stories = Object.values(index.entries).filter((entry) => entry.type === "story");
      assert.equal(stories.length, 73);
      const docs = Object.values(index.entries).filter((entry) => entry.type === "docs");
      assert.equal(docs.length, 32);
      assert.deepEqual([...new Set(docs.map((entry) => entry.title.split("/")[1]))].sort(), [
        "Controls",
        "Display",
        "Feedback",
        "Layout",
        "Overlays",
      ]);
      for (const entry of [...stories, ...docs]) {
        const [namespace, group, component, extra] = entry.title.split("/");
        assert.equal(namespace, "Shared");
        assert.ok(group && component && !extra, `Grouped component title: ${entry.title}`);
        assert.ok(
          entry.id.startsWith(`shared-${component.toLowerCase()}--`),
          `Preserved story/Docs URL: ${entry.id}`,
        );
      }
      const accessibilityFailures = [];
      for (const entry of stories) {
        await page.goto(`${base}iframe.html?id=${entry.id}&viewMode=story`);
        await waitForStory(page, entry.id);
        assert.equal(await page.locator("#error-message").isVisible(), false, entry.id);
        accessibilityFailures.push(
          ...(await storyAccessibilityFailures(page, entry.id, "light theme")),
        );
        // Check the dark theme once, at the domain's root.
        if (prefix === prefixes[0]) {
          await page.goto(`${base}iframe.html?id=${entry.id}&viewMode=story&globals=theme:dark`);
          await page.locator("html[data-theme=dark] #storybook-root > *").first().waitFor();
          accessibilityFailures.push(
            ...(await storyAccessibilityFailures(page, entry.id, "dark theme")),
          );
        }
      }
      // Report every story's violations together rather than stopping at the first.
      assert.deepEqual(accessibilityFailures, [], "Stories have no accessibility violations");
      for (const entry of docs) {
        await page.goto(`${base}?path=/docs/${entry.id}`);
        await page
          .frameLocator("#storybook-preview-iframe")
          .getByRole("heading", { name: entry.title.split("/").at(-1), exact: true })
          .waitFor();
      }
      await verifySharedInteractions(page, base);
      await verifyLayoutInteractions(page, base);
      await verifyPrimitiveInteractions(page, base);
      await verifyEditorControlInteractions(page, base);
      assert.deepEqual(errors, [], "No uncaught runtime errors at a nested Pages path");
    } finally {
      await context.close();
      await site.close();
    }
  });
}
