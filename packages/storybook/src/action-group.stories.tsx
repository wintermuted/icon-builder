import type { Meta, StoryObj } from "@storybook/react-vite";
import { ActionGroup } from "@wm-asset-workflows/ui-components";
import { CatalogText, SampleText } from "./story-text";

const meta = {
  id: "shared-actiongroup",
  title: "Shared/Layout/ActionGroup",
  component: ActionGroup,
  args: {
    children: (
      <>
        <button type="button" className="btn btn-primary btn-sm">
          <SampleText english="Save changes" />
        </button>
        <button type="button" className="btn btn-sm">
          <CatalogText messageKey="editor.cancel" />
        </button>
      </>
    ),
  },
  argTypes: { children: { control: false } },
} satisfies Meta<typeof ActionGroup>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Start: Story = {};
export const End: Story = { args: { justify: "flex-end", gap: "1rem" } };
