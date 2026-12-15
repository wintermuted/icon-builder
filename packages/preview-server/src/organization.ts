import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { readManifest, writeManifest } from "./manifest.js";

export interface AssetCollection {
  id: string;
  name: string;
  assetIds: string[];
  tags: string[];
}

export interface ProjectOrganization {
  collections: AssetCollection[];
  tags: string[];
  assetTags: Record<string, string[]>;
}

export interface OrganizationTarget {
  type: "asset" | "collection";
  id: string;
}

export type OrganizationMutation =
  | { action: "create-collection"; name: string }
  | { action: "rename-collection"; collectionId: string; name: string }
  | { action: "delete-collection"; collectionId: string }
  | { action: "set-membership"; collectionId: string; assetId: string; selected: boolean }
  | {
      action: "set-asset-organization";
      assetId: string;
      collectionIds: string[];
      newCollections?: string[];
      tags: string[];
    }
  | { action: "create-tag"; name: string; target?: OrganizationTarget }
  | { action: "rename-tag"; tag: string; name: string }
  | { action: "delete-tag"; tag: string }
  | { action: "set-tag"; target: OrganizationTarget; tag: string; selected: boolean };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function object(value: unknown): Record<string, unknown> {
  if (!isObject(value)) throw new Error("An organization update object is required.");
  return value;
}

function text(value: unknown, label: string, maximum = 100): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maximum)
    throw new Error(`${label} must be between 1 and ${maximum} characters.`);
  return value.trim();
}

function selected(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("selected must be true or false.");
  return value;
}

function toggle(values: string[], value: string, enabled: boolean) {
  const index = values.indexOf(value);
  if (enabled && index < 0) values.push(value);
  else if (!enabled && index >= 0) values.splice(index, 1);
}

const pending = new Map<string, Promise<{ organization: ProjectOrganization }>>();

export async function updateProjectOrganization(
  root: string,
  projectName: unknown,
  input: unknown,
) {
  const key = resolve(root);
  const apply = () => update(key, projectName, input);
  const operation = (pending.get(key) ?? Promise.resolve()).then(apply, apply);
  pending.set(key, operation);
  try {
    return await operation;
  } finally {
    if (pending.get(key) === operation) pending.delete(key);
  }
}

async function update(root: string, projectName: unknown, input: unknown) {
  const name = text(projectName, "Project name");
  const mutation = object(input);
  const manifest = await readManifest(root);
  const projectAssets = new Set<string>(
    (manifest.assets || [])
      .filter((asset) => (String(asset.project || "").trim() || "Unassigned Project") === name)
      .map((asset) => asset.id),
  );
  manifest.projects ||= [];
  let project = manifest.projects.find((item) => item.name === name);
  if (!project) {
    if (!projectAssets.size) throw new Error(`Unknown project: ${name}`);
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
    throw new Error("Project organization data is invalid. Repair it in manifests/assets.json.");
  const collection = (id: unknown) => {
    const found = organization.collections.find((item) => item.id === id);
    if (!found) throw new Error("Collection not found in this project.");
    return found;
  };
  const assetId = (id: unknown) => {
    if (typeof id !== "string" || !projectAssets.has(id))
      throw new Error("Asset not found in this project.");
    return id;
  };
  const tag = (value: unknown) => {
    if (typeof value !== "string" || !organization.tags.includes(value))
      throw new Error("Tag not found in this project.");
    return value;
  };
  const targetTags = (value: unknown): string[] => {
    const target = object(value);
    if (target.type === "collection") return collection(target.id).tags;
    if (target.type !== "asset") throw new Error("Choose an asset or collection to tag.");
    const id = assetId(target.id);
    if (!Object.hasOwn(organization.assetTags, id))
      organization.assetTags = { ...organization.assetTags, [id]: [] };
    return organization.assetTags[id];
  };
  const uniqueName = (value: unknown, names: string[], kind: "Tag" | "Collection") => {
    const next = text(value, `${kind} name`, kind === "Tag" ? 60 : 100);
    if (names.some((entry) => entry.toLowerCase() === next.toLowerCase()))
      throw new Error(`${kind} "${next}" already exists in this project.`);
    return next;
  };
  switch (mutation.action) {
    case "create-collection": {
      const next = uniqueName(
        mutation.name,
        organization.collections.map((item) => item.name),
        "Collection",
      );
      organization.collections.push({ id: randomUUID(), name: next, assetIds: [], tags: [] });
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
        throw new Error("Collection IDs, new collection names, and tags must be lists.");
      const memberships = new Set(mutation.collectionIds.map((value) => collection(value).id));
      for (const value of newCollections) {
        const name = text(value, "Collection name");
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
        const name = text(value, "Tag name", 60);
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
      throw new Error("Unknown organization action.");
  }
  project.organization = organization;
  await writeManifest(root, manifest);
  return { organization };
}
