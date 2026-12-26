---
name: wm-asset-manifest-spec
description: >
  wm-asset-workflows manifest and spec formats — the assets.json schema for
  registering SVG logos/glyphs, and the markdown Mermaid spec format for
  diagram specs. Use when adding a new asset to the manifest, editing variants,
  writing a Mermaid spec file, or understanding how the preview and PNG generator
  consume these files.
---

# wm-asset-workflows — Manifest and Spec Formats

## Asset Manifest (`manifests/assets.json`)

The manifest is the central catalog consumed by:

- The React preview app (`packages/preview-app/src/main.tsx`, bundled by Vite) to render projects and logo tiles
- The PNG generator (`packages/image-generation/src/generate_images.py`) to produce output sheets

### Schema

```json
{
  "projects": [{ "name": "Project Name", "slug": "project-slug", "primaryAssetId": "asset-id" }],
  "assets": [
    {
      "id": "asset-id",
      "label": "Human Readable Label",
      "source": "assets/svg/project-slug/asset-id.svg",
      "project": "Project Name",
      "logoType": "Glyph",
      "groups": ["Project Name"],
      "variants": [
        { "size": 64, "theme": "light" },
        { "size": 64, "theme": "dark" },
        { "size": 128, "theme": "light" },
        { "size": 128, "theme": "dark" }
      ]
    }
  ]
}
```

### Field Reference

| Field              | Type     | Description                                                                        |
| ------------------ | -------- | ---------------------------------------------------------------------------------- |
| `id`               | string   | Kebab-case identifier, must match the SVG filename (without extension)             |
| `label`            | string   | Human-readable display name shown in preview tiles and PNG sheets                  |
| `source`           | string   | `assets/svg/<project-slug>/<id>.svg`, relative to the repo root                    |
| `project`          | string   | The owning project's display `name` (not its slug); missing → "Unassigned Project" |
| `logoType`         | string   | Optional free-text classification, e.g. `"Glyph"` or `"Logomark"`                  |
| `groups`           | string[] | Optional display groups                                                            |
| `variants`         | array    | List of output variant descriptors                                                 |
| `variants[].size`  | number   | Output dimension in px (square)                                                    |
| `variants[].theme` | string   | `"light"` or `"dark"` — controls background treatment in PNG output                |

Projects carry `name`, `slug` (directory under `assets/svg/`; a few older projects omit it), `primaryAssetId`, `iconSlots`, optional `documentation`/`samplePrompts`, and `agentSteer` (see below). Renaming a project rewrites its slug directory prefix and each asset's `project`.

### Naming Conventions

- Asset IDs must be kebab-case (e.g. `wm-spark`, `brand-mark`, `icon-settings`)
- `source` paths live in the owning project's directory, `assets/svg/<project-slug>/` — never outside `assets/svg/`
- Add all intended sizes/themes as separate variant objects

### Canvas authoring

The repository's Copilot canvas can create projects and register SVGs through
`create_project` and `create_asset`. Supply an existing project name, a unique
kebab-case ID, a label, complete SVG source, and explicit size/theme variants.
The source path is derived from the project directory and asset ID, not supplied
by the agent. Existing files and duplicate IDs are never overwritten.
Use `read_asset` followed by `save_asset` with its returned revision to update
an existing SVG. Save or discard unsaved canvas edits before agent writes.

### Example

```json
{
  "assets": [
    {
      "id": "wm-spark",
      "label": "WM Spark",
      "source": "assets/svg/wintermuted-brand/wm-spark.svg",
      "project": "Wintermuted Brand",
      "logoType": "Logomark",
      "groups": ["Wintermuted", "Marks"],
      "variants": [
        { "size": 64, "theme": "light" },
        { "size": 64, "theme": "dark" },
        { "size": 128, "theme": "light" },
        { "size": 128, "theme": "dark" }
      ]
    }
  ]
}
```

### Project Collections and Tags

Each entry in `projects` may have optional organization metadata:

```json
{
  "name": "Blog Logo",
  "organization": {
    "collections": [
      {
        "id": "stable-collection-id",
        "name": "Dead Channel",
        "assetIds": ["blog-dead-channel"],
        "tags": ["cyberpunk"]
      }
    ],
    "tags": ["cyberpunk", "monochrome"],
    "assetTags": { "blog-dead-channel": ["monochrome"] }
  }
}
```

- Collections are non-hierarchical, can be empty, and may share assets.
- Collection IDs are stable; `assetIds` must reference assets in the same project.
- `tags` is the project-wide registry of reusable text tags. Asset and collection
  assignments must reference it; collection tags are not inherited by assets.
- Names are trimmed and unique ignoring case within their project; collection
  names allow 100 characters and tag names allow 60 characters.
- The preview updates this metadata through `POST /~project-organization` using
  individual validated commands, preserving unrelated project and asset fields.
  `create-collection` accepts an optional `assetId` to create the collection
  and add a same-project asset in one update without changing other memberships.
  The asset Organize modal submits `set-asset-organization` with `assetId`,
  `collectionIds`, optional `newCollections` (names), and `tags` in one atomic
  update. Names are trimmed and matched ignoring case against existing collections
  or the tag registry; new entries are created and assigned together on Submit.
  Invalid memberships or tags reject the entire submission without writing.
- Deleting a collection never deletes assets. Renaming or deleting a tag updates
  all of that project's assignments. Missing organization metadata is allowed.

### Steering Image Palettes

Uploaded steering images store their analyzed dominant colors on the source record. Favorite colors are shared at the project level:

```json
{
  "agentSteer": {
    "sources": [
      {
        "kind": "image",
        "src": "assets/svg/project/grounding/reference.png",
        "palette": [{ "hex": "#257375", "percentage": 12.11 }]
      }
    ],
    "favoriteColors": ["#257375", "#123456"],
    "customColors": ["#123456"]
  }
}
```

- `palette` contains up to ten colors ordered by pixel frequency.
- `palette[].hex` is an uppercase six-digit hex color.
- `palette[].percentage` is the approximate percentage of analyzed opaque pixels.
- `favoriteColors` contains the project-level colors selected in the preview UI.
- `customColors` contains validated colors added with the project color picker.

---

## Mermaid Diagram Specs (`specs/*.md`)

Spec files are plain markdown with Mermaid fenced code blocks. The `workflows:build-specs` target (`packages/workflows/src/build-spec-index.ts`) extracts all Mermaid blocks and writes them to `preview/spec-index.json` for display in the browser preview's Diagram Specs panel.

### Format

````markdown
# Spec File Title

Optional prose description.

```mermaid
flowchart LR
  accDescr: A straight line from authoring an SVG to capturing screenshots of it.
  A[Asset Request] --> B[SVG Authoring]
  B --> C[Preview in Browser]
  C --> D[PNG Generation]
  D --> E[Screenshot Capture]
```
````

Additional sections and multiple Mermaid blocks are supported in one file.

### Rules

- Any `.md` file in `specs/` is scanned for Mermaid blocks
- The first `# Heading` in each file is used as the spec group title in the preview
- Multiple Mermaid blocks per file are extracted as separate diagram tiles
- The preview names each chart for screen readers by that title, so give each block an `accDescr` that says what the chart shows instead of an `accTitle`
- Mermaid is for flows and architecture diagrams — not for constructing brand marks or logos

### Rebuild After Changes

```bash
npm run build:specs
```

This regenerates `preview/spec-index.json`. The file is git-ignored; always rebuild before previewing.
