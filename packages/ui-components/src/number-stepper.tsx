import { useImperativeHandle, useRef } from "react";
import type { ComponentPropsWithRef } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icon.js";
import { stepNumber } from "./number-step.js";

/** Props for {@link NumberStepper}. */
export interface NumberStepperProps {
  /** The input's accessible name, also used in the step buttons' translated names. */
  label: string;
  /** The value, for a controlled stepper. Leave out to let the input keep its own value. */
  value?: number;
  /** The starting value of an uncontrolled stepper. Ignored when `value` is set. */
  defaultValue?: number;
  /** The amount each button press changes the value by. Must be positive. Defaults to `1`. */
  step?: number;
  /** The lowest allowed value, inclusive. Defaults to no limit. */
  min?: number;
  /** The highest allowed value, inclusive. Defaults to no limit. */
  max?: number;
  /** Whether the input and buttons are disabled. Defaults to `false`. */
  disabled?: boolean;
  /** Whether clicks and key presses stop propagating to parent elements. Defaults to `false`. */
  stopPropagation?: boolean;
  /** Extra class names for the wrapping element. */
  className?: string;
  /** Extra props for the number input. Its handlers run before the stepper's own. */
  inputProps?: Omit<
    ComponentPropsWithRef<"input">,
    "type" | "value" | "defaultValue" | "step" | "min" | "max" | "disabled"
  >;
  /**
   * Called when the value changes, with the new value. Not called for typed values that are
   * empty or out of range.
   */
  onValueChange?(value: number): void;
}

/**
 * Lets the user enter a number or change it with increase and decrease buttons.
 *
 * The input reads left to right in every language, so a minus sign stays in front of the number.
 * Throws a `RangeError` when `step` is not positive and finite.
 */
export function NumberStepper({
  label,
  value,
  defaultValue,
  step = 1,
  min,
  max,
  disabled = false,
  stopPropagation = false,
  className = "",
  inputProps = {},
  onValueChange,
}: NumberStepperProps) {
  if (!Number.isFinite(step) || step <= 0)
    throw new RangeError("NumberStepper step must be positive and finite.");
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement | null>(null);
  const {
    ref,
    onChange,
    onClick,
    onKeyDown,
    className: inputClassName = "",
    ...nativeProps
  } = inputProps;
  useImperativeHandle(ref, () => {
    const element = input.current;
    if (!element) throw new Error("NumberStepper input did not mount.");
    return element;
  }, []);
  const move = (direction: number) => {
    if (!input.current || disabled || nativeProps.readOnly) return;
    const current = input.current.valueAsNumber;
    const next = stepNumber(current, direction, step, min, max);
    if (next === current) return;
    if (value === undefined) input.current.value = String(next);
    onValueChange?.(next);
  };
  return (
    <span className={`wm-number-stepper ${className}`}>
      <input
        {...nativeProps}
        ref={input}
        className={`wm-number-stepper-input ${inputClassName}`}
        type="number"
        dir="ltr"
        aria-label={label}
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        step={step}
        min={min}
        max={max}
        disabled={disabled}
        onClick={(event) => {
          if (stopPropagation) event.stopPropagation();
          onClick?.(event);
        }}
        onKeyDown={(event) => {
          if (stopPropagation) event.stopPropagation();
          onKeyDown?.(event);
        }}
        onChange={(event) => {
          onChange?.(event);
          if (
            !event.defaultPrevented &&
            Number.isFinite(event.currentTarget.valueAsNumber) &&
            !event.currentTarget.validity.rangeUnderflow &&
            !event.currentTarget.validity.rangeOverflow
          )
            onValueChange?.(event.currentTarget.valueAsNumber);
        }}
      />
      <span className="wm-number-stepper-actions">
        <button
          type="button"
          aria-label={t("components.stepper.increase", { label })}
          disabled={disabled || nativeProps.readOnly}
          onClick={(event) => {
            if (stopPropagation) event.stopPropagation();
            move(1);
          }}
        >
          <Icon name="ChevronUp" />
        </button>
        <button
          type="button"
          aria-label={t("components.stepper.decrease", { label })}
          disabled={disabled || nativeProps.readOnly}
          onClick={(event) => {
            if (stopPropagation) event.stopPropagation();
            move(-1);
          }}
        >
          <Icon name="ChevronDown" />
        </button>
      </span>
    </span>
  );
}
