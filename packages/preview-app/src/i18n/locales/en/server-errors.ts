/**
 * The English text for each preview server error code, keyed by the code in camelCase, and for a
 * request that couldn't reach the server.
 */
export default {
  serverError: "The preview server couldn't finish the request. Check its log for details.",
  invalidJson: "The preview server couldn't read the request.",
  invalidRequest: "The preview server rejected the request as malformed.",
  requestTooLarge:
    "The request is too large. The preview server accepts up to {{maximum, number(style: unit; unit: megabyte)}}.",
  invalidOrigin: "The canvas request came from an unexpected address. Reopen the canvas.",
  missingToken: "The canvas couldn't identify this panel. Reopen the canvas.",
  unknownPanel: "This canvas panel is no longer connected. Reopen the Icon Builder canvas.",
  unknownAction: "The canvas doesn't support that action.",
  editorBusy:
    "Save or discard unsaved canvas edits, and reconnect every open panel, before writing.",
  expiredRequest: "Editor synchronization expired. Retry after reconnecting.",
  invalidId: "Use an ID made of lowercase letters and digits, separated by single hyphens.",
  invalidSvg:
    "The SVG isn't valid. Use a complete, static SVG under 2 MB without scripts, event handlers, embedded HTML or external resources.",
  invalidPath: "The asset's source must be an SVG file inside assets/svg.",
  invalidAsset: "An asset needs a label and at least one size and theme variant.",
  assetNotFound: "No asset has the ID <name>{{assetId}}</name>.",
  duplicateAsset: "An asset with that ID already exists.",
  assetOpen:
    "This asset is already open in another canvas panel. Navigate that panel away or close it first.",
  revisionConflict: "The SVG changed on disk after it was opened. Reload it before saving.",
  invalidDraft: "The draft couldn't be kept because it's missing its SVG or revision.",
  unsavedDraft: "This asset has a recovered draft. Save or discard it in the canvas first.",
  partialWrite:
    "The change failed partway, and undoing it failed too. Check assets/svg and manifests/assets.json.",
  invalidProject: "Enter a project name of 1 to {{maximum, number}} characters.",
  invalidSlug: "Enter a directory slug made of lowercase letters, digits and hyphens.",
  projectNotFound: "There's no project named <name>{{project}}</name>.",
  duplicateProject: "A project with that name or directory already exists.",
  invalidImage: "Choose a PNG, JPEG, WebP or GIF image.",
  imageAnalysisFailed:
    "The image wasn't added because its colors couldn't be analyzed. Check that Python and Pillow are installed.",
  invalidImageName: "Enter an image name with at least one letter or digit.",
  sourceNotFound: "That steering image is no longer in this project.",
  invalidColor: "Choose a color in #RRGGBB format.",
  colorUnavailable:
    "<name>{{color}}</name> isn't in this project's image palettes or custom colors.",
  invalidOrganization:
    "This project's collections and tags are malformed. Repair them in manifests/assets.json.",
  invalidCollectionName: "Enter a collection name of 1 to {{maximum, number}} characters.",
  invalidTagName: "Enter a tag name of 1 to {{maximum, number}} characters.",
  collectionNotFound: "That collection is no longer in this project.",
  assetNotInProject: "That asset is no longer in this project.",
  tagNotFound: "That tag is no longer in this project.",
  duplicateCollection: "A collection named <name>{{name}}</name> already exists in this project.",
  duplicateTag: "A tag named <name>{{name}}</name> already exists in this project.",
  unreachable: "Couldn't reach the preview server. Check that it's running, then try again.",
};
