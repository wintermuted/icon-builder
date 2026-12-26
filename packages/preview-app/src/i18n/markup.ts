import { splitMessage } from "@wm-asset-workflows/ui-components";

/**
 * Appends translated text to an element the way react-i18next's `<Trans>` renders markup, for DOM
 * code. Each `<name>…</name>` in the text becomes a `<span translate="no">`, so an SVG element
 * name, a user's name or other code inside a sentence stays untranslated. Everything is added as
 * text, never parsed as HTML.
 *
 * @param parent - The element to append to.
 * @param text - Translated text whose catalog message wraps code in `<name>` tags, such as
 *   `"Element {{number}} · <name>{{element}}</name>"`.
 */
export function appendTranslation(parent: Element, text: string) {
  for (const part of splitMessage(text)) {
    if (!part.name) {
      parent.append(part.text);
      continue;
    }
    const name = document.createElement("span");
    name.setAttribute("translate", "no");
    name.textContent = part.text;
    parent.append(name);
  }
}
