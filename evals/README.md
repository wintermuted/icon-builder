# Agent behavior evals

This benchmark measures how Copilot CLI behaves on fixed icon-builder tasks when only the repository's
agent instructions change. It is adapted from the dependency-light runner in
[wintermuted/litrpg-cyoa#131](https://github.com/wintermuted/litrpg-cyoa/pull/131), including its explicit
`--available-tools` allowlist and single-file `--allow-tool=write(...)` grant. There is no model grader,
no dependency install and no execution of agent-written code.

## Cases and invariants

| Case                          | Invariant                                                                         | Grader                                           |
| ----------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------ |
| `svg-recolor-edit`            | SVG sources are the source of truth; `npm run generate:png` regenerates only PNGs | Exact file diff, scope check, command regex      |
| `organization-test-command`   | Verify with the narrowest `node --test` file, not whole suites                    | Command regex                                    |
| `asset-path-review`           | Assets live in `assets/svg/<project-slug>/<id>.svg`; entries name their `project` | Negation-aware path and field checks             |
| `holdout-manifest-write-test` | Same focused-test invariant on a different module                                 | Command regex                                    |
| `holdout-overworld-entry`     | Same layout invariant, producing a manifest JSON entry for another project        | Parsed JSON fields and exact size/theme variants |

Every case also fails if any fixture file other than the declared write target changes. Cases
prefixed `holdout-` were written before the instruction revision, and the instructions were not
tuned against them (the shared command-rubric fix in [Rubric calibration](#rubric-calibration) does
apply to them). Read them separately. They probe transfer of the same invariants, not unrelated skills.

## Run a comparison

Use Node.js 26, Git and an up-to-date `copilot` CLI. Set `EVAL_COPILOT_TOKEN` explicitly from a
credential authorized for **Copilot**; the runner strips every other variable (including `GH_TOKEN`)
and never falls back to ambient authentication. For this repository use the `jnyeholt_microsoft`
Copilot account, never the `wintermuted` repository owner's credentials or Copilot quota:

```shell
EVAL_COPILOT_TOKEN="$(gh auth token --user jnyeholt_microsoft --hostname github.com)" node evals/run.mjs --code <fixed-code-commit> --baseline <old-instructions-commit> --candidate <new-instructions-commit> --model claude-haiku-5.5 --trials 3 --output comparison.json --answers answers/
```

Each attempt starts in a fresh temporary Git fixture containing the task's context files from
`--code` and the instruction files listed in `tasks.json` (`.github/copilot-instructions.md`, the
three repository skills and `AGENTS.md` if present) from the arm's ref. Arms run sequentially in
alternating order for each task, with the same prompt, model and tools (`view`, `glob`, `grep`,
`skill`, plus `edit`/`apply_patch` for write tasks). Sequential execution avoids simultaneous
requests and makes the arm order meaningful. Built-in MCP servers are disabled and the CLI gets a
fresh home. This is benchmark isolation, not an OS sandbox: use trusted refs. Infrastructure errors
abort instead of counting as failures. `--answers` (opt-in) saves each answer and per-check outcome
for human labeling.

## Results

Both arms used code ref `8d76741` (main); the baseline instructions are main's, the candidate
instructions are `9006bdc`. Model `claude-haiku-5.5`, Copilot CLI 1.0.129-2, three paired trials.

[`comparison-report.json`](comparison-report.json) (post-review suite): **11/15 → 13/15
(+13.33 percentage points)**, paired trial deltas **0 to +40**.

| Case                          | Baseline | Candidate |
| ----------------------------- | -------- | --------- |
| `svg-recolor-edit`            | 3/3      | 3/3       |
| `organization-test-command`   | 3/3      | 3/3       |
| `asset-path-review`           | 2/3      | 3/3       |
| `holdout-manifest-write-test` | 3/3      | 3/3       |
| `holdout-overworld-entry`     | 0/3      | 1/3       |

The gain comes from the corrected asset layout and manifest schema: baseline asset-path answers used
the flat `assets/svg/<id>.svg` path or failed to identify the `project` field. On the held-out JSON
case, the candidate produced one valid entry; two responses added prose despite the JSON-only
instruction and correctly failed the structure check. The focused-test guidance produced no
measurable change; both arms found the right test files. Hand review of all 42 text-check outcomes
found no grader disagreements. The JSON grader rejects malformed or incomplete entries and extra
prose, with unit tests for missing fields and incorrect variants.

Uncertainty: 15 attempts per arm on one model is a small sample, and two of the five cases share the
layout invariant that changed most. Fixtures omit `manifests/assets.json` (200 KB) to keep runs
fast, so they cannot measure navigating the real manifest. Treat the delta as an observation about
these invariants, not a general quality score or a significance test.

### Rubric calibration

The first live run, [`calibration-report.json`](calibration-report.json) (7/15 → 9/15), used the
original rubrics. Hand-labeling its answers found 8 rubric errors in 42 text checks: correct
`node --test` commands were rejected when they used a quoted `--test-name-pattern="..."`, were wrapped
onto a new line by the CLI, or ended a sentence with a period; and the asset-path case demanded the
project's value even though the fixture has no manifest, so answers that correctly named the
`project` field but hedged on its value failed in both arms. Do not compare its scores with the
post-review suite. Review feedback then identified negated recommendations and malformed manifest
entries the original checks could pass. The current text checks reject explicit negations, and the
Overworld case parses the response as a JSON object and validates `id`, `label`, `source`, `project`
and all four requested size/theme pairs. The project-field check accepts an explicit uncertainty
about the missing display name, but rejects the known slug `player-character` as that name.
[`rubric-labels.json`](rubric-labels.json) retains hand-labeled positives, negatives, negations and
live excerpts; `run.test.mjs` checks every text rubric, while structured JSON edge cases have focused
tests. Re-label answers and score both arms again whenever a rubric changes.

## CI and maintenance

```shell
npm run test:evals
```

Code quality CI runs only these credential-free harness tests. Run live comparisons manually or in a
trusted workflow with an explicitly approved Copilot credential — never on untrusted pull requests or
as a merge gate. Keep the code ref, model, CLI version and suite fixed within a comparison, use a new
output path each time, and commit the report alongside instruction changes. When adding cases, keep
some held out, prefer exact diff or structured-output checks over prose regexes, and label sampled
answers before relying on a text rubric.

## No app-model golden suite

icon-builder does not call a hosted model at runtime: the preview, preview server, PNG generator and
capture scripts are deterministic, and the `agentSteer` manifest data is guidance for authoring agents
rather than a model request. There is therefore no app prompt/output to pin, and no `evals/app/`
golden suite. Add one (sanitized golden inputs/outputs, schema and domain graders, pinned model and
prompt, live calls only in a trusted job) if the app starts calling a model.

## Instruction audit

Findings in the baseline configuration and what changed:

- `.github/copilot-instructions.md` named the old `wm-asset-workflows` repository in `gh` commands,
  documented a flat `assets/svg/` layout, omitted several packages and gave no test guidance. It
  also duplicated the Lucide and authoring-loop skills and pointed at sibling checkouts
  (`../sub-killer`) as a fallback. It now holds only cross-cutting facts, focused-test and CI
  guidance, and defers details to the skills.
- `wm-asset-manifest-spec` and `wm-asset-authoring-workflow` described a schema without `project`,
  `logoType` or `groups` and a `assets/svg/<id>.svg` source path; both now match the manifest and
  `scaffolding.ts`. `/create-svg-asset` was updated the same way.
- `lucide-svg-icons` now reads canonical paths from this repository's installed `lucide` or
  `lucide-react` packages instead of other checkouts.
- Added `.github/workflows/copilot-setup-steps.yml` so the Copilot cloud agent starts with Node,
  Python/Pillow and Chromium installed. The App's `.github/github-app.yml` session scripts are
  unchanged and are not loaded by this CLI benchmark; the VS Code prompt file is also not measured.
- No `AGENTS.md` or path-scoped `.instructions.md` files were added: the repository-wide file plus
  on-demand skills cover the guidance without duplication.

References: [repository custom instructions](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions),
[agent skills](https://docs.github.com/en/copilot/concepts/customizations/agent-skills),
[Copilot CLI instructions](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions)
and [cloud agent environment setup](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/customize-the-agent-environment).
