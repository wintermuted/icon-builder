/** The English text for the app section. */
export default {
  documentTitle: "Icon Builder | Review SVG icons like code",
  // The document title of each page: the page, then the app.
  pageTitle: "{{page}} | {{app}}",
  // The page name of an asset or steering image, followed by its project.
  pageInProject: "{{name}} · {{project}}",
  productName: "Icon Builder",
  loading: "Loading preview...",
  loadFailed: "Preview failed",
  fileMissing: "Couldn't load <name>{{path}}</name>. The server responded with status {{status}}.",
  fileInvalid: "<name>{{path}}</name> isn't valid JSON.",
  loadFailedDetail: "The preview couldn't load its data: <detail>{{error}}</detail>",
  brandMarkAlt: "Wintermuted mark",
  primaryNavigation: "Primary navigation",
  nav: {
    home: "Home",
    about: "About",
  },
  viewSource: "View source on GitHub",
  // The footer link to the accessibility statement, an English page on GitHub.
  accessibility: "Accessibility",
  apps: "Apps",
  theme: {
    // {{theme}} is the toggle's visible text, which its accessible name has to contain.
    switchToDark: "Switch to {{theme}} theme",
    switchToLight: "Switch to {{theme}} theme",
    dark: "Dark",
    light: "Light",
  },
  copilotCanvas: {
    connecting: "Connecting to Icon Builder...",
    connected: "Connected to Copilot canvas.",
    disconnected:
      "Canvas disconnected. Copy recovery SVG before reopening if edits were not preserved.",
    draftPreserved: "Unsaved changes preserved. Save or discard before agent writes.",
    draftFailed: "Draft could not be preserved: {{message}}. Keep this panel open.",
    recovered: "Recovered unsaved changes. Save or discard before agent writes.",
    recoveredConflict:
      "Recovered draft conflicts with disk changes. Copy the draft before discarding it.",
    requestFailed: "Canvas request failed ({{status}}).",
    actionFailed: "The canvas couldn't finish that action. Keep this panel open and try again.",
    waitToSave: "Wait for the canvas to reconnect or finish writing.",
    copyRecovery: "Copy recovery SVG",
    noSvg: "No SVG is available to copy.",
    recoveryCopied: "Copied the in-memory SVG. Keep it safe before reopening the canvas.",
    recoveryCopyFailed:
      "Couldn't copy the recovery SVG. Allow clipboard access for this page, then try again.",
  },
};
