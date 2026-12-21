import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { components } from "@wm-asset-workflows/ui-components/i18n";

// The stories render the shared components in English, the app's source language, with the same
// catalog section the app gives them.
void i18n.use(initReactI18next).init({
  resources: { en: { translation: { components } } },
  lng: "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  initAsync: false,
});
