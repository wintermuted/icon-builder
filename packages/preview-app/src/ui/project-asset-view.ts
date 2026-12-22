import { useEffect, useSyncExternalStore } from "react";
import { getRouteFromHash } from "../app-shell.js";
import type { ProjectOrganization } from "../types.js";

const viewChange = "project-asset-view-change";

/** Calls `notify` whenever the URL or asset view changes, and returns an unsubscribe function. */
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

/** Returns the current page URL, re-rendering when it changes. */
export function usePreviewUrl() {
  return useSyncExternalStore(subscribe, () => window.location.href);
}

/** The filters and grouping of a project's asset list, kept in the URL's query string. */
export interface AssetView {
  /** The ID of the collection to show, or `""` for all assets. */
  collectionId: string;
  /** The tag to filter by, or `""` for no tag filter. */
  tagFilter: string;
  /** The search text, or `""` for no search. */
  search: string;
  /** How to group the assets: `none` for one list, `collection` for one section per collection. */
  grouping: "none" | "collection";
}

/** Returns the asset view stored in a URL's query string. */
function readView(url: URL): AssetView {
  return {
    collectionId: url.searchParams.get("collection") || "",
    tagFilter: url.searchParams.get("tag") || "",
    search: url.searchParams.get("q") || "",
    grouping: url.searchParams.get("groupBy") === "collections" ? "collection" : "none",
  };
}

/**
 * Stores an asset view in a URL's query string and updates the browser history with it.
 *
 * Empty values are removed from the query string. Does nothing if the URL doesn't change;
 * otherwise dispatches a view change event on `window`.
 *
 * @param url - The URL to update. Mutated in place.
 * @param view - The view to store.
 * @param method - Whether to add a history entry or replace the current one.
 */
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

/**
 * Returns a project's asset view from the URL, with setters that update the URL.
 *
 * Collections and tags that aren't in `organization` are ignored, and the URL is rewritten to
 * drop them while the project page is showing. Search changes replace the current history entry;
 * other changes add one.
 *
 * @param projectName - The project whose page is showing.
 * @param organization - The project's collections and tags.
 */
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
