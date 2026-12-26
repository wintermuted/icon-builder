import i18n from "./i18n/config.js";
import { appState } from "./app-state.js";
import {
  assetModified,
  assetSvgDataCache,
  assetLayerEdits,
  assetViewBoxEdits,
  assetAccessibilityEdits,
  assetSourceSizeEdits,
  assetGroupEdits,
} from "./svg/editor-state.js";
import { errorMessage, fetchServer, LocalizedError, readServerResponse } from "./server-errors.js";
import { appendTranslation } from "./i18n/markup.js";

/** Whether the preview runs as the Copilot canvas panel, set by the `canvas=1` query parameter. */
export const isCopilotCanvas = new URLSearchParams(location.search).get("canvas") === "1";
const token = new URLSearchParams(location.search).get("panel") || "";
const sources = new Map<string, string>();
const revisions = new Map<string, string>();
let activeId = "";
let frozen = true;
let connected = false;
let draftFailure = "";
let saving = false;
let preparing = false;
let writingDraft: Promise<void> | undefined;
/** An unsaved SVG for an asset, written to the canvas server so it survives a reload. */
type Draft = {
  /** The asset ID. */
  id: string;
  /** The serialized SVG markup. */
  svg: string;
  /** The source revision the draft was made from, or `undefined` if it is not known. */
  revision: string | undefined;
};
let queuedDraft: Draft | undefined;
let lastSnapshot: Draft | undefined;
let assetVersion = 0;
let assetQueue: Promise<unknown> = Promise.resolve();
let notice: HTMLElement;
let statusText: HTMLElement;
let recovery: HTMLButtonElement;

/**
 * Shows a message in the canvas status notice and shows the recovery button while disconnected.
 *
 * @param message - The translated text to show. Names that `translateMessage` marks aren't
 *   translated.
 * @param error - Whether to announce the message as an alert. Defaults to `false`.
 */
function status(message: string, error = false) {
  if (!notice) return;
  statusText.replaceChildren();
  appendTranslation(statusText, message);
  statusText.setAttribute("role", error ? "alert" : "status");
  recovery.hidden = connected || !document.querySelector("#asset-primary-svg svg");
}

/** Makes the preview and its dialogs inert, or interactive again, and records the state. */
function freeze(value: boolean) {
  frozen = value;
  const root = document.getElementById("root");
  if (root) root.inert = value;
  for (const dialog of document.querySelectorAll<HTMLElement>("dialog, [role='dialog']"))
    dialog.inert = value;
}

/** Freezes the preview while disconnected, preparing for an agent write, or saving. */
function syncFreeze() {
  freeze(!connected || preparing || saving);
}

/**
 * Sends a request to the preview server and parses the JSON response.
 *
 * @param path - The server path.
 * @param input - The JSON body. When left out, sends a `GET` instead of a `POST`.
 * @returns The parsed response body.
 * @throws `LocalizedError` if the server can't be reached, or with the message for the server's
 *   error code if the response status is not OK.
 */
async function request(path: string, input?: object) {
  const response = await fetchServer(
    path,
    input
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }
      : undefined,
  );
  return readServerResponse(
    response,
    i18n.t("app.copilotCanvas.requestFailed", { status: response.status }),
  );
}

/**
 * Returns the SVG markup the canvas loaded or saved for a source path, or `undefined` outside the
 * canvas or when the source has not been loaded.
 */
export function canvasSource(source: string) {
  return isCopilotCanvas ? sources.get(source) : undefined;
}

/**
 * Queues the active asset's modified SVG as a draft, unless it is unchanged since the last
 * snapshot or a save is in progress.
 */
function snapshot() {
  if (saving) return;
  const svg = document.querySelector("#asset-primary-svg svg");
  const owner = document.getElementById("asset-primary-svg")?.dataset.assetId;
  if (!svg || !activeId || owner !== activeId || !assetModified.has(activeId)) return;
  const input = {
    id: activeId,
    svg: new XMLSerializer().serializeToString(svg),
    revision: revisions.get(activeId),
  };
  if (
    lastSnapshot?.id === input.id &&
    lastSnapshot.svg === input.svg &&
    lastSnapshot.revision === input.revision
  )
    return;
  lastSnapshot = input;
  queuedDraft = input;
  if (!writingDraft) startDraftWrite();
}

