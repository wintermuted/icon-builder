import { useState, type FormEvent } from "react";
import { appState } from "../app-state.js";
import { showToast } from "../app-shell.js";
import { matchesAssetSearch } from "../project/model.js";
import { Icon, StatusMessage } from "@wm-asset-workflows/ui-components";
import type {
  Asset,
  AssetCollection,
  OrganizationMutation,
  OrganizationTarget,
  Project,
  ProjectOrganization,
} from "../types.js";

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
      const response = await fetch("/~project-organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: project.name, mutation }),
      });
      const result: { organization?: ProjectOrganization; error?: string } = await response.json();
      if (!response.ok || result.error || !result.organization)
        throw new Error(result.error || "Organization update failed. Please try again.");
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
      const message = error instanceof Error ? error.message : String(error);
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

/** Prevents the form's default submit and returns its trimmed `name` field. */
function formName(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return String(new FormData(event.currentTarget).get("name") || "").trim();
}

/** Shows a list of tag labels, or nothing when there are no tags. */
function TagLabels({ tags }: { tags: string[] }) {
  return tags.length ? (
    <ul className="organization-tag-labels" aria-label="Tags">
      {tags.map((tag) => (
        <li key={tag}>{tag}</li>
      ))}
    </ul>
  ) : null;
}

/**
 * Lets the user create a project tag, or add a new or existing tag to `target` when given.
 *
 * `label` names what the tag is for in the input label and defaults to `"project"`.
 */
function CreateTag({
  organization,
  busy,
  save,
  target,
  label = "project",
}: OrganizationProps & { target?: OrganizationTarget; label?: string }) {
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
        New tag for {label}
        <input
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={60}
          disabled={busy}
        />
      </label>
      <button type="submit" className="btn btn-sm" disabled={busy || !name.trim()}>
        {target ? "Add tag" : "Create tag"}
      </button>
    </form>
  );
}

/** Lets the user check which project tags apply to a target and add new ones. */
function TagAssignment({
  organization,
  busy,
  save,
  target,
  label,
  tags,
}: OrganizationProps & { target: OrganizationTarget; label: string; tags: string[] }) {
  return (
    <fieldset className="organization-assignment" disabled={busy}>
      <legend>Tags</legend>
      <div className="organization-check-list">
        {organization.tags.map((tag) => (
          <label key={tag}>
            <input
              type="checkbox"
              checked={tags.includes(tag)}
              aria-label={`${tag} tag for ${label}`}
              onChange={(event) =>
                void save({ action: "set-tag", target, tag, selected: event.target.checked })
              }
            />
            <span>{tag}</span>
          </label>
        ))}
      </div>
      <CreateTag
        organization={organization}
        busy={busy}
        save={save}
        target={target}
        label={label}
      />
    </fieldset>
  );
}

/** Shows an asset's collections and tags with an Organize button that calls `onOrganize`. */
export function AssetOrganization({
  asset,
  organization,
  busy,
  onOrganize,
}: Pick<OrganizationProps, "organization" | "busy"> & { asset: Asset; onOrganize(): void }) {
  const collections = organization.collections.filter((item) => item.assetIds.includes(asset.id));
  const tags = assetTags(organization, asset.id);
  return (
    <div className="asset-organization">
      {!!collections.length && (
        <p className="asset-collection-names" aria-label="Collections">
          {collections.map((item) => item.name).join(" · ")}
        </p>
      )}
      <TagLabels tags={tags} />
      <button type="button" className="btn btn-sm" disabled={busy} onClick={onOrganize}>
        Organize
      </button>
    </div>
  );
}

