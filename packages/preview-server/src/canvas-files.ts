import { createHash } from "node:crypto";
import { lstat, realpath, readFile, writeFile, unlink, rmdir } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { readManifest, writeManifest, replaceFile, withManifestLock } from "./manifest.js";
export { replaceFile } from "./manifest.js";
import { scaffoldProject } from "./scaffolding.js";
import { DOMParser } from "@xmldom/xmldom";
import { PreviewError, type PreviewErrorCode, type PreviewErrorValues } from "./errors.js";

/** An expected canvas error, sent to clients as a code and values with an HTTP status. */
export class CanvasFault extends PreviewError {
  /**
   * Creates a canvas error.
   *
   * @param code - What went wrong, such as `invalid_svg`.
   * @param message - An English description for agents and logs. The app shows its own message
   *   for the code.
   * @param status - The HTTP status to respond with. Defaults to `400`.
   * @param values - The data the app's message for the code needs. Defaults to none.
   */
  constructor(
    code: PreviewErrorCode,
    message: string,
    status = 400,
    values: PreviewErrorValues = {},
  ) {
    super(code, message, { status, values });
    this.name = "CanvasFault";
  }
}

/** Returns the SHA-256 hex digest of an SVG, used to detect changes since it was read. */
export const revision = (svg: string) => createHash("sha256").update(svg).digest("hex");
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/**
 * Returns a value unchanged if it is a kebab-case identifier.
 *
 * @throws `CanvasFault` with code `invalid_id` if the value is not a nonempty kebab-case string.
 */
export function slug(value: string) {
  if (typeof value !== "string" || !slugPattern.test(value))
    throw new CanvasFault("invalid_id", "Use a nonempty kebab-case identifier.");
  return value;
}

/**
 * Checks that an SVG is well-formed, under 2 MB and safe to show in the canvas.
 *
 * Rejects doctypes and entities, non-SVG elements, scripts and animation elements, event
 * handler attributes, `javascript:` and `vbscript:` URLs, and references to external
 * resources. `href` may only point to a fragment or a base64 PNG, JPEG, GIF or WebP image.
 *
 * @throws `CanvasFault` with code `invalid_svg` if any check fails.
 */
