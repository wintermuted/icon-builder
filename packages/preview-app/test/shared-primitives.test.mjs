import assert from "node:assert/strict";
import { after, before, beforeEach, afterEach, test } from "node:test";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";

let server, browser, context, page, errors;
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
  context = await browser.newContext({ viewport: { width: 1440, height: 1024 } });
  page = await context.newPage();
  page.setDefaultTimeout(10000);
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) errors.push(message.text());
  });
  await page.route("**/assets/svg/fixture.svg", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace('<rect id="first"', '<rect id="first" opacity="0.5"'),
    });
  });
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({
      body: "window.mermaid = { initialize() {}, async render() { return { svg: '<svg></svg>' }; } };",
      contentType: "text/javascript",
    }),
  );
  await page.goto(`${server.url}/preview/index.html#asset/fixture`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("button", { name: "Edit source size", exact: true }).waitFor();
});
afterEach(async () => {
  await context?.close();
  assert.deepEqual(errors, [], "No runtime errors or React lifecycle warnings");
});

test("icon adapters retain caller-owned ViewBox and palette borders and surfaces", async () => {
  for (const selector of ["#asset-viewbox-edit", "#asset-custom-color-add"]) {
    const button = page.locator(selector);
    const styles = await button.evaluate((node) => {
      const style = getComputedStyle(node);
      const probe = document.createElement("span");
      probe.style.backgroundColor = "var(--wm-color-surface-solid)";
      node.append(probe);
      const background = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return {
        borderStyle: style.borderTopStyle,
        borderWidth: style.borderTopWidth,
        background: style.backgroundColor,
        expectedBackground: background,
      };
    });
    assert.equal(styles.borderStyle, "solid");
    assert.equal(styles.borderWidth, "1px");
    assert.equal(styles.background, styles.expectedBackground);
  }
  const viewbox = page.locator("#asset-viewbox-edit");
  await viewbox.focus();
  await page.waitForFunction(() => {
    const button = document.querySelector("#asset-viewbox-edit");
    const probe = document.createElement("span");
    probe.style.color = "var(--wm-color-accent)";
    button.append(probe);
    const expected = getComputedStyle(probe).color;
    probe.remove();
    return getComputedStyle(button).borderTopColor === expected;
  });
});

test("portal steppers preserve fractional edits, focus, selection, and theme updates", async () => {
  await page.getByLabel("Edit element 1", { exact: true }).click();
  const x = page.getByRole("spinbutton", { name: "Element 1 x", exact: true });
  await x.fill("20.25");
  assert.equal(await page.locator("#asset-primary-svg #first").getAttribute("x"), "20.25");
  await page.getByRole("button", { name: "Increase Element 1 x", exact: true }).click();
  assert.equal(await x.inputValue(), "21.25");
  assert.equal(await page.locator("#asset-primary-svg #first").getAttribute("x"), "21.25");
  await page.locator("#theme-toggle").click();
  await page.getByRole("button", { name: "Decrease Element 1 x", exact: true }).click();
  assert.equal(await x.inputValue(), "20.25");
  assert.equal(await page.locator("#asset-primary-svg #first").getAttribute("x"), "20.25");
  await x.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator("#asset-primary-svg #first").getAttribute("transform"), null);
  const opacity = page.getByRole("spinbutton", { name: "Element 1 opacity", exact: true });
  await opacity.fill("0.25");
  await page.getByRole("button", { name: "Increase Element 1 opacity", exact: true }).click();
  assert.equal(await opacity.inputValue(), "0.26");
  assert.equal(await page.locator("#asset-primary-svg #first").getAttribute("opacity"), "0.26");
  await page.getByLabel("Close element editor", { exact: true }).click();
  await page.getByRole("button", { name: /^Edit element 1 opacity:/ }).click();
  assert.equal(await opacity.inputValue(), "0.26");
});

