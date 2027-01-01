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
    enforce: "post",
    async generateBundle(_options, bundle) {
      this.addWatchFile(landing);
      this.addWatchFile(notFound);
      const pseudo = mode !== "production";
      const pages = [
        ...buildLandingPages({ template: await readFile(landing, "utf8"), pseudo, siteUrl }),
        ...buildNotFoundPages({ template: await readFile(notFound, "utf8"), pseudo, siteUrl }),
      ];
      const chrome = Object.values(bundle).find(
        (item) => item.type === "chunk" && item.name === "landing-chrome",
      );
      if (!chrome) throw new Error("The landing page shell was not included in the build.");
      const cssFiles = new Set<string>();
      const visited = new Set<string>();
      const collectCss = (file: string) => {
        if (visited.has(file)) return;
        visited.add(file);
        const chunk = bundle[file];
        if (chunk?.type !== "chunk") return;
        for (const css of chunk.viteMetadata?.importedCss ?? []) cssFiles.add(css);
        for (const dependency of chunk.imports) collectCss(dependency);
      };
      collectCss(chrome.fileName);
      for (const page of pages) {
        let html = page.html;
        if (page.path.endsWith("index.html")) {
          const base = page.language === "en" ? "./" : "../";
          const css = [...cssFiles]
            .map((file) => `<link rel="stylesheet" href="${base}${file}" />`)
            .join("\n    ");
          html = html.replace("</head>", `${css}\n  </head>`);
          html = html.replace(
            "</body>",
            `<script type="module" src="${base}${chrome.fileName}"></script>\n  </body>`,
          );
        }
        this.emitFile({ type: "asset", fileName: page.path, source: html });
      }
    },
  };
}
