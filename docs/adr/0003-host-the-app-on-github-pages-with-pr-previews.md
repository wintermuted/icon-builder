# 0003: Host the app on GitHub Pages with per-PR previews

- Status: Superseded
- Status note: Since [#78](https://github.com/wintermuted/icon-builder/issues/78), production deploys from the `deploy` job in [`code-quality.yml`](../../.github/workflows/code-quality.yml) on every push to `main`, after the page scans, with the [WCAG checks badge](../accessibility.md#automated-checks) at `badges/accessibility.json`, and `deploy-preview-pages.yml` publishes only pull request previews. Every deploy and the cleanup queue in order in the `pages` concurrency group. Since [#56](https://github.com/wintermuted/icon-builder/issues/56), the cleanup deploys Pages after removing a closed pull request's preview, so it stops being served within minutes, and the cleanup and each preview deploy remove the preview of any other pull request that isn't open. Since [#154](https://github.com/wintermuted/icon-builder/issues/154), the build takes the site's address from one setting, `SITE_URL`, which CI reads from the repository's Pages settings with `actions/configure-pages`, so the pages name no host and the build works at a domain's root or under any path ([README](../../README.md#site-address)). The workflows take the deployed URLs from `configure-pages`' `base_url` and `deploy-pages`' `page_url` instead of building `https://<owner>.github.io/<repo>/`. Since [#155](https://github.com/wintermuted/icon-builder/issues/155)'s deploy pull request, following corpo's [ADR 0007](https://github.com/wintermuted/corpo/blob/main/docs/adr/0007-host-each-app-on-cloudflare-workers.md), production deploys to Cloudflare Workers at `https://icon-builder.jnyeholt.io/` from the `cloudflare` job in `code-quality.yml`, every CI build sets `SITE_URL` to that address, and pull requests get Cloudflare previews from `cloudflare-preview.yml`. Pages no longer deploys, so `https://wintermuted.github.io/icon-builder/` keeps its last deploy, and `deploy-preview-pages.yml` is gone. `cleanup-preview-pages.yml` stays until the old address becomes a notice, to remove the Pages previews of pull requests opened before the move. `publish-moved-notice.yml`, run by hand once, replaces the old address, and everything on `gh-pages`, with notice pages that link to the same page at the new address ([README](../../README.md#the-old-address)). A later pull request for #155 supersedes this ADR.
- Date: 2026-12-28
- Supersedes: None
- Superseded by: [0004](0004-host-the-app-on-cloudflare-workers.md)

## Context

To be viewed, icon-builder needs only static files: the built app in `dist/preview-app/`, the SVGs, the manifest and the spec index ([0002](0002-store-assets-as-svg-files-with-a-json-manifest.md)). The shared component catalog built by Storybook is static too.

[#2](https://github.com/wintermuted/icon-builder/pull/2) (merged 2026-05-07) added the deploy and cleanup workflows. Its description says the deployment was "adapted from the pattern used in `wintermuted/ui-theme`", and asks for the Pages source to be set to GitHub Actions rather than the `gh-pages` branch. That precedent is the only reason recorded: #2 doesn't say why Pages was chosen over another host. Reconstructed: the app needs no server to be viewed, the repository is public and already on GitHub, and Pages needs no hosting account or credentials beyond the workflow's token.

Since then, the same deployment has gained Storybook at `storybook/` ([README](../../README.md#storybook-publishing)), a landing page at the site root ([README](../../README.md#pages-landing-page)), a bundle-size badge and health checks. The Pages API reports the site's build type as `workflow`.

## Decision

We will publish icon-builder as a static site on GitHub Pages, built and deployed by GitHub Actions, with no server-side code.

- Pushes to `main` that change the app, its data or its build inputs deploy production to `https://wintermuted.github.io/icon-builder/`: the landing page ([`site/index.html`](../../site/index.html)) at the root, the app at `preview/`, Storybook at `storybook/`, and copies of `assets/svg/`, `manifests/assets.json` and `preview/spec-index.json` ([`deploy-preview-pages.yml`](../../.github/workflows/deploy-preview-pages.yml)).
- Each pull request to `main` that changes those paths deploys an isolated preview under `previews/pr-<number>/`, comments with links to the app and Storybook, and records a GitHub deployment. Closing the pull request removes its directory ([`cleanup-preview-pages.yml`](../../.github/workflows/cleanup-preview-pages.yml)).
- The `gh-pages` branch holds the combined content, so production and previews coexist. Pages serves an artifact that the deploy workflow uploads from that branch, not the branch itself.
- The built app uses relative asset and data URLs, so one build works at the site root and under a pull request's prefix ([README](../../README.md#react-and-vite-preview)).

## Consequences

- There is no hosting account, server or credential to manage beyond the repository and its workflow token. Deployment changes are reviewed as workflow changes.
- Every pull request that changes the app gets a shareable preview of the app and Storybook. The workflow health-checks both before reporting success.
- The hosted site only serves files. The editing routes in [`routes.ts`](../../packages/preview-server/src/routes.ts) (`/~asset`, `/~scaffold`, `/~project` and the others) don't exist there, so the hosted app is for viewing. Editing needs a local server, from `npm run preview` or the Copilot canvas, and changes reach the site when they are merged to `main`.
- Asset and data URLs must stay relative, so the app keeps working one level below the site root and under `previews/pr-<number>/`.
- The repository is public, so production and every pull request preview are publicly readable.
- The deploy workflow needs write access to contents, Pages, pull requests and deployments, plus an `id-token`, and it force-pushes `gh-pages`. Both workflows share the `pages` concurrency group so they don't write `gh-pages` at the same time.
- The cleanup workflow only updates `gh-pages` and doesn't deploy, so a closed pull request's preview leaves the live site at the next deployment.
- Server-side behavior on the hosted site, such as saving or sign-in, would need another host and a superseding ADR.
