import type { DragEventHandler, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  buildProjectAssets,
  projectLabel,
  projectRouteHref,
  projectTranslate,
  primaryProjectAsset,
} from "../project/model.js";
import { appState } from "../app-state.js";
import { isolateValue } from "../i18n/markup.js";
import {
  EmptyState,
  Icon,
  IconActionButton,
  PreviewCard,
  PreviewSurface,
  ResponsiveGrid,
} from "@wm-asset-workflows/ui-components";
import { AssetPalette } from "./palette.js";
import { showToast } from "../app-shell.js";
import type { Asset } from "../types.js";

/**
 * Shows every project with its item count and primary asset, and a button that calls
 * `onNewProject` when the user wants to create a project.
 */
export function Collection({ onNewProject }: { onNewProject(): void }) {
  const { t } = useTranslation();
  return (
    <section id="logos">
      <div className="logos-section-header">
        <h2 className="logos-section-title">{t("home.projects")}</h2>
        <button
          id="new-project-btn"
          type="button"
          className="btn btn-sm btn-primary"
          onClick={onNewProject}
        >
          <Icon name="Plus" />
          {t("home.newProject")}
        </button>
      </div>
      <div
        id="logo-groups"
        className="logo-groups logo-groups--project"
        aria-label={t("home.projectList")}
      >
        {Array.from(buildProjectAssets(appState.assetData), ([name, assets]) => {
          const asset = primaryProjectAsset(name, assets);
          return (
            <section key={name} className="logo-group">
              <div className="logo-group-header">
                <h4>
                  <a
                    className="project-title-link"
                    href={projectRouteHref(name)}
                    translate={projectTranslate(name)}
                  >
                    <bdi>{projectLabel(name)}</bdi>
                  </a>
                </h4>
                <p>{t("home.itemCount", { count: assets.length })}</p>
              </div>
              {asset ? (
                <ResponsiveGrid className="asset-grid">
                  <PreviewCard
                    preview={
                      <PreviewSurface className="logo-frame">
                        <a
                          className="project-icon-link"
                          href={projectRouteHref(name)}
                          aria-label={t("home.openProject", { name: projectLabel(name) })}
                        >
                          <img src={`../${asset.source}`} alt={asset.label} translate="no" />
                        </a>
                      </PreviewSurface>
                    }
                  />
                </ResponsiveGrid>
              ) : (
                <EmptyState className="project-empty-state">
                  <a href={projectRouteHref(name)} className="project-empty-cta">
                    <Icon name="ImagePlus" />
                    <span>{t("home.addFirstAsset")}</span>
                  </a>
                </EmptyState>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Shows an asset's preview, label, ID and colors, with buttons to copy its deep link and,
 * when `onFavoriteChange` is given, to toggle it as a favorite.
 *
 * `previewDrag` makes the preview draggable with the given handlers. `children` is shown below
 * the colors.
 */
export function AssetCard({
  asset,
  favorite = false,
  onFavoriteChange,
  previewDrag,
  children,
}: {
  asset: Asset;
  favorite?: boolean;
  onFavoriteChange?(): void;
  previewDrag?: {
    onDragStart: DragEventHandler<HTMLAnchorElement>;
    onDragEnd(): void;
  };
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const href = `#asset/${encodeURIComponent(asset.id)}`;
  const favoriteKey = favorite ? "home.assetCard.removeFavorite" : "home.assetCard.addFavorite";
  const copyLink = async () => {
    const url = new URL(window.location.href);
    url.hash = href;
    try {
      await navigator.clipboard.writeText(url.href);
      showToast(t("home.assetCard.linkCopied"));
    } catch {
      showToast(t("home.assetCard.linkCopyFailed"));
    }
  };
  return (
    <PreviewCard
      preview={
        <a
          className="asset-preview-link"
          href={href}
          draggable={previewDrag ? true : undefined}
          {...previewDrag}
        >
          <PreviewSurface className="logo-frame">
            <img
              src={`../${asset.source}`}
              alt={asset.label}
              translate="no"
              draggable={previewDrag ? false : undefined}
            />
          </PreviewSurface>
        </a>
      }
      title={<bdi translate="no">{asset.label}</bdi>}
      titleHref={href}
      footer={
        <div className="asset-tile-footer">
          <p translate="no">
            <span dir="ltr">{asset.id}</span>
          </p>
          <div className="asset-tile-actions">
            {onFavoriteChange && (
              <IconActionButton
                className="asset-favorite-toggle btn btn-sm"
                icon="Star"
                data-favorite-asset={asset.id}
                aria-pressed={favorite}
                label={t(favoriteKey, { label: asset.label })}
                title={t(favoriteKey, { label: isolateValue(asset.label) })}
                onClick={onFavoriteChange}
              />
            )}
            <IconActionButton
              className="asset-copy-link btn btn-sm"
              icon="Copy"
              label={t("home.assetCard.copyLink", { label: asset.label })}
              title={t("home.assetCard.copyLinkTitle")}
              onClick={copyLink}
            />
          </div>
        </div>
      }
    >
      <div className="asset-colors">
        <span className="asset-colors-label">{t("home.assetCard.colors")}</span>
        <AssetPalette asset={asset} />
      </div>
      {children}
    </PreviewCard>
  );
}
