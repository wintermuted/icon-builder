import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { buildLandingPages, buildNotFoundPages } from "./src/landing-page.ts";

/**
 * Creates the Vite plugin that builds the site's landing page and 404 page from `site/index.html`,
 * `site/404.html` and the catalog, one of each per language, next to the app in the build output.
 *
 * Production builds get only the languages the app ships. Other modes, such as the `--mode e2e`
 * build the pseudo-locale page check runs against, also get `en-XA/` and `en-Arab/`, matching the
 * languages the app loads in that mode.
 *
 * @param root - The repository root.
 * @param mode - The Vite mode the build runs in.
 * @param siteUrl - The site's address, from `siteUrl()` in `src/site-url.ts`, for the landing pages'
 *   canonical, `og:url` and `hreflang` links and the 404 pages' links, or `undefined` to leave the
 *   landing pages' links out and start the 404 pages' links at `/`.
 * @returns The plugin.
 */
export function landingPages(root: string, mode: string, siteUrl: string | undefined): Plugin {
  const landing = resolve(root, "site/index.html");
  const notFound = resolve(root, "site/404.html");
  return {
    name: "landing-pages",
    apply: "build",
    async generateBundle() {
      this.addWatchFile(landing);
      this.addWatchFile(notFound);
      const pseudo = mode !== "production";
      const pages = [
        ...buildLandingPages({ template: await readFile(landing, "utf8"), pseudo, siteUrl }),
        ...buildNotFoundPages({ template: await readFile(notFound, "utf8"), pseudo, siteUrl }),
      ];
      for (const page of pages)
        this.emitFile({ type: "asset", fileName: page.path, source: page.html });
    },
  };
}
