import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";

/** The static Storybook build the tests serve, `dist/storybook` unless `STORYBOOK_SITE_DIR` is set. */
export const storybookRoot = resolve(process.env.STORYBOOK_SITE_DIR ?? "dist/storybook");

const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

/**
 * Serves the static Storybook build under a path prefix, as a static host does, and resolves to its
 * base URL, which ends in the prefix, and a `close` function.
 */
export async function serveStorybook(prefix) {
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (!pathname.startsWith(prefix)) {
      response.writeHead(404).end();
      return;
    }
    const file = resolve(
      storybookRoot,
      decodeURIComponent(pathname.slice(prefix.length)) || "index.html",
    );
    if (!file.startsWith(storybookRoot + sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const content = await readFile(file);
      response.writeHead(200, {
        "Content-Type": types[extname(file)] ?? "application/octet-stream",
      });
      response.end(content);
    } catch (error) {
      if (error.code === "ENOENT") response.writeHead(404).end();
      else {
        console.error("Storybook test server failed", error);
        response.writeHead(500).end();
      }
    }
  });
  await new Promise((accept, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", accept);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}${prefix}`,
    async close() {
      server.closeAllConnections();
      await new Promise((accept, reject) =>
        server.close((error) => (error ? reject(error) : accept())),
      );
    },
  };
}

/** Returns the story entries, not the Docs pages, from the Storybook index at `base`. */
export async function readStories(page, base) {
  const response = await page.request.get(`${base}index.json`);
  if (response.status() !== 200) throw new Error(`index.json returned ${response.status()}`);
  const index = await response.json();
  return Object.values(index.entries).filter((entry) => entry.type === "story");
}

/**
 * Waits until the story open in `page` has rendered, including the Mermaid diagram or the error
 * alert that some stories show once their effects run.
 */
export async function waitForStory(page, storyId) {
  await page.locator("#storybook-root > *").first().waitFor();
  if (["shared-diagram--workflow", "shared-diagrams--populated"].includes(storyId)) {
    await page.locator(".mermaid svg").waitFor();
  }
  if (
    [
      "shared-diagram--invalid-source",
      "shared-diagrams--unavailable",
      "shared-previewboundary--failed",
    ].includes(storyId)
  ) {
    await page.getByRole("alert").waitFor();
  }
}
