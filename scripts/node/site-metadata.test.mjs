import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// Checks the Pages root and the app share the product copy and one canonical URL.
// Set SITE_DIR to the assembled Pages site to check the deployed files instead of the sources.
const repo = fileURLToPath(new URL("../../", import.meta.url));
const siteDir = process.env.SITE_DIR && resolve(process.env.SITE_DIR);
const pages = siteDir
  ? { root: resolve(siteDir, "index.html"), app: resolve(siteDir, "preview/index.html") }
  : { root: resolve(repo, "site/index.html"), app: resolve(repo, "preview/index.html") };

const TITLE = "Icon Builder | Review SVG icons like code";
const DESCRIPTION =
  "Follow an SVG from a Copilot prompt to reproducible PNG exports and light and dark screenshots for review.";
const CANONICAL = "https://wintermuted.github.io/icon-builder/";

function attributes(tag) {
  return Object.fromEntries(
    [...tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map(([, name, value]) => [
      name.toLowerCase(),
      value,
    ]),
  );
}

function head(html) {
  const tags = (name) =>
    [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map((m) => attributes(m[0]));
  const metas = tags("meta");
  const meta = (key, value) => metas.filter((m) => m[key] === value).map((m) => m.content);
  return {
    titles: [...html.matchAll(/<title>([^<]*)<\/title>/gi)].map((m) => m[1].trim()),
    meta,
    refresh: metas.filter((m) => m["http-equiv"]?.toLowerCase() === "refresh"),
    canonicals: tags("link")
      .filter((l) => l.rel === "canonical")
      .map((l) => l.href),
  };
}

for (const [name, path] of Object.entries(pages)) {
  test(`${name} page has the Icon Builder title, description, link preview tags and canonical URL`, async () => {
    const page = head(await readFile(path, "utf8"));
    assert.deepEqual(page.titles, [TITLE]);
    assert.deepEqual(page.meta("name", "description"), [DESCRIPTION]);
    assert.deepEqual(page.canonicals, [CANONICAL]);
    assert.deepEqual(page.meta("property", "og:type"), ["website"]);
    assert.deepEqual(page.meta("property", "og:site_name"), ["Icon Builder"]);
    assert.deepEqual(page.meta("property", "og:title"), [TITLE]);
    assert.deepEqual(page.meta("property", "og:description"), [DESCRIPTION]);
    assert.deepEqual(page.meta("property", "og:url"), [CANONICAL]);
    assert.deepEqual(page.meta("name", "twitter:card"), ["summary"]);
    assert.deepEqual(page.meta("name", "twitter:title"), [TITLE]);
    assert.deepEqual(page.meta("name", "twitter:description"), [DESCRIPTION]);
    assert.deepEqual(page.refresh, [], "The page must not redirect");
  });
}

test("root page is real content that leads into the app", async () => {
  const html = await readFile(pages.root, "utf8");
  assert.doesNotMatch(html, /Redirecting|Agentic Icon Builder/);
  assert.match(html, /<h1\b[^>]*>Icon Builder<\/h1>/);
  assert.match(html, /<a\b[^>]*href="\.\/preview\/"[^>]*>Open Icon Builder<\/a>/);
});

test("root page relative links resolve inside the assembled site", { skip: !siteDir }, async () => {
  const html = await readFile(pages.root, "utf8");
  const targets = [...html.matchAll(/\b(?:href|src)="(\.\/[^"#?]*)"/g)].map((m) => m[1]);
  assert.ok(targets.length > 0);
  for (const target of targets) {
    const file = resolve(siteDir, target.endsWith("/") ? `${target}index.html` : target);
    assert.ok(existsSync(file), `${target} should exist in the Pages site`);
  }
});
