import { useEffect } from "react";
import type { ReactNode, RefObject } from "react";
import { Dialog as SharedDialog } from "@wintermuted/ui-react";
import { useTranslation } from "react-i18next";
import { IconActionButton } from "./icon-action-button.js";

/** Props for {@link Dialog}. */
export interface DialogProps {
  /** The id of the dialog element. */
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
  const { t } = useTranslation();
  useEffect(() => {
    initialFocus?.current?.focus();
  }, [initialFocus]);
  return (
    <div className="np-backdrop">
      <SharedDialog
        open
        id={id}
        title={title}
        titleId={titleId}
        onClose={onClose}
        closeAction={
          <IconActionButton
            className="np-close"
            icon="X"
            label={t("components.dialog.close")}
            onClick={onClose}
          />
        }
        className="np-modal wm-card card"
        aria-modal="true"
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            onClose();
        }}
      >
        {children}
      </SharedDialog>
    </div>
  );
}
