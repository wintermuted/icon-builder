import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  SelectableListItem,
  type SelectableListItemProps,
} from "@wm-asset-workflows/ui-components";
import { useStoryText } from "./story-text";

// Each shape's catalog key, and the SVG element it adds, which translators leave as it is.
const shapes = [
  { name: "Rectangle", messageKey: "editor.actions.shapes.rect", element: "rect" },
  { name: "Circle", messageKey: "editor.actions.shapes.circle", element: "circle" },
];

function SelectionExample(args: SelectableListItemProps) {
  const [selected, setSelected] = useState("Rectangle");
  const [active, setActive] = useState<string | null>(null);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const { t, sample } = useStoryText();
  return (
    <ul
      aria-label={sample("Shapes")}
      style={{
        display: "grid",
        gap: "0.35rem",
        listStyle: "none",
        padding: 0,
        width: 320,
        maxWidth: "100%",
      }}
    >
      {shapes.map(({ name: shape, messageKey, element }) => (
        <SelectableListItem
          {...args}
          key={shape}
          selected={args.selected || selected === shape}
          active={active === shape}
          marked={marked.has(shape)}
          onMouseEnter={() => setActive(shape)}
          onMouseLeave={() => setActive(null)}
        >
          <input
            type="checkbox"
            aria-label={sample("Mark {{shape}}", { shape: t(messageKey) })}
            checked={marked.has(shape)}
            onChange={(event) => {
              const checked = event.target.checked;
              setMarked((current) => {
                const next = new Set(current);
                if (checked) next.add(shape);
                else next.delete(shape);
                return next;
              });
            }}
          />
          <button
            className="btn btn-sm btn-ghost"
            aria-pressed={selected === shape}
            onClick={() => setSelected(shape)}
          >
            {t(messageKey)}
          </button>
          <code translate="no" dir="ltr">
            {element}
          </code>
        </SelectableListItem>
      ))}
    </ul>
  );
}
const meta = {
  id: "shared-selectablelistitem",
  title: "Shared/Display/SelectableListItem",
  component: SelectableListItem,
  render: (args) => <SelectionExample {...args} />,
} satisfies Meta<typeof SelectableListItem>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Interactive: Story = {};
export const Selected: Story = { args: { selected: true } };
export const DragTarget: Story = { args: { draggable: true, dropTarget: true } };
