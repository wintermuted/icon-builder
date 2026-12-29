import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadConfigFromFile } from "vite";
import { buildLandingPages, buildMovedPages, buildNotFoundPages } from "../src/landing-page.ts";
import { siteUrl, withSiteUrl } from "../src/site-url.ts";

const source = (path) => readFile(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const template = await source("../../../site/index.html");
const notFoundTemplate = await source("../../../site/404.html");
const movedTemplate = await source("../../../site/moved.html");
const appPage = await source("../../../preview/index.html");
const htmlTag = (html) => html.match(/<html\b[^>]*>/)[0];
const SITE_URL = "https://example.com/icons/";
// The links that need the site's address, which a build without it leaves out.
const ADDRESS_LINKS = /rel="canonical"|og:url|rel="alternate"/;

test("a production build makes only the source-language landing page", () => {
  const pages = buildLandingPages({ template, pseudo: false });
  assert.deepEqual(
    pages.map(({ language, path }) => [language, path]),
    [["en", "index.html"]],
  );
  const [{ html }] = pages;
  assert.equal(htmlTag(html), '<html lang="en" dir="ltr">');
  assert.match(html, /<a class="primary" href="\.\/preview\/">Open Icon Builder<\/a>/);
  // With only one language, there's nothing to switch to.
  assert.doesNotMatch(html, /\{\{|en-XA|en-Arab|<nav/);
  // Without the site's address, there's nothing to make the canonical or hreflang links from.
  assert.doesNotMatch(html, ADDRESS_LINKS);
});

test("other builds add a landing page in each pseudo-locale, linked from every page", () => {
  const pages = buildLandingPages({ template, pseudo: true, siteUrl: SITE_URL });
  assert.deepEqual(
    pages.map(({ language, path }) => [language, path]),
    [
      ["en", "index.html"],
      ["en-XA", "en-XA/index.html"],
      ["en-Arab", "en-Arab/index.html"],
    ],
  );
  const alternates = [
    `<link rel="alternate" hreflang="en" href="${SITE_URL}" />`,
    `<link rel="alternate" hreflang="en-XA" href="${SITE_URL}en-XA/" />`,
    `<link rel="alternate" hreflang="en-Arab" href="${SITE_URL}en-Arab/" />`,
    `<link rel="alternate" hreflang="x-default" href="${SITE_URL}" />`,
  ];
  for (const { html } of pages) for (const link of alternates) assert.ok(html.includes(link), link);

  const arab = pages[2].html;
  assert.equal(htmlTag(arab), '<html lang="en-Arab" dir="rtl">');
  assert.ok(arab.includes(`<link rel="canonical" href="${SITE_URL}en-Arab/" />`));
  assert.match(arab, /<a class="primary" href="\.\.\/preview\/\?lng=en-Arab">/);
  assert.match(arab, /<a href="\.\.\/storybook\/">/);
  assert.match(arab, /<a href="https:\/\/github\.com\/wintermuted" translate="no">[^<]+<\/a>/);
  assert.doesNotMatch(arab, /\{\{|Open Icon Builder/);
  // Each page links to the others, each named in its own language, and marks its own.
  const language = (code, name) => `lang="${code}" dir="auto" translate="no"${name}`;
  for (const item of [
    `<a href="../" hreflang="en" ${language("en", ">English</a>")}`,
    `<a href="../en-XA/" hreflang="en-XA" ${language("en-XA", ">English (Pseudo-Accents)</a>")}`,
    `<span ${language("en-Arab", ' aria-current="true">English (Arabic)</span>')}`,
  ])
    assert.ok(arab.includes(item), item);
  assert.ok(pages[0].html.includes('<a href="./en-XA/" hreflang="en-XA"'));
});

test("the 404 page, shown at any depth, starts its links at the site root", () => {
  const pages = buildNotFoundPages({ template: notFoundTemplate, pseudo: false });
  assert.deepEqual(
    pages.map(({ language, path }) => [language, path]),
    [["en", "404.html"]],
  );
  const [{ html }] = pages;
  assert.equal(htmlTag(html), '<html lang="en" dir="ltr">');
  assert.match(html, /<title>Page not found \| Icon Builder<\/title>/);
  assert.match(html, /<h1>Page not found<\/h1>/);
  // Without the site's address, the root is the domain's.
  assert.match(html, /<a class="primary" href="\/">Go to the home page<\/a>/);
  assert.match(html, /<a href="\/preview\/">Open Icon Builder<\/a>/);
  assert.ok(html.includes('href="/assets/svg/wintermuted-brand/wm-wintermuted-mark.svg"'));
  assert.doesNotMatch(html, /\{\{|\b(?:href|src)="\.|rel="canonical"|og:url/);
});

test("other builds add a 404 page in each pseudo-locale's folder, linking in that language", () => {
  const pages = buildNotFoundPages({ template: notFoundTemplate, pseudo: true, siteUrl: SITE_URL });
  assert.deepEqual(
    pages.map(({ language, path }) => [language, path]),
    [
      ["en", "404.html"],
      ["en-XA", "en-XA/404.html"],
      ["en-Arab", "en-Arab/404.html"],
    ],
  );
  assert.match(pages[0].html, /<a class="primary" href="\/icons\/">/);
  const arab = pages[2].html;
  assert.equal(htmlTag(arab), '<html lang="en-Arab" dir="rtl">');
  assert.match(arab, /<a class="primary" href="\/icons\/en-Arab\/">/);
  assert.match(arab, /<a href="\/icons\/preview\/\?lng=en-Arab">/);
  assert.ok(
    arab.includes('src="/icons/assets/svg/wm-assets-workflows/wm-assets-workflows-icon.svg"'),
  );
  assert.doesNotMatch(arab, /\{\{|Page not found|Open Icon Builder/);
});

test("a template placeholder that isn't a value or a catalog message stops the build", () => {
  const render = (placeholder) =>
    buildLandingPages({ template: `<p>${placeholder}</p>`, pseudo: false });
  assert.equal(
    render("{{t:landing.tagline}} {{lang}}")[0].html,
    "<p>Review SVG icons like code en</p>",
  );
  assert.throws(() => render("{{t:landing.missing}}"), /landing\.missing, which isn't a message/);
  assert.throws(() => render("{{t:landing.steps}}"), /landing\.steps, which isn't a message/);
  assert.throws(() => render("{{nope}}"), /unknown placeholder, \{\{nope\}\}/);
  assert.throws(() => render("{{not-a-key}}"), /unknown placeholder, \{\{not-a-key\}\}/);
  assert.throws(
    () => render("{{t:landing.footer.project}}"),
    /landing\.footer\.project has <0>, but the template gives no element for it/,
  );
});

test("the pages name no host; the build fills in the site's address", () => {
  for (const page of [template, appPage]) {
    assert.doesNotMatch(page, /github\.io|wintermuted\.github/);
    assert.match(page, /<link rel="canonical" href="\{\{(url|siteUrl)\}\}" \/>/);
    assert.match(page, /<meta property="og:url" content="\{\{(url|siteUrl)\}\}" \/>/);
  }
});

/**
 * Loads the app's real Vite config with SITE_URL set to `setting`, or unset, and returns the base,
 * the landing page it builds and the app page it serves.
 */
async function buildWith(setting) {
  const saved = process.env.SITE_URL;
  if (setting === undefined) delete process.env.SITE_URL;
  else process.env.SITE_URL = setting;
  try {
    const { config } = await loadConfigFromFile(
      { command: "build", mode: "production" },
      fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
    );
    const plugins = config.plugins.flat(Infinity);
    const plugin = (name) => plugins.find((candidate) => candidate?.name === name);
    const files = [];
    await plugin("landing-pages").generateBundle.call({
      addWatchFile() {},
      emitFile: (file) => files.push(file),
    });
    return {
      base: config.base,
      landing: files.map(({ fileName, source }) => [fileName, source]),
      app: plugin("app-page-site-url").transformIndexHtml.handler(appPage),
    };
  } finally {
    if (saved === undefined) delete process.env.SITE_URL;
    else process.env.SITE_URL = saved;
  }
}

test("the build works at a domain's root or under a path, with links from SITE_URL alone", async () => {
  const unset = await buildWith(undefined);
  assert.equal(unset.base, "./");
  assert.deepEqual(
    unset.landing.map(([fileName]) => fileName),
    ["index.html", "404.html"],
  );
  for (const page of [unset.landing[0][1], unset.app]) {
    assert.doesNotMatch(page, ADDRESS_LINKS);
    assert.doesNotMatch(page, /\{\{|github\.io/);
  }

  for (const [setting, address] of [
    ["https://icons.example", "https://icons.example/"],
    ["https://example.com/icons", "https://example.com/icons/"],
  ]) {
    const built = await buildWith(setting);
    // URLs between the site's files are relative, so neither address changes them.
    assert.equal(built.base, "./");
    const [[, landing]] = built.landing;
    for (const page of [landing, built.app]) {
      assert.ok(page.includes(`<link rel="canonical" href="${address}" />`), setting);
      assert.ok(page.includes(`<meta property="og:url" content="${address}" />`), setting);
      assert.doesNotMatch(page, /\{\{|github\.io/);
    }
    assert.ok(landing.includes(`<link rel="alternate" hreflang="en" href="${address}" />`));
    assert.ok(landing.includes(`<link rel="alternate" hreflang="x-default" href="${address}" />`));
    assert.match(landing, /<a class="primary" href="\.\/preview\/">/);
    const notFound = new Map(built.landing).get("404.html");
    assert.ok(notFound.includes(`<a href="${new URL(address).pathname}preview/">`), setting);
  }
});

test("a SITE_URL that isn't an http or https address without a query stops the build", async () => {
  assert.equal(siteUrl(" "), undefined);
  assert.equal(siteUrl("http://localhost:4178/site"), "http://localhost:4178/site/");
  assert.throws(() => siteUrl("example.com/icons"), /must be an absolute URL/);
  assert.throws(() => siteUrl("ftp://example.com/icons/"), /must be an http or https URL/);
  assert.throws(() => siteUrl("https://example.com/icons/?v=1"), /can't have a query or fragment/);
  assert.throws(() => siteUrl("https://example.com/icons/#top"), /can't have a query or fragment/);
  await assert.rejects(buildWith("example.com/icons"), /must be an absolute URL/);
  assert.throws(
    () => withSiteUrl('<meta\n  content="{{siteUrl}}"\n/>\n', undefined),
    /must be in a tag on a line of its own/,
  );
});

test("the notice pages replace each old page with a link to the same page at the new address", () => {
  const movedTo = "https://icons.example/";
  const pages = buildMovedPages({
    template: movedTemplate,
    pseudo: false,
    siteUrl: "https://example.com/icons/",
    movedTo,
  });
  const targets = {
    "index.html": movedTo,
    "preview/index.html": `${movedTo}preview/`,
    "storybook/index.html": `${movedTo}storybook/`,
    "storybook/iframe.html": `${movedTo}storybook/iframe.html`,
    // The host shows this page for every other address, so without its script it links home.
    "404.html": movedTo,
  };
  assert.deepEqual(
    pages.map(({ language, path }) => [language, path]),
    Object.keys(targets).map((path) => ["en", path]),
  );
  for (const { path, html } of pages) {
    assert.equal(htmlTag(html), '<html lang="en" dir="ltr">', path);
    assert.match(html, /<h1>This site has moved<\/h1>/, path);
    assert.ok(
      html.includes('It&#39;s now at <bdi translate="no">icons.example</bdi>.'),
      `${path} names the new host, isolated`,
    );
    assert.ok(html.includes(`href="${targets[path]}"`), `${path} links to ${targets[path]}`);
    assert.ok(html.includes('data-root="/icons/"'), path);
    assert.equal(
      html.includes(`<link rel="canonical" href="${targets[path]}" />`),
      path !== "404.html",
      `${path} names its new address as canonical, unless it's the 404 page`,
    );
    // The reader follows the link; the page never leaves on its own.
    assert.doesNotMatch(
      html,
      /http-equiv|refresh|setTimeout|setInterval|location\.(assign|replace|href\s*=)/i,
    );
    assert.doesNotMatch(html, /\{\{|github\.io/, path);
  }
  assert.ok(pages[0].html.includes('src="/icons/assets/svg/wm-assets-workflows/'));

  const pseudo = buildMovedPages({ template: movedTemplate, pseudo: true, movedTo });
  assert.deepEqual(
    pseudo.filter(({ language }) => language !== "en").map(({ path }) => path),
    ["en-XA/index.html", "en-Arab/index.html"],
  );
  assert.ok(pseudo.at(-1).html.includes(`href="${movedTo}en-Arab/"`));
  assert.equal(htmlTag(pseudo.at(-1).html), '<html lang="en-Arab" dir="rtl">');
});
