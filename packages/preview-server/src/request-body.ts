import type { IncomingMessage } from "node:http";
import { PreviewError } from "./errors.js";

/** The bytes in a megabyte, as the request size limits count them. */
const MEGABYTE = 1024 * 1024;

/** The largest request body the preview server reads, in megabytes, unless a route allows more. */
export const MAX_REQUEST_MEGABYTES = 3;

/**
 * Reads a request body and parses it as JSON, keeping at most `maxMegabytes` of it in memory.
 *
 * A body whose `Content-Length` is over the limit is refused before it's read, and one that grows
 * over the limit is refused as soon as it does. The rest of a refused body is read and dropped, so
 * the response still reaches the client. The body may arrive as bytes or, after
 * `req.setEncoding("utf8")`, as text; either way a character split between chunks is kept.
 *
 * @param req - The request to read.
 * @param maxMegabytes - The largest body to accept, in megabytes. Defaults to
 *   {@link MAX_REQUEST_MEGABYTES}.
 * @returns The parsed body.
 * @throws `PreviewError` with code `request_too_large` (413), and the limit as the `maximum`
 *   value, if the body is over the limit.
 * @throws `PreviewError` with code `invalid_json` if the body is not valid JSON.
 */
export function readJsonBody(
  req: IncomingMessage,
  maxMegabytes = MAX_REQUEST_MEGABYTES,
): Promise<any> {
  const limit = maxMegabytes * MEGABYTE;
  return new Promise((accept, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let refused = false;
    const refuse = () => {
      refused = true;
      chunks.length = 0;
      reject(
        new PreviewError("request_too_large", `Requests must be at most ${maxMegabytes} MB.`, {
          status: 413,
          values: { maximum: maxMegabytes },
        }),
      );
    };
    if (Number(req.headers["content-length"]) > limit) refuse();
    req.on("data", (chunk: Buffer | string) => {
      if (refused) return;
      const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      size += bytes.length;
      if (size > limit) refuse();
      else chunks.push(bytes);
    });
    req.on("end", () => {
      if (refused) return;
      try {
        accept(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new PreviewError("invalid_json", "Invalid JSON."));
      }
    });
    req.on("error", reject);
  });
}
