import type { ComponentPropsWithRef } from "react";

/** Props for {@link CodeBlock}. Other props are passed to the `pre`. */
export interface CodeBlockProps extends ComponentPropsWithRef<"pre"> {
  /** Whether long lines wrap instead of scrolling. Defaults to `true`. */
  wrap?: boolean;
}

/**
 * Shows preformatted text, such as code or a prompt, in a styled block. A block that doesn't wrap
 * scrolls sideways, so it joins the tab order to let keyboard users scroll it. The block takes the
 * page's direction, so give code `dir="ltr"` and user text, such as a prompt, `dir="auto"`, or a
 * right-to-left page moves their punctuation, drawing `<svg` as `svg<`.
 */
export function CodeBlock({ wrap = true, className = "", ...props }: CodeBlockProps) {
  return (
    <pre
      tabIndex={wrap ? undefined : 0}
      {...props}
      className={`wm-code-block${wrap ? " wm-code-block--wrap" : ""} ${className}`}
    />
  );
}
