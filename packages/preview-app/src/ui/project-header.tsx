import { useState } from "react";
import { useTranslation } from "react-i18next";
import { projectLabel, projectRouteHref, projectTranslate } from "../project/model.js";
import { usePreviewUrl } from "./project-asset-view.js";
import {
  Icon,
  IconActionButton,
  InlineRename,
  PageHeader,
} from "@wm-asset-workflows/ui-components";
import { errorMessage, fetchServer, readServerResponse } from "../server-errors.js";

/**
 * Shows the project page title with back, rename and deep-link actions.
 *
 * Renaming posts to `/~project`, then navigates to the renamed project and reloads the page.
 * When `found` is `false`, the title says the project was not found and rename is disabled.
 */
export function ProjectHeader({ name, found }: { name: string; found: boolean }) {
  const { t } = useTranslation();
  const url = usePreviewUrl();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const rename = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setStatus(t("project.header.renaming"));
    try {
      const response = await fetchServer("/~project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: name, name: value.trim() }),
      });
      const result = await readServerResponse(response, t("project.header.renameFailed"));
      window.location.hash = projectRouteHref(result.name).slice(1);
      window.location.reload();
    } catch (error) {
      setStatus(errorMessage(error, t("project.header.renameFailed")));
      setBusy(false);
    }
  };
  return (
    <PageHeader
      className="project-detail-header"
      titleRowClassName="project-detail-title-row"
      title={
        found ? (
          <span translate={projectTranslate(name)}>{projectLabel(name)}</span>
        ) : (
          t("project.header.notFound")
        )
      }
      titleId="project-detail-title"
      leading={
        <a
          href="#logos"
          className="project-title-action"
          aria-label={t("project.header.backToAll")}
          title={t("project.header.backToAll")}
        >
          <Icon name="ArrowLeft" />
        </a>
      }
      actions={
        <>
          <IconActionButton
            id="project-rename-button"
            className="project-title-action"
            icon="Pencil"
            label={t("project.header.rename")}
            disabled={!found}
            onClick={() => setEditing(true)}
          />
          <a
            id="project-deep-link"
            className="project-deep-link"
            href={url}
            title={t("project.header.deepLinkTitle")}
            aria-label={t("project.header.deepLinkLabel", { name: projectLabel(name) })}
          >
            <Icon name="Link" />
          </a>
        </>
      }
    >
      <InlineRename
        id="project-rename-form"
        className="project-rename-form"
        data-project={name}
        open={editing}
        value={value}
        label={t("project.header.nameLabel")}
        busy={busy}
        onValueChange={setValue}
        onSubmit={rename}
        onCancel={() => {
          setEditing(false);
          setStatus("");
          setValue(name);
        }}
        inputProps={{ id: "project-rename-input", required: true }}
        cancelButtonProps={{ id: "project-rename-cancel" }}
        status={status}
        statusProps={{ id: "project-rename-status" }}
      />
    </PageHeader>
  );
}
