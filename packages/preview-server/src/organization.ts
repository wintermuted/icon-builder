import { randomUUID } from "node:crypto";
import { readManifest, writeManifest, withManifestLock } from "./manifest.js";
import { PreviewError } from "./errors.js";
import { assetProjectKey } from "./projects.js";

/** A named group of assets within a project. */
export interface AssetCollection {
  /** The collection's random UUID. */
  id: string;
  /** The collection's display name, unique within the project ignoring case. */
  name: string;
  /** The IDs of the assets in the collection. */
  assetIds: string[];
  /** The project tags applied to the collection. */
  tags: string[];
}

/** A project's collections and tags, stored as `organization` on its manifest entry. */
export interface ProjectOrganization {
  /** The project's asset collections. */
  collections: AssetCollection[];
  /** Every tag defined in the project, unique ignoring case. */
  tags: string[];
  /** The tags applied to each asset, keyed by asset ID. */
  assetTags: Record<string, string[]>;
}

/** An asset or collection that a tag can be applied to. */
export interface OrganizationTarget {
  /** Whether the target is an asset or a collection. */
  type: "asset" | "collection";
  /** The asset ID or collection ID. */
  id: string;
}

/** A change to a project's organization, picked by its `action`. */
export type OrganizationMutation =
  | {
      /** The mutation that adds a collection. */
      action: "create-collection";
      /** The new collection's name, 1 to 100 characters. */
      name: string;
      /** An asset to put in the new collection. Leave it out to create it empty. */
      assetId?: string;
    }
  | {
      /** The mutation that renames a collection. */
      action: "rename-collection";
      /** The ID of the collection to rename. */
      collectionId: string;
      /** The collection's new name, 1 to 100 characters. */
      name: string;
    }
  | {
      /** The mutation that deletes a collection. Its assets are kept. */
      action: "delete-collection";
      /** The ID of the collection to delete. */
      collectionId: string;
    }
  | {
      /** The mutation that adds an asset to or removes it from a collection. */
      action: "set-membership";
      /** The ID of the collection. */
      collectionId: string;
      /** The ID of the asset. */
      assetId: string;
      /** Whether the asset should be in the collection. */
      selected: boolean;
    }
  | {
      /** The mutation that replaces every collection membership and tag of one asset. */
      action: "set-asset-organization";
      /** The ID of the asset. */
      assetId: string;
      /** The IDs of the existing collections the asset should be in. */
      collectionIds: string[];
      /**
       * Names of further collections the asset should be in, created if no collection has the
       * name ignoring case. Defaults to none.
       */
      newCollections?: string[];
      /** The asset's tags. Tags that don't exist yet are created. */
      tags: string[];
    }
  | {
      /** The mutation that adds a tag. */
      action: "create-tag";
      /** The new tag, 1 to 60 characters. */
      name: string;
      /** An asset or collection to apply the new tag to. Leave it out to apply it to nothing. */
      target?: OrganizationTarget;
    }
  | {
      /** The mutation that renames a tag everywhere it is used. */
      action: "rename-tag";
      /** The tag to rename. */
      tag: string;
      /** The tag's new name, 1 to 60 characters. */
      name: string;
    }
  | {
      /** The mutation that deletes a tag and removes it from every asset and collection. */
      action: "delete-tag";
      /** The tag to delete. */
      tag: string;
    }
  | {
      /** The mutation that applies a tag to or removes it from an asset or collection. */
      action: "set-tag";
      /** The asset or collection to change. */
      target: OrganizationTarget;
      /** The tag, which must already exist. */
      tag: string;
      /** Whether the target should have the tag. */
      selected: boolean;
    };

/** Returns whether a value is a non-array object. */
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Returns a value unchanged if it is a non-array object.
 *
 * @throws `PreviewError` with code `invalid_request` if it isn't.
 */
function object(value: unknown): Record<string, unknown> {
  if (!isObject(value))
    throw new PreviewError("invalid_request", "An organization update object is required.");
  return value;
}

