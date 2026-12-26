/**
 * The English text of the shared UI components. The app's English catalog includes it as its
 * `components` section, so the components translate with the rest of the app.
 */
export const components = {
  dialog: { close: "Close" },
  diagrams: {
    heading: "Markdown Diagram Specs",
    unavailable: "Diagrams unavailable: Mermaid failed to load. Reload the page to retry.",
    renderFailed: "This diagram couldn't be rendered: <detail>{{error}}</detail>",
    // What a screen reader calls each chart, in place of Mermaid's internal type.
    roleDescription: "diagram",
  },
  errorBoundary: {
    heading: "Preview failed",
    reload: "Reload preview",
  },
  fileDropzone: { label: "Drop files here or choose files" },
  inlineRename: {
    save: "Save",
    cancel: "Cancel",
  },
  promptCarousel: {
    empty: "No prompts available.",
    previous: "Previous sample prompt",
    next: "Next sample prompt",
    position: "{{position}} of {{total}}",
    copy: "Copy Prompt",
    copied: "Prompt copied.",
    copyFailed: "Copy failed. Select the prompt and copy it manually.",
  },
  reorder: {
    up: "Move {{label}} up",
    down: "Move {{label}} down",
  },
  stepper: {
    increase: "Increase {{label}}",
    decrease: "Decrease {{label}}",
  },
  sidebar: {
    expand: "Expand {{label}}",
    collapse: "Collapse {{label}}",
  },
  toast: { dismiss: "Dismiss notification" },
};
