import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileDropzone, type FileDropzoneProps } from "@wm-asset-workflows/ui-components";
import { catalogText, useStoryText } from "./story-text";

function DropzoneExample(args: FileDropzoneProps) {
  const [names, setNames] = useState<string[]>([]);
  const [selection, setSelection] = useState(0);
  const { sample } = useStoryText();
  return (
    <div style={{ maxWidth: 420 }}>
      <FileDropzone
        {...args}
        onFilesSelected={(files) => {
          setNames(files.map((file) => file.name));
          setSelection((selection) => selection + 1);
        }}
      />
      <p>
        <output>
          {names.length
            ? sample("Selection {{selection}}: {{names}}", { selection, names: names.join(", ") })
            : sample("No files selected.")}
        </output>
      </p>
    </div>
  );
}

const meta = {
  id: "shared-filedropzone",
  title: "Shared/Controls/FileDropzone",
  component: FileDropzone,
  args: {
    accept: "image/png,image/jpeg,image/webp,image/gif",
    multiple: true,
    label: catalogText("sources.dropLabel"),
    hint: catalogText("sources.dropHint"),
    onFilesSelected: () => {},
  },
  render: (args) => <DropzoneExample {...args} />,
} satisfies Meta<typeof FileDropzone>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Images: Story = {};
export const Disabled: Story = { args: { disabled: true } };
