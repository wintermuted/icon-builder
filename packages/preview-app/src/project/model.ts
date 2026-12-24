import { appState } from "../app-state.js";
import i18n from "../i18n/config.js";
import { compareText } from "../i18n/format.js";
import type { Asset } from "../types.js";
import { fetchServer, readServerResponse } from "../server-errors.js";
import { UNASSIGNED_PROJECT, assetProjectKey } from "../../../preview-server/src/projects.js";

/** Returns whether an asset's label or ID contains a search query, ignoring case and padding. */
export function matchesAssetSearch(asset: Asset, query: string) {
  const term = query.trim().toLowerCase();
  return asset.label.toLowerCase().includes(term) || asset.id.toLowerCase().includes(term);
}

/** The brand icon slots each project page shows, in order. {@link iconSlotText} has their text. */
export const PROJECT_ICON_SLOTS = [
  { id: "favicon" },
  { id: "appIcon" },
  { id: "logoMark" },
  { id: "wordmark" },
  { id: "socialPreview" },
] as const;

/** The ID of one of the {@link PROJECT_ICON_SLOTS}. */
export type ProjectIconSlotId = (typeof PROJECT_ICON_SLOTS)[number]["id"];

/** Returns an icon slot's label and where it's used, in the active language. */
export function iconSlotText(id: ProjectIconSlotId): { label: string; usage: string } {
  switch (id) {
    case "favicon":
      return {
        label: i18n.t("project.slots.favicon.label"),
        usage: i18n.t("project.slots.favicon.usage"),
      };
    case "appIcon":
      return {
        label: i18n.t("project.slots.appIcon.label"),
        usage: i18n.t("project.slots.appIcon.usage"),
      };
    case "logoMark":
      return {
        label: i18n.t("project.slots.logoMark.label"),
        usage: i18n.t("project.slots.logoMark.usage"),
      };
    case "wordmark":
      return {
        label: i18n.t("project.slots.wordmark.label"),
        usage: i18n.t("project.slots.wordmark.usage"),
      };
    case "socialPreview":
      return {
        label: i18n.t("project.slots.socialPreview.label"),
        usage: i18n.t("project.slots.socialPreview.usage"),
      };
  }
}

/** Common icon sizes offered for previews, in pixels, in ascending order. */
export const COMMON_PREVIEW_SIZES = [
  16, 20, 24, 29, 32, 40, 48, 64, 72, 96, 120, 128, 144, 152, 167, 180, 192, 256, 384, 512,
];

/** Returns the hash route for a project's page. */
export function projectRouteHref(projectName) {
  return `#project/${encodeURIComponent(projectName)}`;
}

/** Returns the hash route for a source document in a project. */
export function sourceRouteHref(projectName, sourcePath) {
  return `#source/${encodeURIComponent(projectName)}/${encodeURIComponent(sourcePath)}`;
}

/**
 * Returns a URL the preview page can load for a manifest path.
 *
 * Absolute URLs and root-relative paths are kept; repository-relative paths get a `../` prefix,
 * since the preview is served from `/preview/`. Returns `""` for an empty value.
 */
export function resolveAssetPath(value) {
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (String(value).startsWith("/")) return value;
  return `../${value}`;
}

/**
 * Returns a project's agent steering metadata from the manifest in a consistent shape.
 *
 * Notes are trimmed with empty ones dropped, and colors are uppercased with anything that isn't a
 * `#RRGGBB` hex color dropped. Missing lists, or a project with no steering, give empty arrays.
 */
export function normalizeProjectSteer(projectName) {
  const projectMeta = appState.projectMetaByName.get(projectName);
  if (!projectMeta || !projectMeta.agentSteer) {
    return { notes: [], sources: [], favoriteColors: [], customColors: [] };
  }

  const fromManifest = projectMeta.agentSteer;

  const notes = Array.isArray(fromManifest.notes)
    ? fromManifest.notes.map((item) => String(item).trim()).filter(Boolean)
    : [];
  const sources = Array.isArray(fromManifest.sources) ? fromManifest.sources : [];
  const favoriteColors = Array.isArray(fromManifest.favoriteColors)
    ? fromManifest.favoriteColors
        .map((color) => String(color).toUpperCase())
        .filter((color) => /^#[0-9A-F]{6}$/.test(color))
    : [];
  const customColors = Array.isArray(fromManifest.customColors)
    ? fromManifest.customColors
        .map((color) => String(color).toUpperCase())
        .filter((color) => /^#[0-9A-F]{6}$/.test(color))
    : [];
  return { notes, sources, favoriteColors, customColors };
}

/**
 * Adds a color to or removes it from a project's favorites through the preview server, which
 * writes the manifest, and updates the cached project metadata to match.
 *
 * @param project - The project's name.
 * @param color - The color, as a `#RRGGBB` hex string.
 * @param selected - Whether to add the color (`true`) or remove it (`false`).
 * @param custom - Whether to also add the color to or remove it from the project's custom colors,
 * for colors not in its palette sources. Defaults to `false`.
 * @returns A promise for the server's response, with the updated `favoriteColors` and
 * `customColors`.
 * @throws `LocalizedError` if the server can't be reached or rejects the update, for example for a
 * color the project can't use.
 */
export async function updateProjectFavoriteColor(project, color, selected, custom = false) {
  const response = await fetchServer("/~project-color", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project, color, selected, custom }),
  });
  const result = await readServerResponse(response, i18n.t("project.favoriteColorFailed"));
  const projectMeta = appState.projectMetaByName.get(project);
  if (projectMeta) {
    projectMeta.agentSteer = {
      ...projectMeta.agentSteer,
      favoriteColors: result.favoriteColors || [],
      customColors: result.customColors || [],
    };
  }
  return result;
}

