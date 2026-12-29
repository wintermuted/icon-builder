// Builds the notice pages that replace the site at its old address once it has moved (step 4 of
// corpo's hosting runbook): one for each page the old site had, from site/moved.html and the
// catalog, with the two images they show. Nothing else from the old site is kept, so any other
// address gets the 404 notice.
//
// Usage: SITE_URL=<old address> MOVED_TO=<new address> node scripts/node/build-moved-site.mjs <dir>
// For example, SITE_URL=https://wintermuted.github.io/icon-builder/ and
// MOVED_TO=https://icon-builder.jnyeholt.io/. The folder is emptied first.
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMovedPages } from "../../packages/preview-app/src/landing-page.ts";
import { siteUrl } from "../../packages/preview-app/src/site-url.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const images = [
  "assets/svg/wintermuted-brand/wm-wintermuted-mark.svg",
  "assets/svg/wm-assets-workflows/wm-assets-workflows-icon.svg",
];

const outDir = process.argv[2];
if (!outDir) throw new Error("Give the folder to build the notice pages in.");
const oldSite = siteUrl(process.env.SITE_URL);
if (!oldSite) throw new Error("Set SITE_URL to the old address, which the notice pages replace.");
let movedTo;
try {
  movedTo = siteUrl(process.env.MOVED_TO);
} catch (error) {
  throw new Error(error.message.replace("SITE_URL", "MOVED_TO"));
}
if (!movedTo) throw new Error("Set MOVED_TO to the site's new address.");
if (new URL(movedTo).origin === new URL(oldSite).origin)
  throw new Error("MOVED_TO must be on another host than SITE_URL.");

const pages = buildMovedPages({
  template: await readFile(join(root, "site/moved.html"), "utf8"),
  pseudo: false,
  siteUrl: oldSite,
  movedTo,
});
await rm(outDir, { recursive: true, force: true });
for (const { path, html } of pages) {
  await mkdir(dirname(join(outDir, path)), { recursive: true });
  await writeFile(join(outDir, path), html);
}
for (const image of images) {
  await mkdir(dirname(join(outDir, image)), { recursive: true });
  await copyFile(join(root, image), join(outDir, image));
}
console.log(
  `Built ${pages.length} notice pages for ${oldSite}, linking to ${movedTo}, in ${outDir}.`,
);
