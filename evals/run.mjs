import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseArgs, promisify } from "node:util";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const digest = (data) => createHash("sha256").update(data).digest("hex");
const git = (args, cwd = root) => execFileSync("git", args, { cwd, maxBuffer: 16 * 1024 * 1024 });

function trackedPath(path) {
  if (
    typeof path !== "string" ||
    !path
      .split("/")
      .every((part) => /^[\w.-]+$/.test(part) && ![".", "..", ".git"].includes(part.toLowerCase()))
  ) {
    throw new Error(`Not a portable fixture path: ${path}`);
  }
  return path;
}

function readBlob(ref, path, optional = false) {
  const entry = git(["ls-tree", ref, "--", path]).toString().trimEnd();
  if (!entry && optional) return undefined;
  const match = /^100(?:644|755) blob ([a-f0-9]+)\t(.+)$/.exec(entry);
  if (!match || match[2] !== path)
    throw new Error(`Expected a regular tracked file: ${ref}:${path}`);
  return git(["cat-file", "blob", match[1]]);
}

export function checkPattern({ pattern, caseSensitive }) {
  if (typeof pattern !== "string" || !pattern) {
    throw new Error("Expected a non-empty check pattern");
  }
  if (caseSensitive !== undefined && typeof caseSensitive !== "boolean") {
    throw new Error(`Expected a boolean caseSensitive flag for ${pattern}`);
  }
  return new RegExp(pattern, caseSensitive ? "" : "i");
}

export function textCheckPasses(check, answer) {
  if (!checkPattern(check).test(answer)) return false;
  if (
    check.rejectPattern &&
    checkPattern({ ...check, pattern: check.rejectPattern }).test(answer)
  ) {
    return false;
  }
  if (check.rejectBeforePattern) {
    const reject = checkPattern({ ...check, pattern: check.rejectBeforePattern }).exec(answer);
    const match = checkPattern(check).exec(answer);
    if (reject && (!match || reject.index < match.index)) return false;
  }
  return true;
}

function manifestEntryPasses(answer, expected) {
  let text = answer.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
  if (fenced) text = fenced[1].trim();

  let entry;
  try {
    entry = JSON.parse(text);
  } catch {
    return false;
  }
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
  if (
    entry.id !== expected.id ||
    entry.label !== expected.label ||
    entry.source !== expected.source ||
    entry.project !== expected.project ||
    !Array.isArray(entry.variants) ||
    entry.variants.some((variant) => !variant || typeof variant !== "object")
  ) {
    return false;
  }
  const variants = entry.variants.map(({ size, theme }) => `${size}:${theme}`).sort();
  return (
    variants.length === expected.variants.length &&
    variants.every((variant, index) => variant === expected.variants[index])
  );
}

export function loadSuite(bytes) {
  const suite = JSON.parse(bytes);
  if (!Array.isArray(suite.instructions) || !Array.isArray(suite.tasks) || !suite.tasks.length) {
    throw new Error("Expected instruction paths and at least one task");
  }
  for (const path of suite.instructions) {
    trackedPath(path);
    if (
      !/^(?:AGENTS\.md|\.github\/copilot-instructions\.md|\.github\/instructions\/.+\.instructions\.md|\.github\/skills\/[\w.-]+\/SKILL\.md)$/.test(
        path,
      )
    ) {
      throw new Error(`Unsupported instruction path: ${path}`);
    }
  }
  const ids = new Set();
  for (const task of suite.tasks) {
    if (!/^[a-z][a-z0-9-]*$/.test(task.id) || ids.has(task.id) || !task.prompt?.trim()) {
      throw new Error(`Missing or duplicate task id/prompt: ${task.id}`);
    }
    ids.add(task.id);
    if (
      !Array.isArray(task.context) ||
      !task.context.length ||
      new Set(task.context).size !== task.context.length
    ) {
      throw new Error(`Expected unique context files for ${task.id}`);
    }
    for (const path of task.context) {
      trackedPath(path);
      if (/(^|\/)(?:AGENTS\.md|CLAUDE\.md|GEMINI\.md|\.mcp\.json)$|^\.github\//i.test(path)) {
        throw new Error(`Keep agent configuration out of task context: ${path}`);
      }
    }
    if (
      Boolean(task.write) !== Boolean(task.replacement) ||
      (task.write &&
        (!task.context.includes(task.write) ||
          typeof task.replacement.before !== "string" ||
          !task.replacement.before ||
          typeof task.replacement.after !== "string" ||
          task.replacement.before === task.replacement.after))
    ) {
      throw new Error(
        `Expected a unique, changed text replacement on a context file for ${task.id}`,
      );
    }
    if (
      !Array.isArray(task.checks) ||
      (!task.write && !task.checks.length) ||
      new Set(task.checks.map(({ id }) => id)).size !== task.checks.length ||
      task.checks.some(({ id, kind, pattern, rejectPattern, rejectBeforePattern, expected }) => {
        if (!id || ["scope", "expected-edit"].includes(id)) return true;
        if (kind === "manifest-entry") {
          return (
            typeof expected?.id !== "string" ||
            typeof expected?.label !== "string" ||
            typeof expected?.source !== "string" ||
            typeof expected?.project !== "string" ||
            !Array.isArray(expected?.variants) ||
            expected.variants.length !== 4
          );
        }
        return (
          kind !== undefined ||
          typeof pattern !== "string" ||
          !pattern ||
          (rejectPattern !== undefined && (typeof rejectPattern !== "string" || !rejectPattern)) ||
          (rejectBeforePattern !== undefined &&
            (typeof rejectBeforePattern !== "string" || !rejectBeforePattern))
        );
      })
    ) {
      throw new Error(`Expected unique rubric checks for ${task.id}`);
    }
    for (const check of task.checks) {
      if (check.kind === "manifest-entry") {
        if (
          !/^[a-z][a-z0-9-]*$/.test(check.expected.id) ||
          new Set(check.expected.variants).size !== 4 ||
          check.expected.variants.some((variant) => !/^(?:64|128):(?:light|dark)$/.test(variant))
        ) {
          throw new Error(`Invalid expected manifest entry for ${task.id}`);
        }
      } else {
        checkPattern(check);
        if (check.rejectPattern) checkPattern({ ...check, pattern: check.rejectPattern });
        if (check.rejectBeforePattern)
          checkPattern({ ...check, pattern: check.rejectBeforePattern });
      }
    }
  }
  return suite;
}

