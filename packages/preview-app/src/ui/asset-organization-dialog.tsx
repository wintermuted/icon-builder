import { useState } from "react";
import { Dialog, PreviewSurface, StatusMessage } from "@wm-asset-workflows/ui-components";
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
      title={`Organize ${asset.label}`}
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
              <img src={`../${asset.source}`} alt={asset.label} />
            </PreviewSurface>
            <figcaption>{asset.label}</figcaption>
          </figure>
          <div className="asset-organization-fields">
            <p className="asset-organization-hint">Changes are saved only when you submit.</p>
            <fieldset className="organization-assignment" disabled={busy}>
              <legend>Collections</legend>
              {organization.collections.length || createdCollections.length ? (
                <div className="organization-check-list">
                  {organization.collections.map((item) => (
                    <label key={item.id}>
                      <input
                        type="checkbox"
                        checked={collectionIds.includes(item.id)}
                        aria-label={`${asset.label} in ${item.name}`}
                        onChange={(event) =>
                          setCollectionIds(
                            event.target.checked
                              ? [...collectionIds, item.id]
                              : collectionIds.filter((id) => id !== item.id),
                          )
                        }
                      />
                      <span>{item.name}</span>
                    </label>
                  ))}
                  {createdCollections.map((name) => (
                    <label key={`new-${name}`}>
                      <input
                        type="checkbox"
                        checked={collectionNames.includes(name)}
                        aria-label={`${asset.label} in ${name}`}
                        onChange={(event) =>
                          setCollectionNames(
                            event.target.checked
                              ? [...collectionNames, name]
                              : collectionNames.filter((entry) => entry !== name),
                          )
                        }
                      />
                      <span>{name}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <p>No project collections yet. Add one below.</p>
              )}
              <div className="organization-create-form">
                <label>
                  New collection for {asset.label}
                  <input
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
                  Add collection
                </button>
              </div>
            </fieldset>
            <fieldset className="organization-assignment" disabled={busy}>
              <legend>Tags</legend>
              {availableTags.length ? (
                <div className="organization-check-list">
                  {availableTags.map((tag) => (
                    <label key={tag}>
                      <input
                        type="checkbox"
                        checked={tags.includes(tag)}
                        aria-label={`${tag} tag for ${asset.label}`}
                        onChange={(event) =>
                          setTags(
                            event.target.checked
                              ? [...tags, tag]
                              : tags.filter((item) => item !== tag),
                          )
                        }
                      />
                      <span>{tag}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <p>No project tags yet. Add one below.</p>
              )}
              <div className="organization-create-form">
                <label>
                  New tag for {asset.label}
                  <input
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
                  Add tag
                </button>
              </div>
            </fieldset>
            {failed && error && <StatusMessage tone="error">{error}</StatusMessage>}
          </div>
        </div>
        <div className="asset-organization-dialog-actions">
          <button type="button" className="btn btn-sm" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>
            {busy ? "Saving..." : "Submit"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
