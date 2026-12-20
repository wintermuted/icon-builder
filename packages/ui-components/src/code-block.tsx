import type { ComponentPropsWithRef } from "react";

/** Props for {@link CodeBlock}. Other props are passed to the `pre`. */
export interface CodeBlockProps extends ComponentPropsWithRef<"pre"> {
  /** Whether long lines wrap instead of scrolling. Defaults to `true`. */
  wrap?: boolean;
}

/** Shows preformatted text, such as code or a prompt, in a styled block. */
export function CodeBlock({ wrap = true, className = "", ...props }: CodeBlockProps) {
  return (
    <pre {...props} className={`wm-code-block${wrap ? " wm-code-block--wrap" : ""} ${className}`} />
  );
}
