import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import react from "@vitejs/plugin-react";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const fixtureSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
<title>Editor fixture</title>
<rect id="first" x="20" y="20" width="50" height="50" fill="#112233"/>
<rect id="second" x="110" y="25" width="40" height="40" fill="#445566"/>
<polygon id="triangle" points="20,130 80,130 50,190" fill="#778899"/>
</svg>`;
const assets = ["fixture", "other"].map((id) => ({
  id,
  label: id === "fixture" ? "Editor fixture" : "Other asset",
  source: `assets/svg/${id}.svg`,
  project: "Fixture Project",
  variants: [{ size: 64 }],
}));
const project = {
  name: "Fixture Project",
  slug: "fixture-project",
  primaryAssetId: "fixture",
  samplePrompts: ["Draw a mark", "Make a geometric variation"],
  iconSlots: { favicon: { assetId: "fixture" } },
  agentSteer: {
    notes: ["Keep the mark editable"],
    favoriteColors: ["#112233"],
    customColors: [],
    sources: [
      {
        kind: "image",
        src: "assets/svg/steering.svg",
        title: "Reference",
        // A color with letters, so the pseudo-locale check sees whether the swatch's title is
        // localized; one without letters looks the same in every language.
        palette: [
          { hex: "#445566", percentage: 40 },
          { hex: "#A1B2C3", percentage: 25 },
        ],
      },
    ],
  },
};
const contentTypes = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

export async function startPreviewTestServer({
  bundle = false,
  bundleDir = "dist/preview-app",
  backendRoot,
} = {}) {
  const prefix = bundle ? "/previews/pr-14" : "";
  const requests = [];
  let vite;
  let backend;
  const server = createServer(async (request, response) => {
    const rawPath = new URL(request.url, "http://localhost").pathname;
    const pathname =
      prefix && rawPath.startsWith(`${prefix}/`) ? rawPath.slice(prefix.length) : rawPath;
    try {
      if (backend && ["/~project-organization", "/manifests/assets.json"].includes(pathname)) {
        await backend(request, response);
        return;
      }
      if (request.method === "POST") {
        let body = "";
        for await (const chunk of request) body += chunk;
        const payload = JSON.parse(body);
        requests.push({ path: pathname, payload });
        const result =
          pathname === "/~scaffold"
            ? {
                svgDir: "assets/svg/new-project/",
                groundingDir: "assets/svg/new-project/grounding/",
                documentation: "assets/svg/new-project/README.md",
              }
            : pathname === "/~asset"
              ? { source: "assets/svg/fixture.svg" }
              : { favoriteColors: ["#112233", "#445566"], customColors: [] };
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify(result));
        return;
      }
      if (pathname === "/manifests/assets.json" || pathname === "/preview/spec-index.json") {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify(
            pathname.includes("assets.json")
              ? { assets, projects: [project] }
              : {
                  diagrams: [
                    { id: "fixture-diagram", title: "Fixture diagram", code: "graph TD; A-->B" },
                  ],
                },
          ),
        );
        return;
      }
      if (/^\/assets\/svg\/(fixture|other|steering)\.svg$/.test(pathname)) {
        response.writeHead(200, { "Content-Type": "image/svg+xml" });
        response.end(
          fixtureSvg.replace(
            "<svg ",
            `<svg data-fixture="${pathname.includes("other") ? "other" : "fixture"}" `,
          ),
        );
        return;
      }
      if (vite) {
        vite.middlewares(request, response, () => response.writeHead(404).end());
        return;
      }
      // The bundle has the app in preview/ and the landing pages at the site root. Other files, such
      // as the SVGs the landing page shows, come from the repository.
      const built = `${bundleDir}${pathname}${pathname.endsWith("/") ? "index.html" : ""}`;
      const relative =
        pathname.startsWith("/preview/") || existsSync(resolve(root, built))
          ? built
          : pathname.slice(1);
      const path = resolve(root, relative);
      if (!path.startsWith(resolve(root) + sep)) {
        response.writeHead(403).end();
        return;
      }
      const content = await readFile(path);
      response.writeHead(200, {
        "Content-Type": contentTypes[extname(path)] || "application/octet-stream",
      });
      response.end(content);
    } catch (error) {
      if (error.code === "ENOENT") response.writeHead(404).end();
      else {
        console.error("Preview test server failed", error);
        response.writeHead(500).end(error.message);
      }
    }
  });
  vite = bundle
    ? null
    : await createViteServer({
        root,
        configFile: false,
        plugins: [react()],
        publicDir: false,
        server: { middlewareMode: true, hmr: false, ws: { server } },
        appType: "mpa",
      });
  backend = backendRoot
    ? (await vite.ssrLoadModule("/packages/preview-server/src/routes.ts")).createRequestHandler({
        root: backendRoot,
        reload: { suppressFor() {}, beginMutation: () => () => {} },
      })
    : null;
  await new Promise((accept, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", accept);
  });
  const url = `http://127.0.0.1:${server.address().port}${prefix}`;
  return {
    url,
    requests,
    async close() {
      await vite?.close();
      server.closeAllConnections();
      await new Promise((accept, reject) =>
        server.close((error) => (error ? reject(error) : accept())),
      );
    },
  };
}
