import { defineAppSwitcher } from "@wintermuted/ui-app-switcher";
import type { DetailedHTMLProps, HTMLAttributes } from "react";
import { useTranslation } from "react-i18next";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "wm-app-switcher": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        label: string;
      };
    }
  }
}

defineAppSwitcher();

/** Shows the shared app directory in the footer. */
export function AppSwitcher() {
  const { t } = useTranslation();
  return <wm-app-switcher label={t("app.apps")} />;
}
