# jnyeholt.io

Icons for jnyeholt.io, a personal website.

## Icon treatments

- `jnyeholt-io-monogram.svg` — Monogram: An indigo J and sky N monogram on an ink tile.
- `jnyeholt-io-prompt.svg` — Prompt: A cream terminal prompt chevron with an orange cursor.
- `jnyeholt-io-dot-io.svg` — Dot IO: A drawn .io domain suffix: an orange dot, a sky i and an indigo o.
- `jnyeholt-io-globe.svg` — Globe: A cream wireframe globe with an orange node on its orbit.
- `jnyeholt-io-code-slash.svg` — Code Slash: Code brackets in indigo and sky around an orange slash.
- `jnyeholt-io-j-orbit.svg` — J Orbit: A cream J circled by a lime orbit with an orange satellite.
- `jnyeholt-io-homepage.svg` — Homepage: A browser window showing a personal homepage with an avatar and text lines.
- `jnyeholt-io-mono-monogram.svg` — Mono Monogram: A single-color ink JN monogram on a cream tile.

`jnyeholt-io-monogram.svg` is the initial primary icon and is assigned to the favicon, app
icon, and logo mark slots. The others are alternatives.

Palette: Ink #0F172A, cream #F8F5EE, indigo #6366F1, sky #38BDF8, orange #FB923C and lime #A3E635.

All icons have light/dark output variants registered at 16, 32, 64, 128, 192,
and 512 px.

## Wintermuted treatments

These treatments tie the site to the Wintermuted brand: its isometric cube and
hexagon, the muted RGB faces (#6F9B7A, #6F86B3, #B86F6F) on #101828, the grayscale
and white-outline variants, and the teal spark (#5EEAD4). They are grouped as Wintermuted.

- `jnyeholt-io-wm-cube-jn.svg` — Wintermuted Cube JN: The Wintermuted muted RGB cube mark with J and N drawn on its two side faces.
- `jnyeholt-io-wm-cube-jn-grayscale.svg` — Wintermuted Cube JN Grayscale: The grayscale Wintermuted cube mark on black with dark J and N on its side faces.
- `jnyeholt-io-wm-cube-prompt.svg` — Wintermuted Cube Prompt: The muted RGB cube mark with a terminal prompt printed on its right face.
- `jnyeholt-io-wm-hex-monogram.svg` — Wintermuted Hex Monogram: A JN monogram in muted green and blue inside the Wintermuted hexagon outline.
- `jnyeholt-io-wm-cube-spark.svg` — Wintermuted Cube Spark: The white outline Wintermuted cube with the teal Wintermuted spark on its top face.
- `jnyeholt-io-wm-browser-cube.svg` — Wintermuted Browser Cube: A browser window with muted RGB window dots framing the Wintermuted cube mark.
- `jnyeholt-io-wm-exploded-cube.svg` — Wintermuted Exploded Cube: The muted RGB cube mark with its faces pulled apart around a teal core.
- `jnyeholt-io-wm-outline-jn.svg` — Wintermuted Outline JN: The white outline Wintermuted cube with J and N stroked on its side faces.

## Authoring

Use the `/create-svg-asset` Copilot Chat prompt with:

```text
Project: jnyeholt.io
Directory: assets/svg/jnyeholt-io/
```

Add reference images to `assets/svg/jnyeholt-io/grounding/`. Register finished SVGs in `manifests/assets.json`.

## References

- [Create SVG Asset prompt](../../../.github/prompts/create-svg-asset.prompt.md)
- [Manifest specification](../../../.github/skills/wm-asset-manifest-spec/SKILL.md)
- [Authoring workflow](../../../.github/skills/wm-asset-authoring-workflow/SKILL.md)
