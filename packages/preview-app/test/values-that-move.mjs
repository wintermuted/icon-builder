// Names and codes that a right-to-left page moves unless the app isolates them. Digits and
// punctuation at either end take the direction of the text around them, so in right to left an
// unisolated "#1 Fixture Project!" is drawn as "!Fixture Project #1", and "#ABC123" as "ABC123#".
const project = "#1 Fixture Project!";
const renames = [
  ["Fixture Project", project],
  ["Editor fixture", "#1 Editor fixture!"],
  ["Other asset", "#2 Other asset!"],
  ["Reference", "#1 Reference!"],
  ["Fixture diagram", "#1 Fixture diagram!"],
  ["#112233", "#ABC123"],
  ["#778899", "#C084FC"],
];
/** The name of the fixture's tag that {@link serveValuesThatMove} serves. */
export const tag = "#3 tag!";
/** The name of the fixture's collection that {@link serveValuesThatMove} serves. */
export const collection = "#2 Collection!";
const organization = {
  collections: [{ id: "moves", name: collection, assetIds: ["fixture"], tags: [tag] }],
  tags: [tag],
  assetTags: { fixture: [tag] },
};

const rename = (text) => renames.reduce((text, [from, to]) => text.replaceAll(from, to), text);

/** Returns a preview path with the fixture's project renamed as {@link serveValuesThatMove} does. */
export const withValuesThatMove = (path) =>
  path.replaceAll("Fixture%20Project", encodeURIComponent(project));

/**
 * Serves the preview's fixture with names, a collection, a tag and colors that move in right to
 * left unless the app isolates them, so `findReorderedValues` sees each place the page shows them.
 */
export async function serveValuesThatMove(page) {
  const rewrite = (url, change) =>
    page.route(url, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: change(await response.text()) });
    });
  await rewrite("**/manifests/assets.json", (text) => {
    const manifest = JSON.parse(rename(text));
    for (const item of manifest.projects)
      if (item.name === project) item.organization = organization;
    return JSON.stringify(manifest);
  });
  await rewrite("**/assets/svg/*.svg", rename);
  await rewrite("**/preview/spec-index.json", rename);
}
