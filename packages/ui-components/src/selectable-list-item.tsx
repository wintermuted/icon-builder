import type { ComponentPropsWithRef } from "react";

/** Props for {@link SelectableListItem}. Other props are passed to the `li`. */
export interface SelectableListItemProps extends ComponentPropsWithRef<"li"> {
  /** Whether the item is the active one, such as the item being edited. Defaults to `false`. */
  active?: boolean;
  /** Whether the item is selected. Defaults to `false`. */
  selected?: boolean;
  /** Whether the item is part of a multiple selection. Defaults to `false`. */
  marked?: boolean;
  /** Whether the item is being dragged. Defaults to `false`. */
  dragging?: boolean;
  /** Whether a dragged item is over this item. Defaults to `false`. */
  dropTarget?: boolean;
}

/** Shows a list item styled for its selection and drag-and-drop states. */
export function SelectableListItem({
  active = false,
  selected = false,
  marked = false,
  dragging = false,
  dropTarget = false,
  className = "",
  ...props
}: SelectableListItemProps) {
  const states = [
    active && "is-active",
    selected && "is-selected",
    marked && "is-multi-selected",
    dragging && "is-dragging",
    dropTarget && "is-drag-over",
  ]
    .filter(Boolean)
    .join(" ");
  return <li {...props} className={`wm-selectable-list-item ${states} ${className}`} />;
}
