import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { checkCatalogs, readSourceFiles } from "../src/i18n/catalog-check.ts";
import { addPseudoLocales } from "../src/i18n/pseudo-locale.ts";
import { resources } from "../src/i18n/resources.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

// Fails on a key the app or the shared components use that English lacks, and on any shipped
// language whose keys, plural forms or {{variables}} don't match English.
test("every key the app uses is in English, and every locale matches English", async () => {
  const files = [
    ...(await readSourceFiles(`${root}packages/preview-app/src`, { cwd: root })),
    ...(await readSourceFiles(`${root}packages/ui-components/src`, { cwd: root })),
  ];
  assert.deepEqual(
    checkCatalogs({
      resources: addPseudoLocales(resources),
      files,
      ignoreLanguages: ["en-XA", "en-Arab"],
    }),
    [],
  );
});
