# Player Character

## Adopted icon: User management

`player-character-users.svg` uses the canonical Lucide UsersRound glyph in
soft white on a charcoal tile. This is the selected design, without the RPG
sword badge. This monochrome treatment is the primary project
icon and is assigned to the favicon, app icon, and logo mark slots.
The Lucide ISC license notice is retained in the SVG source.

## RPG party variation

`player-character-party.svg` preserves the monochrome users glyph and adds a
circular sword badge for an adventuring-party motif. It uses the canonical
Lucide UsersRound and Sword glyphs, with their ISC notice retained in the SVG.
This is a separate alternative; the plain users icon remains primary.

## Initial monogram alternative

`player-character-app.svg` combines a mint P, lavender C, and coral character dot
on a navy tile. It is retained as an alternative, without any assigned icon slots.

All icons have light/dark output variants registered at 16, 32, 64, 128, 192,
and 512 px.

## Authoring

Use the `/create-svg-asset` Copilot Chat prompt with:

```text
Project: Player Character
Directory: assets/svg/player-character/
```

Add reference images to `assets/svg/player-character/grounding/`. Register finished SVGs in `manifests/assets.json`.

## References

- [Create SVG Asset prompt](../../../.github/prompts/create-svg-asset.prompt.md)
- [Manifest specification](../../../.github/skills/wm-asset-manifest-spec/SKILL.md)
- [Authoring workflow](../../../.github/skills/wm-asset-authoring-workflow/SKILL.md)