/** Measures each visible text field's border, and its outline while focused, against what's behind it. */
const measureFields = (page) =>
  page.evaluate(() => {
    const rgba = (value) => [...value.match(/[\d.]+/g).map(Number), 1].slice(0, 4);
    const over = (top, bottom) => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3]));
    const luminance = (color) =>
      color
        .slice(0, 3)
        .map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => {
      const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return Math.round(((high + 0.05) / (low + 0.05)) * 100) / 100;
    };
    const probe = document.createElement("span");
    probe.style.color = "var(--wm-color-bg)";
    document.body.append(probe);
    const base = rgba(getComputedStyle(probe).color);
    probe.remove();
    const selector =
      'input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="file"]), select, textarea';
    return [...document.querySelectorAll(selector)]
      .filter((field) => field.checkVisibility() && field.getBoundingClientRect().width > 0)
      .map((field) => {
        let around = base;
        const ancestors = [];
        for (let node = field.parentElement; node; node = node.parentElement)
          ancestors.unshift(node);
        for (const node of ancestors)
          around = over(rgba(getComputedStyle(node).backgroundColor), [...around, 1]);
        const border = ratio(
          over(rgba(getComputedStyle(field).borderTopColor), [...around, 1]),
          around,
        );
        field.focus();
        const focused = getComputedStyle(field);
        const outline =
          field.matches(":focus-visible") && focused.outlineStyle !== "none"
            ? ratio(over(rgba(focused.outlineColor), [...around, 1]), around)
            : 1;
        field.blur();
        const name = field.getAttribute("aria-label") ?? field.labels?.[0]?.textContent ?? field.id;
        return { name: name.trim(), border, outline, select: field.matches("select") };
      });
  });

