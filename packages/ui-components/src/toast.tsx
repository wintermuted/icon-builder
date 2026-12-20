import { useEffect } from "react";
import type { HTMLAttributes } from "react";

/** Props for {@link Toast}. Other props are passed to the `div`. */
export interface ToastProps extends HTMLAttributes<HTMLDivElement> {
  /** The message to show. The toast is hidden when it is empty. */
  message: string;
  /** How long the toast stays before `onDismiss` is called, in milliseconds. Defaults to `2400`. */
  duration?: number;
  /** A value that restarts the dismiss timer when it changes, such as for a repeated message. */
  resetKey?: string | number;
  /** Called when the toast's time runs out. When left out, the toast stays until cleared. */
  onDismiss?(): void;
}

/** Shows a short status message that screen readers announce and that dismisses itself. */
export function Toast({
  message,
  duration = 2400,
  resetKey,
  onDismiss,
  className = "app-toast",
  ...props
}: ToastProps) {
  useEffect(() => {
    if (!message || !onDismiss) return;
    const timeout = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timeout);
  }, [message, duration, resetKey, onDismiss]);
  return (
    <div
      {...props}
      className={className}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      hidden={!message}
    >
      {message}
    </div>
  );
}
