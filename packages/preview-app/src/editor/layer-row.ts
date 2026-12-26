import { reorderAssetLayer } from "../svg/mutations.js";
import { createLayerPaintControls, opacityButtonLabel, paintColorLabel } from "./paint-controls.js";
import { normalizeSvgColor, resolveSvgPaint, enumerateElementAttributes } from "../svg/analysis.js";
import { createSteppedNumberField, createGeometryField, rotationFieldValue } from "./fields.js";
import { updateAssetLayerEdits } from "../svg/apply-edits.js";
import { assetLayerEdits } from "../svg/editor-state.js";
import { SVG_ELEMENT_GEOMETRY_ATTRIBUTES, GEOMETRY_ATTRIBUTES } from "../svg/geometry.js";
import type { LayerBindings } from "../controller-types.js";
import { createElement } from "react";
import {
  PropertyList,
  ReorderControls,
  SelectableListItem,
  type PropertyListItem,
} from "@wm-asset-workflows/ui-components";
import { nativeControl } from "./presentation.js";
import i18n from "../i18n/config.js";

/**
 * Returns an SVG attribute name as a label, marked as code so it isn't translated and reads left to
 * right in a right-to-left language.
 */
function attributeLabel(name: string) {
  return createElement("span", { translate: "no", dir: "ltr" }, name);
}

/**
 * Creates the renderer for element rows in the elements panel. Each row has selection,
 * reorder, paint, opacity and edit controls, and opens a full attribute editor in the panel.
 *
 * @returns `renderElementRow`, which appends a row for a paint layer to a container and
 * registers its controls in the shared maps on `context`.
 */
