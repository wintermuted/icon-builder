import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ActionGroup,
  EditableValue,
  FormField,
  type EditableValueProps,
} from "@wm-asset-workflows/ui-components";
import { catalogText, sampleText, useStoryText } from "./story-text";

function Example(args: EditableValueProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(args.value);
  const { t, sample } = useStoryText();
  return (
    <div style={{ width: 320, maxWidth: "100%" }}>
      <EditableValue {...args} value={value} onEdit={() => setEditing(true)} />
      {editing && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setValue(new FormData(event.currentTarget).get("value")?.toString() ?? "");
            setEditing(false);
          }}
        >
          <FormField label={sample("Value")}>
            <input
              ref={(input) => input?.focus()}
              className="wm-input"
              name="value"
              defaultValue={String(value)}
            />
          </FormField>
          <ActionGroup>
            <button className="btn btn-sm" type="button" onClick={() => setEditing(false)}>
              {t("editor.cancel")}
            </button>
            <button className="btn btn-sm" type="submit">
              {t("editor.apply")}
            </button>
          </ActionGroup>
        </form>
      )}
    </div>
  );
}
const meta = {
  id: "shared-editablevalue",
  title: "Shared/Controls/EditableValue",
  component: EditableValue,
  args: {
    label: catalogText("asset.analysis.viewBox"),
    value: "0 0 240 240",
    editLabel: catalogText("asset.analysis.editViewBox"),
    // The value is the user's data, which translators leave as it is and which keeps its own direction.
    valueProps: { translate: "no", dir: "auto" },
  },
  argTypes: {
    onEdit: { control: false },
    valueProps: { control: false },
    editButtonProps: { control: false },
  },
  render: (args) => <Example {...args} />,
} satisfies Meta<typeof EditableValue>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const LongValue: Story = {
  args: {
    label: sampleText("Title"),
    value: "A geometric mark with a deliberately long accessible title",
    editLabel: sampleText("Edit title"),
  },
};
