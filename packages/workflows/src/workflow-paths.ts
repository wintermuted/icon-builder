import { join } from "node:path";
import process from "node:process";

/** The repository root, taken from the working directory. */
export const root = process.cwd();
/** Absolute paths of the directories and files the workflows read and write. */
export const paths = {
  specs: join(root, "specs"),
  preview: join(root, "preview"),
  specIndex: join(root, "preview", "spec-index.json"),
  manifests: join(root, "manifests"),
  assetManifest: join(root, "manifests", "assets.json"),
  screenshots: join(root, "outputs", "screenshots"),
  png: join(root, "outputs", "png"),
};
