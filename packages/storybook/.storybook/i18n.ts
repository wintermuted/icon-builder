import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "../../preview-app/src/i18n/locales/en.ts";
import {
  addPseudoLocales,
  installPseudoFormats,
} from "../../preview-app/src/i18n/pseudo-locale.ts";

/** The language the stories are written in, and the one missing text falls back to. */
export const sourceLanguage = "en";

// The stories use the app's catalog, which includes the shared components' `components` section,
// plus the en-XA and en-Arab pseudo-locales generated from it, so every story can be checked for
// unlocalized text, the wrong direction and overflow. Every Storybook build has the pseudo-locales,
// so their dates and numbers always format unlike US English, which shows a hard-coded `en-US`.
installPseudoFormats();
const resources = addPseudoLocales({ en: { translation: en } }, sourceLanguage);

// English and both pseudo-locales.
const storyLanguages = Object.keys(resources);

// `?lng=` on the preview iframe picks the starting language, as it does in the app.
const requested = new URLSearchParams(window.location.search).get("lng");

/** Sets `<html lang>` and `dir` to the language the stories show. */
function syncDocumentLanguage() {
  const language = i18n.resolvedLanguage ?? i18n.language;
  document.documentElement.lang = language;
  document.documentElement.dir = i18n.dir(language);
}

i18n.on("languageChanged", syncDocumentLanguage);

void i18n.use(initReactI18next).init({
  resources,
  supportedLngs: storyLanguages,
  lng: requested && storyLanguages.includes(requested) ? requested : sourceLanguage,
  fallbackLng: sourceLanguage,
  interpolation: { escapeValue: false },
  initAsync: false,
});

syncDocumentLanguage();

/** The stories' i18next instance, with English and both pseudo-locales loaded. */
export default i18n;
