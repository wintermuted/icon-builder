import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";

/** Props for {@link PageHeader}. `children` is shown last. Other props go to the `header`. */
export interface PageHeaderProps extends Omit<ComponentPropsWithRef<"header">, "title"> {
  /** The page title, shown in an `h3`. */
  title: ReactNode;
  /** The id of the title heading. */
  titleId?: string;
  /** Content shown above the title row, such as breadcrumbs. */
  navigation?: ReactNode;
  /** Content shown before the title in the title row, such as a back button. */
  leading?: ReactNode;
  /** Content shown after the title in the title row, such as buttons. */
  actions?: ReactNode;
  /** Content shown below the title row, such as metadata. */
  meta?: ReactNode;
  /** Extra class names for the title row. */
  titleRowClassName?: string;
  /** Whether the header sticks to the top of the scroll container. Defaults to `false`. */
  sticky?: boolean;
  /** The distance from the top where a sticky header sticks. Defaults to `0`. */
  stickyTop?: CSSProperties["top"];
}

/** Shows a page heading with optional navigation, actions and metadata around it. */
export function PageHeader({
  title,
  titleId,
  navigation,
  leading,
  actions,
  meta,
  children,
  titleRowClassName = "",
  sticky = false,
  stickyTop = 0,
  className = "",
  style,
  ...props
}: PageHeaderProps) {
  return (
    <header
      {...props}
      className={`wm-page-header ${className}`}
      style={{
        position: sticky ? "sticky" : undefined,
        top: sticky ? stickyTop : undefined,
        zIndex: sticky ? 90 : undefined,
        ...style,
      }}
    >
      {navigation}
      <div className={`wm-page-header-row ${titleRowClassName}`}>
        {leading}
        <h3 id={titleId}>{title}</h3>
        {actions}
      </div>
      {meta}
      {children}
    </header>
  );
}
