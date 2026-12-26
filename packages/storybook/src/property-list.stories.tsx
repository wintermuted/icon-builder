import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  NumberStepper,
  PropertyList,
  type NumberStepperProps,
} from "@wm-asset-workflows/ui-components";
import { catalogText, sampleText, useStoryText } from "./story-text";

/** Shows a number stepper labeled with the catalog message for `messageKey`. */
function Stepper({
  messageKey,
  ...props
}: Omit<NumberStepperProps, "label"> & {
  /** The catalog key of the stepper's label. */
  messageKey: string;
}) {
  const { t } = useStoryText();
  return <NumberStepper {...props} label={t(messageKey)} />;
}

const meta = {
  id: "shared-propertylist",
  title: "Shared/Display/PropertyList",
  component: PropertyList,
  args: {
    items: [
      {
        label: catalogText("editor.diagnostics.elements"),
        value: catalogText("editor.diagnostics.elementCount", { count: 3 }),
      },
      {
        label: catalogText("asset.analysis.viewBox"),
        value: (
          <code translate="no" dir="ltr">
            0 0 240 240
          </code>
        ),
      },
      {
        label: catalogText("editor.accessibility.description"),
        value: sampleText("An editable geometric mark."),
      },
    ],
  },
  argTypes: { items: { control: false } },
} satisfies Meta<typeof PropertyList>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ReadOnly: Story = {};
export const Editable: Story = {
  args: {
    items: [
      {
        label: catalogText("editor.sourceSize.width"),
        value: <Stepper messageKey="editor.sourceSize.width" defaultValue={50} min={1} />,
      },
      {
        label: catalogText("editor.element.opacityLabel"),
        value: (
          <Stepper
            messageKey="editor.element.opacityLabel"
            defaultValue={1}
            min={0}
            max={1}
            step={0.1}
          />
        ),
      },
    ],
  },
};
