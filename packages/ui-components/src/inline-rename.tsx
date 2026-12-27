import { useEffect, useRef } from "react";
import type {
  ButtonHTMLAttributes,
  FormEventHandler,
  FormHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
} from "react";
import { useTranslation } from "react-i18next";
import { StatusMessage } from "./status-message.js";

/** Props for {@link InlineRename}. Other props are passed to the `form`. */
export interface InlineRenameProps extends Omit<
  FormHTMLAttributes<HTMLFormElement>,
  "children" | "onSubmit" | "onChange"
> {
  /** Whether the form is shown. The input is focused and selected when it opens. */
  open: boolean;
  /** The current text of the input. */
  value: string;
  /** The input's accessible name, unless `inputProps` sets `aria-label`. */
  label: string;
  /** Whether a save is in progress. Disables the Save button. Defaults to `false`. */
  busy?: boolean;
  /** Called when the user edits the input, with the new text. */
  onValueChange(value: string): void;
  /** Called when the user submits the form. */
  onSubmit: FormEventHandler<HTMLFormElement>;
  /** Called when the user clicks the Cancel button. */
  onCancel(): void;
  /** Extra props for the input. */
  inputProps?: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange">;
  /** Extra props for the Cancel button. */
  cancelButtonProps?: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "type">;
  /** A status message shown after the buttons. Hidden when `undefined`. */
  status?: string;
  /** Extra props for the status message. */
  statusProps?: HTMLAttributes<HTMLParagraphElement>;
}

/**
 * Lets the user rename something in place, with a text input and Save and Cancel buttons.
 *
 * The input takes the direction of the name in it, so a left-to-right name reads as written on a
 * right-to-left page. While it's empty it follows the page.
 */
export function InlineRename({
  open,
  value,
  label,
  busy = false,
  onValueChange,
  onSubmit,
  onCancel,
  inputProps,
  cancelButtonProps,
  status,
  statusProps,
  className = "wm-inline-rename",
  ...props
}: InlineRenameProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      input.current?.focus();
      input.current?.select();
    }
  }, [open]);
  return (
    <form {...props} className={className} hidden={!open} onSubmit={onSubmit}>
      <input
        type="text"
        className="wm-input"
        aria-label={label}
        // Chrome draws an empty dir="auto" field left to right, so the empty field follows the page.
        dir={value ? "auto" : undefined}
        {...inputProps}
        ref={input}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
      />
      <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
        {t("components.inlineRename.save")}
      </button>
      <button type="button" className="btn btn-sm" {...cancelButtonProps} onClick={onCancel}>
        {t("components.inlineRename.cancel")}
      </button>
      {status !== undefined && <StatusMessage {...statusProps}>{status}</StatusMessage>}
    </form>
  );
}
