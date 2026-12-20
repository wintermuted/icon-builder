import process from "node:process";
import { extname, join, normalize } from "node:path";
import { readFile } from "node:fs/promises";

/**
 * Parses the preview server's command-line flags.
 *
 * @param argv - The arguments after the script name. Defaults to the process's arguments.
 * @returns The `port` from `--port <n>` (defaults to `4178`), whether `--quiet` turns off
 *   logging, and whether `--built` serves the preview app from `dist/preview-app`.
 */
export function parseServerArgs(argv = process.argv.slice(2)) {
  const portIndex = argv.indexOf("--port");
  return {
    port: portIndex >= 0 ? Number(argv[portIndex + 1]) : 4178,
    quiet: argv.includes("--quiet"),
    built: argv.includes("--built"),
  };
}

/**
 * Returns the preview server's settings: its repository root plus the {@link parseServerArgs}
 * flags.
 *
 * @param root - The repository root to serve. Defaults to the working directory.
 * @param argv - The command-line arguments. Defaults to the process's arguments.
 */
export function createServerConfig(root = process.cwd(), argv = process.argv.slice(2)) {
  return { root, ...parseServerArgs(argv) };
}

/** The `Content-Type` for each file extension the preview server serves, keyed with the dot. */
export const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".md": "text/markdown; charset=utf-8",
};

/**
 * The script added to served HTML pages that reloads the page when the server sends a reload
 * event on `/~reload`, or 2 seconds after the connection fails.
 */
export const RELOAD_SNIPPET = `<script>
(function(){
  var es = new EventSource('/~reload');
  es.onmessage = function(){ location.reload(); };
  es.onerror = function(){ setTimeout(function(){ location.reload(); }, 2000); };
})();
</script>`;

/**
 * Sends a file from the repository as the response to a request.
 *
 * `/` serves `/preview/index.html`. When `built` is `true`, files under `/preview/` other than
 * `spec-index.json` come from `dist/preview-app`. The reload snippet is inserted before
 * `</body>` in HTML files.
 *
 * @throws `Error` if the file can't be read, such as when it doesn't exist.
 */
export async function serveStaticFile(
  req,
  res,
  { root, built = false, reloadSnippet = RELOAD_SNIPPET },
) {
  const rawPath = (req.url || "/").split("?")[0];
  const requestPath = rawPath === "/" ? "/preview/index.html" : rawPath;
  const safePath = normalize(requestPath).replace(/^\.+/, "");
  const fileRoot =
    built &&
    safePath.replaceAll("\\", "/").startsWith("/preview/") &&
    !safePath.endsWith("spec-index.json")
      ? join(root, "dist/preview-app")
      : root;
  const filePath = join(fileRoot, safePath);
  const body = await readFile(filePath);
  const ext = extname(filePath).toLowerCase();
  const contentType = MIME[ext] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-cache" });
  res.end(
    ext === ".html" ? body.toString("utf-8").replace("</body>", `${reloadSnippet}</body>`) : body,
  );
}
