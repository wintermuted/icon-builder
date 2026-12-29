import i18next from "i18next";
import { addPseudoLocales } from "./i18n/pseudo-locale.ts";
import { resources, sourceLanguage } from "./i18n/resources.ts";
import { withoutLinesUsing } from "./site-url.ts";

/** A page that {@link buildLandingPages}, {@link buildNotFoundPages} or {@link buildMovedPages} generates. */
export interface LandingPage {
  /** The page's language, such as `en` or `en-XA`. */
  language: string;
  /**
   * Where the page goes, relative to the site root, such as `index.html` or `en-XA/404.html`: the
   * source language's page is at the root, and every other language's is in a folder named for it.
   */
  path: string;
  /** The page's HTML. */
  html: string;
}

/** Options for {@link buildLandingPages} and {@link buildNotFoundPages}. */
export interface LandingPageOptions {
  /** The page template, the contents of `site/index.html`, `site/404.html` or `site/moved.html`. */
  template: string;
  /** Whether to add the `en-XA` and `en-Arab` pseudo-locales. Production builds leave them out. */
  pseudo: boolean;
  /**
   * The site's address, from `siteUrl()` in `site-url.ts`. The landing pages' canonical, `og:url`
   * and `hreflang` links start with it; without it, they have none of these links. The 404 pages'
   * links start with its path; without it, with `/`.
   */
  siteUrl?: string;
}

/** An i18next instance with the catalog loaded. */
type Catalog = ReturnType<typeof i18next.createInstance>;

/** A catalog lookup for one language. The template's keys aren't known until the build reads it. */
type Translate = (key: string, options?: object) => unknown;

// `{{name}}` is one of the page's values. `{{t:key}}` is catalog text; each `|element` after the
// key gives the element, without its angle brackets, for a `<0>`, `<1>` and so on in the message.
const VALUE = /\{\{(\w+)\}\}/g;
const MESSAGE = /\{\{t:([\w.]+)((?:\|[^|}]+)*)\}\}/g;
const UNKNOWN = /\{\{.*?\}\}/;
const MARKUP = /<(\d+)>([\s\S]*?)<\/\1>/g;
const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Returns text with the characters that HTML text and attribute values treat as markup escaped. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character]);
}

/** Returns a language's name in that language, such as `English` or `français`. */
function ownName(language: string): string {
  return new Intl.DisplayNames([language], { type: "language" }).of(language) ?? language;
}

/**
 * Returns a catalog message as HTML, with each numbered tag, such as `<0>Wintermuted</0>`, rendered
 * as the element the template gives for it.
 * @throws `Error` if the message has a tag the template gives no element for.
 */
function renderMessage(key: string, message: string, elements: string[]): string {
  let html = "";
  let end = 0;
  for (const match of message.matchAll(MARKUP)) {
    const element = elements[Number(match[1])];
    if (!element)
      throw new Error(`${key} has <${match[1]}>, but the template gives no element for it.`);
    const tag = element.split(/\s/, 1)[0];
    html += `${escapeHtml(message.slice(end, match.index))}<${element}>${escapeHtml(match[2])}</${tag}>`;
    end = match.index + match[0].length;
  }
  return html + escapeHtml(message.slice(end));
}

/**
 * Checks a page template's placeholders.
 * @throws `Error` if the template has a placeholder that's neither a value nor catalog text.
 */
function checkPlaceholders(template: string): void {
  const unknown = template.replace(VALUE, "").replace(MESSAGE, "").match(UNKNOWN);
  if (unknown) throw new Error(`The template has an unknown placeholder, ${unknown[0]}.`);
}

/**
 * Returns the languages the pages are built in, the source language first, and the catalog for
 * them: the languages the app ships, plus `en-XA` and `en-Arab` when `pseudo` is set.
 */
