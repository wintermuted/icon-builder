import type { ComponentPropsWithRef, CSSProperties } from "react";

/** Props for {@link SplitLayout}. Other props are passed to the `div`. */
export interface SplitLayoutProps extends ComponentPropsWithRef<"div"> {
  /** The width of the first column, as a grid track size. Defaults to `1fr`. */
  primarySize?: string;
  /** The width of the second column, as a grid track size. Defaults to `1fr`. */
  secondarySize?: string;
  /** The narrowest the second column can be, as a CSS length. Defaults to `0px`. */
  secondaryMinWidth?: string;
  /** The space between the columns, as a CSS length. Defaults to `1rem`. */
  gap?: string;
  /** The space between the stacked columns on narrow screens. Defaults to `gap`. */
  stackGap?: string;
  /**
   * The screen width below which the columns stack. Defaults to `medium`.
   *
   * - `compact`: 680px or narrower.
   * - `medium`: 720px or narrower.
   * - `wide`: 899px or narrower.
   */
  collapseAt?: "compact" | "medium" | "wide";
}

/** Shows content in two columns that stack into one on narrow screens. */
export function SplitLayout({
  primarySize = "1fr",
  secondarySize = "1fr",
  secondaryMinWidth = "0px",
  gap = "1rem",
  stackGap = gap,
  collapseAt = "medium",
  className = "",
  style,
  ...props
}: SplitLayoutProps) {
  const layoutStyle: CSSProperties &
    Record<"--wm-split-columns" | "--wm-split-gap" | "--wm-split-stack-gap", string> = {
    "--wm-split-columns": `minmax(0, ${primarySize}) minmax(${secondaryMinWidth}, ${secondarySize})`,
    "--wm-split-gap": gap,
    "--wm-split-stack-gap": stackGap,
    ...style,
  };
  return (
    <div
      {...props}
      className={`wm-split-layout wm-split-layout--${collapseAt} ${className}`}
      style={layoutStyle}
    />
  );
}