/**
 * Returns a value trimmed, if it is a string of 1 to `maximum` characters after trimming.
 *
 * @param value - The value to check.
 * @param code - The error code for the field: `invalid_project`, `invalid_collection_name` or
 *   `invalid_tag_name`.
 * @param maximum - The most characters allowed. Defaults to `100`.
 * @throws `PreviewError` with `code` and the `maximum` if the value is not a string or its
 *   trimmed length is out of range.
 */
function text(
  value: unknown,
  code: "invalid_project" | "invalid_collection_name" | "invalid_tag_name",
  maximum = 100,
): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maximum)
    throw new PreviewError(code, `Names must be between 1 and ${maximum} characters.`, {
      values: { maximum },
    });
  return value.trim();
}

/**
 * Returns a value unchanged if it is a boolean.
 *
 * @throws `PreviewError` with code `invalid_request` if it isn't.
 */
function selected(value: unknown): boolean {
  if (typeof value !== "boolean")
    throw new PreviewError("invalid_request", "selected must be true or false.");
  return value;
}

/** Adds a value to a list if `enabled` and it is missing, or removes it if not, in place. */
function toggle(values: string[], value: string, enabled: boolean) {
  const index = values.indexOf(value);
  if (enabled && index < 0) values.push(value);
  else if (!enabled && index >= 0) values.splice(index, 1);
}

/**
 * Applies an {@link OrganizationMutation} to a project's collections and tags and saves the
 * manifest, under the manifest lock.
 *
 * A project that only exists through its assets' `project` field is added to the manifest.
 *
 * @param root - The repository root.
 * @param projectName - The project's key, as {@link assetProjectKey} gives it for its assets.
 * @param input - The mutation, validated here since it comes from a request body.
 * @returns The project's organization after the change.
 * @throws `PreviewError` if the project, a collection, an asset or a tag is unknown, a name is
 *   invalid or taken, the request is malformed, or the stored organization data is malformed.
 *   Its code says which.
 */
export async function updateProjectOrganization(
  root: string,
  projectName: unknown,
  input: unknown,
) {
  return withManifestLock(root, () => update(root, projectName, input));
}

