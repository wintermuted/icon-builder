import { appState } from "../app-state.js";
import {
  projectForAsset,
  projectLabel,
  projectRouteHref,
  uniqueSortedSizes,
  normalizeProjectSteer,
} from "../project/model.js";
import {
  assetModified,
  assetSvgDataCache,
  assetLayerEdits,
  assetViewBoxEdits,
  assetAccessibilityEdits,
  assetSourceSizeEdits,
  assetGroupEdits,
  assetCustomColors,
} from "../svg/editor-state.js";
import { showToast } from "../app-shell.js";
import { loadAssetSvgData } from "../svg/analysis.js";
import { parseSvgViewBox } from "../svg/geometry.js";
import { isolate } from "../i18n/isolate.js";
import { appendTranslation, translateMessage } from "../i18n/markup.js";
import {
  renderAssetPrimarySvg,
  setPrimarySvgLayerHighlight,
  setPrimarySvgMultiSelectHighlight,
  setPrimarySvgColorHighlight,
  describeSvgRegions,
  describeSvgLayers,
  setAssetPrimarySvgSize,
  formatPreviewPixels,
  previewSizeLabel,
} from "../svg/preview.js";
import { renderAssetLayers } from "../editor/layers.js";
import { applyAssetLayerEdits, applyAssetAccessibility } from "../svg/apply-edits.js";
import { enablePrimaryLayerInteraction } from "../canvas/interactions.js";
import { renderAssetColorList, renderStaticAssetColorList } from "../editor/colors.js";
import { closeEditorOnEscape, renderAssetDiagnostics } from "../editor/diagnostics.js";
import type { EditorPresentation } from "../editor/presentation.js";
import { isCopilotCanvas, saveCanvasAsset } from "../copilot-canvas.js";
import i18n from "../i18n/config.js";
import { errorMessage, fetchServer, readServerResponse } from "../server-errors.js";

/** Replaces a toggle button's content with a Lucide icon followed by text. */
function setIconLabel(button: HTMLElement, icon: string, label: string) {
  const iconElement = document.createElement("i");
  iconElement.dataset.lucide = icon;
  iconElement.setAttribute("aria-hidden", "true");
  button.replaceChildren(iconElement, label);
  if (typeof lucide !== "undefined") lucide.createIcons();
}

/**
 * Fills the asset detail page's DOM for an asset and wires up its editors, preview, palette,
 * diagnostics and save button.
 *
 * Expects the markup rendered by `AssetPage` and does nothing if any required element is
 * missing. Shows "Asset not found" when no asset has the ID. Replaces the previous primary
 * layer interaction in `appState` and clears everything in `presentation`.
 *
 * @param assetId - The ID of the asset to show.
 * @param presentation - The editor presentation that hosts the page's React-rendered panels.
 */
