import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { closedPreviews, openPullRequests, prunePreviews } from "./prune-previews.mjs";

test("only previews of pull requests that aren't open are closed", () => {
  assert.deepEqual(
    closedPreviews(["pr-128", "pr-2", "pr-146", "pr-10", "badges", "pr-x", "pr-"], [146, 10]),
    ["pr-2", "pr-128"],
  );
  assert.deepEqual(closedPreviews(["pr-5"], []), ["pr-5"]);
});

test("pruning removes closed previews and keeps open ones and the rest of the site", () => {
  const site = mkdtempSync(join(tmpdir(), "prune-previews-"));
  try {
    for (const name of ["pr-1", "pr-2", "pr-3"]) {
      mkdirSync(join(site, "previews", name, "preview"), { recursive: true });
      writeFileSync(join(site, "previews", name, "preview", "index.html"), name);
    }
    writeFileSync(join(site, "previews", "README"), "not a preview");
    writeFileSync(join(site, "index.html"), "root");

    assert.deepEqual(prunePreviews(site, [2]), ["pr-1", "pr-3"]);
    assert.deepEqual(readdirSync(join(site, "previews")).sort(), ["README", "pr-2"]);
    assert.ok(existsSync(join(site, "index.html")));
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
});

test("pruning a site without previews removes nothing", () => {
  const site = mkdtempSync(join(tmpdir(), "prune-previews-"));
  try {
    assert.deepEqual(prunePreviews(site, []), []);
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
});

test("open pull requests are read across pages", async () => {
  const requests = [];
  const pages = [
    Array.from({ length: 100 }, (_, index) => ({ number: index + 1 })),
    [{ number: 101 }],
  ];
  const request = async (url, options) => {
    requests.push({ url, authorization: options.headers.authorization });
    return { ok: true, json: async () => pages[requests.length - 1] };
  };
  const open = await openPullRequests("owner/repo", "token", request);
  assert.equal(open.length, 101);
  assert.equal(open.at(-1), 101);
  assert.deepEqual(
    requests.map(({ url }) => new URL(url).searchParams.get("page")),
    ["1", "2"],
  );
  assert.ok(requests.every(({ url }) => url.includes("/repos/owner/repo/pulls?state=open")));
  assert.ok(requests.every(({ authorization }) => authorization === "Bearer token"));
});

test("a failed request stops pruning instead of treating every preview as closed", async () => {
  const request = async () => ({ ok: false, status: 403, statusText: "Forbidden" });
  await assert.rejects(openPullRequests("owner/repo", "token", request), /403 Forbidden/);
});