/** Starts writing queued drafts, and starts again if another draft is queued meanwhile. */
function startDraftWrite() {
  writingDraft = writeDrafts().finally(() => {
    writingDraft = undefined;
    if (queuedDraft) startDraftWrite();
  });
}

/** Writes queued drafts to the server one at a time and reports failures in the status notice. */
async function writeDrafts() {
  while (queuedDraft) {
    const input = queuedDraft;
    queuedDraft = undefined;
    try {
      await request("/~canvas/draft", input);
      draftFailure = "";
      if (activeId === input.id && !saving) status(i18n.t("app.copilotCanvas.draftPreserved"));
    } catch (error) {
      lastSnapshot = undefined;
      draftFailure = errorMessage(error, i18n.t("app.copilotCanvas.actionFailed"));
      status(i18n.t("app.copilotCanvas.draftFailed", { message: draftFailure }), true);
    }
  }
}

/** Waits until every queued draft has been written. */
async function flushDrafts() {
  while (writingDraft) await writingDraft;
}

/**
 * Runs asset work after earlier asset work finishes, so loads, releases and saves don't overlap.
 *
 * @returns A promise for the work's result. A failure doesn't stop later work from running.
 */
function queueAsset<T>(work: () => Promise<T>) {
  const next = assetQueue.then(work);
  assetQueue = next.catch(() => {});
  return next;
}

/**
 * Loads an asset and any recovered draft from the canvas server before the asset page shows it.
 *
 * Clears the asset's cached SVG data and local edits. Outside the canvas, resolves to `true`
 * without doing anything.
 *
 * @returns `true` if the asset is ready, or `false` if another asset was requested meanwhile.
 * @throws `Error` if an earlier draft could not be written.
 */
export async function prepareCanvasAsset(id: string) {
  if (!isCopilotCanvas) return true;
  const version = ++assetVersion;
  snapshot();
  return queueAsset(async () => {
    await flushDrafts();
    if (draftFailure) throw new LocalizedError(draftFailure);
    if (version !== assetVersion) return false;
    const data = await request(`/~canvas/asset?id=${encodeURIComponent(id)}`);
    if (version !== assetVersion) {
      await request("/~canvas/release", { id });
      return false;
    }
    activeId = id;
    lastSnapshot = undefined;
    revisions.set(id, data.draft?.revision ?? data.revision);
    sources.set(data.asset.source, data.draft?.svg ?? data.svg);
    assetSvgDataCache.delete(data.asset.source);
    assetLayerEdits.delete(id);
    assetViewBoxEdits.delete(id);
    assetAccessibilityEdits.delete(id);
    assetSourceSizeEdits.delete(id);
    assetGroupEdits.delete(id);
    if (data.draft) {
      assetModified.add(id);
      status(
        data.draft.revision === data.revision
          ? i18n.t("app.copilotCanvas.recovered")
          : i18n.t("app.copilotCanvas.recoveredConflict"),
        true,
      );
    } else {
      assetModified.delete(id);
      status(i18n.t("app.copilotCanvas.connected"));
    }
    return true;
  });
}

/** Saves a final draft of the active asset and tells the canvas server it is no longer open. */
export function releaseCanvasAsset() {
  if (!isCopilotCanvas) return;
  snapshot();
  const id = activeId;
  ++assetVersion;
  activeId = "";
  void queueAsset(async () => {
    await flushDrafts();
    if (id) await request("/~canvas/release", { id });
  }).catch((error) => {
    draftFailure = errorMessage(error, i18n.t("app.copilotCanvas.actionFailed"));
    status(draftFailure, true);
  });
}

/**
 * Saves an asset's SVG to disk through the preview server, freezing the preview meanwhile.
 *
 * @param id - The asset ID.
 * @param serialize - Returns the SVG markup to save.
 * @param onSaved - Called when the save succeeds, with the saved source path and new revision.
 * @returns The server's save result.
 * @throws `Error` if the canvas is disconnected, preparing or already saving, or if a draft could
 *   not be written.
 */
