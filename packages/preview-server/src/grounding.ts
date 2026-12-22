import { access, mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { basename, extname, join } from "node:path";
import { promisify } from "node:util";
import { readManifest, writeManifest, pruneFavoriteColors, withManifestLock } from "./manifest.js";
import { PreviewError } from "./errors.js";

const execFileAsync = promisify(execFile);

/** Returns the error for a project the manifest doesn't list. */
function unknownProject(project: string) {
  return new PreviewError("project_not_found", `Unknown project: ${project}`, {
    values: { project },
  });
}

/**
 * Picks a grounding image path in a project that no file or registered source uses yet.
 *
 * Adds `-2`, `-3` and so on before the extension until the name is free.
 *
 * @param root - The repository root.
 * @param slug - The project's directory name under `assets/svg/`.
 * @param filename - The preferred file name, with its extension.
 * @param sources - The project's registered steering sources, whose `src` paths are taken.
 * @returns The chosen file name and its repository-relative path.
 */
export async function uniqueGroundingPath(root, slug, filename, sources) {
  const extension = extname(filename);
  const stem = filename.slice(0, filename.length - extension.length) || "image";
  let sequence = 1;
  while (true) {
    const candidate = sequence === 1 ? filename : `${stem}-${sequence}${extension}`;
    const relativePath = `assets/svg/${slug}/grounding/${candidate}`;
    const registered = sources.some((source) => source.src === relativePath);
    let exists = false;
    try {
      await access(join(root, relativePath));
      exists = true;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (!registered && !exists) return { filename: candidate, relativePath };
    sequence += 1;
  }
}

/**
 * Finds the main colors of an image by running `analyze_palette.py` with `python3`.
 *
 * @param root - The repository root.
 * @param imagePath - The path of the image to analyze.
 * @returns Up to 10 colors, each with an uppercase `#RRGGBB` `hex` and the `percentage` of
 *   the image it covers. Malformed entries are dropped.
 * @throws `Error` if the analyzer doesn't return a JSON array, or if it fails to run.
 */
export async function analyzeImagePalette(root, imagePath) {
  const scriptPath = join(root, "packages", "image-generation", "src", "analyze_palette.py");
  const { stdout } = await execFileAsync("python3", [scriptPath, imagePath, "--colors", "10"], {
    maxBuffer: 1024 * 1024,
  });
  const palette = JSON.parse(stdout);
  if (!Array.isArray(palette)) throw new Error("Palette analyzer returned an invalid result");
  return palette
    .filter((color) => /^#[0-9A-F]{6}$/.test(color.hex) && Number.isFinite(color.percentage))
    .slice(0, 10);
}

/**
 * Saves an uploaded image into a project's `grounding/` directory and registers it as a
 * steering source along with its color palette.
 *
 * The source's `title` comes from the file name. It gets no `alt` text, so the app labels the
 * image with its title or with text from its own catalog.
 *
 * Runs under the manifest lock. Fills in the project's `slug` and `agentSteer` if they are
 * missing. Deletes the image again if its palette can't be analyzed.
 *
 * @param root - The repository root.
 * @param projectName - The name of the project to add the image to.
 * @param filename - The preferred file name; a free variant is picked if it is taken.
 * @param dataUrl - The image as a base64 `data:` URL. Must be PNG, JPEG, WebP or GIF.
 * @returns The image's repository-relative path.
 * @throws `PreviewError` with code `invalid_image` if the data URL is invalid,
 *   `project_not_found` if the project doesn't exist, or `image_analysis_failed` if the palette
 *   analysis fails.
 */
export async function uploadGroundingImage(root, projectName, filename, dataUrl) {
  return withManifestLock(root, async () => {
    const match = String(dataUrl || "").match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/);
    if (!match)
      throw new PreviewError(
        "invalid_image",
        "Project and a PNG, JPEG, WebP, or GIF image are required",
      );
    const manifest = await readManifest(root);
    const project = manifest.projects.find((item) => item.name === projectName);
    if (!project) throw unknownProject(projectName);
    const slug = String(project.slug || projectName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    project.slug ||= slug;
    project.agentSteer ||= { notes: [], sources: [] };
    project.agentSteer.sources ||= [];
    const upload = await uniqueGroundingPath(root, slug, filename, project.agentSteer.sources);
    await mkdir(join(root, "assets", "svg", slug, "grounding"), { recursive: true });
    const uploadedPath = join(root, upload.relativePath);
    await writeFile(uploadedPath, Buffer.from(match[2], "base64"), { flag: "wx" });
    let palette;
    try {
      palette = await analyzeImagePalette(root, uploadedPath);
    } catch (error) {
      await unlink(uploadedPath).catch(() => {});
      throw new PreviewError(
        "image_analysis_failed",
        `Could not analyze image colors: ${error.message}`,
        { status: 500 },
      );
    }
    project.agentSteer.sources.push({
      kind: "image",
      title: upload.filename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
      src: upload.relativePath,
      palette,
    });
    await writeManifest(root, manifest);
    return { path: upload.relativePath };
  });
}

/**
 * Adds a color to or removes it from a project's favorite colors.
 *
 * Runs under the manifest lock.
 *
 * @param root - The repository root.
 * @param projectName - The name of the project to update.
 * @param color - An uppercase `#RRGGBB` color.
 * @param selected - Whether the color should be a favorite.
 * @param custom - Whether the color is a custom color rather than one from a grounding
 *   image's palette. Custom colors are also added to or removed from `customColors`.
 * @returns The project's favorite and custom colors after the update.
 * @throws `PreviewError` with code `invalid_color` if the color is invalid,
 *   `project_not_found` if the project doesn't exist, or `color_unavailable` if the color is
 *   neither in a grounding palette nor a custom color.
 */
export async function updateProjectColor(root, projectName, color, selected, custom) {
  return withManifestLock(root, async () => {
    if (!/^#[0-9A-F]{6}$/.test(color))
      throw new PreviewError("invalid_color", "A valid palette color is required");
    const manifest = await readManifest(root);
    const project = manifest.projects.find((item) => item.name === projectName);
    if (!project) throw unknownProject(projectName);
    project.agentSteer ||= { notes: [], sources: [] };
    const availableColors = new Set([
      ...(project.agentSteer.sources || []).flatMap((source) =>
        (source.palette || []).map((entry) => String(entry.hex || "").toUpperCase()),
      ),
      ...(project.agentSteer.customColors || []).map((entry) => String(entry).toUpperCase()),
    ]);
    if (custom) {
      const customColors = new Set(
        (project.agentSteer.customColors || []).map((entry) => String(entry).toUpperCase()),
      );
      if (selected) customColors.add(color);
      else customColors.delete(color);
      project.agentSteer.customColors = [...customColors];
      if (selected) availableColors.add(color);
    }
    if (!availableColors.has(color))
      throw new PreviewError("color_unavailable", "Color is not available to this project", {
        values: { color },
      });
    const favorites = new Set(
      (project.agentSteer.favoriteColors || []).map((entry) => String(entry).toUpperCase()),
    );
    if (selected) favorites.add(color);
    else favorites.delete(color);
    project.agentSteer.favoriteColors = [...favorites];
    await writeManifest(root, manifest);
    return {
      favoriteColors: project.agentSteer.favoriteColors,
      customColors: project.agentSteer.customColors || [],
    };
  });
}

/**
 * Deletes or renames one of a project's grounding images, along with its steering source.
 *
 * Runs under the manifest lock. Deleting also drops favorite colors that are no longer in
 * any palette. Renaming keeps the extension, replaces unsafe characters with `-`, and picks
 * a free variant of the name if it is taken.
 *
 * @param root - The repository root.
 * @param projectName - The name of the project that owns the image.
 * @param sourcePath - The image's repository-relative path, directly in the project's
 *   `grounding/` directory.
 * @param action - `delete` or `rename`.
 * @param requestedName - The new file name for `rename`. Any extension is ignored.
 * @throws `PreviewError` with code `project_not_found` or `source_not_found` if the project or
 *   image is unknown, `invalid_request` if the action is unsupported, or `invalid_image_name`
 *   if the new name is empty after cleaning.
 */
export async function updateGroundingSource(root, projectName, sourcePath, action, requestedName) {
  return withManifestLock(root, async () => {
    const manifest = await readManifest(root);
    const project = manifest.projects.find((item) => item.name === projectName);
    if (!project) throw unknownProject(projectName);
    const slug = String(project.slug || projectName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const groundingPrefix = `assets/svg/${slug}/grounding/`;
    const sources = project.agentSteer?.sources || [];
    const sourceIndex = sources.findIndex(
      (source) => source.kind === "image" && source.src === sourcePath,
    );
    if (
      sourceIndex < 0 ||
      !sourcePath.startsWith(groundingPrefix) ||
      basename(sourcePath) !== sourcePath.slice(groundingPrefix.length)
    )
      throw new PreviewError("source_not_found", "Unknown grounding image");
    if (action === "delete") {
      await unlink(join(root, sourcePath));
      sources.splice(sourceIndex, 1);
      pruneFavoriteColors(project);
    } else if (action === "rename") {
      const currentExtension = extname(sourcePath);
      const requestedStem = String(requestedName || "")
        .replace(/\.[^.]+$/, "")
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      if (!requestedStem)
        throw new PreviewError("invalid_image_name", "A valid image name is required");
      const next = await uniqueGroundingPath(
        root,
        slug,
        `${requestedStem}${currentExtension}`,
        sources.filter((_, index) => index !== sourceIndex),
      );
      await rename(join(root, sourcePath), join(root, next.relativePath));
      sources[sourceIndex].src = next.relativePath;
      sources[sourceIndex].title = next.filename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
    } else throw new PreviewError("invalid_request", "Unsupported grounding image action");
    await writeManifest(root, manifest);
  });
}
