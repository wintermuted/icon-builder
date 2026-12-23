import { useState } from "react";
import { useArgs } from "storybook/preview-api";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SplitButton, type SplitButtonProps } from "@wm-asset-workflows/ui-components";
import { catalogText, sampleText, useStoryText } from "./story-text";

/** Shows the last shape added, by its SVG element name, or a hint before the first. */
function LastAction({
  value,
}: {
  /** The SVG element name of the last shape added, or `null` before the first. */
  value: string | null;
}) {
  const { sample } = useStoryText();
  return (
    <p>
      <output>
        {value
          ? sample("Added {{shape}}", { shape: value })
          : sample("Choose a shape, then add it.")}
      </output>
    </p>
  );
}

function SplitExample(args: SplitButtonProps) {
  const [lastAction, setLastAction] = useState<string | null>(null);
  return (
    <div>
      <SplitButton {...args} onAction={(value) => setLastAction(value)} />
      <LastAction value={lastAction} />
    </div>
  );
}

function ChangingOptionsExample(args: SplitButtonProps) {
  const [options, setOptions] = useState(args.options);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const { sample } = useStoryText();
  return (
    <div>
      <SplitButton {...args} options={options} onAction={setLastAction} />
      <button
        className="btn btn-sm"
        type="button"
        onClick={() =>
          setOptions((current) => current.filter((option) => option.value !== "circle"))
        }
      >
        {sample("Remove Circle")}
      </button>
      <button className="btn btn-sm" type="button" onClick={() => setOptions([])}>
        {sample("Clear options")}
      </button>
      <button className="btn btn-sm" type="button" onClick={() => setOptions(args.options)}>
        {sample("Restore options")}
      </button>
      <LastAction value={lastAction} />
    </div>
  );
}
const meta = {
  id: "shared-splitbutton",
  title: "Shared/Controls/SplitButton",
  component: SplitButton,
  args: {
    actionLabel: catalogText("editor.actions.addElement"),
    menuLabel: sampleText("Choose shape"),
    value: "rect",
    options: [
      { value: "rect", label: catalogText("editor.actions.shapes.rect"), icon: "Square" },
      { value: "circle", label: catalogText("editor.actions.shapes.circle"), icon: "Circle" },
      { value: "path", label: catalogText("editor.actions.shapes.path"), icon: "PenLine" },
    ],
  },
  argTypes: {
    options: { control: false },
    onAction: { control: false },
    onValueChange: { control: false },
    buttonProps: { control: false },
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();
    return <SplitExample {...args} onValueChange={(value) => updateArgs({ value })} />;
  },
} satisfies Meta<typeof SplitButton>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const Empty: Story = { args: { options: [], value: undefined } };
export const ChangingOptions: Story = {
  args: { value: undefined, defaultValue: "rect" },
  render: (args) => <ChangingOptionsExample {...args} />,
};
