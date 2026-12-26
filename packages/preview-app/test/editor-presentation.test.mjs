import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";

let server, browser, page;
before(async () => {
  // Source-unit coverage complements the production-bundle editor regressions.
  server = await startPreviewTestServer();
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
  page = await browser.newPage();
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
afterEach(async () => page?.close());

async function exerciseRoot(scenario) {
  return page.evaluate(async (scenario) => {
    const resources = performance.getEntriesByType("resource").map((entry) => entry.name);
    const load = (pattern) => {
      const url = resources.find((url) => pattern.test(new URL(url).pathname));
      if (!url) throw new Error(`Missing loaded React module: ${pattern}`);
      return import(url);
    };
    const [reactModule, clientModule, domModule] = await Promise.all([
      load(/\/react\.js$/),
      load(/\/react[-_]dom[-_]client\.js$/),
      load(/\/react[-_]dom\.js$/),
    ]);
    const { createElement, createRef, Profiler } = reactModule.default;
    const { createRoot } = clientModule.default;
    const { flushSync } = domModule.default;
    const container = document.createElement("div");
    const host = document.createElement("div");
    document.body.append(container, host);
    const failures = [];
    const root = createRoot(container, {
      onUncaughtError: (error) =>
        failures.push({
          message: error.message,
          rangeError: error instanceof RangeError,
        }),
    });
    try {
      if (scenario === "refs") {
        const [{ NumberStepper }, { RangeNumberControl }, { AnchoredPopover }] = await Promise.all([
          import("/packages/ui-components/src/number-stepper.tsx"),
          import("/packages/ui-components/src/range-number-control.tsx"),
          import("/packages/ui-components/src/anchored-popover.tsx"),
        ]);
        const numberRef = createRef();
        const sliderRef = createRef();
        const anchorRef = createRef();
        const firstAnchor = document.createElement("button");
        const nextAnchor = document.createElement("button");
        host.append(firstAnchor, nextAnchor);
        anchorRef.current = firstAnchor;
        let stepperNode = null;
        let replacementNode = null;
        let cleanups = 0;
        const stepperRef = (node) => {
          stepperNode = node;
          return () => {
            stepperNode = null;
            cleanups++;
          };
        };
        const replacementRef = (node) => {
          replacementNode = node;
        };
        const render = (ref) =>
          createElement(
            "div",
            null,
            createElement(NumberStepper, {
              label: "Ref stepper",
              defaultValue: 1,
              inputProps: { ref },
            }),
            createElement(RangeNumberControl, {
              label: "Ref range",
              defaultValue: 25,
              inputProps: { ref: numberRef },
              sliderProps: { ref: sliderRef },
            }),
            createElement(AnchoredPopover, { anchorRef }),
          );
        flushSync(() => root.render(render(stepperRef)));
        const input = container.querySelector(".wm-number-stepper-input");
        const mounted =
          stepperNode === input &&
          numberRef.current === container.querySelector(".wm-range-number-input") &&
          sliderRef.current === container.querySelector(".wm-range-number-slider");
        container.querySelector(".wm-number-stepper button").click();
        container.querySelector(".wm-range-number-control button:last-child").click();
        const values = [input.value, numberRef.current.value, sliderRef.current.value];
        flushSync(() => root.render(render(replacementRef)));
        const replaced = cleanups === 1 && stepperNode === null && replacementNode === input;
        firstAnchor.setAttribute("aria-expanded", "true");
        nextAnchor.setAttribute("aria-expanded", "true");
        anchorRef.current = nextAnchor;
        flushSync(() => root.render(null));
        return {
          mounted,
          values,
          replaced,
          cleared:
            replacementNode === null && numberRef.current === null && sliderRef.current === null,
          anchors: [
            firstAnchor.getAttribute("aria-expanded"),
            nextAnchor.getAttribute("aria-expanded"),
          ],
          failures,
        };
      }
      if (scenario === "controlled") {
        const { SplitButton } = await import("/packages/ui-components/src/split-button.tsx");
        const props = { value: "circle", actionLabel: "Add", menuLabel: "Choose" };
        flushSync(() =>
          root.render(
            createElement(SplitButton, {
              ...props,
              options: [{ value: "circle", label: "Circle" }],
            }),
          ),
        );
        flushSync(() => root.render(createElement(SplitButton, { ...props, options: [] })));
        return failures;
      }
      const { EditorPresentation, EditorPortals } =
        await import("/packages/preview-app/src/editor/presentation.tsx");
      const presentation = new EditorPresentation();
      let commits = 0;
      flushSync(() =>
        root.render(
          createElement(
            Profiler,
            {
              id: "portals",
              onRender: () => commits++,
            },
            createElement(EditorPortals, { presentation }),
          ),
        ),
      );
      const results = [];
      for (const count of [64, 256]) {
        presentation.clear();
        commits = 0;
        let notifications = 0;
        let initialized = 0;
        const unsubscribe = presentation.subscribe(() => notifications++);
        presentation.batch(() => {
          for (let index = 0; index < count; index++) {
            presentation.mount(host, createElement("button", { key: index }, String(index)));
            presentation.afterMount(() => {
              if (host.children.length !== count)
                throw new Error("Controller initialized before the complete batch mounted.");
              initialized++;
            });
          }
        });
        results.push({ count, commits, notifications, initialized, mounted: host.children.length });
        unsubscribe();
      }
      presentation.clear();
      let rolledBackInitializer = false;
      try {
        presentation.batch(() => {
          presentation.mount(host, "Discarded");
          presentation.afterMount(() => {
            rolledBackInitializer = true;
          });
          throw new Error("Registration failed");
        });
      } catch (error) {
        if (error.message !== "Registration failed") throw error;
      }
      const rolledBack = presentation.getSnapshot().length === 0 && !rolledBackInitializer;
      presentation.dispose();
      return { results, rolledBack, failures };
    } finally {
      flushSync(() => root.unmount());
      container.remove();
      host.remove();
    }
  }, scenario);
}

test("portal registration takes one React commit per batch and initializes complete DOM", async () => {
  const result = await exerciseRoot("batch");
  assert.deepEqual(
    result.results,
    [64, 256].map((count) => ({
      count,
      commits: 1,
      notifications: 1,
      initialized: count,
      mounted: count,
    })),
  );
  assert.equal(result.rolledBack, true);
  assert.deepEqual(result.failures, []);
});

test("an invalid explicit controlled SplitButton value remains an error", async () => {
  assert.deepEqual(await exerciseRoot("controlled"), [
    {
      message: "Unknown SplitButton option: circle",
      rangeError: true,
    },
  ]);
});

test("numeric refs preserve DOM handles and cleanup resets the original popover anchor", async () => {
  assert.deepEqual(await exerciseRoot("refs"), {
    mounted: true,
    values: ["2", "26", "26"],
    replaced: true,
    cleared: true,
    anchors: ["false", "true"],
    failures: [],
  });
});

test("a hex code in a message keeps its # first in right to left without pseudo-locale isolates", async () => {
  await page.evaluate(() => (window.location.hash = "project/Fixture%20Project"));
  await page.locator('.source-material-swatch[data-color="#A1B2C3"]').waitFor();
  // A real right-to-left catalog has no isolates around its values, so this strips en-Arab's.
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .find((name) => new URL(name).pathname.endsWith("/i18n/config.ts"));
    const { default: i18n } = await import(url);
    const strip = (value) =>
      typeof value === "string"
        ? value.replace(/[\u2068\u2069]/g, "")
        : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, strip(item)]));
    const catalog = strip(i18n.getResourceBundle("en-Arab", "translation"));
    i18n.addResourceBundle("en-Arab", "translation", catalog, true, true);
    await i18n.changeLanguage("en-Arab");
  });
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  await page.locator('.source-material-swatch[data-color="#A1B2C3"]').click();
  const color = page.locator(".app-toast [translate=no]");
  assert.equal(await color.textContent(), "#A1B2C3");
  const [hash, letter] = await color.evaluate((element) => {
    const x = (index) => {
      const range = document.createRange();
      range.setStart(element.firstChild, index);
      range.setEnd(element.firstChild, index + 1);
      return range.getBoundingClientRect().left;
    };
    return [x(0), x(1)];
  });
  assert.ok(hash < letter, `The # is at ${hash}, right of the A at ${letter}`);
});

