import type { Page } from "playwright";

/** A value that a right-to-left page draws in a different order from how it's written. */
export interface ReorderedValue {
  /** The value as written, without the pseudo-locale's marks. */
  value: string;
  /** The value's characters in the order they're drawn, left to right, a line at a time. */
  drawn: string;
  /**
   * Where the value is: `text`, `document title`, `value` for what a form field shows, or the
   * attribute it's in, such as `title`.
   */
  in: string;
  /** The text the value is in, without the pseudo-locale's marks. */
  context: string;
}

/**
 * Returns the values on the page that aren't drawn in the order they're written. Every value here
 * is English, a code or a number, so on its own it reads left to right. In `en-Arab`, a value the
 * app doesn't isolate moves as it would in Arabic, such as `#C084FC` drawn as `C084FC#`.
 *
 * It compares where each of a value's characters is drawn, a line at a time, for two kinds of value:
 *
 * - the values a catalog message interpolates, which the pseudo-locales mark with U+E007B before
 *   each value and U+E007D after it. A value holding translated text, which has right-to-left words
 *   of its own, is skipped; the values inside it are compared.
 * - text the app writes without a message, such as a name or a code in an element of its own. In
 *   `en-Arab` every catalog word is overridden right to left, so a text node with a letter or digit
 *   and no override or mark is the app's own.
 *
 * It looks at visible text, outside SVG, which Mermaid lays out itself; at the `title` and
 * `placeholder` of visible elements and the document title, which the browser draws as plain text
 * on one line in the element's direction; and at what visible text fields and `<select>`s show,
 * which the browser draws the same way, but with the field's own `unicode-bidi`, or a select's
 * selected option's, so `dir="auto"` takes its direction from the value.
 *
 * @param page - A Playwright page showing a pseudo-locale.
 * @returns The reordered values. Empty when every value reads as written.
 */
export function findReorderedValues(page: Page): Promise<ReorderedValue[]> {
  return page.evaluate(() => {
    const value = /\u{E007B}([^\u{E007B}\u{E007D}]*)\u{E007D}/gu;
    // Formatting characters that aren't drawn: marks, overrides, isolates and spaces.
    const invisible = /[\s\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069\u{E007B}\u{E007D}]/u;
    // The marks en-Arab puts around each translated word.
    const translated = /[\u202E\u061C]/;
    const unmarked = (text: string) =>
      text.replace(/[\u{E007B}\u{E007D}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, "");
    const reordered: ReorderedValue[] = [];

    // Returns how `written`, at `start` in `text`, is drawn, or nothing when it's drawn in order.
    const misdrawn = (text: Text, start: number, written: string) => {
      // Each drawn character, in written order, grouped into the lines it's drawn on.
      const lines: { char: string; x: number }[][] = [];
      let bottom = -Infinity;
      for (let at = 0; at < written.length;) {
        const char = String.fromCodePoint(written.codePointAt(at) ?? 0);
        if (!invisible.test(char)) {
          const range = document.createRange();
          range.setStart(text, start + at);
          range.setEnd(text, start + at + char.length);
          const rect = [...range.getClientRects()].find((box) => box.width > 0 && box.height > 0);
          if (rect) {
            if (rect.top + rect.height / 2 > bottom) lines.push([]);
            bottom = Math.max(bottom, rect.bottom);
            lines.at(-1)?.push({ char, x: rect.left + rect.width / 2 });
          }
        }
        at += char.length;
      }
      const inOrder = lines.map((line) => line.map(({ char }) => char).join("")).join("|");
      const drawn = lines
        .map((line) =>
          line
            .toSorted((a, b) => a.x - b.x)
            .map(({ char }) => char)
            .join(""),
        )
        .join("|");
      return drawn === inOrder ? undefined : drawn;
    };

    const compare = (text: Text, where: string) => {
      const context = unmarked(text.data).replace(/\s+/g, " ").trim().slice(0, 80);
      if (!text.data.includes("\u{E007B}")) {
        if (translated.test(text.data) || !/[\p{L}\p{N}]/u.test(text.data)) return;
        const drawn = misdrawn(text, 0, text.data);
        if (drawn) reordered.push({ value: context, drawn, in: where, context });
        return;
      }
      for (const match of text.data.matchAll(value)) {
        const written = match[1] ?? "";
        if (translated.test(written)) continue;
        const drawn = misdrawn(text, (match.index ?? 0) + "\u{E007B}".length, written);
        if (drawn) reordered.push({ value: unmarked(written), drawn, in: where, context });
      }
    };

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (!node.parentElement?.closest("svg")) compare(node as Text, "text");

    // The browser draws a tooltip, a placeholder, a field's value or the document title as plain
    // text, in the direction of its element. Inside a field, the field's `unicode-bidi` applies too.
    const probe = document.createElement("div");
    probe.style.cssText = "position: fixed; top: 0; inset-inline-start: 0; white-space: pre;";
    probe.style.visibility = "hidden";
    document.body.append(probe);
    const drawPlain = (text: string, element: Element, where: string, inside = false) => {
      const style = getComputedStyle(element);
      probe.dir = style.direction;
      probe.style.unicodeBidi = inside ? style.unicodeBidi : "";
      probe.textContent = text;
      if (probe.firstChild) compare(probe.firstChild as Text, where);
    };
    const shown = (element: Element) => element.checkVisibility() && !element.closest("svg");
    // Field types that show their value as text.
    const textTypes = new Set(["text", "search", "url", "email", "tel", "number"]);
    try {
      for (const attribute of ["title", "placeholder"]) {
        for (const element of document.querySelectorAll(`[${attribute}]`)) {
          if (!shown(element)) continue;
          drawPlain(
            element.getAttribute(attribute) ?? "",
            element,
            attribute,
            attribute === "placeholder",
          );
        }
      }
      for (const field of document.querySelectorAll("input, textarea, select")) {
        if (!shown(field)) continue;
        if (field instanceof HTMLSelectElement) {
          // A select draws its selected option in the option's direction.
          const option = field.selectedOptions[0];
          if (option) drawPlain(option.text, option, "value", true);
        } else if (
          field instanceof HTMLTextAreaElement ||
          (field instanceof HTMLInputElement && textTypes.has(field.type))
        )
          drawPlain(field.value, field, "value", true);
      }
      drawPlain(document.title, document.documentElement, "document title");
    } finally {
      probe.remove();
    }
    return reordered;
  });
}
