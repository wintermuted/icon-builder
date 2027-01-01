import { useState } from "react";
import { createRoot } from "react-dom/client";
import i18n from "./i18n/config.js";
import { applyThemeFromQuery } from "./app-shell.js";
import { AppFooter, AppHeader } from "./ui/chrome.js";
import "@wintermuted/ui-theme/index.css";
import "@wm-asset-workflows/ui-components/styles.css";
import "../../../preview/styles.css";

const header = document.getElementById("landing-header");
const footer = document.getElementById("landing-footer");
const page = document.documentElement;
if (!header || !footer || !page.dataset.pageLanguage || !page.dataset.base)
  throw new Error("Landing page shell is missing");

await i18n.changeLanguage(page.dataset.pageLanguage);
applyThemeFromQuery();
if (!page.dataset.theme)
  page.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

/** Provides the landing page's shared footer with the saved theme. */
function Footer() {
  const [theme, setTheme] = useState(page.dataset.theme || "light");
  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    page.dataset.theme = next;
    localStorage.setItem("wm-assets-theme", next);
    setTheme(next);
  };
  return <AppFooter theme={theme} toggleTheme={toggleTheme} />;
}

const base = page.dataset.base;
const language = page.dataset.pageLanguage;
const previewUrl = `${base}preview/${language === "en" ? "" : `?lng=${encodeURIComponent(language)}`}`;
createRoot(header).render(<AppHeader assetBase={base} previewUrl={previewUrl} />);
createRoot(footer).render(<Footer />);
