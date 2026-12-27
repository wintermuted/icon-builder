import { useState, type FormEvent } from "react";
import { Trans, useTranslation } from "react-i18next";
import { isolate } from "../i18n/isolate.js";
import { fieldDir, updateFieldDir } from "../i18n/markup.js";
import { matchesAssetSearch } from "../project/model.js";
import { Icon } from "@wm-asset-workflows/ui-components";
import type { Asset, AssetCollection, OrganizationTarget } from "../types.js";
import type { OrganizationProps } from "./project-organization.js";

/** Prevents the form's default submit and returns its trimmed `name` field. */
export function formName(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return String(new FormData(event.currentTarget).get("name") || "").trim();
}

/** Shows a list of tag labels, or nothing when there are no tags. */
export function TagLabels({ tags }: { tags: string[] }) {
  const { t } = useTranslation();
  return tags.length ? (
    <ul className="organization-tag-labels" aria-label={t("organization.tags")}>
      {tags.map((tag) => (
        <li key={tag} translate="no">
          <bdi>{tag}</bdi>
        </li>
      ))}
    </ul>
  ) : null;
}

/**
 * Lets the user create a project tag, or add a new or existing tag to `target` when given.
 *
 * `collectionName` names the collection the tag is for in the input label; without it, the label
 * says the tag is for the project.
 */
export function CreateTag({
  organization,
  busy,
  save,
  target,
  collectionName,
}: OrganizationProps & { target?: OrganizationTarget; collectionName?: string }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  return (
    <form
      className="organization-create-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const existing = organization.tags.find(
          (tag) => tag.toLowerCase() === name.trim().toLowerCase(),
        );
        const result = await save(
          existing && target
            ? { action: "set-tag", target, tag: existing, selected: true }
            : { action: "create-tag", name, ...(target ? { target } : {}) },
        );
        if (result) setName("");
      }}
    >
      <label>
        {collectionName === undefined ? (
          t("organization.newTagForProject")
        ) : (
          <Trans
            i18nKey="organization.newTagForCollection"
            values={{ name: collectionName }}
            components={{ name: <bdi translate="no" /> }}
          />
        )}
        <input
          name="name"
          dir={fieldDir(name)}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={60}
          disabled={busy}
        />
      </label>
      <button type="submit" className="btn btn-sm" disabled={busy || !name.trim()}>
        {target ? t("organization.addTag") : t("organization.createTag")}
      </button>
    </form>
  );
}

/** Lets the user check which project tags apply to a collection and add new ones. */
function TagAssignment({
  organization,
  busy,
  save,
  target,
  collectionName,
  tags,
}: OrganizationProps & { target: OrganizationTarget; collectionName: string; tags: string[] }) {
  const { t } = useTranslation();
  return (
    <fieldset className="organization-assignment" disabled={busy}>
      <legend>{t("organization.tags")}</legend>
      <div className="organization-check-list">
        {organization.tags.map((tag) => (
          <label key={tag}>
            <input
              type="checkbox"
              checked={tags.includes(tag)}
              aria-label={t("organization.tagForCollection", { tag, collection: collectionName })}
              onChange={(event) =>
                void save({ action: "set-tag", target, tag, selected: event.target.checked })
              }
            />
            <span translate="no">
              <bdi>{tag}</bdi>
            </span>
          </label>
        ))}
      </div>
      <CreateTag
        organization={organization}
        busy={busy}
        save={save}
        target={target}
        collectionName={collectionName}
      />
    </fieldset>
  );
}

/** Lets the user rename or delete a collection, assign its tags and choose its assets. */
export function CollectionEditor({
  collection,
  assets,
  organization,
  busy,
  save,
}: OrganizationProps & { collection: AssetCollection; assets: Asset[] }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const matching = assets.filter((asset) => matchesAssetSearch(asset, search));
  return (
    <div className="project-selected-collection">
      <TagLabels tags={collection.tags} />
      <details className="organization-collection-editor">
        <summary>
          {t("organization.collectionDetails")} <Icon name="ChevronDown" />
        </summary>
        <p>{t("organization.collectionHelp")}</p>
        <form
          className="organization-create-form"
          onSubmit={(event) =>
            void save({
              action: "rename-collection",
              collectionId: collection.id,
              name: formName(event),
            })
          }
        >
          <label>
            {t("organization.collectionName")}
            <input
              name="name"
              dir={fieldDir(collection.name)}
              defaultValue={collection.name}
              onInput={(event) => updateFieldDir(event.currentTarget)}
              maxLength={100}
              required
              disabled={busy}
            />
          </label>
          <button type="submit" className="btn btn-sm" disabled={busy}>
            {t("organization.renameCollection")}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  t("organization.confirmDeleteCollection", {
                    name: isolate(collection.name),
                  }),
                )
              )
                void save({ action: "delete-collection", collectionId: collection.id });
            }}
          >
            {t("organization.deleteCollection")}
          </button>
        </form>
        <TagAssignment
          organization={organization}
          busy={busy}
          save={save}
          target={{ type: "collection", id: collection.id }}
          collectionName={collection.name}
          tags={collection.tags}
        />
        <fieldset className="organization-assignment" disabled={busy}>
          <legend>{t("organization.assetsInCollection")}</legend>
          <label className="organization-search">
            {t("organization.findAssets")}
            <input
              type="search"
              dir={fieldDir(search)}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="organization-check-list">
            {matching.map((asset) => (
              <label key={asset.id}>
                <input
                  type="checkbox"
                  checked={collection.assetIds.includes(asset.id)}
                  aria-label={t("organization.includeAsset", {
                    asset: asset.label,
                    collection: collection.name,
                  })}
                  onChange={(event) =>
                    void save({
                      action: "set-membership",
                      collectionId: collection.id,
                      assetId: asset.id,
                      selected: event.target.checked,
                    })
                  }
                />
                <span translate="no">
                  <bdi>{asset.label}</bdi>
                </span>
              </label>
            ))}
          </div>
          {!matching.length && <p>{t("organization.noMatchingAssets")}</p>}
        </fieldset>
      </details>
    </div>
  );
}
