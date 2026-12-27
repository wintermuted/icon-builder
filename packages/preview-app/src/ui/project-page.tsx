import { useState } from "react";
import { useTranslation } from "react-i18next";
import { appState } from "../app-state.js";
import {
  projectForAsset,
  normalizeProjectSteer,
  updateProjectFavoriteColor,
  normalizeProjectSlots,
  resolveSlotPreview,
} from "../project/model.js";
import { showToast } from "../app-shell.js";
import { errorMessage } from "../server-errors.js";
import { compareText } from "../i18n/format.js";
import { translateMessage } from "../i18n/markup.js";
import {
  EmptyState,
  EditorSidebar,
  Icon,
  ResponsiveGrid,
  StatusMessage,
} from "@wm-asset-workflows/ui-components";
import { ProjectSource, GroundingUpload } from "./project-sources.js";
import { FavoriteColors, ProjectIconColors } from "./project-colors.js";
import { ProjectHeader } from "./project-header.js";
import { ProjectAssets } from "./project-prompts.js";

/**
 * Shows a project's page: header, icon slots, steering sources, colors and assets.
 *
 * A project is found when it has manifest metadata or at least one asset; otherwise only the
 * header is shown.
 */
export function ProjectPage({ projectName }: { projectName: string }) {
  const { t } = useTranslation();
  const meta = appState.projectMetaByName.get(projectName);
  const assets = appState.assetData
    .filter((asset) => projectForAsset(asset) === projectName)
    .sort((a, b) => compareText(a.label, b.label));
  const found = !!meta || !!assets.length;
  const [steer, setSteer] = useState(() => normalizeProjectSteer(projectName));
  const [customColor, setCustomColor] = useState("#257375");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const updateColor = async (color: string, selected: boolean, custom = false) => {
    await updateProjectFavoriteColor(projectName, color, selected, custom);
    setSteer(normalizeProjectSteer(projectName));
  };
  const remove = async (color: string) => {
    try {
      await updateColor(color, false, steer.customColors.includes(color));
    } catch (error) {
      setStatus(errorMessage(error, t("project.favoriteColorFailed")));
    }
  };
  return (
    <section id="project-detail" className="project-detail-page">
      <ProjectHeader name={projectName} found={found} />
      {found && (
        <div className="project-workspace">
          <div className="project-workspace-assets">
            <details className="project-slots-section project-collapsible-card" open>
              <summary>
                <h4 id="project-slots-heading">{t("project.slotsHeading")}</h4>
                <Icon name="ChevronDown" />
              </summary>
              <div className="project-collapsible-body" aria-labelledby="project-slots-heading">
                <ResponsiveGrid id="project-icon-slots" className="project-icon-slots" gap="0.7rem">
                  {normalizeProjectSlots(projectName).map((slot) => {
                    const preview = resolveSlotPreview(slot);
                    const image = (
                      <img
                        className="icon-slot-image"
                        src={preview.src}
                        alt={t("project.slotPreviewAlt", { title: slot.title })}
                      />
                    );
                    return (
                      <article key={slot.id} className="icon-slot-card">
                        <div className="icon-slot-header">
                          <h5 translate={slot.customTitle ? "no" : undefined}>
                            {slot.customTitle ? <bdi>{slot.title}</bdi> : slot.title}
                          </h5>
                          <p className="icon-slot-usage">{slot.usage}</p>
                        </div>
                        <div className="icon-slot-body">
                          {preview.sourceType === "asset" || preview.sourceType === "src" ? (
                            preview.href ? (
                              <a href={preview.href} className="icon-slot-image-link">
                                {image}
                              </a>
                            ) : (
                              image
                            )
                          ) : preview.sourceType === "url" ? (
                            <a
                              href={preview.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              translate="no"
                              dir="ltr"
                            >
                              {preview.label}
                            </a>
                          ) : (
                            <EmptyState className="icon-slot-empty" compact>
                              {t("project.noSlotSource")}
                            </EmptyState>
                          )}
                          {slot.note && (
                            <p className="icon-slot-note" translate="no">
                              <bdi>{slot.note}</bdi>
                            </p>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </ResponsiveGrid>
              </div>
            </details>
          </div>
          <EditorSidebar
            side="right"
            label={t("project.guidance")}
            storageKey="wm-assets-project-guidance-sidebar-collapsed"
          >
            <div className="project-workspace-guidance">
              <details className="project-grounding-section project-collapsible-card" open>
                <summary>
                  <h4 id="project-grounding-heading">{t("project.groundingHeading")}</h4>
                  <Icon name="ChevronDown" />
                </summary>
                <div
                  className="project-collapsible-body"
                  aria-labelledby="project-grounding-heading"
                >
                  <p>{t("project.groundingDescription")}</p>
                  <GroundingUpload projectName={projectName} />
                  <EmptyState
                    id="project-steer-empty"
                    compact
                    className={`project-steer-empty${steer.notes.length || steer.sources.length ? " is-hidden" : ""}`}
                  >
                    {t("project.noSteering")}
                  </EmptyState>
                  <ul id="project-steer-notes" className="project-steer-notes">
                    {steer.notes.map((note, index) => (
                      <li key={index} translate="no">
                        <bdi>{note}</bdi>
                      </li>
                    ))}
                  </ul>
                  <ResponsiveGrid
                    id="project-steer-sources"
                    className="project-steer-sources"
                    gap="0.7rem"
                  >
                    {steer.sources.map((source, index) => (
                      <ProjectSource
                        key={source.src || index}
                        source={source}
                        projectName={projectName}
                        favorites={steer.favoriteColors}
                        onFavorite={updateColor}
                      />
                    ))}
                  </ResponsiveGrid>
                </div>
              </details>
              <details className="project-colors-section project-collapsible-card" open>
                <summary>
                  <h4 id="project-colors-heading">{t("project.colorsHeading")}</h4>
                  <Icon name="ChevronDown" />
                </summary>
                <div className="project-collapsible-body" aria-labelledby="project-colors-heading">
                  <div className="project-colors-header">
                    <form
                      id="project-custom-color-form"
                      className="project-custom-color-form"
                      onSubmit={async (event) => {
                        event.preventDefault();
                        setBusy(true);
                        setStatus(t("project.addingColor"));
                        try {
                          await updateColor(customColor.toUpperCase(), true, true);
                          setStatus("");
                          showToast(
                            translateMessage("project.colorAdded", {
                              color: customColor.toUpperCase(),
                            }),
                          );
                        } catch (error) {
                          setStatus(errorMessage(error, t("project.favoriteColorFailed")));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <input
                        id="project-custom-color-input"
                        type="color"
                        value={customColor}
                        aria-label={t("project.customColor")}
                        onChange={(event) => setCustomColor(event.target.value)}
                      />
                      <output
                        id="project-custom-color-value"
                        htmlFor="project-custom-color-input"
                        translate="no"
                      >
                        {customColor.toUpperCase()}
                      </output>
                      <button
                        type="submit"
                        className="btn btn-sm"
                        title={t("project.addCustomColor")}
                        disabled={busy}
                      >
                        <Icon name="Plus" />
                        {t("project.addColor")}
                      </button>
                    </form>
                  </div>
                  <FavoriteColors favorites={steer.favoriteColors} onRemove={remove} />
                  <StatusMessage
                    id="project-custom-color-status"
                    className="project-custom-color-status"
                  >
                    {status}
                  </StatusMessage>
                  <ProjectIconColors projectName={projectName} />
                </div>
              </details>
            </div>
          </EditorSidebar>
          <ProjectAssets
            key={projectName}
            project={meta || { name: projectName }}
            assets={assets}
          />
        </div>
      )}
    </section>
  );
}
