import type { ComponentPropsWithRef } from "react";
import { renderMessage } from "./message-text.js";

/**
 * Props for {@link StatusMessage}. Other props are passed to the `p`.
 *
 * A string `children` is a translated message: each name, path or color its catalog message wraps
 * in `<name>` tags is shown in a `translate="no"` span.
 */
export interface StatusMessageProps extends ComponentPropsWithRef<"p"> {
  /**
   * The kind of message, which sets its style. Defaults to `neutral`. An `error` message is
   * announced assertively and gets the `alert` role unless `role` is set.
   */
  tone?: "neutral" | "progress" | "success" | "error";
}

/** Shows a status message that screen readers announce when it changes. */
export function StatusMessage({
  tone = "neutral",
  role = tone === "error" ? "alert" : undefined,
  className = "",
  children,
  ...props
}: StatusMessageProps) {
  return (
    <p
      aria-live={tone === "error" ? "assertive" : "polite"}
      {...props}
      role={role}
      data-tone={tone}
      className={`wm-status-message ${className}`}
    >
      {typeof children === "string" ? renderMessage(children) : children}
    </p>
  );
}
