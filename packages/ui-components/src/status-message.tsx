import type { ComponentPropsWithRef } from "react";

/** Props for {@link StatusMessage}. Other props are passed to the `p`. */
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
  ...props
}: StatusMessageProps) {
  return (
    <p
      aria-live={tone === "error" ? "assertive" : "polite"}
      {...props}
      role={role}
      data-tone={tone}
      className={`wm-status-message ${className}`}
    />
  );
}
