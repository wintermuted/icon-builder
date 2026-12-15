import { watch } from "node:fs/promises";
import { join } from "node:path";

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
