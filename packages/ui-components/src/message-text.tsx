import type { ReactNode } from "react";

/**
 * The character that starts a name in a translated message. It's a Unicode noncharacter, which
 * Unicode reserves for a program's own use, so catalog text and user data don't contain it.
 */
export const nameStart = "\uFDD0";
/** The character that ends a name that {@link nameStart} starts. */
export const nameEnd = "\uFDD1";

/** One run of a translated message. */
export interface MessagePart {
  /** The run's text. */
  text: string;
  /** Whether the run is user data, such as a name, path or color, that its catalog message marks. */
  name: boolean;
}

/**
 * Splits a translated message into runs of text and the names, paths and colors between
 * {@link nameStart} and {@link nameEnd}, where the app puts what its catalog message wraps in
 * `<name>` tags, such as `"<name>{{color}}</name> added to project favorites."`. A message
 * without names is one plain run. Tags in the text, including in user data, stay as text.
 */
export function splitMessage(text: string): MessagePart[] {
  const parts: MessagePart[] = [];
  const add = (run: string, name: boolean) => {
    const clean = run.replace(/[\uFDD0\uFDD1]/g, "");
    if (clean || name) parts.push({ text: clean, name });
  };
  let start = 0;
  for (const match of text.matchAll(/\uFDD0([^\uFDD0\uFDD1]*)\uFDD1/g)) {
    add(text.slice(start, match.index), false);
    add(match[1], true);
    start = match.index + match[0].length;
  }
  add(text.slice(start), false);
  return parts.length ? parts : [{ text: "", name: false }];
}

/**
 * Returns a translated message as React content, with each run that {@link splitMessage} marks as
 * a name in a `<bdi translate="no">`, so page translation leaves the user's data alone and a
 * left-to-right value such as `#C084FC` keeps its order in a right-to-left sentence.
 */
export function renderMessage(text: string): ReactNode {
  const parts = splitMessage(text);
  if (parts.length === 1 && !parts[0].name) return parts[0].text;
  return parts.map((part, index) =>
    part.name ? (
      <bdi key={index} translate="no">
        {part.text}
      </bdi>
    ) : (
      part.text
    ),
  );
}
