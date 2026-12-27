import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FormField, type FormFieldProps } from "@wm-asset-workflows/ui-components";
import { catalogText, sampleText, useStoryText } from "./story-text";

function ValidatedField(args: FormFieldProps) {
  const [value, setValue] = useState("");
  const { sample } = useStoryText();
  const error = value
    ? value.trim().length < 3
      ? sample("Use at least three characters.")
      : undefined
    : args.error;
  return (
    <FormField {...args} error={error}>
      <input
        className="wm-input"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
        }}
      />
    </FormField>
  );
}

const meta = {
  id: "shared-formfield",
  title: "Shared/Controls/FormField",
  component: FormField,
  parameters: {
    docs: {
      description: {
        component:
          "Product adapter over the published FieldGroup: required markers, inline layout, explicit description IDs and alert semantics. The central component owns label/control associations and simultaneous hint/error descriptions.",
      },
    },
  },
  args: {
    label: catalogText("project.header.nameLabel"),
    required: true,
    hint: sampleText("Choose a short, recognizable name."),
    children: <input className="wm-input" defaultValue="Geometric marks" />,
  },
  argTypes: { label: { control: "text" }, hint: { control: "text" }, children: { control: false } },
} satisfies Meta<typeof FormField>;
export default meta;
type Story = StoryObj<typeof meta>;
export const WithHint: Story = {};
export const WithError: Story = {
  args: {
    hintId: "project-hint",
    errorId: "project-error",
    error: sampleText("Use at least three characters."),
  },
  render: (args) => <ValidatedField {...args} />,
};
export const Inline: Story = {
  args: {
    label: catalogText("asset.preview.gridSpacing"),
    inline: true,
    required: false,
    hint: undefined,
    children: (
      <input
        type="number"
        dir="ltr"
        className="wm-input"
        defaultValue={8}
        min={1}
        style={{ width: 80 }}
      />
    ),
  },
};
