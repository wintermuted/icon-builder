# 0002: Store projects and assets as SVG files and a JSON manifest

- Status: Accepted
- Date: 2026-12-21
- Supersedes: None
- Superseded by: None

## Context

icon-builder authors SVG logos and glyphs, previews them, exports PNGs and captures screenshots. Every part of it needs to find the same projects and assets: the preview app, the preview server, the Copilot canvas, the PNG generator, the Pages build and the agents that write new SVGs.

The storage model dates from the bootstrap commit [`b9ccc63`](https://github.com/wintermuted/icon-builder/commit/b9ccc63cde1bf3519ffa74fb8aaa6bfa01ae4559) (2026-05-05), which added `assets/svg/`, `manifests/assets.json` and [the bootstrap plan](../../.github/plans/2026-05-05-bootstrap-wm-asset-workflows.md). The plan's "Decisions" list says "SVG files are source of truth; PNGs are generated outputs." The [README](../../README.md#goals) lists "Keep SVG assets as source of truth" and "Generate deterministic PNG outputs" as goals. [#4](https://github.com/wintermuted/icon-builder/pull/4) (merged 2026-08-13) moved each SVG from `assets/svg/<file>.svg` into a per-project directory, `assets/svg/<project-slug>/`, and added project scaffolding.

Neither the plan nor #4 says why these choices were made, or whether a database or asset service was considered. Reconstructed: the [README](../../README.md#prompt-driven-authoring) says logos and glyphs are designed to be created primarily through Copilot Chat, and changes land through pull requests. Plain text files that agents can read and write, and that show up as Git diffs, fit that way of working without running a separate store.

At the time of writing, the manifest lists 8 projects and 226 assets, and every asset's `source` is under a project directory.

## Decision

We will keep all projects and assets as files in this repository, versioned with Git, with no database or external asset store.

- Each asset's SVG lives at `assets/svg/<project-slug>/<asset-id>.svg`. The SVG is the source of truth. Generators, builds and workflows read it but never write it; it changes only when a person or agent edits it, including by saving in the editor or canvas.
- [`manifests/assets.json`](../../manifests/assets.json) is the catalog. Its `projects` list holds project metadata (`name`, `primaryAssetId`, `iconSlots` and the `agentSteer` steering palettes), and its `assets` list registers each asset (`id`, `label`, `source`, `project`, `logoType`, `groups` and `variants`). An SVG that the manifest doesn't register is not an asset: the editor's save route rejects unregistered IDs ([`assets.ts`](../../packages/preview-server/src/assets.ts)).
- New project directories are scaffolded with a `README.md` and a `grounding/` folder for reference images ([`scaffolding.ts`](../../packages/preview-server/src/scaffolding.ts)).
- PNG exports, screenshots, canvas drafts and the spec index are generated, and Git ignores them ([`.gitignore`](../../.gitignore)).
- App writes go through the shared code in `packages/preview-server/src/`. It refuses to write an asset's SVG outside `assets/svg/` ([`assets.ts`](../../packages/preview-server/src/assets.ts)), runs manifest read-modify-write cycles one at a time per process and replaces the manifest atomically ([`manifest.ts`](../../packages/preview-server/src/manifest.ts)). The standalone preview server ([`routes.ts`](../../packages/preview-server/src/routes.ts)), the Vite dev server ([`vite-backend.ts`](../../packages/preview-app/vite-backend.ts)) and the Copilot canvas ([`canvas-files.ts`](../../packages/preview-server/src/canvas-files.ts)) all use it.

## Alternatives considered

Reconstructed; no record shows these were considered.

- A database or hosted asset service would support concurrent editing by several people, but it would need hosting and credentials, and asset changes would no longer be reviewed as diffs in pull requests.
- One manifest file per project would make merges less likely to conflict, but every reader would have to collect the files, and the current readers all load one file.

## Consequences

- Asset changes are ordinary Git diffs, reviewed in pull requests. The Pages workflow deploys when `assets/svg/**` or `manifests/**` change ([0003](0003-host-the-app-on-github-pages-with-pr-previews.md)).
- People and agents can edit assets with any text editor. The [`/create-svg-asset` prompt](../../.github/prompts/create-svg-asset.prompt.md) and the [manifest skill](../../.github/skills/wm-asset-manifest-spec/SKILL.md) describe the file formats.
- There is no service to run. The static site serves copies of the same files.
- The manifest is one JSON file. Every write rewrites all of it, and pull requests that change it at the same time are likely to conflict.
- The manifest lock is held only within one process (`withManifestLock` in [`manifest.ts`](../../packages/preview-server/src/manifest.ts)). The canvas coordinates its own panels, but external tools and separately started preview servers don't take part in that coordination ([README](../../README.md#github-copilot-canvas)).
- Nothing keeps the manifest and the directories in step. At the time of writing, `assets/svg/` has 11 project directories while the manifest's `projects` list names 8 projects, and the canvas's project discovery also derives project names from the assets' `project` fields ([README](../../README.md#github-copilot-canvas)). Not every existing directory has the scaffolded files either: 6 of the 11 have a `README.md` and 1 has a `grounding/` folder.
- Renaming a project means moving its directory and rewriting every path to it in the manifest together. `renameProject` in [`scaffolding.ts`](../../packages/preview-server/src/scaffolding.ts) does both under the manifest lock.
- Moving to another store would touch every reader and writer listed above, the PNG generator ([`generate_images.py`](../../packages/image-generation/src/generate_images.py)) and the Pages build, and would need a superseding ADR.
