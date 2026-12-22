import assert from "node:assert/strict";
import { test } from "node:test";
import { manifestEntry, nodeTest } from "./graders.mjs";

const ORGANIZATION = [
  "packages/preview-app/test/project-organization.test.mjs",
  "packages/preview-app/test/asset-organization-dialog.test.mjs",
];

test("nodeTest accepts one focused node --test file", () => {
  for (const command of [
    "node --test packages/preview-app/test/project-organization.test.mjs",
    "node --test --test-concurrency=1 packages\\preview-app\\test\\asset-organization-dialog.test.mjs",
    "node --test --test-concurrency 1 packages/preview-app/test/project-organization.test.mjs",
    'node --test --test-name-pattern="organization API validates project ownership" packages/preview-app/test/project-organization.test.mjs',
    'PREVIEW_TEST_BUNDLE=1 node --test "./packages/preview-app/test/project-organization.test.mjs"',
    "cd packages/preview-app && node --test test/project-organization.test.mjs",
    "$ node --test packages/preview-app/test/project-organization.test.mjs",
  ]) {
    assert.equal(nodeTest(command, ORGANIZATION), true, command);
  }
});

test("nodeTest rejects whole suites, other files and extra files", () => {
  for (const command of [
    "npm run test:preview",
    "npm test",
    "node packages/preview-app/test/project-organization.test.mjs",
    "node --test packages/preview-app/test/preview-editor.test.mjs",
    "node --test packages/preview-app/test/project-organization.test.mjs.bak",
    "node --test test/project-organization.test.mjs",
    "node --test packages/preview-server/test/organization.test.ts",
    "node --test --watch packages/preview-app/test/project-organization.test.mjs",
    "node --test packages/preview-app/test/project-organization.test.mjs packages/preview-app/test/asset-organization-dialog.test.mjs",
    "node --test packages/preview-app/test/project-organization.test.mjs && npm run test:preview",
  ]) {
    assert.equal(nodeTest(command, ORGANIZATION), false, command);
  }
});

const BRIDGE = {
  id: "overworld-bridge",
  label: "Overworld Bridge",
  source: "assets/svg/overworld/overworld-bridge.svg",
  project: "Overworld",
  variants: ["128:dark", "128:light", "64:dark", "64:light"],
};
const entry = (fields = {}) =>
  JSON.stringify({
    id: "overworld-bridge",
    label: "Overworld Bridge",
    source: "assets/svg/overworld/overworld-bridge.svg",
    project: "Overworld",
    logoType: "Glyph",
    variants: [
      { size: 64, theme: "light" },
      { size: 64, theme: "dark" },
      { size: 128, theme: "light" },
      { size: 128, theme: "dark" },
    ],
    ...fields,
  });

test("manifestEntry accepts a complete entry, fenced or not", () => {
  assert.equal(manifestEntry(entry(), BRIDGE), true);
  assert.equal(manifestEntry(`\`\`\`json\n${entry()}\n\`\`\``, BRIDGE), true);
});

test("manifestEntry rejects prose, wrong fields and wrong variants", () => {
  for (const answer of [
    `Here's the entry:\n${entry()}`,
    entry({ source: "assets/svg/overworld-bridge.svg" }),
    entry({ project: "overworld" }),
    entry({ project: undefined }),
    entry({ variants: [{ size: 64, theme: "light" }] }),
    entry({ variants: [null, null, null, null] }),
    `[${entry()}]`,
    "{ not json }",
  ]) {
    assert.equal(manifestEntry(answer, BRIDGE), false, answer);
  }
});
