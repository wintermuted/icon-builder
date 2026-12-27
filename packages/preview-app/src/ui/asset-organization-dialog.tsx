import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Dialog, PreviewSurface, StatusMessage } from "@wm-asset-workflows/ui-components";
import { fieldDir } from "../i18n/markup.js";
import type { Asset } from "../types.js";
import { assetTags, type OrganizationProps } from "./project-organization.js";

/**
 * Lets the user pick the collections and tags for one asset, including new ones, and saves
 * them together on submit.
 *
 * The dialog closes after a successful save; `error` is shown only after a failed submit.
 */
export function AssetOrganizationDialog({
  asset,
  organization,
  busy,
  error,
  save,
  onClose,
}: OrganizationProps & { asset: Asset; error: string; onClose(): void }) {
  const { t } = useTranslation();
  const [collectionIds, setCollectionIds] = useState(
    organization.collections
      .filter((item) => item.assetIds.includes(asset.id))
      .map((item) => item.id),
  );
  const [tags, setTags] = useState(() => [...assetTags(organization, asset.id)]);
  const [createdTags, setCreatedTags] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [createdCollections, setCreatedCollections] = useState<string[]>([]);
  const [collectionNames, setCollectionNames] = useState<string[]>([]);
  const [collectionName, setCollectionName] = useState("");
  const [failed, setFailed] = useState(false);
  const availableTags = [...organization.tags, ...createdTags];
  const tagName = () =>
    availableTags.find((tag) => tag.toLowerCase() === name.trim().toLowerCase()) ?? name.trim();
  const addTag = () => {
    const tag = tagName();
    if (!tag) return;
    if (!availableTags.includes(tag)) setCreatedTags([...createdTags, tag]);
    if (!tags.includes(tag)) setTags([...tags, tag]);
    setName("");
  };
  const addCollection = () => {
    const name = collectionName.trim();
    if (!name) return;
    const existing = organization.collections.find(
      (item) => item.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      if (!collectionIds.includes(existing.id)) setCollectionIds([...collectionIds, existing.id]);
    } else {
      const next =
        createdCollections.find((entry) => entry.toLowerCase() === name.toLowerCase()) ?? name;
      if (!createdCollections.includes(next)) setCreatedCollections([...createdCollections, next]);
      if (!collectionNames.includes(next)) setCollectionNames([...collectionNames, next]);
    }
    setCollectionName("");
  };
  return (
    <Dialog
      id="asset-organization-modal"
      title={
        <Trans
          i18nKey="organization.dialog.title"
          values={{ name: asset.label }}
          components={{ name: <bdi translate="no" /> }}
        />
      }
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="asset-organization-form"
        aria-busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setFailed(false);
          const newCollections = collectionName.trim()
            ? [...collectionNames, collectionName.trim()]
            : collectionNames;
          const result = await save({
            action: "set-asset-organization",
            assetId: asset.id,
            collectionIds,
            ...(newCollections.length ? { newCollections } : {}),
            tags: name.trim() ? [...tags, tagName()] : tags,
          });
          if (result) onClose();
          else setFailed(true);
        }}
      >
        <div className="asset-organization-dialog-body">
          <figure className="asset-organization-preview">
            <PreviewSurface
              className="logo-frame asset-organization-preview-surface"
              maxImageHeight="240px"
              imageWidth="100%"
            >
              <img src={`../${asset.source}`} alt={asset.label} translate="no" />
            </PreviewSurface>
            <figcaption translate="no">
              <bdi>{asset.label}</bdi>
            </figcaption>
          </figure>
          <div className="asset-organization-fields">
            <p className="asset-organization-hint">{t("organization.dialog.hint")}</p>
            <fieldset className="organization-assignment" disabled={busy}>
              <legend>{t("organization.collections")}</legend>
              {organization.collections.length || createdCollections.length ? (
                <div className="organization-check-list">
                  {organization.collections.map((item) => (
                    <label key={item.id}>
                      <input
                        type="checkbox"
                        checked={collectionIds.includes(item.id)}
                        aria-label={t("organization.dialog.assetInCollection", {
                          asset: asset.label,
                          collection: item.name,
                        })}
                        onChange={(event) =>
                          setCollectionIds(
                            event.target.checked
                              ? [...collectionIds, item.id]
                              : collectionIds.filter((id) => id !== item.id),
                          )
                        }
                      />
                      <span translate="no">
                        <bdi>{item.name}</bdi>
                      </span>
                    </label>
                  ))}
                  {createdCollections.map((name) => (
                    <label key={`new-${name}`}>
                      <input
                        type="checkbox"
                        checked={collectionNames.includes(name)}
                        aria-label={t("organization.dialog.assetInCollection", {
                          asset: asset.label,
                          collection: name,
                        })}
                        onChange={(event) =>
                          setCollectionNames(
                            event.target.checked
                              ? [...collectionNames, name]
                              : collectionNames.filter((entry) => entry !== name),
                          )
                        }
                      />
                      <span translate="no">
                        <bdi>{name}</bdi>
                      </span>
                    </label>
                  ))}
                </div>
              ) : (
                <p>{t("organization.dialog.noCollections")}</p>
              )}
              <div className="organization-create-form">
                <label>
                  <Trans
                    i18nKey="organization.dialog.newCollectionFor"
                    values={{ name: asset.label }}
                    components={{ name: <bdi translate="no" /> }}
                  />
                  <input
                    dir={fieldDir(collectionName)}
                    value={collectionName}
                    maxLength={100}
                    onChange={(event) => setCollectionName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && collectionName.trim()) {
                        event.preventDefault();
                        addCollection();
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!collectionName.trim()}
                  onClick={addCollection}
                >
                  {t("organization.dialog.addCollection")}
                </button>
              </div>
            </fieldset>
            <fieldset className="organization-assignment" disabled={busy}>
              <legend>{t("organization.tags")}</legend>
              {availableTags.length ? (
                <div className="organization-check-list">
                  {availableTags.map((tag) => (
                    <label key={tag}>
                      <input
                        type="checkbox"
                        checked={tags.includes(tag)}
                        aria-label={t("organization.tagForAsset", { tag, asset: asset.label })}
                        onChange={(event) =>
                          setTags(
                            event.target.checked
                              ? [...tags, tag]
                              : tags.filter((item) => item !== tag),
                          )
                        }
                      />
                      <span translate="no">
                        <bdi>{tag}</bdi>
                      </span>
                    </label>
                  ))}
                </div>
              ) : (
                <p>{t("organization.dialog.noTags")}</p>
              )}
              <div className="organization-create-form">
                <label>
                  <Trans
                    i18nKey="organization.newTagForAsset"
                    values={{ name: asset.label }}
                    components={{ name: <bdi translate="no" /> }}
                  />
                  <input
                    dir={fieldDir(name)}
                    value={name}
                    maxLength={60}
                    onChange={(event) => setName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && name.trim()) {
                        event.preventDefault();
                        addTag();
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!name.trim()}
                  onClick={addTag}
                >
                  {t("organization.addTag")}
                </button>
              </div>
            </fieldset>
            {failed && error && <StatusMessage tone="error">{error}</StatusMessage>}
          </div>
        </div>
        <div className="asset-organization-dialog-actions">
          <button type="button" className="btn btn-sm" disabled={busy} onClick={onClose}>
            {t("organization.dialog.cancel")}
          </button>
          <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>
            {busy ? t("organization.dialog.saving") : t("organization.dialog.submit")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
