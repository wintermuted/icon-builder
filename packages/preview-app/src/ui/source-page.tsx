import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { appState } from "../app-state.js";
import {
  projectLabel,
  projectRouteHref,
  projectTranslate,
  resolveAssetPath,
} from "../project/model.js";
import {
  CodeBlock,
  Icon,
  PageHeader,
  PreviewSurface,
  SplitLayout,
  StatusMessage,
} from "@wm-asset-workflows/ui-components";

/**
 * Shows a project's steering source image with a prompt reference the user can copy, or a
 * not-found message when no image source has `sourcePath` as its `src`.
 */
export function SourcePage({
  projectName,
  sourcePath,
}: {
  projectName: string;
  sourcePath: string;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState("");
  const source = appState.projectMetaByName
    .get(projectName)
    ?.agentSteer?.sources?.find((item) => item.kind === "image" && item.src === sourcePath);
  const reference = source
    ? `Steering source: ${window.location.href}\nRepository file: ${source.src}`
    : window.location.href;
  const project = (
    <span translate={projectTranslate(projectName)}>{projectLabel(projectName)}</span>
  );
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      setStatus(t("sources.page.referenceCopied"));
    } catch {
      setStatus(t("sources.page.copyFailed"));
    }
  };
  return (
    <section id="source-detail" className="source-detail-page">
      <PageHeader
        className="project-detail-header"
        titleRowClassName="project-detail-title-row"
        title={
          !source ? (
            t("sources.page.notFound")
          ) : source.title ? (
            <span translate="no">{source.title}</span>
          ) : (
            t("sources.page.title")
          )
        }
        titleId="source-detail-title"
        navigation={
          <a
            id="source-project-link"
            href={projectRouteHref(projectName)}
            className="asset-back-link"
          >
            <Trans
              i18nKey="sources.page.backTo"
              values={{ name: projectLabel(projectName) }}
              components={[<span key="data" translate={projectTranslate(projectName)} />]}
            />
          </a>
        }
        actions={
          <a
            id="source-deep-link"
            className="project-deep-link"
            href={window.location.href}
            title={t("sources.page.deepLink")}
            aria-label={
              source?.title
                ? t("sources.page.deepLinkFor", { title: source.title })
                : t("sources.page.deepLink")
            }
          >
            <Icon name="Link" />
          </a>
        }
        meta={
          <p id="source-detail-meta" className="asset-detail-meta">
            {source ? (
              <>
                {project} ·{" "}
                <span translate="no" dir="ltr">
                  {source.src}
                </span>
              </>
            ) : (
              t("sources.page.missing")
            )}
          </p>
        }
      />
      <SplitLayout
        className="source-detail-layout"
        primarySize="1.4fr"
        secondarySize="0.8fr"
        secondaryMinWidth="260px"
      >
        <PreviewSurface
          className="source-detail-preview"
          maxImageHeight="70vh"
          imageWidth="100%"
          style={{ minHeight: 0 }}
        >
          {source && (
            <img
              id="source-detail-image"
              src={resolveAssetPath(source.src)}
              alt={source.alt || source.title || t("sources.page.imageAlt")}
              translate={source.alt || source.title ? "no" : undefined}
            />
          )}
        </PreviewSurface>
        <div className="source-detail-reference">
          <h4>{t("sources.page.promptReference")}</h4>
          <p>{t("sources.page.referenceHint")}</p>
          <CodeBlock id="source-prompt-reference" translate="no" dir="ltr">
            {reference}
          </CodeBlock>
          <button id="source-copy-reference" type="button" className="btn btn-sm" onClick={copy}>
            <Icon name="Copy" />
            {t("sources.page.copyReference")}
          </button>
          <StatusMessage id="source-copy-status" className="project-copy-status">
            {status}
          </StatusMessage>
        </div>
      </SplitLayout>
    </section>
  );
}
