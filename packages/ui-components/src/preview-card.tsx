import type { HTMLAttributes, ReactNode } from "react";

/** Props for {@link PreviewCard}. `children` is shown after the title. */
export interface PreviewCardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Content shown first, above the preview. */
  header?: ReactNode;
  /** The preview, such as an image, shown above the title. */
  preview?: ReactNode;
  /** The card's title, shown in an `h3`. Omitted when `null` or left out. */
  title?: ReactNode;
  /** The URL the title links to. When left out, the title is not a link. */
  titleHref?: string;
  /** Content shown last. */
  footer?: ReactNode;
}

/** Shows a card with a preview, a title that can link somewhere, and extra content. */
export function PreviewCard({
  header,
  preview,
  title,
  titleHref,
  children,
  footer,
  className = "asset-tile",
  ...props
}: PreviewCardProps) {
  return (
    <article {...props} className={className}>
      {header}
      {preview}
      {title != null &&
        (titleHref ? (
          <a className="asset-title-link" href={titleHref}>
            <h3>{title}</h3>
          </a>
        ) : (
          <h3>{title}</h3>
        ))}
      {children}
      {footer}
    </article>
  );
}
