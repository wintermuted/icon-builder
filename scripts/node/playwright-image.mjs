import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const lockfile = new URL("../../package-lock.json", import.meta.url);

// Written into the Playwright image when it's built; names the Playwright version it was built for.
const dockerInfo = "/ms-playwright/.docker-info";

export function lockedPlaywrightVersion() {
  return JSON.parse(readFileSync(lockfile, "utf8")).packages["node_modules/@playwright/test"]
    .version;
}

// CI's browser jobs run in this image. It already has the browsers for this Playwright version and
// their system libraries, so CI installs nothing through apt, which has stalled until the job limit.
export function playwrightImage(version = lockedPlaywrightVersion()) {
  return `mcr.microsoft.com/playwright:v${version}-noble`;
}

// The first step of each browser job: fails, naming the tag to use, unless the job runs in the
// image for the lockfile's Playwright. It runs before `npm ci`, so it uses only Node built-ins.
function main() {
  const locked = lockedPlaywrightVersion();
  if (!existsSync(dockerInfo)) {
    throw new Error(
      `${dockerInfo} is missing, so this job isn't running in the Playwright image. Run it in ${playwrightImage(locked)}.`,
    );
  }
  const image = JSON.parse(readFileSync(dockerInfo, "utf8"));
  console.log(
    `The job runs in ${image.dockerImageName}, and the lockfile has @playwright/test ${locked}.`,
  );
  if (image.driverVersion !== locked) {
    throw new Error(
      `Change the job container to ${playwrightImage(locked)}, to match the lockfile.`,
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
