import type { ComponentPropsWithRef, Key, ReactNode } from "react";

/** A link shown by {@link ResourceLinkList}. */
export interface ResourceLink {
  /** The React key of the link. Defaults to `href`. */
  key?: Key;
  /** The URL the link points to. */
  href: string;
  /** The link text. */
  label: ReactNode;
  /** Whether the link opens in a new tab. Defaults to `false`. */
  external?: boolean;
  /** Content shown after the link, such as a description. */
  metadata?: ReactNode;
}

/** Props for {@link ResourceLinkList}. Other props are passed to the `ul`. */
export interface ResourceLinkListProps extends Omit<ComponentPropsWithRef<"ul">, "children"> {
  /** The links to show, in order. */
  items: readonly ResourceLink[];
}

/** Shows a list of links, each with optional metadata. */
export function ResourceLinkList({ items, className = "", ...props }: ResourceLinkListProps) {
  return (
    <ul {...props} className={`wm-resource-link-list ${className}`}>
      {items.map((item) => (
        <li key={item.key ?? item.href}>
          <a
            href={item.href}
            target={item.external ? "_blank" : undefined}
            rel={item.external ? "noopener noreferrer" : undefined}
          >
            {item.label}
          </a>
          {item.metadata}
        </li>
      ))}
    </ul>
  );
}
