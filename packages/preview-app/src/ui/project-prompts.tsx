import { useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { normalizeProjectPrompt, showToast, slugify } from "../app-shell.js";
import { matchesAssetSearch, resolveAssetPath } from "../project/model.js";
import {
  Icon,
  PromptCarousel,
  ResourceLinkList,
  ResponsiveGrid,
  SplitLayout,
  StatusMessage,
  EmptyState,
  AnchoredPopover,
} from "@wm-asset-workflows/ui-components";
import type { Project, Asset, AssetCollection } from "../types.js";
import { AssetCard } from "./collection.js";
import { AssetOrganizationDialog } from "./asset-organization-dialog.js";
import { NewCollectionDialog } from "./new-collection-dialog.js";
import { useProjectAssetView } from "./project-asset-view.js";
import {
  AssetOrganization,
  ProjectOrganizationControls,
  assetTags,
  useProjectOrganization,
} from "./project-organization.js";

const assetDragType = "application/x-wm-project-asset";

/**
 * Shows a project's assets with prompts, favorites, filters, grouping and organization tools.
 *
 * Favorites are stored in local storage per project. Dragging an asset preview shows drop
 * targets for adding it to a collection or creating a new one.
 */
export function ProjectAssets({ project, assets }: { project: Project; assets: Asset[] }) {
  const { t } = useTranslation();
  const organizationState = useProjectOrganization(project);
  const { organization, busy, save } = organizationState;
  const {
    collectionId,
    tagFilter,
    search,
    grouping,
    setCollectionId,
    setTagFilter,
    setSearch,
    setGrouping,
    clearFilters,
  } = useProjectAssetView(project.name, organization);
  const groupingButton = useRef<HTMLButtonElement>(null);
  const groupingMenu = useRef<HTMLDivElement>(null);
  const [assetDialog, setAssetDialog] = useState<{
    asset: Asset;
    mode: "organize" | "new-collection";
  } | null>(null);
  const dialogTrigger = useRef<HTMLElement | null>(null);
  const closeAssetDialog = () => {
    setAssetDialog(null);
    window.requestAnimationFrame(() => {
      if (dialogTrigger.current?.isConnected) dialogTrigger.current.focus();
      else document.getElementById("project-collection-filter")?.focus();
    });
  };
  const collection = organization.collections.find((item) => item.id === collectionId);
  const activeTag = organization.tags.includes(tagFilter) ? tagFilter : "";
  const hasSearch = !!search.trim();
  const hasFilters = collection || activeTag || hasSearch;
  const visibleAssets = assets.filter(
    (asset) =>
      (!collection || collection.assetIds.includes(asset.id)) &&
      (!activeTag || assetTags(organization, asset.id).includes(activeTag)) &&
      (!hasSearch || matchesAssetSearch(asset, search)),
  );
  const [open, setOpen] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const favoritesKey = `wm-assets-project-${encodeURIComponent(project.favoritesId || project.slug || project.name)}-favorite-assets`;
  const [favorites, setFavorites] = useState<{ ids: string[]; error: string }>(() => {
    try {
      const saved = localStorage.getItem(favoritesKey);
      const ids: unknown = saved === null ? [] : JSON.parse(saved);
      if (!Array.isArray(ids) || !ids.every((id): id is string => typeof id === "string")) {
        throw new Error(t("prompts.favoritesInvalid"));
      }
      return { ids, error: "" };
    } catch (error) {
      return {
        ids: [],
        error: t("prompts.favoritesLoadFailed", {
          message: error instanceof Error ? error.message : String(error),
        }),
      };
    }
  });
  const favoriteAssets = visibleAssets.filter((asset) => favorites.ids.includes(asset.id));
  const groupedAssetIds = new Set(organization.collections.flatMap((item) => item.assetIds));
  const assetGroups = [
    ...organization.collections.map((item) => ({
      id: `collection-${item.id}`,
      name: item.name,
      collection: item,
      assets: visibleAssets.filter((asset) => item.assetIds.includes(asset.id)),
    })),
    {
      id: "uncollected",
      name: t("prompts.uncollected"),
      collection: undefined,
      assets: visibleAssets.filter((asset) => !groupedAssetIds.has(asset.id)),
    },
  ].filter((group) => group.assets.length);
  const [draggedAsset, setDraggedAsset] = useState<Asset | null>(null);
  const [hoveredDropTarget, setHoveredDropTarget] = useState("");
  const dropCollections = draggedAsset
    ? organization.collections.filter((item) => !item.assetIds.includes(draggedAsset.id))
    : [];
  const endAssetDrag = () => {
    setDraggedAsset(null);
    setHoveredDropTarget("");
  };
  const dropProps = (target: string, onAssetDrop: (asset: Asset) => void | Promise<void>) => {
    if (busy || !draggedAsset) return {};
    return {
      "data-collection-drop-target": true,
      "data-drag-over": hoveredDropTarget === target,
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!event.dataTransfer.types.includes(assetDragType)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setHoveredDropTarget(target);
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        )
          return;
        setHoveredDropTarget((current) => (current === target ? "" : current));
      },
      onDrop: async (event: DragEvent<HTMLElement>) => {
        if (event.dataTransfer.getData(assetDragType) !== draggedAsset.id) return;
        event.preventDefault();
        endAssetDrag();
        await onAssetDrop(draggedAsset);
      },
    };
  };
  const collectionDropProps = (collection: AssetCollection, surface: "group" | "tray") =>
    draggedAsset && !collection.assetIds.includes(draggedAsset.id)
      ? dropProps(`${surface}-${collection.id}`, async (asset) => {
          const result = await save({
            action: "set-membership",
            collectionId: collection.id,
            assetId: asset.id,
            selected: true,
          });
          if (result)
            showToast(
              t("prompts.addedToCollection", { asset: asset.label, collection: collection.name }),
            );
        })
      : {};
  const toggleFavorite = (assetId: string) => {
    const removing = favorites.ids.includes(assetId);
    const restoreFocus = removing && document.activeElement?.closest("#project-favorites-grid");
    const ids = removing
      ? favorites.ids.filter((id) => id !== assetId)
      : [...favorites.ids, assetId];
    try {
      localStorage.setItem(favoritesKey, JSON.stringify(ids));
      setFavorites({ ids, error: "" });
      if (restoreFocus) {
        window.requestAnimationFrame(() =>
          details.current
            ?.querySelector<HTMLButtonElement>(
              `#project-asset-grid [data-favorite-asset="${CSS.escape(assetId)}"]`,
            )
            ?.focus(),
        );
      }
    } catch (error) {
      setFavorites({
        ...favorites,
        error: t("prompts.favoritesSaveFailed", {
          message: error instanceof Error ? error.message : String(error),
        }),
      });
    }
  };
  const slug = project.slug || slugify(project.name);
  const defaults = [
    "/create-svg-asset",
    "/create-svg-asset\n\nCreate a minimal geometric mark using the uploaded steering source material.\nBase idea: combine a strong silhouette with one distinctive cutout or negative-space detail.",
    "/create-svg-asset\n\nCreate an expressive symbol using the uploaded steering source material.\nBase idea: translate the project's core purpose into a modular emblem that remains recognizable at favicon size.",
  ];
  const prompts = (project.samplePrompts?.length ? project.samplePrompts : defaults).map((prompt) =>
    normalizeProjectPrompt(prompt, project.name, slug),
  );
  const docs = [
    [project.documentation || `assets/svg/${slug}/README.md`, t("prompts.docs.readme")],
    [".github/prompts/create-svg-asset.prompt.md", t("prompts.docs.createSvgAssetPrompt")],
    [".github/skills/wm-asset-manifest-spec/SKILL.md", t("prompts.docs.manifestSpec")],
    [".github/skills/wm-asset-authoring-workflow/SKILL.md", t("prompts.docs.authoringWorkflow")],
  ];
  const renderAsset = (asset: Asset) => (
    <AssetCard
      key={asset.id}
      asset={asset}
      favorite={favorites.ids.includes(asset.id)}
      onFavoriteChange={() => toggleFavorite(asset.id)}
      previewDrag={
        !busy
          ? {
              onDragStart(event) {
                event.dataTransfer.clearData();
                event.dataTransfer.setData(assetDragType, asset.id);
                event.dataTransfer.effectAllowed = "copy";
                dialogTrigger.current = event.currentTarget;
                setDraggedAsset(asset);
              },
              onDragEnd: endAssetDrag,
            }
          : undefined
      }
    >
      <AssetOrganization
        asset={asset}
        {...organizationState}
        onOrganize={() => {
          dialogTrigger.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setAssetDialog({ asset, mode: "organize" });
        }}
      />
    </AssetCard>
  );
  return (
    <div className="project-assets-section-shell">
      <details ref={details} className="project-assets-section project-collapsible-card" open>
        <summary>
          <h4 id="project-assets-heading">{t("prompts.generatedAssets")}</h4>
          <Icon name="ChevronDown" />
        </summary>
        <div className="project-collapsible-body" aria-labelledby="project-assets-heading">
          <div id="project-generate-panel" className="project-generate-panel" hidden={!open}>
            <SplitLayout
              className="project-guidance-grid"
              primarySize="1.5fr"
              secondaryMinWidth="190px"
              collapseAt="compact"
            >
              <div>
                <h5 id="project-prompts-heading">{t("prompts.samplePrompts")}</h5>
                <PromptCarousel idPrefix="project" prompts={prompts} copyButtonRef={copyButton} />
              </div>
              <div>
                <h5>{t("prompts.documentation")}</h5>
                <ResourceLinkList
                  id="project-documentation-links"
                  className="project-documentation-links"
                  items={docs.map(([path, label]) => ({
                    href: resolveAssetPath(path),
                    label,
                    external: true,
                  }))}
                />
              </div>
            </SplitLayout>
          </div>
          <ProjectOrganizationControls
            {...organizationState}
            assets={assets}
            collection={collection}
            tagFilter={activeTag}
            search={search}
            onCollectionChange={setCollectionId}
            onTagChange={setTagFilter}
            onSearchChange={setSearch}
            onClearFilters={clearFilters}
          />
          {favorites.error && (
            <StatusMessage id="project-asset-favorites-status" tone="error">
              {favorites.error}
            </StatusMessage>
          )}
          <section className="project-asset-favorites" aria-labelledby="project-favorites-heading">
            <h5 id="project-favorites-heading">{t("prompts.favorites")}</h5>
            {favoriteAssets.length ? (
              <ResponsiveGrid id="project-favorites-grid" className="asset-grid" mode="auto-fill">
                {favoriteAssets.map(renderAsset)}
              </ResponsiveGrid>
            ) : (
              <p className="project-asset-favorites-empty">
                {hasFilters ? t("prompts.favoritesNoMatch") : t("prompts.favoritesEmpty")}
              </p>
            )}
          </section>
          <div className="project-all-assets-header">
            <h5 id="project-all-assets-heading" aria-live="polite">
              {collection ? (
                <span translate="no">{collection.name}</span>
              ) : activeTag ? (
                t("prompts.taggedAssets")
              ) : (
                t("prompts.allAssets")
              )}
              {hasFilters && t("prompts.assetCount", { count: visibleAssets.length })}
            </h5>
            <button
              ref={groupingButton}
              type="button"
              className="btn btn-sm"
              popoverTarget="project-asset-grouping-menu"
              aria-haspopup="menu"
              aria-expanded="false"
            >
              {t("prompts.groupBy", {
                grouping:
                  grouping === "collection"
                    ? t("prompts.groupingCollections")
                    : t("prompts.groupingNone"),
              })}
              <Icon name="ChevronDown" />
            </button>
            <AnchoredPopover
              id="project-asset-grouping-menu"
              ref={groupingMenu}
              anchorRef={groupingButton}
              className="project-asset-grouping-menu"
              role="menu"
              aria-label={t("prompts.groupAssetsBy")}
              onOpenChange={(expanded) => {
                if (expanded)
                  groupingMenu.current
                    ?.querySelector<HTMLButtonElement>('[aria-checked="true"]')
                    ?.focus();
              }}
              onKeyDown={(event) => {
                const buttons = Array.from(
                  event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
                );
                const index = buttons.findIndex((button) => button === document.activeElement);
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
              {(["none", "collection"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className="btn btn-sm"
                  role="menuitemradio"
                  aria-checked={grouping === value}
                  onClick={() => {
                    setGrouping(value);
                    groupingMenu.current?.hidePopover();
                    groupingButton.current?.focus();
                  }}
                >
                  {value === "collection"
                    ? t("prompts.groupingCollections")
                    : t("prompts.groupingNone")}
                </button>
              ))}
            </AnchoredPopover>
          </div>
          {!!visibleAssets.length && (
            <p className="project-collection-drag-hint">{t("prompts.dragHint")}</p>
          )}
          {!visibleAssets.length && (
            <EmptyState compact>
              {hasSearch
                ? t("prompts.emptySearch")
                : collection
                  ? t("prompts.emptyCollection")
                  : activeTag
                    ? t("prompts.emptyTag")
                    : t("prompts.empty")}
            </EmptyState>
          )}
          {grouping === "collection" ? (
            <div id="project-asset-grid" aria-labelledby="project-all-assets-heading">
              {assetGroups.map((group) => (
                <section
                  key={group.id}
                  className="project-asset-collection-group"
                  aria-labelledby={`project-asset-group-${group.id}`}
                  {...(group.collection && collectionDropProps(group.collection, "group"))}
                >
                  <details className="project-collapsible-card" open>
                    <summary>
                      <h6 id={`project-asset-group-${group.id}`}>
                        {group.collection ? <span translate="no">{group.name}</span> : group.name}
                        {t("prompts.assetCount", { count: group.assets.length })}
                      </h6>
                      <Icon name="ChevronDown" />
                    </summary>
                    <ResponsiveGrid
                      className="asset-grid project-collapsible-body"
                      mode="auto-fill"
                    >
                      {group.assets.map(renderAsset)}
                    </ResponsiveGrid>
                  </details>
                </section>
              ))}
            </div>
          ) : (
            <ResponsiveGrid
              id="project-asset-grid"
              className="asset-grid"
              aria-labelledby="project-all-assets-heading"
            >
              {visibleAssets.map(renderAsset)}
            </ResponsiveGrid>
          )}
        </div>
      </details>
      {draggedAsset && !busy && (
        <aside className="project-collection-drop-tray" aria-label={t("prompts.dropTargets")}>
          <strong>{t("prompts.dropIntoCollection")}</strong>
          <ul>
            <li
              className="project-new-collection-drop"
              {...dropProps("new-collection", (asset) =>
                setAssetDialog({ asset, mode: "new-collection" }),
              )}
            >
              <Icon name="Plus" />
              {t("prompts.newCollection")}
            </li>
            {dropCollections.map((item) => (
              <li key={item.id} translate="no" {...collectionDropProps(item, "tray")}>
                {item.name}
              </li>
            ))}
          </ul>
        </aside>
      )}
      {assetDialog?.mode === "organize" && (
        <AssetOrganizationDialog
          asset={assetDialog.asset}
          {...organizationState}
          onClose={closeAssetDialog}
        />
      )}
      {assetDialog?.mode === "new-collection" && (
        <NewCollectionDialog
          asset={assetDialog.asset}
          {...organizationState}
          onClose={closeAssetDialog}
        />
      )}
      <button
        id="project-generate-new"
        type="button"
        className="project-assets-header-action btn btn-primary btn-sm"
        aria-expanded={open}
        aria-controls="project-generate-panel"
        onClick={() => {
          const wasOpen = details.current?.open ?? true;
          if (details.current) details.current.open = true;
          if (wasOpen || !open) setOpen(!open);
          if (!open) window.requestAnimationFrame(() => copyButton.current?.focus());
        }}
      >
        <Icon name="Sparkles" />
        {t("prompts.generateNew")}
      </button>
    </div>
  );
}
