# Icon Builder

[![Locally bundled browser size (gzip)](https://img.shields.io/endpoint?url=https%3A%2F%2Fwintermuted.github.io%2Ficon-builder%2Fbadges%2Fbrowser-size.json)](#browser-download-size)

Agentic workflow app for building SVG logos and glyphs, authoring markdown-driven Mermaid diagrams, generating deterministic PNGs, and capturing browser screenshots.

## Goals

- Keep SVG assets as source of truth.
- Support markdown-driven diagrams in a previewable lane.
- Generate deterministic PNG outputs.
- Capture live browser previews for review artifacts.
- Operate smoothly from VS Code Copilot Chat.

## Browser Download Size

The badge reports the latest deployed production app's **locally bundled** gzip
download size estimate, updated automatically by the Pages deployment workflow. It sums
individually compressed HTML, JavaScript, CSS, and bundled assets from
`dist/preview-app/`, including lazy-loaded chunks. It excludes source maps,
build metadata, Storybook, and the separately loaded SVG catalog and spec data.
It also excludes the required **CDN-hosted Mermaid script** loaded from jsDelivr
by `preview/index.html` on every uncached page load, outside `dist/preview-app/`.
This is not the application's total browser download size: first-load traffic
also includes that external script and requested catalog data, and varies with
lazy loading, server compression, and caching. Repository and Node dependency
sizes are not measured.

## Repository Layout

```
assets/svg/          SVG source files — source of truth, never overwritten by scripts
specs/               Markdown specs with Mermaid blocks for the diagram lane
manifests/assets.json  Asset catalog consumed by preview and generator scripts
packages/            Nx-managed TypeScript package boundaries
packages/preview-app/ TypeScript browser application source
packages/ui-components/ Reusable React components consumed by the preview app
packages/storybook/  Shared component catalog published alongside the app
packages/preview-server/ TypeScript preview HTTP server
packages/workflows/  TypeScript workflow CLIs and shared paths
packages/image-generation/ TypeScript CLI around deterministic Pillow generators
preview/             Static browser output and preview assets
site/                Pages landing page template; the build fills it in from the catalog
scripts/node/        CLI compatibility entrypoints for package workflows/server
scripts/python/      Python compatibility entrypoints for image generation
outputs/png/         Generated PNG assets (git-ignored except .gitkeep)
outputs/screenshots/ Browser capture outputs (git-ignored except .gitkeep)
```

## Prerequisites

- Node.js 26+ (the Active LTS line in `.nvmrc`)
- Python 3.11+ (available as `python3` on `PATH`)
- Playwright Chromium (one-time install)

```bash
npm run install:deps              # Uses the environment's internal registry when configured
python3 -m pip install -r requirements.txt
npx playwright install chromium   # one-time browser install
```

`npm run preview` installs missing dependencies before starting the server and
verifies them in a fresh Node process to avoid cached missing-package lookups.
If installation fails, startup stops; resolve the reported npm error and retry.

### GitHub Copilot canvas

The repository includes an experimental **Icon Builder** canvas extension in
`.github/extensions/icon-builder/`. Open a trusted checkout in the Copilot app,
install the normal Node dependencies, and reload extensions. Ask Copilot to open
Icon Builder, a named project, or a registered asset. Registration is through
the extension SDK, not `.github/github-app.yml`.

The extension starts its own loopback-only Vite server on an available port;
there is no need to run `npm run preview` first. Each worktree has an isolated
server. Panels share the provider's server, which stops when the last panel
closes or the provider exits. Another provider cannot own the same worktree
concurrently. Existing standalone preview commands and URLs remain unchanged.

Node **26 or later** must be available to the extension as `node`. If your app
inherits a different PATH, set
`ICON_BUILDER_NODE` to an absolute compatible Node executable before launching
Copilot. The extension never installs dependencies, invokes builds, or asks for
GitHub credentials. A missing runtime or dependency is a startup error.

Open input is either `{}`, `{ "project": "Project name" }`, or
`{ "assetId": "registered-id" }`. The canvas exposes these agent actions:

| Action           | Purpose                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------- |
| `list_projects`  | Read project metadata.                                                                  |
| `list_assets`    | Read assets, optionally filtered by project.                                            |
| `read_asset`     | Read SVG source and its content revision.                                               |
| `save_asset`     | Replace a registered SVG with an `expectedRevision` from a read.                        |
| `create_project` | Create a named project with an explicit kebab-case slug.                                |
| `create_asset`   | Write and register a new SVG with explicit project, ID, label, and size/theme variants. |

Project discovery includes both manifest metadata and project names derived from
assets, including unassigned assets. Canvas save/create accepts static SVGs;
scripting, SMIL animation, and external resource URLs (including presentation
attributes such as cursors and fills) are rejected. Local fragment references
and embedded raster image data remain supported.

Agent actions and canvas UI writes use one coordinator. Before a write, every
open panel must respond to a short editing pause. Unsaved edits, an unreachable
panel, or a stale revision reject the write without overwriting the SVG.
Save or discard drafts in the affected panels, or reconnect/close an unreachable
panel, before retrying. Only one panel can edit a particular asset at once;
different assets may be open in separate panels. Clean panels refresh after
successful writes.

Canvas drafts are saved under the worktree's ignored `outputs/canvas/drafts/`,
keyed by asset ID rather than panel or port. Reopening an asset restores its
draft and original revision. **Copy SVG** lets you preserve conflicting content;
**Discard draft** explicitly abandons it. Do not remove the worktree or this
directory if you need its drafts. Draft-persistence errors remain visible and
block saves; keep the panel open until resolved. Revisions detect external disk
edits, but arbitrary external tools and separately started preview servers do
not participate in the canvas's write coordinator.

If the connection drops, editing and writes stop, but **Copy recovery SVG**
remains keyboard-accessible outside the frozen editor. Copy the in-memory SVG
before reopening if the latest edits could not be preserved. Saving freezes the
editor through persistence and save bookkeeping; draft writes skip unchanged
snapshots and coalesce rapid edits instead of building an unbounded write queue.
Canvas forms keep their own success/error feedback; only other clean panels
refresh after a successful UI mutation.

Compact mode retains editing/navigation while omitting redundant branding and
the standalone footer. It maps documented Copilot theme tokens to the existing
theme and follows host light/dark changes without changing standalone theme
preferences. SVG artwork colors are not recolored.

For startup or reconnect failures, inspect the `icon-builder` extension log
using the extension manager, fix the reported prerequisite, then reload
extensions and reopen the canvas. A stale lock under
`node_modules/.icon-builder-canvas.lock` is reclaimed only when its recorded
process is no longer running. Do not delete an active provider's lock.
Ownership checks are serialized with a separate
`node_modules/.icon-builder-canvas.lock.recovery` file. If an interrupted check
leaves this file behind, inspect its recorded PID and confirm the provider has
exited before removing that recovery file; it is never blindly reclaimed.

Run the focused lifecycle, artifact, and browser suite without a build:

```powershell
npm run test:canvas
```

CI runs the same suite. Browser tests use temporary asset fixtures, separate
headless browser contexts, and write before/after screenshots under
`outputs/screenshots/canvas-*.png`. They simulate documented host theme tokens;
native host rendering still needs a live Copilot canvas check.

## Commands

```bash
npm run build:specs     # Parse specs/*.md Mermaid blocks → preview/spec-index.json
npm run preview         # Start Vite with React Fast Refresh and the existing preview APIs
npm run storybook       # Open the shared component catalog at http://localhost:6006
npm run build:storybook # Build the static catalog (CI) to dist/storybook/
npm run generate:png    # Generate deterministic PNG assets via Pillow
npm run capture         # Capture light/dark screenshots using Playwright
npm run workflow:logo   # Run build:specs + generate:png + capture in sequence
npm run graph           # Explore the Nx project and task graph
npm run build           # Build every package through Nx
npm run typecheck       # Check package types with native TypeScript 7
npm run test:toolchain  # Verify native CLI and Nx compiler API compatibility
npm run test:preview    # Exercise React editing/navigation and Vite APIs without a build
npm run test:a11y       # Run axe WCAG 2.2 AA checks on the preview pages (see Accessibility)
npm run test:file-size  # Verify Oxlint's exact boundary (CI; invokes the linter)
npm run lint            # Lint JavaScript/TypeScript with Oxlint, then CSS and HTML <style> blocks with Stylelint
npm run lint:fix        # Apply safe Oxlint fixes
npm run format          # Format supported source/config/docs with Oxfmt
npm run format:check    # Check formatting without writing files
```

Oxlint, Stylelint and Oxfmt are root development tools configured by `.oxlintrc.json`,
`.stylelintrc.json` and `.oxfmtrc.json`. Generated bundles, build outputs, and captures are excluded;
Oxfmt also leaves the npm-managed lockfile and `manifests/assets.json` untouched.
The preview server writes the manifest using two-space `JSON.stringify` formatting.
Atomic file replacements retry transient permission/busy errors for up to about
three seconds to tolerate Windows file locks. Persistent failures are reported
without deleting the existing file or falling back to a non-atomic overwrite.
The Code quality workflow
runs both checks on pull requests and pushes to `main`, including docs-only changes.
Its final `CI` job needs every other job and is the one check the "Green builds"
ruleset requires, so keep it running on every pull request.

### Source file length

Oxlint enforces **at most 500 lines per authored JavaScript/TypeScript file**,
including blank lines and comments. Keep modules comfortably below the cap after
formatting; do not add file overrides or inline disables. This applies to source,
scripts, declarations, and tests, not CSS, HTML, JSON, Python, SVG, or Markdown.
Vite's generated output under `dist/preview-app/` remains excluded.

The React entrypoint is `packages/preview-app/src/main.tsx`; TSX components under
`ui/` render the shell, project collection, project/source pages, dialogs, and editor
scaffold. The SVG editor retains imperative controllers for the mutable SVG
document and its element controls, mounted and cleaned up by `AssetPage`.
Shared components live in `@wm-asset-workflows/ui-components`: icons, icon action
buttons, inline rename forms, toasts, dialogs, file dropzones, prompt carousels,
preview cards, collapsible editor sidebars, the preview error boundary, and Mermaid
diagrams. Import them from the package entrypoint; Vite consumes its TSX source
directly without a separate library build.
The package also exports `PageHeader`, `ResponsiveGrid`, `SplitLayout`,
`ActionGroup`, `FormField`, `StatusMessage`, `EmptyState`, `ResourceLinkList`,
`ToggleButton`, and `AppFrame`. Headers and frames compose caller-owned content;
grids accept item widths/gaps and auto-fit/auto-fill modes. Split layouts retain
caller-provided pane wrappers and collapse at 680px (`compact`), 720px (`medium`),
or below 900px (`wide`).
Project pages place steering source material and colors in a narrow, collapsible
right sidebar. Icon slots and Generated Assets use the remaining width, with
auto-fitting tiles that gain columns when the sidebar is collapsed. Below 841px,
the sidebar stacks between icon slots and generated assets. Its collapsed state
is remembered in the browser independently of the asset editor sidebars.
Each generated asset has a star toggle. Starred assets also appear in the
Favorites section above All Assets; removing a favorite never removes the asset.
Asset favorites are saved per project in this browser and survive reloads.
Project renames preserve the existing favorites storage identity, including projects
created before slugs were recorded.
Within Generated Assets, **Manage collections and tags** creates arbitrary,
overlapping collections and reusable text tags. Select a collection to rename
it, manage its membership (including searching the project's assets), or tag
the collection. Each tile's **Organize** button opens a modal with the asset
preview beside its collection and tag entries (stacked on mobile). Select
memberships, assign existing tags, or create collections and text tags inline,
then **Submit** to create and assign everything together. Cancel, Close, and
Escape discard pending changes, including new collections and tags; failed
saves leave the modal open for correction or retry. **Search assets** matches
partial asset names and IDs regardless of case, and combines with the Collection
and Asset tag filters in both Favorites and the asset grid.
The **Group by** button beside All Assets switches between a flat grid and
collection groups without changing Favorites. Overlapping assets appear in each
collection, assets with no memberships appear under Uncollected, and empty
groups are hidden. Select a group heading to collapse or expand its assets.
All filters still apply while grouping.
Drag an asset preview onto a collection group or a target in the panel that
appears while dragging. Collapsed collection headings still accept drops. The
panel includes empty collections, and dropping adds membership without removing
the asset from any other collection. Drop on **New collection** to open a naming
dialog. Confirm to create the collection with the dropped asset; cancel to
leave everything unchanged. Use **Organize** to edit membership with the keyboard
or on touch devices.
Grouping and filters are reflected in the URL query parameters: `groupBy=collections`,
`collection=<collection-id>`, `tag=<tag-text>`, and `q=<search>`. Reloads, project deep links,
and browser Back/Forward restore the view. Default or invalid values are removed
without changing unrelated parameters (such as `theme`) or the project hash route.

Collections and tags are stored in the project's `organization` metadata in
`manifests/assets.json`, not browser storage. Collection tags never automatically
become asset tags. Tag renames update all assignments in that project; deleting
a tag removes its assignments, and deleting a collection keeps its assets and
their tags. Neither operation deletes or changes SVG source files.
All preview manifest mutations share a per-worktree queue, so organization, colors,
grounding sources, project changes, and asset registration cannot overwrite one
another's concurrent updates.
`FormField` associates its input/select/textarea with labels, hints, and errors
without taking over its value or ref. `ToggleButton` is controlled and can forward
native button refs; omit `onPressedChange` when an existing DOM controller owns it.
`ActionGroup` does not impose toolbar semantics. `StatusMessage` defaults to polite
live text without a status role; error messages use alerts. Resource links receive
prepared URLs and secure new-tab attributes, not application routing logic.
Diagram components receive their data and Mermaid renderer through props rather
than accessing application state or browser globals. API calls, routing, project
prompt preparation, uploads, and the toast event adapter remain in `preview-app`.
`InlineRename` is controlled by its caller; `FileDropzone` emits selected files;
`PreviewCard` composes header, preview, title, body, and footer slots without an
application asset model. `Dialog` owns focus trapping/restoration and dismissal.
`Toast` optionally auto-dismisses through `onDismiss`; change `resetKey` to restart
its timer when repeating the same message. `PromptCarousel` handles navigation and
clipboard feedback; its optional `idPrefix` preserves application DOM hooks.

### Shared control adoption

`IconActionButton` and `ToggleButton` are product adapters around the published
`@wintermuted/ui-react` Button. They retain the local Lucide mapping, accessible
names, native attributes/refs, cancelled-click handling, and imperative editor
hooks. `Toast` composes the central controlled Toast while retaining the local
duration/resetKey timer and top-of-page placement. It also exposes the central
accessible dismiss action. Their local stories describe these adapter contracts;
canonical primitive APIs and generic stories remain in Wintermuted UI.

The manifests and lockfile pin official React `2.3.0` and theme `2.3.0` GitHub
release tarballs because the configured registry did not provide these versions.
The root theme override keeps the central React dependency and both local
catalog/app consumers on the same stylesheet release. These are compiled package
exports, not central repository source imports.

`Dialog` composes the published native Dialog using `titleId` and `closeAction`.
The product adapter retains conditional mounting, caller-selected initial focus,
backdrop dismissal, X close action and modal sizing; the central component owns
keyboard trapping and focus restoration. `FormField` composes FieldGroup's
label/control associations and simultaneous hint/error descriptions, with explicit
`hintId`/`errorId` support. Its adapter retains required markers, inline layout,
existing descriptions and error alert semantics. Their product stories remain.
`StatusMessage` stays a
paragraph with explicit live-region urgency: central Alert's div/status default
is not an equivalent replacement. No duplicate generic feedback is introduced.

The native editable `NumberStepper`, domain controllers/portals, routing, layouts,
and headers are not part of this adoption. Run the focused adapter browser checks
without a production build:

```powershell
node --test packages\preview-app\test\control-adapters.test.mjs
```

`NumberStepper` supports controlled values or native uncontrolled inputs, forwards
input refs/handlers, and bounds button increments with fractional steps.
`PropertyList` renders semantic definition lists with caller-owned value controls.
`EditableValue` composes a label, compact code value, and edit action; its caller
owns editing and persistence. `PreviewSurface` contains images with configurable
height and width. `CodeBlock` preserves text and optionally wraps long lines;
clipboard actions remain separate. The app's imperative SVG controllers mount
shared React presentation through route-owned portals, retaining their native
controls and cleaning up presentation on refresh or navigation. Each loaded
editor region batches portal registration into one commit; controller DOM
initialization runs after all controls in that batch are mounted.

`RangeNumberControl` coordinates a range slider, numeric input, and bounded
increment/decrement actions. It supports controlled values or forwarded native
input refs for existing controllers. `ReorderControls` emits directional actions
with caller-owned boundary rules. `SelectableListItem` is a semantic list item
with independent active, selected, marked, and drag states; callers provide its
selection controls and drag handlers.
`AnchoredPopover` uses the native popover lifecycle, clamps to its `anchorRef`
and viewport, and repositions on scrolling, resizing, or content changes.
Give it an accessible name and connect its ID to the trigger's `popoverTarget`
or existing native controller. `SplitButton` separates option selection from its
primary action, supports controlled/default selections, and handles keyboard
navigation, Escape, outside clicks, and disabled/empty choices. These components
do not interpret SVG shapes, reorder models, or persist edits.
If an uncontrolled SplitButton selection is removed, it resets to the first
remaining option or the empty state. An unknown explicit controlled value remains
an error.

React is a peer dependency; `@wintermuted/ui-theme` is a direct dependency of
`ui-components`. Consumers load the global theme once, followed by the package
stylesheet:

```tsx
import "@wintermuted/ui-theme/index.css";
import "@wm-asset-workflows/ui-components/styles.css";
```

The extracted controls and layout primitives own their styles in the package. Existing
sidebar, diagram, and error-boundary layouts still use `preview/styles.css`;
the shared package does not import that app stylesheet.
If the Mermaid CDN is unavailable, navigation and editing remain usable; only
nonempty diagram sections show an unavailable-renderer alert.
The entrypoint composes modules under `packages/preview-app/src/`:
`svg/` owns cached SVG documents and edits, `canvas/` owns gestures and cleanup,
`editor/` owns layer panels, and `project/` and `views/` own project data and DOM
rendering. Mutable state has a single owner; collaborators receive explicit
dependencies and view refresh callbacks rather than importing the entrypoint.

CI verifies the 500/501-line JS/TS/TSX boundary and browser editing against Vite's
production output, served under a nested PR-preview prefix. Local browser
regressions use Vite's dev middleware without running a build. They use a
deterministic SVG/manifest fixture, real React/Lucide, and a Mermaid stub (diagram
rendering is not the subject of these editing tests). Test files run sequentially
to keep their Vite middleware servers from competing for a WebSocket port.
A separate integration test
exercises the real Vite configuration, repository data, and backend API.
Chromium must already be installed.

### React and Vite preview

`npm run preview` serves `http://localhost:4178/preview/index.html`. Vite compiles
TSX on demand and provides React Fast Refresh; the dev plugin preserves the existing
`/~asset`, project, and steering-source APIs without a second server or port.
It builds the diagram index on startup and refreshes it when specs change.
External SVG/manifest changes refresh the page. API saves suppress watcher-triggered
reloads for the entire operation, including overlapping saves and Windows file-lock
retries, then retain a short drain window for delayed filesystem events.

`preview/index.html` is a thin Vite entry; application CSS and the theme are imported
by `main.tsx`. `preview/styles.css` remains the authored application stylesheet.
`preview-app:build` writes HTML and hashed JS/CSS to `dist/preview-app/`.
Its Nx cache includes the external preview HTML, stylesheet, and favicon source.
`preview-server:serve` builds that app output and the spec index before serving
the production bundle. The compatibility `scripts/node/build-spec-index.mjs`
entrypoint explicitly rebuilds the index using the compiled workflows package.
Relative asset URLs support both the Pages root and nested PR previews.
Pages copies that output alongside canonical SVGs, the manifest, and the spec index;
the capture workflow serves it through the backend's `--built` mode.
Pages artifacts are named per workflow run attempt, and deployment waits for API
visibility so reruns cannot collide with an earlier attempt's artifact.
Project color analysis retains valid SVG colors when another asset fails and
reports the unavailable assets instead of hiding all results.

### Pages landing page

`https://wintermuted.github.io/icon-builder/` serves a static landing page that
links into the app at `/icon-builder/preview/`. The app stays at that path because
its asset and data URLs resolve one level below the site root. The app's build
writes the landing page from the template `site/index.html` and the catalog (see
[Internationalization](#internationalization)), so `dist/preview-app/` holds the
whole site root. Both pages carry the same title, description, Open Graph and
Twitter card tags, and the canonical URL `https://wintermuted.github.io/icon-builder/`.
The Pages workflow runs `scripts/node/site-metadata.test.mjs` against the assembled
site before deploying; without `SITE_DIR`, it renders the landing page from the
template and the catalog and checks that.

### Storybook publishing

The catalog groups 32 shared components by type: Layout, Controls, Display,
Overlays, and Feedback, with controls, generated API docs, and a Light/Dark toolbar.
Explicit CSF IDs preserve existing story and Docs URLs when categories change.
Stories load the theme, shared component styles,
and the remaining app layout stylesheet,
not its entrypoint or backend. Mermaid is bundled so diagram examples work
without a CDN. Sidebar stories use separate storage keys to avoid changing
the app's persisted sidebar preferences.

Storybook is published at `https://wintermuted.github.io/icon-builder/storybook/`
alongside the app at `/icon-builder/preview/`. PR deployments include both at
`/icon-builder/previews/pr-<number>/preview/` and
`/icon-builder/previews/pr-<number>/storybook/`; preview comments link to both.
The existing Pages workflow builds and typechecks the workspace, stages
`dist/storybook/` into the same artifact, and health-checks both surfaces.
CI also renders the staged catalog at production and nested PR prefixes before
deployment, including all 73 stories, 32 generated Docs pages, and interactive
checks for the extracted controls and layout primitives.
Closing a PR removes its entire preview directory, including Storybook.

Vite uses relative asset URLs and an isolated Storybook configuration, so the
same static catalog works at production and nested PR paths. Add stories under
`packages/storybook/src/`; source output stays ignored under `dist/`.

### Dependency and Compiler Upgrades

The preview app owns `@wintermuted/ui-theme`, `lucide`, React, React DOM, Vite,
its React plugin, and React typings in `packages/preview-app/package.json`.
The `ui-components` workspace owns Lucide React and the Wintermuted theme as direct
dependencies, and declares React as a peer dependency so consumers share their
runtime. npm may hoist or nest workspace dependencies;
the dependency check resolves Vite from the owning package rather than assuming
a root-level binary. The theme is bundled by Vite and the SVG editor uses the
existing Lucide DOM adapter.
Startup also checks resolution of the UI workspace package so existing installs
automatically restore its link after updating the checkout.

Nx and `@nx/js` are kept at the same stable version. If `nx migrate` cannot
retrieve provenance metadata from the configured registry, update the package
versions together and regenerate the lockfile, then perform a clean install:

```bash
npm run install:deps -- --package-lock-only --ignore-scripts --include=dev
npm ci
```

Review the intervening Nx migration requirements manually, for example by
unpacking `npm pack nx@<version> @nx/js@<version>` and reading each package's
`migrations.json`; do not disable provenance or TLS checks. CI runs compiler
checks and builds.

When a security fix is blocked because a parent package pins a vulnerable
transitive dependency, upgrade the parent if a release allows the fix. Otherwise
add an `overrides` entry scoped to that parent in the root `package.json`. JSON has
no comments, so add a line to the `"//"` array that names the parent and the
advisory and says when to remove the override. The current entries pin minimatch
under `nx` and `@nx/devkit` and glob under
`@joshwooding/vite-plugin-react-docgen-typescript`.

TypeScript uses the documented dual-compiler layout: `@typescript/native`
aliases TypeScript 7 and provides `tsc` for typechecking, while `typescript`
aliases `@typescript/typescript6` and supplies the compiler API required by
`@nx/js:tsc` builds. Its fallback CLI is `tsc6`.

CI's browser jobs (`preview-tests` and `storybook` in `code-quality.yml`, and
`deploy` in `deploy-preview-pages.yml`) run in the `mcr.microsoft.com/playwright`
image whose tag matches the lockfile's `@playwright/test` version. The image
already has Chromium and its system libraries, so CI doesn't install them through
apt, which can stall for many minutes. When you update Playwright, change the
tag in both workflows in the same pull request: each job checks the image
against the lockfile before anything else and fails, naming the tag to use,
until they match, and `npm run test:workflows` checks the tags too. Each of those
jobs sets `timeout-minutes`, so a stalled step can't hold a run for GitHub's
six-hour default; give any new job that starts a browser one too. Copilot's
setup still installs Chromium with `--with-deps`, because GitHub doesn't run
that job in a container.

The theme is updated to `0.21.5`, the latest version currently available from
the configured registry. The producer's `1.0.3` release is not available there;
adopting it remains pending registry availability. Browser Lucide is pinned to
the same version as the npm dependency, and Mermaid is pinned to a stable version.

## Accessibility

Icon Builder follows the wintermuted accessibility standard: WCAG 2.2 Level AA,
described in `accessibility/STANDARD.md` in
[wintermuted/corpo](https://github.com/wintermuted/corpo). The Code quality
workflow fails a pull request on a new jsx-a11y lint error, an axe violation in a
Storybook story, or an axe violation on a preview page.

### What's checked

- **Lint.** `.oxlintrc.json` extends the shared `.oxlintrc.a11y.json`, which turns
  on 27 jsx-a11y rules as errors. Keep that file identical to the corpo copy (Oxfmt
  skips it) and put repo-specific `settings.jsx-a11y` and rule options in
  `.oxlintrc.json`. Because this repo sets the `correctness` category to errors,
  the plugin's other correctness rules, such as `prefer-tag-over-role`,
  `no-autofocus` and `no-noninteractive-tabindex`, are errors too.
  `no-noninteractive-element-interactions` uses the upstream jsx-a11y recommended
  handler list, which leaves out drag events: `FileDropzone` accepts drops on its
  label, and its file input is the keyboard and screen reader path.
- **Storybook.** `@storybook/addon-a11y` runs axe after every story renders, with
  `parameters.a11y.test: "error"` and the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`
  and `wcag22aa` tags. `npm run test:storybook-pages` reads each story's a11y report
  from the static build and fails on any violation: all 73 stories in the light
  theme at both the production and PR paths, and again in the dark theme at the
  production path. `npm run test:storybook-i18n` reads them again in both
  pseudo-locales. A story can't turn the check off; exclude a single axe rule
  with `parameters.a11y.config.rules` and a comment instead.
- **Pages.** `packages/preview-app/test/accessibility.test.mjs` loads the preview
  with fixture data and runs `@axe-core/playwright` with the same tags on the
  home and About tabs, a project page, the asset editor with a custom palette
  color added, a steering source page, the New Project and Organize dialogs, and
  the English landing page built from `site/index.html`, in the light and dark themes. Any
  violation fails the test. A keyboard check in the same file confirms that the
  color swatches on asset cards and in the editor show their hex values without
  hover, and that Tab reaches each of the asset's own swatches. CI runs it against
  the production bundle.

### Running the checks locally

```bash
npx playwright install chromium   # once, for the browser checks
npm run lint                      # jsx-a11y lint rules
npm run test:a11y                 # axe on the preview pages (Vite dev server, no build)
npm run build:storybook && npm run test:storybook-pages   # axe on every story
npm run storybook                 # the Accessibility panel shows each story's results
```

Failures list each axe rule with the selectors of the failing elements and, for
contrast, the measured colors and ratio.

### What isn't covered

Automated checks find only some barriers. They don't verify:

- Keyboard-only use, focus order, or what a screen reader announces. The page test
  only tabs through the asset editor's Colors section, to check that every stop is a
  visible control and that a palette color can be added from the keyboard.
- 200% zoom, 320px reflow, mobile layouts (pages are checked at 1440 by 1024), or
  reduced motion.
- Whether names and text alternatives are meaningful, only that they exist.
- axe rules outside the WCAG A and AA tags (best practices, AAA, experimental).
- The Copilot canvas mode (`?canvas=1`), Storybook's generated Docs pages, and
  states the checks don't open, such as popovers, element editors, drag states
  and toasts, unless a story renders them.
- The SVG assets under `assets/svg/` and the generated PNGs.

Before a public release, also check keyboard-only use, a screen reader, 200% zoom
and 320px reflow, reduced motion, and contrast in both themes.

### Known gaps

- The theme's light muted text color (`#6e6e6e`) is 4.43:1 on its strong surface
  (`#efefef`). `preview/styles.css` overrides `--wm-color-text-muted` to `#666`
  in the light theme until `@wintermuted/ui-theme` darkens the token.

## Internationalization

Icon Builder follows the wintermuted internationalization standard, described in
`i18n/STANDARD.md` in [wintermuted/corpo](https://github.com/wintermuted/corpo).
The preview app is ready to translate: English is the source locale, and adding a
language means adding a catalog. No other language ships yet.

### Setup

- **Library.** `packages/preview-app/src/i18n/config.ts` sets up
  [i18next](https://www.i18next.com/) with react-i18next and
  i18next-browser-languagedetector. `main.tsx` imports it before anything renders.
- **Catalogs.** The English catalog is `packages/preview-app/src/i18n/locales/en.ts`,
  built from one module per area under `locales/en/`. The shared components in
  `packages/ui-components` use the same i18next instance, and keep their text in
  `packages/ui-components/src/i18n/en.ts`, which the app's catalog includes as its
  `components` section. `resources.ts` lists the languages the app ships; add a locale
  there.
- **Typed keys.** `i18n/i18next.d.ts` types every `t()` key against the English catalog.
- **Storybook.** `packages/storybook/.storybook/i18n.ts` loads the app's whole English
  catalog, so stories show the app's own messages, and generates `en-XA` and `en-Arab`
  from it. The **Locale** toolbar menu, or `?lng=` on a story's iframe URL, picks the
  language, and `<html lang>` and `dir` follow it. Stories get their text from
  `packages/storybook/src/story-text.tsx`: in args, `catalogText(key, values)` for a
  catalog message and `sampleText(english)` for example text the catalog doesn't have;
  in JSX, `<CatalogText>`, `<SampleText>` and `useStoryText()`. Sample text is
  pseudo-localized in the pseudo-locales and English otherwise. Mark user data and code
  in stories, such as asset IDs, SVG source and icon names, `translate="no"`. The Controls
  panel shows args' placeholders, such as `sample:Project assets`, rather than their
  text.
- **Landing page.** `site/index.html` is a template. `{{t:key}}` inserts a catalog
  message, mostly from the `landing` section, and `{{t:key|a href="..."}}` gives the element
  for the message's `<0>` tag. The build (`vite-landing.ts` and `src/landing-page.ts` in
  `packages/preview-app`) writes one page per language in `resources.ts`: the source
  language at the site root and each other language in its own folder, such as `fr/`. Each
  page sets `lang` and `dir` and lists every page with `hreflang` alternates. Production
  builds write only the languages the app ships; other builds, such as the `--mode e2e`
  bundle the page check runs against, also write `en-XA/` and `en-Arab/`. A placeholder or
  key the catalog doesn't have fails the build.
- **Messages.** Use interpolation (`"Back to {{name}}"`), never concatenation, and
  plural keys (`_one`, `_other`) with `count`. React code calls `t()` from
  `useTranslation()`; the editor's DOM modules call `i18n.t()`. Code inside a sentence,
  such as an SVG element name, goes in `<name>` tags
  (`"Element {{number}} · <name>{{element}}</name>"`), and DOM code renders the message
  with `appendTranslation` from `i18n/markup.ts`, which marks it `translate="no"`.
- **Language.** The language comes from `?lng=`, then a language the reader saved,
  then the browser. Only `chooseLanguage()` saves one; the detector doesn't
  (`caches: []`). `<html lang>` and `dir` follow the language the app shows. The app
  has no language picker yet, since English is the only language.
- **Formatting and sorting.** Numbers go through `Intl` or i18next's `{{count, number}}`
  with the active language, and asset and project lists sort with `Intl.Collator`
  (`compareText` in `i18n/format.ts`). Outside production, `config.ts` calls
  `installPseudoFormats()`, and Storybook's `i18n.ts` always does, so the pseudo-locales
  format dates and numbers like Swiss English with accents (`20.12.2026`, `1’234.5`), and a
  value hard-coded to `en-US` stands out.
- **Layout.** The CSS uses logical properties (`margin-inline-start`,
  `inset-inline-end`, `text-align: start`), and arrows and chevrons that point
  sideways mirror in right-to-left layouts, through `[dir="rtl"]` selectors on the `dir` the app sets. Don't use `:dir(rtl)`: Vite's CSS minifier rewrites it as a `:lang()` list that leaves out `en-Arab`. Stylelint fails on physical CSS. A few rules stay physical on purpose, each
  behind a `stylelint-disable` comment that gives the reason: the toast and the shape-mode
  badge, centered with `left: 50%` and `translateX(-50%)`, and the editor's grid, which
  lines up with the SVG's screen coordinates. The editor also places its guides and handles
  in screen coordinates from script.
- **User data.** Asset labels, project, collection and tag names, colors, file paths,
  prompts and diagram contents aren't UI text. They're marked `translate="no"`.
- **Server errors.** The preview server sends no English. A failed request returns an
  error code and any values it needs, such as
  `{ "code": "project_not_found", "values": { "project": "Overworld" } }`. The codes are
  listed in `packages/preview-server/src/errors.ts`, and `src/server-errors.ts` in the app
  turns each one into text from the catalog's `serverErrors` section. A response without
  a code the app knows shows the caller's own fallback message. Errors keep an English
  `message` on the server for logs and canvas agents.
- **Unassigned assets.** Assets without a `project` are grouped under the key
  `Unassigned Project` (`packages/preview-server/src/projects.ts`), and the app shows the
  catalog's label for it. Uploaded steering images get no generated `alt` text; the app
  labels them with their title or catalog text.

### What's checked

| Problem                                                                                                                                                                           | Check                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Text written directly in JSX, or a string literal in `alt`, `aria-label`, `title`, `placeholder` and similar attributes                                                           | `npm run lint`, through the shared `.oxlintrc.i18n.json` (`react/jsx-no-literals`)                           |
| `toLocaleString()`, `toLocaleDateString()`, `toLocaleTimeString()` or an `Intl` formatter called without a locale, with `undefined` or `[]`, or with a hard-coded `en` or `en-US` | `npm run lint`, through `.oxlintrc.i18n.json` and `tools/i18n-plugin.mjs` (`wintermuted-i18n/active-locale`) |
| Physical CSS that doesn't mirror in right-to-left locales, such as `margin-left`, `left`, `text-align: right` or `linear-gradient(to right, ...)`                                 | `npm run lint`, through Stylelint and `.stylelintrc.i18n.json`, in CSS files and HTML `<style>` blocks       |
| A `t()` key that isn't in the English catalog, or a locale whose keys, plural forms or `{{variables}}` don't match English                                                        | `packages/preview-app/test/catalogs.test.mjs`, in `npm run test:i18n`                                        |
| A preview server error code with no catalog message, or a message that drops the values the server sends                                                                          | `packages/preview-app/test/server-errors.test.mjs`, in `npm run test:i18n`                                   |
| A page with unlocalized text, a number or date formatted for `en-US`, a wrong `lang` or `dir`, or sideways scrolling in `en-XA` or `en-Arab`                                      | `packages/preview-app/test/pseudo-locale.test.mjs`, in `npm run test:i18n`                                   |
| A story with unlocalized text, a number or date formatted for `en-US`, a wrong `lang` or `dir`, sideways scrolling or an axe violation in `en-XA` or `en-Arab`                    | `packages/storybook/test/pseudo-locale.test.mjs`, in `npm run test:storybook-i18n`                           |

The page check opens every page in both pseudo-locales: the landing page, the home and About tabs, a
project page, the asset editor and a steering source page. It checks them again with the
New Project and Organize dialogs open, a project color's tooltip, the canvas tooltip,
shape edit mode, the element editor, a color highlight, and the toasts for adding and
combining elements. It runs against a minified `vite build --mode e2e` bundle in
`dist/preview-app-e2e`, because production builds leave the pseudo-locales out. It also checks
that a directional icon is mirrored in `en-Arab`. It has no `allow` entries. The fixture's asset,
project and source names are user data, and the element editor's SVG attribute names are code: text
that shows one by itself is marked `translate="no"`, and the check skips a value that a message
interpolates into an attribute, such as the name in an `aria-label`.

The story check opens every story in the static Storybook build in both pseudo-locales, as
each first renders, and runs the story's axe checks again. Storybook sets the frame's title to the
story ID, so `packages/storybook/.storybook/preview-head.html` marks that `<title>`
`translate="no"`, which the check skips.

`.oxlintrc.i18n.json`, `tools/i18n-plugin.mjs`, `.stylelintrc.i18n.json`,
`i18n/pseudo-locale.ts`, `i18n/catalog-check.ts` and `test/pseudo-locale-page.ts` are
copied unchanged from corpo. Oxfmt skips them; don't edit them here. `.stylelintrc.json`
extends the shared Stylelint configuration, reads HTML files with `postcss-html` so the
landing page template's `<style>` is checked too, and skips build output. Tests and their
fixtures (`*.test.tsx`) may contain literal English and format without a locale.
Stories may too as far as lint goes, but the story check fails on any English they show in
a pseudo-locale.

### Running the checks locally

```bash
npm run lint        # react/jsx-no-literals and active-locale, then Stylelint
npm run test:i18n   # catalog check, then every page in en-XA and en-Arab
npm run preview     # then open http://localhost:4178/preview/index.html?lng=en-XA or ?lng=en-Arab
npm run build:storybook && npm run test:storybook-i18n   # every story in en-XA and en-Arab
npm run storybook   # then pick a language from the Locale toolbar menu
```

### What isn't covered

- Text outside JSX that isn't rendered on a checked page: the Copilot canvas mode,
  other toasts and states the page check doesn't open. Their text is in the catalog,
  but nothing fails if new text there isn't.
- Keys built at runtime.
- Physical positions set from script or in JSX `style` props, such as the canvas guides
  and handles. Stylelint reads only CSS and HTML files.
- A locale passed in a variable. The formatting lint can't tell whether it holds the
  active language.
- Story states that need interaction, such as an open dialog, menu or popover, and
  Storybook's generated Docs pages. The story check only sees each story as it first
  renders.
- Choosing the landing page's language. The site root is always the source language,
  and nothing links between the languages' pages except their `hreflang` alternates.
- The SVG assets, the generated PNGs, Mermaid diagram contents, and the spec text.
- How real languages behave: their lengths, fonts, line breaking and plural rules.
  Before a public release, work through the standard's manual checklist in both
  pseudo-locales.

## GitHub Copilot App

The app configuration lives in `.github/github-app.yml`. Review and accept it
in the app before using the repository scripts.

- **Setup** runs on session creation and can also be rerun manually. It installs
  npm dependencies using the existing registry-aware installer, Pillow using
  `python3 -m pip`, and Playwright Chromium. Node.js and Python must already be
  installed, with Python available as `python3` on `PATH` to match PNG generation.
- **Preview** starts the existing preview workflow. The app detects its ready
  message and opens `/preview/index.html` in the integrated browser.
- **Generate PNGs**, **Capture screenshots**, and **Full logo workflow** run the
  existing export commands on demand.

The preview uses port 4178 by default; stop another session's preview before
starting this one on the same port. No archive cleanup script is configured,
so archiving does not run any repository-defined file deletion.

## Prompt-Driven Authoring

Logos and glyphs are designed to be created primarily through VS Code Copilot Chat. Use the provided prompt file to start an interactive session:

```
/create-svg-asset
```

The agent will interview you for the design intent, generate the SVG, register it in the manifest, and run the pipeline. See [docs/prompt-driven-authoring.md](docs/prompt-driven-authoring.md) for example prompts and SVG conventions.

## Usage Guide

### Adding a New Logo or Glyph (Manual)

Projects and assets are SVG files plus one catalog, `manifests/assets.json`
([ADR 0002](docs/adr/0002-store-assets-as-svg-files-with-a-json-manifest.md)).
The `/create-svg-asset` prompt and the Copilot canvas do these steps for you; to
add an asset by hand:

1. Pick the project. Find its `name` and `slug` in the `projects` list of
   `manifests/assets.json`; its SVGs live in `assets/svg/<project-slug>/`. To start
   a new project, use **New Project** on the app's home page, which adds the
   manifest entry and creates the directory.
2. Author the SVG at `assets/svg/<project-slug>/<id>.svg`, where `<id>` is a new
   kebab-case asset ID. Keep it minimal and editable — no baked raster artifacts.
3. Add an entry for it to the `assets` list in `manifests/assets.json`. `source` is
   the path from step 2, `project` is the project's display `name` (not its slug),
   and `variants` lists the PNG sizes and themes to export. `logoType` and `groups`
   are optional.

   ```json
   {
     "id": "overworld-compass",
     "label": "Overworld Compass",
     "source": "assets/svg/overworld/overworld-compass.svg",
     "project": "Overworld",
     "logoType": "Glyph",
     "groups": ["Overworld"],
     "variants": [
       { "size": 64, "theme": "light" },
       { "size": 64, "theme": "dark" }
     ]
   }
   ```

4. Run `npm run preview`, open `http://localhost:4178/preview/index.html`, and open
   the project. The asset's tile appears under **All Assets**; select it to open the
   editor.
5. Run `npm run generate:png` to produce `outputs/png/logo-sheet.png`.
6. Run `npm run capture` to produce `outputs/screenshots/preview-light.png` and `preview-dark.png`.

See the [manifest skill](.github/skills/wm-asset-manifest-spec/SKILL.md) for every
manifest field, including collections, tags and steering palettes.

### Adding a Mermaid Diagram Spec

1. Create or edit a markdown file in `specs/`, e.g. `specs/my-system.md`.
2. Add a Mermaid fenced block. Give it an `accDescr` line that says what the chart shows, so
   screen readers get more than its node labels. The chart is named by the file's `#` heading, so
   it doesn't need an `accTitle`.

   ````markdown
   ```mermaid
   flowchart LR
     accDescr: Input is processed into output.
     A[Input] --> B[Process] --> C[Output]
   ```
   ````

3. Run `npm run build:specs` to update `preview/spec-index.json`.
4. Refresh the preview at `http://localhost:4178/preview/index.html` — the diagram appears in the Markdown Diagram Specs panel.

### Running the Full Workflow

```bash
npm run workflow:logo
```

This runs `build:specs → generate:png → capture` in sequence. Use it after any authoring change to produce fresh outputs.

### Theme Toggle and Capture

The preview supports a `?theme=light` or `?theme=dark` query param for deterministic capture. Click **Toggle Theme** in the header or append `?theme=dark` to the URL manually. The capture script automatically captures both variants.

### Serving the Preview

```bash
npm run preview
# → http://localhost:4178/preview/index.html
```

To use a different port:

```bash
npm run dev --workspace @wm-asset-workflows/preview-app -- --port 5000
```

To stop Vite, press Ctrl+C in the terminal running the preview.

## Notes

- SVG sources in `assets/svg/` are the canonical source of truth — scripts never overwrite them.
- Mermaid blocks are for flow/architecture diagrams, not brand mark construction.
- `outputs/` is treated as generated content — do not commit generated PNGs unless intentional.
- `preview/spec-index.json` is also git-ignored (it is rebuilt from `specs/` on demand).

## Nx Workspace

The npm workspace is orchestrated by Nx. Each package has a `project.json` with independently cacheable targets, while the existing root commands remain stable:

- `packages/preview-app/` serves React TSX with Vite and builds to `dist/preview-app/`.
- `packages/preview-server/` compiles the TypeScript preview HTTP server to `dist/packages/preview-server/`.
- `packages/workflows/` compiles the spec indexing and screenshot capture CLIs.
- `packages/image-generation/` exposes a TypeScript CLI and keeps Pillow scripts as the rendering implementation.

Use `npx nx show projects` to list projects, `npx nx show project <name>` to inspect targets, and `npx nx run <project>:<target>` to run one package task.