test("SVG IDs and values read left to right in a right-to-left language", async () => {
  await page.goto(`${server.url}/preview/index.html?lng=en-Arab#asset/fixture`, {
    waitUntil: "domcontentloaded",
  });
  const id = page.locator(".asset-layer-identity code", { hasText: "#triangle" });
  const viewBox = page.locator("#asset-viewbox-value");
  await id.waitFor();
  await page.waitForFunction(() =>
    /\d/.test(document.querySelector("#asset-viewbox-value").textContent),
  );
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  for (const [locator, text] of [
    [id, "#triangle"],
    [viewBox, "0 0 240 240"],
  ]) {
    assert.equal(await locator.textContent(), text);
    const [first, last] = await locator.evaluate((element) => {
      const x = (index) => {
        const range = document.createRange();
        range.setStart(element.firstChild, index);
        range.setEnd(element.firstChild, index + 1);
        return range.getBoundingClientRect().left;
      };
      return [x(0), x(element.firstChild.length - 1)];
    });
    assert.ok(first < last, `"${text}" starts at ${first}, right of its end at ${last}`);
  }
});

test("changing the language with the asset editor open renders it again without errors", async () => {
  const errors = [];
  let reportError;
  const errored = new Promise((resolve) => (reportError = resolve));
  const record = (text) => {
    errors.push(text);
    reportError();
  };
  page.on("console", (message) => message.type() === "error" && record(message.text()));
  page.on("pageerror", (error) => record(error.message));
  await page.getByLabel("Edit element 1", { exact: true }).click();
  await page.getByRole("spinbutton", { name: "Element 1 rotation in degrees" }).fill("30");
  const first = page.locator("#asset-primary-svg #first");
  assert.match(await first.getAttribute("transform"), /^rotate\(30 /);
  const labels = await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .find((name) => new URL(name).pathname.endsWith("/i18n/config.ts"));
    const { default: i18n } = await import(url);
    await i18n.changeLanguage("en-XA");
    return [i18n.t("editor.element.edit", { number: 1 }), i18n.t("editor.sourceSize.edit")];
  });
  // The elements and diagnostics panels load again, in en-XA, unless rendering them logs an error.
  const rendered = labels.map((label) => page.getByLabel(label, { exact: true }));
  await Promise.race([Promise.all(rendered.map((label) => label.first().waitFor())), errored]);
  assert.deepEqual(errors, []);
  assert.equal(await rendered[0].count(), 1);
  assert.match(await first.getAttribute("transform"), /^rotate\(30 /, "The unsaved edit is kept");
  // Leaving unmounts the editor's portals, which fails if they outlived their presentation.
  await page.evaluate(() => (window.location.hash = "logos"));
  await Promise.race([page.locator("#new-project-btn").waitFor(), errored]);
  assert.deepEqual(errors, []);
});

