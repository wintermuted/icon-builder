import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  buildLandingPages,
  buildNotFoundPages,
} from "../../packages/preview-app/src/landing-page.ts";
import { resources, sourceLanguage } from "../../packages/preview-app/src/i18n/resources.ts";
import { siteUrl, withSiteUrl } from "../../packages/preview-app/src/site-url.ts";

// Checks the Pages root and the app share the product copy and one canonical URL, the site's
// address. Set SITE_DIR to the assembled Pages site to check the deployed files, and SITE_URL to
// the address it was built for, as CI does. Without SITE_DIR, the pages are rendered from
// site/index.html, preview/index.html and the catalog the way a production build renders them, for
// SITE_URL or, when it isn't set, an example address. With SITE_DIR, it also checks the robots.txt
// and sitemap.xml that scripts/node/search-files.mjs wrote into the site.
const repo = fileURLToPath(new URL("../../", import.meta.url));
const siteDir = process.env.SITE_DIR && resolve(process.env.SITE_DIR);
const CANONICAL =
  siteUrl(process.env.SITE_URL) ?? (siteDir ? undefined : "https://example.com/icons/");
if (!CANONICAL) throw new Error("Set SITE_URL to the address the site in SITE_DIR was built for.");
const pages = {
  root: async () =>
    siteDir
      ? readFile(resolve(siteDir, "index.html"), "utf8")
      : buildLandingPages({
          template: await readFile(resolve(repo, "site/index.html"), "utf8"),
          pseudo: false,
          siteUrl: CANONICAL,
        }).find(({ language }) => language === sourceLanguage).html,
  app: async () =>
    siteDir
      ? readFile(resolve(siteDir, "preview/index.html"), "utf8")
      : withSiteUrl(await readFile(resolve(repo, "preview/index.html"), "utf8"), CANONICAL),
};
const pseudoLocales = ["en-XA", "en-Arab"];

const TITLE = "Icon Builder | Review SVG icons like code";
const DESCRIPTION =
  "Follow an SVG from a Copilot prompt to reproducible PNG exports and light and dark screenshots for review.";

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

// Returns the [hreflang, href] pairs of a page's alternate links, or of a sitemap entry's.
function alternatesOf(markup, tag = "link") {
  return [...markup.matchAll(new RegExp(`<${tag}\\b[^>]*\\brel="alternate"[^>]*>`, "g"))]
    .map(([match]) => attributes(match))
    .map(({ hreflang, href }) => [hreflang, href]);
}

for (const [name, read] of Object.entries(pages)) {
  test(`${name} page has the Icon Builder title, description, link preview tags and canonical URL`, async () => {
    const page = head(await read());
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
  const html = await pages.root();
  assert.doesNotMatch(html, /Redirecting|Agentic Icon Builder/);
  assert.match(html, /<h1\b[^>]*>Icon Builder<\/h1>/);
  assert.match(html, /<a\b[^>]*href="\.\/preview\/"[^>]*>Open Icon Builder<\/a>/);
});

test("root page relative links resolve inside the assembled site", { skip: !siteDir }, async () => {
  const html = await pages.root();
  const targets = [...html.matchAll(/\b(?:href|src)="(\.\/[^"#?]*)"/g)].map((m) => m[1]);
  assert.ok(targets.length > 0);
  for (const target of targets) {
    const file = resolve(siteDir, target.endsWith("/") ? `${target}index.html` : target);
    assert.ok(existsSync(file), `${target} should exist in the Pages site`);
  }
});

test("404 page is at the site root, with links that start at the site's path", async () => {
  const html = siteDir
    ? await readFile(resolve(siteDir, "404.html"), "utf8")
    : buildNotFoundPages({
        template: await readFile(resolve(repo, "site/404.html"), "utf8"),
        pseudo: false,
        siteUrl: CANONICAL,
      }).find(({ language }) => language === sourceLanguage).html;
  const root = new URL(CANONICAL).pathname;
  const targets = [...html.matchAll(/\b(?:href|src)="([^"#?]*)/g)]
    .map((m) => m[1])
    .filter((target) => !/^https?:/.test(target));
  assert.ok(targets.length > 0);
  for (const target of targets) {
    // The server shows the page at the missing page's address, at any depth.
    assert.ok(target.startsWith(root), `${target} should start at ${root}`);
    if (!siteDir) continue;
    const path = target.slice(root.length);
    const file = resolve(siteDir, path === "" || path.endsWith("/") ? `${path}index.html` : path);
    assert.ok(existsSync(file), `${target} should exist in the Pages site`);
  }
});

test("root page is in the source language and links to the page in each shipped language", async () => {
  const html = await pages.root();
  const root = attributes(html.match(/<html\b[^>]*>/)[0]);
  assert.deepEqual([root.lang, root.dir], [sourceLanguage, "ltr"]);
  const alternates = alternatesOf(html);
  const languages = Object.keys(resources);
  assert.deepEqual(alternates, [
    ...languages.map((language) => [
      language,
      language === sourceLanguage ? CANONICAL : `${CANONICAL}${language}/`,
    ]),
    ["x-default", CANONICAL],
  ]);
  if (!siteDir) return;
  for (const language of languages.filter((language) => language !== sourceLanguage)) {
    assert.ok(existsSync(resolve(siteDir, language, "index.html")), `${language}/ should exist`);
  }
  for (const locale of pseudoLocales) {
    assert.ok(!existsSync(resolve(siteDir, locale)), `The ${locale} pseudo-locale isn't published`);
  }
});

test(
  "robots.txt names the sitemap, which lists the page in each shipped language",
  { skip: !siteDir },
  async () => {
    assert.equal(
      await readFile(resolve(siteDir, "robots.txt"), "utf8"),
      `User-agent: *\nContent-Signal: search=yes, ai-input=yes\nAllow: /\n\nSitemap: ${CANONICAL}sitemap.xml\n`,
    );
    const sitemap = await readFile(resolve(siteDir, "sitemap.xml"), "utf8");
    const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, entry]) => ({
      loc: entry.match(/<loc>([^<]*)<\/loc>/)?.[1],
      lastmod: entry.match(/<lastmod>([^<]*)<\/lastmod>/)?.[1],
      alternates: alternatesOf(entry, "xhtml:link"),
    }));
    const languages = Object.keys(resources);
    assert.deepEqual(
      entries.map(({ loc }) => loc).sort(),
      languages
        .map((language) => (language === sourceLanguage ? CANONICAL : `${CANONICAL}${language}/`))
        .sort(),
    );
    const alternates = alternatesOf(await pages.root());
    // A shallow clone can't date the pages, so the sitemap leaves lastmod out.
    const shallow =
      execFileSync("git", ["rev-parse", "--is-shallow-repository"], {
        cwd: repo,
        encoding: "utf8",
      }).trim() !== "false";
    for (const entry of entries) {
      assert.deepEqual(entry.alternates, alternates, `${entry.loc} has the page's alternates`);
      if (shallow) assert.equal(entry.lastmod, undefined);
      else assert.ok(!Number.isNaN(Date.parse(entry.lastmod)), `${entry.loc} has a lastmod`);
    }
  },
);
