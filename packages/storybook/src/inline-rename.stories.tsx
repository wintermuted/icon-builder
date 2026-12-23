import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { InlineRename, type InlineRenameProps } from "@wm-asset-workflows/ui-components";
import { catalogText, sampleText, useStoryText } from "./story-text";

function RenameExample(args: InlineRenameProps) {
  const [open, setOpen] = useState(args.open);
  const [value, setValue] = useState(args.value);
  const [status, setStatus] = useState(args.status);
  const { sample } = useStoryText();
  return (
    <div style={{ maxWidth: 540 }}>
      <button className="btn btn-sm" type="button" onClick={() => setOpen(true)}>
        {sample("Rename item")}
      </button>
      <InlineRename
        {...args}
        open={open}
        value={value}
        status={status}
        onValueChange={setValue}
        onSubmit={(event) => {
          event.preventDefault();
          setStatus(sample('Saved "{{name}}".', { name: value }));
        }}
        onCancel={() => {
          setOpen(false);
          setValue(args.value);
          setStatus("");
        }}
      />
    </div>
  );
}

const meta = {
  id: "shared-inlinerename",
  title: "Shared/Controls/InlineRename",
  component: InlineRename,
  args: {
    open: true,
    value: "Reference",
    label: sampleText("Item name"),
    status: "",
    onValueChange: () => {},
    onSubmit: () => {},
    onCancel: () => {},
  },
  render: (args) => <RenameExample {...args} />,
} satisfies Meta<typeof InlineRename>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Editable: Story = {};
export const Busy: Story = {
  args: { busy: true, status: catalogText("organization.dialog.saving") },
};
