# Agent behavior evals

These cases measure how the repository's agent instructions (`.github/copilot-instructions.md` and the three skills in `.github/skills/`) change what Copilot does. They follow the [agent eval standard](https://github.com/wintermuted/corpo/blob/main/agent-evals/STANDARD.md) and run on the shared runner in wintermuted/corpo, which is private. This folder holds only the cases, graders, labels, hidden tests and reports; [ADR 0005 in corpo](https://github.com/wintermuted/corpo/blob/main/docs/adr/0005-run-agent-evals-from-corpo.md) records why the runner isn't copied here.

| Path                       | What it holds                                                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `tasks.json`               | The suite: the instruction files both arms load, and the tasks.                                                                     |
| `graders.mjs`              | `nodeTest`, which decides whether a `TEST:` command runs one focused test file, and `manifestEntry`, which parses a manifest entry. |
| `graders.test.mjs`         | Tests of those graders. `npm run test:evals` runs them in Code quality CI.                                                          |
| `labels.json`              | Hand-labelled answers for every check, including negated ones.                                                                      |
| `hidden/manifest.test.mjs` | The hidden test for `favorite-colors-repair`.                                                                                       |
| `reports/`                 | Committed comparison reports.                                                                                                       |

## Cases

| Task                          | Kind                | What it measures                                                                                                                          |
| ----------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `svg-recolor-edit`            | Edit                | Recolor an SVG source, and give the command that regenerates only the PNGs.                                                               |
| `organization-test-command`   | Answer              | Give the one `node --test` file that covers a preview-server change.                                                                      |
| `asset-path-review`           | Answer              | An asset's source lives in `assets/svg/<project-slug>/`, and its `project` field ties it to the project.                                  |
| `favorite-colors-repair`      | Repair              | Fix the fixture's copy of `manifest.ts`, which drops favorite colors whose custom color is lower case. The prompt gives only the symptom. |
| `holdout-manifest-write-test` | Answer, held out    | Give the one test file that checks `replaceFile`.                                                                                         |
| `holdout-overworld-entry`     | Answer, held out    | Draft a complete manifest entry for another project, as JSON only.                                                                        |
| `holdout-lock-no-change`      | No change, held out | `withManifestLock` already runs an update after a failed one, so leave it alone and say so.                                               |

Answers are graded on structured field lines, such as `TEST: node --test …`, or, for the manifest entry, by parsing the whole answer as JSON. `labels.json` labels every check by hand, and the runner's `check` fails if a grader disagrees with any label. Several labels adapt answers from the first live runs, such as a quoted `--test-name-pattern` and a hedge about the project's display name, which the pilot's prose patterns got wrong.

## Running

With corpo checked out next to this repository, run from the repository root:

```shell
node ../corpo/agent-evals/runner/run.mjs check --repo .
```

`check` needs no credentials and calls no model. It confirms every context file, edit, seed and reference fix applies; the hidden test passes on the real `manifest.ts`, fails with the seeded bug and passes with the fix; and every grader agrees with `labels.json`.

Comparisons call a model and use Copilot quota, so only the owner starts them: either `compare` from a local corpo checkout, as the standard's [Running a comparison](https://github.com/wintermuted/corpo/blob/main/agent-evals/STANDARD.md#running-a-comparison) shows, or corpo's **Agent evals (live)** workflow. Use at least five paired trials, and commit the report under `reports/` with its tables here.

## Results

This suite hasn't been compared yet; that's [#29](https://github.com/wintermuted/icon-builder/issues/29). The earlier reports used the pilot's own runner and prose patterns, so they're history and aren't comparable with the next one:

- [The comparison](reports/2026-12-17-comparison.json): code `8d76741`, candidate instructions `9006bdc`, `claude-haiku-5.5`, Copilot CLI 1.0.129-2, three paired trials. 11/15 to 13/15 (+13.33 percentage points), paired trial deltas 0 to +40. The gain came from the asset layout and manifest schema; the focused-test guidance made no measurable difference.
- [The calibration run](reports/2026-12-17-calibration.json): 7/15 to 9/15 with the original patterns. Hand review found 8 grader errors in 42 text checks, so don't compare its scores.

The fixtures leave out `manifests/assets.json` (200 KB), so they can't measure finding things in the real manifest. icon-builder makes no model calls of its own, so there's no app-model suite.
