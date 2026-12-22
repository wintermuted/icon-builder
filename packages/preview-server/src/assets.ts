import { writeFile } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { readManifest } from "./manifest.js";
import { PreviewError } from "./errors.js";

const MAX_SVG_BYTES = 2 * 1024 * 1024;

/**
 * Overwrites a registered asset's SVG source file with new markup.
 *
 * Adds a trailing newline if `svg` lacks one.
 *
 * @param root - The repository root that holds `manifests/assets.json` and `assets/svg/`.
 * @param assetId - The manifest ID of the asset to update.
 * @param svg - The new SVG document. Must contain an `<svg>` element and be under 2 MB.
 * @returns The asset's repository-relative `source` path, with forward slashes.
 * @throws `PreviewError` with code `invalid_id` if the ID is empty, `invalid_svg` if the SVG is
 *   invalid or too large, `asset_not_found` if the asset is not registered, or `invalid_path`
 *   if its source is not an `.svg` file under `assets/svg`.
 */
export async function saveAssetSvg(root, assetId, svg) {
  if (!assetId) throw new PreviewError("invalid_id", "Asset id is required");
  if (!svg || Buffer.byteLength(svg, "utf-8") > MAX_SVG_BYTES || !/<svg(?:\s|>)/i.test(svg)) {
    throw new PreviewError("invalid_svg", "A valid SVG document under 2 MB is required");
  }

  const manifest = await readManifest(root);
  const asset = (manifest.assets || []).find((item) => item.id === assetId);
  if (!asset)
    throw new PreviewError("asset_not_found", `Asset "${assetId}" is not registered`, {
      values: { assetId },
    });

  const source = String(asset.source || "").replaceAll("\\", "/");
  const sourceSegments = source.split("/");
  if (
    isAbsolute(source) ||
    sourceSegments.includes("..") ||
    sourceSegments.includes(".") ||
    sourceSegments[0] !== "assets" ||
    sourceSegments[1] !== "svg" ||
    !source.toLowerCase().endsWith(".svg")
  ) {
    throw new PreviewError("invalid_path", "Asset source must be an SVG under assets/svg");
  }

  const targetPath = resolve(root, ...sourceSegments);
  const relativeTarget = relative(resolve(root, "assets", "svg"), targetPath);
  if (!relativeTarget || relativeTarget.startsWith("..") || isAbsolute(relativeTarget)) {
    throw new PreviewError("invalid_path", "Asset source resolves outside assets/svg");
  }

  await writeFile(targetPath, svg.endsWith("\n") ? svg : `${svg}\n`, "utf-8");
  return { source };
}
