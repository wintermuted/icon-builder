import { loadAssetColors } from "../svg/analysis.js";
import i18n from "../i18n/config.js";

/**
 * Shows a swatch for each explicit color in an asset's SVG, loading the colors asynchronously.
 *
 * Shows "Loading..." until the colors load, and skips the update if `root` was detached or
 * reused for another asset in the meantime.
 *
 * @param root - The element to fill with swatches. Its contents are replaced.
 * @param asset - The asset whose source SVG is read.
 * @param onHighlight - Called when a swatch gains or loses hover or focus, with its color and
 * whether it is now highlighted. When left out, swatches are not focusable or interactive.
 */
export function renderAssetColorList(root, asset, onHighlight) {
  root.textContent = i18n.t("editor.loading");
  root.dataset.assetId = asset.id;

  loadAssetColors(asset.source)
    .then((colors) => {
      if (!root.isConnected || root.dataset.assetId !== asset.id) return;
      root.textContent = "";
      if (!colors.length) {
        root.textContent = i18n.t("editor.colors.none");
        return;
      }
      for (const color of colors) {
        const item = createColorItem(color);
        if (onHighlight) {
          let hovered = false;
          let focused = false;
          const syncHighlight = () => {
            const active = hovered || focused;
            item.classList.toggle("is-active", active);
            onHighlight(color, active);
          };
          item.tabIndex = 0;
          item.addEventListener("mouseenter", () => {
            hovered = true;
            syncHighlight();
          });
          item.addEventListener("mouseleave", () => {
            hovered = false;
            syncHighlight();
          });
          item.addEventListener("focus", () => {
            focused = true;
            syncHighlight();
          });
          item.addEventListener("blur", () => {
            focused = false;
            syncHighlight();
          });
        }
        root.appendChild(item);
      }
    })
    .catch(() => {
      if (root.isConnected && root.dataset.assetId === asset.id)
        root.textContent = i18n.t("editor.colors.unavailable");
    });
}

/**
 * Shows a swatch for each color in a list, replacing the contents of `root`.
 *
 * @param root - The element to fill with swatches.
 * @param colors - The CSS colors to show, in order.
 * @param emptyMessage - The text shown when `colors` is empty. When left out, `root` stays empty.
 */
export function renderStaticAssetColorList(root, colors, emptyMessage) {
  root.textContent = "";
  if (!colors.length) {
    if (emptyMessage) root.textContent = emptyMessage;
    return;
  }
  for (const color of colors) root.appendChild(createColorItem(color));
}

/** Creates a color swatch with a tooltip, named by its color for screen readers. */
function createColorItem(color: string) {
  const item = document.createElement("span");
  item.className = "asset-color";
  item.dataset.tooltip = color;
  const swatch = document.createElement("span");
  swatch.className = "asset-color-swatch";
  swatch.style.backgroundColor = color;
  swatch.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.className = "wm-sr-only";
  name.translate = false;
  name.textContent = color;
  item.append(swatch, name);
  return item;
}
