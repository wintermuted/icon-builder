// WCAG 1.4.12 text spacing: letter spacing 0.12em, word spacing 0.16em, line height 1.5 and
// paragraph spacing 2em. It widens text by more than the difference between fonts, so a layout that
// only just fits CI's narrower Linux fonts fails a reflow check that applies it, instead of
// overflowing on a reader's Windows or Mac.
const textSpacing = `* { letter-spacing: 0.12em !important; word-spacing: 0.16em !important;
  line-height: 1.5 !important; } p { margin-block-end: 2em !important; }`;

/**
 * Opens a browser context for a touch phone `width` CSS px wide and 740 high, whose pages all get
 * WCAG 1.4.12's text spacing.
 */
export async function newSpacedPhoneContext(browser, width) {
  const context = await browser.newContext({
    viewport: { width, height: 740 },
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript((css) => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = css;
      document.head.append(style);
    });
  }, textSpacing);
  return context;
}