export function validateSvg(svg: string) {
  const externalResource = (value: string) =>
    /@import|\\|url\s*\(/i.test(
      value.replace(/url\(\s*(?:"#[^"]+"|'#[^']+'|#[^)'"\s]+)\s*\)/gi, ""),
    );
  if (
    typeof svg !== "string" ||
    Buffer.byteLength(svg) > 2 * 1024 * 1024 ||
    /<!DOCTYPE|<!ENTITY/i.test(svg)
  )
    throw new CanvasFault(
      "invalid_svg",
      "Provide a complete SVG under 2 MB without scripts, event handlers, or embedded HTML.",
    );
  let document: ReturnType<DOMParser["parseFromString"]>;
  try {
    document = new DOMParser({
      onError: (_level, message) => {
        throw new Error(message);
      },
    }).parseFromString(svg, "image/svg+xml");
  } catch (error) {
    throw new CanvasFault("invalid_svg", `Malformed SVG: ${error.message}`);
  }
  if (document.documentElement?.localName !== "svg")
    throw new CanvasFault("invalid_svg", "The document root must be SVG.");
  for (const element of Array.from(document.getElementsByTagName("*"))) {
    if (
      element.namespaceURI !== "http://www.w3.org/2000/svg" ||
      [
        "script",
        "foreignobject",
        "animate",
        "animatemotion",
        "animatetransform",
        "set",
        "discard",
      ].includes(element.localName.toLowerCase())
    )
      throw new CanvasFault(
        "invalid_svg",
        "Only static SVG elements without scripting or embedded HTML are supported.",
      );
    for (const attribute of Array.from(element.attributes)) {
      if (
        /^on/i.test(attribute.localName) ||
        /(?:javascript|vbscript)\s*:/i.test(attribute.value) ||
        externalResource(attribute.value) ||
        (attribute.localName === "href" &&
          !/^(?:#|data:image\/(?:png|jpeg|gif|webp);base64,)/i.test(attribute.value))
      )
        throw new CanvasFault(
          "invalid_svg",
          "SVG attributes cannot execute code or load external resources.",
        );
    }
    if (element.localName === "style" && externalResource(element.textContent || ""))
      throw new CanvasFault("invalid_svg", "SVG styles cannot import or load external resources.");
  }
}

/**
 * Resolves a manifest SVG source to an absolute path the canvas may write to.
 *
 * The file itself does not need to exist, but its directory does.
 *
 * @param root - The repository root.
 * @param source - The repository-relative source path, such as `assets/svg/app/logo.svg`.
 * @returns The absolute path of the SVG file.
 * @throws `CanvasFault` with code `invalid_path` if the source is not an `.svg` file under
 *   `assets/svg`, resolves outside it through symbolic links, or is itself a symbolic link.
 */
export async function canonicalPath(root: string, source: string) {
  if (
    typeof source !== "string" ||
    !/^assets\/svg\/[^\\]+\.svg$/i.test(source) ||
    source.split("/").some((part) => part === ".." || part === ".")
  )
    throw new CanvasFault("invalid_path", "SVG source must be under assets/svg.");
  const base = await realpath(resolve(root, "assets", "svg"));
  if (base !== resolve(await realpath(root), "assets", "svg"))
    throw new CanvasFault(
      "invalid_path",
      "Canvas asset directories must remain inside this worktree.",
    );
  const target = resolve(root, source);
  const parent = await realpath(dirname(target));
  const inside = relative(base, parent);
  if (inside.startsWith("..") || isAbsolute(inside))
    throw new CanvasFault("invalid_path", "SVG source resolves outside assets/svg.");
  try {
    if ((await lstat(target)).isSymbolicLink())
      throw new CanvasFault("invalid_path", "Canvas SVG targets cannot be symbolic links.");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return target;
}

/** Reads and writes the SVG assets and projects that the canvas edits. */
export class CanvasFiles {
  /**
   * Creates a file store for a repository.
   *
   * @param root - The repository root that holds `manifests/assets.json` and `assets/svg/`.
   */
  constructor(public root: string) {}

  /**
   * Reads a registered asset and its SVG source.
   *
   * @returns The manifest entry, the SVG markup and its {@link revision}.
   * @throws `CanvasFault` with code `asset_not_found` (404) if no asset has the ID.
   */
  async read(id: string) {
    const manifest = await readManifest(this.root);
    const asset = manifest.assets.find((item) => item.id === id);
    if (!asset)
      throw new CanvasFault("asset_not_found", `Unknown asset: ${id}`, 404, { assetId: id });
    const svg = await readFile(await canonicalPath(this.root, asset.source), "utf8");
    return { asset, svg, revision: revision(svg) };
  }

  /**
   * Replaces an asset's SVG, if it has not changed since the caller read it.
   *
   * Adds a trailing newline if the SVG lacks one, and writes the file atomically.
   *
   * @returns The asset's source path and the new revision.
   * @throws `CanvasFault` with code `invalid_svg` if the SVG fails {@link validateSvg}.
   * @throws `CanvasFault` with code `revision_conflict` (409) if the file on disk no longer
   *   matches `expectedRevision`.
   */
  async save(input: { id: string; svg: string; expectedRevision: string }) {
    validateSvg(input.svg);
    const current = await this.read(input.id);
    if (current.revision !== input.expectedRevision)
      throw new CanvasFault(
        "revision_conflict",
        "SVG changed on disk. Read the current revision before saving.",
        409,
      );
    const svg = input.svg.endsWith("\n") ? input.svg : `${input.svg}\n`;
    await replaceFile(await canonicalPath(this.root, current.asset.source), svg);
    return { source: current.asset.source, revision: revision(svg) };
  }

  /**
   * Creates a project directory, README and manifest entry.
   *
   * If scaffolding fails, removes the files it created before rethrowing the error.
   *
   * @returns The project's name and slug, and whether it was already in the manifest.
   * @throws `CanvasFault` with code `invalid_id` or `invalid_project` if the slug or name is
   *   invalid. The name must be 1 to 100 characters.
   * @throws `CanvasFault` with code `duplicate_project` (409) if the name, slug or directory
   *   already exists.
   * @throws `CanvasFault` with code `invalid_path` if `assets/svg` is a symbolic link. A
   *   repository path that goes through a symbolic link is allowed.
   * @throws `CanvasFault` with code `partial_write` (500) if creation and cleanup both fail.
   */
  async createProject(input: { name: string; slug: string }) {
    slug(input.slug);
    if (!input.name?.trim() || input.name.length > 100)
      throw new CanvasFault(
        "invalid_project",
        "A project name between 1 and 100 characters is required.",
        400,
        { maximum: 100 },
      );
    const manifest = await readManifest(this.root);
    if (
      manifest.projects.some(
        (item) =>
          item.name.toLowerCase() === input.name.trim().toLowerCase() || item.slug === input.slug,
      )
    )
      throw new CanvasFault("duplicate_project", "Project name or slug already exists.", 409);
    const base = await realpath(resolve(this.root, "assets", "svg"));
    if (base !== resolve(await realpath(this.root), "assets", "svg"))
      throw new CanvasFault(
        "invalid_path",
        "Canvas project creation requires a canonical assets/svg directory.",
      );
    try {
      await lstat(resolve(base, input.slug));
      throw new CanvasFault("duplicate_project", "Project directory already exists.", 409);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    try {
      return await scaffoldProject(this.root, input.name.trim(), input.slug);
    } catch (error) {
      try {
        await unlink(resolve(base, input.slug, "README.md")).catch((failure) => {
          if (failure.code !== "ENOENT") throw failure;
        });
        await rmdir(resolve(base, input.slug, "grounding")).catch((failure) => {
          if (failure.code !== "ENOENT") throw failure;
        });
        await rmdir(resolve(base, input.slug));
      } catch (rollback) {
        throw new CanvasFault(
          "partial_write",
          `Project creation failed: ${error.message}. Cleanup failed: ${rollback.message}`,
          500,
        );
      }
      throw error;
    }
  }

  /**
   * Writes a new SVG asset into its project's directory and registers it in the manifest.
   *
   * Runs under the manifest lock. If the manifest update fails, deletes the new SVG file.
   * `variants` must hold 1 to 32 entries, each with an integer size from 1 to 4096 pixels and a
   * `light` or `dark` theme.
   *
   * @returns The new manifest entry and the SVG's revision.
   * @throws `CanvasFault` with code `invalid_id`, `invalid_svg` or `invalid_asset` if the input
   *   is invalid.
   * @throws `CanvasFault` with code `project_not_found` (404) if the project doesn't exist.
   * @throws `CanvasFault` with code `duplicate_asset` (409) if the ID is already registered.
   * @throws `CanvasFault` with code `partial_write` (500) if the manifest update and the
   *   rollback both fail.
   */
  async create(input: {
    id: string;
    project: string;
    label: string;
    svg: string;
    variants: { size: number; theme: string }[];
  }) {
    return withManifestLock(this.root, async () => {
      slug(input.id);
      validateSvg(input.svg);
      if (
        !input.label?.trim() ||
        !Array.isArray(input.variants) ||
        !input.variants.length ||
        input.variants.length > 32 ||
        input.variants.some(
          (v) =>
            !Number.isInteger(v.size) ||
            v.size < 1 ||
            v.size > 4096 ||
            !["light", "dark"].includes(v.theme),
        )
      )
        throw new CanvasFault(
          "invalid_asset",
          "A label and explicit size/theme variants are required.",
        );
      const manifest = await readManifest(this.root);
      const project = manifest.projects.find((item) => item.name === input.project);
      if (!project)
        throw new CanvasFault(
          "project_not_found",
          "Create the project before registering an asset.",
          404,
          { project: String(input.project ?? "") },
        );
      const projectSlug = slug(
        project.slug ||
          project.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, ""),
      );
      if (manifest.assets.some((item) => item.id === input.id))
        throw new CanvasFault("duplicate_asset", "Asset ID already exists.", 409);
      const source = `assets/svg/${projectSlug}/${input.id}.svg`;
      const target = await canonicalPath(this.root, source);
      const svg = input.svg.endsWith("\n") ? input.svg : `${input.svg}\n`;
      const asset = {
        id: input.id,
        label: input.label.trim(),
        project: project.name,
        source,
        variants: input.variants,
      };
      await writeFile(target, svg, { flag: "wx" });
      try {
        manifest.assets.push(asset);
        await writeManifest(this.root, manifest);
      } catch (error) {
        try {
          await unlink(target);
        } catch (rollback) {
          throw new CanvasFault(
            "partial_write",
            `Manifest update failed: ${error.message}. SVG rollback failed: ${rollback.message}`,
            500,
          );
        }
        throw error;
      }
      return { asset, revision: revision(svg) };
    });
  }
}
