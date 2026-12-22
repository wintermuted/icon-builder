/**
 * Every code the preview server can send in an error response. The app shows each one with a
 * message from its catalog, so no English text from the server reaches the UI. The `message` of a
 * thrown {@link PreviewError} stays English, for logs and for agents that call the canvas.
 */
export const PREVIEW_ERROR_CODES = [
  "server_error",
  "invalid_json",
  "invalid_request",
  "request_too_large",
  "invalid_origin",
  "missing_token",
  "unknown_panel",
  "unknown_action",
  "editor_busy",
  "expired_request",
  "invalid_id",
  "invalid_svg",
  "invalid_path",
  "invalid_asset",
  "asset_not_found",
  "duplicate_asset",
  "asset_open",
  "revision_conflict",
  "invalid_draft",
  "unsaved_draft",
  "partial_write",
  "invalid_project",
  "invalid_slug",
  "project_not_found",
  "duplicate_project",
  "invalid_image",
  "image_analysis_failed",
  "invalid_image_name",
  "source_not_found",
  "invalid_color",
  "color_unavailable",
  "invalid_organization",
  "invalid_collection_name",
  "invalid_tag_name",
  "collection_not_found",
  "asset_not_in_project",
  "tag_not_found",
  "duplicate_collection",
  "duplicate_tag",
] as const;

/** One of the {@link PREVIEW_ERROR_CODES}. */
export type PreviewErrorCode = (typeof PREVIEW_ERROR_CODES)[number];

/** The data an error's message needs, such as the name of a project that doesn't exist. */
export type PreviewErrorValues = Record<string, string | number>;

/** The JSON body of a preview server error response. `values` is left out when there are none. */
export type PreviewErrorBody = {
  /** What went wrong. */
  code: PreviewErrorCode;
  /** The data the app's message for the code interpolates. */
  values?: PreviewErrorValues;
};

/** An expected preview server error, sent to the app as a code and values with an HTTP status. */
export class PreviewError extends Error {
  /** What went wrong. */
  code: PreviewErrorCode;
  /** The data the app's message for the code interpolates. */
  values: PreviewErrorValues;
  /** The HTTP status to respond with. */
  status: number;

  /**
   * Creates a preview server error.
   *
   * @param code - What went wrong.
   * @param message - An English description for logs and agents. The app never shows it.
   * @param options - The `status`, which defaults to `400`, and the `values` the app's message
   *   needs, which default to none.
   */
  constructor(
    code: PreviewErrorCode,
    message: string,
    { status = 400, values = {} }: { status?: number; values?: PreviewErrorValues } = {},
  ) {
    super(message);
    this.name = "PreviewError";
    this.code = code;
    this.values = values;
    this.status = status;
  }
}

/**
 * Returns the HTTP status and JSON body to send for an error. Any error that isn't a
 * {@link PreviewError} is logged and sent as `server_error` with status 500.
 */
export function errorResponse(error: unknown): { status: number; body: PreviewErrorBody } {
  if (error instanceof PreviewError)
    return {
      status: error.status,
      body: Object.keys(error.values).length
        ? { code: error.code, values: error.values }
        : { code: error.code },
    };
  console.error("Preview server request failed", error);
  return { status: 500, body: { code: "server_error" } };
}
