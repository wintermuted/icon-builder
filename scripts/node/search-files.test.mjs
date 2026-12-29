import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import {
  PAGE_SOURCES,
  indexablePages,
  lastChange,
  noindexRules,
  renderRobots,
  writeSearchFiles,
} from "./search-files.mjs";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const SITE = "https://example.com/";

function folder(t, files) {
  const dir = mkdtempSync(join(tmpdir(), "search-files-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  return dir;
}

const page = (...tags) => `<!doctype html>\n<html>\n<head>\n${tags.join("\n")}\n</head>\n</html>\n`;
const canonical = (href) => `<link rel="canonical" href="${href}" />`;
const noindex = '<meta name="robots" content="noindex" />';
const languages = [
  `<link rel="alternate" hreflang="en" href="${SITE}" />`,
  `<link rel="alternate" hreflang="fr" href="${SITE}fr/" />`,
  `<link rel="alternate" hreflang="x-default" href="${SITE}" />`,
];

test("robots.txt lets every crawler read every page, for search and AI answers, and names the sitemap", () => {
  assert.equal(
    renderRobots("https://example.com/icons/"),
    "User-agent: *\nContent-Signal: search=yes, ai-input=yes\nAllow: /\n\nSitemap: https://example.com/icons/sitemap.xml\n",
  );
});

test("the sitemap lists each page that names itself as its canonical URL, with its hreflang alternates", (t) => {
  const dir = folder(t, {
    "index.html": page(canonical(SITE), ...languages),
    "fr/index.html": page(canonical(`${SITE}fr/`), ...languages),
    "404.html": page(noindex),
    "fr/404.html": page('<meta content="noindex, nofollow" name="Robots">'),
    "preview/index.html": page(canonical(SITE)),
    "storybook/index.html": page(),
    "storybook/iframe.html": page(),
    "assets/icon.svg": "<svg />",
    _headers: [
      "/*",
      "  X-Content-Type-Options: nosniff",
      "https://:version.:subdomain.workers.dev/*",
      "  X-Robots-Tag: noindex",
      "/storybook/*",
      "  X-Robots-Tag: noindex",
    ].join("\n"),
  });
  const { leftOut } = writeSearchFiles(dir, SITE, (file) =>
    file === "index.html" ? "2026-12-26T14:39:40-08:00" : undefined,
  );
  const storybook = "X-Robots-Tag: noindex from /storybook/* in _headers";
  assert.deepEqual(leftOut, [
    { file: "404.html", reason: "noindex" },
    { file: "fr/404.html", reason: "noindex" },
    { file: "preview/index.html", reason: `its canonical URL is ${SITE}` },
    { file: "storybook/iframe.html", reason: storybook },
    { file: "storybook/index.html", reason: storybook },
  ]);
  const alternates = [
    `    <xhtml:link rel="alternate" hreflang="en" href="${SITE}" />`,
    `    <xhtml:link rel="alternate" hreflang="fr" href="${SITE}fr/" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}" />`,
  ];
  assert.equal(
    readFileSync(join(dir, "sitemap.xml"), "utf8"),
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      "  <url>",
      `    <loc>${SITE}</loc>`,
      "    <lastmod>2026-12-26T14:39:40-08:00</lastmod>",
      ...alternates,
      "  </url>",
      "  <url>",
      `    <loc>${SITE}fr/</loc>`,
      ...alternates,
      "  </url>",
      "</urlset>",
      "",
    ].join("\n"),
  );
  assert.equal(readFileSync(join(dir, "robots.txt"), "utf8"), renderRobots(SITE));
});

test("a page that's neither listed nor left out stops the sitemap", (t) => {
  // The rule for workers.dev doesn't apply at the site's own address.
  const dir = folder(t, {
    "index.html": page(canonical(SITE)),
    "storybook/index.html": page(),
    _headers: "https://:version.:subdomain.workers.dev/*\n  X-Robots-Tag: noindex\n",
  });
  assert.throws(
    () => indexablePages(dir, SITE),
    /^Error: storybook\/index\.html needs one canonical/,
  );
});

test("an hreflang alternate that isn't indexable stops the sitemap", (t) => {
  const dir = folder(t, {
    "index.html": page(canonical(SITE), ...languages),
    "fr/index.html": page(noindex),
  });
  assert.throws(
    () => indexablePages(dir, SITE),
    /index\.html has an hreflang alternate, https:\/\/example\.com\/fr\/, that isn't indexable/,
  );
});

test("_headers keeps workers.dev previews and Storybook out of search results, but not the site", () => {
  const rules = noindexRules(readFileSync(resolve(repo, "site/public/_headers"), "utf8"));
  const isNoindex = (url) => rules.some(({ matches }) => matches(url));
  assert.ok(isNoindex("https://pr-163-icon-builder.wintermuted.workers.dev/"));
  assert.ok(isNoindex("https://0123abcd-icon-builder.wintermuted.workers.dev/preview/"));
  assert.ok(isNoindex("https://icon-builder.jnyeholt.io/storybook/"));
  assert.ok(isNoindex("https://icon-builder.jnyeholt.io/storybook/iframe"));
  assert.ok(!isNoindex("https://icon-builder.jnyeholt.io/"));
  assert.ok(!isNoindex("https://icon-builder.jnyeholt.io/preview/"));
});

test("_headers patterns match addresses the way Cloudflare matches them", () => {
  const [host, path] = noindexRules(
    "https://:version.:subdomain.Workers.dev/*\n  X-Robots-Tag: noindex\n/docs/:page\n  X-Robots-Tag: none\n",
  );
  assert.ok(host.matches("https://pr-1-app.someone.workers.dev/any/page"));
  assert.ok(!host.matches("https://pr-1-app.someone.example.workers.dev/"));
  assert.ok(path.matches("https://example.com/docs/intro"));
  assert.ok(!path.matches("https://example.com/docs/intro/more"));
  assert.ok(!path.matches("https://example.com/Docs/intro"));
});

test("lastmod is the newest commit to a page's own sources, and a shallow clone gives none", (t) => {
  const dir = folder(t, {});
  const origin = join(dir, "origin");
  const git = (cwd, date, ...args) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
      cwd,
      stdio: "ignore",
      env: date ? { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : process.env,
    });
  const commit = (file, date) => {
    writeFileSync(join(origin, file), date);
    git(origin, date, "add", file);
    git(origin, date, "-c", "commit.gpgsign=false", "commit", "-q", "-m", file);
  };
  mkdirSync(origin);
  git(origin, "", "init", "-q");
  commit("page.html", "2026-01-02T03:04:05-08:00");
  commit("other.txt", "2026-02-03T04:05:06-08:00");
  assert.equal(lastChange(["page.html"], origin), "2026-01-02T03:04:05-08:00");
  git(dir, "", "clone", "-q", "--depth", "1", pathToFileURL(origin).href, "shallow");
  assert.equal(lastChange(["page.html"], join(dir, "shallow")), undefined);
});

test("each indexable page's sources exist, so its lastmod follows them", () => {
  assert.ok(PAGE_SOURCES["index.html"]);
  for (const [file, sources] of Object.entries(PAGE_SOURCES)) {
    for (const source of sources)
      assert.ok(existsSync(resolve(repo, source)), `${file}: ${source}`);
  }
});
