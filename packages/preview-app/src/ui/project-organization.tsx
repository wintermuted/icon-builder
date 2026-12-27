import { Fragment, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { appState } from "../app-state.js";
import { showToast } from "../app-shell.js";
import { Icon, StatusMessage } from "@wm-asset-workflows/ui-components";
import { CollectionEditor, CreateTag, TagLabels, formName } from "./organization-editors.js";
import { fieldDir, isolateValue, updateFieldDir } from "../i18n/markup.js";
import type {
  Asset,
  AssetCollection,
  OrganizationMutation,
  Project,
  ProjectOrganization,
} from "../types.js";
import { errorMessage, fetchServer, LocalizedError, readServerResponse } from "../server-errors.js";

/** Sends an organization change to the server; resolves to the new state, or `null` on failure. */
type Save = (mutation: OrganizationMutation) => Promise<ProjectOrganization | null>;
/** Props shared by the components that show and edit a project's collections and tags. */
export interface OrganizationProps {
  /** The project's current collections and tags. */
  organization: ProjectOrganization;
  /** Whether a save is in progress. Controls are disabled while it is. */
  busy: boolean;
  /** Called to save an organization change; resolves to the new state, or `null` on failure. */
  save: Save;
}

/**
 * Returns a project's organization state and a `save` function that posts changes to
 * `/~project-organization`.
 *
 * A successful save updates the state and the cached project metadata, and moves focus to the
 * filters if the focused control was removed. A failed save sets `error`, shows a toast and
 * resolves to `null`.
 */
export function useProjectOrganization(project: Project) {
  const { t } = useTranslation();
  const [organization, setOrganization] = useState<ProjectOrganization>(
    () => project.organization ?? { collections: [], tags: [], assetTags: {} },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save: Save = async (mutation) => {
    const previousFocus = document.activeElement;
    setBusy(true);
    setError("");
    try {
      const response = await fetchServer("/~project-organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: project.name, mutation }),
      });
      const result: { organization?: ProjectOrganization } = await readServerResponse(
        response,
        t("organization.updateFailed"),
      );
      if (!result?.organization) throw new LocalizedError(t("organization.updateFailed"));
      setOrganization(result.organization);
      appState.projectMetaByName.set(project.name, {
        ...(appState.projectMetaByName.get(project.name) ?? project),
        organization: result.organization,
      });
      window.requestAnimationFrame(() => {
        if (
          previousFocus instanceof HTMLElement &&
          !previousFocus.isConnected &&
          document.getElementById("project-detail-title")?.textContent === project.name
        )
          document
            .querySelector<HTMLSelectElement>(".project-organization-filters select")
            ?.focus();
      });
      return result.organization;
    } catch (error) {
      const message = errorMessage(error, t("organization.updateFailed"));
      setError(message);
      showToast(message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { organization, busy, error, save };
}

/** Returns the tags assigned to an asset, or an empty array if it has none. */
export function assetTags(organization: ProjectOrganization, id: string): string[] {
  return Object.hasOwn(organization.assetTags, id) ? organization.assetTags[id] : [];
}

/** Shows an asset's collections and tags with an Organize button that calls `onOrganize`. */
export function AssetOrganization({
  asset,
  organization,
  busy,
  onOrganize,
}: Pick<OrganizationProps, "organization" | "busy"> & { asset: Asset; onOrganize(): void }) {
  const collections = organization.collections.filter((item) => item.assetIds.includes(asset.id));
  const { t } = useTranslation();
  const tags = assetTags(organization, asset.id);
  return (
    <div className="asset-organization">
      {!!collections.length && (
        <p className="asset-collection-names" aria-label={t("organization.collections")}>
          <span translate="no">
            {collections.map((item, index) => (
              <Fragment key={item.id}>
                {index > 0 && " · "}
                <bdi>{item.name}</bdi>
              </Fragment>
            ))}
          </span>
        </p>
      )}
      <TagLabels tags={tags} />
      <button type="button" className="btn btn-sm" disabled={busy} onClick={onOrganize}>
        {t("organization.organize")}
      </button>
    </div>
  );
}

/**
 * Shows the project's asset search, collection and tag filters, save status, and panels for
 * managing collections and tags. Shows the collection editor when `collection` is selected.
 *
 * Creating a collection selects it through `onCollectionChange`.
 */
export function ProjectOrganizationControls({
  organization,
  busy,
  save,
  error,
  assets,
  collection,
  tagFilter,
  search,
  onCollectionChange,
  onTagChange,
  onSearchChange,
  onClearFilters,
}: OrganizationProps & {
  error: string;
  assets: Asset[];
  collection?: AssetCollection;
  tagFilter: string;
  search: string;
  onCollectionChange(id: string): void;
  onTagChange(tag: string): void;
  onSearchChange(search: string): void;
  onClearFilters(): void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  return (
    <div className="project-organization-controls" aria-busy={busy}>
      <div className="project-organization-filters">
        <div className="organization-filter">
          <label htmlFor="project-asset-search">{t("organization.searchAssets")}</label>
          <input
            id="project-asset-search"
            type="search"
            dir={fieldDir(search)}
            placeholder={t("organization.searchPlaceholder")}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>
        <div className="organization-filter">
          <label htmlFor="project-collection-filter">{t("organization.collection")}</label>
          <select
            id="project-collection-filter"
            value={collection?.id || ""}
            onChange={(event) => onCollectionChange(event.target.value)}
          >
            <option value="">{t("organization.allCollections")}</option>
            {organization.collections.map((item) => (
              <option key={item.id} value={item.id}>
                {t("organization.collectionOption", {
                  name: isolateValue(item.name),
                  assets: item.assetIds.length,
                })}
              </option>
            ))}
          </select>
        </div>
        <div className="organization-filter">
          <label htmlFor="project-asset-tag-filter">{t("organization.assetTag")}</label>
          <select
            id="project-asset-tag-filter"
            value={tagFilter}
            onChange={(event) => onTagChange(event.target.value)}
          >
            <option value="">{t("organization.allTags")}</option>
            {organization.tags.map((tag) => (
              <option key={tag} value={tag} translate="no" dir="auto">
                {tag}
              </option>
            ))}
          </select>
        </div>
        {(collection || tagFilter || search) && (
          <button type="button" className="btn btn-sm" onClick={onClearFilters}>
            {t("organization.clearFilters")}
          </button>
        )}
      </div>
      <StatusMessage className="organization-save-status" tone={error ? "error" : "progress"}>
        {error || (busy ? t("organization.saving") : "")}
      </StatusMessage>
      <details className="project-organization-manager">
        <summary>
          {t("organization.manage")} <Icon name="ChevronDown" />
        </summary>
        <div className="organization-managers">
          <section aria-label={t("organization.manageCollections")}>
            <h5>{t("organization.collections")}</h5>
            <form
              className="organization-create-form"
              onSubmit={async (event) => {
                event.preventDefault();
                const result = await save({ action: "create-collection", name });
                if (result) {
                  setName("");
                  onCollectionChange(result.collections.at(-1).id);
                }
              }}
            >
              <label>
                {t("organization.newCollectionName")}
                <input
                  name="name"
                  dir={fieldDir(name)}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={100}
                  disabled={busy}
                />
              </label>
              <button type="submit" className="btn btn-sm" disabled={busy || !name.trim()}>
                {t("organization.createCollection")}
              </button>
            </form>
            <p>{t("organization.selectCollectionHelp")}</p>
          </section>
          <section aria-label={t("organization.manageTags")}>
            <h5>{t("organization.projectTags")}</h5>
            <CreateTag organization={organization} busy={busy} save={save} />
            <div className="organization-tag-manager">
              {organization.tags.map((tag) => (
                <form
                  key={tag}
                  className="organization-create-form"
                  onSubmit={(event) =>
                    void save({ action: "rename-tag", tag, name: formName(event) })
                  }
                >
                  <label>
                    <Trans
                      i18nKey="organization.renameTagLabel"
                      values={{ name: tag }}
                      components={{ name: <bdi translate="no" /> }}
                    />
                    <input
                      name="name"
                      dir={fieldDir(tag)}
                      defaultValue={tag}
                      onInput={(event) => updateFieldDir(event.currentTarget)}
                      maxLength={60}
                      required
                      disabled={busy}
                    />
                  </label>
                  <button type="submit" className="btn btn-sm" disabled={busy}>
                    {t("organization.renameTag")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busy}
                    aria-label={t("organization.deleteTagLabel", { tag })}
                    onClick={() => {
                      if (
                        window.confirm(
                          t("organization.confirmDeleteTag", { tag: isolateValue(tag) }),
                        )
                      )
                        void save({ action: "delete-tag", tag });
                    }}
                  >
                    {t("organization.deleteTag")}
                  </button>
                </form>
              ))}
            </div>
          </section>
        </div>
      </details>
      {collection && (
        <CollectionEditor
          key={collection.id}
          collection={collection}
          assets={assets}
          organization={organization}
          busy={busy}
          save={save}
        />
      )}
    </div>
  );
}
