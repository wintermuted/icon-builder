import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { buildLandingPages } from "./src/landing-page.ts";

/**
 * Creates the Vite plugin that builds the Pages landing page from `site/index.html` and the
 * catalog, one page per language, next to the app in the build output.
 *
 * Production builds get only the languages the app ships. Other modes, such as the `--mode e2e`
 * build the pseudo-locale page check runs against, also get `en-XA/` and `en-Arab/`, matching the
 * languages the app loads in that mode.
 *
 * @param root - The repository root.
 * @param mode - The Vite mode the build runs in.
 * @param siteUrl - The site's address, from `siteUrl()` in `src/site-url.ts`, for the pages'
 *   canonical, `og:url` and `hreflang` links, or `undefined` to leave those links out.
 * @returns The plugin.
 */
export function landingPages(root: string, mode: string, siteUrl: string | undefined): Plugin {
  const template = resolve(root, "site/index.html");
  return {
    name: "landing-pages",
    apply: "build",
    async generateBundle() {
      this.addWatchFile(template);
      const pages = buildLandingPages({
        template: await readFile(template, "utf8"),
        pseudo: mode !== "production",
        siteUrl,
      });
      for (const page of pages)
        this.emitFile({ type: "asset", fileName: page.path, source: page.html });
    },
  };
}
