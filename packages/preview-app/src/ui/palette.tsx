import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { loadAssetColors } from "../svg/analysis.js";
import type { Asset } from "../types.js";

/** Shows a swatch for each explicit color in an asset's SVG source, or a status message. */
export function AssetPalette({ asset }: { asset: Asset }) {
  const { t } = useTranslation();
  const [colors, setColors] = useState<string[]>([]);
  const [status, setStatus] = useState<"loading" | "none" | "unavailable" | "">("loading");
  useEffect(() => {
    let active = true;
    loadAssetColors(asset.source).then(
      (result) => {
        if (!active) return;
        setColors(result);
        setStatus(result.length ? "" : "none");
      },
      (error) => {
        console.error("Asset colors unavailable", error);
        if (active) setStatus("unavailable");
      },
    );
    return () => {
      active = false;
    };
  }, [asset.source]);
  return (
    <div className="asset-colors-list">
      {status === "loading"
        ? t("colors.paletteLoading")
        : status === "none"
          ? t("colors.paletteNone")
          : status === "unavailable"
            ? t("colors.paletteUnavailable")
            : null}
      {colors.map((color) => (
        <span key={color} className="asset-color" data-tooltip={color}>
          <span
            className="asset-color-swatch"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
          <span className="wm-sr-only" translate="no">
            {color}
          </span>
        </span>
      ))}
    </div>
  );
}
