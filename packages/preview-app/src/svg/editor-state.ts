import type { LayerEdit, SvgData } from "../types.js";

/** Parsed SVG data for each asset source path, shared by every view of the asset. */
export const assetSvgDataCache = new Map<string, Promise<SvgData>>();

/** Unsaved element edits for each asset ID, keyed by 1-based paint layer number. */
export const assetLayerEdits = new Map<string, Map<number, LayerEdit>>();

/** The extra palette colors the user added to each asset ID, as uppercase hex colors. */
export const assetCustomColors = new Map<string, string[]>();

/** The edited `viewBox` of each asset ID, as `[minX, minY, width, height]`. */
export const assetViewBoxEdits = new Map<string, number[]>();

/** The edited `<title>` and `<desc>` text of each asset ID. Empty strings remove them. */
export const assetAccessibilityEdits = new Map<string, { title: string; description: string }>();

/** The edited `width` and `height` attributes of each asset ID's root `<svg>`. */
export const assetSourceSizeEdits = new Map<string, { width: number; height: number }>();

/** Unsaved group edits for each asset ID, keyed by 1-based `<g>` index in document order. */
export const assetGroupEdits = new Map<string, Map<number, { opacity: number }>>();

/** A set of asset IDs with unsaved changes that dispatches `canvas-dirty` on each add. */
class ModifiedAssets extends Set<string> {
  /** Adds an asset ID and dispatches a `canvas-dirty` event, even if the ID is already present. */
  add(id: string) {
    super.add(id);
    window.dispatchEvent(new Event("canvas-dirty"));
    return this;
  }
}

/** The IDs of assets with unsaved changes. */
export const assetModified = new ModifiedAssets();

/** The selected 1-based paint layer numbers for each asset ID. */
export const assetLayerSelections = new Map<string, Set<number>>();

/** For each asset ID, the element numbers of a newly combined group whose name input gets focus. */
export const assetPendingGroupFocus = new Map<string, Set<number>>();

/** For each asset ID, the number of a newly created element to select on the next render. */
export const assetPendingElementSelection = new Map<string, number>();

/** The `<g>` elements collapsed in the element tree of each asset ID. */
export const assetCollapsedGroups = new Map<string, WeakSet<SVGGElement>>();
