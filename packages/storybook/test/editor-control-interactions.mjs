import assert from "node:assert/strict";

export async function verifyEditorControlInteractions(page, base) {
  const open = async (id, lng) => {
    await page.goto(`${base}iframe.html?id=${id}&viewMode=story${lng ? `&lng=${lng}` : ""}`);
    await page.locator("#storybook-root > *").first().waitFor();
  };
  const numericValue = (label, value) =>
    page.waitForFunction(
      ({ label, value }) =>
        document.querySelector(`input[type="number"][aria-label="${label}"]`)?.value === value,
      { label, value },
    );
  await open("shared-rangenumbercontrol--default");
  const number = page.getByRole("spinbutton", { name: "Opacity", exact: true });
  const range = page.getByRole("slider", { name: "Opacity", exact: true });
  await number.fill("0.29");
  await numericValue("Opacity", "0.29");
  // The number field shows a two-decimal value in full beside its spin buttons.
  await number.hover();
  const field = await number.evaluate((input) => [input.scrollWidth, input.clientWidth]);
  assert.ok(field[0] <= field[1], `The number field shows ${field[0]}px of text in ${field[1]}px`);
  await page.getByRole("button", { name: "Increase Opacity", exact: true }).click();
  await numericValue("Opacity", "0.3");
  assert.equal(await range.inputValue(), "0.3");
  await range.focus();
  await range.press("End");
  await numericValue("Opacity", "1");
  await page.getByRole("button", { name: "Increase Opacity", exact: true }).click();
  assert.equal(await number.inputValue(), "1");
  await range.press("Home");
  await numericValue("Opacity", "0");
  await page.getByRole("button", { name: "Decrease Opacity", exact: true }).click();
  assert.equal(await number.inputValue(), "0");
  await open("shared-rangenumbercontrol--disabled");
  assert.equal(await page.getByRole("spinbutton").isDisabled(), true);
  assert.equal(await page.getByRole("slider").isDisabled(), true);

  await open("shared-reordercontrols--interactive");
  assert.equal(await page.getByRole("button", { name: "Move Alpha up" }).isDisabled(), true);
  await page.getByRole("button", { name: "Move Beta up" }).click();
  assert.match(await page.locator("#storybook-root ol li").first().textContent(), /Beta/);
  await page.getByRole("button", { name: "Move Beta down" }).click();
  assert.match(await page.locator("#storybook-root ol li").first().textContent(), /Alpha/);
  assert.equal(await page.getByRole("button", { name: "Move Gamma down" }).isDisabled(), true);

  await open("shared-selectablelistitem--interactive");
  const circle = page.getByRole("button", { name: "Circle", exact: true });
  await circle.click();
  assert.equal(await circle.getAttribute("aria-pressed"), "true");
  const item = page.locator("li").filter({ has: circle });
  assert.equal(await item.evaluate((node) => node.classList.contains("is-selected")), true);
  await page.getByRole("checkbox", { name: "Mark Circle" }).check();
  assert.equal(await item.evaluate((node) => node.classList.contains("is-multi-selected")), true);
  await circle.focus();
  await circle.press("Space");
  assert.equal(await circle.getAttribute("aria-pressed"), "true");

  for (const id of ["default", "viewport-edge", "long-content"]) {
    await open(`shared-anchoredpopover--${id}`);
    const trigger = page.getByRole("button", { name: "Open controls", exact: true });
    await trigger.click();
    const panel = page.getByRole("dialog", { name: "Preview controls", exact: true });
    await panel.waitFor();
    await page.waitForFunction(() => {
      const panel = document.querySelector(".wm-anchored-popover");
      if (!panel?.matches(":popover-open")) return false;
      const box = panel.getBoundingClientRect();
      return (
        box.x >= 7.5 &&
        box.y >= 7.5 &&
        box.right <= window.innerWidth - 7.5 &&
        box.bottom <= window.innerHeight - 7.5
      );
    });
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    if (id === "long-content")
      assert.equal(await panel.evaluate((node) => node.scrollHeight > node.clientHeight), true);
    await page.locator("body").press("Escape");
    await page.waitForFunction(
      () =>
        !document.querySelector(".wm-anchored-popover")?.matches(":popover-open") &&
        document.querySelector("button[popovertarget]")?.getAttribute("aria-expanded") === "false",
    );
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  }

  const openPopover = async (lng) => {
    await open("shared-anchoredpopover--default", lng);
    await page.locator("button[popovertarget]").click();
    await page.locator(".wm-anchored-popover:popover-open").waitFor();
    await page.waitForFunction(() => document.querySelector(".wm-anchored-popover").style.left);
  };
  // The popover lines up with its button's start edge: its left edge in left-to-right text and its
  // right edge in right-to-left text.
  for (const [lng, edge] of [
    ["en", "left"],
    ["en-Arab", "right"],
  ]) {
    await openPopover(lng);
    const gap = await page.evaluate(
      (edge) =>
        document.querySelector(".wm-anchored-popover").getBoundingClientRect()[edge] -
        document.querySelector("button[popovertarget]").getBoundingClientRect()[edge],
      edge,
    );
    assert.ok(
      Math.abs(gap) <= 1,
      `The popover's ${edge} edge is ${gap}px from its button's in ${lng}`,
    );
  }
  // In a 320px window the opacity control fits inside its popover's padding, in a longer language too.
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lng of ["en", "en-XA", "en-Arab"]) {
    await openPopover(lng);
    const overflow = await page.evaluate(() => {
      const panel = document.querySelector(".wm-anchored-popover");
      const style = getComputedStyle(panel);
      const box = panel.getBoundingClientRect();
      const start = box.left + panel.clientLeft + parseFloat(style.paddingInlineStart);
      const end = box.right - panel.clientLeft - parseFloat(style.paddingInlineEnd);
      return [panel, ...panel.querySelectorAll("button, input")]
        .filter((node) => {
          const { left, right } = node.getBoundingClientRect();
          return node === panel
            ? panel.scrollWidth > panel.clientWidth
            : left < start - 0.5 || right > end + 0.5;
        })
        .map((node) => node.getAttribute("aria-label") ?? "the popover scrolls sideways");
    });
    assert.deepEqual(overflow, [], `The opacity control fits its popover at 320px in ${lng}`);
    for (const story of ["default", "disabled"]) {
      await open(`shared-rangenumbercontrol--${story}`, lng);
      const width = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(
        width[0] <= width[1],
        `The ${story} range control scrolls sideways at 320px in ${lng}`,
      );
    }
  }
  await page.setViewportSize(viewport);

  await open("shared-splitbutton--default");
  const menu = page.getByLabel("Choose shape", { exact: true });
  await menu.click();
  await page.getByRole("button", { name: "Circle", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelector(".wm-split-button > button")?.getAttribute("data-value") === "circle",
  );
  assert.equal(await page.locator("details").getAttribute("open"), null);
  await page.getByRole("button", { name: "Add element", exact: true }).click();
  assert.equal(await page.getByRole("status").textContent(), "Added circle");
  await menu.focus();
  await menu.press("ArrowDown");
  assert.equal(
    await page
      .getByRole("button", { name: "Rectangle", exact: true })
      .evaluate((node) => node === document.activeElement),
    true,
  );
  await page.getByRole("button", { name: "Rectangle", exact: true }).press("End");
  await page.getByRole("button", { name: "Path", exact: true }).press("Enter");
  await page.waitForFunction(
    () =>
      document.querySelector(".wm-split-button > button")?.getAttribute("data-value") === "path",
  );
  await menu.click();
  await menu.press("Escape");
  assert.equal(await page.locator("details").getAttribute("open"), null);
  await menu.click();
  // Click the status line's full-width paragraph, outside the open menu.
  await page
    .locator("p")
    .filter({ has: page.getByRole("status") })
    .click();
  assert.equal(await page.locator("details").getAttribute("open"), null);

  for (const id of ["disabled", "empty"]) {
    await open(`shared-splitbutton--${id}`);
    assert.equal(
      await page.getByRole("button", { name: "Add element", exact: true }).isDisabled(),
      true,
    );
    assert.equal(
      await page.getByLabel("Choose shape", { exact: true }).getAttribute("aria-disabled"),
      "true",
    );
    await page.getByLabel("Choose shape", { exact: true }).press("Enter");
    assert.equal(await page.locator("details").getAttribute("open"), null);
  }

  await open("shared-splitbutton--changing-options");
  await page.getByLabel("Choose shape", { exact: true }).click();
  await page.getByRole("button", { name: "Circle", exact: true }).click();
  await page.getByRole("button", { name: "Remove Circle", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelector(".wm-split-button > button")?.getAttribute("data-value") === "rect",
  );
  assert.equal(await page.getByRole("status").textContent(), "Choose a shape, then add it.");
  await page.getByRole("button", { name: "Add element", exact: true }).click();
  assert.equal(await page.getByRole("status").textContent(), "Added rect");
  await page.getByRole("button", { name: "Clear options", exact: true }).click();
  assert.equal(
    await page.getByRole("button", { name: "Add element", exact: true }).isDisabled(),
    true,
  );
  assert.equal(
    await page.getByLabel("Choose shape", { exact: true }).getAttribute("aria-disabled"),
    "true",
  );
  await page.getByRole("button", { name: "Restore options", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelector(".wm-split-button > button")?.getAttribute("data-value") === "rect",
  );
  await page.getByLabel("Choose shape", { exact: true }).click();
  await page.getByRole("button", { name: "Circle", exact: true }).click();
  await page.getByRole("button", { name: "Clear options", exact: true }).click();
  await page.getByRole("button", { name: "Restore options", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelector(".wm-split-button > button")?.getAttribute("data-value") === "rect",
  );
}
