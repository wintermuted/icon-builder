import { watch } from "node:fs/promises";
import { join } from "node:path";

/**
 * Creates the state that holds back live reloads while the server changes files itself.
 *
 * @returns An object with `isSuppressed()`, which says whether reloads are held back;
 *   `suppressFor(milliseconds)`, which holds them back for a time; and `beginMutation()`, which
 *   holds them back until the function it returns is called.
 */
export function createReloadGuard() {
  let suppressUntil = 0;
  let activeMutations = 0;
  return {
    isSuppressed() {
      return activeMutations > 0 || Date.now() < suppressUntil;
    },
    suppressFor(milliseconds: number) {
      suppressUntil = Math.max(suppressUntil, Date.now() + milliseconds);
    },
    beginMutation() {
      activeMutations += 1;
      return () => {
        activeMutations -= 1;
      };
    },
  };
}

/**
 * Creates the live reload support that tells open preview pages to reload when files under
 * `preview/` or `manifests/` change.
 *
 * Reloads are skipped while the {@link createReloadGuard} methods, which the result includes,
 * hold them back.
 *
 * @returns The reload guard plus `clients`, the open event streams; `broadcast()`, which
 *   sends a reload to every client; `startWatchers()`, which starts watching the directories,
 *   logging changes unless `quiet` is set; and `connect(req, res)`, which opens an event
 *   stream for a `/~reload` request.
 */
export function createReloadSupport({ root, quiet }) {
  const clients = new Set<import("node:http").ServerResponse>();
  const guard = createReloadGuard();

  function broadcast() {
    if (guard.isSuppressed()) return;
    for (const res of clients) {
      try {
        res.write("data: reload\n\n");
      } catch {
        /* client already gone */
      }
    }
  }

  function startWatchers() {
    for (const dir of ["preview", "manifests"]) {
      (async () => {
        try {
          const watcher = watch(join(root, dir), { recursive: true });
          for await (const { filename } of watcher) {
            if (!quiet) console.log(`[reload] changed: ${dir}/${filename}`);
            broadcast();
          }
        } catch {
          /* directory may not exist */
        }
      })();
    }
  }

  return {
    clients,
    broadcast,
    ...guard,
    startWatchers,
    connect(req, res) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.write(": connected\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
    },
  };
}
