import { useEffect, useSyncExternalStore } from "react";
import { getRouteFromHash } from "../app-shell.js";
import type { ProjectOrganization } from "../types.js";

const viewChange = "project-asset-view-change";

function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify);
  window.addEventListener("hashchange", notify);
  window.addEventListener(viewChange, notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener("hashchange", notify);
    window.removeEventListener(viewChange, notify);
  };
}

export function usePreviewUrl() {
  return useSyncExternalStore(subscribe, () => window.location.href);
}

interface AssetView {
  collectionId: string;
  tagFilter: string;
  search: string;
  grouping: "none" | "collection";
}

function readView(url: URL): AssetView {
  return {
    collectionId: url.searchParams.get("collection") || "",
    tagFilter: url.searchParams.get("tag") || "",
    search: url.searchParams.get("q") || "",
    grouping: url.searchParams.get("groupBy") === "collections" ? "collection" : "none",
  };
}

function writeView(url: URL, view: AssetView, method: "pushState" | "replaceState") {
  for (const [key, value] of [
    ["collection", view.collectionId],
    ["tag", view.tagFilter],
    ["q", view.search],
    ["groupBy", view.grouping === "collection" ? "collections" : ""],
  ]) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href === window.location.href) return;
  window.history[method](window.history.state, "", url);
  window.dispatchEvent(new Event(viewChange));
}

export function useProjectAssetView(projectName: string, organization: ProjectOrganization) {
  const href = usePreviewUrl();
  const requested = readView(new URL(href));
  const view: AssetView = {
    collectionId: organization.collections.some((item) => item.id === requested.collectionId)
      ? requested.collectionId
      : "",
    tagFilter: organization.tags.includes(requested.tagFilter) ? requested.tagFilter : "",
    search: requested.search,
    grouping: requested.grouping,
  };
  const { collectionId, tagFilter, search, grouping } = view;
  useEffect(() => {
    const route = getRouteFromHash();
    if (
      window.location.href === href &&
      route.page === "project" &&
      route.projectName === projectName
    )
      writeView(new URL(href), { collectionId, tagFilter, search, grouping }, "replaceState");
  }, [href, projectName, collectionId, tagFilter, search, grouping]);
  const change = (
    patch: Partial<AssetView>,
    method: "pushState" | "replaceState" = "pushState",
  ) => {
    const url = new URL(window.location.href);
    writeView(url, { ...readView(url), ...patch }, method);
  };
  return {
    ...view,
    setCollectionId: (collectionId: string) => change({ collectionId }),
    setTagFilter: (tagFilter: string) => change({ tagFilter }),
    setSearch: (search: string) => change({ search }, "replaceState"),
    setGrouping: (grouping: AssetView["grouping"]) => change({ grouping }),
    clearFilters: () => change({ collectionId: "", tagFilter: "", search: "" }),
  };
}