test("fields have a 3:1 boundary and a 3:1 focus outline in light and dark", async () => {
  for (const theme of ["light", "dark"]) {
    await page.goto(`${server.url}/preview/index.html?theme=${theme}#asset/fixture`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByRole("button", { name: "Edit source size", exact: true }).waitFor();
    const seen = new Set();
    const check = async (state) => {
      for (const field of await measureFields(page)) {
        seen.add(field.name);
        const where = `${theme}, ${state}: ${field.name}`;
        assert.ok(field.border >= 3, `${where} has a ${field.border}:1 border`);
        // Programmatic focus shows :focus-visible on text fields, but not on a select after a click.
        if (!field.select)
          assert.ok(field.outline >= 3, `${where} has a ${field.outline}:1 outline`);
      }
    };
    await check("the page");
    await page.locator("#asset-viewbox-edit").click();
    await check("ViewBox editor");
    await page.locator("#asset-viewbox-cancel").click();
    await page
      .getByRole("button", { name: "Edit accessible title and description", exact: true })
      .click();
    await check("title editor");
    await page
      .locator("[data-accessibility-editor] form")
      .getByRole("button", { name: "Cancel" })
      .click();
    await page.getByLabel("Edit element 1", { exact: true }).click();
    await check("element editor");
    await page.getByLabel("Close element editor", { exact: true }).click();
    await page.getByRole("button", { name: /^Edit element 1 opacity:/ }).click();
    await check("opacity editor");
    await page.keyboard.press("Escape");
    await page.getByLabel("Select element 1 for combining", { exact: true }).check();
    await page.getByLabel("Select element 2 for combining", { exact: true }).check();
    await page.getByRole("button", { name: "Combine elements", exact: true }).click();
    await page.getByLabel("Group name", { exact: true }).waitFor();
    await check("a group");
    const expected = ["Canvas preview size", "ViewBox X", "Accessible description", "Element 1 x"];
    for (const name of [...expected, "Group opacity", "Group name"])
      assert.ok(seen.has(name), `${theme}: measured ${name} (saw ${[...seen].join(", ")})`);
  }
});

test("editable diagnostic summaries apply and cancel without replacing native form hooks", async () => {
  const initialWidth = await page.locator("#asset-primary-svg svg").getAttribute("width");
  await page.getByRole("button", { name: "Edit source size", exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Source width", exact: true });
  assert.equal(await width.evaluate((element) => element === document.activeElement), true);
  await width.fill("300");
  const form = page.locator("[data-source-size-editor] form");
  await form.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(await page.locator("#asset-primary-svg svg").getAttribute("width"), initialWidth);
  await page.getByRole("button", { name: "Edit source size", exact: true }).click();
  await width.fill("300");
  await form.getByRole("button", { name: "Apply", exact: true }).click();
  assert.equal(await page.locator("#asset-primary-svg svg").getAttribute("width"), "300");
  await page
    .getByRole("button", { name: "Edit accessible title and description", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Accessible title", exact: true }).fill("Updated title");
  await page
    .getByRole("textbox", { name: "Accessible description", exact: true })
    .fill("Editable rectangles");
  const accessibility = page.locator("[data-accessibility-editor] form");
  await accessibility.getByRole("button", { name: "Apply", exact: true }).click();
  assert.equal(await page.locator("#asset-primary-svg svg title").textContent(), "Updated title");
  assert.equal(
    await page.locator("#asset-primary-svg svg desc").textContent(),
    "Editable rectangles",
  );
  await page.locator("#theme-toggle").click();
  assert.equal(
    await page.locator(".asset-accessibility-summary code").first().textContent(),
    "300 × 240",
  );
  assert.equal(
    await page.locator(".asset-accessibility-summary code").last().textContent(),
    "Updated title",
  );
  assert.equal(await page.locator("#asset-detail-diagnostics > dl > dt").count(), 9);
});

// WCAG 2.4.11 Focus Not Obscured (Minimum): an open editor mustn't hide a control Tab reaches.
test("Diagnostics editors leave every Tab stop uncovered, and Escape returns to the pencil", async () => {
  const hiddenByEditor = () =>
    page.evaluate(() => {
      const focused = document.activeElement;
      const box = focused.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      const editor = hit?.closest(".asset-viewbox-editor, .asset-accessibility-editor");
      return Boolean(editor && !editor.contains(focused));
    });
  for (const [name, role, field] of [
    ["Edit ViewBox", "spinbutton", "ViewBox X"],
    ["Edit source size", "spinbutton", "Source width"],
    ["Edit accessible title and description", "textbox", "Accessible title"],
  ]) {
    const pencil = page.getByRole("button", { name, exact: true });
    const first = page.getByRole(role, { name: field, exact: true });
    const isFocused = (locator) => locator.evaluate((node) => node === document.activeElement);
    await pencil.focus();
    await page.keyboard.press("Enter");
    assert.equal(await isFocused(first), true, `${name} moves focus to ${field}`);
    for (let stop = 1; stop <= 8; stop += 1) {
      await page.keyboard.press("Tab");
      assert.equal(await hiddenByEditor(), false, `${name}: Tab stop ${stop} is under the editor`);
    }
    await first.focus();
    await page.keyboard.press("Escape");
    assert.equal(await first.isVisible(), false, `Escape closes ${name}`);
    assert.equal(await isFocused(pencil), true, `Escape returns focus to ${name}`);
  }
});

test("refreshes and cached return navigation leave a single active presentation", async () => {
  await page.getByLabel("Move element 1 up", { exact: true }).click();
  await page.waitForFunction(
    () => document.querySelectorAll("#asset-primary-svg rect")[1]?.id === "first",
  );
  for (const id of ["other", "fixture", "other", "fixture"]) {
    await page.evaluate((id) => {
      window.location.hash = `asset/${id}`;
    }, id);
    await page.locator(`#asset-primary-svg svg[data-fixture="${id}"]`).waitFor();
    await page.getByRole("button", { name: "Edit source size", exact: true }).waitFor();
    assert.equal(await page.locator(".asset-accessibility-summary").count(), 2);
    assert.equal(await page.locator("#asset-detail-diagnostics > dl").count(), 1);
  }
  await page.getByLabel("Edit element 1", { exact: true }).click();
  const x = page.getByRole("spinbutton", { name: "Element 1 x", exact: true });
  const previous = Number(await x.inputValue());
  await page.getByRole("button", { name: "Increase Element 1 x", exact: true }).click();
  assert.equal(Number(await x.inputValue()), previous + 1);
  await page.getByLabel("Close element editor", { exact: true }).click();
  await page.getByLabel("Select element 1 for combining", { exact: true }).check();
  await page.getByLabel("Select element 2 for combining", { exact: true }).check();
  await page.getByRole("button", { name: "Combine elements", exact: true }).click();
  await page.getByLabel("Group name", { exact: true }).waitFor();
  assert.equal(await page.locator("#asset-detail-diagnostics > dl").count(), 1);
  assert.equal(await page.locator(".asset-accessibility-summary").count(), 2);
});

test("anchored range controls preserve opacity synchronization and native dismissal", async () => {
  const trigger = page.getByRole("button", { name: /^Edit element 1 opacity:/ });
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Edit element 1 opacity", exact: true });
  const number = panel.getByRole("spinbutton");
  const slider = panel.getByRole("slider");
  await number.fill("0.29");
  await panel.getByRole("button", { name: "Increase opacity", exact: true }).click();
  assert.equal(await number.inputValue(), "0.3");
  assert.equal(await slider.inputValue(), "0.3");
  assert.equal(await trigger.getAttribute("aria-label"), "Edit element 1 opacity: 0.3");
  assert.equal(await page.locator("#asset-primary-svg #first").getAttribute("opacity"), "0.3");
  await slider.focus();
  await slider.press("End");
  assert.equal(await number.inputValue(), "1");
  await panel.getByRole("button", { name: "Increase opacity", exact: true }).click();
  assert.equal(await number.inputValue(), "1");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () =>
      document
        .querySelector('.asset-layer-opacity-value[aria-label^="Edit element 1 opacity:"]')
        ?.getAttribute("aria-expanded") === "false",
  );
  assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  await page.locator("#theme-toggle").click();
  await trigger.click();
  assert.equal(await number.inputValue(), "1");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => {
    const panel = document.querySelector(".wm-anchored-popover:popover-open");
    if (!panel) return false;
    const box = panel.getBoundingClientRect();
    return (
      box.x >= 7.5 &&
      box.y >= 7.5 &&
      box.right <= innerWidth - 7.5 &&
      box.bottom <= innerHeight - 7.5
    );
  });
  await page.evaluate(() => {
    location.hash = "asset/other";
  });
  await page.locator("#asset-primary-svg svg[data-fixture=other]").waitFor();
  assert.equal(await page.locator(".wm-anchored-popover:popover-open").count(), 0);
});

test("split-button shape choices retain root and group creation payloads", async () => {
  const chooseCircle = async () => {
    await page.getByLabel("Change element shape", { exact: true }).click();
    await page.getByRole("button", { name: "Circle", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector(".asset-layer-add-button")?.dataset.shape === "circle",
    );
  };
  await chooseCircle();
  assert.equal(await page.locator(".asset-layer-shape-menu").getAttribute("open"), null);
  assert.equal(await page.locator(".asset-layer-shape-option[data-shape=circle]").count(), 1);
  await page.getByRole("button", { name: "Add element", exact: true }).click();
  await page.locator("#asset-primary-svg svg > circle").waitFor();
  await page.getByLabel("Select element 1 for combining", { exact: true }).check();
  await page.getByLabel("Select element 2 for combining", { exact: true }).check();
  await page.getByRole("button", { name: "Combine elements", exact: true }).click();
  await page.getByLabel("Group name", { exact: true }).waitFor();
  await chooseCircle();
  await page.getByRole("button", { name: "Add element to this group", exact: true }).click();
  await page.locator("#asset-primary-svg svg g circle").waitFor();
  const count = server.requests.length;
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/~asset")),
    page.locator("#asset-save-button").click(),
  ]);
  const saved = server.requests.slice(count).find((request) => request.path === "/~asset");
  assert.match(saved.payload.svg, /<g[\s\S]*<circle/);
});

test("selectable rows retain direct list semantics, reorder boundaries, and drag/drop", async () => {
  assert.equal(await page.locator("#asset-detail-layers > li.wm-selectable-list-item").count(), 3);
  assert.equal(await page.getByLabel("Move element 1 down", { exact: true }).isDisabled(), true);
  assert.equal(await page.getByLabel("Move element 3 up", { exact: true }).isDisabled(), true);
  const first = page.locator("li.wm-selectable-list-item").filter({
    has: page.getByRole("button", { name: "Select element 1", exact: true }),
  });
  await first.click({ position: { x: 5, y: 5 } });
  assert.equal(await first.evaluate((node) => node.classList.contains("is-selected")), true);
  const target = page.locator("li.wm-selectable-list-item").filter({
    has: page.getByRole("button", { name: "Select element 2", exact: true }),
  });
  const transfer = await page.evaluateHandle(() => new DataTransfer());
  await first.dispatchEvent("dragstart", { dataTransfer: transfer });
  await target.dispatchEvent("dragover", { dataTransfer: transfer });
  assert.equal(await target.evaluate((node) => node.classList.contains("is-drag-over")), true);
  await target.dispatchEvent("drop", { dataTransfer: transfer });
  await page.waitForFunction(
    () => document.querySelectorAll("#asset-primary-svg rect")[1]?.id === "first",
  );
  assert.equal(await page.locator("#asset-detail-layers .is-drag-over").count(), 0);
});

// WCAG 2.5.8 Target Size (Minimum) for each element row's Move up and Move down buttons.
test("an element row's Move up and Move down buttons are 24 px targets, wide and narrow", async () => {
  for (const viewport of [null, { width: 360, height: 740 }]) {
    if (viewport) await page.setViewportSize(viewport);
    const sizes = await page
      .locator("#asset-detail-layers .asset-layer-reorder")
      .first()
      .locator("button")
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const { width, height } = button.getBoundingClientRect();
          return { name: button.getAttribute("aria-label"), width, height };
        }),
      );
    assert.equal(sizes.length, 2);
    for (const { name, width, height } of sizes)
      assert.ok(width >= 24 && height >= 24, `${name} is ${width} × ${height} px`);
  }
});
