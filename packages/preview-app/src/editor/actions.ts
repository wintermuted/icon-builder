import { assetLayerSelections, assetCollapsedGroups } from "../svg/editor-state.js";
import { NEW_ELEMENT_SHAPES } from "../svg/geometry.js";
import { createElement } from "react";
import { SplitButton, type IconName } from "@wm-asset-workflows/ui-components";
import type { EditorPresentation } from "./presentation.js";
import type { SvgData } from "../types.js";
import i18n from "../i18n/config.js";

const shapeIcons: Record<string, IconName> = {
  rect: "Square",
  circle: "Circle",
  ellipse: "Circle",
  line: "Minus",
  polyline: "Spline",
  polygon: "Pentagon",
  path: "PenLine",
};

/** Returns the name of a shape the user can add, in the active language. */
function shapeLabel(shape: string) {
  switch (shape) {
    case "circle":
      return i18n.t("editor.actions.shapes.circle");
    case "ellipse":
      return i18n.t("editor.actions.shapes.ellipse");
    case "line":
      return i18n.t("editor.actions.shapes.line");
    case "polyline":
      return i18n.t("editor.actions.shapes.polyline");
    case "polygon":
      return i18n.t("editor.actions.shapes.polygon");
    case "path":
      return i18n.t("editor.actions.shapes.path");
    default:
      return i18n.t("editor.actions.shapes.rect");
  }
}

/** Returns the message shown after adding a shape, in the active language. */
export function addedShapeMessage(shape: string) {
  switch (shape) {
    case "circle":
      return i18n.t("editor.actions.added.circle");
    case "ellipse":
      return i18n.t("editor.actions.added.ellipse");
    case "line":
      return i18n.t("editor.actions.added.line");
    case "polyline":
      return i18n.t("editor.actions.added.polyline");
    case "polygon":
      return i18n.t("editor.actions.added.polygon");
    case "path":
      return i18n.t("editor.actions.added.path");
    default:
      return i18n.t("editor.actions.added.rect");
  }
}

/** Returns the add button's tooltip for a shape, in the active language. */
function addShapeTitle(shape: string) {
  switch (shape) {
    case "circle":
      return i18n.t("editor.actions.addShapeTitle.circle");
    case "ellipse":
      return i18n.t("editor.actions.addShapeTitle.ellipse");
    case "line":
      return i18n.t("editor.actions.addShapeTitle.line");
    case "polyline":
      return i18n.t("editor.actions.addShapeTitle.polyline");
    case "polygon":
      return i18n.t("editor.actions.addShapeTitle.polygon");
    case "path":
      return i18n.t("editor.actions.addShapeTitle.path");
    default:
      return i18n.t("editor.actions.addShapeTitle.rect");
  }
}

/**
 * Returns the layer numbers checked for combining in an asset, creating an empty set the first
 * time. The set is shared and persists across re-renders, so callers mutate it in place.
 */
export function assetLayerSelection(assetId) {
  if (!assetLayerSelections.has(assetId)) assetLayerSelections.set(assetId, new Set());
  return assetLayerSelections.get(assetId);
}

/**
 * Returns the `<g>` elements the user has collapsed in an asset's element tree, creating an empty
 * set the first time. The set is shared and persists across re-renders.
 */
export function collapsedGroupsForAsset(assetId) {
  if (!assetCollapsedGroups.has(assetId)) assetCollapsedGroups.set(assetId, new WeakSet());
  return assetCollapsedGroups.get(assetId);
}

/**
 * Fills the elements panel's action bar with the add-element split button and the combine
 * controls, replacing its contents and unhiding it.
 *
 * @param actionsBar - The bar to render into. Its existing children are removed.
 * @param data - The asset's SVG data. Combine controls are hidden with fewer than two elements.
 * @param onCombine - Called when the user clicks "Combine elements".
 * @param onClear - Called when the user clicks "Clear" to drop the combine selection.
 * @param onAdd - Called when the user adds an element, with the chosen shape's tag name.
 * @param presentation - The presentation that mounts the React split button.
 * @returns The combine status text, combine and clear buttons, which start disabled and hidden
 * for the caller to update, and `getShape`, which returns the shape currently chosen for adding.
 */
export function renderAssetLayerActions(
  actionsBar: HTMLElement,
  data: Pick<SvgData, "paintLayerCount">,
  onCombine: () => void,
  onClear: () => void,
  onAdd: (shape: string) => void,
  presentation: EditorPresentation,
) {
  actionsBar.replaceChildren();
  actionsBar.hidden = false;

  let selectedShape = NEW_ELEMENT_SHAPES[0].value;
  const getShape = () =>
    NEW_ELEMENT_SHAPES.find(({ value }) => value === selectedShape) || NEW_ELEMENT_SHAPES[0];

  presentation.mount(
    actionsBar,
    createElement(SplitButton, {
      options: NEW_ELEMENT_SHAPES.map(({ value }) => ({
        value,
        label: shapeLabel(value),
        icon: shapeIcons[value],
      })),
      actionLabel: i18n.t("editor.actions.addElement"),
      menuLabel: i18n.t("editor.actions.changeShape"),
      className: "asset-layer-add-group",
      buttonProps: {
        className: "asset-layer-add-button",
        title: addShapeTitle(selectedShape),
      },
      menuClassName: "asset-layer-shape-menu",
      optionsClassName: "asset-layer-shape-options",
      optionClassName: "asset-layer-shape-option",
      onAction: onAdd,
      onValueChange: (value) => {
        selectedShape = value;
        const button = actionsBar.querySelector<HTMLButtonElement>(".asset-layer-add-button");
        if (!button) throw new Error("Shape selection button is unavailable.");
        button.dataset.shape = value;
        button.title = addShapeTitle(getShape().value);
      },
    }),
  );
  presentation.afterMount(() => {
    const addButton = actionsBar.querySelector<HTMLButtonElement>(".asset-layer-add-button");
    if (!addButton) throw new Error("SplitButton did not mount.");
    addButton.dataset.shape = selectedShape;
    actionsBar
      .querySelectorAll<HTMLButtonElement>(".asset-layer-shape-option")
      .forEach((button) => {
        button.dataset.shape = button.dataset.value;
      });
  });

  const combineGroup = document.createElement("div");
  combineGroup.className = "asset-layer-combine-group";
  combineGroup.hidden = data.paintLayerCount < 2;

  const status = document.createElement("p");
  status.className = "asset-layer-actions-status";
  status.setAttribute("aria-live", "polite");

  const clearButton = document.createElement("button");
  clearButton.type = "button";
  clearButton.className = "asset-layer-actions-clear";
  clearButton.textContent = i18n.t("editor.actions.clear");
  clearButton.title = i18n.t("editor.actions.clearTitle");
  clearButton.hidden = true;
  clearButton.addEventListener("click", onClear);

  const combineButton = document.createElement("button");
  combineButton.type = "button";
  combineButton.className = "asset-layer-combine-button";
  combineButton.disabled = true;
  combineButton.title = i18n.t("editor.actions.combineTitle");
  combineButton.innerHTML = '<i data-lucide="layers" aria-hidden="true"></i>';
  const combineLabel = document.createElement("span");
  combineLabel.textContent = i18n.t("editor.actions.combine");
  combineButton.append(combineLabel);
  combineButton.addEventListener("click", onCombine);

  combineGroup.append(status, clearButton, combineButton);
  actionsBar.appendChild(combineGroup);
  return { status, combineButton, clearButton, getShape };
}
