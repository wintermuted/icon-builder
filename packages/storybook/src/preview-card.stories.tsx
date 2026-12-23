import type { Meta, StoryObj } from "@storybook/react-vite";
import { Icon, PreviewCard } from "@wm-asset-workflows/ui-components";
import { SampleText, sampleText } from "./story-text";

const preview = (
  <div style={{ display: "grid", placeItems: "center", height: 120 }}>
    <Icon name="ImagePlus" />
  </div>
);

const meta = {
  id: "shared-previewcard",
  title: "Shared/Display/PreviewCard",
  component: PreviewCard,
  args: {
    title: sampleText("Geometric mark"),
    titleHref: "#example",
    preview,
    children: (
      <p>
        <SampleText english="Editable SVG asset" />
      </p>
    ),
    // The asset's ID, which translators leave as it is.
    footer: <small translate="no">mark-primary</small>,
  },
  argTypes: {
    header: { control: false },
    preview: { control: false },
    children: { control: false },
    footer: { control: false },
  },
  render: (args) => (
    <div style={{ maxWidth: 320 }}>
      <PreviewCard {...args} />
    </div>
  ),
} satisfies Meta<typeof PreviewCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Asset: Story = {};
export const Source: Story = {
  args: {
    className: "source-material-card",
    header: (
      <h5>
        <SampleText english="Source material" />
      </h5>
    ),
    title: undefined,
    titleHref: undefined,
    children: (
      <p>
        <SampleText english="Reference image supplied by the project." />
      </p>
    ),
    footer: null,
  },
};
