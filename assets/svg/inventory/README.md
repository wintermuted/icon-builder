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

## Adopted icon: Kitchen Fridge

`inventory-kitchen-fridge.svg` is the adopted Inventory logo, reflecting the app's kitchen
focus. It is the primary icon and is assigned to the favicon, app icon, and logo mark slots.
The others are alternatives.

Palette: Forest #14352B, kraft #D9A066, tape #F2D16B, mint #7FD1AE, slate #E8EDF0 and red #E2574C.

All icons have light/dark output variants registered at 16, 32, 64, 128, 192,
and 512 px.

## Kitchen treatments

The app's current focus is kitchen inventory and cooking. These treatments
use the same palette, plus carrot orange #F28C38, and are grouped as Kitchen.

- `inventory-kitchen-pantry-jar.svg` — Pantry Jar: A glass pantry jar half full of grain, with a kraft lid and yellow label.
- `inventory-kitchen-stock-pot.svg` — Stock Pot: A light cooking pot with a mint lid and rising steam.
- `inventory-kitchen-fridge.svg` — Fridge: A refrigerator with a yellow shopping-list note stuck to its door.
- `inventory-kitchen-spice-rack.svg` — Spice Rack: Three spice jars in red, yellow and green on a kraft shelf.
- `inventory-kitchen-recipe-card.svg` — Recipe Card: A recipe card listing ingredients as colored dots beside text lines.
- `inventory-kitchen-grocery-bag.svg` — Grocery Bag: A kraft grocery bag holding leafy greens, a carrot and a baguette.
- `inventory-kitchen-chef-hat.svg` — Chef Hat: A white chef's hat with a mint check badge, marking a meal ready to cook.
- `inventory-kitchen-mono-pot.svg` — Mono Pot: A single-color forest-green outline of a steaming pot on a light tile.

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
