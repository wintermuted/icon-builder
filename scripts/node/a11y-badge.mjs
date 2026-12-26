// Writes the WCAG checks badge, a Shields.io endpoint file, from the page scans' a11y-report.mjs
// report, with the messages and colors of the "Endpoint badge" section of the accessibility
// standard in wintermuted/corpo. That standard's a11y-badge.mjs reads Playwright Test's reports, and
// these scans run in node:test, so this is its stand-in.
//
// node scripts/node/a11y-badge.mjs --report report.json --out badge.json [--outcome success] [--exit-code]
//
// --outcome is the outcome of the step that ran only the scans: anything but `success` fails the
// badge. --exit-code exits 1 after writing a failing badge. A missing or unreadable report, or one
// with no tests, writes `failing · no scans ran`.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const passingColor = "1a7f37";
const failingColor = "cf222e";
const tests = (count) => `${count} ${count === 1 ? "test" : "tests"}`;

export function badgeFor(report, outcome = "success") {
  const ran = (report?.tests ?? []).filter((test) => test.status !== "skipped");
  const failed = ran.filter((test) => test.status !== "passed").length;
  const passing = ran.length > 0 && failed === 0 && outcome === "success";
  let message = `passing · ${tests(ran.length)}`;
  if (!ran.length) message = "failing · no scans ran";
  else if (failed) message = `failing · ${failed} of ${tests(ran.length)}`;
  else if (!passing) message = "failing · run error";
  return {
    schemaVersion: 1,
    label: "WCAG 2.2 AA checks",
    message,
    color: passing ? passingColor : failingColor,
  };
}

async function readReport(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return undefined;
  }
}

// The site job runs this with the runner's own Node, so it doesn't rely on import.meta.main.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      report: { type: "string" },
      out: { type: "string" },
      outcome: { type: "string", default: "success" },
      "exit-code": { type: "boolean", default: false },
    },
  });
  if (!values.report || !values.out) {
    throw new Error(
      "Usage: node a11y-badge.mjs --report <file> --out <file> [--outcome <outcome>]",
    );
  }
  const badge = badgeFor(await readReport(values.report), values.outcome);
  await mkdir(dirname(resolve(values.out)), { recursive: true });
  await writeFile(values.out, `${JSON.stringify(badge, null, 2)}\n`);
  console.log(`${badge.label}: ${badge.message}`);
  if (values["exit-code"] && badge.color === failingColor) process.exitCode = 1;
}
