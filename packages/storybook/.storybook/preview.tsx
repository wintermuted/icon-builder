import { useLayoutEffect } from "react";
import type { Preview } from "@storybook/react-vite";
import "./i18n";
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
  initialGlobals: { theme: "light" },
  globalTypes: {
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
      // Set the theme before the a11y addon's axe run, which checks contrast in it.
      useLayoutEffect(() => {
        document.documentElement.setAttribute("data-theme", context.globals.theme);
      }, [context.globals.theme]);
      return (
        <div className="wm-app-frame-body">
          <Story />
        </div>
      );
    },
  ],
};

export default preview;
