import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SITE_URL, buildLandingPages } from "../src/landing-page.ts";

const template = await readFile(
  fileURLToPath(new URL("../../../site/index.html", import.meta.url)),
  "utf8",
);
const htmlTag = (html) => html.match(/<html\b[^>]*>/)[0];

test("a production build makes only the source-language landing page", () => {
  const pages = buildLandingPages({ template, pseudo: false });
  assert.deepEqual(
    pages.map(({ language, path }) => [language, path]),
    [["en", "index.html"]],
  );
  const [{ html }] = pages;
  assert.equal(htmlTag(html), '<html lang="en" dir="ltr">');
  assert.match(html, /<a class="primary" href="\.\/preview\/">Open Icon Builder<\/a>/);
  assert.doesNotMatch(html, /\{\{|en-XA|en-Arab/);
});

test("other builds add a landing page in each pseudo-locale, linked from every page", () => {
  const pages = buildLandingPages({ template, pseudo: true });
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
