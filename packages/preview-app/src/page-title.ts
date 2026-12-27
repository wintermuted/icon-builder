import i18n from "./i18n/config.js";
import { isolate } from "./i18n/isolate.js";
import { appState } from "./app-state.js";
import type { Route } from "./app-shell.js";
import { projectForAsset, projectLabel } from "./project/model.js";

/** The route whose title the document shows, or `null` before the app shows a route. */
let shownRoute: Route | null = null;

/**
 * Returns the name of the page a route shows, in the active language: the asset, project or
 * steering image it names, or the page that says it wasn't found. Any other route shows the home
 * page, so it's named after it. Each name is isolated, because the browser draws the title as plain
 * text in the page's direction.
 */
function pageName(route: Route) {
  if (route.page === "asset") {
    const asset = appState.assetById.get(route.assetId);
    if (!asset) return i18n.t("asset.notFound");
    const project = isolate(projectLabel(projectForAsset(asset)));
    return i18n.t("app.pageInProject", { name: isolate(asset.label), project });
  }
  if (route.page === "project") {
    const found =
      appState.projectMetaByName.has(route.projectName) ||
      appState.assetData.some((asset) => projectForAsset(asset) === route.projectName);
    return found ? isolate(projectLabel(route.projectName)) : i18n.t("project.header.notFound");
  }
  if (route.page === "source") {
    const source = appState.projectMetaByName
      .get(route.projectName)
      ?.agentSteer?.sources?.find((item) => item.kind === "image" && item.src === route.sourcePath);
    if (!source) return i18n.t("sources.page.notFound");
    const name = source.title ? isolate(source.title) : i18n.t("sources.page.title");
    return i18n.t("app.pageInProject", {
      name,
      project: isolate(projectLabel(route.projectName)),
    });
  }
  return route.tab === "diagrams" ? i18n.t("app.nav.about") : i18n.t("app.nav.home");
}

/**
 * Returns the document title for a route in the active language: the page's name, then the app's,
 * such as "Solar Punk | Icon Builder".
 */
export function routeTitle(route: Route) {
  return i18n.t("app.pageTitle", { page: pageName(route), app: i18n.t("app.productName") });
}

/**
 * Sets the document title to the title of `route`, and keeps it in the active language when the
 * language changes.
 */
export function showRouteTitle(route: Route) {
  shownRoute = route;
  document.title = routeTitle(route);
}

i18n.on("languageChanged", () => {
  if (shownRoute) document.title = routeTitle(shownRoute);
});
