import type { ComponentPropsWithRef, ReactNode } from "react";
import { IconActionButton } from "./icon-action-button.js";

/** Props for {@link EditableValue}. Other props are passed to the wrapping `div`. */
export interface EditableValueProps extends ComponentPropsWithRef<"div"> {
  /** The label shown before the value. */
  label: ReactNode;
  /** The value, shown in a `code` element. */
  value: ReactNode;
  /** The accessible name and tooltip of the edit button. */
  editLabel: string;
  /** Called when the user clicks the edit button. */
  onEdit?(): void;
  /** Extra props for the `code` element that shows the value. */
  valueProps?: ComponentPropsWithRef<"code">;
  /** Extra props for the edit button. */
  editButtonProps?: Omit<ComponentPropsWithRef<"button">, "children" | "onClick" | "aria-label">;
}

/** Shows a labeled value with a pencil button for editing it. */
export function EditableValue({
  label,
  value,
  editLabel,
  onEdit,
  valueProps,
  editButtonProps,
  className = "",
  ...props
}: EditableValueProps) {
  return (
    <div {...props} className={`wm-editable-value ${className}`}>
      <span>{label}</span>
      <code {...valueProps}>{value}</code>
      <IconActionButton {...editButtonProps} icon="Pencil" label={editLabel} onClick={onEdit} />
    </div>
  );
}
