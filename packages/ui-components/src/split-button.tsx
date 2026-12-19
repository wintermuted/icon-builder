import { useEffect, useId, useRef, useState } from "react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { Icon } from "./icon.js";
import type { IconName } from "./icon.js";

/** An option in a {@link SplitButton} menu. */
export interface SplitButtonOption {
  /** The option's unique value, passed to the callbacks. */
  value: string;
  /** The text shown in the menu. */
  label: string;
  /** The icon shown in the menu and on the action button when selected. */
  icon?: IconName;
  /** Whether the option can't be picked or run. Defaults to `false`. */
  disabled?: boolean;
}
/** Props for {@link SplitButton}. Other props are passed to the wrapping `div`. */
export interface SplitButtonProps extends Omit<
  ComponentPropsWithRef<"div">,
  "defaultValue" | "onChange"
> {
  /** The options in the menu, in order. */
  options: readonly SplitButtonOption[];
  /** The content of the action button, shown after the selected option's icon. */
  actionLabel: ReactNode;
  /** The accessible name of the menu toggle. */
  menuLabel: string;
  /** The selected option's value, for a controlled button. Must match an option. */
  value?: string;
  /** The option selected first in an uncontrolled button. Defaults to the first option. */
  defaultValue?: string;
  /** Whether the action button and menu are disabled. Defaults to `false`. */
  disabled?: boolean;
  /** Extra props for the action button. */
  buttonProps?: Omit<ComponentPropsWithRef<"button">, "children" | "onClick" | "disabled" | "type">;
  /** Extra class names for the menu's `details` element. */
  menuClassName?: string;
  /** Extra class names for the element that holds the options. */
  optionsClassName?: string;
  /** Extra class names for each option button. */
  optionClassName?: string;
  /** Called when the user picks an option from the menu, with its value. */
  onValueChange?(value: string): void;
  /** Called when the user clicks the action button, with the selected option's value. */
  onAction?(value: string): void;
}

/**
 * Shows a button that runs the selected option, next to a menu for picking the option.
 *
 * Throws a `RangeError` when `value` doesn't match any option.
 */
export function SplitButton({
  options,
  actionLabel,
  menuLabel,
  value,
  defaultValue,
  disabled = false,
  buttonProps,
  menuClassName = "",
  optionsClassName = "",
  optionClassName = "",
  onValueChange,
  onAction,
  className = "",
  ...props
}: SplitButtonProps) {
  const [selection, setSelection] = useState(defaultValue ?? options[0]?.value);
  const [expanded, setExpanded] = useState(false);
  const menu = useRef<HTMLDetailsElement | null>(null);
  const summary = useRef<HTMLElement | null>(null);
  const id = useId();
  const option =
    options.find((entry) => entry.value === (value ?? selection)) ??
    (value === undefined ? options[0] : undefined);
  if (value !== undefined && !option) throw new RangeError(`Unknown SplitButton option: ${value}`);
  const key = option?.value;
  if (value === undefined && selection !== key) setSelection(key);
  const menuDisabled = disabled || !options.some((entry) => !entry.disabled);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.parentElement?.contains(event.target))
        if (menu.current) menu.current.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  useEffect(() => {
    if (menuDisabled && menu.current) menu.current.open = false;
  }, [menuDisabled]);
  return (
    <div {...props} className={`wm-split-button ${className}`}>
      <button
        {...buttonProps}
        type="button"
        data-value={option?.value}
        disabled={disabled || !option || option.disabled}
        onClick={() => {
          if (option) onAction?.(option.value);
        }}
      >
        {option?.icon && <Icon name={option.icon} />}
        {actionLabel}
      </button>
      <details
        ref={menu}
        className={`wm-split-button-menu ${menuClassName}`}
        onToggle={(event) => setExpanded(event.currentTarget.open)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            if (menu.current) menu.current.open = false;
            summary.current?.focus();
          }
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              ".wm-split-button-option:not(:disabled)",
            ),
          );
          const active = document.activeElement;
          const index = active instanceof HTMLButtonElement ? buttons.indexOf(active) : -1;
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? buttons.length - 1
                : event.key === "ArrowDown"
                  ? (index + 1) % buttons.length
                  : event.key === "ArrowUp"
                    ? index < 0
                      ? buttons.length - 1
                      : (index - 1 + buttons.length) % buttons.length
                    : -1;
          if (next >= 0 && !menuDisabled) {
            event.preventDefault();
            if (menu.current) menu.current.open = true;
            buttons[next]?.focus();
          }
        }}
      >
        <summary
          ref={summary}
          aria-label={menuLabel}
          aria-controls={id}
          aria-expanded={expanded}
          aria-disabled={menuDisabled}
          tabIndex={menuDisabled ? -1 : undefined}
          onClick={(event) => {
            if (menuDisabled) event.preventDefault();
          }}
        >
          <Icon name="ChevronDown" />
        </summary>
        <div id={id} className={`wm-split-button-options ${optionsClassName}`}>
          {options.map((entry) => (
            <button
              key={entry.value}
              type="button"
              disabled={entry.disabled || disabled}
              data-value={entry.value}
              aria-pressed={entry.value === key}
              className={`wm-split-button-option ${optionClassName}`}
              onClick={() => {
                if (value === undefined) setSelection(entry.value);
                onValueChange?.(entry.value);
                if (menu.current) menu.current.open = false;
                summary.current?.focus();
              }}
            >
              {entry.icon && <Icon name={entry.icon} />}
              {entry.label}
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
