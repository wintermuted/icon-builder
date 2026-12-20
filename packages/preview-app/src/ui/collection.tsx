import type { DragEventHandler, ReactNode } from "react";
import { buildProjectAssets, projectRouteHref, primaryProjectAsset } from "../project/model.js";
import { appState } from "../app-state.js";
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
  return (
    <section id="logos">
      <div className="logos-section-header">
        <h2 className="logos-section-title">Projects</h2>
        <button
          id="new-project-btn"
          type="button"
          className="btn btn-sm btn-primary"
          onClick={onNewProject}
        >
          <Icon name="Plus" />
          New Project
        </button>
      </div>
      <div id="logo-groups" className="logo-groups logo-groups--project" aria-label="Project list">
        {Array.from(buildProjectAssets(appState.assetData), ([name, assets]) => {
          const asset = primaryProjectAsset(name, assets);
          return (
            <section key={name} className="logo-group">
              <div className="logo-group-header">
                <h4>
                  <a className="project-title-link" href={projectRouteHref(name)}>
                    {name}
                  </a>
                </h4>
                <p>
                  {assets.length} item{assets.length === 1 ? "" : "s"}
                </p>
              </div>
              {asset ? (
                <ResponsiveGrid className="asset-grid">
                  <PreviewCard
                    preview={
                      <PreviewSurface className="logo-frame">
                        <a
                          className="project-icon-link"
                          href={projectRouteHref(name)}
                          aria-label={`Open project page for ${name}`}
                        >
                          <img src={`../${asset.source}`} alt={asset.label} />
                        </a>
                      </PreviewSurface>
                    }
                  />
                </ResponsiveGrid>
              ) : (
                <EmptyState className="project-empty-state">
                  <a href={projectRouteHref(name)} className="project-empty-cta">
                    <Icon name="ImagePlus" />
                    <span>Add first asset</span>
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
  const href = `#asset/${encodeURIComponent(asset.id)}`;
  const copyLink = async () => {
    const url = new URL(window.location.href);
    url.hash = href;
    try {
      await navigator.clipboard.writeText(url.href);
      showToast("Asset link copied.");
    } catch {
      showToast("Unable to copy asset link.");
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
              draggable={previewDrag ? false : undefined}
            />
          </PreviewSurface>
        </a>
      }
      title={asset.label}
      titleHref={href}
      footer={
        <div className="asset-tile-footer">
          <p>{asset.id}</p>
          <div className="asset-tile-actions">
            {onFavoriteChange && (
              <IconActionButton
                className="asset-favorite-toggle btn btn-sm"
                icon="Star"
                data-favorite-asset={asset.id}
                aria-pressed={favorite}
                label={`${favorite ? "Remove" : "Add"} ${asset.label} ${favorite ? "from" : "to"} favorites`}
                onClick={onFavoriteChange}
              />
            )}
            <IconActionButton
              className="asset-copy-link btn btn-sm"
              icon="Copy"
              label={`Copy ${asset.label} deep link`}
              title="Copy asset deep link"
              onClick={copyLink}
            />
          </div>
        </div>
      }
    >
      <div className="asset-colors" aria-label={`Colors used in ${asset.label}`}>
        <span className="asset-colors-label">Colors</span>
        <AssetPalette asset={asset} />
      </div>
      {children}
    </PreviewCard>
  );
}
