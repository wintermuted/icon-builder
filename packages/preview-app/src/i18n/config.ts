import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { resources, sourceLanguage } from "./resources.js";
import { addPseudoLocales, installPseudoFormats } from "./pseudo-locale.js";

export { resources, sourceLanguage } from "./resources.js";

/** A language the app ships a catalog for. */
export type SupportedLanguage = keyof typeof resources;

// Outside production, dates and numbers in the pseudo-locales format unlike US English, so the page
// check can tell a value formatted for the active language from one hard-coded to `en-US`.
if (import.meta.env.MODE !== "production") installPseudoFormats();

/**
 * The catalogs i18next loads. Development, test and `--mode e2e` builds also get the `en-XA` and
 * `en-Arab` pseudo-locales, generated from English; production builds leave them out.
 */
const loadedResources =
  import.meta.env.MODE === "production" ? resources : addPseudoLocales(resources, sourceLanguage);

/** The localStorage key that holds the language the reader picked. */
export const languageStorageKey = "language";

/**
 * Sets `<html lang>` and `dir` to the active language, so assistive technology, hyphenation,
 * fonts and right-to-left layout follow it.
 */
function syncDocumentLanguage() {
  const language = i18n.resolvedLanguage ?? i18n.language;
  document.documentElement.lang = language;
  document.documentElement.dir = i18n.dir(language);
}

i18n.on("languageChanged", syncDocumentLanguage);

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: loadedResources,
    supportedLngs: Object.keys(loadedResources),
    fallbackLng: sourceLanguage,
    // React already escapes text it renders.
    interpolation: { escapeValue: false },
    detection: {
      order: ["querystring", "localStorage", "navigator"],
      lookupQuerystring: "lng",
      lookupLocalStorage: languageStorageKey,
      // Only chooseLanguage saves a language, so a ?lng= link or the browser's language never
      // overrides the reader's later browser settings.
      caches: [],
    },
    initAsync: false,
  });

syncDocumentLanguage();

/**
 * Switches the app to a language the reader picked and saves it, so later visits use it ahead of
 * the browser's language. A `?lng=` link still takes priority. If storage is unavailable, the
 * choice lasts only until the page reloads.
 */
export async function chooseLanguage(language: SupportedLanguage): Promise<void> {
  try {
    localStorage.setItem(languageStorageKey, language);
  } catch {
    // Storage can be disabled or full; the language still changes for this visit.
  }
  await i18n.changeLanguage(language);
}

/** The app's i18next instance, initialized with every catalog in `resources`. */
export default i18n;
