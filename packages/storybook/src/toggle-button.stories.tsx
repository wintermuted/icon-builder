import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { ToggleButton, type ToggleButtonProps } from "@wm-asset-workflows/ui-components";
import { catalogText } from "./story-text";

const meta = {
  id: "shared-togglebutton",
  title: "Shared/Controls/ToggleButton",
  component: ToggleButton,
  parameters: {
    docs: {
      description: {
        component:
          "Icon Builder's independent grid toggle adapter around the central Button, not a mutually exclusive ToggleGroup. It preserves aria-pressed, cancelled clicks, and native controller hooks.",
      },
    },
  },
  args: { pressed: false, children: catalogText("asset.preview.showGrid"), icon: "Grid2x2" },
  render: function Render(args) {
    const [{ pressed }, updateArgs] = useArgs<ToggleButtonProps>();
    return (
      <ToggleButton
        {...args}
        pressed={pressed}
        onPressedChange={(pressed) => updateArgs({ pressed })}
      />
    );
  },
  argTypes: { icon: { control: false }, onPressedChange: { control: false } },
} satisfies Meta<typeof ToggleButton>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Interactive: Story = {};
export const Disabled: Story = { args: { disabled: true, pressed: true } };
