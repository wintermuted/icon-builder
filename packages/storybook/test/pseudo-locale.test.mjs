import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { findPseudoLocaleProblems } from "../../preview-app/test/pseudo-locale-page.ts";
import { recordStoryReports, storyAccessibilityFailures } from "./accessibility.mjs";
import { readStories, serveStorybook, storybookRoot, waitForStory } from "./static-storybook.mjs";

// Both pseudo-locales, which the Storybook preview generates from the app's English catalog.
const locales = ["en-XA", "en-Arab"];

/** Escapes a string for use inside a regular expression. */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

let browser;
let site;
before(async () => {
  await readFile(resolve(storybookRoot, "index.html"));
  site = await serveStorybook("/icon-builder/storybook/");
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await site?.close();
});

for (const locale of locales) {
  test(`every story is fully localized and fits in ${locale}`, async () => {
    const context = await browser.newContext();
    await recordStoryReports(context);
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const failures = [];
    try {
      const stories = await readStories(page, site.url);
      assert.ok(stories.length > 0, "Storybook has stories");
      for (const { id } of stories) {
        // `lng` picks the preview's starting language, as `?lng=` does in the app.
        await page.goto(`${site.url}iframe.html?id=${id}&viewMode=story&lng=${locale}`);
        await waitForStory(page, id);
        if (await page.locator("#error-message").isVisible())
          failures.push(`${id} (${locale}): the story failed to render`);
        failures.push(...(await storyAccessibilityFailures(page, id, locale)));
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const problems = await findPseudoLocaleProblems(page, {
          locale,
          // Storybook titles the preview frame with the story ID. Remove this entry once the check
          // skips a `<title translate="no">`: https://github.com/wintermuted/corpo/issues/332.
          allow: [new RegExp(`^${escapeRegExp(id)}$`)],
        });
        failures.push(...problems.map((problem) => `${id} (${locale}): ${problem}`));
      }
    } finally {
      await context.close();
    }
    // Report every story's problems together rather than stopping at the first.
    assert.deepEqual(failures, [], `Stories in ${locale}`);
    assert.deepEqual(errors, [], "No uncaught runtime errors");
  });
}
