import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { root as workspaceRoot } from "./workflow-paths.js";

/** Options for {@link capturePreview}. */
export interface CapturePreviewOptions {
  /**
   * The repository root, which holds the built preview app and server. Defaults to the working
   * directory.
   */
  root?: string;
  /** The port the preview server listens on. Defaults to 4178. */
  port?: number;
  /** How long to wait for the preview server to answer, in milliseconds. Defaults to 30 seconds. */
  serverTimeout?: number;
}

/**
 * Waits until the preview server answers an HTTP request, whatever its status.
 *
 * @param server - The preview server's process.
 * @param url - A URL on the preview server.
 * @param timeout - How long to wait, in milliseconds.
 * @throws `Error` if the server exits, or doesn't answer within `timeout` milliseconds.
 */
async function waitForServer(server, url, timeout) {
  const deadline = Date.now() + timeout;
  while (server.exitCode === null && server.signalCode === null) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      await response.body?.cancel();
      return;
    } catch {
      if (Date.now() >= deadline)
        throw new Error(`The preview server didn't answer at ${url} within ${timeout} ms`);
      await delay(100);
    }
  }
  throw new Error(
    `The preview server exited (${server.exitCode ?? server.signalCode}) before it answered`,
  );
}

/** Loads the preview page at `url` in a theme and saves a full-page screenshot to `outputPath`. */
async function captureTheme(page, url, theme, outputPath) {
  await page.goto(`${url}?theme=${theme}`, { waitUntil: "domcontentloaded" });
  await page.locator("#logo-groups .logo-group").first().waitFor({ state: "visible" });
  await page.screenshot({ path: outputPath, fullPage: true });
}

/**
 * Starts the built preview server, saves light and dark screenshots of the preview page to
 * `outputs/screenshots/`, and stops the server.
 *
 * Rejects if the server exits or doesn't answer within `serverTimeout`, or if a capture fails. The
 * browser and server are stopped either way.
 */
export async function capturePreview({
  root = workspaceRoot,
  port = 4178,
  serverTimeout = 30_000,
}: CapturePreviewOptions = {}) {
  const outDir = join(root, "outputs", "screenshots");
  await mkdir(outDir, { recursive: true });

  const server = spawn(
    "node",
    ["dist/packages/preview-server/src/index.js", "--built", "--port", String(port), "--quiet"],
    {
      cwd: root,
      stdio: "ignore",
    },
  );

  try {
    const url = `http://localhost:${port}/preview/index.html`;
    await waitForServer(server, url, serverTimeout);

    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1024 } });
      await captureTheme(page, url, "light", join(outDir, "preview-light.png"));
      await captureTheme(page, url, "dark", join(outDir, "preview-dark.png"));
    } finally {
      await browser.close();
    }
    console.log("Wrote screenshots to outputs/screenshots/");
  } finally {
    server.kill("SIGTERM");
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  capturePreview().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
