import { findReorderedValues } from "./pseudo-locale-page.ts";

// Names and codes that a right-to-left page moves unless the app isolates them. Digits and
// punctuation at either end take the direction of the text around them, so in right to left an
// unisolated "#1 Fixture Project!" is drawn as "!Fixture Project #1", and "#ABC123" as "ABC123#".
/** The name {@link serveValuesThatMove} gives the fixture's project. */
export const project = "#1 Fixture Project!";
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
 * left unless the app isolates them, so the en-Arab page check, through `findReorderedValues`, and
 * {@link findReorderedFieldValues} see each place the page shows them.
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

/**
 * Returns the visible form fields whose value en-Arab draws in a different order from how it reads
 * isolated, as corpo's `findReorderedValues` reports them, with `in` set to `value` and `element`
 * naming the field. That check reads only what the page draws as text, so this draws each text
 * field's value, and each select's selected option, again as page text, with the direction,
 * `unicode-bidi` and font the browser draws it with, and checks those copies. A select draws its
 * selected option in the option's direction, so `dir="auto"` on an option counts.
 */
export async function findReorderedFieldValues(page) {
  const fields = await page.evaluate(() => {
    const textTypes = new Set(["text", "search", "url", "email", "tel", "number"]);
    const describe = (element) =>
      `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}${[...element.classList]
        .slice(0, 2)
        .map((name) => `.${name}`)
        .join("")}`;
    const names = [];
    for (const field of document.querySelectorAll("input, textarea, select")) {
      if (!field.checkVisibility() || field.closest("svg")) continue;
      const select = field instanceof HTMLSelectElement;
      const drawn = select ? field.selectedOptions[0] : field;
      const text = select
        ? drawn?.text
        : field instanceof HTMLTextAreaElement || textTypes.has(field.type)
          ? field.value
          : "";
      if (!drawn || !text) continue;
      const style = getComputedStyle(drawn);
      const copy = document.createElement("div");
      copy.id = `field-copy-${names.length}`;
      copy.dataset.fieldCopy = "";
      copy.style.cssText = "position: fixed; top: 0; inset-inline-start: 0; white-space: pre;";
      copy.style.direction = style.direction;
      copy.style.unicodeBidi = style.unicodeBidi;
      copy.style.font = getComputedStyle(field).font;
      copy.textContent = text;
      document.body.append(copy);
      names.push(describe(field));
    }
    return names;
  });
  try {
    return (await findReorderedValues(page)).flatMap((found) => {
      const index = /^div#field-copy-(\d+)$/.exec(found.element)?.[1];
      return index === undefined ? [] : [{ ...found, in: "value", element: fields[Number(index)] }];
    });
  } finally {
    await page.evaluate(() => {
      for (const copy of document.querySelectorAll("[data-field-copy]")) copy.remove();
    });
  }
}
