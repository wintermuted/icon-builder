import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { activeLanguage } from "../i18n/format.js";
import { isolate } from "../i18n/isolate.js";
import { translateMessage } from "../i18n/markup.js";
import { sourceRouteHref, resolveAssetPath } from "../project/model.js";
import { showToast } from "../app-shell.js";
import {
  ActionGroup,
  FileDropzone,
  Icon,
  IconActionButton,
  InlineRename,
  PreviewCard,
  StatusMessage,
} from "@wm-asset-workflows/ui-components";
import type { SteeringSource } from "../types.js";
import { errorMessage, fetchServer, LocalizedError, readServerResponse } from "../server-errors.js";

/** Props for {@link ProjectSource}. */
interface Props {
  /** The steering source to show. */
  source: SteeringSource;
  /** The name of the project the source belongs to. */
  projectName: string;
  /** The project's favorite colors, as hex codes. */
  favorites: string[];
  /** Called when the user selects or deselects a palette color as a project favorite. */
  onFavorite(color: string, selected: boolean): Promise<void>;
}

/**
 * Shows a steering source as a card: text, a link, or an image with its palette.
 *
 * Image sources can be renamed, removed after a second click within 4 seconds, and deep-linked.
 * Renaming or removing posts to `/~grounding-source` and reloads the page on success.
 */
export function ProjectSource({ source, projectName, favorites, onFavorite }: Props) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(source.title || "");
  const [status, setStatus] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const title = source.title || t("sources.defaultTitle");
  const titleText = source.title ? <bdi translate="no">{source.title}</bdi> : title;
  const kind = (source.kind || "text").toLowerCase();
  const href = sourceRouteHref(projectName, source.src);
  useEffect(() => {
    if (!confirming) return;
    const timeout = window.setTimeout(() => setConfirming(false), 4000);
    return () => window.clearTimeout(timeout);
  }, [confirming]);
  const mutate = async (action: string) => {
    setBusy(true);
    setStatus(action === "rename" ? t("sources.renaming") : t("sources.removing"));
    try {
      const response = await fetchServer("/~grounding-source", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project: projectName,
          source: source.src,
          action,
          filename: action === "rename" ? name : undefined,
        }),
      });
      await readServerResponse(response, t("sources.updateFailed"));
      window.location.reload();
    } catch (error) {
      setStatus(errorMessage(error, t("sources.updateFailed")));
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.href).href);
      setStatus("");
      showToast(t("sources.linkCopied"));
    } catch {
      setStatus(t("sources.copyLinkFailed"));
    }
  };
  if (kind !== "image")
    return (
      <PreviewCard className="source-material-card" header={<h5>{titleText}</h5>}>
        {kind === "url" ? (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            translate={source.url ? "no" : undefined}
            dir={source.url ? "ltr" : undefined}
          >
            {source.url || t("sources.openUrl")}
          </a>
        ) : kind === "file" ? (
          <a
            href={resolveAssetPath(source.path || source.url || "")}
            translate={source.path || source.url ? "no" : undefined}
            dir={source.path || source.url ? "ltr" : undefined}
          >
            {source.path || source.url || t("sources.openFile")}
          </a>
        ) : (
          <p translate="no">
            <bdi>{source.text || null}</bdi>
          </p>
        )}
      </PreviewCard>
    );
  return (
    <PreviewCard
      className="source-material-card"
      header={
        <div className="source-material-header">
          <h5>
            <a href={href}>{titleText}</a>
          </h5>
          <ActionGroup className="source-material-actions" gap="0.2rem" wrap={false}>
            <IconActionButton
              className="source-material-action"
              icon="Link"
              label={t("sources.copyDeepLinkFor", { title })}
              title={t("sources.copyDeepLink")}
              onClick={copy}
            />
            <IconActionButton
              className="source-material-action"
              icon="Pencil"
              label={t("sources.renameTitle", { title })}
              title={t("sources.renameImage")}
              onClick={() => setEditing(true)}
            />
            <IconActionButton
              className={`source-material-action source-material-delete${confirming ? " is-confirming" : ""}`}
              icon="Trash2"
              disabled={busy}
              label={
                confirming
                  ? t("sources.confirmRemoveTitle", { title })
                  : t("sources.removeTitle", { title })
              }
              title={confirming ? t("sources.confirmRemoval") : t("sources.removeImage")}
              onClick={() => {
                if (confirming) void mutate("delete");
                else setConfirming(true);
              }}
            />
          </ActionGroup>
        </div>
      }
      preview={
        <a
          className="source-material-image-link"
          href={href}
          aria-label={t("sources.openSourcePage", { title })}
        >
          <img
            className="source-material-image"
            src={resolveAssetPath(source.src || source.url || "")}
            alt={source.alt || source.title || t("sources.imageAlt")}
            translate={source.alt || source.title ? "no" : undefined}
          />
        </a>
      }
    >
      {!!source.palette?.length && (
        <div className="source-material-palette">
          <p className="source-material-palette-label">{t("sources.projectFavorites")}</p>
          <div className="source-material-swatches">
            {source.palette
              .filter((entry) => /^#[0-9A-F]{6}$/i.test(entry.hex))
              .slice(0, 10)
              .map((entry) => {
                const color = entry.hex.toUpperCase(),
                  selected = favorites.includes(color);
                return (
                  <FavoriteSwatch
                    key={color}
                    color={color}
                    selected={selected}
                    percentage={entry.percentage || 0}
                    onFavorite={onFavorite}
                  />
                );
              })}
          </div>
        </div>
      )}
      <InlineRename
        className="source-material-editor"
        open={editing}
        value={name}
        label={t("sources.imageName")}
        busy={busy}
        onValueChange={setName}
        onSubmit={(event) => {
          event.preventDefault();
          void mutate("rename");
        }}
        onCancel={() => {
          setEditing(false);
          setStatus("");
        }}
        inputProps={{ className: "wm-input source-material-name-input" }}
      />
      <StatusMessage className="source-material-status">{status}</StatusMessage>
    </PreviewCard>
  );
}