/** Lets the user rename or delete a collection, assign its tags and choose its assets. */
function CollectionEditor({
  collection,
  assets,
  organization,
  busy,
  save,
}: OrganizationProps & { collection: AssetCollection; assets: Asset[] }) {
  const [search, setSearch] = useState("");
  const matching = assets.filter((asset) => matchesAssetSearch(asset, search));
  return (
    <div className="project-selected-collection">
      <TagLabels tags={collection.tags} />
      <details className="organization-collection-editor">
        <summary>
          Collection details and membership <Icon name="ChevronDown" />
        </summary>
        <p>
          Assets can belong to multiple collections. Collection tags are separate from asset tags.
        </p>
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
            Collection name
            <input
              name="name"
              defaultValue={collection.name}
              maxLength={100}
              required
              disabled={busy}
            />
          </label>
          <button type="submit" className="btn btn-sm" disabled={busy}>
            Rename collection
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  `Delete "${collection.name}"? Its assets and their tags will be kept.`,
                )
              )
                void save({ action: "delete-collection", collectionId: collection.id });
            }}
          >
            Delete collection
          </button>
        </form>
        <TagAssignment
          organization={organization}
          busy={busy}
          save={save}
          target={{ type: "collection", id: collection.id }}
          label={`collection ${collection.name}`}
          tags={collection.tags}
        />
        <fieldset className="organization-assignment" disabled={busy}>
          <legend>Assets in collection</legend>
          <label className="organization-search">
            Find assets
            <input
              type="search"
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
                  aria-label={`Include ${asset.label} in ${collection.name}`}
                  onChange={(event) =>
                    void save({
                      action: "set-membership",
                      collectionId: collection.id,
                      assetId: asset.id,
                      selected: event.target.checked,
                    })
                  }
                />
                <span>{asset.label}</span>
              </label>
            ))}
          </div>
          {!matching.length && <p>No assets match this search.</p>}
        </fieldset>
      </details>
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
  const [name, setName] = useState("");
  return (
    <div className="project-organization-controls" aria-busy={busy}>
      <div className="project-organization-filters">
        <div className="organization-filter">
          <label htmlFor="project-asset-search">Search assets</label>
          <input
            id="project-asset-search"
            type="search"
            placeholder="Name or ID"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>
        <div className="organization-filter">
          <label htmlFor="project-collection-filter">Collection</label>
          <select
            id="project-collection-filter"
            value={collection?.id || ""}
            onChange={(event) => onCollectionChange(event.target.value)}
          >
            <option value="">All collections</option>
            {organization.collections.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.assetIds.length})
              </option>
            ))}
          </select>
        </div>
        <div className="organization-filter">
          <label htmlFor="project-asset-tag-filter">Asset tag</label>
          <select
            id="project-asset-tag-filter"
            value={tagFilter}
            onChange={(event) => onTagChange(event.target.value)}
          >
            <option value="">All tags</option>
            {organization.tags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </div>
        {(collection || tagFilter || search) && (
          <button type="button" className="btn btn-sm" onClick={onClearFilters}>
            Clear filters
          </button>
        )}
      </div>
      <StatusMessage className="organization-save-status" tone={error ? "error" : "progress"}>
        {error || (busy ? "Saving organization..." : "")}
      </StatusMessage>
      <details className="project-organization-manager">
        <summary>
          Manage collections and tags <Icon name="ChevronDown" />
        </summary>
        <div className="organization-managers">
          <section aria-label="Manage collections">
            <h5>Collections</h5>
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
                New collection name
                <input
                  name="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={100}
                  disabled={busy}
                />
              </label>
              <button type="submit" className="btn btn-sm" disabled={busy || !name.trim()}>
                Create collection
              </button>
            </form>
            <p>
              Select a collection above to rename it, manage membership, or assign collection tags.
            </p>
          </section>
          <section aria-label="Manage tags">
            <h5>Project tags</h5>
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
                    Rename tag {tag}
                    <input name="name" defaultValue={tag} maxLength={60} required disabled={busy} />
                  </label>
                  <button type="submit" className="btn btn-sm" disabled={busy}>
                    Rename tag
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busy}
                    aria-label={`Delete tag ${tag}`}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete tag "${tag}" from this project, its assets, and its collections?`,
                        )
                      )
                        void save({ action: "delete-tag", tag });
                    }}
                  >
                    Delete tag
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
