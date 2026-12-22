import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { chromium } from "playwright";
import { startPreviewTestServer } from "./preview-test-server.mjs";

let loader, updateProjectOrganization, updateProjectColor, updateGroundingSource;
let scaffoldProject, renameProject, CanvasFiles, uploadGroundingImage;
before(async () => {
  loader = await createServer({
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  ({ updateProjectOrganization } = await loader.ssrLoadModule(
    "/packages/preview-server/src/organization.ts",
  ));
  const grounding = await loader.ssrLoadModule("/packages/preview-server/src/grounding.ts");
  ({ updateProjectColor, updateGroundingSource, uploadGroundingImage } = grounding);
  ({ scaffoldProject, renameProject } = await loader.ssrLoadModule(
    "/packages/preview-server/src/scaffolding.ts",
  ));
  ({ CanvasFiles } = await loader.ssrLoadModule("/packages/preview-server/src/canvas-files.ts"));
  await loader.close();
});
after(async () => loader?.close());

async function fixture(t, run, slug = "fixture") {
  const root = await fs.mkdtemp(join(tmpdir(), "icon-builder-mutations-"));
  await fs.mkdir(join(root, "manifests"));
  await fs.mkdir(join(root, "assets", "svg", "fixture", "grounding"), { recursive: true });
  await fs.writeFile(
    join(root, "assets", "svg", "fixture", "grounding", "reference.png"),
    "fixture",
  );
  await fs.writeFile(
    join(root, "manifests", "assets.json"),
    JSON.stringify({
      projects: [
        {
          name: "Fixture Project",
          ...(slug ? { slug } : {}),
          agentSteer: {
            sources: [{ kind: "image", src: "assets/svg/fixture/grounding/reference.png" }],
          },
        },
      ],
      assets: [
        {
          id: "fixture",
          label: "Editor fixture",
          source: "assets/svg/fixture.svg",
          project: "Fixture Project",
        },
      ],
    }),
  );
  try {
    await run(root, async () =>
      JSON.parse(await fs.readFile(join(root, "manifests", "assets.json"), "utf8")),
    );
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
    await fs.rm(root, { recursive: true, force: true });
  }
}

test("uploaded steering images are titled from their file name without English alt text", (t) =>
  fixture(t, async (root, read) => {
    // A stand-in analyzer, so the upload doesn't need Pillow.
    const analyzer = join(root, "packages", "image-generation", "src");
    await fs.mkdir(analyzer, { recursive: true });
    await fs.writeFile(join(analyzer, "analyze_palette.py"), 'print("[]")\n');
    const dataUrl = `data:image/png;base64,${Buffer.from("png").toString("base64")}`;
    await uploadGroundingImage(root, "Fixture Project", "sunset_sketch.png", dataUrl);
    const source = (await read()).projects[0].agentSteer.sources.at(-1);
    assert.deepEqual(source, {
      kind: "image",
      title: "sunset sketch",
      src: "assets/svg/fixture/grounding/sunset_sketch.png",
      palette: [],
    });
  }));

for (const writer of ["color", "scaffold", "rename", "grounding", "asset"]) {
  test(`organization and ${writer} writes retain both mutations`, async (t) => {
    await fixture(t, async (root, read) => {
      const path = join(root, "manifests", "assets.json");
      const rename = fs.rename;
      let entered, release;
      const blocked = new Promise((resolve) => {
        entered = resolve;
      });
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      let first = true;
      t.mock.method(fs, "rename", async (source, destination) => {
        if (destination === path && first) {
          first = false;
          entered();
          await gate;
        }
        return rename(source, destination);
      });
      syncBuiltinESMExports();
      const organization = updateProjectOrganization(root, "Fixture Project", {
        action: "create-tag",
        name: "keep",
      });
      await blocked;
      const other =
        writer === "color"
          ? updateProjectColor(root, "Fixture Project", "#123456", true, true)
          : writer === "scaffold"
            ? scaffoldProject(root, "New Project", "new-project")
            : writer === "rename"
              ? renameProject(root, "Fixture Project", "Renamed")
              : writer === "grounding"
                ? updateGroundingSource(
                    root,
                    "Fixture Project",
                    "assets/svg/fixture/grounding/reference.png",
                    "delete",
                  )
                : new CanvasFiles(root).create({
                    id: "new-mark",
                    project: "Fixture Project",
                    label: "New mark",
                    svg: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1v1z"/></svg>',
                    variants: [{ size: 32, theme: "dark" }],
                  });
      try {
        await new Promise((resolve) => setTimeout(resolve, 30));
      } finally {
        release();
      }
      await Promise.all([organization, other]);
      const manifest = await read();
      assert.deepEqual(manifest.projects[0].organization.tags, ["keep"]);
      if (writer === "color")
        assert.deepEqual(manifest.projects[0].agentSteer.customColors, ["#123456"]);
      if (writer === "scaffold") assert.equal(manifest.projects[1].name, "New Project");
      if (writer === "rename") assert.equal(manifest.projects[0].name, "Renamed");
      if (writer === "grounding") assert.deepEqual(manifest.projects[0].agentSteer.sources, []);
      if (writer === "asset") assert.equal(manifest.assets[1].id, "new-mark");
      await assert.rejects(
        updateProjectOrganization(root, "Missing", { action: "create-tag", name: "no" }),
      );
      await updateProjectColor(root, manifest.projects[0].name, "#654321", true, true);
      assert.ok(
        (await read()).projects[0].agentSteer.customColors.includes("#654321"),
        "Rejected mutations release the shared queue",
      );
    });
  });
}

for (const slug of [null, "fixture"]) {
  test(`favorites survive repeated project renames ${slug ? "with a slug" : "without a legacy slug"}`, async (t) => {
    await fixture(
      t,
      async (root, read) => {
        const server = await startPreviewTestServer({ backendRoot: root });
        const browser = await chromium.launch();
        try {
          const page = await browser.newPage();
          await page.route("https://cdn.jsdelivr.net/**", (route) =>
            route.fulfill({
              body: "window.mermaid={initialize(){},async render(){return {svg:'<svg></svg>'}}}",
              contentType: "text/javascript",
            }),
          );
          await page.goto(`${server.url}/preview/index.html#project/Fixture%20Project`);
          await page.locator('#project-asset-grid [data-favorite-asset="fixture"]').click();
          await renameProject(root, "Fixture Project", "First Rename");
          await renameProject(root, "First Rename", "Second Rename");
          const manifest = await read();
          assert.equal(manifest.projects[0].favoritesId, slug || "Fixture Project");
          await page.goto(`${server.url}/preview/index.html#project/Second%20Rename`);
          await page.reload();
          await page.locator('#project-favorites-grid [data-favorite-asset="fixture"]').waitFor();
        } finally {
          await browser.close();
          await server.close();
        }
      },
      slug,
    );
  });
}
