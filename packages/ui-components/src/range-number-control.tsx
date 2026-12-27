import { useImperativeHandle, useRef } from "react";
import type { ComponentPropsWithRef } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icon.js";
import { stepNumber } from "./number-step.js";

/** Extra props {@link RangeNumberControl} accepts for its number input and slider. */
type InputProps = Omit<
  ComponentPropsWithRef<"input">,
  "type" | "value" | "defaultValue" | "min" | "max" | "step" | "disabled" | "aria-label"
>;

/** Props for {@link RangeNumberControl}. */
export interface RangeNumberControlProps {
  /** The visible label, also the slider's accessible name. */
  label: string;
  /** The number input's accessible name. Defaults to `label`. */
  inputLabel?: string;
  /**
   * The decrease button's accessible name. Defaults to "Decrease `label`" in the active
   * language.
   */
  decreaseLabel?: string;
  /**
   * The increase button's accessible name. Defaults to "Increase `label`" in the active
   * language.
   */
  increaseLabel?: string;
  /** The value, for a controlled control. Leave out to let the inputs keep their own value. */
  value?: number;
  /** The starting value of an uncontrolled control. Defaults to `min`. */
  defaultValue?: number;
  /** The lowest allowed value, inclusive. Must be finite. Defaults to `0`. */
  min?: number;
  /** The highest allowed value, inclusive. Must be finite and above `min`. Defaults to `100`. */
  max?: number;
  /** The amount each button press changes the value by. Must be positive. Defaults to `1`. */
  step?: number;
  /** Whether the control is disabled. Defaults to `false`. */
  disabled?: boolean;
  /** Whether clicks and key presses stop propagating to parent elements. Defaults to `false`. */
  stopPropagation?: boolean;
  /** Extra class names for the wrapping element. */
  className?: string;
  /** Extra props for the number input. Its `onChange` runs before the control's own. */
  inputProps?: InputProps;
  /** Extra props for the slider. Its `onChange` runs before the control's own. */
  sliderProps?: InputProps;
  /** Called when the value changes, with the new value. Not called for out-of-range values. */
  onValueChange?(value: number): void;
}

/**
 * Lets the user pick a number in a range with a slider, a number input and step buttons.
 *
 * The number input reads left to right in every language, so a minus sign stays in front of the
 * number. Throws a `RangeError` when `min` or `max` is not finite, `min` is not below `max`, or `step`
 * is not positive and finite.
 */
export function RangeNumberControl({
  label,
  inputLabel = label,
  decreaseLabel,
  increaseLabel,
  value,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  stopPropagation = false,
  className = "",
  inputProps = {},
  sliderProps = {},
  onValueChange,
}: RangeNumberControlProps) {
  if (
    !Number.isFinite(step) ||
    step <= 0 ||
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min >= max
  )
    throw new RangeError(
      "RangeNumberControl requires finite ascending bounds and a positive finite step.",
    );
  const { t } = useTranslation();
  const decreaseName = decreaseLabel ?? t("components.stepper.decrease", { label });
  const increaseName = increaseLabel ?? t("components.stepper.increase", { label });
  const number = useRef<HTMLInputElement | null>(null);
  const slider = useRef<HTMLInputElement | null>(null);
  const {
    ref: numberRef,
    onChange: numberChange,
    className: numberClass = "",
    ...numberProps
  } = inputProps;
  const {
    ref: sliderRef,
    onChange: sliderChange,
    className: sliderClass = "",
    ...rangeProps
  } = sliderProps;
  useImperativeHandle(numberRef, () => {
    const element = number.current;
    if (!element) throw new Error("RangeNumberControl number input did not mount.");
    return element;
  }, []);
  useImperativeHandle(sliderRef, () => {
    const element = slider.current;
    if (!element) throw new Error("RangeNumberControl slider did not mount.");
    return element;
  }, []);
  const readOnly = numberProps.readOnly || rangeProps.readOnly;
  const update = (next: number) => {
    if (disabled || readOnly || !Number.isFinite(next) || next < min || next > max) return;
    if (value === undefined) {
      if (number.current) number.current.value = String(next);
      if (slider.current) slider.current.value = String(next);
    }
    onValueChange?.(next);
  };
  const move = (direction: number) => {
    if (!number.current) return;
    const current = number.current.valueAsNumber;
    const next = stepNumber(current, direction, step, min, max);
    if (next !== current) update(next);
  };
  const shared = {
    min,
    max,
    step,
    disabled,
    value,
    defaultValue: value === undefined ? (defaultValue ?? min) : undefined,
  };
  return (
    // Only catches events bubbling from the controls inside, so it has no role of its own.
    <span
      role="presentation"
      className={`wm-range-number-control ${className}`}
      onClick={stopPropagation ? (event) => event.stopPropagation() : undefined}
      onKeyDown={stopPropagation ? (event) => event.stopPropagation() : undefined}
    >
      <span>{label}</span>
      {/* Kept on one line, so when the row doesn't fit, the label wraps rather than a button. */}
      <span className="wm-range-number-inputs">
        <button
          type="button"
          aria-label={decreaseName}
          disabled={disabled || readOnly}
          onClick={() => move(-1)}
        >
          <Icon name="Minus" />
        </button>
        <input
          {...rangeProps}
          {...shared}
          ref={slider}
          type="range"
          aria-label={label}
          className={`wm-range-number-slider ${sliderClass}`}
          disabled={disabled || readOnly}
          onChange={(event) => {
            sliderChange?.(event);
            if (!event.defaultPrevented) update(event.currentTarget.valueAsNumber);
          }}
        />
        <input
          {...numberProps}
          {...shared}
          ref={number}
          type="number"
          dir="ltr"
          aria-label={inputLabel}
          className={`wm-range-number-input ${numberClass}`}
          onChange={(event) => {
            numberChange?.(event);
            if (!event.defaultPrevented) update(event.currentTarget.valueAsNumber);
          }}
        />
        <button
          type="button"
          aria-label={increaseName}
          disabled={disabled || readOnly}
          onClick={() => move(1)}
        >
          <Icon name="Plus" />
        </button>
      </span>
    </span>
  );
}