export function renderAssetDetail(assetId, presentation: EditorPresentation) {
  presentation.clear();
  const title = document.getElementById("asset-detail-title");
  const saveButton = document.getElementById("asset-save-button");
  const deepLink = document.getElementById("asset-deep-link");
  const projectLink = document.getElementById("asset-project-link");
  const overview = document.getElementById("asset-detail-overview");
  const primaryPreview = document.getElementById("asset-primary-preview");
  const primarySvg = document.getElementById("asset-primary-svg");
  const primaryTooltip = document.getElementById("asset-primary-tooltip");
  const primaryHandles = document.getElementById("asset-primary-handles");
  const primaryGuides = document.getElementById("asset-primary-guides");
  const primaryPoints = document.getElementById("asset-primary-points");
  const primaryShapeMode = document.getElementById("asset-primary-shape-mode");
  const primaryGrid = document.getElementById("asset-primary-grid");
  const gridVisibilityToggle = document.getElementById("asset-grid-visibility-toggle");
  const gridSnapToggle = document.getElementById("asset-grid-snap-toggle");
  const gridSizeInput = document.getElementById("asset-grid-size-input");
  const viewBoxInputs = ["x", "y", "width", "height"].map((name) =>
    document.getElementById(`asset-viewbox-${name}`),
  );
  const viewBoxValue = document.getElementById("asset-viewbox-value");
  const viewBoxEditor = document.getElementById("asset-viewbox-editor");
  const viewBoxEdit = document.getElementById("asset-viewbox-edit");
  const viewBoxForm = document.getElementById("asset-viewbox-form");
  const viewBoxCancel = document.getElementById("asset-viewbox-cancel");
  const primaryCanvas = document.getElementById("asset-primary-canvas");
  const previewSizeSelect = document.getElementById("asset-preview-size-select");
  const previewSizeListToggle = document.getElementById("asset-preview-size-list-toggle");
  const colorsSection = document.getElementById("asset-detail-colors-section");
  const colorsList = document.getElementById("asset-detail-colors");
  const projectColorsList = document.getElementById("asset-project-colors");
  const customColorsList = document.getElementById("asset-custom-colors");
  const customColorForm = document.getElementById("asset-custom-color-form");
  const customColorInput = document.getElementById("asset-custom-color-input");
  const customColorAddButton = document.getElementById("asset-custom-color-add");
  const highlightStatus = document.getElementById("asset-color-highlight-status");
  const diagnostics = document.getElementById("asset-detail-diagnostics");
  const layersSection = document.getElementById("asset-detail-layers-section");
  const layersList = document.getElementById("asset-detail-layers");
  const layerEditorPanel = document.getElementById("asset-layer-editor-panel");
  const layerActions = document.getElementById("asset-layer-actions");
  const sizeGrid = document.getElementById("asset-size-grid");
  if (
    !title ||
    !saveButton ||
    !deepLink ||
    !projectLink ||
    !overview ||
    !primaryPreview ||
    !primarySvg ||
    !primaryTooltip ||
    !primaryHandles ||
    !primaryGuides ||
    !primaryCanvas ||
    !previewSizeSelect ||
    !previewSizeListToggle ||
    !colorsSection ||
    !colorsList ||
    !projectColorsList ||
    !customColorsList ||
    !customColorForm ||
    !customColorInput ||
    !customColorAddButton ||
    !highlightStatus ||
    !diagnostics ||
    !layersSection ||
    !layersList ||
    !layerEditorPanel ||
    !layerActions ||
    !sizeGrid ||
    !viewBoxValue ||
    !viewBoxEditor ||
    !viewBoxEdit ||
    !viewBoxForm ||
    !viewBoxCancel ||
    viewBoxInputs.some((input) => !input)
  )
    return;

  sizeGrid.innerHTML = "";
  colorsList.textContent = "";
  projectColorsList.textContent = "";
  customColorsList.textContent = "";
  highlightStatus.textContent = "";
  diagnostics.textContent = "";
  layersList.textContent = "";
  layerEditorPanel.hidden = true;
  layerEditorPanel.replaceChildren();
  layerActions.hidden = true;
  layerActions.replaceChildren();
  primaryCanvas.hidden = false;
  sizeGrid.hidden = true;
  previewSizeListToggle.setAttribute("aria-pressed", "false");
  const asset = appState.assetById.get(assetId);

  if (!asset) {
    appState.activePrimaryLayerInteractionCleanup?.();
    appState.activePrimaryLayerInteractionCleanup = null;
    title.textContent = i18n.t("asset.notFound");
    title.removeAttribute("translate");
    deepLink.href = window.location.href;
    projectLink.href = "#logos";
    projectLink.setAttribute("aria-label", i18n.t("asset.backToAllAssets"));
    projectLink.title = i18n.t("asset.backToAllAssets");
    overview.hidden = true;
    layersSection.hidden = true;
    layerActions.hidden = true;
    return;
  }

  const projectName = projectForAsset(asset);
  const syncSaveButton = () => {
    saveButton.disabled = !assetModified.has(asset.id);
  };
  syncSaveButton();
  saveButton.onclick = async () => {
    const svg = primarySvg.querySelector("svg");
    if (!svg || !assetModified.has(asset.id)) return;
    saveButton.disabled = true;
    try {
      const onSaved = (result) => {
        assetSvgDataCache.delete(asset.source);
        assetLayerEdits.delete(asset.id);
        assetViewBoxEdits.delete(asset.id);
        assetAccessibilityEdits.delete(asset.id);
        assetSourceSizeEdits.delete(asset.id);
        assetGroupEdits.delete(asset.id);
        assetModified.delete(asset.id);
        showToast(translateMessage("asset.saved", { source: result.source }));
      };
      const serialize = () => new XMLSerializer().serializeToString(svg);
      if (isCopilotCanvas) await saveCanvasAsset(asset.id, serialize, onSaved);
      else {
        const response = await fetchServer("/~asset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: asset.id,
            svg: serialize(),
          }),
        });
        onSaved(await readServerResponse(response, i18n.t("asset.saveFailed")));
      }
    } catch (error) {
      showToast(errorMessage(error, i18n.t("asset.saveFailed")));
    } finally {
      syncSaveButton();
    }
  };
  loadAssetSvgData(asset.source).then((data) => {
    if (!primarySvg.isConnected || primarySvg.dataset.assetId !== asset.id) return;
    const viewBox = assetViewBoxEdits.get(asset.id) || parseSvgViewBox(data.viewBox);
    if (!viewBox) return;
    assetViewBoxEdits.set(asset.id, viewBox);
    viewBoxInputs.forEach((input, index) => {
      input.value = String(viewBox[index]);
    });
    viewBoxValue.textContent = viewBox.join(" ");
    viewBoxValue.setAttribute("translate", "no");
    // Otherwise a right-to-left page shows "0 0 24 24" as "24 24 0 0".
    viewBoxValue.setAttribute("dir", "ltr");
  });
  const updateViewBox = () => {
    const viewBox = viewBoxInputs.map((input) => Number(input.value));
    if (
      !Number.isFinite(viewBox[0]) ||
      !Number.isFinite(viewBox[1]) ||
      !Number.isFinite(viewBox[2]) ||
      !Number.isFinite(viewBox[3]) ||
      viewBox[2] <= 0 ||
      viewBox[3] <= 0
    )
      return;
    assetViewBoxEdits.set(asset.id, viewBox);
    viewBoxValue.textContent = viewBox.join(" ");
    const svg = primarySvg.querySelector("svg");
    if (svg) svg.setAttribute("viewBox", viewBox.join(" "));
    assetModified.add(asset.id);
    syncSaveButton();
  };
  const closeViewBoxEditor = () => {
    viewBoxEditor.hidden = true;
    viewBoxEdit.focus();
  };
  viewBoxForm.onsubmit = (event) => {
    event.preventDefault();
    updateViewBox();
    closeViewBoxEditor();
  };
  viewBoxCancel.onclick = closeViewBoxEditor;
  closeEditorOnEscape(viewBoxEditor, closeViewBoxEditor);
  viewBoxEdit.onclick = () => {
    viewBoxEditor.hidden = false;
    viewBoxInputs[0]?.focus();
  };
  const label = document.createElement("bdi");
  label.textContent = asset.label;
  title.replaceChildren(label);
  title.setAttribute("translate", "no");
  deepLink.href = window.location.href;
  deepLink.setAttribute("aria-label", i18n.t("asset.labelDeepLink", { label: asset.label }));
  projectLink.href = projectRouteHref(projectName);
  projectLink.setAttribute(
    "aria-label",
    i18n.t("asset.backTo", { name: projectLabel(projectName) }),
  );
  projectLink.title = i18n.t("asset.backTo", { name: isolate(projectLabel(projectName)) });
  overview.hidden = false;
  layersSection.hidden = false;
  const previewSizes = uniqueSortedSizes(asset);
  const defaultPreviewSize = "fit";
  const fitOption = document.createElement("option");
  fitOption.value = "fit";
  fitOption.textContent = previewSizeLabel("fit");
  fitOption.selected = true;
  previewSizeSelect.replaceChildren(
    fitOption,
    ...previewSizes.map((size) => {
      const option = document.createElement("option");
      option.value = String(size);
      option.textContent = previewSizeLabel(size);
      return option;
    }),
  );
  renderAssetPrimarySvg(primarySvg, asset, defaultPreviewSize);
  appState.activePrimaryLayerInteractionCleanup?.();
  const primaryInteractionState = { updateTooltip: () => {} };
  const layersController = renderAssetLayers(
    layersList,
    layerEditorPanel,
    layerActions,
    asset,
    (layerNumber, highlighted) => setPrimarySvgLayerHighlight(primarySvg, layerNumber, highlighted),
    (layerNumber) => {
      applyAssetLayerEdits(primarySvg.querySelector("svg"), asset.id);
      // A field such as rotation moves the selected element, so its handles and tooltip follow.
      if (layerNumber !== undefined && layerNumber === layersController.getSelectedLayer())
        primaryInteractionState.updateTooltip(layerNumber);
      syncSaveButton();
    },
    (layerNumber) => primaryInteractionState.updateTooltip(layerNumber),
    (layerNumbers) => setPrimarySvgMultiSelectHighlight(primarySvg, layerNumbers),
    () => {
      if (primarySvg.isConnected) renderAssetDetail(asset.id, presentation);
    },
    presentation,
  );
  const primaryInteraction = enablePrimaryLayerInteraction(
    primarySvg,
    primaryPreview,
    primaryTooltip,
    primaryHandles,
    primaryGuides,
    asset,
    layersController,
    primaryPoints,
    primaryShapeMode,
    primaryGrid,
    gridVisibilityToggle,
    gridSnapToggle,
    gridSizeInput,
    syncSaveButton,
  );
  primaryInteractionState.updateTooltip = primaryInteraction.updateTooltip;
  appState.activePrimaryLayerInteractionCleanup = primaryInteraction.cleanup;
  renderAssetColorList(colorsList, asset, (color, highlighted) => {
    const regions = setPrimarySvgColorHighlight(primarySvg, color, highlighted);
    highlightStatus.replaceChildren();
    if (highlighted && regions.length)
      appendTranslation(
        highlightStatus,
        translateMessage("asset.analysis.colorHighlight", {
          regions: describeSvgRegions(regions),
          color,
          layers: describeSvgLayers(regions),
        }),
      );
  });
  const projectPalette = normalizeProjectSteer(projectName).favoriteColors;
  renderStaticAssetColorList(
    projectColorsList,
    projectPalette,
    i18n.t("asset.analysis.noProjectFavorites"),
  );
  const renderCustomColors = () => {
    renderStaticAssetColorList(customColorsList, assetCustomColors.get(asset.id) || []);
  };
  const addCustomColor = () => {
    const color = customColorInput.value.toUpperCase();
    const colors = assetCustomColors.get(asset.id) || [];
    // The asset palette is a working list for this session; it isn't part of the SVG, so adding
    // a color doesn't leave the asset with unsaved changes.
    if (!colors.includes(color)) assetCustomColors.set(asset.id, [...colors, color]);
    renderCustomColors();
  };
  renderCustomColors();
  customColorForm.onsubmit = (event) => event.preventDefault();
  customColorAddButton.onclick = () => {
    if (customColorInput.showPicker) customColorInput.showPicker();
    else customColorInput.click();
  };
  customColorInput.onchange = addCustomColor;
  renderAssetDiagnostics(
    diagnostics,
    asset,
    () => {
      applyAssetAccessibility(primarySvg.querySelector("svg"), asset.id);
      assetModified.add(asset.id);
      syncSaveButton();
    },
    () => {
      const svg = primarySvg.querySelector("svg");
      const sourceSize = assetSourceSizeEdits.get(asset.id);
      if (svg && sourceSize) {
        svg.setAttribute("width", String(sourceSize.width));
        svg.setAttribute("height", String(sourceSize.height));
      }
      assetModified.add(asset.id);
      syncSaveButton();
    },
    presentation,
  );

  const showCanvasSize = (size) => {
    previewSizeSelect.value = String(size);
    setAssetPrimarySvgSize(primarySvg, asset, size);
    primaryCanvas.hidden = false;
    sizeGrid.hidden = true;
    previewSizeListToggle.setAttribute("aria-pressed", "false");
    setIconLabel(previewSizeListToggle, "grid-2x2", i18n.t("asset.preview.compareSizes"));
  };

  previewSizeSelect.onchange = () =>
    showCanvasSize(previewSizeSelect.value === "fit" ? "fit" : Number(previewSizeSelect.value));
  previewSizeListToggle.onclick = () => {
    const showingList = !sizeGrid.hidden;
    primaryCanvas.hidden = !showingList;
    sizeGrid.hidden = showingList;
    previewSizeListToggle.setAttribute("aria-pressed", String(!showingList));
    if (showingList)
      setIconLabel(previewSizeListToggle, "grid-2x2", i18n.t("asset.preview.compareSizes"));
    else setIconLabel(previewSizeListToggle, "square", i18n.t("asset.preview.backToCanvas"));
  };

  for (const size of previewSizes) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "size-preview-card";
    const pixels = formatPreviewPixels(size);
    card.setAttribute(
      "aria-label",
      i18n.t("asset.preview.showAtPixels", { label: asset.label, size: pixels }),
    );

    const displaySize = Math.min(size, 220);
    const frameSize = Math.max(displaySize + 32, 120);
    const frame = document.createElement("div");
    frame.className = "size-preview-frame";
    frame.style.setProperty("--frame-size", `${frameSize}px`);
    frame.style.setProperty("--img-size", `${displaySize}px`);

    const img = document.createElement("img");
    img.src = `../${asset.source}`;
    img.alt = i18n.t("asset.preview.assetAtPixels", { label: asset.label, size: pixels });

    const caption = document.createElement("p");
    caption.className = "size-preview-caption";
    caption.textContent = previewSizeLabel(size);

    frame.appendChild(img);
    card.appendChild(frame);
    card.appendChild(caption);
    card.addEventListener("click", () => showCanvasSize(size));
    sizeGrid.appendChild(card);
  }
}