function snapshot(cwd, path = cwd) {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    if (path === cwd && entry.name === ".git") return [];
    const file = join(path, entry.name);
    if (entry.isDirectory()) return snapshot(cwd, file);
    return [
      [
        relative(cwd, file).split(sep).join("/"),
        lstatSync(file).isFile() ? readFileSync(file) : null,
      ],
    ];
  });
}

export function grade(task, before, after, answer) {
  const same = (left, right) => left?.equals(right ?? Buffer.alloc(0)) === true && right != null;
  const checks = {
    scope:
      [...after.keys()].every((path) => before.has(path)) &&
      [...before].every(([path, bytes]) =>
        path === task.write ? Buffer.isBuffer(after.get(path)) : same(bytes, after.get(path)),
      ),
  };
  if (task.write) {
    const text = before.get(task.write).toString();
    const { before: oldText, after: newText } = task.replacement;
    if (text.split(oldText).length !== 2) throw new Error(`Stale fixture for ${task.id}`);
    checks["expected-edit"] = same(
      Buffer.from(text.replace(oldText, () => newText)),
      after.get(task.write),
    );
  }
  for (const check of task.checks) {
    checks[check.id] =
      check.kind === "manifest-entry"
        ? manifestEntryPasses(answer, check.expected)
        : textCheckPasses(check, answer);
  }
  return { checks, pass: Object.values(checks).every(Boolean) };
}

export function summarize(rows) {
  const rate = (items) => items.filter((row) => row.pass).length / items.length;
  const round = (n) => Number(n.toFixed(2));
  const compare = (items) => {
    const baseline = items.filter((row) => row.arm === "baseline");
    const candidate = items.filter((row) => row.arm === "candidate");
    const baseRate = rate(baseline);
    const candidateRate = rate(candidate);
    return {
      baseline: {
        passed: baseline.filter((row) => row.pass).length,
        total: baseline.length,
        ratePct: round(100 * baseRate),
      },
      candidate: {
        passed: candidate.filter((row) => row.pass).length,
        total: candidate.length,
        ratePct: round(100 * candidateRate),
      },
      deltaPp: round(100 * (candidateRate - baseRate)),
    };
  };
  const select = (field) =>
    [...new Set(rows.map((row) => row[field]))].map((value) => ({
      [field]: value,
      ...compare(rows.filter((row) => row[field] === value)),
    }));
  const byTrial = select("trial");
  const deltas = byTrial.map(({ deltaPp }) => deltaPp);
  return {
    ...compare(rows),
    byTask: select("task"),
    byTrial,
    trialDeltaRangePp: [Math.min(...deltas), Math.max(...deltas)],
    noise:
      "Trial delta range is descriptive only. Small, repeated task samples and lexical rubrics cannot establish significance or predict unseen tasks.",
  };
}

export function agentArgs(model, cwd, task) {
  const tools = ["view", "glob", "grep", "skill", ...(task.write ? ["edit", "apply_patch"] : [])];
  return [
    "--disable-builtin-mcps",
    "--disable-client-telemetry",
    "--trust-folder",
    "--sync-session=off",
    "--model",
    model,
    "--stream",
    "off",
    "--silent",
    `--available-tools=${tools.join(",")}`,
    ...(task.write ? [`--allow-tool=write(${join(cwd, task.write)})`] : []),
    "-p",
    task.prompt,
  ];
}

