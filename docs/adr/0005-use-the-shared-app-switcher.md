# 0005: Use the shared app switcher package

- Status: Proposed
- Date: 2026-12-30
- Supersedes: None
- Superseded by: None

## Context

The footer should let a reader open the other apps on jnyeholt.io. The list of live apps changes without an icon-builder release, and https://jnyeholt.io/apps.json publishes it as `{ id, name, url, icon }` entries.

## Decision

The footer renders the `wm-app-switcher` custom element from `@wintermuted/ui-app-switcher`, the package shared from wintermuted-ui. The package fetches `apps.json` in the browser when a reader first focuses, points at or opens the switcher, and keeps a built-in list for when that fails.

## Alternatives considered

- A picker written in icon-builder. It would duplicate behavior that every app needs and drift from the others.
- A list fixed at build time. It would need a release for each change to the apps.

## Consequences

- icon-builder depends on the package being published to npm ([wintermuted/wintermuted-ui#153](https://github.com/wintermuted/wintermuted-ui/issues/153)).
- The browser makes a request to jnyeholt.io, so a Content Security Policy must allow `connect-src https://jnyeholt.io`, `img-src data:` and inline styles.
- Changes to the switcher's look and behavior arrive through package upgrades.
