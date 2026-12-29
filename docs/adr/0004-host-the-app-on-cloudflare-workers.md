# 0004: Host the app on Cloudflare Workers, following corpo's ADR 0007

- Status: Accepted
- Status note: Since December 29, 2026, the old address has shown the notice pages, which [run 52576849102](https://github.com/wintermuted/icon-builder/actions/runs/52576849102) of [`publish-moved-notice.yml`](https://github.com/wintermuted/icon-builder/blob/49889bea7f4f15f2923f3fe2bf63afa19a767f00/.github/workflows/publish-moved-notice.yml) published once, with no Pages preview left. That workflow, the Pages preview cleanup and the code only they used are deleted, so nothing publishes to Pages. [#159](https://github.com/wintermuted/icon-builder/pull/159) has the notice's source ([README](../../README.md#the-old-address)).
- Date: 2026-12-28
- Supersedes: [0003](0003-host-the-app-on-github-pages-with-pr-previews.md)
- Superseded by: None

## Context

[0003](0003-host-the-app-on-github-pages-with-pr-previews.md) published icon-builder on GitHub Pages at `https://wintermuted.github.io/icon-builder/`, with pull request previews under `previews/pr-<number>/` on the same site.

Google Safe Browsing flagged `wintermuted.github.io` as phishing ([wintermuted/corpo#403](https://github.com/wintermuted/corpo/issues/403)). Every app on that host shares the origin, so they share the flag. The owner decided to move every app off it ([wintermuted/corpo#407](https://github.com/wintermuted/corpo/issues/407)). corpo's [ADR 0007](https://github.com/wintermuted/corpo/blob/main/docs/adr/0007-host-each-app-on-cloudflare-workers.md) chose Cloudflare Workers, one Worker per app at its own subdomain of `jnyeholt.io`, and its [hosting runbook](https://github.com/wintermuted/corpo/blob/main/hosting/README.md) gives the steps.

icon-builder moved first, as the trial for the other apps ([#155](https://github.com/wintermuted/icon-builder/issues/155)):

- [#156](https://github.com/wintermuted/icon-builder/pull/156) made the build take its address from one setting, `SITE_URL`.
- [#157](https://github.com/wintermuted/icon-builder/pull/157) added the Worker's configuration from corpo's template.
- [#158](https://github.com/wintermuted/icon-builder/pull/158) deployed it from CI and replaced the Pages previews.
- [#159](https://github.com/wintermuted/icon-builder/pull/159) added notice pages for the old address.

It went live at `https://icon-builder.jnyeholt.io/` on December 28, 2026. icon-builder keeps no data in the browser, so readers have nothing to carry over, and its old address becomes notice pages straight away rather than serving the app for 90 days.

## Decision

We will host icon-builder as a static Cloudflare Worker at `https://icon-builder.jnyeholt.io/`, adopting corpo's ADR 0007, with no server-side code.

- **What's served.** CI's `build` and `site` jobs in [`code-quality.yml`](../../.github/workflows/code-quality.yml) assemble `_site`:
  - the landing and 404 pages at the root ([`site/`](../../site/));
  - the app at `preview/`;
  - Storybook at `storybook/`;
  - copies of `assets/svg/`, `manifests/assets.json` and `preview/spec-index.json`;
  - the badges at `badges/`.

  [`wrangler.jsonc`](../../wrangler.jsonc) serves that folder with no Worker script, at the custom domain only (`"workers_dev": false`). An unknown address gets the nearest `404.html` with a 404 status (`"not_found_handling": "404-page"`). [`site/public/_headers`](../../site/public/_headers) sets ADR 0007's baseline security headers, and lets wintermuted-ui's Storybook frame `storybook/` and read its story index.

- **One address for every build.** `code-quality.yml` sets `SITE_URL=https://icon-builder.jnyeholt.io/` for the whole workflow, pull requests included, so a preview is the build production would get. Asset and data URLs stay relative, so the same build works at a domain's root and under any path.
- **Production deploys from CI.** On a push to `main`, the `cloudflare` job deploys the `site` artifact with Wrangler once the `site` job has assembled it. It skips itself when its commit is no longer `main`'s head or its run has a later attempt, so an older run never replaces a newer deploy. The `cloudflare-health` job then checks the site, the app, Storybook and the badge without the token. A failed deploy fails `main`'s CI.
- **The token stays away from untrusted code.** The Cloudflare token and account ID are in the `cloudflare` environment, which only `main` can use. Every job that uses it runs only Wrangler, at the version the lockfile pins, on an artifact CI built. Those jobs run no `npm ci`, no repository scripts and no pull request code, and never run on `pull_request`.
- **Previews on `workers.dev`.** When a pull request's CI finishes, [`cloudflare-preview.yml`](../../.github/workflows/cloudflare-preview.yml) (`workflow_run`) publishes that run's `site` artifact as a Worker Preview. The preview is at `https://pr-<number>-icon-builder.wintermuted.workers.dev/`, and the workflow comments with the link. When the pull request closes, [`cloudflare-preview-cleanup.yml`](../../.github/workflows/cloudflare-preview-cleanup.yml) (`pull_request_target`) deletes the preview. Both use `main`'s `wrangler.jsonc` and lockfile. Neither runs for forks or Dependabot, and a preview is published only while its pull request is open.
- **The old address becomes a notice.** [`publish-moved-notice.yml`](../../.github/workflows/publish-moved-notice.yml), run once by hand, replaces everything on `gh-pages` and Pages with notice pages ([README](../../README.md#the-old-address)). Each says the site has moved and links to the same page at the new address, with no automatic redirect. Nothing else publishes to Pages. Once the notice is published and no Pages preview is left, the Pages cleanup and notice workflows are deleted.

## Alternatives considered

corpo's ADR 0007 weighs the alternatives for every app: Workers Builds, GitHub Pages with a custom domain, Netlify, Cloudflare Pages, one host with a path per app, and previews on a `jnyeholt.io` subdomain.

## Consequences

- The site no longer shares `wintermuted.github.io`'s origin or its Safe Browsing flag. A flag on `icon-builder.jnyeholt.io` would block it. ADR 0007's decision 7 says what to do then, starting with removing the Worker's custom domain.
- There's now a hosting account and a long-lived, account-wide token. Review any change to a job that uses the `cloudflare` environment against the token rules above. Rolling back a bad deploy happens in Cloudflare (the Worker's **Deployments** tab, or `npx wrangler rollback`), followed by a fix on `main` ([runbook](https://github.com/wintermuted/corpo/blob/main/hosting/README.md#rollback)).
- Every pull request from this repository's branches gets a preview of the app, Storybook and its own badge. Previews are on a different registrable domain from production, with `X-Robots-Tag: noindex`, and each is deleted when its pull request closes.
- The hosted site still only serves files. The editing routes in [`routes.ts`](../../packages/preview-server/src/routes.ts) don't exist there, so the hosted app is for viewing. Editing needs a local server, and changes reach the site when they merge to `main`.
- The repository is public, so production and every preview are publicly readable.
- The app page loads Mermaid from `cdn.jsdelivr.net`, so a future `script-src` in the Content-Security-Policy must allow it.
- The badges are published with the site they describe, so the README and the [accessibility statement](../accessibility.md) read them from `https://icon-builder.jnyeholt.io/badges/`.
- Deploys and previews use Actions minutes, and stop if the spending limit blocks the repository's CI.
