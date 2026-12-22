import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, realpath, lstat } from "node:fs/promises";
import { resolve } from "node:path";
import type { ServerResponse } from "node:http";
import { readManifest } from "./manifest.js";
import { CanvasFault, CanvasFiles, replaceFile, slug } from "./canvas-files.js";
import { assetProjectKey } from "./projects.js";

/** An open canvas panel and its connection to the server. */
interface Panel {
  /** The secret the panel sends with each request to identify itself. */
  token: string;
  /** The ID of the asset open in the panel, or `undefined` if none is. */
  assetId?: string;
  /** The panel's server-sent event stream, or `undefined` while it is disconnected. */
  stream?: ServerResponse;
  /**
   * The write the server is waiting for the panel to confirm, or `undefined` if there is none.
   * `accept` is called with `true` if the panel has no unsaved edits.
   */
  pending?: { id: string; accept: (clean: boolean) => void };
}

/**
 * Returns the manifest's projects, plus a `{ name }` entry for each project that assets refer
 * to but the manifest doesn't list, keyed by {@link assetProjectKey}.
 */
function catalogProjects(manifest) {
  const projects = new Map<string, { name: string }>(
    manifest.projects.map((project) => [project.name, project]),
  );
  for (const asset of manifest.assets) {
    const name = assetProjectKey(asset);
    if (!projects.has(name)) projects.set(name, { name });
  }
  return [...projects.values()];
}

/**
 * Tracks open canvas panels and coordinates their access to the repository's assets.
 *
 * Writes run one at a time, and only after every connected panel confirms it has no unsaved
 * edits.
 */
export class CanvasService {
  /** The open panels, keyed by the instance ID the host gave each one. */
  panels = new Map<string, Panel>();
  /** The store used to read and write assets and projects. */
  files: CanvasFiles;
  /** The preview server's origin, such as `http://127.0.0.1:4178`. Set by the host. */
  origin = "";
  /** A random ID for this service instance, sent to panels so they can detect a restart. */
  generation = randomUUID();
  private queue: Promise<unknown> = Promise.resolve();

  /**
   * Creates a canvas service for a repository.
   *
   * @param root - The repository root that holds `manifests/assets.json` and `assets/svg/`.
   */
  constructor(public root: string) {
    this.files = new CanvasFiles(root);
  }