/**
 * Shows a palette color as a toggle that adds it to or removes it from the project favorites.
 *
 * `percentage` is the share of the image the color covers, from 0 to 100.
 */
function FavoriteSwatch({
  color,
  selected,
  percentage,
  onFavorite,
}: {
  color: string;
  selected: boolean;
  percentage: number;
  onFavorite: Props["onFavorite"];
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const share = new Intl.NumberFormat(activeLanguage(), {
    style: "percent",
    maximumFractionDigits: 2,
  }).format(percentage / 100);
  return (
    <button
      type="button"
      className="source-material-swatch"
      data-color={color}
      style={{ "--swatch-color": color } as React.CSSProperties}
      aria-pressed={selected}
      aria-label={
        selected
          ? t("sources.removeSwatch", { color, percentage: share })
          : t("sources.selectSwatch", { color, percentage: share })
      }
      // A native tooltip can't hold a <bdi>, so isolates keep the color's # first in right to left.
      title={t("sources.swatchTitle", { color: isolate(color), percentage: share })}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onFavorite(color, !selected);
          showToast(
            selected
              ? translateMessage("sources.favoriteRemoved", { color })
              : translateMessage("sources.favoriteAdded", { color }),
          );
        } catch (error) {
          showToast(errorMessage(error, t("project.favoriteColorFailed")));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Icon name="Check" />
    </button>
  );
}

/**
 * Lets the user upload steering images for a project, one request per file to
 * `/~grounding-image`, then reloads the page after all uploads succeed.
 */
export function GroundingUpload({ projectName }: { projectName: string }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState("");
  const timeout = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timeout.current), []);
  const upload = async (files: File[]) => {
    if (!files.length) return;
    setStatus(t("sources.uploading", { count: files.length }));
    try {
      for (const file of files) {
        const dataUrl = await new Promise<string>((accept, reject) => {
          const reader = new FileReader();
          reader.onload = () => accept(String(reader.result));
          reader.onerror = () => reject(new LocalizedError(t("sources.readFailed")));
          reader.readAsDataURL(file);
        });
        const response = await fetchServer("/~grounding-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ project: projectName, filename: file.name, dataUrl }),
        });
        await readServerResponse(response, t("sources.uploadFailed"));
      }
      setStatus(t("sources.uploaded"));
      timeout.current = window.setTimeout(() => window.location.reload(), 300);
    } catch (error) {
      setStatus(errorMessage(error, t("sources.uploadFailed")));
    }
  };
  return (
    <>
      <FileDropzone
        id="project-grounding-dropzone"
        inputId="project-grounding-input"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        label={t("sources.dropLabel")}
        hint={t("sources.dropHint")}
        onFilesSelected={(files) => void upload(files)}
      />
      <StatusMessage id="project-grounding-status" className="project-grounding-status">
        {status}
      </StatusMessage>
    </>
  );
}
