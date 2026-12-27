import { useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { EditorPortals, EditorPresentation } from "../editor/presentation.js";
import { appState } from "../app-state.js";
import { renderAssetDetail } from "../views/asset-detail.js";
import {
  isCopilotCanvas,
  prepareCanvasAsset,
  releaseCanvasAsset,
  discardCanvasDraft,
} from "../copilot-canvas.js";
import { showToast } from "../app-shell.js";
import { errorMessage } from "../server-errors.js";
import i18n from "../i18n/config.js";
import { AnalysisPanel, LayerPanel } from "./editor-panels.js";
import {
  ActionGroup,
  FormField,
  Icon,
  PageHeader,
  renderMessage,
  ResponsiveGrid,
  ToggleButton,
} from "@wm-asset-workflows/ui-components";

/**
 * Shows the asset detail page for the asset with `assetId`: the canvas, analysis and element
 * panels, and save actions. In the Copilot canvas, also offers copying the SVG and discarding the
 * draft, and shows an error if the asset can't be prepared.
 */
export function AssetPage({ assetId }: { assetId: string }) {
  const { language } = useTranslation().i18n;
  // The editor's panels are rendered imperatively in the language active at the time, so a new
  // language renders a new editor, with a new presentation, rather than redrawing into the old one.
  // Unsaved edits are kept by asset, so they carry over, as they do between assets.
  return <AssetEditor key={language} assetId={assetId} />;
}

/** Shows the asset detail page described by {@link AssetPage}, in the current language. */
function AssetEditor({ assetId }: { assetId: string }) {
  const { t } = useTranslation();
  const [presentation] = useState(() => new EditorPresentation());
  const [failure, setFailure] = useState("");
  useLayoutEffect(() => {
    let cancelled = false;
    if (isCopilotCanvas) {
      void prepareCanvasAsset(assetId)
        .then((prepared) => {
          if (!cancelled && prepared) renderAssetDetail(assetId, presentation);
        })
        .catch((error) => {
          if (!cancelled) setFailure(errorMessage(error, i18n.t("asset.prepareFailed")));
        });
    } else renderAssetDetail(assetId, presentation);
    return () => {
      cancelled = true;
      releaseCanvasAsset();
      appState.activePrimaryLayerInteractionCleanup?.();
      appState.activePrimaryLayerInteractionCleanup = null;
      presentation.dispose();
    };
  }, [assetId, presentation]);
  if (failure)
    return (
      <section role="alert">
        <p>{renderMessage(failure)}</p>
        <a href="#logos">{t("asset.backToProjects")}</a>
      </section>
    );
  return (
    <section id="asset-detail" className="asset-detail-page">
      <EditorPortals presentation={presentation} />
      <PageHeader
        className="project-detail-header"
        titleRowClassName="project-detail-title-row"
        title={t("asset.pageTitle")}
        titleId="asset-detail-title"
        leading={
          <a
            id="asset-project-link"
            href="#logos"
            className="project-title-action"
            aria-label={t("asset.backToAllAssets")}
            title={t("asset.backToAllAssets")}
          >
            <Icon name="ArrowLeft" />
          </a>
        }
        actions={
          <>
            {isCopilotCanvas && (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    const svg = document.querySelector("#asset-primary-svg svg");
                    if (svg)
                      void navigator.clipboard
                        .writeText(new XMLSerializer().serializeToString(svg))
                        .then(() => showToast(t("asset.copiedSvg")))
                        .catch(() => showToast(t("asset.copySvgFailed")));
                  }}
                >
                  {t("asset.copySvg")}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    void discardCanvasDraft().catch((error) =>
                      showToast(errorMessage(error, t("asset.discardFailed"))),
                    );
                  }}
                >
                  {t("asset.discardDraft")}
                </button>
              </>
            )}
            <a
              id="asset-deep-link"
              className="project-deep-link"
              href={`#asset/${encodeURIComponent(assetId)}`}
              title={t("asset.deepLink")}
              aria-label={t("asset.deepLink")}
            >
              <Icon name="Link" />
            </a>
            <button
              id="asset-save-button"
              type="button"
              className="btn btn-sm btn-primary"
              disabled
              title={t("asset.saveTitle")}
            >
              <Icon name="Save" />
              {t("asset.save")}
            </button>
          </>
        }
      />
      <div id="asset-detail-overview" className="asset-detail-overview">
        <AnalysisPanel />
        <div id="asset-primary-preview" className="asset-primary-preview">
          <ActionGroup className="asset-preview-toolbar" justify="center">
            <label htmlFor="asset-preview-size-select">{t("asset.preview.canvasSize")}</label>
            <select
              id="asset-preview-size-select"
              className="wm-input"
              aria-label={t("asset.preview.canvasSizeLabel")}
            />
            <ToggleButton id="asset-preview-size-list-toggle" pressed={false} icon="Grid2x2">
              {t("asset.preview.compareSizes")}
            </ToggleButton>
            <ToggleButton id="asset-grid-visibility-toggle" pressed={false}>
              {t("asset.preview.showGrid")}
            </ToggleButton>
            <ToggleButton id="asset-grid-snap-toggle" pressed={false}>
              {t("asset.preview.snapToGrid")}
            </ToggleButton>
            <FormField
              className="asset-grid-size-control"
              controlId="asset-grid-size-input"
              label={t("asset.preview.gridSpacing")}
              inline
            >
              <input
                id="asset-grid-size-input"
                type="number"
                dir="ltr"
                min="1"
                step="1"
                defaultValue="8"
                aria-label={t("asset.preview.gridSpacingLabel")}
              />
            </FormField>
          </ActionGroup>
          <div id="asset-primary-canvas" className="asset-primary-canvas">
            <figure
              id="asset-primary-svg"
              className="asset-primary-svg"
              aria-label={t("asset.preview.label")}
            />
            <div id="asset-primary-guides" className="asset-primary-guides" hidden />
            <output id="asset-primary-tooltip" className="asset-primary-tooltip" hidden />
            <div id="asset-primary-handles" className="asset-primary-handles" hidden />
            <div id="asset-primary-points" className="asset-primary-points" hidden />
            <div id="asset-primary-grid" className="asset-primary-grid" hidden />
            <output id="asset-primary-shape-mode" className="asset-primary-shape-mode" hidden />
          </div>
          <ResponsiveGrid
            id="asset-size-grid"
            className="asset-size-grid"
            minItemWidth="108px"
            gap="0.65rem"
            mode="auto-fill"
            hidden
            aria-label={t("asset.preview.allSizes")}
          />
        </div>
        <LayerPanel />
      </div>
    </section>
  );
}
