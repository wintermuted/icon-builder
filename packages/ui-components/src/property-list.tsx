import { Fragment } from "react";
import type { ComponentPropsWithRef, CSSProperties, Key, ReactNode } from "react";

/** A label and value pair shown by {@link PropertyList}. */
export interface PropertyListItem {
  /** The React key of the item. Defaults to its index. */
  key?: Key;
  /** The property name, shown in a `dt`. */
  label: ReactNode;
  /** The property value, shown in a `dd`. */
  value: ReactNode;
}

/** Props for {@link PropertyList}. Other props are passed to the `dl`. */
export interface PropertyListProps extends Omit<ComponentPropsWithRef<"dl">, "children"> {
  /** The properties to show, in order. */
  items: readonly PropertyListItem[];
  /** The space between items. Defaults to the stylesheet's gap. */
  gap?: CSSProperties["gap"];
}

/** Shows a list of labeled values as a description list. */
export function PropertyList({ items, gap, className = "", style, ...props }: PropertyListProps) {
  return (
    <dl {...props} className={`wm-property-list ${className}`} style={{ gap, ...style }}>
      {items.map((item, index) => (
        <Fragment key={item.key ?? index}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
