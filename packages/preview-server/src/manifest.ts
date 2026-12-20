import { readFile, writeFile, rename, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import { setTimeout } from "node:timers/promises";

const pendingMutations = new Map<string, Promise<unknown>>();

/**
 * Runs a manifest update after every earlier update for the same repository has settled, so
 * read-modify-write cycles on `manifests/assets.json` don't overlap.
 *
 * The update runs even if the previous one failed. The lock is held only within this process.
 *
 * @param root - The repository root. Paths that resolve to the same directory share a lock.
 * @param mutate - The update to run.
 * @returns The result of `mutate`.
 */
export async function withManifestLock<T>(root: string, mutate: () => Promise<T>): Promise<T> {
  const key = resolve(root);
  const operation = (pendingMutations.get(key) ?? Promise.resolve()).then(mutate, mutate);
  pendingMutations.set(key, operation);
  try {
    return await operation;
  } finally {
    if (pendingMutations.get(key) === operation) pendingMutations.delete(key);
  }
}

/** Returns the path of a repository's asset manifest, `manifests/assets.json`. */
export function manifestPath(root) {
  return join(root, "manifests", "assets.json");
}

/** Reads and parses a repository's asset manifest. */
export async function readManifest(root) {
  return JSON.parse(await readFile(manifestPath(root), "utf-8"));
}

/** Writes a repository's asset manifest atomically, as JSON indented by two spaces. */
export async function writeManifest(root, manifest) {
  await replaceFile(manifestPath(root), JSON.stringify(manifest, null, 2) + "\n");
}

/**
 * Replaces a file's contents atomically by writing a temporary file next to it and renaming it
 * over the original.
 *
 * Retries the rename up to 6 times with exponential backoff, starting at 50 milliseconds, when
 * it fails with `EPERM`, `EACCES` or `EBUSY`, as can happen on Windows while the file is open.
 * The temporary file is removed if anything fails.
 */
export async function replaceFile(path: string, content: string) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content, { flag: "wx" });
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(temporary, path);
        break;
      } catch (error) {
        if (
          attempt >= 6 ||
          !["EPERM", "EACCES", "EBUSY"].includes((error as NodeJS.ErrnoException).code || "")
        ) {
          throw error;
        }
        await setTimeout(50 * 2 ** attempt);
      }
    }
  } finally {
    await unlink(temporary).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

/** Returns the manifest project with an exact name, or `undefined` if there is none. */
export function findProject(manifest, name) {
  return manifest.projects.find((item) => item.name === name);
}

/**
 * Removes the favorite colors that are no longer in any of a project's grounding palettes or
 * custom colors, and uppercases the rest.
 *
 * @param project - The manifest project to update in place. Must have an `agentSteer` object.
 */
export function pruneFavoriteColors(project) {
  const availableColors = new Set([
    ...(project.agentSteer?.sources || []).flatMap((source) =>
      (source.palette || []).map((color) => String(color.hex || "").toUpperCase()),
    ),
    ...(project.agentSteer?.customColors || []).map((color) => String(color).toUpperCase()),
  ]);
  project.agentSteer.favoriteColors = (project.agentSteer.favoriteColors || [])
    .map((color) => String(color).toUpperCase())
    .filter((color) => availableColors.has(color));
}
