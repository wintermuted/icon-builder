import { Icon } from "@wm-asset-workflows/ui-components";
import { useTranslation } from "react-i18next";
import { AppSwitcher } from "./app-switcher.js";

const repoSlug = "wintermuted/icon-builder";

/** Navigation shared by the landing page and the editor. */
export function AppHeader({
  assetBase,
  previewUrl,
  activeTab,
  canvas = false,
}: {
  assetBase: string;
  previewUrl: string;
  activeTab?: "logos" | "diagrams";
  canvas?: boolean;
}) {
  const { t } = useTranslation();
  const Brand = activeTab ? "h1" : "div";
  return (
    <header className="docs-topbar">
      <div className="docs-topbar-inner">
        <div className="docs-topbar-brand">
          <Brand className="preview-brand-title">
            {!canvas && (
              <img
                className="preview-brand-icon"
                src={`${assetBase}assets/svg/wintermuted-brand/wm-wintermuted-mark-cube-outline-white.svg`}
                alt={t("app.brandMarkAlt")}
              />
            )}
            <span translate="no">{t("app.productName")}</span>
          </Brand>
        </div>
        <nav className="docs-topbar-nav wm-app-nav-nowrap" aria-label={t("app.primaryNavigation")}>
          {(
            [
              ["logos", t("app.nav.home")],
              ["diagrams", t("app.nav.about")],
            ] as const
          ).map(([tab, label]) => (
            <a
              key={tab}
              className={`docs-topbar-link-devdocs${activeTab === tab ? " is-active" : ""}`}
              href={`${previewUrl}#${tab}`}
              data-preview-tab={tab}
              aria-current={activeTab === tab ? "page" : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

/** Footer shared by the landing page and the editor. */
export function AppFooter({ theme, toggleTheme }: { theme: string; toggleTheme: () => void }) {
  const { t } = useTranslation();
  return (
    <footer className="app-footer">
      <div className="app-footer-inner">
        <AppSwitcher />
        <a
          className="docs-topbar-github app-footer-github"
          href={`https://github.com/${repoSlug}`}
          target="_blank"
          rel="noopener noreferrer"
          title={t("app.viewSource")}
        >
          <Icon name="Github" />
          <span translate="no" dir="ltr">
            {repoSlug}
          </span>
        </a>
        <a
          className="docs-topbar-github app-footer-link"
          href={`https://github.com/${repoSlug}/blob/main/docs/accessibility.md`}
          hrefLang="en"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("app.accessibility")}
        </a>
        <div className="docs-topbar-actions app-footer-actions">
          <button
            id="theme-toggle"
            type="button"
            className="docs-topbar-toggle"
            aria-label={
              theme === "dark"
                ? t("app.theme.switchToLight", { theme: t("app.theme.light") })
                : t("app.theme.switchToDark", { theme: t("app.theme.dark") })
            }
            onClick={toggleTheme}
          >
            <Icon name={theme === "dark" ? "Sun" : "Moon"} />
            <span>{theme === "dark" ? t("app.theme.light") : t("app.theme.dark")}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
