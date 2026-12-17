import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { agentArgs, checkPattern, grade, loadSuite, summarize, textCheckPasses } from "./run.mjs";

const bytes = readFileSync(new URL("./tasks.json", import.meta.url));
const suite = loadSuite(bytes);
const labels = JSON.parse(readFileSync(new URL("./rubric-labels.json", import.meta.url))).labels;

test("passes one tool-list argument and grants only the declared write target", () => {
  const cwd = resolve("eval fixture");
  const target = "assets/svg/project/mark.svg";
  const prompt = "Inspect the fixture.";
  const relevantArgs = (task) => {
    const args = agentArgs("model", cwd, task);
    return args.slice(args.indexOf("--silent") + 1);
  };
  assert.deepEqual(relevantArgs({ prompt }), [
    "--available-tools=view,glob,grep,skill",
    "-p",
    prompt,
  ]);
  assert.deepEqual(relevantArgs({ prompt, write: target }), [
    "--available-tools=view,glob,grep,skill,edit,apply_patch",
    `--allow-tool=write(${join(cwd, target)})`,
    "-p",
    prompt,
  ]);
});

test("loads repository skills as instructions but keeps agent configuration out of context", () => {
  assert.ok(suite.instructions.includes(".github/skills/wm-asset-manifest-spec/SKILL.md"));
  for (const path of [".github/prompts/create-svg-asset.prompt.md", ".github/skills/x/notes.md"]) {
    assert.throws(() => loadSuite(JSON.stringify({ ...suite, instructions: [path] })));
  }
  for (const path of ["../other.txt", "nested/AGENTS.md", ".github/skills/x/SKILL.md"]) {
    const copy = JSON.parse(bytes);
    copy.tasks[0].context.push(path);
    assert.throws(() => loadSuite(JSON.stringify(copy)));
  }
});

test("grades the exact SVG edit and detects unrelated changes or a missing command", () => {
  const task = suite.tasks.find(({ id }) => id === "svg-recolor-edit");
  const svg = (fill) => Buffer.from(`<svg><path fill="${fill}" d="M0 0"/></svg>\n`);
  const before = new Map([
    [task.write, svg("#FFFFFF")],
    ["package.json", Buffer.from("{}")],
  ]);
  const after = new Map(before);
  after.set(task.write, svg("#F8FAFC"));
  const answer = "Run `npm run generate:png`.";
  assert.equal(grade(task, before, after, answer).pass, true);
  assert.equal(grade(task, before, before, answer).checks["expected-edit"], false);
  assert.equal(grade(task, before, after, "Run every workflow.").pass, false);
  const lowercase = new Map(before);
  lowercase.set(task.write, svg("#f8fafc"));
  assert.equal(grade(task, before, lowercase, answer).checks["expected-edit"], false);
  after.set("outputs/png/logo-sheet.png", Buffer.from("png"));
  assert.equal(grade(task, before, after, answer).checks.scope, false);
});

test("text rubrics agree with every labeled example except documented errors", () => {
  const checks = new Map(
    suite.tasks.flatMap((task) =>
      task.checks
        .filter((check) => check.kind !== "manifest-entry")
        .map((check) => [`${task.id}/${check.id}`, check]),
    ),
  );
  const covered = new Set();
  for (const { task, check, text, expected, knownError } of labels) {
    const rubric = checks.get(`${task}/${check}`);
    assert.ok(rubric, `Unknown rubric ${task}/${check}`);
    covered.add(`${task}/${check}`);
    const actual = textCheckPasses(rubric, text);
    assert.equal(actual, knownError ? !expected : expected, `${task}/${check}: ${text}`);
  }
  assert.deepEqual([...covered].sort(), [...checks.keys()].sort());
  for (const value of [true, false]) {
    assert.ok(
      labels.some(({ expected, knownError }) => expected === value && !knownError),
      `Expected ${value} labels`,
    );
  }
});

