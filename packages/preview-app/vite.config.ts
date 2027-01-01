import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createPreviewBackend } from "./vite-backend.js";
import { landingPages } from "./vite-landing.js";
import { appPageSiteUrl } from "./vite-site-url.js";
import { siteUrl } from "./src/site-url.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));

// The site's address comes only from the SITE_URL deploy setting, so the pages name no host
// themselves. URLs between the site's files are relative, so the build works at a domain's root or
// under any path; only the canonical, og:url and hreflang links need the address, and a build
// without it leaves them out. The 404 pages, which the server shows at any depth, start their links
// at the address's path, or at / without it. site/public holds files copied to the site's root
// unchanged, such as Cloudflare's _headers.
export default defineConfig(({ mode }) => {
  const site = siteUrl(process.env.SITE_URL);
  return {
    root,
    base: "./",
    publicDir: resolve(root, "site/public"),
    plugins: [
      react(),
      createPreviewBackend(root, mode === "copilot-canvas"),
      appPageSiteUrl(site),
      landingPages(root, mode, site),
    ],
    build: {
      outDir: resolve(root, "dist/preview-app"),
      emptyOutDir: true,
      assetsDir: "preview/assets",
      rollupOptions: {
        input: {
          preview: resolve(root, "preview/index.html"),
          "landing-chrome": resolve(root, "packages/preview-app/src/landing-chrome.tsx"),
        },
      },
    },
  };
});
