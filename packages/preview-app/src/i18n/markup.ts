import { nameEnd, nameStart, splitMessage } from "@wm-asset-workflows/ui-components";
import type { ParseKeys, TOptions } from "i18next";
import i18n from "./config.js";

/** Stands in for `<` in an interpolated value while the catalog's `<name>` tags are found. */
const lessThan = "\uFDD2";

/**
 * Interpolation options that keep each value apart from the catalog's markup: a value loses the
 * characters a message reserves, and its `<` is held aside, so a value such as a collection named
 * `A</name>B` can't open or close a name. A `{{- value}}` placeholder skips this, for a nested
 * catalog message whose `<name>` tags should count.
 */
const keepValuesApart = {
  escapeValue: true,
  escape: (value: string) => value.replace(/[\uFDD0-\uFDD2]/g, "").replaceAll("<", lessThan),
};

/**
 * Returns a catalog message in the active language, with the user data that its catalog text wraps
 * in `<name>` tags marked for {@link appendTranslation}, `StatusMessage` and `Toast` to show in a
 * `<bdi translate="no">`. Only the catalog's own tags mark names: tags in an interpolated value stay
 * as text.
 *
 * @param key - The catalog key, such as `"sources.favoriteAdded"`.
 * @param options - The values to interpolate and other `t()` options, such as `count`.
 */
export function translateMessage(key: ParseKeys, options?: TOptions): string {
  return String(i18n.t(key, { ...options, interpolation: keepValuesApart }))
    .replaceAll("<name>", nameStart)
    .replaceAll("</name>", nameEnd)
    .replaceAll(lessThan, "<");
}

/**
 * Returns a value wrapped in invisible first-strong isolates (U+2068 and U+2069), for translated
 * text that can't hold a `<bdi>`, such as a `title` attribute. A left-to-right value such as
 * `#C084FC` then keeps its order inside a right-to-left sentence.
 */
export function isolateValue(value: string): string {
  return `\u2068${value}\u2069`;
}

/** How a field's value reads: `auto` for a name or other text a person writes, `ltr` for code. */
export type FieldText = "auto" | "ltr";

/**
 * Returns the `dir` for a field that holds user data or code, so its value reads as written in a
 * right-to-left page. While the field is empty it returns `undefined`, so the caret and a translated
 * placeholder follow the page: Chrome draws an empty `dir="auto"` field left to right.
 *
 * @param value - The field's value.
 * @param text - `auto` for a name or other text a person writes, which then takes its own
 *   direction, or `ltr` for code such as an SVG ID. Defaults to `auto`.
 */
export function fieldDir(value: string, text: FieldText = "auto"): FieldText | undefined {
  return value ? text : undefined;
}

/**
 * Sets the `dir` of a field that React doesn't control, or that DOM code builds, from its value with
 * {@link fieldDir}. Call it on each `input` event and after setting the value from script.
 *
 * @param field - The field.
 * @param text - `auto` for a name or other text a person writes, `ltr` for code. Defaults to `auto`.
 */
export function updateFieldDir(
  field: HTMLInputElement | HTMLTextAreaElement,
  text: FieldText = "auto",
) {
  const dir = fieldDir(field.value, text);
  if (dir) field.dir = dir;
  else field.removeAttribute("dir");
}

/**
 * Appends a translated message to an element the way react-i18next's `<Trans>` renders markup, for
 * DOM code. Each name that {@link translateMessage} marks becomes a `<bdi translate="no">`, so an
 * SVG element name, a user's name or other code inside a sentence stays untranslated and keeps its
 * own direction in a right-to-left sentence. Everything is added as text, never parsed as HTML.
 *
 * @param parent - The element to append to.
 * @param text - A message from {@link translateMessage}, such as for
 *   `"Element {{number}} · <name>{{element}}</name>"`.
 */
export function appendTranslation(parent: Element, text: string) {
  for (const part of splitMessage(text)) {
    if (!part.name) {
      parent.append(part.text);
      continue;
    }
    const name = document.createElement("bdi");
    name.setAttribute("translate", "no");
    name.textContent = part.text;
    parent.append(name);
  }
}
