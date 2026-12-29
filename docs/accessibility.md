# Accessibility statement for Icon Builder

[![WCAG 2.2 AA checks](https://img.shields.io/endpoint?url=https%3A%2F%2Fwintermuted.github.io%2Ficon-builder%2Fbadges%2Faccessibility.json)](https://github.com/wintermuted/icon-builder/actions/workflows/code-quality.yml?query=branch%3Amain)
[![Manual accessibility check: not yet](https://img.shields.io/badge/manual_check-not_yet-6e7781)](#manual-checks)

Icon Builder should be usable by everyone, including people who use a keyboard, a screen reader, zoom or reduced motion. This statement says what we check, what we know doesn't work yet and how to tell us about a barrier.

Last updated: December 28, 2026.

## Target

Icon Builder aims to meet the [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/) at Level AA, following the wintermuted accessibility standard. That means every Level A and Level AA success criterion, on every page and in every state you can reach, in the light and dark themes.

## Conformance status

Icon Builder hasn't been evaluated against every WCAG 2.2 Level A and AA success criterion, so we don't claim that it conforms. Its checks are below. Passing them doesn't mean it conforms.

## Automated checks

These checks run on every pull request and every push to `main`, and any violation fails the run. The checks badge at the top shows whether the page scans passed on `main`, for the build the site at `https://wintermuted.github.io/icon-builder/` shows, and [the latest results](https://github.com/wintermuted/icon-builder/actions/workflows/code-quality.yml?query=branch%3Amain) list each check.

| Check       | What it covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static lint | The standard's 27 jsx-a11y rules, on every `.tsx` file, with the plugin's other correctness rules.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Components  | Every Storybook story, 73 in all, checked with axe against WCAG 2.2 Level AA, in the light theme at the production and pull request paths and in the dark theme, and again in the `en-XA` and `en-Arab` pseudo-locales.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Pages       | 12 pages and states, checked with axe against WCAG 2.2 Level AA, in the light and dark themes at 1440 by 1024 CSS pixels: Home, About, a project page and its Group by menu, the asset editor with a custom palette color, its element editor, a steering source, the New Project and Organize dialogs, the landing page, the 404 page and the notice that replaces the old address's pages. The same 39 tests check the contrast of the SVG Diagnostics editors at rest, on hover and with focus in both themes; the keyboard in the asset editor's Colors section, the Group by menu and the color swatches; and that the app's pages and states fit a 360 and a 320 CSS pixel touch phone with WCAG 1.4.12 text spacing, in English and right to left, with the project page's color tooltips on screen. |

Automated checks find only some barriers. They don't check:

- what a screen reader announces, or keyboard-only use and focus order outside the parts named above;
- 200% zoom or reduced motion;
- whether names, labels and text alternatives make sense, only that they exist;
- axe rules outside the WCAG A and AA tags, such as best practices, AAA and experimental rules;
- states the checks don't reach, such as the Copilot canvas mode (`?canvas=1`), the unknown route, a missing project or asset, failed saves and other errors, empty states, toasts, the asset editor's other editors and menus, drag states and Storybook's generated Docs pages, unless a story renders them;
- the SVG assets under `assets/svg/` and the generated PNGs.

## Manual checks

In December 2026, a session went through the manual checklist on every page and state it could reach, 63 in all, including 9 that save changes, in the light and dark themes, in Chromium, at desktop width, at 200% and 400% zoom and with a phone emulated. It's recorded in [wintermuted/corpo#264](https://github.com/wintermuted/corpo/issues/264#issuecomment-8076695986), in a private repository, and the 11 issues it opened here, [#105](https://github.com/wintermuted/icon-builder/issues/105) to [#115](https://github.com/wintermuted/icon-builder/issues/115), are fixed. It reviewed the browser's accessibility tree instead of using a screen reader, so it isn't a whole pass yet: someone still needs to try the main tasks with NVDA and VoiceOver and on a real phone.

## Known limitations

None known.

## Tested with

- **Browsers:** Chromium, in the automated checks and the session pass.
- **Themes and modes:** light and dark, in English, and right to left in the `en-Arab` pseudo-locale.
- **Viewports:** 1440 by 1024 CSS pixels, and 360 and 320 CSS pixel touch phones, in the automated checks; 1280 by 900, 640 by 450, 320 by 256 and an emulated Pixel 7 in the session pass.
- **Assistive technology:** none yet; the manual checks will use NVDA with Firefox and VoiceOver with Safari.

Icon Builder relies on HTML, CSS, JavaScript and WAI-ARIA, and SVG, to work with your browser and assistive technology.

## Report a barrier

If something in Icon Builder stops you from using it, please tell us:

- [Open an issue](https://github.com/wintermuted/icon-builder/issues/new?labels=a11y&title=Accessibility%20barrier%3A%20). Say what you were trying to do, on which page, and which browser and assistive technology you use.

We'll add it to Known limitations and track the fix there.

## For contributors

### The checks

- **Lint.** `.oxlintrc.json` extends the shared `.oxlintrc.a11y.json`, which turns on the 27 jsx-a11y rules as errors. Keep that file identical to the corpo copy (Oxfmt skips it) and put repo-specific `settings.jsx-a11y` and rule options in `.oxlintrc.json`. Because this repo sets the `correctness` category to errors, the plugin's other correctness rules, such as `prefer-tag-over-role`, `no-autofocus` and `no-noninteractive-tabindex`, are errors too. `no-noninteractive-element-interactions` uses the upstream jsx-a11y recommended handler list, which leaves out drag events: `FileDropzone` accepts drops on its label, and its file input is the keyboard and screen reader path.
- **Storybook.** `@storybook/addon-a11y` runs axe after every story renders, with `parameters.a11y.test: "error"` and the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa` tags. `npm run test:storybook-pages` reads each story's a11y report from the static build and fails on any violation, and `npm run test:storybook-i18n` reads them again in both pseudo-locales. A story can't turn the check off; exclude a single axe rule with `parameters.a11y.config.rules` and a comment instead.
- **Pages.** `packages/preview-app/test/accessibility.test.mjs` loads the preview with fixture data and runs `@axe-core/playwright` with the same tags on each entry of its `pages` list. CI runs it against the production bundle. The 320 CSS pixel checks apply WCAG 1.4.12 text spacing, from `packages/preview-app/test/phone-context.mjs`, so a layout that only just fits CI's Linux fonts fails there too. The production landing page has only English, so its language links are checked in `packages/preview-app/test/pseudo-locale.test.mjs` instead, against the `--mode e2e` build, which has three languages: it reaches each landing page from another's links with the keyboard and runs axe with the same tags on each, and runs axe on the 404 page in each pseudo-locale. `packages/preview-app/test/moved-notice.test.mjs` runs axe with the same tags on the moved notice in each pseudo-locale. Those checks aren't in the badge's count.

### The checks badge

CI's `preview-tests` job runs the page scans in a step of their own, with `scripts/node/a11y-report.mjs` as a second `node:test` reporter, which records each test's result. `scripts/node/a11y-badge.mjs` turns that into a [Shields.io endpoint](https://shields.io/badges/endpoint-badge) file with the messages and colors the standard gives, such as `passing · 39 tests` or `failing · 2 of 39 tests`, and fails the step when the badge does. The `site` job puts the file at `badges/accessibility.json` in the built site, on pull requests too, and writes `failing · no scans ran` if the scans didn't run. Only a push to `main` deploys it, in the `cloudflare` job, which skips itself when its commit is no longer `main`'s head or its run has a later attempt. A pull request's Cloudflare preview shows that pull request's badge. `npm run test:a11y-badge` tests both scripts.

### Running the checks locally

```bash
npx playwright install chromium   # once, for the browser checks
npm run lint                      # jsx-a11y lint rules
npm run test:a11y                 # axe on the preview pages (Vite dev server, no build)
npm run build:storybook && npm run test:storybook-pages   # axe on every story
npm run storybook                 # the Accessibility panel shows each story's results
```

Failures list each axe rule with the selectors of the failing elements and, for contrast, the measured colors and ratio.

### Overrides

- The theme's light muted text color (`#6e6e6e`) is 4.43:1 on its strong surface (`#efefef`), under the 4.5:1 that WCAG 1.4.3 requires. `preview/styles.css` overrides `--wm-color-text-muted` to `#666` in the light theme until `@wintermuted/ui-theme` darkens the token ([#68](https://github.com/wintermuted/icon-builder/issues/68)).

### Keeping this statement current

Update this statement and its `Last updated` date in the pull request that changes what a check covers, fixes a known limitation or records a manual check, and add a newly filed barrier issue to Known limitations, as the standard's "Keeping the statement current" section says.
