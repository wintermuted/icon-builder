import { normalizeSvgColor } from "../svg/analysis.js";
import { updateAssetLayerEdits } from "../svg/apply-edits.js";
import { assetLayerEdits } from "../svg/editor-state.js";
import type { LayerBindings } from "../controller-types.js";
import type { LayerEdit } from "../types.js";
import { createElement } from "react";
import { AnchoredPopover, RangeNumberControl } from "@wm-asset-workflows/ui-components";
import i18n from "../i18n/config.js";

/**
 * Returns the accessible name of an element's opacity button, which includes the opacity the
 * button shows so the visible text is part of the name.
 */
export function opacityButtonLabel(layerNumber: number, opacity: number | string) {
  return i18n.t("editor.element.opacityButton", { number: layerNumber, opacity });
}

/** Returns the accessible name of an element's color input for a paint property such as `fill`. */
export function paintColorLabel(layerNumber: number, property: string) {
  if (property === "fill") return i18n.t("editor.element.fillColor", { number: layerNumber });
  if (property === "stroke") return i18n.t("editor.element.strokeColor", { number: layerNumber });
  return i18n.t("editor.element.paintColor", { number: layerNumber, property });
}

/**
 * Creates the paint color inputs and opacity popover for an element row.
 *
 * Changes are written to the asset's layer edits and reported through `context.onEdit`. Color
 * inputs for the same paint property are kept in sync with each other.
 *
 * @returns The row's `details` and `paints` containers, the opacity button, popover host and
 * editor, the layer's current edits, `setOpacity` (which ignores values outside 0 to 1), and
 * helpers to register and sync extra color inputs.
 */
export function createLayerPaintControls(
  context: Pick<LayerBindings, "presentation" | "layerEdits" | "layer" | "asset" | "onEdit">,
) {
  const details = document.createElement("div");
  details.className = "asset-layer-details";
  const paints = document.createElement("div");
  paints.className = "asset-layer-paints";
  const currentEdits: LayerEdit = context.layerEdits.get(context.layer.number) || {
    paints: {},
    attrs: {},
  };
  let firstColorInput = null;
  const colorInputsByProperty = new Map();
  const registerColorInput = (property, input, onSync) => {
    if (!colorInputsByProperty.has(property)) colorInputsByProperty.set(property, []);
    colorInputsByProperty.get(property).push({ input, onSync });
  };
  const syncColorInputs = (property, nextValue, sourceInput) => {
    for (const entry of colorInputsByProperty.get(property) || []) {
      if (entry.input !== sourceInput) entry.input.value = nextValue;
      entry.onSync?.(nextValue);
    }
  };
  for (const [property, value] of context.layer.paints) {
    const editedValue = currentEdits.paints[property] || value;
    const paint = document.createElement("span");
    paint.className = "asset-layer-paint";
    const color = normalizeSvgColor(editedValue);
    const label = document.createElement("code");
    label.translate = false;
    label.dir = "ltr";
    label.textContent = color ? property : `${property} ${editedValue}`;
    paint.appendChild(label);
    if (color) {
      const colorInput = document.createElement("input");
      colorInput.className = "asset-layer-color-input";
      colorInput.type = "color";
      colorInput.id = `asset-layer-color-input-${context.asset.id}-${context.layer.number}-${property}`;
      colorInput.value = color;
      colorInput.setAttribute("aria-label", paintColorLabel(context.layer.number, property));
      colorInput.addEventListener("click", (event) => event.stopPropagation());
      colorInput.addEventListener("keydown", (event) => event.stopPropagation());
      colorInput.addEventListener("input", () => {
        const nextValue = colorInput.value.toUpperCase();
        updateAssetLayerEdits(context.asset.id, context.layer.number, {
          paints: { [property]: nextValue },
        });
        label.textContent = property;
        syncColorInputs(property, nextValue, colorInput);
        context.onEdit?.(
          context.layer.number,
          assetLayerEdits.get(context.asset.id).get(context.layer.number),
        );
      });
      paint.appendChild(colorInput);
      registerColorInput(property, colorInput);
      if (!firstColorInput) firstColorInput = colorInput;
    }
    paints.appendChild(paint);
  }
  const opacityValue = document.createElement("button");
  const anchorRef = { current: opacityValue };
  const opacityHost = document.createElement("span");
  opacityHost.style.display = "contents";
  let attrOpacityInput = null;
  const initialOpacity =
    currentEdits.opacity ?? (context.layer.opacity === "" ? 1 : Number(context.layer.opacity));
  const opacityEditorId = `asset-layer-opacity-editor-${context.asset.id}-${context.layer.number}`;
  let opacityEditor: HTMLDivElement;
  let opacityInput: HTMLInputElement;
  let opacitySlider: HTMLInputElement;
  const setOpacity = (value) => {
    const nextOpacity = Number(value);
    if (!Number.isFinite(nextOpacity) || nextOpacity < 0 || nextOpacity > 1) return;
    opacityInput.value = String(nextOpacity);
    opacitySlider.value = String(nextOpacity);
    if (attrOpacityInput) attrOpacityInput.value = String(nextOpacity);
    updateAssetLayerEdits(context.asset.id, context.layer.number, { opacity: nextOpacity });
    opacityValue.lastChild.textContent = String(nextOpacity);
    opacityValue.setAttribute("aria-label", opacityButtonLabel(context.layer.number, nextOpacity));
    context.onEdit?.(
      context.layer.number,
      assetLayerEdits.get(context.asset.id).get(context.layer.number),
    );
  };
  context.presentation.mount(
    opacityHost,
    createElement(
      AnchoredPopover,
      {
        anchorRef,
        id: opacityEditorId,
        className: "asset-layer-editor asset-layer-opacity-editor",
        "aria-label": i18n.t("editor.element.editOpacity", { number: context.layer.number }),
      },
      createElement(RangeNumberControl, {
        label: i18n.t("editor.element.opacityLabel"),
        inputLabel: i18n.t("editor.element.opacity", { number: context.layer.number }),
        decreaseLabel: i18n.t("editor.element.decreaseOpacity"),
        increaseLabel: i18n.t("editor.element.increaseOpacity"),
        defaultValue: initialOpacity,
        min: 0,
        max: 1,
        step: 0.01,
        className: "asset-layer-opacity-control",
        stopPropagation: true,
        onValueChange: setOpacity,
      }),
    ),
  );
  context.presentation.afterMount(() => {
    const editor = opacityHost.querySelector<HTMLDivElement>(".wm-anchored-popover");
    const input = opacityHost.querySelector<HTMLInputElement>('input[type="number"]');
    const slider = opacityHost.querySelector<HTMLInputElement>('input[type="range"]');
    if (!editor || !input || !slider) throw new Error("Opacity controls did not mount.");
    opacityEditor = editor;
    opacityInput = input;
    opacitySlider = slider;
  });
  return {
    opacityValue,
    opacityEditorId,
    initialOpacity,
    get opacityEditor() {
      return opacityEditor;
    },
    opacityHost,
    get opacityInput() {
      return opacityInput;
    },
    currentEdits,
    syncColorInputs,
    registerColorInput,
    setOpacity,
    get attrOpacityInput() {
      return attrOpacityInput;
    },
    set attrOpacityInput(value) {
      attrOpacityInput = value;
    },
    details,
    paints,
  };
}
