import { cloneElement, useId } from "react";
import type { AriaAttributes, ComponentPropsWithRef, ReactElement, ReactNode } from "react";
import { StatusMessage } from "./status-message.js";

/** The props {@link FormField} reads from and sets on its form control. */
type ControlProps = Pick<AriaAttributes, "aria-describedby" | "aria-invalid"> & {
  /** The control's id, used when the field has no `controlId`. */
  id?: string;
  /** Whether the control is required. */
  required?: boolean;
};

/** Props for {@link FormField}. Other props are passed to the wrapping `div`. */
export interface FormFieldProps extends Omit<ComponentPropsWithRef<"div">, "children"> {
  /** The id given to the control. Defaults to the control's own `id`, or a generated id. */
  controlId?: string;
  /** The label shown for the control. */
  label: ReactNode;
  /** Whether the field is required. Also `true` when the control has `required` set. */
  required?: boolean;
  /** Whether the label and control share a row. Defaults to `false`. */
  inline?: boolean;
  /** Help text shown under the control and linked with `aria-describedby`. */
  hint?: ReactNode;
  /** The id of the hint element. Defaults to `<control id>-hint`. */
  hintId?: string;
  /** The error message shown under the control. When set, the control is marked invalid. */
  error?: string;
  /** The form control, such as an `input`. Its id and ARIA attributes are set by the field. */
  children: ReactElement<ControlProps>;
}

/** Shows a form control with its label, an optional hint and an optional error message. */
export function FormField({
  controlId,
  label,
  required = false,
  inline = false,
  hint,
  hintId,
  error,
  children,
  className = "",
  ...props
}: FormFieldProps) {
  const generatedId = useId();
  const id = controlId ?? children.props.id ?? generatedId;
  const isRequired = required || children.props.required;
  const helpId = hintId ?? `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [children.props["aria-describedby"], hint ? helpId : "", error ? errorId : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div
      {...props}
      className={`wm-form-field${inline ? " wm-form-field--inline" : ""} ${className}`}
    >
      <label htmlFor={id}>
        {label}
        {isRequired && <span aria-hidden="true"> *</span>}
      </label>
      {cloneElement(children, {
        id,
        required: isRequired,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : children.props["aria-invalid"],
      })}
      {hint && (
        <p id={helpId} className="wm-form-field-hint">
          {hint}
        </p>
      )}
      {error && (
        <StatusMessage id={errorId} tone="error">
          {error}
        </StatusMessage>
      )}
    </div>
  );
}
