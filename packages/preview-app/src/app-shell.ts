import { translateMessage } from "./i18n/markup.js";
import { fetchServer, LocalizedError } from "./server-errors.js";

/**
 * Fetches a JSON file and parses it.
 *
 * @param path - The URL to fetch, relative to the current page.
 * @returns The parsed JSON body.
 * @throws `LocalizedError` if the server can't be reached, the response status is not OK, or the
 *   body isn't valid JSON.
 */
export async function loadJson(path: string) {
  const response = await fetchServer(path);
  if (!response.ok)
    throw new LocalizedError(
      translateMessage("app.fileMissing", { path, status: response.status }),
    );
  try {
    return await response.json();
  } catch {
    throw new LocalizedError(translateMessage("app.fileInvalid", { path }));
  }
}

/**
 * The preview page selected by the URL hash.
 *
 * - `asset`: a single logo asset, from `#asset/<id>`.
 * - `project`: a project page, from `#project/<name>`.
 * - `source`: a steering source of a project, from `#source/<project>/<path>`.
 * - `collection`: the logo or diagram list, from `#logos` or `#diagrams`.
 */
export type Route =
  | {
      /** The top-level tab. */
      tab: "logos";
      /** The page kind. */
      page: "asset";
      /** The ID of the asset to show. */
      assetId: string;
    }
  | {
      /** The top-level tab. */
      tab: "logos";
      /** The page kind. */
      page: "project";
      /** The display name of the project to show. */
      projectName: string;
    }
  | {
      /** The top-level tab. */
      tab: "logos";
      /** The page kind. */
      page: "source";
      /** The display name of the project the source belongs to. */
      projectName: string;
      /** The image path of the steering source to show. */
      sourcePath: string;
    }
  | {
      /** The top-level tab. */
      tab: "logos" | "diagrams";
      /** The page kind. */
      page: "collection";
    };

/** Returns the route for the current URL hash, falling back to the logo collection. */
export function getRouteFromHash(): Route {
  const token = (window.location.hash || "#logos").replace(/^#/, "");
  if (token.startsWith("asset/"))
    return { tab: "logos", page: "asset", assetId: decodeHashSegment(token.slice(6).trim()) };
  if (token.startsWith("project/"))
    return { tab: "logos", page: "project", projectName: decodeHashSegment(token.slice(8).trim()) };
  if (token.startsWith("source/")) {
    const [project = "", source = ""] = token.slice(7).split("/");
    return {
      tab: "logos",
      page: "source",
      projectName: decodeHashSegment(project),
      sourcePath: decodeHashSegment(source),
    };
  }
  return { tab: token === "diagrams" ? "diagrams" : "logos", page: "collection" };
}

/**
 * Sets the `data-theme` attribute on the document from the `theme` query parameter, or else the
 * theme saved in local storage.
 *
 * Does nothing in canvas mode (`?canvas=1`) or when neither value is `light` or `dark`.
 */
export function applyThemeFromQuery() {
  if (new URLSearchParams(location.search).get("canvas") === "1") return;
  const theme =
    new URLSearchParams(window.location.search).get("theme") ||
    localStorage.getItem("wm-assets-theme");
  if (theme === "light" || theme === "dark")
    document.documentElement.setAttribute("data-theme", theme);
}

/** Returns a lowercase, hyphen-separated slug of a string, e.g. `my-project` for `My Project`. */
export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Replaces any `Project:` and `Directory:` lines in a prompt with ones for the given project,
 * appended after a blank line.
 *
 * @param prompt - The prompt text to normalize.
 * @param projectName - The project display name for the `Project:` line.
 * @param projectSlug - The project directory name under `assets/svg/`.
 * @returns The prompt ending with the project fields, or only the fields if the prompt is empty.
 */
export function normalizeProjectPrompt(prompt: string, projectName: string, projectSlug: string) {
  const fields = `Project: ${projectName}\nDirectory: assets/svg/${projectSlug}/`;
  const content = prompt
    .replace(/^Project:.*(?:\r?\n)?/gm, "")
    .replace(/^Directory:.*(?:\r?\n)?/gm, "")
    .trimEnd();
  return content ? `${content}\n\n${fields}` : fields;
}

/** Shows a toast message by dispatching a `preview-toast` event on `window`. */
export function showToast(message: string) {
  window.dispatchEvent(new CustomEvent("preview-toast", { detail: message }));
}

/** Returns a URI-decoded hash segment, or the segment unchanged if it is malformed. */
function decodeHashSegment(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
