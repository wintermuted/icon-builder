import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { AnchoredPopover, Icon } from "@wm-asset-workflows/ui-components";
import type { AssetView } from "./project-asset-view.js";

const menuId = "project-asset-grouping-menu";
const groupings = ["none", "collection"] as const;

/** Props for {@link AssetGroupingMenu}. */
export interface AssetGroupingMenuProps {
  /** How the project's assets are grouped now. */
  grouping: AssetView["grouping"];
  /** Called when the user picks a grouping from the menu. */
  onGroupingChange(grouping: AssetView["grouping"]): void;
}

/**
 * Shows a button that opens a menu for grouping a project's assets by collection or not at all.
 *
 * Clicking the button, or pressing Enter or Space, opens the menu on the current grouping.
 * ArrowDown and Home open it on the first item, and ArrowUp and End on the last. Escape closes
 * the menu and returns focus to the button.
 */
export function AssetGroupingMenu({ grouping, onGroupingChange }: AssetGroupingMenuProps) {
  const { t } = useTranslation();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const openOn = useRef<"first" | "last" | null>(null);
  const focusItem = (target: "first" | "last" | "checked") => {
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    const item =
      target === "first"
        ? items[0]
        : target === "last"
          ? items.at(-1)
          : items.find((entry) => entry.getAttribute("aria-checked") === "true");
    item?.focus();
  };
  const label = (value: AssetView["grouping"]) =>
    value === "collection" ? t("prompts.groupingCollections") : t("prompts.groupingNone");
  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn btn-sm"
        popoverTarget={menuId}
        aria-haspopup="menu"
        aria-controls={menuId}
        onKeyDown={(event) => {
          const target =
            event.key === "ArrowDown" || event.key === "Home"
              ? "first"
              : event.key === "ArrowUp" || event.key === "End"
                ? "last"
                : null;
          if (!target || !menu.current) return;
          event.preventDefault();
          if (menu.current.matches(":popover-open")) focusItem(target);
          else {
            openOn.current = target;
            menu.current.showPopover();
          }
        }}
      >
        {t("prompts.groupBy", { grouping: label(grouping) })}
        <Icon name="ChevronDown" />
      </button>
      <AnchoredPopover
        id={menuId}
        ref={menu}
        anchorRef={button}
        className="project-asset-grouping-menu"
        role="menu"
        aria-label={t("prompts.groupAssetsBy")}
        onOpenChange={(expanded) => {
          if (expanded) focusItem(openOn.current ?? "checked");
          openOn.current = null;
        }}
        onKeyDown={(event) => {
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
          );
          const index = buttons.findIndex((item) => item === document.activeElement);
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? buttons.length - 1
                : event.key === "ArrowDown"
                  ? (index + 1) % buttons.length
                  : event.key === "ArrowUp"
                    ? (index - 1 + buttons.length) % buttons.length
                    : -1;
          if (next >= 0) {
            event.preventDefault();
            buttons[next]?.focus();
          }
        }}
      >
        {groupings.map((value) => (
          <button
            key={value}
            type="button"
            className="btn btn-sm"
            role="menuitemradio"
            aria-checked={grouping === value}
            onClick={() => {
              onGroupingChange(value);
              menu.current?.hidePopover();
              button.current?.focus();
            }}
          >
            {label(value)}
          </button>
        ))}
      </AnchoredPopover>
    </>
  );
}
