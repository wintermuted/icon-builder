import assert from "node:assert/strict";

/**
 * Counts the pixels in and around `target` whose color changes by at least 3:1 when it gets
 * keyboard focus, compared with no element focused. Focus arrives with Shift+Tab from `next`, the
 * element after it in the Tab order, so the browser shows its keyboard focus style.
 */
export async function focusChange(page, target, next) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  const clip = { x: box.x - 10, y: box.y - 10, width: box.width + 20, height: box.height + 20 };
  await page.evaluate(() => document.activeElement?.blur());
  const rest = await page.screenshot({ clip });
  await next.focus();
  await page.keyboard.press("Shift+Tab");
  assert.equal(await target.evaluate((element) => element.matches(":focus-visible")), true);
  const focused = await page.screenshot({ clip });
  return page.evaluate(
    async ([a, b]) => {
      const pixels = async (base64) => {
        const response = await fetch(`data:image/png;base64,${base64}`);
        const image = await createImageBitmap(await response.blob());
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height).data;
      };
      const weights = [0.2126, 0.7152, 0.0722];
      const luminance = (data, i) =>
        weights.reduce((sum, weight, channel) => {
          const value = data[i + channel] / 255;
          return (
            sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
          );
        }, 0);
      const [before, after] = await Promise.all([pixels(a), pixels(b)]);
      let changed = 0;
      for (let i = 0; i < before.length; i += 4) {
        const [lighter, darker] = [luminance(before, i), luminance(after, i)].sort((x, y) => y - x);
        if ((lighter + 0.05) / (darker + 0.05) >= 3) changed++;
      }
      return changed;
    },
    [rest.toString("base64"), focused.toString("base64")],
  );
}
