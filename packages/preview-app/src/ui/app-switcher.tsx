import { defineAppSwitcher } from "@wintermuted/ui-app-switcher";
import { createElement } from "react";
import { useTranslation } from "react-i18next";

defineAppSwitcher();

/** Shows the shared app directory in the footer. */
export function AppSwitcher() {
  const { t } = useTranslation();
  // createElement avoids a JSX type augmentation, which declaration emit can't express.
  return createElement("wm-app-switcher", { label: t("app.apps") });
}
