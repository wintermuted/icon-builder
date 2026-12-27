import { parseSvgViewBox } from "../svg/geometry.js";
import { assetSourceSizeEdits, assetAccessibilityEdits } from "../svg/editor-state.js";
import { loadAssetSvgData } from "../svg/analysis.js";
import { createElement, type ReactNode } from "react";
import { EditableValue, PropertyList } from "@wm-asset-workflows/ui-components";
import type { EditorPresentation } from "./presentation.js";
import i18n from "../i18n/config.js";
import { activeLanguage } from "../i18n/format.js";
import { updateFieldDir } from "../i18n/markup.js";

/**
 * Formats a number in the active language without digit grouping, keeping at least
 * `minimumFractionDigits` and up to `maximumFractionDigits` decimal places (all by default).
 */
function formatNumber(value: number, minimumFractionDigits = 0, maximumFractionDigits = 20) {
  return new Intl.NumberFormat(activeLanguage(), {
    useGrouping: false,
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(value);
}

/** Returns a source width and height as text, such as `24 × 24`. */
function formatSourceSize(width: number, height: number) {
  return i18n.t("editor.sourceSize.value", {
    width: formatNumber(width),
    height: formatNumber(height),
  });
}

/**
 * Closes an inline diagnostics editor when Escape is pressed inside it, without letting the key
 * reach the canvas's own Escape handling.
 *
 * Replaces any earlier keydown handler on `editor`, so it can be called again on each render.
 *
 * @param editor - The editor element that receives the key.
 * @param close - Called to hide the editor and return focus to its pencil button.
 */
export function closeEditorOnEscape(editor: HTMLElement, close: () => void) {
  editor.onkeydown = (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
}

/** Returns a file size as text: in bytes below 1 KB, otherwise in kilobytes to 1 decimal place. */
function formatByteSize(bytes: number) {
  return bytes < 1024
    ? i18n.t("editor.diagnostics.bytes", { size: formatNumber(bytes) })
    : i18n.t("editor.diagnostics.kilobytes", { size: formatNumber(bytes / 1024, 1, 1) });
}

/**
 * Shows the asset's source size with an inline editor for its width and height, inserted into
 * `body` just before `root`.
 *
 * The size starts from any earlier edit, then the SVG's `width` and `height`, then its `viewBox`.
 * Applying the editor records the new size in `assetSourceSizeEdits`.
 *
 * @param body - The panel body to insert the summary and editor into.
 * @param root - The element in `body` the summary and editor are inserted before.
 * @param asset - The asset being edited.
 * @param data - The asset's SVG data, read for its `width`, `height` and `viewBox`.
 * @param onChange - Called when the user applies a new size, with its width and height in SVG
 * user units.
 * @param presentation - The presentation that mounts the React summary.
 */
export function renderAssetSourceSizeEditor(
  body,
  root,
  asset,
  data,
  onChange,
  presentation: EditorPresentation,
) {
  const sourceViewBox = parseSvgViewBox(data.viewBox);
  const sourceSize = assetSourceSizeEdits.get(asset.id) || {
    width: Number.isFinite(Number(data.width)) ? Number(data.width) : sourceViewBox?.[2],
    height: Number.isFinite(Number(data.height)) ? Number(data.height) : sourceViewBox?.[3],
  };
  assetSourceSizeEdits.set(asset.id, sourceSize);
  const summary = document.createElement("div");
  summary.style.display = "contents";
  summary.dataset.sourceSizeSummary = "";
  const formattedValue =
    Number.isFinite(sourceSize.width) && Number.isFinite(sourceSize.height)
      ? formatSourceSize(sourceSize.width, sourceSize.height)
      : i18n.t("editor.notDefined");

  const editor = document.createElement("div");
  editor.className = "asset-accessibility-editor";
  editor.dataset.sourceSizeEditor = "";
  editor.hidden = true;
  const form = document.createElement("form");
  const heading = document.createElement("strong");
  heading.textContent = i18n.t("editor.sourceSize.edit");
  const widthInput = document.createElement("input");
  const heightInput = document.createElement("input");
  for (const [input, name] of [
    [widthInput, i18n.t("editor.sourceSize.widthInput")],
    [heightInput, i18n.t("editor.sourceSize.heightInput")],
  ]) {
    input.type = "number";
    input.dir = "ltr";
    input.min = "0.01";
    input.step = "0.01";
    input.required = true;
    input.setAttribute("aria-label", name);
  }
  const widthLabel = document.createElement("label");
  widthLabel.textContent = i18n.t("editor.sourceSize.width");
  widthLabel.appendChild(widthInput);
  const heightLabel = document.createElement("label");
  heightLabel.textContent = i18n.t("editor.sourceSize.height");
  heightLabel.appendChild(heightInput);
  const actions = document.createElement("div");
  actions.className = "asset-accessibility-actions";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = i18n.t("editor.cancel");
  const apply = document.createElement("button");
  apply.type = "submit";
  apply.textContent = i18n.t("editor.apply");
  actions.append(cancel, apply);
  form.append(heading, widthLabel, heightLabel, actions);
  editor.appendChild(form);
  presentation.mount(
    summary,
    createElement(EditableValue, {
      label: i18n.t("editor.sourceSize.label"),
      value: formattedValue,
      editLabel: i18n.t("editor.sourceSize.edit"),
      className: "asset-accessibility-summary",
      editButtonProps: { className: "asset-accessibility-edit" },
      onEdit: () => {
        widthInput.value = Number.isFinite(sourceSize.width) ? String(sourceSize.width) : "";
        heightInput.value = Number.isFinite(sourceSize.height) ? String(sourceSize.height) : "";
        editor.hidden = false;
        widthInput.focus();
      },
    }),
  );
  let value: HTMLElement;
  presentation.afterMount(() => {
    const code = summary.querySelector("code");
    if (!code) throw new Error("Source size summary did not mount.");
    value = code;
  });
  body.insertBefore(summary, root);
  body.insertBefore(editor, root);
  const closeEditor = () => {
    editor.hidden = true;
    summary.querySelector("button")?.focus();
  };
  cancel.addEventListener("click", closeEditor);
  closeEditorOnEscape(editor, closeEditor);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const next = { width: Number(widthInput.value), height: Number(heightInput.value) };
    assetSourceSizeEdits.set(asset.id, next);
    value.textContent = formatSourceSize(next.width, next.height);
    onChange?.(next);
    closeEditor();
  });
}

/**
 * Shows an asset's structural diagnostics, with editors for its accessible title, description
 * and source size, once its SVG data loads.
 *
 * Shows "Loading..." until then, and skips the update if `root` was detached, reused for another
 * asset or the presentation was cleared in the meantime. The editors are inserted into `root`'s
 * parent before `root`, replacing ones from an earlier render.
 *
 * @param root - The element the diagnostics list is rendered into.
 * @param asset - The asset to describe.
 * @param onAccessibilityChange - Called when the user applies a new accessible title and
 * description, which are trimmed and may be empty.
 * @param onSourceSizeChange - Called when the user applies a new source width and height.
 * @param presentation - The presentation that mounts the React content.
 */
export function renderAssetDiagnostics(
  root,
  asset,
  onAccessibilityChange,
  onSourceSizeChange,
  presentation: EditorPresentation,
) {
  const revision = presentation.revision;
  root.textContent = i18n.t("editor.loading");
  root.dataset.assetId = asset.id;

  loadAssetSvgData(asset.source)
    .then((data) => {
      if (
        !root.isConnected ||
        root.dataset.assetId !== asset.id ||
        revision !== presentation.revision
      )
        return;
      presentation.batch(() => {
        root.textContent = "";
        const accessibility = assetAccessibilityEdits.get(asset.id) || {
          title: data.accessibleName === "Not defined" ? "" : data.accessibleName,
          description: data.description === "Not defined" ? "" : data.description,
        };
        assetAccessibilityEdits.set(asset.id, accessibility);
        const body = root.parentElement;
        body
          ?.querySelectorAll("[data-accessibility-editor]")
          .forEach((element) => element.remove());
        body
          ?.querySelectorAll("[data-source-size-editor], [data-source-size-summary]")
          .forEach((element) => element.remove());
        if (body)
          renderAssetSourceSizeEditor(body, root, asset, data, onSourceSizeChange, presentation);
        const summary = document.createElement("div");
        summary.style.display = "contents";
        summary.dataset.accessibilityEditor = "";

        const editor = document.createElement("div");
        editor.className = "asset-accessibility-editor";
        editor.dataset.accessibilityEditor = "";
        editor.hidden = true;
        const form = document.createElement("form");
        const heading = document.createElement("strong");
        heading.textContent = i18n.t("editor.accessibility.heading");
        const titleLabel = document.createElement("label");
        titleLabel.textContent = i18n.t("editor.accessibility.title");
        const titleInput = document.createElement("input");
        titleInput.type = "text";
        titleInput.setAttribute("aria-label", i18n.t("editor.accessibility.title"));
        titleInput.addEventListener("input", () => updateFieldDir(titleInput));
        titleLabel.appendChild(titleInput);
        const descriptionLabel = document.createElement("label");
        descriptionLabel.textContent = i18n.t("editor.accessibility.description");
        const descriptionInput = document.createElement("textarea");
        descriptionInput.rows = 2;
        descriptionInput.setAttribute(
          "aria-label",
          i18n.t("editor.accessibility.descriptionInput"),
        );
        descriptionInput.addEventListener("input", () => updateFieldDir(descriptionInput));
        descriptionLabel.appendChild(descriptionInput);
        const actions = document.createElement("div");
        actions.className = "asset-accessibility-actions";
        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.textContent = i18n.t("editor.cancel");
        const applyButton = document.createElement("button");
        applyButton.type = "submit";
        applyButton.textContent = i18n.t("editor.apply");
        actions.append(cancelButton, applyButton);
        form.append(heading, titleLabel, descriptionLabel, actions);
        editor.appendChild(form);
        presentation.mount(
          summary,
          createElement(EditableValue, {
            label: i18n.t("editor.accessibility.label"),
            value: accessibility.title || i18n.t("editor.accessibility.empty"),
            valueProps: accessibility.title ? { translate: "no", dir: "auto" } : undefined,
            editLabel: i18n.t("editor.accessibility.edit"),
            className: "asset-accessibility-summary",
            editButtonProps: { className: "asset-accessibility-edit" },
            onEdit: () => {
              titleInput.value = accessibility.title;
              descriptionInput.value = accessibility.description;
              updateFieldDir(titleInput);
              updateFieldDir(descriptionInput);
              editor.hidden = false;
              titleInput.focus();
            },
          }),
        );
        let summaryValue: HTMLElement;
        presentation.afterMount(() => {
          const code = summary.querySelector("code");
          if (!code) throw new Error("Accessibility summary did not mount.");
          summaryValue = code;
        });
        body?.insertBefore(summary, root);
        body?.insertBefore(editor, root);

        const closeEditor = () => {
          editor.hidden = true;
          summary.querySelector("button")?.focus();
        };
        cancelButton.addEventListener("click", closeEditor);
        closeEditorOnEscape(editor, closeEditor);
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const next = {
            title: titleInput.value.trim(),
            description: descriptionInput.value.trim(),
          };
          assetAccessibilityEdits.set(asset.id, next);
          summaryValue.textContent = next.title || i18n.t("editor.accessibility.empty");
          // The title is the user's data, so it keeps its own direction; the empty message follows the page.
          if (next.title) {
            summaryValue.setAttribute("translate", "no");
            summaryValue.setAttribute("dir", "auto");
          } else {
            summaryValue.removeAttribute("translate");
            summaryValue.removeAttribute("dir");
          }
          onAccessibilityChange?.(next);
          closeEditor();
        });
        const diagnostics: [string, ReactNode][] = [
          [
            i18n.t("editor.diagnostics.elements"),
            i18n.t("editor.diagnostics.elementCount", { count: data.paintLayerCount }),
          ],
          [
            i18n.t("editor.diagnostics.elementOrder"),
            i18n.t("editor.diagnostics.elementOrderValue"),
          ],
          [
            i18n.t("editor.diagnostics.topmostElement"),
            data.paintLayerCount
              ? createElement("span", { translate: "no", dir: "ltr" }, data.topmostLayer)
              : i18n.t("editor.none"),
          ],
          [
            i18n.t("editor.diagnostics.paths"),
            i18n.t("editor.diagnostics.pathCount", {
              total: data.pathCount,
              closed: data.closedPathCount,
              open: data.pathCount - data.closedPathCount,
            }),
          ],
          [i18n.t("editor.diagnostics.pathSubpaths"), formatNumber(data.pathSubpathCount)],
          [i18n.t("editor.diagnostics.pathCommands"), formatNumber(data.pathCommandCount)],
          [
            i18n.t("editor.diagnostics.groups"),
            data.groupCount
              ? i18n.t("editor.diagnostics.groupCount", {
                  count: data.groupCount,
                  depth: data.maxGroupDepth,
                })
              : i18n.t("editor.none"),
          ],
          [i18n.t("editor.diagnostics.effects"), data.effects],
          [i18n.t("editor.diagnostics.fileSize"), formatByteSize(data.byteSize)],
        ];
        presentation.mount(
          root,
          createElement(PropertyList, {
            items: diagnostics.map(([label, value]) => ({ key: label, label, value })),
            gap: "0.45rem 0.9rem",
          }),
        );
        presentation.afterMount(() => {
          if (typeof lucide !== "undefined") lucide.createIcons();
        });
      });
    })
    .catch((error) => {
      console.error("Failed to render asset diagnostics", error);
      if (
        root.isConnected &&
        root.dataset.assetId === asset.id &&
        revision === presentation.revision
      )
        root.textContent = i18n.t("editor.diagnostics.unavailable");
    });
}
