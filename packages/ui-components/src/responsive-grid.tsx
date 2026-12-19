import type { ComponentPropsWithRef, CSSProperties } from "react";

/** Props for {@link ResponsiveGrid}. Other props are passed to the `div`. */
export interface ResponsiveGridProps extends ComponentPropsWithRef<"div"> {
  /** The narrowest a column can be, as a CSS length. Defaults to `220px`. */
  minItemWidth?: string;
  /** The space between items. Defaults to `0.85rem`. */
  gap?: CSSProperties["gap"];
  /**
   * How columns fill a row. Defaults to `auto-fit`.
   *
   * - `auto-fit`: items stretch to fill the row.
   * - `auto-fill`: empty columns are kept, so items don't stretch past one column.
   */
  mode?: "auto-fit" | "auto-fill";
}

/** Shows items in a grid that fits as many columns as the width allows. */
export function ResponsiveGrid({
  minItemWidth = "220px",
  gap = "0.85rem",
  mode = "auto-fit",
  className = "",
  style,
  ...props
}: ResponsiveGridProps) {
  return (
    <div
      {...props}
      className={`wm-responsive-grid ${className}`}
      style={{
        gridTemplateColumns: `repeat(${mode}, minmax(min(100%, ${minItemWidth}), 1fr))`,
        gap,
        ...style,
      }}
    />
  );
}
