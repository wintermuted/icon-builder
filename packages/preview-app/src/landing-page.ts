import i18next from "i18next";
import { addPseudoLocales } from "./i18n/pseudo-locale.ts";
import { resources, sourceLanguage } from "./i18n/resources.ts";

/** The production URL of the Pages site root. Canonical and `hreflang` links point here. */
export const SITE_URL = "https://wintermuted.github.io/icon-builder/";

/** A landing page that {@link buildLandingPages} generates. */
export interface LandingPage {
  /** The page's language, such as `en` or `en-XA`. */
  language: string;
  /**
   * Where the page goes, relative to the site root: `index.html` for the source language, and
   * `<language>/index.html` for every other one.
   */
  path: string;
  /** The page's HTML. */
  html: string;
}

/** Options for {@link buildLandingPages}. */
export interface LandingPageOptions {
  /** The page template, the contents of `site/index.html`. */
  template: string;
  /** Whether to add the `en-XA` and `en-Arab` pseudo-locales. Production builds leave them out. */
  pseudo: boolean;
}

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
 * Returns the Pages landing page in every language the app ships, filled in from the catalog, and
 * also in `en-XA` and `en-Arab` when `pseudo` is set. The source language's page is the site root;
 * each other language gets its own folder. Every page sets `lang` and `dir`, and links to every
 * page, including itself, with `hreflang` alternates. When there's more than one language, each page
 * also links to the others, labelled with each language's own name; with one, it has no such links.
 * @throws `Error` if the template uses a placeholder or catalog key that doesn't exist.
 */
export function buildLandingPages({ template, pseudo }: LandingPageOptions): LandingPage[] {
  const unknown = template.replace(VALUE, "").replace(MESSAGE, "").match(UNKNOWN);
  if (unknown) throw new Error(`The template has an unknown placeholder, ${unknown[0]}.`);
  const loaded = pseudo ? addPseudoLocales(resources, sourceLanguage) : resources;
  const languages = Object.keys(loaded);
  const i18n = i18next.createInstance();
  void i18n.init({
    resources: loaded,
    lng: sourceLanguage,
    fallbackLng: sourceLanguage,
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  const urlFor = (language: string) =>
    language === sourceLanguage ? SITE_URL : `${SITE_URL}${language}/`;
  const alternates = [
    ...languages.map(
      (language) =>
        `<link rel="alternate" hreflang="${escapeHtml(language)}" href="${escapeHtml(urlFor(language))}" />`,
    ),
    `<link rel="alternate" hreflang="x-default" href="${SITE_URL}" />`,
  ].join("\n    ");

  return languages.map((language) => {
    const source = language === sourceLanguage;
    const base = source ? "./" : "../";
    // The template's keys aren't known until the build reads it, so the catalog's types can't
    // check them; `exists` below does.
    const t = i18n.getFixedT(language) as unknown as (key: string, options: object) => unknown;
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
      url: escapeHtml(urlFor(language)),
      base,
      app: source ? "./preview/" : `../preview/?lng=${encodeURIComponent(language)}`,
      alternates,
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
    // Values go in first, so catalog text that happens to contain `{{` is never read as a placeholder.
    const html = template
      .replace(VALUE, (placeholder, name: string) => {
        if (!(name in values))
          throw new Error(`The template has an unknown placeholder, ${placeholder}.`);
        return values[name];
      })
      .replace(MESSAGE, (_, key: string, elements: string) => {
        const message = i18n.exists(key, { lng: language }) && t(key, { returnObjects: true });
        if (typeof message !== "string")
          throw new Error(`The template uses ${key}, which isn't a message in the catalog.`);
        return renderMessage(key, message, elements ? elements.slice(1).split("|") : []);
      });
    return { language, path: source ? "index.html" : `${language}/index.html`, html };
  });
}
