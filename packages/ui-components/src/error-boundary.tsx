import { Component, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** Shows the error card's heading, message and reload button. */
function PreviewFailure({ error }: { error: Error }) {
  const { t } = useTranslation();
  return (
    <main className="preview-content">
      <section className="card">
        <div className="card-header">
          <h3>{t("components.errorBoundary.heading")}</h3>
        </div>
        <div className="card-body">
          {/* The error's own message is diagnostic text from the code, which isn't translated. */}
          <p role="alert" translate="no">
            {error.message}
          </p>
          <button type="button" className="btn btn-sm" onClick={() => window.location.reload()}>
            {t("components.errorBoundary.reload")}
          </button>
        </div>
      </section>
    </main>
  );
}

/**
 * Shows its children, or an error card with a reload button if rendering them throws.
 *
 * The error is logged to the console.
 */
export class PreviewBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  /** The error that rendering the children threw, or `null` if none has. */
  state: { error: Error | null } = { error: null };

  /** Stores a rendering error in the state so the error card is shown. */
  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  /** Logs a rendering error to the console. */
  componentDidCatch(error: Error) {
    console.error("Preview rendering failed", error);
  }

  /** Renders the children, or the error card once an error was caught. */
  render() {
    if (!this.state.error) return this.props.children;
    return <PreviewFailure error={this.state.error} />;
  }
}
