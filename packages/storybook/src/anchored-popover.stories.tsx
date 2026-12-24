import { useId, useRef } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  AnchoredPopover,
  RangeNumberControl,
  type AnchoredPopoverProps,
} from "@wm-asset-workflows/ui-components";
import { SampleText, sampleText, useStoryText } from "./story-text";

function PopoverExample({ edge = false, ...args }: AnchoredPopoverProps & { edge?: boolean }) {
  const anchor = useRef<HTMLButtonElement | null>(null);
  const id = useId();
  const { sample } = useStoryText();
  return (
    <div style={edge ? { position: "fixed", insetBlockEnd: 8, insetInlineEnd: 8 } : undefined}>
      <button
        className="btn btn-sm"
        ref={anchor}
        popoverTarget={id}
        aria-controls={id}
        aria-expanded="false"
      >
        {sample("Open controls")}
      </button>
      <AnchoredPopover {...args} id={id} anchorRef={anchor} />
    </div>
  );
}
function OpacityControl() {
  const { t } = useStoryText();
  return (
    <RangeNumberControl
      label={t("editor.element.opacityLabel")}
      min={0}
      max={1}
      step={0.01}
      defaultValue={0.5}
    />
  );
}
const meta = {
  id: "shared-anchoredpopover",
  title: "Shared/Overlays/AnchoredPopover",
  component: AnchoredPopover,
  args: {
    anchorRef: { current: null },
    "aria-label": sampleText("Preview controls"),
    children: <OpacityControl />,
  },
  argTypes: {
    anchorRef: { control: false },
    children: { control: false },
    onOpenChange: { control: false },
  },
  render: (args) => <PopoverExample {...args} />,
} satisfies Meta<typeof AnchoredPopover>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const ViewportEdge: Story = {
  parameters: { layout: "fullscreen" },
  render: (args) => <PopoverExample {...args} edge />,
};
export const LongContent: Story = {
  args: {
    style: { width: 360 },
    children: (
      <div>
        <h3>
          <SampleText english="Preview controls" />
        </h3>
        {Array.from({ length: 20 }, (_, index) => (
          <p key={index}>
            <SampleText
              english={`Additional setting ${index + 1}: scrollable content stays within the available viewport.`}
            />
          </p>
        ))}
      </div>
    ),
  },
};
