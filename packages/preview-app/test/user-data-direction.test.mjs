import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { findPseudoLocaleProblems } from "./pseudo-locale-page.ts";
import { startPreviewTestServer } from "./preview-test-server.mjs";
import {
  collection,
  findReorderedFieldValues,
  project,
  serveValuesThatMove,
  tag,
  withValuesThatMove,
} from "./values-that-move.mjs";

// In en-Arab, each field that edits user data, code or a number has to show what's typed in it as
// written: a name that starts and ends with punctuation, an SVG ID with a digit after a hyphen, or a
// negative number moves in right to left unless the field takes the value's direction. While it's
// empty, a name or code field follows the page, so its caret and placeholder start on the right.
const name = "#4 Typed name!";
const id = "group-2";
const projectPath = "#project/Fixture%20Project";

let server;
let browser;
before(async () => {
  server = await startPreviewTestServer({ bundle: true, bundleDir: "dist/preview-app-e2e" });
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

/**
 * Opens a preview path in en-Arab, after `setup` has prepared the page. By default, `setup` serves
 * the fixture's values that move.
 */
async function openArab(path, ready, setup = serveValuesThatMove) {
  const context = await browser.newContext({
    baseURL: `${server.url}/preview/`,
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await setup(page);
  await page.goto(`./?lng=en-Arab${withValuesThatMove(path)}`);
  await page.locator(ready).first().waitFor();
  return { context, page };
}

/**
 * Returns what's wrong with a field in en-Arab: whether it doesn't follow the page while empty, or
 * doesn't show `value` as written. The field is left empty, so the next field's value is the only
 * one typed.
 */
async function fieldProblems(page, field, value, label) {
  const direction = () => field.evaluate((element) => getComputedStyle(element).direction);
  const problems = [];
  await field.fill("");
  if ((await direction()) !== "rtl") problems.push(`${label}: empty, it doesn't follow the page`);
  await field.fill(value);
  if ((await direction()) !== "ltr") problems.push(`${label}: ${value} doesn't read left to right`);
  for (const found of await findReorderedFieldValues(page))
    if (found.in === "value" && found.value === value)
      problems.push(`${label}: ${value} is drawn as ${found.drawn}`);
  await field.fill("");
  return problems;
}

/** Opens the selected collection's details in the project's organization manager. */
async function openCollection(page) {
  await page.locator(".project-organization-manager > summary").click();
  await page.locator("#project-collection-filter").selectOption("moves");
  await page.locator(".organization-collection-editor > summary").click();
}

/** Serves the fixture with its triangle in a group, so the layers list shows the group's fields. */
function serveGroup(page) {
  return page.route("**/assets/svg/fixture.svg", async (route) => {
    const response = await route.fetch();
    const svg = (await response.text()).replace(/<polygon[^>]*\/>/, `<g id="${id}">$&</g>`);
    await route.fulfill({ response, body: svg });
  });
}

/**
 * Returns the visible number fields, not checked before, that don't show a negative number as
 * written in en-Arab. Each field shows a number of its own, -31, -32 and so on, set without an
 * input event so the app doesn't apply it, and gets its value back afterwards.
 */
async function negativeNumberProblems(page, where) {
  const fields = await page.evaluate(() =>
    [...document.querySelectorAll("input[type=number]:not([data-number-checked])")]
      .filter((field) => field.checkVisibility())
      .map((field, index) => {
        field.dataset.numberChecked = field.value;
        field.value = String(-31 - index);
        return (field.id || field.className || field.parentElement?.className || "input").trim();
      }),
  );
  const problems = fields.length ? [] : [`${where}: no number fields`];
  try {
    for (const found of await findReorderedFieldValues(page)) {
      const field = fields[-31 - Number(found.value)];
      if (found.in === "value" && field)
        problems.push(`${where}, ${field}: ${found.value} is drawn as ${found.drawn}`);
    }
  } finally {
    await page.evaluate(() => {
      for (const field of document.querySelectorAll("input[data-number-checked]"))
        if (/^-\d+$/.test(field.value)) field.value = field.dataset.numberChecked;
    });
  }
  return problems;
}

// The pseudo-locale page checks pass only if the app isolates every value. This shows they can
// fail: it unwraps each <bdi> and drops each dir="auto" that holds only the project's name, as if
// the app showed the name bare, and the en-Arab page check then reports the name drawn out of order.
test("the order check fails the project's name in en-Arab when it isn't isolated", async () => {
  const { context, page } = await openArab(projectPath, "#project-asset-grid article");
  try {
    const unisolated = await page.evaluate((name) => {
      const bare = (element) =>
        element.textContent.replace(/[\u{E007B}\u{E007D}\u2068\u2069]/gu, "").trim() === name;
      const found = [...document.body.querySelectorAll("bdi, [dir=auto]")].filter(bare);
      for (const element of found) {
        if (element.localName !== "bdi") {
          element.removeAttribute("dir");
          continue;
        }
        const span = document.createElement("span");
        for (const { name, value } of element.attributes) span.setAttribute(name, value);
        span.append(...element.childNodes);
        element.replaceWith(span);
      }
      return found.length;
    }, project);
    assert.ok(unisolated > 0, "the project page shows the project's name isolated");
    const problems = await findPseudoLocaleProblems(page, { locale: "en-Arab" });
    const moves = `moves ${JSON.stringify(project)}`;
    assert.ok(
      problems.some((problem) => problem.includes(moves)),
      problems.join("\n"),
    );
  } finally {
    await context.close();
  }
});

// The checks here pass only if each field takes its value's direction. This shows they can fail:
// with the project name field following the page, en-Arab draws the typed name out of order.
test("the field check fails a name field that follows the page in en-Arab", async () => {
  const { context, page } = await openArab(projectPath, "#project-asset-grid article");
  try {
    await page.locator("#project-rename-button").click();
    const rename = page.locator("#project-rename-input");
    await rename.fill(name);
    await rename.evaluate((field) => (field.dir = "rtl"));
    const found = await findReorderedFieldValues(page);
    assert.deepEqual(
      found.map((item) => [item.in, item.value]),
      [["value", name]],
    );
  } finally {
    await context.close();
  }
});

test("the project page's fields show names as written in en-Arab", async () => {
  const { context, page } = await openArab(projectPath, "#project-asset-grid article");
  try {
    const problems = [];
    await page.locator("#project-rename-button").click();
    const rename = page.locator("#project-rename-input");
    problems.push(...(await fieldProblems(page, rename, name, "project name")));
    await page.locator("#project-rename-cancel").click();

    await openCollection(page);
    await page.locator("#project-asset-tag-filter").selectOption(tag);
    for (const found of await findReorderedFieldValues(page))
      if (found.in === "value") problems.push(`filter: ${found.value} is drawn as ${found.drawn}`);
    // The filters show the tag and the collection too, so only the fields show what's typed next.
    await page.locator("#project-asset-tag-filter").selectOption("");
    const managed = page.locator(".organization-managers input[name=name]");
    const editor = page.locator(".organization-collection-editor");
    const fields = [
      [managed.nth(0), name, "new collection"],
      [managed.nth(1), name, "new tag"],
      [managed.nth(2), tag, "tag rename"],
      [editor.locator("input[name=name]").nth(0), name, "collection rename"],
      [editor.locator("input[name=name]").nth(1), name, "new tag for the collection"],
      [editor.locator("input[type=search]"), name, "asset search"],
      [page.locator("#project-asset-search"), name, "project search"],
    ];
    for (const [field, value, label] of fields)
      problems.push(...(await fieldProblems(page, field, value, label)));
    assert.deepEqual(problems, []);
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
  }
});

test("the organization dialogs' fields show names as written in en-Arab", async () => {
  const { context, page } = await openArab(projectPath, "#project-asset-grid article");
  try {
    const problems = [];
    await page.locator("#project-asset-grid article .asset-organization > button").first().click();
    const dialog = page.getByRole("dialog");
    const fields = dialog.locator("input:not([type=checkbox])");
    problems.push(...(await fieldProblems(page, fields.nth(0), name, "Organize: new collection")));
    problems.push(...(await fieldProblems(page, fields.nth(1), name, "Organize: new tag")));
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });

    // Dropping an asset on New collection opens the New collection dialog.
    const source = page.locator("#project-asset-grid article .asset-preview-link").first();
    await source.hover();
    const box = await source.boundingBox();
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 16, box.y + box.height / 2, { steps: 4 });
    const target = page.locator(".project-new-collection-drop");
    await target.hover();
    await target.hover({ position: { x: 8, y: 8 } });
    await page.mouse.up();
    problems.push(...(await fieldProblems(page, dialog.locator("input"), name, "New collection")));
    assert.deepEqual(problems, []);
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
  }
});

test("the New Project dialog's fields show the name and folder as written in en-Arab", async () => {
  const { context, page } = await openArab("#logos", "#new-project-btn");
  try {
    await page.locator("#new-project-btn").click();
    assert.deepEqual(
      [
        ...(await fieldProblems(page, page.locator("#np-name"), name, "name")),
        ...(await fieldProblems(page, page.locator("#np-slug"), "my-app-2", "folder")),
      ],
      [],
    );
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
  }
});

test("the asset editor's fields show the title and a group's ID as written in en-Arab", async () => {
  const { context, page } = await openArab(
    "#asset/fixture",
    ".asset-element-group-name",
    serveGroup,
  );
  try {
    await page.locator("[data-accessibility-editor] .asset-accessibility-edit").click();
    const editor = page.locator(".asset-accessibility-editor[data-accessibility-editor]");
    const group = page.locator(".asset-element-group-name");
    assert.deepEqual(
      [
        ...(await fieldProblems(page, editor.locator("input"), name, "accessible title")),
        ...(await fieldProblems(page, editor.locator("textarea"), name, "accessible description")),
        ...(await fieldProblems(page, group, id, "group ID")),
      ],
      [],
    );
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
  }
});

test("the asset editor's number fields show negative numbers as written in en-Arab", async () => {
  const { context, page } = await openArab(
    "#asset/fixture",
    ".asset-element-group-opacity",
    serveGroup,
  );
  try {
    // The page has the grid spacing and the group's opacity; each editor adds its own fields.
    const problems = await negativeNumberProblems(page, "asset page");
    await page.locator("#asset-viewbox-edit").click();
    await page.locator("#asset-viewbox-x").waitFor();
    problems.push(...(await negativeNumberProblems(page, "viewBox editor")));
    await page.locator("#asset-viewbox-cancel").click();
    await page.locator("[data-source-size-summary] .asset-accessibility-edit").click();
    await page.locator("[data-source-size-editor] input").first().waitFor();
    problems.push(...(await negativeNumberProblems(page, "source size editor")));
    await page.keyboard.press("Escape");
    await page.locator(".asset-layer-opacity-value").first().click();
    await page.locator(".asset-layer-opacity-editor:popover-open input[type=number]").waitFor();
    problems.push(...(await negativeNumberProblems(page, "opacity editor")));
    await page.keyboard.press("Escape");
    await page.locator("#asset-detail-layers .asset-layer-edit-button").first().click();
    const panel = page.locator("#asset-layer-editor-panel");
    await panel.waitFor();
    problems.push(...(await negativeNumberProblems(page, "element editor")));

    // A rotation typed into the element editor, as a person would.
    const rotation = panel.locator(
      ".asset-layer-attributes:not(.asset-layer-dimensions-list) input[type=number]",
    );
    await rotation.last().fill("-30");
    for (const found of await findReorderedFieldValues(page))
      if (found.in === "value" && found.value === "-30")
        problems.push(`rotation: -30 is drawn as ${found.drawn}`);
    assert.deepEqual(problems, []);
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
  }
});

test("the delete confirmations isolate the name in en-Arab", async () => {
  const { context, page } = await openArab(projectPath, "#project-asset-grid article");
  try {
    const messages = [];
    page.on("dialog", (dialog) => {
      messages.push(dialog.message());
      void dialog.dismiss();
    });
    await openCollection(page);
    await page.locator(".organization-tag-manager form button[type=button]").first().click();
    await page.locator(".organization-collection-editor form button[type=button]").first().click();
    assert.equal(messages.length, 2);
    assert.ok(messages[0].includes(`\u2068${tag}\u2069`), JSON.stringify(messages[0]));
    assert.ok(messages[1].includes(`\u2068${collection}\u2069`), JSON.stringify(messages[1]));
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
  }
});