/**
 * Returns each of the {@link PROJECT_ICON_SLOTS} merged with the project's manifest
 * configuration for it, with its label and usage in the active language. Unconfigured fields are
 * empty strings, and the title defaults to the slot's label; `customTitle` says whether the
 * manifest set it.
 */
export function normalizeProjectSlots(projectName) {
  const projectMeta = appState.projectMetaByName.get(projectName);
  const slotMap =
    projectMeta?.iconSlots && typeof projectMeta.iconSlots === "object"
      ? projectMeta.iconSlots
      : {};

  return PROJECT_ICON_SLOTS.map((slot) => {
    const configured = slotMap[slot.id] || {};
    const text = iconSlotText(slot.id);
    return {
      ...slot,
      ...text,
      title: String(configured.title || text.label),
      customTitle: !!configured.title,
      note: String(configured.note || "").trim(),
      assetId: String(configured.assetId || "").trim(),
      src: String(configured.src || "").trim(),
      url: String(configured.url || "").trim(),
    };
  });
}

/**
 * Returns what an icon slot previews, preferring a known asset, then an image path, then a link.
 *
 * @returns The `sourceType` (`asset`, `src`, `url` or `empty`) with the image `src`, display
 * `label` and link `href`, each `""` when not applicable.
 */
export function resolveSlotPreview(slot) {
  if (slot.assetId) {
    const asset = appState.assetById.get(slot.assetId);
    if (asset) {
      return {
        sourceType: "asset",
        src: resolveAssetPath(asset.source),
        label: asset.label,
        href: `#asset/${encodeURIComponent(asset.id)}`,
      };
    }
  }

  if (slot.src) {
    return {
      sourceType: "src",
      src: resolveAssetPath(slot.src),
      label: slot.src,
      href: "",
    };
  }

  if (slot.url) {
    return {
      sourceType: "url",
      src: "",
      label: slot.url,
      href: slot.url,
    };
  }

  return {
    sourceType: "empty",
    src: "",
    label: "",
    href: "",
  };
}

/**
 * Returns a project's primary asset: the one its manifest names in `primaryAssetId`, or else
 * the first of `projectAssets`, or `null` when there are none.
 */
export function primaryProjectAsset(projectName, projectAssets) {
  const projectMeta = appState.projectMetaByName.get(projectName);
  const primaryAssetId = String(projectMeta?.primaryAssetId || "").trim();

  if (primaryAssetId) {
    const matched = projectAssets.find((asset) => asset.id === primaryAssetId);
    if (matched) {
      return matched;
    }
  }

  return projectAssets[0] || null;
}

/** Returns an asset's project name, or the unassigned project's key when it has none. */
export function projectForAsset(asset) {
  return assetProjectKey(asset);
}

/**
 * Returns the name to show for a project: its name, or the unassigned project's label in the
 * active language.
 */
export function projectLabel(project: string) {
  return project === UNASSIGNED_PROJECT ? i18n.t("project.unassigned") : project;
}

/**
 * Returns the `translate` attribute for a project's {@link projectLabel}: `"no"` for a project's
 * own name, and `undefined` for the unassigned project's translated label.
 */
export function projectTranslate(project: string) {
  return project === UNASSIGNED_PROJECT ? undefined : ("no" as const);
}

/**
 * Groups assets by project, including manifest projects with no assets.
 *
 * @returns `[projectName, assets]` pairs sorted by project name, with each project's assets
 * sorted by label. The asset arrays are sorted in place.
 */
export function buildProjectAssets(assets) {
  // Seed with all manifest projects so empty ones still render
  const byProject = new Map(
    Array.from(appState.projectMetaByName.keys()).map((name) => [name, []]),
  );
  for (const asset of assets) {
    const project = projectForAsset(asset);
    if (!byProject.has(project)) {
      byProject.set(project, []);
    }
    byProject.get(project).push(asset);
  }

  return Array.from(byProject.entries())
    .map(([project, grouped]) => [project, grouped.sort((a, b) => compareText(a.label, b.label))])
    .sort((a, b) => compareText(a[0], b[0]));
}

/**
 * Returns the {@link COMMON_PREVIEW_SIZES} plus the sizes of an asset's variants, in pixels,
 * without duplicates and in ascending order.
 */
export function uniqueSortedSizes(asset) {
  const variantSizes = (asset.variants ?? [])
    .map((variant) => Number(variant.size))
    .filter((value) => Number.isFinite(value));
  const allSizes = [...COMMON_PREVIEW_SIZES, ...variantSizes];
  return Array.from(new Set(allSizes)).sort((a, b) => a - b);
}
