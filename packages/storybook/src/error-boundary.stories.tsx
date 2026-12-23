import type { Meta, StoryObj } from "@storybook/react-vite";
import { PreviewBoundary } from "@wm-asset-workflows/ui-components";
import { SampleText } from "./story-text";

function FailedPreview(): never {
  throw new Error("Example preview failure");
}

const meta = {
  id: "shared-previewboundary",
  title: "Shared/Feedback/PreviewBoundary",
  component: PreviewBoundary,
  args: { children: null },
  argTypes: { children: { control: false } },
} satisfies Meta<typeof PreviewBoundary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Healthy: Story = {
  render: () => (
    <PreviewBoundary>
      <p>
        <SampleText english="The preview rendered successfully." />
      </p>
    </PreviewBoundary>
  ),
};
export const Failed: Story = {
  render: () => (
    <PreviewBoundary>
      <FailedPreview />
    </PreviewBoundary>
  ),
};