  /** Runs work after all work queued before it has settled, and returns its result. */
  serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work);
    this.queue = next.catch(() => {});
    return next;
  }

  /**
   * Returns the open panel with a token.
   *
   * @throws `CanvasFault` with code `unknown_panel` (403) if no open panel has the token.
   */
  panel(token: string) {
    const panel = [...this.panels.values()].find((item) => item.token === token);
    if (!panel) throw new CanvasFault("unknown_panel", "Reopen the Icon Builder canvas.", 403);
    return panel;
  }

  /** Sends an event to a panel as JSON, if the panel is connected. */
  event(panel: Panel, event: object) {
    panel.stream?.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  /**
   * Opens a panel's server-sent event stream on a response, replacing any earlier stream.
   *
   * Sends a `connected` event, then a heartbeat every 10 seconds. When the stream closes, any
   * write waiting on the panel treats it as having unsaved edits.
   *
   * @throws `CanvasFault` with code `unknown_panel` (403) if no open panel has the token.
   */
  connect(token: string, response: ServerResponse) {
    const panel = this.panel(token);
    panel.stream?.end();
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    });
    panel.stream = response;
    this.event(panel, {
      type: "connected",
      generation: this.generation,
      preparing: Boolean(panel.pending),
    });
    const timer = setInterval(() => response.write(": heartbeat\n\n"), 10000);
    response.on("close", () => {
      clearInterval(timer);
      if (panel.stream === response) {
        panel.stream = undefined;
        panel.pending?.accept(false);
      }
    });
  }

  /**
   * Runs a write once every open panel confirms it has no unsaved edits.
   *
   * Queues behind other writes, then sends each panel a `prepare` event and waits up to
   * 5 seconds for it to {@link acknowledge}. Afterwards, whether the work ran or not, sends
   * every panel a `release` event saying whether files changed.
   *
   * @param work - The write to run.
   * @param options - `savingToken` is the panel whose save this is, `requesterToken` the panel
   *   that asked for the write, and `changed` reports whether the work changed any files.
   *   Without `changed`, the work is assumed to have changed files if it succeeded.
   * @returns The result of `work`.
   * @throws `CanvasFault` with code `editor_busy` (409) if a panel is disconnected, has unsaved
   *   edits or doesn't answer in time.
   */
  async guarded<T>(
    work: () => Promise<T>,
    options: { savingToken?: string; requesterToken?: string; changed?: () => boolean } = {},
  ) {
    return this.serial(async () => {
      let changed = false;
      try {
        const checks = [...this.panels.values()].map(
          (panel) =>
            new Promise<boolean>((accept) => {
              if (!panel.stream || panel.stream.destroyed) return accept(false);
              const id = randomUUID();
              const timer = setTimeout(() => accept(false), 5000);
              panel.pending = {
                id,
                accept: (clean) => {
                  clearTimeout(timer);
                  accept(clean);
                },
              };
              this.event(panel, {
                type: "prepare",
                id,
                saving: panel.token === options.savingToken,
              });
            }),
        );
        if ((await Promise.all(checks)).some((clean) => !clean))
          throw new CanvasFault(
            "editor_busy",
            "Save or discard unsaved canvas edits, and reconnect every open panel, before writing.",
            409,
          );
        const result = await work();
        changed = options.changed?.() ?? true;
        return result;
      } finally {
        for (const panel of this.panels.values()) {
          panel.pending = undefined;
          this.event(panel, {
            type: "release",
            changed,
            saving: panel.token === options.savingToken,
            requesting: panel.token === options.requesterToken,
          });
        }
      }
    });
  }

  /**
   * Records a panel's answer to a `prepare` event.
   *
   * @param token - The panel's token.
   * @param input - The ID of the `prepare` event, and whether the panel has no unsaved edits.
   * @returns An empty object.
   * @throws `CanvasFault` with code `expired_request` (409) if the panel isn't waiting on a
   *   request with that ID.
   */
  acknowledge(token: string, input: { id: string; clean: boolean }) {
    const pending = this.panel(token).pending;
    if (!pending || pending.id !== input.id)
      throw new CanvasFault(
        "expired_request",
        "Editor synchronization expired. Retry after reconnecting.",
        409,
      );
    pending.accept(input.clean === true);
    return {};
  }

  /**
   * Returns the absolute path of an asset's draft file in `outputs/canvas/drafts/`.
   *
   * Creates the drafts directory if it is missing. The file itself may not exist.
   *
   * @throws `CanvasFault` with code `invalid_id` if the ID is not kebab-case.
   * @throws `CanvasFault` with code `invalid_path` if a directory on the way, or the draft
   *   file, is a symbolic link.
   */
  async draftPath(id: string) {
    const filename = `${slug(id)}.json`;
    let directory = await realpath(this.root);
    for (const segment of ["outputs", "canvas", "drafts"]) {
      directory = resolve(directory, segment);
      await mkdir(directory).catch((error) => {
        if (error.code !== "EEXIST") throw error;
      });
      const entry = await lstat(directory);
      if (entry.isSymbolicLink() || !entry.isDirectory())
        throw new CanvasFault(
          "invalid_path",
          "Canvas drafts require ordinary worktree directories.",
        );
    }
    const path = resolve(directory, filename);
    try {
      if ((await lstat(path)).isSymbolicLink())
        throw new CanvasFault("invalid_path", "Canvas draft files cannot be symbolic links.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    return path;
  }

  /**
   * Reads an asset's unsaved canvas draft.
   *
   * @returns The draft's `svg` and the `revision` it was based on, or `null` if there is none.
   */
  async readDraft(id: string) {
    try {
      return JSON.parse(await readFile(await this.draftPath(id), "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return null;
    }
  }

  /**
   * Marks an asset as open in a panel, so no other panel can open it.
   *
   * @throws `CanvasFault` with code `unknown_panel` (403) if no open panel has the token.
   * @throws `CanvasFault` with code `asset_open` (409) if another panel has the asset open.
   */
  claim(token: string, id: string) {
    const panel = this.panel(token);
    if ([...this.panels.values()].some((other) => other !== panel && other.assetId === id))
      throw new CanvasFault(
        "asset_open",
        "This asset is already open in another canvas panel. Navigate that panel away or close it first.",
        409,
      );
    panel.assetId = id;
  }

  /**
   * Saves or discards an asset's unsaved canvas draft.
   *
   * @param input - The asset ID, and either `discard: true` or the draft `svg` (under 2 MB)
   *   with the `revision` it was based on.
   * @param token - The panel saving the draft, which then claims the asset. Leave it out to
   *   skip the claim.
   * @returns An empty object.
   * @throws `CanvasFault` with code `asset_not_found` (404) if the asset isn't registered.
   * @throws `CanvasFault` with code `invalid_draft` if the SVG or revision is missing or the
   *   SVG is too large.
   */
  async draft(
    input: { id: string; svg?: string; revision?: string; discard?: boolean },
    token?: string,
  ) {
    if (token) this.claim(token, input.id);
    await this.files.read(input.id);
    const path = await this.draftPath(input.id);
    if (input.discard) {
      await unlink(path).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    } else {
      if (
        typeof input.svg !== "string" ||
        Buffer.byteLength(input.svg) > 2 * 1024 * 1024 ||
        typeof input.revision !== "string"
      )
        throw new CanvasFault(
          "invalid_draft",
          "Draft needs SVG content and its original revision.",
        );
      await replaceFile(path, JSON.stringify({ svg: input.svg, revision: input.revision }));
    }
    return {};
  }

  /**
   * Runs a canvas action requested by the host.
   *
   * Actions:
   * - `open`: registers the panel `input.instanceId` if new and returns the `url` to show in
   *   it, opened on `input.assetId`, `input.project` or the logo list.
   * - `close`: forgets the panel `input.instanceId` and ends its stream.
   * - `list_projects`, `list_assets` (optionally for `input.project`) and `read_asset`.
   * - `save_asset`, `create_asset` and `create_project`: run through {@link guarded}.
   *   `save_asset` fails while the asset has a recovered draft.
   *
   * @param method - The action name.
   * @param input - The action's arguments.
   * @returns The action's result.
   * @throws `CanvasFault` with code `unknown_action` (404) for an unknown action, and the
   *   errors of the underlying operation otherwise.
   */
  async invoke(method: string, input) {
    if (method === "open") {
      return this.serial(async () => {
        const manifest = await readManifest(this.root);
        let hash = "#logos";
        if (input.assetId) {
          if (!manifest.assets.some((asset) => asset.id === input.assetId))
            throw new CanvasFault("asset_not_found", `Unknown asset: ${input.assetId}`, 404, {
              assetId: String(input.assetId),
            });
          hash = `#asset/${encodeURIComponent(input.assetId)}`;
        } else if (input.project) {
          if (!catalogProjects(manifest).some((project) => project.name === input.project))
            throw new CanvasFault("project_not_found", `Unknown project: ${input.project}`, 404, {
              project: String(input.project),
            });
          hash = `#project/${encodeURIComponent(input.project)}`;
        }
        if (!this.panels.has(input.instanceId))
          this.panels.set(input.instanceId, { token: randomUUID() });
        return {
          url: `${this.origin}/preview/index.html?canvas=1&panel=${this.panels.get(input.instanceId).token}${hash}`,
        };
      });
    }
    if (method === "close") {
      const panel = this.panels.get(input.instanceId);
      panel?.pending?.accept(false);
      panel?.stream?.end();
      this.panels.delete(input.instanceId);
      return {};
    }
    if (method === "list_projects")
      return { projects: catalogProjects(await readManifest(this.root)) };
    if (method === "list_assets") {
      const { assets } = await readManifest(this.root);
      return {
        assets: assets.filter(
          (asset) => !input.project || assetProjectKey(asset) === input.project,
        ),
      };
    }
    if (method === "read_asset") return this.files.read(input.id);
    if (["save_asset", "create_asset", "create_project"].includes(method))
      return this.guarded(async () => {
        const draftIds = method === "save_asset" ? [input.id] : [];
        for (const id of draftIds) {
          if (await this.readDraft(id))
            throw new CanvasFault(
              "unsaved_draft",
              "This asset has a recovered draft. Save or discard it in the canvas first.",
              409,
            );
        }
        if (method === "save_asset") return this.files.save(input);
        if (method === "create_asset") return this.files.create(input);
        return this.files.createProject(input);
      });
    throw new CanvasFault("unknown_action", `Unknown action: ${method}`, 404);
  }
}
