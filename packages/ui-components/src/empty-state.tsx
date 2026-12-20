import type { ComponentPropsWithRef, ReactNode } from "react";
import { Icon, type IconName } from "./icon.js";

/** Props for {@link EmptyState}. `children` is shown below the heading. */
export interface EmptyStateProps extends ComponentPropsWithRef<"div"> {
  /** The heading, shown in bold. Omitted when left out. */
  heading?: ReactNode;
  /** The icon shown first. Omitted when left out. */
  icon?: IconName;
  /** Content shown last, such as a button that creates the first item. */
  action?: ReactNode;
  /** Whether to use the smaller, compact style. Defaults to `false`. */
  compact?: boolean;
}

/** Shows a placeholder message for an area with no content yet. */
export function EmptyState({
  heading,
  icon,
  action,
  compact = false,
  children,
  className = "",
  ...props
}: EmptyStateProps) {
  return (
    <div
      {...props}
      className={`wm-empty-state${compact ? " wm-empty-state--compact" : ""} ${className}`}
    >
      {icon && <Icon name={icon} />}
      {heading && <strong>{heading}</strong>}
      {children}
      {action}
    </div>
  );
}
