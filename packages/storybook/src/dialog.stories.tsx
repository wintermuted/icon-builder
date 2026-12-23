import { useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Dialog, type DialogProps } from "@wm-asset-workflows/ui-components";
import { sampleText, useStoryText } from "./story-text";

function DialogExample(args: DialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { t, sample } = useStoryText();
  return (
    <>
      <button className="btn btn-sm" type="button" onClick={() => setOpen(true)}>
        {sample("Open dialog")}
      </button>
      {open && (
        <Dialog {...args} initialFocus={input} onClose={() => setOpen(false)}>
          <label>
            {sample("Name")}
            <input
              ref={input}
              className="wm-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <button className="btn btn-sm" type="button" onClick={() => setOpen(false)}>
            {t("newProject.done")}
          </button>
        </Dialog>
      )}
    </>
  );
}

const meta = {
  id: "shared-dialog",
  title: "Shared/Overlays/Dialog",
  component: Dialog,
  parameters: {
    docs: {
      description: {
        component:
          "Product adapter over the published Dialog: conditional mounting, caller-owned initial focus, X close action, backdrop dismissal and Icon Builder sizing. The central component owns native modality, keyboard trapping and focus restoration.",
      },
    },
  },
  args: { title: sampleText("New item"), children: null, onClose: () => {} },
  render: (args) => <DialogExample {...args} />,
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Interactive: Story = {};
