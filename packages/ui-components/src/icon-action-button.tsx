import type { ComponentPropsWithRef } from "react";
import { Button } from "@wintermuted/ui-react";
import { Icon, type IconName } from "./icon.js";

/** Props for {@link IconActionButton}. Other props are passed to the `button`. */
export interface IconActionButtonProps extends Omit<
  ComponentPropsWithRef<"button">,
  "children" | "aria-label"
> {
  /** The icon shown in the button. */
  icon: IconName;
  /** The button's accessible name, also its tooltip unless `title` is set. */
  label: string;
}

/** Shows a button with only an icon, labeled for screen readers and with a tooltip. */
export function IconActionButton({
  icon,
  label,
  title = label,
  type = "button",
  className = "wm-icon-action",
  ...props
}: IconActionButtonProps) {
  return (
    <Button
      {...props}
      variant="ghost"
      type={type}
      className={`wm-icon-action-button ${className}`}
      aria-label={label}
      title={title}
    >
      <Icon name={icon} />
    </Button>
  );
}
