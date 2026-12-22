/**
 * Appends translated text to an element the way react-i18next's `<Trans>` renders markup, for DOM
 * code. Each `<name>…</name>` in the text becomes a `<span translate="no">`, so an SVG element
 * name or other code inside a sentence stays untranslated. Everything is added as text, never
 * parsed as HTML.
 *
 * @param parent - The element to append to.
 * @param text - Translated text whose catalog message wraps code in `<name>` tags, such as
 *   `"Element {{number}} · <name>{{element}}</name>"`.
 */
export function appendTranslation(parent: Element, text: string) {
  let start = 0;
  for (const match of text.matchAll(/<name>([^<]*)<\/name>/g)) {
    if (match.index > start) parent.append(text.slice(start, match.index));
    const name = document.createElement("span");
    name.setAttribute("translate", "no");
    name.textContent = match[1];
    parent.append(name);
    start = match.index + match[0].length;
  }
  if (start < text.length) parent.append(text.slice(start));
}
