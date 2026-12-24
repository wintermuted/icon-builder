import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { playwrightImage } from "./playwright-image.mjs";

const directory = new URL("../../.github/workflows/", import.meta.url);
const workflows = Object.fromEntries(
  readdirSync(directory)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort()
    .map((name) => [name, readFileSync(new URL(name, directory), "utf8").replace(/\r\n/g, "\n")]),
);

// Every job that starts a browser, by workflow file.
const browserJobs = [
  ["code-quality.yml", "preview-tests"],
  ["code-quality.yml", "storybook"],
  ["deploy-preview-pages.yml", "deploy"],
];

function job(file, name) {
  const text = workflows[file];
  const starts = [...text.matchAll(/^ {2}([\w-]+):$/gm)];
  const index = starts.findIndex((match) => match[1] === name);
  assert.ok(index >= 0, `${file} has no ${name} job`);
  return text.slice(starts[index].index, starts[index + 1]?.index);
}

test("every Playwright image is the lockfile's version", () => {
  const images = Object.entries(workflows).flatMap(([file, text]) =>
    [...text.matchAll(/mcr\.microsoft\.com\/playwright:\S+/g)].map(([image]) => `${file} ${image}`),
  );
  assert.deepEqual(
    images,
    browserJobs.map(([file]) => `${file} ${playwrightImage()}`),
    "Update each image tag in the pull request that updates Playwright",
  );
});

test("browser jobs run in the Playwright image, check it first and have a time limit", () => {
  for (const [file, name] of browserJobs) {
    const steps = job(file, name);
    assert.ok(
      steps.includes(
        `    container:\n      image: ${playwrightImage()}\n      options: --user 1001 --ipc=host\n`,
      ),
      `${name} runs in the image as the runner's user`,
    );
    assert.match(steps, /^ {4}timeout-minutes: \d+$/m, `${name} has a timeout-minutes`);
    const check = steps.indexOf("run: node scripts/node/playwright-image.mjs");
    assert.ok(check > 0 && check < steps.indexOf("npm ci"), `${name} checks the image first`);
  }
});

test("only Copilot's setup installs browsers or system libraries", () => {
  const installing = Object.entries(workflows)
    .filter(([, text]) => /playwright install|install-deps|apt-get|apt install/.test(text))
    .map(([file]) => file);
  // The Copilot agent's setup can't run in a job container; its workflow says why it installs.
  assert.deepEqual(installing, ["copilot-setup-steps.yml"]);
});
