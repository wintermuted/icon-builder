import type { ReactNode } from "react";

/** One run of a translated message. */
export interface MessagePart {
  /** The run's text, without any tags. */
  text: string;
  /** Whether the catalog message wraps the run in `<name>` tags, as user data such as a name. */
  name: boolean;
}

/**
 * Splits a translated message into runs of text and the names, paths and colors that its catalog
 * message wraps in `<name>` tags, such as `"<name>{{color}}</name> added to project favorites."`.
 * A message without tags is one plain run. Nothing is parsed as HTML.
 */
export function splitMessage(text: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let start = 0;
  for (const match of text.matchAll(/<name>([\s\S]*?)<\/name>/g)) {
    if (match.index > start) parts.push({ text: text.slice(start, match.index), name: false });
    parts.push({ text: match[1], name: true });
    start = match.index + match[0].length;
  }
  if (start < text.length) parts.push({ text: text.slice(start), name: false });
  return parts;
}

/**
 * Returns a translated message as React content, with each run that {@link splitMessage} marks as
 * a name in a `translate="no"` span, so page translation leaves the user's data alone.
 */
export function renderMessage(text: string): ReactNode {
  const parts = splitMessage(text);
  if (parts.length === 1 && !parts[0].name) return parts[0].text;
  return parts.map((part, index) =>
    part.name ? (
      <span key={index} translate="no">
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );
}
