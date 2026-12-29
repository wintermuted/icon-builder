/**
 * The English text for the site's landing page and 404 page, which the build generates from
 * `site/index.html` and `site/404.html`, and for the notice that replaces the old address's pages,
 * which `scripts/node/build-moved-site.mjs` generates from `site/moved.html`.
 */
export default {
  description:
    "Follow an SVG from a Copilot prompt to reproducible PNG exports and light and dark screenshots for review.",
  tagline: "Review SVG icons like code",
  openApp: "Open Icon Builder",
  languages: "Language",
  steps: {
    label: "How it works",
    prompt: {
      title: "Prompt",
      body: "Describe an icon to Copilot and get an editable SVG in the repository.",
    },
    preview: {
      title: "Preview",
      body: "Inspect and adjust the SVG in the browser, in light and dark themes.",
    },
    export: {
      title: "Export",
      body: "Generate PNG exports with deterministic sizes and file names.",
    },
    review: {
      title: "Review",
      body: "Capture light and dark screenshots to review alongside the change.",
    },
  },
  footer: {
    project: "A <0>Wintermuted</0> project",
    catalog: "Component catalog",
  },
  notFound: {
    title: "Page not found",
    body: "There's no page at this address. The link may be wrong, or the page may have moved.",
    home: "Go to the home page",
  },
  moved: {
    title: "This site has moved",
    body: "It's now at <0>{{host}}</0>. This address no longer gets updates.",
    link: "Open this page at the new address",
  },
};
