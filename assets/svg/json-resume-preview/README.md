# JSON Resume Preview

Icons for the JSON Resume preview app, which renders a resume.json file as a themed resume.

## Icon treatments

- `json-resume-preview-braces-page.svg` — Braces Page: A paper resume page with teal JSON braces on a navy tile.
- `json-resume-preview-resume-card.svg` — Resume Card: A profile card with a teal avatar and amber detail lines on navy.
- `json-resume-preview-preview-eye.svg` — Preview Eye: A paper eye whose teal iris holds JSON braces, suggesting a live resume preview.
- `json-resume-preview-split-pane.svg` — Split Pane: An editor window with JSON code lines on the left and a rendered resume on the right.
- `json-resume-preview-theme-stack.svg` — Theme Stack: Three stacked resume sheets in coral, amber and paper, representing switchable themes.
- `json-resume-preview-brace-person.svg` — Brace Person: A person silhouette framed by large teal JSON braces.
- `json-resume-preview-magnifier.svg` — Magnifier: A resume page under an amber magnifying glass that reveals JSON braces.
- `json-resume-preview-mono-outline.svg` — Mono Outline: A single-color navy outline of a resume page with JSON braces on a paper tile.

## Adopted icon: Theme Stack

`json-resume-preview-theme-stack.svg` is the adopted JSON Resume Preview logo. It is the primary
icon and is assigned to the favicon, app icon, and logo mark slots. The others are alternatives.

Palette: Navy #1E2A44, paper #F4F1EA, teal #2FB5A3, amber #F2B544 and coral #E86F5B.

All icons have light/dark output variants registered at 16, 32, 64, 128, 192,
and 512 px.

## Authoring

Use the `/create-svg-asset` Copilot Chat prompt with:

```text
Project: JSON Resume Preview
Directory: assets/svg/json-resume-preview/
```

Add reference images to `assets/svg/json-resume-preview/grounding/`. Register finished SVGs in `manifests/assets.json`.

## References

- [Create SVG Asset prompt](../../../.github/prompts/create-svg-asset.prompt.md)
- [Manifest specification](../../../.github/skills/wm-asset-manifest-spec/SKILL.md)
- [Authoring workflow](../../../.github/skills/wm-asset-authoring-workflow/SKILL.md)