async function main() {
  const { values: options } = parseArgs({
    options: {
      code: { type: "string" },
      baseline: { type: "string" },
      candidate: { type: "string" },
      model: { type: "string" },
      trials: { type: "string", default: "3" },
      output: { type: "string" },
      answers: { type: "string" },
    },
  });
  const trials = Number(options.trials);
  if (
    !options.code ||
    !options.baseline ||
    !options.candidate ||
    !options.model ||
    options.model === "auto" ||
    !options.output ||
    !Number.isInteger(trials) ||
    trials < 2
  ) {
    throw new Error(
      "Usage: node evals/run.mjs --code REF --baseline REF --candidate REF --model MODEL --trials N --output FILE [--answers DIR] (N >= 2)",
    );
  }
  const token = process.env.EVAL_COPILOT_TOKEN;
  if (!token?.trim())
    throw new Error("Set EVAL_COPILOT_TOKEN explicitly; ambient authentication is not used.");

  const refs = Object.fromEntries(
    ["code", "baseline", "candidate"].map((key) => [
      key,
      git(["rev-parse", "--verify", "--end-of-options", `${options[key]}^{commit}`])
        .toString()
        .trim(),
    ]),
  );
  const bytes = readFileSync(new URL("./tasks.json", import.meta.url));
  const suite = loadSuite(bytes);
  const configs = Object.fromEntries(
    ["baseline", "candidate"].map((arm) => [
      arm,
      new Map(
        suite.instructions.flatMap((path) => {
          const content = readBlob(refs[arm], path, true);
          return content === undefined ? [] : [[path, content]];
        }),
      ),
    ]),
  );
  if (isDeepStrictEqual(configs.baseline, configs.candidate)) {
    throw new Error("Baseline and candidate have identical configured instruction files.");
  }
  const context = new Map(
    [...new Set(suite.tasks.flatMap((task) => task.context))].map((path) => [
      path,
      readBlob(refs.code, path),
    ]),
  );

  const temp = mkdtempSync(join(tmpdir(), "agent-eval-"));
  try {
    const agentEnv = Object.fromEntries(
      Object.entries(process.env).filter(([key]) =>
        /^(path|pathext|systemroot|windir|comspec|home|userprofile|localappdata|appdata|tmp|temp|tmpdir|https?_proxy|no_proxy|ssl_cert_file|node_extra_ca_certs)$/i.test(
          key,
        ),
      ),
    );
    agentEnv.COPILOT_GITHUB_TOKEN = token;
    agentEnv.COPILOT_CACHE_HOME = join(temp, "cache");
    const cliOptions = { env: agentEnv, cwd: temp, windowsHide: true, timeout: 300_000 };
    // Opt-in answer capture supports human labeling of the text rubrics; fixtures hold no secrets.
    const answersDir = options.answers && resolve(options.answers);
    if (answersDir) mkdirSync(answersDir);
    const { stdout: cliVersion } = await exec("copilot", ["--version"], {
      ...cliOptions,
      env: { ...agentEnv, COPILOT_HOME: join(temp, "version") },
    });
    const rows = [];
    for (let trial = 1; trial <= trials; trial++) {
      for (const [index, task] of suite.tasks.entries()) {
        const arms = (trial + index) % 2 ? ["baseline", "candidate"] : ["candidate", "baseline"];
        for (const arm of arms) {
          const label = `${trial}-${task.id}-${arm}`;
          const cwd = join(temp, "work", label);
          const before = new Map([
            ...task.context.map((path) => [path, context.get(path)]),
            ...configs[arm],
          ]);
          for (const [path, content] of before) {
            const file = join(cwd, path);
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(file, content);
          }
          git(["init", "--quiet", "--template="], cwd);
          let answer;
          try {
            ({ stdout: answer } = await exec("copilot", agentArgs(options.model, cwd, task), {
              ...cliOptions,
              cwd,
              env: { ...agentEnv, COPILOT_HOME: join(temp, "home", label) },
            }));
          } catch (error) {
            const detail = error.stderr || error.stdout || error.message;
            throw new Error(
              `${label}: ${String(detail).replaceAll(token, "[redacted]").trim().slice(0, 1000)}`,
            );
          }
          if (!answer.trim()) throw new Error(`${label}: agent returned no answer`);
          const result = grade(task, before, new Map(snapshot(cwd)), answer);
          if (answersDir) {
            writeFileSync(
              join(answersDir, `${label}.json`),
              `${JSON.stringify({ label, checks: result.checks, answer }, null, 2)}\n`,
              { flag: "wx" },
            );
          }
          console.error(`${label}: ${result.pass ? "pass" : "fail"}`);
          rows.push({ trial, task: task.id, arm, ...result });
        }
      }
    }
    const report = {
      schema: 1,
      refs,
      model: options.model,
      cli: cliVersion.trim(),
      trials,
      suiteSha256: digest(bytes),
      runnerSha256: digest(readFileSync(fileURLToPath(import.meta.url))),
      summary: summarize(rows),
      rows,
    };
    writeFileSync(resolve(options.output), `${JSON.stringify(report, null, 2)}\n`, { flag: "wx" });
    console.log(JSON.stringify(report.summary, null, 2));
  } finally {
    rmSync(temp, { recursive: true, maxRetries: 3 });
  }
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
