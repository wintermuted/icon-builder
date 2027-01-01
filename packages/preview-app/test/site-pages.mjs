import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildLandingPages, buildNotFoundPages } from "../src/landing-page.ts";
import { siteUrl } from "../src/site-url.ts";

const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const landingTemplate = await readFile(file("../../../site/index.html"), "utf8");
const notFoundTemplate = await readFile(file("../../../site/404.html"), "utf8");

/**
 * Serves the site's English landing and 404 pages, as a production build renders them from `site/`
 * and the catalog, at `index.html` and `404.html` under the test server's URL. The 404 page comes
 * with its 404 status, and its links start at the test server's URL, as they start at the site's
 * address in a build.
 *
 * With `bundle`, the test server's built landing page is left alone, so it keeps the header and
 * footer script the build adds. Otherwise the page loads that script's source.
 */
export async function routeSitePages(page, serverUrl, { bundle = false } = {}) {
  const prefix = new URL(serverUrl).pathname.replace(/\/$/, "");
  const [landing] = buildLandingPages({ template: landingTemplate, pseudo: false });
  const [notFound] = buildNotFoundPages({
    template: notFoundTemplate,
    pseudo: false,
    siteUrl: siteUrl(serverUrl),
  });
  const script = '<script type="module" src="/packages/preview-app/src/landing-chrome.tsx"></script>';
  if (!bundle)
    await page.route(
      (url) => url.pathname === `${prefix}/index.html`,
      (route) =>
        route.fulfill({
          body: landing.html.replace("</body>", `${script}</body>`),
          contentType: "text/html",
        }),
    );
  await page.route(
    (url) => url.pathname === `${prefix}/404.html`,
    (route) => route.fulfill({ status: 404, body: notFound.html, contentType: "text/html" }),
  );
}
