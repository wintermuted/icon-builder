import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
            <code translate="no" dir="ltr">
              {color}
            </code>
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

/** The smallest gap between an open color tooltip and the sides of the viewport, in pixels. */
const TOOLTIP_VIEWPORT_PADDING = 8;

/**
 * Shifts each color chip's tooltip in `list` sideways just enough to keep it inside the viewport,
 * and has `sizes` watch the chips and tooltips so it can run again when they change size.
 *
 * A tooltip opens from its chip's start edge, so near the end of a row it would run past the
 * screen. Reads layout sizes, which the hidden tooltips' `scale` doesn't change, so it runs
 * before a tooltip opens.
 */
function keepTooltipsOnScreen(list: HTMLElement, sizes: ResizeObserver) {
  const end = document.documentElement.clientWidth - TOOLTIP_VIEWPORT_PADDING;
  for (const chip of list.querySelectorAll<HTMLElement>(".project-icon-color")) {
    const tooltip = chip.querySelector<HTMLElement>(".project-icon-color-tooltip");
    if (!tooltip) continue;
    sizes.observe(chip);
    sizes.observe(tooltip);
    const start = chip.getBoundingClientRect().left + chip.clientLeft + tooltip.offsetLeft;
    const left = Math.max(TOOLTIP_VIEWPORT_PADDING, Math.min(start, end - tooltip.offsetWidth));
    tooltip.style.setProperty("--project-icon-color-tooltip-shift", `${left - start}px`);
  }
}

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
  // Tooltips are placed before they open, not as they open: a phone widens the page as soon as
  // an open tooltip runs past its screen, and doesn't narrow it again once the tooltip moves back.
  const list = useRef<HTMLDivElement>(null);
  const sizes = useRef<ResizeObserver>(null);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const place = () => keepTooltipsOnScreen(element, observer);
    const observer = new ResizeObserver(place);
    sizes.current = observer;
    observer.observe(element);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      sizes.current = null;
      window.removeEventListener("resize", place);
    };
  }, []);
  // The chips change with the data and the language, so place them again after every render.
  useLayoutEffect(() => {
    if (list.current && sizes.current) keepTooltipsOnScreen(list.current, sizes.current);
  });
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
        ref={list}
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
                <code className="project-icon-color-value" translate="no" dir="ltr">
                  {color}
                </code>
                <div className="project-icon-color-tooltip">
                  <p className="project-icon-color-tooltip-heading">
                    <span translate="no" dir="ltr">
                      {color}
                    </span>{" "}
                    · {t("colors.usedInProjects", { count: names.length })}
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
