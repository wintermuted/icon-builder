import { useEffect, useId, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { IconActionButton } from "./icon-action-button.js";

/** Props for {@link Dialog}. */
export interface DialogProps {
  /** The id of the backdrop element. */
  id?: string;
  /** The dialog's heading, also used as its accessible name. */
  title: ReactNode;
  /** The id of the heading. Defaults to a generated id. */
  titleId?: string;
  /** The dialog's content, shown below the heading. */
  children: ReactNode;
  /** The element to focus when the dialog opens. Defaults to the first focusable element. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Called when the user presses Escape, clicks the backdrop or clicks the close button. */
  onClose(): void;
}

/**
 * Shows a modal dialog over a backdrop, with a heading and a close button.
 *
 * Focus is trapped inside the dialog while it is mounted and returns to the previously
 * focused element when it unmounts.
 */
export function Dialog({ id, title, titleId, children, initialFocus, onClose }: DialogProps) {
  const generatedId = useId();
  const headingId = titleId ?? generatedId;
  const modal = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previousFocus = document.activeElement;
    const focusable = () =>
      Array.from(
        modal.current?.querySelectorAll<HTMLElement>(
          "button, input, select, textarea, a[href], [tabindex]",
        ) ?? [],
      ).filter(
        (element) =>
          element.tabIndex >= 0 &&
          !element.matches(":disabled") &&
          !element.closest("[inert]") &&
          element.getClientRects().length > 0,
      );
    (initialFocus?.current ?? focusable()[0] ?? modal.current)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
      }
      if (event.key !== "Tab") return;
      const targets = focusable();
      const first = targets[0];
      const last = targets.at(-1);
      if (!first) {
        event.preventDefault();
        modal.current?.focus();
      } else if (!modal.current?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [initialFocus]);
  return (
    <div
      id={id}
      ref={modal}
      className="np-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      tabIndex={-1}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="np-modal wm-card card">
        <div className="np-modal-header">
          <h3 id={headingId}>{title}</h3>
          <IconActionButton className="np-close" icon="X" label="Close" onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}
