# LitRPG CYOA

Icons for the LitRPG choose-your-own-adventure app, mixing books, branching choices and game stats.

## Icon treatments

- `litrpg-cyoa-book-branch.svg` — Book Branch: An open parchment book with a golden path forking from its spine into two choices.
- `litrpg-cyoa-d20.svg` — D20: A crimson twenty-sided die drawn as a hexagon with parchment facet lines.
- `litrpg-cyoa-status-window.svg` — Status Window: A game status window with health, mana and experience bars.
- `litrpg-cyoa-sword-quill.svg` — Sword and Quill: A crossed sword and feather quill, joining adventure and writing.
- `litrpg-cyoa-choice-tree.svg` — Choice Tree: A branching story graph whose root splits into three colored endings.
- `litrpg-cyoa-level-up.svg` — Level Up: A crimson shield with gold trim and stacked up chevrons for leveling up.
- `litrpg-cyoa-dialogue-choice.svg` — Dialogue Choice: A parchment dialogue box offering two choices with a selection arrow.
- `litrpg-cyoa-mono-book.svg` — Mono Book: A single-color plum outline of an open book with a forking path, on parchment.

## Adopted icon: Book Branch

`litrpg-cyoa-book-branch.svg` is the adopted LitRPG CYOA logo. It is the primary
icon and is assigned to the favicon, app icon, and logo mark slots. The others are alternatives.

Palette: Plum #2B1D3A, parchment #EFE3C8, gold #E0B04A, crimson #C2453D, emerald #3FA37A and sky #6FA8DC.

All icons have light/dark output variants registered at 16, 32, 64, 128, 192,
and 512 px.

## Authoring

Use the `/create-svg-asset` Copilot Chat prompt with:

```text
Project: LitRPG CYOA
Directory: assets/svg/litrpg-cyoa/
```

Add reference images to `assets/svg/litrpg-cyoa/grounding/`. Register finished SVGs in `manifests/assets.json`.

## References

- [Create SVG Asset prompt](../../../.github/prompts/create-svg-asset.prompt.md)
- [Manifest specification](../../../.github/skills/wm-asset-manifest-spec/SKILL.md)
- [Authoring workflow](../../../.github/skills/wm-asset-authoring-workflow/SKILL.md)
