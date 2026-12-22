import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { activeLanguage, compareText } from "../i18n/format.js";
import { collectColorUsageAcrossAssets } from "../project/icon-colors.js";
import {
  projectForAsset,
  projectLabel,
  projectRouteHref,
  projectTranslate,
} from "../project/model.js";
import {
  EmptyState,
  Icon,
  ResourceLinkList,
  StatusMessage,
} from "@wm-asset-workflows/ui-components";

/**
 * Shows the project's favorite colors with a remove button for each, or an empty state.
 *
 * `onRemove` is awaited, and the color's button stays disabled until it settles.
 */
export function FavoriteColors({
  favorites,
  onRemove,
}: {
  favorites: string[];
  onRemove(color: string): Promise<void>;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <>
      <div id="project-favorite-colors" className="project-favorite-colors">
        {favorites.map((color) => (
          <div key={color} className="project-favorite-color">
            <span
              className="project-favorite-color-swatch"
              style={{ "--favorite-color": color } as React.CSSProperties}
              aria-hidden="true"
            />
            <code translate="no">{color}</code>
            <button
              type="button"
              className="project-favorite-color-remove"
              aria-label={t("colors.removeFavorite", { color })}
              title={t("colors.removeColor")}
              disabled={busy === color}
              onClick={async () => {
                setBusy(color);
                try {
                  await onRemove(color);
                } finally {
                  setBusy(null);
                }
              }}
            >
              <Icon name="X" />
            </button>
          </div>
        ))}
      </div>
      <EmptyState
        id="project-favorite-colors-empty"
        className="project-favorite-colors-empty"
        compact
        hidden={!!favorites.length}
      >
        {t("colors.favoritesEmpty")}
      </EmptyState>
    </>
  );
}

/** The colors found across all assets, with the projects and assets that use each one. */
type ColorUsage = Awaited<ReturnType<typeof collectColorUsageAcrossAssets>>;
/**
 * Shows the colors used in a project's icons, each with a tooltip linking to every project
 * that uses it.
 *
 * Colors are uppercased and sorted. Assets whose colors could not be read are listed.
 */
export function ProjectIconColors({ projectName }: { projectName: string }) {
  const { t } = useTranslation();
  const [data, setData] = useState<ColorUsage | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    collectColorUsageAcrossAssets().then(
      (result) => {
        if (active) setData(result);
      },
      (reason) => {
        console.error("Project colors unavailable", reason);
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [projectName]);
  const colors = new Set<string>();
  for (const entry of data?.entries || []) {
    if (projectForAsset(entry.asset) === projectName)
      for (const color of entry.colors) colors.add(color.toUpperCase());
  }
  return (
    <div className="project-icon-colors">
      <h5 id="project-icon-colors-heading" className="project-icon-colors-heading">
        {t("colors.iconColorsHeading")}
      </h5>
      <div
        id="project-icon-colors-list"
        className="project-icon-colors-list"
        aria-labelledby="project-icon-colors-heading"
      >
        {Array.from(colors)
          .sort()
          .map((color) => {
            const projects = data?.usage.get(color)?.projects;
            const names = Array.from(projects?.keys() || []).sort(compareText);
            return (
              <div key={color} className="project-icon-color">
                <span
                  className="project-icon-color-swatch"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <code className="project-icon-color-value" translate="no">
                  {color}
                </code>
                <div className="project-icon-color-tooltip">
                  <p className="project-icon-color-tooltip-heading">
                    <span translate="no">{color}</span> ·{" "}
                    {t("colors.usedInProjects", { count: names.length })}
                  </p>
                  <ResourceLinkList
                    className="project-icon-color-tooltip-links"
                    items={names.map((name) => {
                      const count = projects?.get(name)?.length || 0;
                      return {
                        href: projectRouteHref(name),
                        label: <span translate={projectTranslate(name)}>{projectLabel(name)}</span>,
                        metadata: (
                          <span className="project-icon-color-tooltip-count">
                            {t("colors.iconCount", { count })}
                          </span>
                        ),
                      };
                    })}
                  />
                </div>
              </div>
            );
          })}
      </div>
      {!!data?.failedAssets.length && (
        <StatusMessage className="project-icon-colors-failed">
          <Trans
            i18nKey="colors.failedAssets"
            count={data.failedAssets.length}
            values={{
              labels: new Intl.ListFormat(activeLanguage(), { type: "unit" }).format(
                data.failedAssets.map((asset) => asset.label),
              ),
            }}
            components={[<span key="data" translate="no" />]}
          />
        </StatusMessage>
      )}
      {error || !data ? (
        <StatusMessage
          id="project-icon-colors-empty"
          className="project-icon-colors-empty"
          hidden={!!colors.size}
        >
          {error ? t("colors.unavailable") : t("colors.loading")}
        </StatusMessage>
      ) : (
        <EmptyState
          id="project-icon-colors-empty"
          className="project-icon-colors-empty"
          compact
          hidden={!!colors.size}
        >
          {t("colors.empty")}
        </EmptyState>
      )}
    </div>
  );
}
