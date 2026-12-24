import { useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithRef, RefObject } from "react";

/** Props for {@link AnchoredPopover}. Other props are passed to the popover `div`. */
export interface AnchoredPopoverProps extends Omit<ComponentPropsWithRef<"div">, "popover"> {
  /** The element the popover opens below. Its `aria-expanded` is kept in sync with the popover. */
  anchorRef: RefObject<HTMLElement | null>;
  /** The gap between the anchor's bottom edge and the popover, in pixels. Defaults to `6`. */
  offset?: number;
  /** The minimum gap between the popover and the viewport edges, in pixels. Defaults to `8`. */
  viewportPadding?: number;
  /** Called when the popover opens or closes, with whether it is now open. */
  onOpenChange?(open: boolean): void;
}

/**
 * Shows an `auto` popover positioned below an anchor element and kept inside the viewport.
 *
 * The popover's start edge lines up with the anchor's: its left edge in left-to-right text and
 * its right edge in right-to-left text, following the anchor's direction.
 *
 * The popover is opened and closed through the Popover API, for example with a `popovertarget`
 * button. It repositions on resize and scroll. `role` defaults to `dialog`.
 */
export function AnchoredPopover({
  anchorRef,
  offset = 6,
  viewportPadding = 8,
  onOpenChange,
  ref,
  role = "dialog",
  className = "",
  style,
  ...props
}: AnchoredPopoverProps) {
  const element = useRef<HTMLDivElement | null>(null);
  const attach = useCallback(
    (node: HTMLDivElement | null) => {
      element.current = node;
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );
  useLayoutEffect(() => {
    const popover = element.current;
    if (!popover) return;
    const mountedAnchor = anchorRef.current;
    const position = () => {
      const anchor = anchorRef.current;
      if (!anchor || !popover.matches(":popover-open")) return;
      const bounds = anchor.getBoundingClientRect();
      const panel = popover.getBoundingClientRect();
      const start =
        getComputedStyle(anchor).direction === "rtl" ? bounds.right - panel.width : bounds.left;
      popover.style.top = `${Math.max(viewportPadding, Math.min(bounds.bottom + offset, window.innerHeight - panel.height - viewportPadding))}px`;
      popover.style.left = `${Math.max(viewportPadding, Math.min(start, window.innerWidth - panel.width - viewportPadding))}px`;
    };
    const toggle = () => {
      const open = popover.matches(":popover-open");
      anchorRef.current?.setAttribute("aria-expanded", String(open));
      position();
      onOpenChange?.(open);
    };
    const resize = new ResizeObserver(position);
    resize.observe(popover);
    if (mountedAnchor) resize.observe(mountedAnchor);
    popover.addEventListener("toggle", toggle);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    mountedAnchor?.setAttribute("aria-expanded", String(popover.matches(":popover-open")));
    position();
    return () => {
      resize.disconnect();
      popover.removeEventListener("toggle", toggle);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      mountedAnchor?.setAttribute("aria-expanded", "false");
    };
  }, [anchorRef, offset, viewportPadding, onOpenChange]);
  return (
    <div
      {...props}
      ref={attach}
      popover="auto"
      role={role}
      className={`wm-anchored-popover ${className}`}
      style={{
        maxWidth: `calc(100vw - ${viewportPadding * 2}px)`,
        maxHeight: `calc(100dvh - ${viewportPadding * 2}px)`,
        ...style,
      }}
    />
  );
}