export function createLayerRow(
  context: Pick<
    LayerBindings,
    | "presentation"
    | "onHighlight"
    | "hoveredLayerNumber"
    | "syncHighlight"
    | "selectLayer"
    | "focusedLayerNumber"
    | "selection"
    | "syncSelection"
    | "data"
    | "asset"
    | "layerItems"
    | "layerEdits"
    | "onEdit"
    | "geometryInputs"
    | "root"
    | "editorPanel"
    | "layerCheckboxes"
    | "layerEditButtons"
    | "layerButtons"
    | "onRefresh"
  >,
) {
  function renderElementRow(layer, container: HTMLElement) {
    const contents = document.createElement("span");
    contents.style.display = "contents";
    const itemRef: { current: HTMLLIElement | null } = { current: null };
    context.presentation.mount(
      container,
      createElement(
        SelectableListItem,
        {
          ref: itemRef,
          value: layer.number,
          className: "asset-layer-draggable",
          draggable: true,
        },
        nativeControl(contents),
      ),
    );
    let toggleSelection;
    if (context.onHighlight) {
      toggleSelection = (event) => context.selectLayer(layer.number, { additive: event?.shiftKey });
    }
    const number = document.createElement(context.onHighlight ? "button" : "span");
    number.className = "asset-layer-number";
    number.textContent = String(layer.number);
    if (context.onHighlight) {
      number.type = "button";
      number.setAttribute("aria-label", i18n.t("editor.element.select", { number: layer.number }));
      number.setAttribute("aria-pressed", "false");
      number.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleSelection();
      });
      number.addEventListener("focus", () => {
        context.focusedLayerNumber = layer.number;
        context.syncHighlight();
      });
      number.addEventListener("blur", () => {
        if (context.focusedLayerNumber === layer.number) context.focusedLayerNumber = null;
        context.syncHighlight();
      });
    }
    const selectLabel = document.createElement("label");
    selectLabel.className = "asset-layer-select";
    const selectCheckbox = document.createElement("input");
    selectCheckbox.type = "checkbox";
    selectCheckbox.className = "asset-layer-select-input";
    selectCheckbox.checked = context.selection.has(layer.number);
    const selectForCombining = i18n.t("editor.element.selectForCombining", {
      number: layer.number,
    });
    selectCheckbox.setAttribute("aria-label", selectForCombining);
    selectLabel.title = selectForCombining;
    selectLabel.addEventListener("click", (event) => event.stopPropagation());
    selectCheckbox.addEventListener("click", (event) => event.stopPropagation());
    selectCheckbox.addEventListener("change", () => {
      if (selectCheckbox.checked) context.selection.add(layer.number);
      else context.selection.delete(layer.number);
      context.syncSelection();
    });
    selectLabel.appendChild(selectCheckbox);

    const identity = document.createElement("div");
    identity.className = "asset-layer-identity";
    // SVG names and IDs read left to right in every language, so "#triangle" keeps its "#" first.
    const elementName = document.createElement("code");
    elementName.translate = false;
    elementName.dir = "ltr";
    elementName.textContent = layer.element;
    identity.appendChild(elementName);
    if (layer.id) {
      const id = document.createElement("code");
      id.translate = false;
      id.dir = "ltr";
      id.textContent = `#${layer.id}`;
      identity.appendChild(id);
    }

    const reorder = document.createElement("span");
    reorder.style.display = "contents";
    context.presentation.mount(
      reorder,
      createElement(ReorderControls, {
        label: i18n.t("editor.element.reorderName", { number: layer.number }),
        className: "asset-layer-reorder",
        buttonClassName: "asset-layer-reorder-button",
        upDisabled: layer.number >= context.data.paintLayerCount,
        downDisabled: layer.number <= 1,
        stopPropagation: true,
        onMoveUp: () =>
          reorderAssetLayer(context.asset, layer.number, layer.number + 1, () =>
            context.onRefresh(),
          ),
        onMoveDown: () =>
          reorderAssetLayer(context.asset, layer.number, layer.number - 1, () =>
            context.onRefresh(),
          ),
      }),
    );

    const layerPaintControlsController = createLayerPaintControls({
      presentation: context.presentation,
      layerEdits: context.layerEdits,
      layer,
      asset: context.asset,
      onEdit: context.onEdit,
    });
    layerPaintControlsController.opacityValue.type = "button";
    layerPaintControlsController.opacityValue.className = "asset-layer-opacity-value";
    layerPaintControlsController.opacityValue.setAttribute(
      "aria-label",
      opacityButtonLabel(layer.number, layerPaintControlsController.initialOpacity),
    );
    layerPaintControlsController.opacityValue.setAttribute(
      "aria-controls",
      layerPaintControlsController.opacityEditorId,
    );
    layerPaintControlsController.opacityValue.setAttribute("aria-expanded", "false");
    layerPaintControlsController.opacityValue.title = i18n.t("editor.element.editOpacityTitle");
    layerPaintControlsController.opacityValue.innerHTML = `<i data-lucide="circle-gauge" aria-hidden="true"></i><span>${layerPaintControlsController.initialOpacity}</span>`;
    layerPaintControlsController.opacityValue.addEventListener("click", (event) => {
      event.stopPropagation();
      const popover = layerPaintControlsController.opacityEditor;
      if (!popover.matches(":popover-open")) popover.showPopover();
    });
    const layerEditor = document.createElement("div");
    layerEditor.className = "asset-layer-editor asset-layer-edit-mode";
    layerEditor.id = `asset-layer-edit-mode-${context.asset.id}-${layer.number}`;
    const editorHeader = document.createElement("div");
    editorHeader.className = "asset-layer-edit-mode-header";
    const editorTitle = document.createElement("strong");
    editorTitle.textContent = i18n.t("editor.element.title", { number: layer.number });
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "asset-layer-editor-close";
    closeButton.setAttribute("aria-label", i18n.t("editor.element.close"));
    closeButton.title = i18n.t("editor.element.close");
    closeButton.innerHTML = '<i data-lucide="x" aria-hidden="true"></i>';
    editorHeader.append(editorTitle, closeButton);
    const strokeControls = document.createElement("div");
    strokeControls.className = "asset-layer-stroke-controls";
    const currentAttrs = layerPaintControlsController.currentEdits.attrs || {};
    const strokeLabel = document.createElement("label");
    const strokeInput = document.createElement("input");
    strokeInput.type = "color";
    strokeInput.value =
      normalizeSvgColor(
        layerPaintControlsController.currentEdits.paints.stroke ??
          resolveSvgPaint(layer.elementNode, "stroke", context.data.svg),
      ) || "#000000";
    strokeInput.setAttribute("aria-label", paintColorLabel(layer.number, "stroke"));
    const { field: strokeWidthField } = createSteppedNumberField({
      presentation: context.presentation,
      value: currentAttrs["stroke-width"] ?? layer.elementNode.getAttribute("stroke-width") ?? "1",
      step: "0.01",
      ariaLabel: i18n.t("editor.element.strokeWidth", { number: layer.number }),
      onChange: (next) => {
        if (next < 0) return;
        updateAssetLayerEdits(context.asset.id, layer.number, {
          paints: { stroke: strokeInput.value.toUpperCase() },
          attrs: { "stroke-width": String(next) },
        });
        context.onEdit?.(layer.number, assetLayerEdits.get(context.asset.id).get(layer.number));
      },
    });
    strokeInput.addEventListener("input", () => {
      updateAssetLayerEdits(context.asset.id, layer.number, {
        paints: { stroke: strokeInput.value.toUpperCase() },
      });
      context.onEdit?.(layer.number, assetLayerEdits.get(context.asset.id).get(layer.number));
    });
    strokeLabel.append(strokeInput, strokeWidthField);
    strokeControls.appendChild(strokeLabel);
    const attributes = document.createElement("div");
    attributes.style.display = "contents";
    const attributeItems: PropertyListItem[] = [];
    const dimensions = document.createElement("div");
    dimensions.className = "asset-layer-dimensions";
    const dimensionsTitle = document.createElement("strong");
    dimensionsTitle.textContent = i18n.t("editor.element.dimensions");
    const dimensionAttributes = document.createElement("div");
    dimensionAttributes.style.display = "contents";
    const dimensionItems: PropertyListItem[] = [];
    dimensions.append(dimensionsTitle, dimensionAttributes);
    const elementGeometryNames = new Set(SVG_ELEMENT_GEOMETRY_ATTRIBUTES.get(layer.element) || []);
    const appendDimensionAttribute = (name, value) => {
      const description = document.createElement("span");
      description.style.display = "contents";
      if (GEOMETRY_ATTRIBUTES.has(name)) {
        const { field, input } = createGeometryField({
          value: currentAttrs[name] ?? value,
          ariaLabel: i18n.t("editor.element.attribute", { number: layer.number, attribute: name }),
          onChange: (next) => {
            updateAssetLayerEdits(context.asset.id, layer.number, { attrs: { [name]: next } });
            context.onEdit?.(layer.number, assetLayerEdits.get(context.asset.id).get(layer.number));
          },
        });
        context.geometryInputs.set(`${layer.number}:${name}`, input);
        description.appendChild(field);
      } else {
        const step = value.includes(".") ? "0.01" : "1";
        const { field } = createSteppedNumberField({
          presentation: context.presentation,
          value: currentAttrs[name] ?? value,
          step,
          ariaLabel: i18n.t("editor.element.attribute", { number: layer.number, attribute: name }),
          onChange: (next) => {
            updateAssetLayerEdits(context.asset.id, layer.number, {
              attrs: { [name]: String(next) },
            });
            context.onEdit?.(layer.number, assetLayerEdits.get(context.asset.id).get(layer.number));
          },
        });
        description.appendChild(field);
      }
      dimensionItems.push({
        key: name,
        label: attributeLabel(name),
        value: nativeControl(description),
      });
    };
    for (const [name, value] of enumerateElementAttributes(layer.element, layer.attributes)) {
      if (elementGeometryNames.has(name)) {
        appendDimensionAttribute(name, value);
        continue;
      }
      const description = document.createElement("span");
      description.style.display = "contents";
      if (name === "stroke") {
        description.appendChild(strokeControls);
        attributeItems.push({
          key: name,
          label: attributeLabel(name),
          value: nativeControl(description),
        });
        continue;
      }
      const isColorAttr = name === "fill" || name === "stroke";
      const normalizedColor = isColorAttr
        ? normalizeSvgColor(layerPaintControlsController.currentEdits.paints[name] ?? value)
        : "";
      if (normalizedColor) {
        const field = document.createElement("span");
        field.className = "asset-layer-attr-color-field";
        const colorInput = document.createElement("input");
        colorInput.type = "color";
        colorInput.className = "asset-layer-color-input";
        colorInput.value = normalizedColor;
        colorInput.setAttribute("aria-label", paintColorLabel(layer.number, name));
        colorInput.addEventListener("click", (event) => event.stopPropagation());
        colorInput.addEventListener("keydown", (event) => event.stopPropagation());
        const valueText = document.createElement("code");
        valueText.translate = false;
        valueText.dir = "ltr";
        valueText.textContent = normalizedColor;
        colorInput.addEventListener("input", () => {
          const nextValue = colorInput.value.toUpperCase();
          updateAssetLayerEdits(context.asset.id, layer.number, { paints: { [name]: nextValue } });
          valueText.textContent = nextValue;
          layerPaintControlsController.syncColorInputs(name, nextValue, colorInput);
          context.onEdit?.(layer.number, assetLayerEdits.get(context.asset.id).get(layer.number));
        });
        layerPaintControlsController.registerColorInput(name, colorInput, (nextValue) => {
          valueText.textContent = nextValue;
        });
        field.append(colorInput, valueText);
        description.appendChild(field);
      } else if (name === "opacity") {
        const initialOpacity =
          layerPaintControlsController.currentEdits.opacity ?? (value === "" ? 1 : Number(value));
        const { field } = createSteppedNumberField({
          presentation: context.presentation,
          value: String(initialOpacity),
          step: "0.01",
          ariaLabel: i18n.t("editor.element.opacity", { number: layer.number }),
          onChange: (next) =>
            layerPaintControlsController.setOpacity(Math.min(1, Math.max(0, next))),
          onMount: (input) => {
            layerPaintControlsController.attrOpacityInput = input;
          },
        });
        description.appendChild(field);
      } else if (value !== "" && Number.isFinite(Number(value))) {
        const step = value.includes(".") ? "0.01" : "1";
        const { field } = createSteppedNumberField({
          presentation: context.presentation,
          value: currentAttrs[name] ?? value,
          step,
          ariaLabel: i18n.t("editor.element.attribute", { number: layer.number, attribute: name }),
          onChange: (next) => {
            updateAssetLayerEdits(context.asset.id, layer.number, {
              attrs: { [name]: String(next) },
            });
            context.onEdit?.(layer.number, assetLayerEdits.get(context.asset.id).get(layer.number));
          },
        });
        description.appendChild(field);
      } else {
        // `display: contents` gives the span no box to isolate, so the value gets its own.
        const valueText = document.createElement("span");
        valueText.translate = false;
        valueText.dir = "ltr";
        valueText.textContent = value;
        description.appendChild(valueText);
      }
      attributeItems.push({
        key: name,
        label: attributeLabel(name),
        value: nativeControl(description),
      });
    }
    // Rotation is otherwise set only by dragging the canvas's rotate handle, so the field gives
    // keyboard and single-pointer users the same control. The drag keeps it in sync.
    const rotation = document.createElement("span");
    rotation.style.display = "contents";
    const { field: rotationField } = createSteppedNumberField({
      presentation: context.presentation,
      value: String(rotationFieldValue(layerPaintControlsController.currentEdits.rotation)),
      step: "1",
      ariaLabel: i18n.t("editor.element.rotation", { number: layer.number }),
      onChange: (next) => {
        updateAssetLayerEdits(context.asset.id, layer.number, { rotation: next });
        context.onEdit?.(layer.number, assetLayerEdits.get(context.asset.id).get(layer.number));
      },
      onMount: (input) => context.geometryInputs.set(`${layer.number}:rotation`, input),
    });
    rotation.appendChild(rotationField);
    // The two-column attribute list leaves room for a translated label; the four-column dimension
    // grid would squeeze its fields off a 320px screen.
    attributeItems.push({
      key: "rotation",
      label: i18n.t("editor.element.rotationLabel"),
      value: nativeControl(rotation),
    });
    context.presentation.mount(
      attributes,
      createElement(PropertyList, {
        className: "asset-layer-attributes",
        items: attributeItems,
      }),
    );
    context.presentation.mount(
      dimensionAttributes,
      createElement(PropertyList, {
        className: "asset-layer-attributes asset-layer-dimensions-list",
        items: dimensionItems,
      }),
    );
    layerEditor.append(editorHeader, attributes, dimensions);
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "asset-layer-edit-button";
    const editLabel = i18n.t("editor.element.edit", { number: layer.number });
    editButton.setAttribute("aria-label", editLabel);
    editButton.setAttribute("aria-controls", layerEditor.id);
    editButton.setAttribute("aria-expanded", "false");
    editButton.title = editLabel;
    editButton.innerHTML = '<i data-lucide="pencil" aria-hidden="true"></i>';
    editButton.addEventListener("click", (event) => {
      event.stopPropagation();
      context.root.hidden = true;
      context.editorPanel.replaceChildren(layerEditor);
      context.editorPanel.hidden = false;
      editButton.setAttribute("aria-expanded", "true");
      if (typeof lucide !== "undefined") lucide.createIcons();
      context.editorPanel.scrollIntoView({ block: "nearest" });
      closeButton.focus();
    });
    closeButton.addEventListener("click", () => {
      context.editorPanel.hidden = true;
      context.editorPanel.replaceChildren();
      context.root.hidden = false;
      editButton.setAttribute("aria-expanded", "false");
      editButton.focus();
    });
    layerPaintControlsController.details.appendChild(layerPaintControlsController.paints);
    layerPaintControlsController.details.append(
      layerPaintControlsController.opacityValue,
      editButton,
      layerPaintControlsController.opacityHost,
    );
    contents.append(selectLabel, number, reorder, identity, layerPaintControlsController.details);
    context.presentation.afterMount(() => {
      const item = itemRef.current;
      if (!item) throw new Error("SelectableListItem did not mount.");
      if (context.onHighlight) {
        item.addEventListener("mouseenter", () => {
          context.hoveredLayerNumber = layer.number;
          context.syncHighlight();
        });
        item.addEventListener("mouseleave", () => {
          if (context.hoveredLayerNumber === layer.number) context.hoveredLayerNumber = null;
          context.syncHighlight();
        });
        item.addEventListener("click", toggleSelection);
      }
      // Keep row drag-and-drop from hijacking checkbox interaction.
      const restoreDraggable = () => {
        item.draggable = true;
      };
      selectLabel.addEventListener("pointerdown", () => {
        item.draggable = false;
      });
      selectLabel.addEventListener("pointerup", restoreDraggable);
      selectLabel.addEventListener("pointercancel", restoreDraggable);
      item.addEventListener("mouseleave", restoreDraggable);
      item.addEventListener("dragstart", (event) => {
        event.dataTransfer.setData("text/plain", String(layer.number));
        event.dataTransfer.effectAllowed = "move";
        item.classList.add("is-dragging");
      });
      item.addEventListener("dragend", () => {
        item.classList.remove("is-dragging");
        for (const otherItem of context.layerItems.values())
          otherItem.classList.remove("is-drag-over");
      });
      item.addEventListener("dragover", (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        item.classList.add("is-drag-over");
      });
      item.addEventListener("dragleave", () => item.classList.remove("is-drag-over"));
      item.addEventListener("drop", (event) => {
        event.preventDefault();
        item.classList.remove("is-drag-over");
        const sourceNumber = Number(event.dataTransfer.getData("text/plain"));
        if (!Number.isFinite(sourceNumber) || sourceNumber === layer.number) return;
        reorderAssetLayer(context.asset, sourceNumber, layer.number, () => context.onRefresh());
      });
      context.layerItems.set(layer.number, item);
    });
    context.layerCheckboxes.set(layer.number, selectCheckbox);
    context.layerEditButtons.set(layer.number, editButton);
    if (context.onHighlight) context.layerButtons.set(layer.number, number);
  }
  return {
    renderElementRow,
  };
}