/** Applies an organization mutation; {@link updateProjectOrganization} runs it under the lock. */
async function update(root: string, projectName: unknown, input: unknown) {
  const name = text(projectName, "invalid_project");
  const mutation = object(input);
  const manifest = await readManifest(root);
  const projectAssets = new Set<string>(
    (manifest.assets || [])
      .filter((asset) => assetProjectKey(asset) === name)
      .map((asset) => asset.id),
  );
  manifest.projects ||= [];
  let project = manifest.projects.find((item) => item.name === name);
  if (!project) {
    if (!projectAssets.size)
      throw new PreviewError("project_not_found", `Unknown project: ${name}`, {
        values: { project: name },
      });
    project = { name };
    manifest.projects.push(project);
  }
  const organization: ProjectOrganization = project.organization ?? {
    collections: [],
    tags: [],
    assetTags: {},
  };
  if (
    !Array.isArray(organization.collections) ||
    !Array.isArray(organization.tags) ||
    !organization.assetTags ||
    typeof organization.assetTags !== "object" ||
    Array.isArray(organization.assetTags)
  )
    throw new PreviewError(
      "invalid_organization",
      "Project organization data is invalid. Repair it in manifests/assets.json.",
    );
  const collection = (id: unknown) => {
    const found = organization.collections.find((item) => item.id === id);
    if (!found)
      throw new PreviewError("collection_not_found", "Collection not found in this project.");
    return found;
  };
  const assetId = (id: unknown) => {
    if (typeof id !== "string" || !projectAssets.has(id))
      throw new PreviewError("asset_not_in_project", "Asset not found in this project.");
    return id;
  };
  const tag = (value: unknown) => {
    if (typeof value !== "string" || !organization.tags.includes(value))
      throw new PreviewError("tag_not_found", "Tag not found in this project.");
    return value;
  };
  const targetTags = (value: unknown): string[] => {
    const target = object(value);
    if (target.type === "collection") return collection(target.id).tags;
    if (target.type !== "asset")
      throw new PreviewError("invalid_request", "Choose an asset or collection to tag.");
    const id = assetId(target.id);
    if (!Object.hasOwn(organization.assetTags, id))
      organization.assetTags = { ...organization.assetTags, [id]: [] };
    return organization.assetTags[id];
  };
  const uniqueName = (value: unknown, names: string[], kind: "Tag" | "Collection") => {
    const next =
      kind === "Tag" ? text(value, "invalid_tag_name", 60) : text(value, "invalid_collection_name");
    if (names.some((entry) => entry.toLowerCase() === next.toLowerCase()))
      throw new PreviewError(
        kind === "Tag" ? "duplicate_tag" : "duplicate_collection",
        `${kind} "${next}" already exists in this project.`,
        { values: { name: next } },
      );
    return next;
  };
  switch (mutation.action) {
    case "create-collection": {
      const next = uniqueName(
        mutation.name,
        organization.collections.map((item) => item.name),
        "Collection",
      );
      const assetIds = mutation.assetId === undefined ? [] : [assetId(mutation.assetId)];
      organization.collections.push({ id: randomUUID(), name: next, assetIds, tags: [] });
      break;
    }
    case "rename-collection": {
      const item = collection(mutation.collectionId);
      item.name = uniqueName(
        mutation.name,
        organization.collections.filter((other) => other !== item).map((other) => other.name),
        "Collection",
      );
      break;
    }
    case "delete-collection": {
      const item = collection(mutation.collectionId);
      organization.collections = organization.collections.filter((other) => other !== item);
      break;
    }
    case "set-membership":
      toggle(
        collection(mutation.collectionId).assetIds,
        assetId(mutation.assetId),
        selected(mutation.selected),
      );
      break;
    case "set-asset-organization": {
      const id = assetId(mutation.assetId);
      const newCollections = mutation.newCollections === undefined ? [] : mutation.newCollections;
      if (
        !Array.isArray(mutation.collectionIds) ||
        !Array.isArray(newCollections) ||
        !Array.isArray(mutation.tags)
      )
        throw new PreviewError(
          "invalid_request",
          "Collection IDs, new collection names, and tags must be lists.",
        );
      const memberships = new Set(mutation.collectionIds.map((value) => collection(value).id));
      for (const value of newCollections) {
        const name = text(value, "invalid_collection_name");
        let item = organization.collections.find(
          (entry) => entry.name.toLowerCase() === name.toLowerCase(),
        );
        if (!item) {
          item = { id: randomUUID(), name, assetIds: [], tags: [] };
          organization.collections.push(item);
        }
        memberships.add(item.id);
      }
      const assignments = new Set<string>();
      for (const value of mutation.tags) {
        const name = text(value, "invalid_tag_name", 60);
        const existing = organization.tags.find(
          (entry) => entry.toLowerCase() === name.toLowerCase(),
        );
        if (!existing) organization.tags.push(name);
        assignments.add(existing ?? name);
      }
      for (const item of organization.collections)
        toggle(item.assetIds, id, memberships.has(item.id));
      organization.assetTags = { ...organization.assetTags, [id]: [...assignments] };
      break;
    }
    case "create-tag": {
      const next = uniqueName(mutation.name, organization.tags, "Tag");
      organization.tags.push(next);
      if (mutation.target !== undefined) targetTags(mutation.target).push(next);
      break;
    }
    case "set-tag":
      toggle(targetTags(mutation.target), tag(mutation.tag), selected(mutation.selected));
      break;
    case "rename-tag":
    case "delete-tag": {
      const current = tag(mutation.tag);
      const next =
        mutation.action === "rename-tag"
          ? uniqueName(
              mutation.name,
              organization.tags.filter((entry) => entry !== current),
              "Tag",
            )
          : null;
      const replace = (values: string[]) =>
        values.flatMap((entry) => (entry !== current ? [entry] : next === null ? [] : [next]));
      organization.tags = replace(organization.tags);
      organization.assetTags = Object.fromEntries(
        Object.entries(organization.assetTags).map(([id, tags]) => [id, replace(tags)]),
      );
      for (const item of organization.collections) item.tags = replace(item.tags);
      break;
    }
    default:
      throw new PreviewError("invalid_request", "Unknown organization action.");
  }
  project.organization = organization;
  await writeManifest(root, manifest);
  return { organization };
}
