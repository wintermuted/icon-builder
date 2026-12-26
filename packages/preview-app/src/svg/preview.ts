import {
  SVG_PAINT_PROPERTIES,
  normalizeSvgColor,
  loadAssetSvgData,
  formatList,
} from "./analysis.js";
import { assetViewBoxEdits, assetSourceSizeEdits } from "./editor-state.js";
import { applyAssetAccessibility, applyAssetLayerEdits } from "./apply-edits.js";
import i18n from "../i18n/config.js";
import { activeLanguage } from "../i18n/format.js";

/** Returns whether any of an element's own paint properties is a color, given as normalized hex. */
export function elementUsesSvgColor(element, color) {
  return SVG_PAINT_PROPERTIES.some(
    (property) =>
      normalizeSvgColor(
        element.getAttribute(property) || element.style?.getPropertyValue(property),
      ) === color,
  );
}

/**
 * Highlights the shape elements that use a color, directly or through an ancestor, and mutes
 * the rest. Also numbers every shape in `data-paint-layer`.
 *
 * @param root - The element containing the preview SVG.
 * @param color - The normalized hex color to highlight.
 * @param highlighted - Whether to apply the highlight. `false` clears it.
 * @returns The highlighted elements, or an empty array when clearing or without an SVG.
 */
export function setPrimarySvgColorHighlight(root, color, highlighted) {
  const svg = root.querySelector("svg");
  if (!svg) return [];
  const graphics = Array.from(
    svg.querySelectorAll("path, rect, circle, ellipse, line, polyline, polygon"),
  );
  graphics.forEach((element, index) => {
    element.dataset.paintLayer = String(index + 1);
  });

  if (!highlighted) {
    for (const element of graphics) {
      element.classList.remove("is-color-highlighted", "is-color-muted");
    }
    return [];
  }

  const selected = graphics.filter((element) => {
    let candidate = element;
    while (candidate && candidate !== svg) {
      if (elementUsesSvgColor(candidate, color)) return true;
      candidate = candidate.parentElement;
    }
    return false;
  });
  const selectedSet = new Set(selected);
  for (const element of graphics) {
    element.classList.toggle("is-color-highlighted", selectedSet.has(element));
    element.classList.toggle("is-color-muted", !selectedSet.has(element));
  }
  return selected;
}

/**
 * Outlines one shape element in the preview, or clears the outline.
 *
 * @param root - The element containing the preview SVG.
 * @param layerNumber - The 1-based paint layer number to outline.
 * @param highlighted - Whether to outline it. `false` clears every outline.
 */
export function setPrimarySvgLayerHighlight(root, layerNumber, highlighted) {
  const graphics = Array.from(
    root.querySelectorAll("svg :is(path, rect, circle, ellipse, line, polyline, polygon)"),
  );
  if (!highlighted) {
    for (const element of graphics) {
      element.classList.remove("is-color-highlighted");
    }
    return;
  }

  // Only outline the hovered/selected element - leave every other element's
  // opacity untouched so the rest of the artwork stays visible at full
  // strength instead of dimming while browsing layers.
  const selected = graphics[layerNumber - 1];
  for (const element of graphics) {
    element.classList.toggle("is-color-highlighted", element === selected);
  }
}

/** Marks the given 1-based layers as multi-selected in the preview when there are two or more. */
export function setPrimarySvgMultiSelectHighlight(root, layerNumbers) {
  const graphics = Array.from(
    root.querySelectorAll("svg :is(path, rect, circle, ellipse, line, polyline, polygon)"),
  );
  const selected = new Set(layerNumbers);
  const showAll = selected.size > 1;
  graphics.forEach((element, idx) => {
    element.classList.toggle("is-multi-selected", showAll && selected.has(idx + 1));
  });
}

/**
 * Returns a count of elements by shape, such as `2 paths, 1 rectangle`. A shape without its own
 * message is named by its tag in `<name>` catalog markup, so nest the count in a message with an
 * unescaped `{{- regions}}` placeholder that `translateMessage` marks.
 */
export function describeSvgRegions(elements) {
  const counts = new Map();
  for (const element of elements) {
    counts.set(element.localName, (counts.get(element.localName) || 0) + 1);
  }
  return formatList(Array.from(counts, ([name, count]) => describeRegion(name, count)));
}

