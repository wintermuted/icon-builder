import type { ComponentPropsWithRef } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icon.js";

/** Props for {@link ReorderControls}. Other props are passed to the wrapping `span`. */
export interface ReorderControlsProps extends ComponentPropsWithRef<"span"> {
  /** The name of the item being moved, used in the buttons' accessible names. */
  label: string;
  /** Whether the move up button is disabled, such as for the first item. Defaults to `false`. */
  upDisabled?: boolean;
  /** Whether the move down button is disabled, such as for the last item. Defaults to `false`. */
  downDisabled?: boolean;
  /** Whether both buttons are disabled. Defaults to `false`. */
  disabled?: boolean;
  /** Whether button clicks stop propagating to parent elements. Defaults to `false`. */
  stopPropagation?: boolean;
  /** Extra class names for both buttons. */
  buttonClassName?: string;
  /** Called when the user clicks the move up button. */
  onMoveUp?(): void;
  /** Called when the user clicks the move down button. */
  onMoveDown?(): void;
}

/** Shows move up and move down buttons for reordering an item in a list. */
export function ReorderControls({
  label,
  upDisabled = false,
  downDisabled = false,
  disabled = false,
  stopPropagation = false,
  onMoveUp,
  onMoveDown,
  buttonClassName = "",
  className = "",
  ...props
}: ReorderControlsProps) {
  const { t } = useTranslation();
  return (
    <span {...props} className={`wm-reorder-controls ${className}`}>
      <button
        type="button"
        className={buttonClassName}
        aria-label={t("components.reorder.up", { label })}
        disabled={disabled || upDisabled}
        onClick={(event) => {
          if (stopPropagation) event.stopPropagation();
          onMoveUp?.();
        }}
      >
        <Icon name="ChevronUp" />
      </button>
      <button
        type="button"
        className={buttonClassName}
        aria-label={t("components.reorder.down", { label })}
        disabled={disabled || downDisabled}
        onClick={(event) => {
          if (stopPropagation) event.stopPropagation();
          onMoveDown?.();
        }}
      >
        <Icon name="ChevronDown" />
      </button>
    </span>
  );
}
