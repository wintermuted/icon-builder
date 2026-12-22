import {
  assetGroupEdits,
  assetLayerEdits,
  assetModified,
  assetLayerSelections,
} from "./editor-state.js";
import {
  GRAPHIC_ELEMENT_SELECTOR,
  computePaintLayers,
  describeGraphicElement,
  loadAssetSvgData,
} from "./analysis.js";
import {
  SVG_NAMESPACE,
  invertSvgMatrix,
  accumulatedSvgMatrix,
  multiplySvgMatrices,
  svgMatrixToString,
  createDefaultShapeElement,
} from "./geometry.js";

/**
 * Moves an asset's pending element edits to new layer numbers and marks the asset as modified.
 *
 * @param assetId - The asset's ID.
 * @param remap - The new layer number for each old one. Edits for unmapped layers are dropped.
 */
export function remapAssetLayerEdits(assetId, remap) {
  const edits = assetLayerEdits.get(assetId);
  if (!edits) return;
  const next = new Map();
  for (const [oldNumber, edit] of edits) {
    const newNumber = remap.get(oldNumber);
    if (newNumber) next.set(newNumber, edit);
  }
  assetLayerEdits.set(assetId, next);
  assetModified.add(assetId);
}

/** Moves an asset's selected layer numbers to new ones, dropping any that aren't in `remap`. */
export function remapAssetLayerSelection(assetId, remap) {
  const selection = assetLayerSelections.get(assetId);
  if (!selection) return;
  const next = new Set();
  for (const oldNumber of selection) {
    const newNumber = remap.get(oldNumber);
    if (newNumber) next.add(newNumber);
  }
  assetLayerSelections.set(assetId, next);
}

/**
 * Moves an asset's pending group edits to new group numbers after groups were added or removed.
 *
 * @param assetId - The asset's ID.
 * @param remap - The new 1-based group number for each old one. Edits for unmapped groups are
 *   dropped.
 */
function remapAssetGroupEdits(assetId, remap) {
  const edits = assetGroupEdits.get(assetId);
  if (!edits) return;
  const next = new Map();
  for (const [oldNumber, edit] of edits) {
    const newNumber = remap.get(oldNumber);
    if (newNumber) next.set(newNumber, edit);
  }
  assetGroupEdits.set(assetId, next);
}

/** Recomputes the paint layers and layer and group counts in `data` after its SVG changed. */
export function refreshAssetSvgMetrics(data, svg) {
  const graphics = Array.from(svg.querySelectorAll(GRAPHIC_ELEMENT_SELECTOR));
  data.paintLayers = computePaintLayers(svg);
  data.paintLayerCount = data.paintLayers.length;
  data.topmostLayer = graphics.length ? describeGraphicElement(graphics.at(-1), svg) : "None";
  data.maxGroupDepth = Math.max(0, ...data.paintLayers.map((layer) => layer.groupDepth));
  data.groupCount = svg.querySelectorAll("g").length;
}

/**
 * Moves an element to another element's position in the asset's cached SVG, then renumbers the
 * pending edits and selection to match. Runs asynchronously after the SVG loads.
 *
 * @param asset - The asset to edit.
 * @param fromNumber - The 1-based layer number of the element to move.
 * @param toNumber - The 1-based layer number of the element to move next to. The moving element
 *   goes after it when moving up the stack and before it when moving down.
 * @param onComplete - Called after the move. Not called if either element doesn't exist.
 */
export function reorderAssetLayer(asset, fromNumber, toNumber, onComplete) {
  if (fromNumber === toNumber) return;
  loadAssetSvgData(asset.source).then((data) => {
    const svg = data.svg;
    const graphics = Array.from(svg.querySelectorAll(GRAPHIC_ELEMENT_SELECTOR));
    const moving = graphics[fromNumber - 1];
    const target = graphics[toNumber - 1];
    if (!moving || !target || moving === target) return;
    const oldNumberByElement = new Map(graphics.map((element, index) => [element, index + 1]));
    if (fromNumber < toNumber) target.after(moving);
    else target.before(moving);
    const newGraphics = Array.from(svg.querySelectorAll(GRAPHIC_ELEMENT_SELECTOR));
    const remap = new Map();
    newGraphics.forEach((element, index) => {
      const oldNumber = oldNumberByElement.get(element);
      if (oldNumber) remap.set(oldNumber, index + 1);
    });
    remapAssetLayerEdits(asset.id, remap);
    remapAssetLayerSelection(asset.id, remap);
    refreshAssetSvgMetrics(data, svg);
    assetModified.add(asset.id);
    onComplete?.();
  });
}

