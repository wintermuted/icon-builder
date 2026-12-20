import type { ComponentPropsWithRef } from "react";
import { Button } from "@wintermuted/ui-react";
import { Icon, type IconName } from "./icon.js";

/** Props for {@link ToggleButton}. `children` is shown after the icon. */
export interface ToggleButtonProps extends Omit<ComponentPropsWithRef<"button">, "aria-pressed"> {
  /** Whether the button is pressed. */
  pressed: boolean;
  /**
   * Called when the user clicks the button, with the new pressed state. Runs after `onClick`
   * and not if `onClick` calls `preventDefault`.
   */
  onPressedChange?(pressed: boolean): void;
  /** The icon shown before the content. */
  icon?: IconName;
}

/** Shows a button that switches between pressed and not pressed. */
export function ToggleButton({
  pressed,
  onPressedChange,
  icon,
  onClick,
  children,
  type = "button",
  className = "btn btn-sm",
  ...props
}: ToggleButtonProps) {
  return (
    <Button
      {...props}
      variant="ghost"
      type={type}
      className={`wm-toggle-button ${className}`}
      aria-pressed={pressed}
      onClick={
        onPressedChange
          ? (event) => {
              onClick?.(event);
              if (!event.defaultPrevented) onPressedChange(!pressed);
            }
          : onClick
      }
    >
      {icon && <Icon name={icon} />}
      {children}
    </Button>
  );
}
