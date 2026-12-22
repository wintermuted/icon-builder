/**
 * The project key of assets with no `project`. It is never shown: the app labels this group from
 * its catalog. Organizing these assets stores their collections and tags on a manifest project
 * with this name. It keeps the name earlier versions showed, so saved organization and links to
 * the group still match.
 */
export const UNASSIGNED_PROJECT = "Unassigned Project";

/** Returns the name of an asset's project, or {@link UNASSIGNED_PROJECT} if it has none. */
export function assetProjectKey(asset: { project?: unknown }) {
  return String(asset.project ?? "").trim() || UNASSIGNED_PROJECT;
}
