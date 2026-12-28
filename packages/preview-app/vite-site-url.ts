import type { Plugin } from "vite";
import { withSiteUrl } from "./src/site-url.ts";

/**
 * Creates the Vite plugin that fills in the app page's canonical and `og:url` tags, written as
 * `{{siteUrl}}` in `preview/index.html`, with the site's address. When the address isn't known, as
 * in development and test builds, it leaves those tags out.
 *
 * @param url - The site's address, from `siteUrl()` in `src/site-url.ts`, or `undefined` when it
 *   isn't known.
 * @returns The plugin.
 */
export function appPageSiteUrl(url: string | undefined): Plugin {
  return {
    name: "app-page-site-url",
    transformIndexHtml: { order: "pre", handler: (html) => withSiteUrl(html, url) },
  };
}
