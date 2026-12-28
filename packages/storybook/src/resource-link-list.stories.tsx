import type { Meta, StoryObj } from "@storybook/react-vite";
import { ResourceLinkList } from "@wm-asset-workflows/ui-components";
import { CatalogText, sampleText } from "./story-text";

const meta = {
  id: "shared-resourcelinklist",
  title: "Shared/Display/ResourceLinkList",
  component: ResourceLinkList,
  args: {
    items: [
      {
        href: "https://github.com/wintermuted/icon-builder",
        label: sampleText("Project source"),
        external: true,
      },
      {
        // Storybook is published next to the app, so this opens the app on whatever host serves it.
        href: "../preview/",
        label: sampleText("Asset preview"),
        external: true,
      },
    ],
  },
} satisfies Meta<typeof ResourceLinkList>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Documentation: Story = {};
export const Internal: Story = {
  args: {
    items: [
      // Project names are the user's data, which translators leave as they are.
      {
        href: "#project/Marks",
        label: <span translate="no">Marks</span>,
        metadata: (
          <small>
            {" · "}
            <CatalogText messageKey="colors.iconCount" values={{ count: 4 }} />
          </small>
        ),
      },
      {
        href: "#project/Symbols",
        label: <span translate="no">Symbols</span>,
        metadata: (
          <small>
            {" · "}
            <CatalogText messageKey="colors.iconCount" values={{ count: 2 }} />
          </small>
        ),
      },
    ],
  },
};
