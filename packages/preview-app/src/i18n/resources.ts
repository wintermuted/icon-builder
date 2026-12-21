import en from "./locales/en.ts";

/** The language the app is written in. Text missing from another catalog falls back to it. */
export const sourceLanguage = "en";

/**
 * The catalogs for every language the app ships, keyed by BCP 47 language tag. To add a locale,
 * add its catalog here.
 */
export const resources = {
  en: { translation: en },
};
