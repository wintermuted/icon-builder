import type { Meta, StoryObj } from "@storybook/react-vite";
import { EmptyState } from "@wm-asset-workflows/ui-components";
import { CatalogText, SampleText, sampleText } from "./story-text";

const meta = {
  id: "shared-emptystate",
  title: "Shared/Feedback/EmptyState",
  component: EmptyState,
  args: {
    heading: sampleText("No assets yet"),
    icon: "ImagePlus",
    children: (
      <p>
        <SampleText english="Add the first editable SVG to this project." />
      </p>
    ),
    action: (
      <a href="#add-asset" className="btn btn-primary btn-sm">
        <CatalogText messageKey="home.addFirstAsset" />
      </a>
    ),
  },
  argTypes: {
    heading: { control: "text" },
    icon: { control: false },
    children: { control: false },
    action: { control: false },
  },
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;
export const FirstAsset: Story = {};
export const Compact: Story = {
  args: {
    compact: true,
    heading: undefined,
    icon: undefined,
    action: undefined,
    children: sampleText("No source assigned."),
  },
};
