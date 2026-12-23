/**
 * Records each story's `storyFinished` event, which carries the reports of the a11y addon's
 * axe run, so {@link storyAccessibilityFailures} can read them after the story renders.
 */
export async function recordStoryReports(context) {
  await context.addInitScript(() => {
    const finished = {};
    const watched = new WeakSet();
    let channel;
    Object.defineProperty(window, "__storyFinished", { value: finished });
    Object.defineProperty(globalThis, "__STORYBOOK_ADDONS_CHANNEL__", {
      configurable: true,
      get: () => channel,
      set(next) {
        channel = next;
        if (!next?.on || watched.has(next)) return;
        watched.add(next);
        next.on("storyFinished", (event) => {
          finished[event.storyId] = event;
        });
      },
    });
  });
}

/**
 * Waits for the a11y addon to report on the story open in `page` and returns a message for each
 * axe violation, a failed axe run or a missing report, labelled with the story and `variant`, such
 * as `dark theme` or `en-XA`. With `parameters.a11y.test: "error"`, any axe violation fails the
 * report.
 */
export async function storyAccessibilityFailures(page, storyId, variant) {
  const handle = await page.waitForFunction((id) => {
    const event = window.__storyFinished[id];
    if (!event) return null;
    return event.reporters
      .filter((report) => report.type === "a11y")
      .map((report) => ({
        status: report.status,
        error: report.result?.error
          ? String(report.result.error.message ?? report.result.error)
          : "",
        violations: (report.result?.violations ?? []).map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          targets: violation.nodes.map((node) => node.target.join(" ")),
        })),
      }));
  }, storyId);
  const reports = await handle.jsonValue();
  const label = `${storyId} (${variant})`;
  if (reports.length === 0) return [`${label}: the a11y addon didn't report`];
  return reports
    .filter((report) => report.status === "failed")
    .flatMap((report) =>
      report.error
        ? [`${label}: axe failed to run: ${report.error}`]
        : report.violations.map(
            (violation) =>
              `${label}: ${violation.id} (${violation.impact}): ${violation.help} at ${violation.targets.join(", ")}`,
          ),
    );
}
