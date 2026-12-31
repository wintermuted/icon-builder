import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";
import { expectPseudoLocalized, findPseudoLocaleProblems } from "./pseudo-locale-page.ts";
import {
  collection,
  findReorderedFieldValues,
  serveValuesThatMove,
  withValuesThatMove,
} from "./values-that-move.mjs";
import { pseudoLocalize } from "../src/i18n/pseudo-locale.ts";
import { components } from "../../ui-components/src/i18n/en.ts";

// Every page the preview app has, relative to the preview's base path. There's no sign-in, so the
// pseudo-locale check visits all of them. Add each new page here.
const projectHash = "project/Fixture%20Project";
const routes = [
  { name: "home", path: "./#logos", ready: "#new-project-btn" },
  { name: "about", path: "./#diagrams", ready: "#diagram-grid .mermaid svg" },
  { name: "project", path: `./#${projectHash}`, ready: "#project-asset-grid article" },
  {
    name: "asset editor",
    path: "./#asset/fixture",
    ready: "#asset-detail-layers .asset-layer-number",
  },
  {
    name: "steering source",
    path: `./#source/Fixture%20Project/${encodeURIComponent("assets/svg/steering.svg")}`,
    ready: "#source-detail-image",
  },
];
// States reached from a page that change what it shows, checked again once they're open.
const states = [
  {
    name: "new project dialog",
    route: "home",
    async open(page) {
      await page.locator("#new-project-btn").click();
      await page.getByRole("dialog").waitFor();
    },
  },
  {
    name: "app switcher popup",
    route: "home",
    async open(page) {
      // The built-in list, so the check doesn't depend on the live directory.
      await page.route("https://jnyeholt.io/apps.json", (route) => route.abort());
      await page.locator('.app-footer wm-app-switcher [part="button"]').click();
      await page.getByRole("link", { name: "Icon Builder", exact: true }).waitFor();
    },
  },
  {
    name: "new project error",
    route: "home",
    async open(page) {
      // The network fails, so the error is the app's, not the server's.
      await page.route("**/~scaffold", (route) => route.abort("internetdisconnected"));
      await page.locator("#new-project-btn").click();
      await page.locator("#np-name").fill("Offline project");
      await page.locator("#np-form [type=submit]").click();
      await page.locator("#np-error").filter({ hasText: /\S/ }).waitFor();
    },
  },
  {
    name: "asset organization dialog",
    route: "project",
    async open(page) {
      await page
        .locator("#project-asset-grid article .asset-organization > button")
        .first()
        .click();
      await page.getByRole("dialog").waitFor();
    },
  },
  {
    name: "project icon color tooltip",
    route: "project",
    async open(page) {
      await page.locator(".project-icon-color").first().hover();
      await page.locator(".project-icon-color-tooltip").first().waitFor();
    },
  },
  {
    name: "asset grouping menu",
    route: "project",
    async open(page) {
      await page.locator('[popovertarget="project-asset-grouping-menu"]').press("ArrowDown");
      await page.locator("#project-asset-grouping-menu:popover-open").waitFor();
    },
  },
  {
    name: "canvas tooltip",
    route: "asset editor",
    async open(page) {
      await page.locator("#asset-primary-svg #first").click();
      await page.locator("#asset-primary-tooltip").waitFor();
    },
  },
  {
    name: "shape edit mode",
    route: "asset editor",
    async open(page) {
      await page.locator("#asset-primary-svg #triangle").dblclick();
      await page.locator("#asset-primary-shape-mode").waitFor();
    },
  },
  {
    name: "element editor",
    route: "asset editor",
    async open(page) {
      await page.locator("#asset-detail-layers .asset-layer-edit-button").last().click();
      await page.locator("#asset-layer-editor-panel").waitFor();
    },
  },
  {
    name: "color highlight",
    route: "asset editor",
    async open(page) {
      await page.locator("#asset-detail-colors .asset-color").first().focus();
      await page.locator("#asset-color-highlight-status").filter({ hasText: /\S/ }).waitFor();
    },
  },
  {
    name: "element added toast",
    route: "asset editor",
    async open(page) {
      await page.locator(".asset-layer-add-button").click();
      await page.locator("#app-toast").filter({ hasText: /\S/ }).waitFor();
    },
  },
  {
    name: "elements combined toast",
    route: "asset editor",
    async open(page) {
      const select = page.locator("#asset-detail-layers .asset-layer-select-input");
      await select.nth(0).check();
      await select.nth(1).check();
      await page.locator(".asset-layer-combine-button").click();
      await page.locator("#app-toast").filter({ hasText: /\S/ }).waitFor();
    },
  },
  {
    name: "save failure toast",
    route: "asset editor",
    async open(page) {
      // The network fails, so the error is the app's, not the server's.
      await page.route("**/~asset", (route) => route.abort("internetdisconnected"));
      const toast = page.locator("#app-toast");
      await page.locator(".asset-layer-add-button").click();
      await toast.filter({ hasText: /\S/ }).waitFor();
      const added = await toast.textContent();
      await page.locator("#asset-save-button").click();
      await page.waitForFunction(
        (text) => !["", text].includes(document.querySelector("#app-toast")?.textContent ?? ""),
        added,
      );
    },
  },
  // Toasts and status messages with the user's data in them: a path, a color and a name, each
  // with letters, so the check would flag them if they weren't marked translate="no".
  {
    name: "saved toast",
    route: "asset editor",
    async open(page) {
      await page.locator(".asset-layer-add-button").click();
      await page.locator("#app-toast").filter({ hasText: /\S/ }).waitFor();
      await page.locator("#asset-save-button").click();
      await page.locator("#app-toast").filter({ hasText: "assets/svg/fixture.svg" }).waitFor();
    },
  },
  {
    name: "favorite color toast",
    route: "project",
    async open(page) {
      await page.locator('.source-material-swatch[data-color="#A1B2C3"]').click();
      await page.locator("#app-toast").filter({ hasText: "#A1B2C3" }).waitFor();
    },
  },
  {
    // The manager's fields show the name typed and each tag's name, which keep their order too.
    name: "collection name taken",
    route: "project",
    async open(page) {
      await page.route("**/~project-organization", (route) =>
        route.fulfill({
          status: 409,
          json: { code: "duplicate_collection", values: { name: collection } },
        }),
      );
      await page.locator(".project-organization-manager > summary").click();
      const form = page.locator(".organization-managers .organization-create-form").first();
      await form.locator("input").fill(collection);
      await form.locator("[type=submit]").click();
      await page.locator(".organization-save-status").filter({ hasText: collection }).waitFor();
    },
  },
];
const locales = ["en-XA", "en-Arab"];

