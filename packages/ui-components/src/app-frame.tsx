import type { ComponentPropsWithRef, ReactNode } from "react";

/** Props for {@link AppFrame}. `children` is shown in the `main` element. */
export interface AppFrameProps extends ComponentPropsWithRef<"div"> {
  /** Content shown above the body, such as a page header. */
  header?: ReactNode;
  /** Content shown last, after the body and overlays. */
  footer?: ReactNode;
  /** Content shown after the body, such as dialogs and toasts. */
  overlays?: ReactNode;
  /** Extra class names for the body wrapper around `main`. */
  bodyClassName?: string;
  /** Extra class names for the `main` element. */
  mainClassName?: string;
}

/** Shows the outer layout of an app page: a header, a main content area, overlays and a footer. */
export function AppFrame({
  header,
  footer,
  overlays,
  children,
  bodyClassName = "",
  mainClassName = "",
  className = "",
  ...props
}: AppFrameProps) {
  return (
    <div {...props} className={`wm-app-frame ${className}`}>
      {header}
      <div className={`wm-app-frame-body ${bodyClassName}`}>
        <main className={`wm-app-frame-main ${mainClassName}`}>{children}</main>
      </div>
      {overlays}
      {footer}
    </div>
  );
}
