import i18n from "./config.js";

let cachedCollator: { language: string; collator: Intl.Collator } | undefined;

/** Returns the active language, the one the app shows, for `Intl` formatters. */
export function activeLanguage(): string {
  return i18n.resolvedLanguage ?? i18n.language;
}

/**
 * Compares two strings in the active language's sort order, for sorting text the reader sees.
 * @returns A negative number, zero or a positive number, as `Array.prototype.sort` expects.
 */
export function compareText(a: string, b: string): number {
  const language = activeLanguage();
  if (cachedCollator?.language !== language)
    cachedCollator = { language, collator: new Intl.Collator(language) };
  return cachedCollator.collator.compare(a, b);
}
