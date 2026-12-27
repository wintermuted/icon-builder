import { createElement } from "react";
import { NumberStepper } from "@wm-asset-workflows/ui-components";
import type { EditorPresentation } from "./presentation.js";

/**
 * Creates a number input with step buttons for an element attribute.
 *
 * The initial value is left empty when `value` is empty or not a number. Clicks inside the field
 * don't reach the surrounding row.
 *
 * @returns The `field` wrapper to insert into the page.
 */
export function createSteppedNumberField({
  value,
  step,
  ariaLabel,
  onChange,
  presentation,
  onMount,
}: {
  value: string;
  step: string;
  ariaLabel: string;
  onChange(value: number): void;
  presentation: EditorPresentation;
  onMount?(input: HTMLInputElement): void;
}) {
  const field = document.createElement("span");
  field.style.display = "contents";
  const initial = Number(value);
  presentation.mount(
    field,
    createElement(NumberStepper, {
      label: ariaLabel,
      defaultValue: value !== "" && Number.isFinite(initial) ? initial : undefined,
      step: Number(step),
      className: "asset-layer-attr-field",
      inputProps: { className: "asset-layer-attr-input" },
      stopPropagation: true,
      onValueChange: onChange,
    }),
  );
  presentation.afterMount(() => {
    const input = field.querySelector("input");
    if (!input) throw new Error("NumberStepper did not mount its input.");
    onMount?.(input);
  });
  return { field };
}

/**
 * Returns a rotation as the element editor's rotation field shows it: in degrees, between -360 and
 * 360, rounded to two decimal places.
 *
 * @param rotation - The rotation in degrees, as stored in an element's edits. Defaults to `0`.
 */
export function rotationFieldValue(rotation = 0) {
  return Math.round((rotation % 360) * 100) / 100 || 0;
}

/**
 * Creates a multi-line text field for geometry attributes such as `d` or `points`.
 *
 * The field reads left to right in every language, because its value is SVG code. `onChange`
 * receives the trimmed text on each input and is not called while the field is empty. Clicks and
 * key presses don't reach the surrounding row.
 *
 * @returns The `field` wrapper and its `input` textarea, so callers can update the value later.
 */
export function createGeometryField({ value, ariaLabel, onChange }) {
  const field = document.createElement("span");
  field.className = "asset-layer-attr-field asset-layer-attr-field--geometry";
  const input = document.createElement("textarea");
  input.className = "asset-layer-attr-input asset-layer-attr-input--geometry";
  input.rows = 3;
  input.spellcheck = false;
  input.dir = "ltr";
  input.value = value;
  input.setAttribute("aria-label", ariaLabel);
  input.addEventListener("click", (event) => event.stopPropagation());
  input.addEventListener("keydown", (event) => event.stopPropagation());
  input.addEventListener("input", () => {
    const next = input.value.trim();
    if (next) onChange(next);
  });
  field.appendChild(input);
  return { field, input };
}
