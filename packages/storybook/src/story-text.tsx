import i18next from "i18next";
import { isValidElement } from "react";
import { useTranslation } from "react-i18next";
import {
  PSEUDO_LOCALES,
  pseudoLocalize,
  type PseudoLocale,
} from "../../preview-app/src/i18n/pseudo-locale.ts";

// Arg placeholders start with a word joiner, which no real text starts with.
const CATALOG_PREFIX = "\u2060catalog:";
const SAMPLE_PREFIX = "\u2060sample:";

/** The values a catalog message interpolates, such as a count or a label. */
type MessageValues = Record<string, string | number>;

/**
 * Returns the catalog message for a key, which the stories name as plain strings rather than the
 * app's typed keys.
 *
 * @param key - The catalog key, such as `asset.analysis.viewBox`.
 * @param values - The values the message interpolates.
 * @param language - The language to show it in.
 */
function translate(key: string, values: MessageValues | undefined, language: string): string {
  return (i18next.t as (key: string, options: object) => string)(key, {
    ...values,
    lng: language,
  });
}

/** Returns whether `language` is one of the pseudo-locales. */
function isPseudoLocale(language: string): language is PseudoLocale {
  return (Object.values(PSEUDO_LOCALES) as string[]).includes(language);
}

/**
 * Returns sample text the catalog doesn't have, such as an example asset name: pseudo-localized in
 * a pseudo-locale, and English otherwise.
 *
 * @param english - The English sample text, which may name values as `{{name}}`.
 * @param language - The language the story shows.
 * @param values - The values to put in place of each `{{name}}`, unchanged in every language
 *   because they stand for the user's data. Defaults to none.
 */
export function localizeSample(english: string, language: string, values?: MessageValues): string {
  const text = isPseudoLocale(language) ? pseudoLocalize(english, language) : english;
  return text.replace(/\{\{(\w+)\}\}/g, (placeholder, name: string) =>
    values && name in values ? String(values[name]) : placeholder,
  );
}

/**
 * Returns an arg placeholder that the preview replaces with the catalog message for `key` in the
 * language the story shows, so the arg follows the Locale toolbar menu.
 *
 * @param key - The catalog key, such as `asset.analysis.viewBox`.
 * @param values - The values the message interpolates. Defaults to none.
 */
export function catalogText(key: string, values?: MessageValues): string {
  return `${CATALOG_PREFIX}${JSON.stringify([key, values ?? {}])}`;
}

/**
 * Returns an arg placeholder for sample text the catalog doesn't have, which the preview
 * pseudo-localizes in the pseudo-locales.
 *
 * @param english - The English sample text.
 */
export function sampleText(english: string): string {
  return `${SAMPLE_PREFIX}${english}`;
}

/**
 * Returns story args with every {@link catalogText} and {@link sampleText} placeholder replaced by
 * text in `language`. Arrays and plain objects that hold a placeholder are copied; everything
 * else, including React elements, refs and objects such as Mermaid's API, is returned as it is.
 *
 * @param value - The args, or one arg.
 * @param language - The language the story shows.
 */
export function localizeArgs<T>(value: T, language: string): T {
  if (typeof value === "string") {
    if (value.startsWith(CATALOG_PREFIX)) {
      const [key, values] = JSON.parse(value.slice(CATALOG_PREFIX.length)) as [
        string,
        MessageValues,
      ];
      return translate(key, values, language) as T;
    }
    if (value.startsWith(SAMPLE_PREFIX))
      return localizeSample(value.slice(SAMPLE_PREFIX.length), language) as T;
    return value;
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => localizeArgs(item, language));
    return (items.some((item, index) => item !== value[index]) ? items : value) as T;
  }
  if (
    value !== null &&
    typeof value === "object" &&
    !isValidElement(value) &&
    !("$$typeof" in value) &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const entries = Object.entries(value);
    const localized = entries.map(([name, item]) => [name, localizeArgs(item, language)] as const);
    return (
      localized.some(([, item], index) => item !== entries[index][1])
        ? Object.fromEntries(localized)
        : value
    ) as T;
  }
  return value;
}

/**
 * Returns functions for the text a story renders itself: `t` for catalog messages and `sample` for
 * sample text the catalog doesn't have. Both follow the Locale toolbar menu.
 */
export function useStoryText(): {
  t: (key: string, values?: MessageValues) => string;
  sample: (english: string, values?: MessageValues) => string;
} {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return {
    t: (key, values) => translate(key, values, language),
    sample: (english, values) => localizeSample(english, language, values),
  };
}

/** Shows the catalog message for a key, in the language the story shows. */
export function CatalogText({
  messageKey,
  values,
}: {
  /** The catalog key, such as `editor.cancel`. */
  messageKey: string;
  /** The values the message interpolates. */
  values?: MessageValues;
}) {
  return useStoryText().t(messageKey, values);
}

/** Shows sample text the catalog doesn't have, in the language the story shows. */
export function SampleText({
  english,
}: {
  /** The English sample text. */
  english: string;
}) {
  return useStoryText().sample(english);
}
