import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createPreviewBackend } from "./vite-backend.js";
import { landingPages } from "./vite-landing.js";

const root = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig(({ mode }) => ({
  root,
  base: "./",
  publicDir: false,
  plugins: [
    react(),
    createPreviewBackend(root, mode === "copilot-canvas"),
    landingPages(root, mode),
  ],
  build: {
    outDir: resolve(root, "dist/preview-app"),
    emptyOutDir: true,
    assetsDir: "preview/assets",
    rollupOptions: { input: resolve(root, "preview/index.html") },
  },
}));
