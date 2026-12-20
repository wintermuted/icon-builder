import type { ComponentPropsWithRef, CSSProperties } from "react";

/** Props for {@link ActionGroup}. Other props are passed to the `div`. */
export interface ActionGroupProps extends ComponentPropsWithRef<"div"> {
  /** The space between actions. Defaults to the stylesheet's gap. */
  gap?: CSSProperties["gap"];
  /** The cross-axis alignment of the actions. Defaults to the stylesheet's alignment. */
  align?: CSSProperties["alignItems"];
  /** The main-axis distribution of the actions. Defaults to the stylesheet's distribution. */
  justify?: CSSProperties["justifyContent"];
  /** Whether actions wrap onto new lines when they don't fit. Defaults to `true`. */
  wrap?: boolean;
}

/** Shows a row of related actions, such as buttons, laid out with flexbox. */
export function ActionGroup({
  gap,
  align,
  justify,
  wrap = true,
  className = "",
  style,
  ...props
}: ActionGroupProps) {
  return (
    <div
      {...props}
      className={`wm-action-group ${className}`}
      style={{
        gap,
        alignItems: align,
        justifyContent: justify,
        flexWrap: wrap ? "wrap" : "nowrap",
        ...style,
      }}
    />
  );
}