function loadCatalog(pseudo: boolean): { languages: string[]; i18n: Catalog } {
  const loaded = pseudo ? addPseudoLocales(resources, sourceLanguage) : resources;
  const i18n = i18next.createInstance();
  void i18n.init({
    resources: loaded,
    lng: sourceLanguage,
    fallbackLng: sourceLanguage,
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  return { languages: Object.keys(loaded), i18n };
}

/** Returns the catalog lookup for one language. */
function translator(i18n: Catalog, language: string): Translate {
  // `exists` in fillTemplate checks the keys that the catalog's types can't.
  return i18n.getFixedT(language) as unknown as Translate;
}

/**
 * Returns a page template filled in for one language: each `{{name}}` with its value, which must
 * already be HTML, and each `{{t:key}}` with the catalog's text, which interpolates
 * `messageValues` as plain text.
 * @throws `Error` if the template uses a value or catalog key that doesn't exist.
 */
function fillTemplate(
  template: string,
  values: Record<string, string>,
  i18n: Catalog,
  language: string,
  messageValues: Record<string, string> = {},
): string {
  const t = translator(i18n, language);
  // Values go in first, so catalog text that happens to contain `{{` is never read as a placeholder.
  return template
    .replace(VALUE, (placeholder, name: string) => {
      if (!(name in values))
        throw new Error(`The template has an unknown placeholder, ${placeholder}.`);
      return values[name];
    })
    .replace(MESSAGE, (_, key: string, elements: string) => {
      const message =
        i18n.exists(key, { lng: language }) && t(key, { ...messageValues, returnObjects: true });
      if (typeof message !== "string")
        throw new Error(`The template uses ${key}, which isn't a message in the catalog.`);
      return renderMessage(key, message, elements ? elements.slice(1).split("|") : []);
    });
}

/**
 * Returns the Pages landing page in every language the app ships, filled in from the catalog, and
 * also in `en-XA` and `en-Arab` when `pseudo` is set. The source language's page is the site root;
 * each other language gets its own folder. Every page sets `lang` and `dir`. When the site's
 * address is known, every page has its own address as its canonical URL and `og:url`, and links to
 * every page, including itself, with `hreflang` alternates; without it, the template's lines that
 * use `{{url}}` or `{{alternates}}` are left out. When there's more than one language, each page
 * also links to the others, labelled with each language's own name; with one, it has no such links.
 * @throws `Error` if the template uses a placeholder or catalog key that doesn't exist.
 */
export function buildLandingPages({
  template,
  pseudo,
  siteUrl,
}: LandingPageOptions): LandingPage[] {
  checkPlaceholders(template);
  const page =
    siteUrl === undefined
      ? withoutLinesUsing(withoutLinesUsing(template, "{{url}}"), "{{alternates}}")
      : template;
  const { languages, i18n } = loadCatalog(pseudo);
  const urlFor = (language: string) =>
    language === sourceLanguage ? `${siteUrl}` : `${siteUrl}${language}/`;
  const alternates = [
    ...languages.map(
      (language) =>
        `<link rel="alternate" hreflang="${escapeHtml(language)}" href="${escapeHtml(urlFor(language))}" />`,
    ),
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(urlFor(sourceLanguage))}" />`,
  ].join("\n    ");

  return languages.map((language) => {
    const source = language === sourceLanguage;
    const base = source ? "./" : "../";
    const t = translator(i18n, language);
    // Each language is named in that language, so its name is never translated.
    const items = languages.map((other) => {
      const attributes = `lang="${escapeHtml(other)}" dir="auto" translate="no"`;
      const name = escapeHtml(ownName(other));
      if (other === language)
        return `<li><span ${attributes} aria-current="true">${name}</span></li>`;
      const href = other === sourceLanguage ? base : `${base}${encodeURIComponent(other)}/`;
      return `<li><a href="${href}" hreflang="${escapeHtml(other)}" ${attributes}>${name}</a></li>`;
    });
    const values: Record<string, string> = {
      lang: escapeHtml(language),
      dir: i18n.dir(language),
      ...(siteUrl === undefined ? {} : { url: escapeHtml(urlFor(language)), alternates }),
      base,
      app: source ? "./preview/" : `../preview/?lng=${encodeURIComponent(language)}`,
      languages:
        languages.length < 2
          ? ""
          : [
              `<nav class="languages" aria-label="${escapeHtml(String(t("landing.languages", {})))}">`,
              "  <ul>",
              ...items.map((item) => `    ${item}`),
              "  </ul>",
              "</nav>",
            ].join("\n    "),
    };
    return {
      language,
      path: source ? "index.html" : `${language}/index.html`,
      html: fillTemplate(page, values, i18n, language),
    };
  });
}

/**
 * Returns the site's 404 page in every language the app ships, filled in from the catalog, and also
 * in `en-XA` and `en-Arab` when `pseudo` is set. The source language's page is `404.html` at the
 * site root, and each other language's is `404.html` in its own folder, so a missing page in that
 * folder gets the page in that language. The server shows the page at the missing page's address,
 * at any depth, so its links start at the site root: the path of the site's address, or `/` when
 * the address isn't known. The page links to the home page and the app in its own language.
 * @throws `Error` if the template uses a placeholder or catalog key that doesn't exist.
 */
export function buildNotFoundPages({
  template,
  pseudo,
  siteUrl,
}: LandingPageOptions): LandingPage[] {
  checkPlaceholders(template);
  const { languages, i18n } = loadCatalog(pseudo);
  const root = siteUrl === undefined ? "/" : new URL(siteUrl).pathname;
  return languages.map((language) => {
    const source = language === sourceLanguage;
    const t = translator(i18n, language);
    const title = t("app.pageTitle", {
      page: t("landing.notFound.title"),
      app: t("app.productName"),
    });
    const values: Record<string, string> = {
      lang: escapeHtml(language),
      dir: i18n.dir(language),
      title: escapeHtml(String(title)),
      root: escapeHtml(root),
      home: escapeHtml(source ? root : `${root}${encodeURIComponent(language)}/`),
      app: escapeHtml(
        source ? `${root}preview/` : `${root}preview/?lng=${encodeURIComponent(language)}`,
      ),
    };
    return {
      language,
      path: source ? "404.html" : `${language}/404.html`,
      html: fillTemplate(template, values, i18n, language),
    };
  });
}

/** Options for {@link buildMovedPages}. */
export interface MovedPageOptions extends LandingPageOptions {
  /**
   * The site's new address, such as `https://icon-builder.jnyeholt.io/`. Each notice links to the
   * same page there.
   */
  movedTo: string;
}

// The old site's pages, in the source language, that each get a notice: the landing page, the app,
// Storybook and its preview frame, and the 404 page that the host shows for every other address.
const MOVED_PAGES = [
  "index.html",
  "preview/index.html",
  "storybook/index.html",
  "storybook/iframe.html",
  "404.html",
];

/**
 * Returns the notice pages that replace the old site once it has moved: one for each of its pages
 * in the source language, and the landing page in every other language the app ships, plus `en-XA`
 * and `en-Arab` when `pseudo` is set. Each says the site has moved and links to the same page at
 * `movedTo`, with its query and fragment, which a script copies from the address it's shown at,
 * so the 404 page links to the missing page's own path there. Without the script, the 404 page
 * links to the new home page. The link is the reader's choice: nothing redirects. Every page but
 * the 404 page names its new address as its canonical URL. The images and the script's paths
 * start at the path of `siteUrl`, the old address, or `/` without it.
 * @throws `Error` if the template uses a placeholder or catalog key that doesn't exist.
 */
export function buildMovedPages({
  template,
  pseudo,
  siteUrl,
  movedTo,
}: MovedPageOptions): LandingPage[] {
  checkPlaceholders(template);
  const { languages, i18n } = loadCatalog(pseudo);
  const root = siteUrl === undefined ? "/" : new URL(siteUrl).pathname;
  const site = new URL(movedTo);
  return languages.flatMap((language) => {
    const source = language === sourceLanguage;
    const t = translator(i18n, language);
    const title = t("app.pageTitle", { page: t("landing.moved.title"), app: t("app.productName") });
    const paths = source ? MOVED_PAGES : [`${language}/index.html`];
    return paths.map((path) => {
      const notFound = path === "404.html";
      const target = new URL(notFound ? "" : path.replace(/(^|\/)index\.html$/, "$1"), site).href;
      const values: Record<string, string> = {
        lang: escapeHtml(language),
        dir: i18n.dir(language),
        title: escapeHtml(String(title)),
        root: escapeHtml(root),
        site: escapeHtml(site.href),
        target: escapeHtml(target),
      };
      const page = notFound ? withoutLinesUsing(template, 'rel="canonical"') : template;
      const html = fillTemplate(page, values, i18n, language, { host: site.host });
      return { language, path, html };
    });
  });
}
