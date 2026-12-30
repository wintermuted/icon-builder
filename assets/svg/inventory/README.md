# Inventory

Icons for the Inventory app, which tracks stored items.

## Icon treatments

- `inventory-box.svg` — Box: A taped kraft cardboard box in isometric view on a forest-green tile.
- `inventory-barcode.svg` — Barcode: A white inventory label with a barcode and a mint status strip.
- `inventory-shelves.svg` — Shelves: A shelving unit stocked with kraft, mint and yellow boxes.
- `inventory-checklist.svg` — Checklist: A clipboard stock checklist with mint checks and one open item.
- `inventory-tag.svg` — Tag: A kraft inventory tag with a string loop and barcode lines.
- `inventory-stack.svg` — Stack: Three taped boxes stacked in a pyramid.
- `inventory-box-check.svg` — Box Check: A kraft box with a mint check badge confirming stock.
- `inventory-mono-box.svg` — Mono Box: A single-color forest-green outline of a taped box on a light tile.

`inventory-box.svg` is the initial primary icon and is assigned to the favicon, app
icon, and logo mark slots. The others are alternatives.

Palette: Forest #14352B, kraft #D9A066, tape #F2D16B, mint #7FD1AE, slate #E8EDF0 and red #E2574C.

All icons have light/dark output variants registered at 16, 32, 64, 128, 192,
and 512 px.

## Authoring

Use the `/create-svg-asset` Copilot Chat prompt with:

```text
Project: Inventory
Directory: assets/svg/inventory/
```

Add reference images to `assets/svg/inventory/grounding/`. Register finished SVGs in `manifests/assets.json`.

## References

- [Create SVG Asset prompt](../../../.github/prompts/create-svg-asset.prompt.md)
- [Manifest specification](../../../.github/skills/wm-asset-manifest-spec/SKILL.md)
- [Authoring workflow](../../../.github/skills/wm-asset-authoring-workflow/SKILL.md)
