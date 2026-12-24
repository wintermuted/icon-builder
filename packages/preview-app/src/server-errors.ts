import i18n from "./i18n/config.js";
import { PREVIEW_ERROR_CODES, type PreviewErrorCode } from "../../preview-server/src/errors.js";

/** An error response's `values`, each converted to a string. */
type Values = Record<string, string>;

/** Returns the maximum length an error response gives, or `100` if it gives none. */
function maximum(values: Values) {
  return Number(values.maximum) || 100;
}

/** The message for each preview server error code, in the active language. */
const messages: Record<PreviewErrorCode, (values: Values) => string> = {
  server_error: () => i18n.t("serverErrors.serverError"),
  invalid_json: () => i18n.t("serverErrors.invalidJson"),
  invalid_request: () => i18n.t("serverErrors.invalidRequest"),
  request_too_large: () => i18n.t("serverErrors.requestTooLarge"),
  invalid_origin: () => i18n.t("serverErrors.invalidOrigin"),
  missing_token: () => i18n.t("serverErrors.missingToken"),
  unknown_panel: () => i18n.t("serverErrors.unknownPanel"),
  unknown_action: () => i18n.t("serverErrors.unknownAction"),
  editor_busy: () => i18n.t("serverErrors.editorBusy"),
  expired_request: () => i18n.t("serverErrors.expiredRequest"),
  invalid_id: () => i18n.t("serverErrors.invalidId"),
  invalid_svg: () => i18n.t("serverErrors.invalidSvg"),
  invalid_path: () => i18n.t("serverErrors.invalidPath"),
  invalid_asset: () => i18n.t("serverErrors.invalidAsset"),
  asset_not_found: (values) =>
    i18n.t("serverErrors.assetNotFound", { assetId: values.assetId ?? "" }),
  duplicate_asset: () => i18n.t("serverErrors.duplicateAsset"),
  asset_open: () => i18n.t("serverErrors.assetOpen"),
  revision_conflict: () => i18n.t("serverErrors.revisionConflict"),
  invalid_draft: () => i18n.t("serverErrors.invalidDraft"),
  unsaved_draft: () => i18n.t("serverErrors.unsavedDraft"),
  partial_write: () => i18n.t("serverErrors.partialWrite"),
  invalid_project: (values) => i18n.t("serverErrors.invalidProject", { maximum: maximum(values) }),
  invalid_slug: () => i18n.t("serverErrors.invalidSlug"),
  project_not_found: (values) =>
    i18n.t("serverErrors.projectNotFound", { project: values.project ?? "" }),
  duplicate_project: () => i18n.t("serverErrors.duplicateProject"),
  invalid_image: () => i18n.t("serverErrors.invalidImage"),
  image_analysis_failed: () => i18n.t("serverErrors.imageAnalysisFailed"),
  invalid_image_name: () => i18n.t("serverErrors.invalidImageName"),
  source_not_found: () => i18n.t("serverErrors.sourceNotFound"),
  invalid_color: () => i18n.t("serverErrors.invalidColor"),
  color_unavailable: (values) =>
    i18n.t("serverErrors.colorUnavailable", { color: values.color ?? "" }),
  invalid_organization: () => i18n.t("serverErrors.invalidOrganization"),
  invalid_collection_name: (values) =>
    i18n.t("serverErrors.invalidCollectionName", { maximum: maximum(values) }),
  invalid_tag_name: (values) => i18n.t("serverErrors.invalidTagName", { maximum: maximum(values) }),
  collection_not_found: () => i18n.t("serverErrors.collectionNotFound"),
  asset_not_in_project: () => i18n.t("serverErrors.assetNotInProject"),
  tag_not_found: () => i18n.t("serverErrors.tagNotFound"),
  duplicate_collection: (values) =>
    i18n.t("serverErrors.duplicateCollection", { name: values.name ?? "" }),
  duplicate_tag: (values) => i18n.t("serverErrors.duplicateTag", { name: values.name ?? "" }),
};

/** Returns whether a value is one of the preview server's error codes. */
function isErrorCode(value: unknown): value is PreviewErrorCode {
  return (PREVIEW_ERROR_CODES as readonly unknown[]).includes(value);
}

/**
 * Returns the message, in the active language, for a preview server error response body.
 *
 * @param body - The parsed JSON body, with a `code` and optional `values`.
 * @param fallback - The message to use when the body has no code this app knows, for example
 *   from a proxy error page or a newer server.
 */
export function serverErrorMessage(body: unknown, fallback: string): string {
  const { code, values } = (body ?? {}) as { code?: unknown; values?: unknown };
  if (!isErrorCode(code)) return fallback;
  const strings: Values = {};
  if (values && typeof values === "object")
    for (const [key, value] of Object.entries(values))
      if (typeof value === "string" || typeof value === "number") strings[key] = String(value);
  return messages[code](strings);
}

/**
 * An error whose message is already in the reader's language, so the app can show it as it is.
 *
 * Other errors, such as `fetch`'s `TypeError` or `JSON.parse`'s `SyntaxError`, carry the
 * browser's English text, so {@link errorMessage} replaces them with a catalog message.
 */
export class LocalizedError extends Error {}

/**
 * Returns the message to show, in the active language, for an action that failed.
 *
 * Logs any error it replaces to the console, so its original detail stays available for
 * debugging.
 *
 * @param error - What the action threw or rejected with.
 * @param fallback - The catalog message for the action, used unless `error` is a
 *   {@link LocalizedError}.
 */
export function errorMessage(error: unknown, fallback: string) {
  if (error instanceof LocalizedError) return error.message;
  console.error(error);
  return fallback;
}

/**
 * Sends a request like `fetch`, reporting a failure to reach the server in the active language.
 *
 * @returns The response, whatever its status.
 * @throws `LocalizedError` saying the preview server couldn't be reached if no response arrives,
 *   for example because the server stopped or the browser is offline.
 */
export async function fetchServer(input: RequestInfo | URL, init?: RequestInit) {
  try {
    return await fetch(input, init);
  } catch {
    throw new LocalizedError(i18n.t("serverErrors.unreachable"));
  }
}

/**
 * Reads a preview server response as JSON.
 *
 * @param response - The response to read.
 * @param fallback - The message to use when a failed response has no code this app knows.
 * @returns The parsed body of a successful response.
 * @throws `LocalizedError` with the message for the response's error code if its status isn't OK.
 */
export async function readServerResponse(response: Response, fallback: string) {
  const body = await response.json().catch(() => undefined);
  if (!response.ok) throw new LocalizedError(serverErrorMessage(body, fallback));
  return body;
}
