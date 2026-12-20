import { appState } from "../app-state.js";
import { loadAssetColors } from "../svg/analysis.js";
import { projectForAsset } from "./model.js";
import type { Asset } from "../types.js";

/** Where one color is used across the loaded assets. */
interface ColorUsage {
  /** The color, in uppercase. */
  color: string;
  /** The assets that use the color, keyed by project name. */
  projects: Map<string, Asset[]>;
}

/**
 * Loads the explicit colors of every asset and groups their usage by color and project.
 *
 * Assets whose colors fail to load are logged and skipped rather than failing the whole call.
 *
 * @returns A promise for `usage`, keyed by uppercase color, the per-asset `entries` that loaded,
 * and the `failedAssets` that didn't.
 */
export async function collectColorUsageAcrossAssets() {
  const assets = appState.assetData;
  const results = await Promise.allSettled(
    assets.map(async (asset) => {
      return { asset, colors: await loadAssetColors(asset.source) };
    }),
  );
  const entries: { asset: Asset; colors: string[] }[] = [];
  const failedAssets: Asset[] = [];
  for (const [index, result] of results.entries()) {
    if (result.status === "fulfilled") {
      entries.push(result.value);
    } else {
      const asset = assets[index];
      failedAssets.push(asset);
      console.error(`Colors unavailable for ${asset.source}`, result.reason);
    }
  }
  const usage = new Map<string, ColorUsage>();
  for (const { asset, colors } of entries) {
    const project = projectForAsset(asset);
    for (const color of colors) {
      const key = color.toUpperCase();
      let record = usage.get(key);
      if (!record) {
        record = { color: key, projects: new Map() };
        usage.set(key, record);
      }
      const projectAssets = record.projects.get(project) || [];
      projectAssets.push(asset);
      record.projects.set(project, projectAssets);
    }
  }
  return { usage, entries, failedAssets };
}