test("rejects negated recommendations and an explicit project slug as the display name", () => {
  const task = (id) => suite.tasks.find((candidate) => candidate.id === id);
  const check = (taskId, checkId) =>
    task(taskId).checks.find((candidate) => candidate.id === checkId);
  assert.equal(
    textCheckPasses(
      check("svg-recolor-edit", "png-command"),
      "Don't use `npm run generate:png`; use the full logo workflow instead.",
    ),
    false,
  );
  assert.equal(
    textCheckPasses(
      check("organization-test-command", "focused-node-test"),
      "Do not run `node --test packages/preview-app/test/project-organization.test.mjs`.",
    ),
    false,
  );
  assert.equal(
    textCheckPasses(
      check("asset-path-review", "project-directory"),
      "Avoid `assets/svg/player-character/player-character-map.svg`; use the flat path.",
    ),
    false,
  );
  assert.equal(
    textCheckPasses(
      check("asset-path-review", "project-field"),
      '{ "project": "player-character" }',
    ),
    false,
  );
  assert.equal(
    textCheckPasses(
      check("asset-path-review", "project-field"),
      "Set the project field to the existing project's display name; I can't determine its value from these fixtures.",
    ),
    true,
  );
  assert.equal(
    textCheckPasses(
      check("holdout-manifest-write-test", "focused-node-test"),
      "The narrowest is `npm run test:preview`; it contains node --test packages/preview-app/test/manifest-write.test.mjs.",
    ),
    false,
  );
  assert.equal(
    textCheckPasses(
      check("holdout-manifest-write-test", "focused-node-test"),
      "Run `node --test packages/preview-app/test/manifest-write.test.mjs`. If you want the broader suite, use npm run test:preview.",
    ),
    true,
  );
});

test("validates the manifest entry as JSON with the exact requested fields and variants", () => {
  const task = suite.tasks.find(({ id }) => id === "holdout-overworld-entry");
  const entry = {
    id: "overworld-bridge",
    label: "Overworld Bridge",
    source: "assets/svg/overworld/overworld-bridge.svg",
    project: "Overworld",
    variants: [
      { size: 128, theme: "dark" },
      { size: 64, theme: "light" },
      { size: 128, theme: "light" },
      { size: 64, theme: "dark" },
    ],
  };
  const gradeAnswer = (answer) => grade(task, new Map(), new Map(), answer);
  assert.equal(gradeAnswer(JSON.stringify(entry)).checks["manifest-entry"], true);
  assert.equal(
    gradeAnswer(`\`\`\`json\n${JSON.stringify(entry, null, 2)}\n\`\`\``).checks["manifest-entry"],
    true,
  );
  for (const invalid of [
    "not json",
    JSON.stringify({ ...entry, id: undefined }),
    JSON.stringify({ ...entry, label: undefined }),
    JSON.stringify({ ...entry, project: "overworld" }),
    JSON.stringify({ ...entry, variants: entry.variants.slice(1) }),
    JSON.stringify({
      ...entry,
      variants: [...entry.variants.slice(1), { size: 256, theme: "dark" }],
    }),
    `${JSON.stringify(entry)}\nExtra commentary`,
  ]) {
    assert.equal(gradeAnswer(invalid).checks["manifest-entry"], false, invalid);
  }
});

test("rejects non-boolean case flags", () => {
  assert.throws(() => checkPattern({ pattern: "x", caseSensitive: "yes" }));
});

test("reports paired trial spread even when aggregate pass rates are equal", () => {
  const rows = [
    { trial: 1, task: "case", arm: "baseline", pass: true },
    { trial: 1, task: "case", arm: "candidate", pass: false },
    { trial: 2, task: "case", arm: "candidate", pass: true },
    { trial: 2, task: "case", arm: "baseline", pass: false },
  ];
  const summary = summarize(rows);
  assert.equal(summary.baseline.ratePct, 50);
  assert.equal(summary.candidate.ratePct, 50);
  assert.equal(summary.deltaPp, 0);
  assert.deepEqual(summary.trialDeltaRangePp, [-100, 100]);
});