export async function saveCanvasAsset(
  id: string,
  serialize: () => string,
  onSaved: (result: { source: string; revision: string }) => void,
) {
  if (saving || preparing || !connected)
    throw new LocalizedError(i18n.t("app.copilotCanvas.waitToSave"));
  freeze(true);
  snapshot();
  saving = true;
  try {
    const svg = serialize();
    await flushDrafts();
    if (draftFailure) throw new LocalizedError(draftFailure);
    const result = await request("/~asset", { id, svg, expectedRevision: revisions.get(id) });
    revisions.set(id, result.revision);
    sources.set(appState.assetById.get(id).source, svg);
    onSaved(result);
    lastSnapshot = undefined;
    return result;
  } finally {
    saving = false;
    syncFreeze();
  }
}

/** Deletes the active asset's draft on the server and reloads the page. */
export async function discardCanvasDraft() {
  if (!activeId) return;
  await flushDrafts();
  await request("/~canvas/draft", { id: activeId, discard: true });
  assetModified.delete(activeId);
  location.reload();
}

/**
 * Sets up the preview to run as the Copilot canvas panel. Does nothing outside the canvas.
 *
 * Adds the status notice, adds the panel token to preview server requests, follows the host's
 * color mode, writes drafts when the SVG changes, and listens to the server's event stream to
 * freeze the preview while an agent writes.
 */
export function initializeCopilotCanvas() {
  if (!isCopilotCanvas) return;
  document.documentElement.dataset.copilotCanvas = "true";
  notice = document.createElement("aside");
  notice.className = "copilot-canvas-status";
  statusText = document.createElement("span");
  recovery = document.createElement("button");
  recovery.type = "button";
  recovery.className = "btn btn-sm";
  recovery.textContent = i18n.t("app.copilotCanvas.copyRecovery");
  recovery.onclick = () => {
    const svg = document.querySelector("#asset-primary-svg svg");
    if (!svg) return status(i18n.t("app.copilotCanvas.noSvg"), true);
    void navigator.clipboard
      .writeText(new XMLSerializer().serializeToString(svg))
      .then(() => status(i18n.t("app.copilotCanvas.recoveryCopied")))
      .catch(() => status(i18n.t("app.copilotCanvas.recoveryCopyFailed"), true));
  };
  notice.append(statusText, recovery);
  document.body.append(notice);
  status(i18n.t("app.copilotCanvas.connecting"));
  freeze(true);
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (url.origin === location.origin && url.pathname.startsWith("/~")) {
      const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
      headers.set("x-icon-canvas-token", token);
      return nativeFetch(input, { ...init, headers });
    }
    return nativeFetch(input, init);
  };
  const applyTheme = () => {
    const mode = document.documentElement.dataset.colorMode;
    const dark =
      mode === "dark" || (mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    window.dispatchEvent(new Event("canvas-theme"));
  };
  new MutationObserver(applyTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-color-mode", "data-dark-theme", "data-light-theme"],
  });
  applyTheme();
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      snapshot();
    });
  };
  new MutationObserver((records) => {
    const preview = document.getElementById("asset-primary-svg");
    if (records.some((record) => preview?.contains(record.target))) schedule();
  }).observe(document.getElementById("root"), {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  window.addEventListener("canvas-dirty", schedule);
  window.addEventListener("beforeunload", (event) => {
    if (assetModified.size) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  const events = new EventSource(`/~canvas/events?panel=${encodeURIComponent(token)}`);
  events.onerror = () => {
    connected = false;
    freeze(true);
    status(i18n.t("app.copilotCanvas.disconnected"), true);
  };
  events.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === "connected") {
      connected = true;
      preparing = data.preparing === true;
      syncFreeze();
      status(i18n.t("app.copilotCanvas.connected"));
    } else if (data.type === "prepare") {
      preparing = true;
      syncFreeze();
      snapshot();
      void flushDrafts()
        .then(async () => {
          await request("/~canvas/ack", {
            id: data.id,
            clean: !draftFailure && (data.saving || assetModified.size === 0),
          });
        })
        .catch((error) =>
          status(errorMessage(error, i18n.t("app.copilotCanvas.actionFailed")), true),
        );
    } else if (data.type === "release") {
      preparing = false;
      syncFreeze();
      if (data.changed && !data.requesting && !data.saving && !assetModified.size)
        location.reload();
    }
  };
  document.addEventListener(
    "keydown",
    (event) => {
      if (frozen) {
        event.stopImmediatePropagation();
        if (document.getElementById("root")?.contains(event.target as Node)) event.preventDefault();
      }
    },
    true,
  );
}
