import { useLayoutEffect } from "react";
import type { Preview } from "@storybook/react-vite";
import i18n, { sourceLanguage } from "./i18n";
import { localizeArgs } from "../src/story-text";
import "@wintermuted/ui-theme/index.css";
import "@wm-asset-workflows/ui-components/styles.css";
import "../../../preview/styles.css";

const preview: Preview = {
  tags: ["autodocs"],
  parameters: {
    // Fail the Storybook tests on any axe violation of WCAG 2.2 Level AA.
    a11y: {
      test: "error",
      options: {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      },
    },
    options: {
      storySort: {
        order: ["Shared", ["Layout", "Controls", "Display", "Overlays", "Feedback"]],
      },
    },
  },
  initialGlobals: { theme: "light", locale: i18n.resolvedLanguage ?? sourceLanguage },
  globalTypes: {
    locale: {
      description: "Language, including the pseudo-locales",
      toolbar: {
        icon: "globe",
        items: [
          { value: "en", title: "English" },
          { value: "en-XA", title: "Pseudo (en-XA)" },
          { value: "en-Arab", title: "Pseudo right to left (en-Arab)" },
        ],
        dynamicTitle: true,
      },
    },
    theme: {
      description: "App color theme",
      toolbar: {
        icon: "paintbrush",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story, context) => {
      const locale = context.globals.locale ?? sourceLanguage;
      // The catalogs are loaded, so the language changes before the story renders.
      if (i18n.language !== locale) void i18n.changeLanguage(locale);
      // Set the theme before the a11y addon's axe run, which checks contrast in it.
      useLayoutEffect(() => {
        document.documentElement.setAttribute("data-theme", context.globals.theme);
      }, [context.globals.theme]);
      return (
        <div className="wm-app-frame-body">
          {/* A new locale remounts the story, so examples that copy args into state show it too. */}
          <Story key={locale} args={localizeArgs(context.args, locale)} />
        </div>
      );
    },
  ],
};

export default preview;
