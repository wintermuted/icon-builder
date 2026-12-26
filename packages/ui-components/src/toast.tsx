import { useEffect, useState } from "react";
import type { HTMLAttributes } from "react";
import { Toast as SharedToast } from "@wintermuted/ui-react";
import { useTranslation } from "react-i18next";
import { renderMessage } from "./message-text.js";

/** Props for {@link Toast}. Other props are passed to the `div`. */
export interface ToastProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * The translated message to show. The toast is hidden when it is empty. Each name, path or color
   * its catalog message wraps in `<name>` tags is shown in a `translate="no"` span.
   */
  message: string;
  /** How long the toast stays before `onDismiss` is called, in milliseconds. Defaults to `2400`. */
  duration?: number;
  /** A value that restarts the dismiss timer when it changes, such as for a repeated message. */
  resetKey?: string | number;
  /**
   * Called when the toast's time runs out or the user dismisses it. When left out, the toast
   * stays until it is cleared or the user dismisses it.
   */
  onDismiss?(): void;
}

/** Shows a short announced status message that the user or a timer dismisses. */
export function Toast({
  message,
  duration = 2400,
  resetKey,
  onDismiss,
  className = "app-toast",
  ...props
}: ToastProps) {
  const { t } = useTranslation();
  const [notice, setNotice] = useState({ message, resetKey, dismissed: false });
  if (notice.message !== message || notice.resetKey !== resetKey) {
    setNotice({ message, resetKey, dismissed: false });
  }
  const open = Boolean(message) && !notice.dismissed;
  useEffect(() => {
    if (!open || !onDismiss) return;
    const timeout = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timeout);
  }, [message, duration, resetKey, onDismiss, open]);
  return (
    <div {...props} className={`wm-timed-toast ${className}`} aria-atomic="true" hidden={!open}>
      <SharedToast
        open={open}
        message={renderMessage(message)}
        tone="info"
        dismissLabel={t("components.toast.dismiss")}
        onDismiss={() => {
          setNotice({ message, resetKey, dismissed: true });
          onDismiss?.();
        }}
      />
    </div>
  );
}
