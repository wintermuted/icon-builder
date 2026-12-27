import i18n from "./i18n/config.js";
import { translateMessage } from "./i18n/markup.js";
import { PREVIEW_ERROR_CODES, type PreviewErrorCode } from "../../preview-server/src/errors.js";

/** An error response's `values`, each converted to a string. */
type Values = Record<string, string>;

/** Returns the maximum length an error response gives, or `100` if it gives none. */
function maximum(values: Values) {
  return Number(values.maximum) || 100;
}

/** The message for each preview server error code, in the active language. */
const messages: Record<PreviewErrorCode, (values: Values) => string> = {
  server_error: () => translateMessage("serverErrors.serverError"),
  invalid_json: () => translateMessage("serverErrors.invalidJson"),
  invalid_request: () => translateMessage("serverErrors.invalidRequest"),
  request_too_large: (values) =>
    translateMessage("serverErrors.requestTooLarge", { maximum: Number(values.maximum) || 3 }),
  invalid_origin: () => translateMessage("serverErrors.invalidOrigin"),
  missing_token: () => translateMessage("serverErrors.missingToken"),
  unknown_panel: () => translateMessage("serverErrors.unknownPanel"),
  unknown_action: () => translateMessage("serverErrors.unknownAction"),
  editor_busy: () => translateMessage("serverErrors.editorBusy"),
  expired_request: () => translateMessage("serverErrors.expiredRequest"),
  invalid_id: () => translateMessage("serverErrors.invalidId"),
  invalid_svg: () => translateMessage("serverErrors.invalidSvg"),
  invalid_path: () => translateMessage("serverErrors.invalidPath"),
  invalid_asset: () => translateMessage("serverErrors.invalidAsset"),
  asset_not_found: (values) =>
    translateMessage("serverErrors.assetNotFound", { assetId: values.assetId ?? "" }),
  duplicate_asset: () => translateMessage("serverErrors.duplicateAsset"),
  asset_open: () => translateMessage("serverErrors.assetOpen"),
  revision_conflict: () => translateMessage("serverErrors.revisionConflict"),
  invalid_draft: () => translateMessage("serverErrors.invalidDraft"),
  unsaved_draft: () => translateMessage("serverErrors.unsavedDraft"),
  partial_write: () => translateMessage("serverErrors.partialWrite"),
  invalid_project: (values) =>
    translateMessage("serverErrors.invalidProject", { maximum: maximum(values) }),
  invalid_slug: () => translateMessage("serverErrors.invalidSlug"),
  project_not_found: (values) =>
    translateMessage("serverErrors.projectNotFound", { project: values.project ?? "" }),
  duplicate_project: () => translateMessage("serverErrors.duplicateProject"),
  invalid_image: () => translateMessage("serverErrors.invalidImage"),
  image_analysis_failed: () => translateMessage("serverErrors.imageAnalysisFailed"),
  invalid_image_name: () => translateMessage("serverErrors.invalidImageName"),
  source_not_found: () => translateMessage("serverErrors.sourceNotFound"),
  invalid_color: () => translateMessage("serverErrors.invalidColor"),
  color_unavailable: (values) =>
    translateMessage("serverErrors.colorUnavailable", { color: values.color ?? "" }),
  invalid_organization: () => translateMessage("serverErrors.invalidOrganization"),
  invalid_collection_name: (values) =>
    translateMessage("serverErrors.invalidCollectionName", { maximum: maximum(values) }),
  invalid_tag_name: (values) =>
    translateMessage("serverErrors.invalidTagName", { maximum: maximum(values) }),
  collection_not_found: () => translateMessage("serverErrors.collectionNotFound"),
  asset_not_in_project: () => translateMessage("serverErrors.assetNotInProject"),
  tag_not_found: () => translateMessage("serverErrors.tagNotFound"),
  duplicate_collection: (values) =>
    translateMessage("serverErrors.duplicateCollection", { name: values.name ?? "" }),
  duplicate_tag: (values) =>
    translateMessage("serverErrors.duplicateTag", { name: values.name ?? "" }),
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