/** Returns a count of one kind of shape element, such as `2 paths`. */
function describeRegion(name: string, count: number) {
  switch (name) {
    case "path":
      return i18n.t("asset.regions.path", { count });
    case "rect":
      return i18n.t("asset.regions.rect", { count });
    case "circle":
      return i18n.t("asset.regions.circle", { count });
    case "ellipse":
      return i18n.t("asset.regions.ellipse", { count });
    case "line":
      return i18n.t("asset.regions.line", { count });
    case "polyline":
      return i18n.t("asset.regions.polyline", { count });
    case "polygon":
      return i18n.t("asset.regions.polygon", { count });
    default:
      return i18n.t("asset.regions.element", { count, name });
  }
}

/**
 * Returns the elements' `data-paint-layer` numbers as ranges, such as `elements 1-3, 5`.
 *
 * Expects numbers set by {@link setPrimarySvgColorHighlight}.
 */
export function describeSvgLayers(elements) {
  const layers = elements
    .map((element) => Number(element.dataset.paintLayer))
    .filter(Number.isFinite)
    .sort((left, right) => left - right);
  const ranges = [];
  for (const layer of layers) {
    const current = ranges.at(-1);
    if (current && layer === current[1] + 1) {
      current[1] = layer;
    } else {
      ranges.push([layer, layer]);
    }
  }
  const summary = formatList(
    ranges.map(([start, end]) =>
      start === end ? String(start) : i18n.t("asset.regions.range", { start, end }),
    ),
  );
  return i18n.t("asset.regions.layers", { count: layers.length, list: summary });
}

/** Returns a preview size in pixels as the number the reader sees, without digit grouping. */
export function formatPreviewPixels(size: number) {
  return new Intl.NumberFormat(activeLanguage(), { useGrouping: false }).format(size);
}

/** Returns the label for a preview size: `Fit width` or a pixel size such as `64px`. */
export function previewSizeLabel(size) {
  return size === "fit"
    ? i18n.t("asset.preview.fitWidth")
    : i18n.t("asset.preview.pixels", { size: formatPreviewPixels(size) });
}

/** Sets the preview's display size, in pixels or `fit` for the full width, and its label. */
export function setAssetPrimarySvgSize(root, asset, size) {
  const cssSize = size === "fit" ? "100%" : `${size}px`;
  root.style.setProperty("--asset-preview-size", cssSize);
  root.setAttribute(
    "aria-label",
    i18n.t("asset.preview.assetAtSize", { label: asset.label, size: previewSizeLabel(size) }),
  );
}

/**
 * Shows a copy of an asset's SVG in the preview with its pending edits applied.
 *
 * The SVG loads asynchronously; it is skipped if `root` has since been removed or shows another
 * asset, and `Preview unavailable` is shown if loading fails.
 *
 * @param root - The element to render into. Its children are replaced.
 * @param asset - The asset to show.
 * @param size - The display size in pixels, or `fit` for the full width. Defaults to `fit`.
 */
export function renderAssetPrimarySvg(root, asset, size = "fit") {
  root.replaceChildren();
  root.dataset.assetId = asset.id;
  setAssetPrimarySvgSize(root, asset, size);

  loadAssetSvgData(asset.source)
    .then((data) => {
      if (!root.isConnected || root.dataset.assetId !== asset.id) return;
      const svg = document.importNode(data.svg, true);
      svg.removeAttribute("width");
      svg.removeAttribute("height");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      const viewBox = assetViewBoxEdits.get(asset.id);
      if (viewBox) svg.setAttribute("viewBox", viewBox.join(" "));
      const sourceSize = assetSourceSizeEdits.get(asset.id);
      if (sourceSize) {
        svg.setAttribute("width", String(sourceSize.width));
        svg.setAttribute("height", String(sourceSize.height));
      }
      applyAssetAccessibility(svg, asset.id);
      applyAssetLayerEdits(svg, asset.id);
      root.replaceChildren(svg);
    })
    .catch(() => {
      if (root.isConnected && root.dataset.assetId === asset.id)
        root.textContent = i18n.t("asset.preview.unavailable");
    });
}