/**
 * Wraps elements in a new `<g>` after the last of them in the asset's cached SVG, keeping their
 * rendered positions, and removes groups left empty without an `id`. Runs asynchronously.
 *
 * @param asset - The asset to edit.
 * @param layerNumbers - The 1-based layer numbers to combine. Needs at least two valid ones.
 * @param onComplete - Called with the combined elements' new layer numbers.
 */
export function combineAssetLayers(asset, layerNumbers, onComplete) {
  const numbers = [...new Set(layerNumbers)]
    .filter((number) => Number.isInteger(number) && number > 0)
    .sort((left, right) => left - right);
  if (numbers.length < 2) return;

  loadAssetSvgData(asset.source).then((data) => {
    const svg = data.svg;
    const graphics = Array.from(svg.querySelectorAll(GRAPHIC_ELEMENT_SELECTOR));
    const selected = numbers.map((number) => graphics[number - 1]).filter(Boolean);
    if (selected.length < 2) return;

    const oldNumberByElement = new Map(graphics.map((element, index) => [element, index + 1]));
    const oldGroupNumberByElement = new Map(
      Array.from(svg.querySelectorAll("g")).map((element, index) => [element, index + 1]),
    );
    const group = svg.ownerDocument.createElementNS(SVG_NAMESPACE, "g");
    selected.at(-1).after(group);

    // Elements pulled out of transformed ancestors keep their rendered position.
    const inverseDestination = invertSvgMatrix(accumulatedSvgMatrix(group.parentElement, svg));
    for (const element of selected) {
      const effective = accumulatedSvgMatrix(element, svg);
      const preserved = inverseDestination
        ? multiplySvgMatrices(inverseDestination, effective)
        : effective;
      group.appendChild(element);
      const transform = svgMatrixToString(preserved);
      if (transform) element.setAttribute("transform", transform);
      else element.removeAttribute("transform");
    }

    for (const candidate of Array.from(svg.querySelectorAll("g"))) {
      if (candidate !== group && !candidate.children.length && !candidate.getAttribute("id"))
        candidate.remove();
    }

    const newGraphics = Array.from(svg.querySelectorAll(GRAPHIC_ELEMENT_SELECTOR));
    const remap = new Map();
    newGraphics.forEach((element, index) => {
      const oldNumber = oldNumberByElement.get(element);
      if (oldNumber) remap.set(oldNumber, index + 1);
    });
    remapAssetLayerEdits(asset.id, remap);
    remapAssetLayerSelection(asset.id, remap);
    // The new group and any removed empty groups shift the numbers group edits are keyed by.
    const groupRemap = new Map();
    Array.from(svg.querySelectorAll("g")).forEach((element, index) => {
      const oldNumber = oldGroupNumberByElement.get(element);
      if (oldNumber) groupRemap.set(oldNumber, index + 1);
    });
    remapAssetGroupEdits(asset.id, groupRemap);
    refreshAssetSvgMetrics(data, svg);
    onComplete?.(numbers.map((number) => remap.get(number)).filter(Boolean));
  });
}

/**
 * Adds a default shape element to the asset's cached SVG and renumbers the pending edits and
 * selection to match. Runs asynchronously after the SVG loads.
 *
 * @param asset - The asset to edit.
 * @param shape - The element name, one of the `NEW_ELEMENT_SHAPES` values.
 * @param container - The group to add the element to. Defaults to the root `<svg>` when it is
 *   missing or not in the SVG.
 * @param onComplete - Called with the new element's 1-based layer number.
 */
export function createAssetElement(asset, shape, container, onComplete) {
  loadAssetSvgData(asset.source).then((data) => {
    const svg = data.svg;
    const target = container && svg.contains(container) ? container : svg;
    const graphics = Array.from(svg.querySelectorAll(GRAPHIC_ELEMENT_SELECTOR));
    const oldNumberByElement = new Map(graphics.map((element, index) => [element, index + 1]));
    const element = createDefaultShapeElement(svg, shape);
    target.appendChild(element);

    const newGraphics = Array.from(svg.querySelectorAll(GRAPHIC_ELEMENT_SELECTOR));
    const remap = new Map();
    let newNumber;
    newGraphics.forEach((graphic, index) => {
      const oldNumber = oldNumberByElement.get(graphic);
      if (oldNumber) remap.set(oldNumber, index + 1);
      if (graphic === element) newNumber = index + 1;
    });
    remapAssetLayerEdits(asset.id, remap);
    remapAssetLayerSelection(asset.id, remap);
    refreshAssetSvgMetrics(data, svg);
    onComplete?.(newNumber);
  });
}
