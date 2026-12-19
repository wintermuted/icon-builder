import type { ComponentPropsWithRef, CSSProperties } from "react";

/** Props for {@link PreviewSurface}. Other props are passed to the `div`. */
export interface PreviewSurfaceProps extends ComponentPropsWithRef<"div"> {
  /** The maximum height of images inside, as a CSS length. Defaults to `80px`. */
  maxImageHeight?: string;
  /** The width of images inside, as a CSS length. Defaults to `auto`. */
  imageWidth?: string;
}

/** Shows content, such as asset images, on a preview background with sized images. */
export function PreviewSurface({
  maxImageHeight = "80px",
  imageWidth = "auto",
  className = "",
  style,
  ...props
}: PreviewSurfaceProps) {
  const surfaceStyle: CSSProperties &
    Record<"--wm-preview-image-height" | "--wm-preview-image-width", string> = {
    "--wm-preview-image-height": maxImageHeight,
    "--wm-preview-image-width": imageWidth,
    ...style,
  };
  return <div {...props} className={`wm-preview-surface ${className}`} style={surfaceStyle} />;
}
