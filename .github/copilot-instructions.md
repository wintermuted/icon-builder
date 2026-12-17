# Copilot Instructions — icon-builder

SVG-first logo/glyph authoring with a React preview, Mermaid diagram specs, deterministic Pillow PNG generation, and Playwright screenshot capture. Workspace packages keep the historical `@wm-asset-workflows/*` scope.

## Stack

| Layer                  | Tool                                                       |
| ---------------------- | ---------------------------------------------------------- |
| Monorepo orchestration | Nx, npm workspaces                                         |
| Preview/orchestration  | TypeScript 7 CLI / TypeScript 6 API, Node.js 26.13.1+, ESM |
| Browser UI             | React TSX, Vite, React Fast Refresh                        |
| Image generation       | Python 3.11+, Pillow 13+                                   |
| Screenshot capture     | Playwright (Chromium headless)                             |

## Commands

```bash
npm run install:deps                        # Node deps (honors a configured registry)
python3 -m pip install -r requirements.txt  # Pillow
npx playwright install chromium             # Browser for capture and browser tests
npm run preview          # http://localhost:4178/preview/index.html (?theme=light|dark)
npm run build:specs      # specs/*.md Mermaid blocks -> preview/spec-index.json
npm run generate:png     # PNG exports only
npm run capture          # preview-light.png and preview-dark.png screenshots
npm run workflow:logo    # build:specs + generate:png + capture
```

## Testing

- Tests use `node:test`. Verify a change with the narrowest relevant file: `node --test --test-concurrency=1 <path/to/file.test.mjs>`. Find it by grepping test files for the changed module, exported function, route or behavior.
- Tests live in `packages/preview-app/test/` (Playwright browser tests need Chromium), `packages/storybook/test/` and `scripts/node/`. `npm run test:preview` and `npm run test:canvas` run whole suites; prefer a single file locally.
- CI (`.github/workflows/code-quality.yml`) runs Oxlint, the 500-line source limit, Oxfmt, the production build and the preview/canvas suites. Do not run lint, typecheck, format or build locally unless asked.
- Add focused regression coverage for behavior changes.

## Layout and authoring conventions

```
assets/svg/<project-slug>/   SVG sources (source of truth; scripts never overwrite them) + README.md + grounding/
manifests/assets.json        Project and asset catalog consumed by the preview and PNG generator
specs/                       Markdown specs with Mermaid blocks (flows/architecture, never brand marks)
packages/                    Nx projects: preview-app, preview-server, ui-components, storybook, workflows, image-generation
scripts/node, scripts/python Compatibility entrypoints
outputs/png, outputs/screenshots  Generated, git-ignored
evals/                       Agent instruction benchmark (see evals/README.md)
```

- A new asset's SVG goes in its project's directory, `assets/svg/<project-slug>/<id>.svg`, and its manifest entry sets `"project"` to the project's display name. Use the `wm-asset-manifest-spec` skill for the full schema, organization metadata and steering palettes.
- Asset IDs are kebab-case; output filenames are deterministic with size/theme variant suffixes.
- Use the `wm-asset-authoring-workflow` skill for the preview/PNG/capture loop, `lucide-svg-icons` when embedding Lucide glyphs (copy canonical path data; never hand-draw), and `/create-svg-asset` (`.github/prompts/`) for a guided new-asset interview.
- Keep SVG markup minimal and editable; do not commit generated PNGs or screenshots unless intentional.

## Git remote operations

The repository is owned by the `wintermuted` account. Copilot sessions usually run as another account with read-only access, and an injected `GH_TOKEN` overrides `gh auth switch`. For Git and GitHub API writes, export the `wintermuted` token explicitly (`gh auth token --user wintermuted --hostname github.com`) into `GH_TOKEN`/`GITHUB_TOKEN` for that command. Never use those credentials for Copilot model calls, and do not grant the session account write access as a workaround.
