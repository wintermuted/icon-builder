import {
  ActionGroup,
  EditorSidebar,
  EditableValue,
  FormField,
  Icon,
  IconActionButton,
  StatusMessage,
} from "@wm-asset-workflows/ui-components";
import { useTranslation } from "react-i18next";

/** Shows the asset detail page's left sidebar: the color palettes and SVG diagnostics. */
export function AnalysisPanel() {
  const { t } = useTranslation();
  const viewBoxFields = {
    x: { label: t("asset.analysis.viewBoxX"), ariaLabel: t("asset.analysis.viewBoxXLabel") },
    y: { label: t("asset.analysis.viewBoxY"), ariaLabel: t("asset.analysis.viewBoxYLabel") },
    width: {
      label: t("asset.analysis.viewBoxWidth"),
      ariaLabel: t("asset.analysis.viewBoxWidthLabel"),
    },
    height: {
      label: t("asset.analysis.viewBoxHeight"),
      ariaLabel: t("asset.analysis.viewBoxHeightLabel"),
    },
  };
  return (
    <EditorSidebar side="left" label={t("asset.analysis.label")}>
      <details
        id="asset-detail-colors-section"
        className="asset-detail-colors asset-detail-disclosure project-collapsible-card"
        open
      >
        <summary>
          <h4 id="asset-detail-colors-heading">{t("asset.analysis.colors")}</h4>
          <Icon name="ChevronDown" />
        </summary>
        <div className="asset-detail-disclosure-body" aria-labelledby="asset-detail-colors-heading">
          <div className="asset-color-group">
            <span className="asset-color-group-label">{t("asset.analysis.assetPalette")}</span>
            <div className="asset-palette-row">
              <div id="asset-detail-colors" className="asset-colors-list" aria-live="polite" />
              <div id="asset-custom-colors" className="asset-colors-list" />
              <form id="asset-custom-color-form" className="asset-custom-color-form">
                {/* Hidden: the add button opens its picker, so only the button takes focus. */}
                <input
                  id="asset-custom-color-input"
                  className="asset-custom-color-picker"
                  type="color"
                  defaultValue="#257375"
                  tabIndex={-1}
                  aria-hidden="true"
                />
                <IconActionButton
                  id="asset-custom-color-add"
                  className="asset-color-add-button"
                  icon="Plus"
                  label={t("asset.analysis.addPaletteColor")}
                />
              </form>
            </div>
          </div>
          <div className="asset-color-group">
            <span className="asset-color-group-label">{t("asset.analysis.projectPalette")}</span>
            <div id="asset-project-colors" className="asset-colors-list" />
          </div>
          <StatusMessage
            id="asset-color-highlight-status"
            className="asset-color-highlight-status"
          />
        </div>
      </details>
      <details
        className="asset-detail-diagnostics asset-detail-disclosure project-collapsible-card"
        open
      >
        <summary>
          <h4 id="asset-detail-diagnostics-heading">{t("asset.analysis.diagnostics")}</h4>
          <Icon name="ChevronDown" />
        </summary>
        <div
          className="asset-detail-disclosure-body"
          aria-labelledby="asset-detail-diagnostics-heading"
        >
          <EditableValue
            className="asset-viewbox-summary"
            label={t("asset.analysis.viewBox")}
            value={t("asset.analysis.loading")}
            valueProps={{ id: "asset-viewbox-value" }}
            editLabel={t("asset.analysis.editViewBox")}
            editButtonProps={{ id: "asset-viewbox-edit", className: "asset-viewbox-edit" }}
          />
          <div id="asset-viewbox-editor" className="asset-viewbox-editor" hidden>
            <form id="asset-viewbox-form">
              <strong>{t("asset.analysis.editViewBox")}</strong>
              {(["x", "y", "width", "height"] as const).map((name) => (
                <FormField
                  key={name}
                  controlId={`asset-viewbox-${name}`}
                  className="asset-viewbox-field"
                  label={viewBoxFields[name].label}
                  inline
                >
                  <input
                    id={`asset-viewbox-${name}`}
                    type="number"
                    dir="ltr"
                    step="0.01"
                    min={name === "width" || name === "height" ? "0.01" : undefined}
                    aria-label={viewBoxFields[name].ariaLabel}
                  />
                </FormField>
              ))}
              <ActionGroup
                className="asset-viewbox-actions"
                gap="0.4rem"
                align="stretch"
                justify="flex-end"
                wrap={false}
              >
                <button type="button" id="asset-viewbox-cancel">
                  {t("asset.analysis.cancel")}
                </button>
                <button type="submit">{t("asset.analysis.apply")}</button>
              </ActionGroup>
            </form>
          </div>
          <div id="asset-detail-diagnostics" />
        </div>
      </details>
    </EditorSidebar>
  );
}

/** Shows the asset detail page's right sidebar: the element list, actions and editor. */
export function LayerPanel() {
  const { t } = useTranslation();
  return (
    <EditorSidebar side="right" label={t("asset.layers.label")}>
      <details
        id="asset-detail-layers-section"
        className="asset-detail-layers asset-detail-disclosure project-collapsible-card"
        open
      >
        <summary>
          <h4 id="asset-detail-layers-heading">{t("asset.layers.heading")}</h4>
          <span>{t("asset.layers.order")}</span>
          <Icon name="ChevronDown" />
        </summary>
        <div className="asset-detail-disclosure-body" aria-labelledby="asset-detail-layers-heading">
          <div id="asset-layer-actions" className="asset-layer-actions" hidden />
          <ol id="asset-detail-layers" reversed aria-live="polite" />
          <div id="asset-layer-editor-panel" className="asset-layer-editor-panel" hidden />
        </div>
      </details>
    </EditorSidebar>
  );
}
