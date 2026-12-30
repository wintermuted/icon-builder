# Pixel Art Builder

Icons for the Pixel Art Builder app, a grid-based pixel drawing tool.

## Icon treatments

- `pixel-art-builder-pixel-heart.svg` — Pixel Heart: A chunky pink pixel heart with a white highlight on a dark tile.
- `pixel-art-builder-pixel-pencil.svg` — Pixel Pencil: A diagonal pixel-art pencil with a pink eraser and yellow body.
- `pixel-art-builder-grid-canvas.svg` — Grid Canvas: A drawing grid with a staircase of colored pixels being filled in.
- `pixel-art-builder-palette.svg` — Palette: A white painter's palette holding five square pixel paint swatches.
- `pixel-art-builder-pixel-cursor.svg` — Pixel Cursor: A pixelated cyan mouse cursor with a yellow sparkle.
- `pixel-art-builder-block-p.svg` — Block P: A letter P built from multicolored pixel blocks.
- `pixel-art-builder-pixel-hammer.svg` — Pixel Hammer: A pixel-art builder's hammer with colorful sparks.
- `pixel-art-builder-mono-block.svg` — Mono Block: A single-color pixel square with one detached pixel, on a light tile.

## Adopted icon: Pixel Heart

`pixel-art-builder-pixel-heart.svg` is the adopted Pixel Art Builder logo. It is the primary
icon and is assigned to the favicon, app icon, and logo mark slots. The others are alternatives.

Palette: Dark #1B1B2F with pink #FF5D8F, yellow #FFD23F, cyan #3EC1D3, green #7AE582 and purple #9B5DE5 pixels.

All icons have light/dark output variants registered at 16, 32, 64, 128, 192,
and 512 px.

## Authoring

Use the `/create-svg-asset` Copilot Chat prompt with:

```text
Project: Pixel Art Builder
Directory: assets/svg/pixel-art-builder/
```

Add reference images to `assets/svg/pixel-art-builder/grounding/`. Register finished SVGs in `manifests/assets.json`.

## References

- [Create SVG Asset prompt](../../../.github/prompts/create-svg-asset.prompt.md)
- [Manifest specification](../../../.github/skills/wm-asset-manifest-spec/SKILL.md)
- [Authoring workflow](../../../.github/skills/wm-asset-authoring-workflow/SKILL.md)
