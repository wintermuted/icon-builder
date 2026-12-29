// Writes the files search engines read at the site's root, robots.txt and sitemap.xml, following the
// search standard in wintermuted/corpo (search/STANDARD.md) and its ADR 0010.
//
// SITE_URL=https://icon-builder.jnyeholt.io/ node scripts/node/search-files.mjs _site
//
// CI's build job runs it on the assembled site, once Storybook is in it. It reads every page in the
// site, so what each page says about itself decides whether the sitemap lists it. A page is left out
// when it has noindex, names another page as its canonical URL, or gets X-Robots-Tag: noindex from
// _headers. Every other page must name itself as its canonical URL, or the script stops, so no page
// is listed or left out by accident.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resources, sourceLanguage } from "../../packages/preview-app/src/i18n/resources.ts";
import { siteUrl } from "../../packages/preview-app/src/site-url.ts";

const repo = fileURLToPath(new URL("../../", import.meta.url));

// The files each indexable page is built from, which date its lastmod: the landing page's template,
// its generator and its catalog, in each language the app ships.
export const PAGE_SOURCES = Object.fromEntries(
  Object.keys(resources).map((language) => [
    language === sourceLanguage ? "index.html" : `${language}/index.html`,
    [
      "site/index.html",
      "packages/preview-app/src/landing-page.ts",
      "packages/preview-app/src/i18n/resources.ts",
      `packages/preview-app/src/i18n/locales/${language}.ts`,
      `packages/preview-app/src/i18n/locales/${language}/app.ts`,
      `packages/preview-app/src/i18n/locales/${language}/landing.ts`,
    ],
  ]),
);

