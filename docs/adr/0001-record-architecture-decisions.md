# 0001: Record architecture decisions

- Status: Accepted
- Date: 2026-12-21
- Supersedes: None
- Superseded by: None

## Context

icon-builder has no Architecture Decision Records. The reasons behind its architecture are spread across commit messages, pull request descriptions, the README and the plans in `.github/plans/`. The closest thing to a decision record is the "Decisions" list in [the bootstrap plan](../../.github/plans/2026-05-05-bootstrap-wm-asset-workflows.md), which states three decisions but not why they were made.

The README says logos and glyphs are created primarily through Copilot Chat, and Copilot agents also make code changes here, guided by [the agent instructions](../../.github/copilot-instructions.md). Without a recorded decision to check, an agent can't tell whether a change it is about to make reverses an earlier choice on purpose or by accident.

wintermuted is adopting one ADR standard across all active projects ([wintermuted/corpo#1](https://github.com/wintermuted/corpo/issues/1)). This repository's adoption is tracked in [#24](https://github.com/wintermuted/icon-builder/issues/24).

## Decision

We will record significant architecture decisions as ADRs in `docs/adr/`, following the [wintermuted ADR standard](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md).

- We will start each ADR from the [corpo ADR template](https://github.com/wintermuted/corpo/blob/main/adr/template.md), name it `NNNN-kebab-case-title.md`, and list it with its status in the [index](README.md).
- We will write an ADR for the kinds of decisions the standard lists, such as hosting, the persistence model and package boundaries, in the same pull request as the change.
- We will not rewrite accepted ADRs. A change of direction gets a new ADR that supersedes the old one.
- The agent instructions in `.github/copilot-instructions.md` will carry the standard's ADR instruction snippet, so agents read the relevant ADRs before architectural changes and propose new ones.

## Consequences

- The reasoning behind a design sits next to the code and is reviewed in the pull request that makes the change.
- Agents have a fixed place to check before they change hosting, storage or package boundaries.
- Every ADR change also updates the index. Accepted ADRs can't be edited in place, so a change of direction costs a new ADR.
- Decisions already in force are backfilled where they are expensive to reverse: [0002](0002-store-assets-as-svg-files-with-a-json-manifest.md) records how projects and assets are stored and [0003](0003-host-the-app-on-github-pages-with-pr-previews.md) records hosting. Other existing decisions, such as the split between Node.js and Python runtimes and the Nx package boundaries, are not yet recorded.
- Per-feature implementation plans stay in `.github/plans/`. They don't need ADRs.
