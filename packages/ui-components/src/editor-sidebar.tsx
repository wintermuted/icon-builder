import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icon.js";

/**
 * Shows a collapsible sidebar for the asset detail page, with a toggle button in its header.
 *
 * `side` picks the left or right sidebar, `label` is its heading and accessible name, and
 * `children` is shown in its body. The collapsed state is saved to `localStorage` under
 * `storageKey`, which defaults to `wm-assets-<side>-sidebar-collapsed`. When the key changes, the
 * sidebar shows the state saved under the new key.
 */
export function EditorSidebar({
  side,
  label,
  children,
  storageKey = `wm-assets-${side}-sidebar-collapsed`,
}: {
  side: "left" | "right";
  label: string;
  children: ReactNode;
  storageKey?: string;
}) {
  const { t, i18n } = useTranslation();
  const read = () => ({ key: storageKey, collapsed: localStorage.getItem(storageKey) === "true" });
  const [saved, setSaved] = useState(read);
  if (saved.key !== storageKey) setSaved(read());
  const { collapsed } = saved;
  const toggleLabel = t(collapsed ? "components.sidebar.expand" : "components.sidebar.collapse", {
    label: label.toLocaleLowerCase(i18n.resolvedLanguage ?? i18n.language),
  });
  const contentId = `asset-detail-${side}-sidebar-content`;
  return (
    <aside
      id={`asset-detail-${side}-sidebar`}
      className={`asset-detail-sidebar asset-detail-sidebar--${side}${collapsed ? " is-collapsed" : ""}`}
      aria-label={label}
    >
      <div className="asset-detail-sidebar-header">
        <span>{label}</span>
        <button
          id={`asset-detail-${side}-sidebar-toggle`}
          className="asset-detail-sidebar-toggle"
          type="button"
          aria-controls={contentId}
          aria-expanded={!collapsed}
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={() => {
            localStorage.setItem(storageKey, String(!collapsed));
            setSaved({ key: storageKey, collapsed: !collapsed });
          }}
        >
          <Icon
            name={
              side === "left"
                ? collapsed
                  ? "PanelLeftOpen"
                  : "PanelLeftClose"
                : collapsed
                  ? "PanelRightOpen"
                  : "PanelRightClose"
            }
          />
        </button>
      </div>
      <div id={contentId} className="asset-detail-sidebar-content" inert={collapsed}>
        {children}
      </div>
    </aside>
  );
}
