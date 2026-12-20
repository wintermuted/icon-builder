import type { Asset, Project } from "./types.js";

/** The preview data loaded at startup and state shared across views. */
interface AppState {
  /** The diagram specs from `spec-index.json`, with their Mermaid code. */
  diagramData: { id: string; title: string; code: string }[];
  /** The assets from the manifest, in manifest order. */
  assetData: Asset[];
  /** The manifest assets by ID. */
  assetById: Map<string, Asset>;
  /** The manifest projects by trimmed name. */
  projectMetaByName: Map<string, Project>;
  /** Removes the asset page's canvas listeners, or `null` when no asset page is open. */
  activePrimaryLayerInteractionCleanup: (() => void) | null;
}

/** The shared preview state. `main.tsx` fills it from the manifest and spec index at startup. */
export const appState: AppState = {
  diagramData: [],
  assetData: [],
  assetById: new Map(),
  projectMetaByName: new Map(),
  activePrimaryLayerInteractionCleanup: null,
};
