import type { Meta, StoryObj } from "@storybook/react-vite";
import { EditorSidebar } from "@wm-asset-workflows/ui-components";
import { CatalogText, SampleText, catalogText } from "./story-text";

const meta = {
  id: "shared-editorsidebar",
  title: "Shared/Layout/EditorSidebar",
  component: EditorSidebar,
  args: { side: "left", label: catalogText("asset.analysis.label"), children: null },
  argTypes: {
    side: { control: "inline-radio", options: ["left", "right"] },
    children: { control: false },
    storageKey: { control: false },
  },
  render: (args) => (
    <div style={{ maxWidth: 360 }}>
      <EditorSidebar {...args} storageKey={`wm-storybook-${args.side}-sidebar-collapsed`}>
        <div className="card-body">
          <h4>
            <CatalogText messageKey="asset.analysis.assetPalette" />
          </h4>
          <p>
            <SampleText english="Collapse or expand this panel. Storybook preferences are separate from the app." />
          </p>
          <button className="btn btn-sm" type="button">
            <CatalogText messageKey="project.addColor" />
          </button>
        </div>
      </EditorSidebar>
    </div>
  ),
} satisfies Meta<typeof EditorSidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Analysis: Story = {};
export const Elements: Story = {
  args: { side: "right", label: catalogText("asset.layers.label") },
};
