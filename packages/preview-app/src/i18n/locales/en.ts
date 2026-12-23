import { components } from "@wm-asset-workflows/ui-components/i18n";
import app from "./en/app.ts";
import home from "./en/home.ts";
import newProject from "./en/new-project.ts";
import project from "./en/project.ts";
import organization from "./en/organization.ts";
import prompts from "./en/prompts.ts";
import colors from "./en/colors.ts";
import sources from "./en/sources.ts";
import asset from "./en/asset.ts";
import editor from "./en/editor.ts";
import canvas from "./en/canvas.ts";
import serverErrors from "./en/server-errors.ts";
import landing from "./en/landing.ts";

/**
 * The English catalog, the source every other language is translated from. Each section lives in
 * its own module under `en/`, and `components` holds the shared UI components' text.
 */
const en = {
  components,
  app,
  home,
  newProject,
  project,
  organization,
  prompts,
  colors,
  sources,
  asset,
  editor,
  canvas,
  serverErrors,
  landing,
};

export default en;
