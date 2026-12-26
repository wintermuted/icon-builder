// A node:test reporter that writes each test's result as JSON for a11y-badge.mjs:
// node --test --test-reporter=./scripts/node/a11y-report.mjs --test-reporter-destination=report.json
// Tests in a suite count. Subtests don't: their test passes or fails with them.
export default async function* a11yReport(source) {
  const tests = [];
  // A parent reports after its children, so each level keeps its results until its parent says
  // whether it's a suite, which passes them up, or a test, which stands for them.
  const pending = new Map();
  for await (const { type, data } of source) {
    if (type !== "test:pass" && type !== "test:fail") continue;
    const level = (nesting) => `${data.file}\n${nesting}`;
    const children = pending.get(level(data.nesting + 1)) ?? [];
    pending.delete(level(data.nesting + 1));
    let results = children;
    if (data.details?.type !== "suite") {
      const skipped = (data.skip ?? false) !== false || (data.todo ?? false) !== false;
      const status = skipped ? "skipped" : type === "test:pass" ? "passed" : "failed";
      results = [{ name: data.name, file: data.file, status }];
    }
    if (data.nesting === 0) tests.push(...results);
    else
      pending.set(level(data.nesting), [...(pending.get(level(data.nesting)) ?? []), ...results]);
  }
  yield `${JSON.stringify({ tests }, null, 2)}\n`;
}
