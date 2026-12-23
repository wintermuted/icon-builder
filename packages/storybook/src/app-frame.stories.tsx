import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppFrame, PageHeader } from "@wm-asset-workflows/ui-components";
import { SampleText } from "./story-text";

const meta = {
  id: "shared-appframe",
  title: "Shared/Layout/AppFrame",
  component: AppFrame,
  args: {
    header: (
      <header style={{ padding: "1rem", borderBottom: "1px solid var(--wm-color-border)" }}>
        <strong>
          <SampleText english="Asset workspace" />
        </strong>
      </header>
    ),
    footer: (
      <footer style={{ padding: "1rem", borderTop: "1px solid var(--wm-color-border)" }}>
        <SampleText english="Project documentation" />
      </footer>
    ),
    children: (
      <>
        <PageHeader title={<SampleText english="Project overview" />} />
        <p>
          <SampleText english="The footer follows content without covering it." />
        </p>
      </>
    ),
    style: { minHeight: "calc(100dvh - 4rem)" },
  },
  argTypes: {
    header: { control: false },
    footer: { control: false },
    overlays: { control: false },
    children: { control: false },
    style: { control: false },
  },
} satisfies Meta<typeof AppFrame>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ShortContent: Story = {};
export const LongContent: Story = {
  args: {
    children: Array.from({ length: 20 }, (_, index) => (
      <section key={index}>
        <h4>
          <SampleText english={`Asset ${index + 1}`} />
        </h4>
        <p>
          <SampleText english="Editable SVG and reference material." />
        </p>
      </section>
    )),
  },
};