const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const mermaid = file("../../../node_modules/mermaid/dist/mermaid.min.js");

let server;
let browser;
before(async () => {
  // A minified `vite build --mode e2e` bundle (`npm run build:e2e`), which keeps the pseudo-locales
  // that production builds leave out, so the check sees the CSS the minifier writes.
  server = await startPreviewTestServer({ bundle: true, bundleDir: "dist/preview-app-e2e" });
  try {
    browser = await chromium.launch();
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

/** Opens a page in the preview with Mermaid served locally and a trailing-slash base URL. */
async function openPage() {
  const context = await browser.newContext({
    baseURL: `${server.url}/preview/`,
    viewport: { width: 1440, height: 1024 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({ path: mermaid, contentType: "text/javascript" }),
  );
  return { context, page };
}

// Each page and state is shown with names and codes that move in right to left unless the app
// isolates them. In en-Arab, the page check fails any value that isn't drawn as it reads isolated,
// and findReorderedFieldValues does the same for what the page's form fields show.
for (const locale of locales) {
  for (const route of routes) {
    test(`${route.name} is fully localized and fits in ${locale}`, async () => {
      const { context, page } = await openPage();
      try {
        await serveValuesThatMove(page);
        await expectPseudoLocalized(page, withValuesThatMove(route.path), {
          locale,
          ready: async () => {
            await page.locator(route.ready).first().waitFor({ state: "attached" });
            await page.waitForLoadState("networkidle");
          },
        });
        if (locale === "en-Arab") assert.deepEqual(await findReorderedFieldValues(page), []);
      } finally {
        await context.close();
      }
    });
  }

  for (const state of states) {
    test(`${state.name} is fully localized and fits in ${locale}`, async () => {
      const route = routes.find(({ name }) => name === state.route);
      const { context, page } = await openPage();
      try {
        await serveValuesThatMove(page);
        await expectPseudoLocalized(page, withValuesThatMove(route.path), {
          locale,
          ready: () => page.locator(route.ready).first().waitFor({ state: "attached" }),
        });
        await state.open(page);
        await page.waitForLoadState("networkidle");
        assert.deepEqual(await findPseudoLocaleProblems(page, { locale }), []);
        if (locale === "en-Arab") assert.deepEqual(await findReorderedFieldValues(page), []);
      } finally {
        await context.close();
      }
    });
  }
}

// The page the preview shows when it can't load its data: here the network fails, so the message is
// the app's rather than the browser's.
for (const locale of locales) {
  test(`load failure is fully localized and fits in ${locale}`, async () => {
    const { context, page } = await openPage();
    try {
      await page.route("**/manifests/assets.json", (route) => route.abort("internetdisconnected"));
      await expectPseudoLocalized(page, "./#logos", {
        locale,
        ready: () => page.getByRole("alert").filter({ hasText: /\S/ }).waitFor(),
      });
    } finally {
      await context.close();
    }
  });
}

// WCAG 1.1.1 Non-text Content: each chart is named by its visible heading and described by its
// spec's accDescr, and its role description is the app's text, not Mermaid's diagram type.
for (const locale of ["en", ...locales]) {
  test(`a diagram is named by its heading, with a translated role description, in ${locale}`, async () => {
    const { context, page } = await openPage();
    try {
      const description = "Two steps, one after the other.";
      await page.route("**/preview/spec-index.json", (route) =>
        route.fulfill({
          json: {
            diagrams: [
              {
                id: "described",
                title: "Described diagram",
                code: `flowchart LR\n  accDescr: ${description}\n  A --> B`,
              },
            ],
          },
        }),
      );
      await page.goto(`./?lng=${locale}#diagrams`);
      const chart = page.locator("#diagram-grid .mermaid svg").first();
      await chart.waitFor();
      const heading = await page.locator("#diagram-grid h3").first().textContent();
      assert.equal(heading, "Described diagram");
      const cdp = await context.newCDPSession(page);
      const { root } = await cdp.send("DOM.getDocument");
      const { nodeId } = await cdp.send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: "#diagram-grid .mermaid svg",
      });
      const [node] = (
        await cdp.send("Accessibility.getPartialAXTree", { nodeId, fetchRelatives: false })
      ).nodes;
      const role = components.diagrams.roleDescription;
      assert.equal(node.name?.value, heading);
      assert.equal(node.description?.value, description);
      // Read from the attribute: the DevTools protocol's roledescription property garbles non-ASCII.
      assert.equal(
        await chart.getAttribute("aria-roledescription"),
        locale === "en" ? role : pseudoLocalize(role, locale),
      );
    } finally {
      await context.close();
    }
  });
}

// The minifier can rewrite :dir(rtl) as a :lang() list that leaves out en-Arab, so check that a
// directional icon really mirrors in the built CSS.
for (const [locale, transform] of [
  ["en-XA", "none"],
  ["en-Arab", "matrix(-1, 0, 0, 1, 0, 0)"],
]) {
  test(`the project back arrow ${locale === "en-Arab" ? "mirrors" : "doesn't mirror"} in ${locale}`, async () => {
    const { context, page } = await openPage();
    try {
      await page.goto(`./?lng=${locale}#${projectHash}`);
      const arrow = page.locator(".project-title-action .lucide-arrow-left").first();
      await arrow.waitFor();
      assert.equal(await arrow.evaluate((icon) => getComputedStyle(icon).transform), transform);
    } finally {
      await context.close();
    }
  });
}

// Before a letter, a hex code's # takes the paragraph's direction, so in right to left it would be
// drawn after the code (`C084FC#`). The fixture's colors start with digits, so add two that don't.
test("hex codes that start with a letter keep their # first in en-Arab", async () => {
  const { context, page } = await openPage();
  try {
    await page.route("**/assets/svg/fixture.svg", async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace("#778899", "#C084FC");
      await route.fulfill({ response, body });
    });
    await page.route("**/manifests/assets.json", async (route) => {
      const response = await route.fetch();
      const manifest = await response.json();
      for (const project of manifest.projects)
        if (project.agentSteer) project.agentSteer.favoriteColors.push("#A1B2C3");
      await route.fulfill({ response, json: manifest });
    });
    const selectors = [
      ".asset-color-value",
      ".project-icon-color-value",
      ".project-favorite-color code",
    ];
    for (const [hash, expected] of [
      [projectHash, selectors],
      ["asset/fixture", selectors.slice(0, 1)],
    ]) {
      await page.goto(`./?lng=en-Arab#${hash}`);
      for (const code of ["#C084FC", "#A1B2C3"])
        await page.locator(selectors.join()).filter({ hasText: code }).first().waitFor();
      const codes = await page.locator(selectors.join()).evaluateAll(
        (elements, selectors) =>
          elements
            .filter((element) => /^#[A-F]/.test(element.textContent) && element.offsetWidth)
            .map((element) => {
              const left = (offset) => {
                const range = document.createRange();
                range.setStart(element.firstChild, offset);
                range.setEnd(element.firstChild, offset + 1);
                return range.getBoundingClientRect().left;
              };
              const selector = selectors.find((selector) => element.matches(selector));
              return { selector, text: element.textContent, hashFirst: left(0) < left(1) };
            }),
        selectors,
      );
      assert.deepEqual(
        [...new Set(codes.map(({ selector }) => selector))].sort(),
        expected.toSorted(),
      );
      assert.deepEqual(
        codes.filter((code) => !code.hashFirst),
        [],
        `${hash}: codes drawn with the # after them`,
      );
    }
  } finally {
    await context.close();
  }
});

for (const locale of locales) {
  test(`landing page is fully localized and fits in ${locale}`, async () => {
    const { context, page } = await openPage();
    try {
      // The build puts each language's landing page in a folder beside preview/.
      await expectPseudoLocalized(page, `../${locale}/`, {
        locale,
        ready: () => page.locator("main h1").waitFor(),
      });
    } finally {
      await context.close();
    }
  });
}

// A missing page in a language's folder gets that language's 404 page, which the build puts there.
for (const locale of locales) {
  test(`404 page is fully localized, fits and passes axe in ${locale}`, async () => {
    const { context, page } = await openPage();
    try {
      await expectPseudoLocalized(page, `../${locale}/404.html`, {
        locale,
        ready: () => page.locator("main h1").waitFor(),
      });
      // WCAG 2.2 Level AA, per the wintermuted accessibility standard.
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const found = violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target)}`);
      assert.deepEqual(found, [], `axe on the ${locale} 404 page`);
    } finally {
      await context.close();
    }
  });
}

// This build has more than one language, so each landing page links to the others.
test("the landing pages reach each other from the keyboard and pass the pseudo-locale and axe checks", async () => {
  const { context, page } = await openPage();
  try {
    await page.goto("../en-XA/");
    for (const language of ["en-Arab", "en", "en-XA"]) {
      const link = page.locator(`nav a[hreflang="${language}"]`);
      assert.equal(await link.count(), 1, `The page links to ${language}`);
      const focused = () => link.evaluate((element) => element === document.activeElement);
      for (let presses = 0; presses < 10 && !(await focused()); presses++)
        await page.keyboard.press("Tab");
      assert.ok(await focused(), `Tab reaches the link to ${language}`);
      await Promise.all([
        page.waitForURL(await link.evaluate((element) => element.href)),
        page.keyboard.press("Enter"),
      ]);
      await page.locator(`html[lang="${language}"] main h1`).waitFor();
      if (language !== "en")
        assert.deepEqual(await findPseudoLocaleProblems(page, { locale: language }), []);
      // WCAG 2.2 Level AA, per the wintermuted accessibility standard.
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const found = violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target)}`);
      assert.deepEqual(found, [], `axe on the ${language} landing page`);
    }
  } finally {
    await context.close();
  }
});