async function showLineAndGroupFixture() {
  const body = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
<rect id="first" x="20" y="20" width="50" height="50"/>
<rect id="second" x="110" y="25" width="40" height="40"/>
<g id="outer"><line id="stroke" x1="40" y1="100" x2="200" y2="140" stroke="#112233" stroke-width="12"/></g>
</svg>`;
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.route("**/assets/svg/fixture.svg", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body }),
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#asset-primary-svg #stroke").waitFor();
}

test("dragging a line endpoint in shape edit mode moves that endpoint", async () => {
  await showLineAndGroupFixture();
  const line = page.locator("#asset-primary-svg #stroke");
  await line.dblclick();
  const handle = page.locator(".asset-point-handle").nth(1);
  const start = await handle.boundingBox();
  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 40, { steps: 5 });
  await page.mouse.up();
  const attribute = (name) => line.getAttribute(name).then(Number);
  const [x1, y1, x2, y2] = await Promise.all(["x1", "y1", "x2", "y2"].map(attribute));
  assert.deepEqual([x1, y1], [40, 100], "The other endpoint stays put");
  assert.ok(Math.abs(x2 - 200) < 2, `x2 is ${x2}`);
  assert.ok(y2 > 150, `y2 is ${y2}`);
  assert.equal(await line.getAttribute("points"), null);
  const end = await handle.boundingBox();
  assert.ok(Math.abs(end.y - start.y - 40) < 2, "The handle follows the endpoint");
});

test("group opacity stays on its group when combining adds a group before it", async () => {
  await showLineAndGroupFixture();
  const opacity = page.getByLabel("Group opacity", { exact: true });
  await opacity.fill("0.5");
  await opacity.dispatchEvent("input");
  await page.getByLabel("Select element 1 for combining", { exact: true }).check();
  await page.getByLabel("Select element 2 for combining", { exact: true }).check();
  await page.getByRole("button", { name: "Combine elements", exact: true }).click();
  const groups = page.locator("#asset-primary-svg svg g");
  await groups.nth(1).waitFor();
  assert.equal(await groups.nth(0).getAttribute("opacity"), null, "The new group has no opacity");
  assert.equal(await page.locator("#asset-primary-svg #outer").getAttribute("opacity"), "0.5");
});

test("an element rotates without dragging, from its editor's field, and saves", async () => {
  await page.locator('.asset-layer-number[aria-label="Select element 1"]').click();
  await page.getByLabel("Edit element 1", { exact: true }).click();
  const name = "Element 1 rotation in degrees";
  const field = page.getByRole("spinbutton", { name, exact: true });
  assert.equal(await field.inputValue(), "0");
  await field.fill("30");
  await field.press("ArrowUp");
  await page.getByRole("button", { name: `Increase ${name}`, exact: true }).click();
  const first = page.locator("#asset-primary-svg #first");
  assert.match(await first.getAttribute("transform"), /^rotate\(32 [\d.]+ [\d.]+\)$/);
  assert.match(await page.locator("#asset-primary-tooltip").textContent(), /32°/);
  const count = server.requests.length;
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/~asset")),
    page.locator("#asset-save-button").click(),
  ]);
  const saved = server.requests.slice(count).find((item) => item.path === "/~asset");
  assert.match(saved.payload.svg, /id="first"[^>]* transform="rotate\(32 [\d.]+ [\d.]+\)"/);
  // Dragging the rotate handle keeps the field's angle current.
  const handle = await page.locator(".asset-rotate-handle").boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 60, handle.y + 40, { steps: 5 });
  await page.mouse.up();
  const angle = Number((await first.getAttribute("transform")).match(/rotate\(([-\d.]+)/)[1]);
  assert.notEqual(angle, 32);
  assert.equal(Number(await field.inputValue()), Math.round((angle % 360) * 100) / 100);
});