const HTML_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
const XML_ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const xml = (text) => text.replace(/[&<>"']/g, (character) => XML_ENTITIES[character]);

/**
 * Returns robots.txt for the site at `site`. Every crawler may read every page, for search results
 * and for AI answers. It says nothing about AI training, which neither grants nor refuses permission
 * (corpo ADR 0010), and names the sitemap at the site's address, on previews too.
 */
export function renderRobots(site) {
  return [
    "User-agent: *",
    "Content-Signal: search=yes, ai-input=yes",
    "Allow: /",
    "",
    `Sitemap: ${new URL("sitemap.xml", site).href}`,
    "",
  ].join("\n");
}

/** Returns the attributes of an HTML start tag, with lowercase names and decoded values. */
function attributes(tag) {
  const values = {};
  for (const [, name, ...quoted] of tag.matchAll(
    /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g,
  )) {
    const value = quoted.find((part) => part !== undefined);
    values[name.toLowerCase()] = value.replace(
      /&(amp|lt|gt|quot|apos|#39);/g,
      (_, entity) => HTML_ENTITIES[entity],
    );
  }
  return values;
}

/** Returns what a page's head says about indexing it: noindex, canonical URLs and alternates. */
function readHead(html) {
  const head = html.split(/<\/head\s*>/i)[0];
  const tags = (name) =>
    [...head.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map(([tag]) => attributes(tag));
  const links = tags("link");
  const rel = (link, type) => (link.rel ?? "").toLowerCase().split(/\s+/).includes(type);
  return {
    noindex: tags("meta").some(
      (meta) =>
        meta.name?.toLowerCase() === "robots" && /\b(?:noindex|none)\b/i.test(meta.content ?? ""),
    ),
    canonicals: links.filter((link) => rel(link, "canonical")).map((link) => link.href),
    alternates: links
      .filter((link) => rel(link, "alternate") && link.hreflang)
      .map(({ hreflang, href }) => ({ hreflang, href })),
  };
}

/** Returns a regular expression source for part of a _headers URL pattern. */
function patternSource(pattern, placeholder) {
  return pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/:[A-Za-z]\w*/g, placeholder);
}

/**
 * Returns each rule in a _headers file that sends X-Robots-Tag: noindex, with a test for the
 * addresses it applies to. A pattern that's a path, such as `/storybook/*`, applies at every host;
 * one with a host, such as the rule for workers.dev previews, only there. `*` matches anything, and
 * each `:placeholder` one part of the address, as Cloudflare matches them: up to the next `.` or `/`
 * in the host, and up to the next `/` in the path.
 */
export function noindexRules(headers) {
  const patterns = new Set();
  let pattern;
  for (const line of headers.split(/\r?\n/).map((text) => text.trim())) {
    if (!line || line.startsWith("#")) continue;
    if (/^(?:\/|[a-z]+:\/\/)/i.test(line)) pattern = line;
    else if (pattern && /^x-robots-tag\s*:.*\b(?:noindex|none)\b/i.test(line))
      patterns.add(pattern);
  }
  return [...patterns].map((rule) => {
    const path = rule.startsWith("/");
    const [, origin, host, rest] = path
      ? [rule, "", "", rule]
      : rule.match(/^([a-z]+:\/\/)([^/]*)(.*)$/i);
    // Hosts are case-insensitive, and URL writes them in lowercase. Paths are case-sensitive.
    const regex = new RegExp(
      `^${patternSource(`${origin}${host}`.toLowerCase(), "[^./]+")}${patternSource(rest, "[^/]+")}$`,
    );
    return {
      pattern: rule,
      matches: (address) => {
        const url = new URL(address);
        return regex.test(path ? url.pathname : `${url.protocol}//${url.host}${url.pathname}`);
      },
    };
  });
}

/** Returns the address the Worker serves a page at: index.html at its folder, others without .html. */
function pageUrl(file, site) {
  return new URL(file.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, ""), site).href;
}

/** Returns a canonical or hreflang URL from a page. @throws `Error` if it isn't absolute. */
function absolute(value, file) {
  if (!/^https?:\/\//i.test(value ?? "")) {
    throw new Error(`${file} has "${value}": canonical and hreflang URLs must be absolute.`);
  }
  return new URL(value).href;
}

/**
 * Checks that listed pages' hreflang alternates are in step: a page with any lists itself, each
 * alternate is a listed page, and every page in the group has the same alternates.
 * @throws `Error` if they aren't.
 */
function checkAlternates(listed) {
  const byUrl = new Map(listed.map((page) => [page.url, page]));
  const group = (page) =>
    page.alternates
      .map(({ hreflang, href }) => `${hreflang} ${href}`)
      .sort()
      .join("\n");
  for (const page of listed.filter(({ alternates }) => alternates.length)) {
    if (!page.alternates.some(({ href }) => href === page.url)) {
      throw new Error(`${page.file}'s hreflang alternates must include the page itself.`);
    }
    for (const { href } of page.alternates) {
      const other = byUrl.get(href);
      if (!other) {
        throw new Error(`${page.file} has an hreflang alternate, ${href}, that isn't indexable.`);
      }
      if (group(other) !== group(page)) {
        throw new Error(`${page.file} and ${other.file} must have the same hreflang alternates.`);
      }
    }
  }
}

/**
 * Returns the pages in `siteDir`, the site as it's served at `site`, that search engines may index,
 * each with its address and hreflang alternates, and the pages left out, each with the reason.
 * @throws `Error` if a page neither names itself as its canonical URL nor is left out, or if the
 *   listed pages' hreflang alternates aren't in step.
 */
export function indexablePages(siteDir, site) {
  const headersFile = join(siteDir, "_headers");
  const rules = existsSync(headersFile) ? noindexRules(readFileSync(headersFile, "utf8")) : [];
  const listed = [];
  const leftOut = [];
  const files = readdirSync(siteDir, { recursive: true })
    .map((file) => String(file).replaceAll("\\", "/"))
    .filter((file) => file.endsWith(".html"))
    .sort();
  for (const file of files) {
    const url = pageUrl(file, site);
    const head = readHead(readFileSync(join(siteDir, file), "utf8"));
    const rule = rules.find(({ matches }) => matches(url));
    if (head.noindex) {
      leftOut.push({ file, reason: "noindex" });
    } else if (rule) {
      leftOut.push({ file, reason: `X-Robots-Tag: noindex from ${rule.pattern} in _headers` });
    } else if (head.canonicals.length !== 1) {
      throw new Error(
        `${file} needs one canonical URL, its own to be in the sitemap or another page's to stay out of it, or noindex.`,
      );
    } else if (absolute(head.canonicals[0], file) !== url) {
      leftOut.push({ file, reason: `its canonical URL is ${absolute(head.canonicals[0], file)}` });
    } else {
      const alternates = head.alternates.map(({ hreflang, href }) => ({
        hreflang,
        href: absolute(href, file),
      }));
      listed.push({ file, url, alternates });
    }
  }
  checkAlternates(listed);
  listed.sort((a, b) => (a.url < b.url ? -1 : 1));
  return { listed, leftOut };
}

/**
 * Returns when any of `files` last changed, the date of the newest commit to them, or `undefined`
 * when Git can't say. A shallow clone, such as actions/checkout's default, can't: it dates every
 * file to the newest commit.
 */
export function lastChange(files, cwd = repo) {
  const git = (...args) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  try {
    if (git("rev-parse", "--is-shallow-repository") !== "false") return undefined;
    return git("log", "-1", "--format=%cI", "--", ...files) || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Returns sitemap.xml listing `pages`, each with its hreflang alternates. A page without a known
 * `lastmod` gets none, because search engines stop trusting dates that are wrong.
 */
export function renderSitemap(pages) {
  const namespaces = ['xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'];
  if (pages.some(({ alternates = [] }) => alternates.length)) {
    namespaces.push('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
  }
  const entries = pages.flatMap(({ url, lastmod, alternates = [] }) => [
    "  <url>",
    `    <loc>${xml(url)}</loc>`,
    ...(lastmod ? [`    <lastmod>${xml(lastmod)}</lastmod>`] : []),
    ...alternates.map(
      ({ hreflang, href }) =>
        `    <xhtml:link rel="alternate" hreflang="${xml(hreflang)}" href="${xml(href)}" />`,
    ),
    "  </url>",
  ]);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<urlset ${namespaces.join(" ")}>`,
    ...entries,
    "</urlset>",
    "",
  ].join("\n");
}

/**
 * Writes robots.txt and sitemap.xml into `siteDir`, the site as it's served at `site`. `lastmod`
 * returns when a listed page, given by its file, last changed; by default, the newest commit to its
 * sources in {@link PAGE_SOURCES}, or none for a page that isn't there.
 * @returns The listed pages, with their `lastmod`, and the pages left out.
 */
export function writeSearchFiles(
  siteDir,
  site,
  lastmod = (file) => PAGE_SOURCES[file] && lastChange(PAGE_SOURCES[file]),
) {
  const { listed, leftOut } = indexablePages(siteDir, site);
  const pages = listed.map((page) => ({ ...page, lastmod: lastmod(page.file) || undefined }));
  writeFileSync(join(siteDir, "robots.txt"), renderRobots(site));
  writeFileSync(join(siteDir, "sitemap.xml"), renderSitemap(pages));
  return { pages, leftOut };
}

// CI's build job runs this with the Node from .nvmrc, but it doesn't rely on import.meta.main.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = siteUrl(process.env.SITE_URL);
  const [dir] = process.argv.slice(2);
  if (!dir || !site) {
    throw new Error(
      "Usage: SITE_URL=<the site's address> node scripts/node/search-files.mjs <site folder>",
    );
  }
  const { pages, leftOut } = writeSearchFiles(resolve(dir), site);
  for (const { url, lastmod } of pages) {
    console.log(`Listed ${url}, ${lastmod ? `last changed ${lastmod}` : "without lastmod"}`);
  }
  for (const { file, reason } of leftOut) console.log(`Left out ${file}: ${reason}`);
}
