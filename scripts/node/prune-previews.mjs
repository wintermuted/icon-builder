import { appendFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Returns the preview folder names, `pr-<number>`, whose pull requests aren't in `open`, in
// ascending number order. Other names are left alone.
export function closedPreviews(names, open) {
  const openNumbers = new Set(open.map(Number));
  return names
    .map((name) => ({ name, number: Number(/^pr-(\d+)$/.exec(name)?.[1]) }))
    .filter(({ number }) => Number.isInteger(number) && !openNumbers.has(number))
    .sort((a, b) => a.number - b.number)
    .map(({ name }) => name);
}

// Returns the numbers of the repository's open pull requests, from the REST API, a page at a time.
export async function openPullRequests(repository, token, request = fetch) {
  const numbers = [];
  for (let page = 1; ; page++) {
    const url = `https://api.github.com/repos/${repository}/pulls?state=open&per_page=100&page=${page}`;
    const response = await request(url, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
      },
    });
    if (!response.ok)
      throw new Error(
        `Listing open pull requests failed: ${response.status} ${response.statusText}`,
      );
    const pulls = await response.json();
    numbers.push(...pulls.map((pull) => pull.number));
    if (pulls.length < 100) return numbers;
  }
}

// Removes the previews under `site`'s previews/ folder whose pull requests aren't open, and returns
// their folder names.
export function prunePreviews(site, open) {
  const previews = join(site, "previews");
  if (!existsSync(previews)) return [];
  const folders = readdirSync(previews, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const removed = closedPreviews(folders, open);
  for (const name of removed) rmSync(join(previews, name), { recursive: true, force: true });
  return removed;
}

// Removes the previews of pull requests that aren't open from a gh-pages checkout, so a preview
// whose cleanup was missed or cancelled doesn't stay published. Writes the removed folders to the
// step's `removed` output, separated by spaces.
async function main() {
  const [site] = process.argv.slice(2);
  const { GITHUB_OUTPUT, GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;
  if (!site || !GITHUB_REPOSITORY || !GITHUB_TOKEN)
    throw new Error(
      "Usage: GITHUB_REPOSITORY=owner/repo GITHUB_TOKEN=... node prune-previews.mjs <gh-pages folder>",
    );
  const removed = prunePreviews(site, await openPullRequests(GITHUB_REPOSITORY, GITHUB_TOKEN));
  console.log(
    removed.length
      ? `Removed the previews of pull requests that aren't open: ${removed.join(", ")}.`
      : "Every preview belongs to an open pull request.",
  );
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `removed=${removed.join(" ")}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
