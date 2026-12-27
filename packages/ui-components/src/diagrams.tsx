import { useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";

/** A Mermaid renderer, such as the `mermaid` module, that {@link Diagram} draws with. */
export interface MermaidRenderer {
  /** Applies a Mermaid configuration to later renders. */
  initialize(config: Record<string, unknown>): void;
  /**
   * Renders Mermaid source to SVG markup.
   *
   * @param id - The id to give the rendered diagram's `svg` element.
   * @param source - The Mermaid diagram source.
   * @returns The rendered SVG markup. Rejects if the source can't be rendered.
   */
  render(id: string, source: string): Promise<{ svg: string }>;
}

/** A Mermaid diagram read from a markdown spec. */
export interface DiagramSpec {
  /** The diagram's unique id, used as its React key. */
  id: string;
  /** The heading shown above the diagram. */
  title: string;
  /** The Mermaid source of the diagram. */
  code: string;
}

/**
 * Shows one Mermaid diagram, or a message with Mermaid's error if it fails to render.
 *
 * It re-renders when `id`, `code`, `theme` or `renderer` change. `theme` is the page theme;
 * `"dark"` uses Mermaid's dark theme and any other value its default theme. The chart's `svg` gets
 * a translated role description in place of Mermaid's internal diagram type, such as
 * `flowchart-v2`.
 */
export function Diagram({
  id,
  code,
  theme,
  renderer,
  labelledBy,
}: {
  id: string;
  code: string;
  theme: string;
  renderer: MermaidRenderer;
  /**
   * The id of the element that names the chart, usually its visible heading. It replaces the name
   * Mermaid gives the chart from the source's `accTitle`. An `accDescr` in the source still
   * describes it.
   */
  labelledBy?: string;
}) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  // Counts renders, so the effect that names the chart runs after each new `svg`.
  const [rendered, setRendered] = useState(0);
  const roleDescription = t("components.diagrams.roleDescription");
  useEffect(() => {
    let active = true;
    renderer.initialize({
      startOnLoad: false,
      securityLevel: "loose",
      // Without this, Mermaid leaves its own English error graphic at the end of the page.
      suppressErrorRendering: true,
      theme: theme === "dark" ? "dark" : "default",
    });
    renderer.render(id, code).then(
      ({ svg }) => {
        if (active && root.current) {
          root.current.innerHTML = svg;
          setError("");
          setRendered((count) => count + 1);
        }
      },
      (reason) => {
        console.error("Diagram rendering failed", reason);
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      },
    );
    return () => {
      active = false;
    };
  }, [id, code, theme, renderer]);
  useEffect(() => {
    const svg = root.current?.querySelector("svg");
    if (!svg) return;
    if (labelledBy) svg.setAttribute("aria-labelledby", labelledBy);
    svg.setAttribute("aria-roledescription", roleDescription);
  }, [rendered, labelledBy, roleDescription]);
  return (
    <>
      <div ref={root} className="mermaid" translate="no" />
      <p role="alert" hidden={!error}>
        {error && (
          <Trans
            t={t}
            i18nKey="components.diagrams.renderFailed"
            values={{ error }}
            components={{ detail: <bdi translate="no" /> }}
          />
        )}
      </p>
    </>
  );
}

/**
 * Shows a card with a grid of Mermaid diagrams.
 *
 * When `renderer` is `undefined` because Mermaid failed to load, it shows an error message
 * instead of the diagrams. `theme` is the page theme, passed to each {@link Diagram}.
 */
export function Diagrams({
  theme,
  diagrams,
  renderer,
}: {
  theme: string;
  diagrams: readonly DiagramSpec[];
  renderer?: MermaidRenderer;
}) {
  const { t } = useTranslation();
  return (
    <section id="diagrams" className="card">
      <div className="card-header">
        <h3>{t("components.diagrams.heading")}</h3>
      </div>
      <div className="card-body">
        {!renderer && diagrams.length > 0 && (
          <p role="alert">{t("components.diagrams.unavailable")}</p>
        )}
        <div id="diagram-grid" className="asset-grid">
          {renderer &&
            diagrams.map((item, index) => (
              <article key={item.id} className="asset-tile">
                <h3 id={`diagram-${index}-heading`} translate="no">
                  <bdi>{item.title}</bdi>
                </h3>
                <Diagram
                  id={`diagram-${index}`}
                  code={item.code}
                  theme={theme}
                  renderer={renderer}
                  labelledBy={`diagram-${index}-heading`}
                />
              </article>
            ))}
        </div>
      </div>
    </section>
  );
}
