/** The placeholder the app's page uses for the site's address, in its canonical and `og:url` tags. */
export const SITE_URL_PLACEHOLDER = "{{siteUrl}}";

/**
 * Returns the site's address with a trailing slash, so page URLs resolve inside it.
 *
 * @param value - The `SITE_URL` deploy setting, such as `https://example.com/icons`. Empty or
 *   missing means the address isn't known.
 * @returns The address, or `undefined` when the setting is empty or missing.
 * @throws `Error` if the setting isn't an absolute `http` or `https` URL, or has a query or fragment.
 */
export function siteUrl(value: string | undefined): string | undefined {
  const setting = value?.trim();
  if (!setting) return undefined;
  let url: URL;
  try {
    url = new URL(setting);
  } catch {
    throw new Error(
      `SITE_URL must be an absolute URL, such as https://example.com/icons/: "${value}"`,
    );
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`SITE_URL must be an http or https URL: "${value}"`);
  }
  if (url.search || url.hash) {
    throw new Error(`SITE_URL can't have a query or fragment: "${value}"`);
  }
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return url.href;
}

/** Returns a URL escaped for an HTML attribute value. */
export function escapeUrl(url: string): string {
  return url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

/**
 * Returns HTML without the lines that hold `placeholder`, for tags that need the site's address
 * when it isn't known. Each such line must be one whole tag, or the placeholder alone.
 *
 * @throws `Error` if the placeholder is left anywhere else, such as in a tag over several lines.
 */
export function withoutLinesUsing(html: string, placeholder: string): string {
  const name = placeholder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const line = new RegExp(`^[ \\t]*(?:<[^<>\\n]*${name}[^<>\\n]*>|${name})[ \\t]*\\r?\\n`, "gm");
  const result = html.replace(line, "");
  if (result.includes(placeholder)) {
    throw new Error(`${placeholder} must be in a tag on a line of its own.`);
  }
  return result;
}

/**
 * Returns the app's page with each {@link SITE_URL_PLACEHOLDER} filled in with the site's address,
 * or, when the address isn't known, without the tags that use it.
 *
 * @param html - The page, such as `preview/index.html`.
 * @param url - The site's address from {@link siteUrl}, or `undefined` when it isn't known.
 */
export function withSiteUrl(html: string, url: string | undefined): string {
  return url === undefined
    ? withoutLinesUsing(html, SITE_URL_PLACEHOLDER)
    : html.replaceAll(SITE_URL_PLACEHOLDER, escapeUrl(url));
}
