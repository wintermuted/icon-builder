import { appendFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

function formatSize(bytes) {
  const units = ["B", "KB", "MB", "GB"];
  let unit = 0;
  while (bytes >= 1000 && unit < units.length - 1) {
    bytes /= 1000;
    unit += 1;
  }
  return `${bytes.toFixed(unit === 0 ? 0 : 2)} ${units[unit]}`;
}

async function measure(directory) {
  const totals = { files: 0, raw: 0, gzip: 0 };
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name.endsWith(".map")) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      const child = await measure(path);
      totals.files += child.files;
      totals.raw += child.raw;
      totals.gzip += child.gzip;
    } else if (entry.isFile()) {
      const content = await readFile(path);
      totals.files += 1;
      totals.raw += content.length;
      totals.gzip += gzipSync(content).length;
    } else {
      throw new Error(`Unsupported bundle entry: ${path}`);
    }
  }
  return totals;
}

const [bundleDirectory, badgePath] = process.argv.slice(2);
if (!bundleDirectory || !badgePath) {
  throw new Error("Usage: node browser-bundle-size.mjs <built-app-directory> <badge-json-path>");
}

const directory = resolve(bundleDirectory);
await readFile(join(directory, "preview/index.html"));
const totals = await measure(directory);
const badge = {
  schemaVersion: 1,
  label: "browser bundle (gzip)",
  message: formatSize(totals.gzip),
  color: "blue",
};
await mkdir(dirname(resolve(badgePath)), { recursive: true });
await writeFile(badgePath, `${JSON.stringify(badge, null, 2)}\n`);

const summary = [
  "## Browser bundle size",
  "",
  `- Gzip estimate: **${formatSize(totals.gzip)}**`,
  `- Uncompressed: **${formatSize(totals.raw)}** across ${totals.files} files`,
  "- Includes lazy-loaded chunks; excludes source maps, build metadata, Storybook, and catalog data.",
  "",
].join("\n");
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
}
