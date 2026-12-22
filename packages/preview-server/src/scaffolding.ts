import { mkdir, readFile, writeFile, access, rename } from "node:fs/promises";
import { join } from "node:path";
import { readManifest, writeManifest, withManifestLock } from "./manifest.js";
import { PreviewError } from "./errors.js";

/** Turns a project name into a kebab-case slug of lowercase letters and digits. */
export function slugifyProjectName(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Returns the Markdown for a new project's `README.md`, with authoring steps and links. */
export function projectReadme(name, slug) {
  return `# ${name}\n\n## Authoring\n\nUse the \`/create-svg-asset\` Copilot Chat prompt with:\n\n\`\`\`text\nProject: ${name}\nDirectory: assets/svg/${slug}/\n\`\`\`\n\nAdd reference images to \`assets/svg/${slug}/grounding/\`. Register finished SVGs in \`manifests/assets.json\`.\n\n## References\n\n- [Create SVG Asset prompt](../../../.github/prompts/create-svg-asset.prompt.md)\n- [Manifest specification](../../../.github/skills/wm-asset-manifest-spec/SKILL.md)\n- [Authoring workflow](../../../.github/skills/wm-asset-authoring-workflow/SKILL.md)\n`;
}

/** Returns the starter `/create-svg-asset` prompts suggested for a new project. */
export function projectSamplePrompts(name, slug) {
  return [
    `/create-svg-asset\n\nProject: ${name}\nDirectory: assets/svg/${slug}/`,
    `/create-svg-asset\n\nCreate a minimal geometric mark using the uploaded steering source material.\nBase idea: combine a strong silhouette with one distinctive cutout or negative-space detail.\n\nProject: ${name}\nDirectory: assets/svg/${slug}/`,
    `/create-svg-asset\n\nCreate an expressive symbol using the uploaded steering source material.\nBase idea: translate the project's core purpose into a modular emblem that remains recognizable at favicon size.\n\nProject: ${name}\nDirectory: assets/svg/${slug}/`,
  ];
}

/**
 * Rewrites a sample prompt so that its `Project:` and `Directory:` lines name a project.
 *
 * Removes any existing lines of either kind and appends both after a blank line.
 */
export function normalizeProjectPrompt(prompt, projectName, projectSlug) {
  const fields = `Project: ${projectName}\nDirectory: assets/svg/${projectSlug}/`;
  const content = String(prompt)
    .replace(/^Project:.*(?:\r?\n)?/gm, "")
    .replace(/^Directory:.*(?:\r?\n)?/gm, "")
    .trimEnd();
  return content ? `${content}\n\n${fields}` : fields;
}

/**
 * Creates a project's `assets/svg/<slug>/` directory with a `grounding/` folder and README,
 * and adds the project to the manifest.
 *
 * Runs under the manifest lock and is safe to repeat: an existing README is kept, and a
 * project that already has the name or slug only gets its missing fields filled in.
 *
 * @param root - The repository root.
 * @param name - The project's display name.
 * @param slug - The project's directory name. Must already be kebab-case.
 * @returns The name and slug, and whether the project was already in the manifest.
 */
export async function scaffoldProject(root, name, slug) {
  return withManifestLock(root, async () => {
    const svgDir = join(root, "assets", "svg", slug);
    await mkdir(join(svgDir, "grounding"), { recursive: true });
    await writeFile(join(svgDir, "README.md"), projectReadme(name, slug), { flag: "wx" }).catch(
      (error) => {
        if (error.code !== "EEXIST") throw error;
      },
    );
    const manifest = await readManifest(root);
    let project = manifest.projects.find((item) => item.name === name || item.slug === slug);
    const alreadyExists = Boolean(project);
    if (!alreadyExists) {
      project = {
        name,
        slug,
        primaryAssetId: "",
        samplePrompts: projectSamplePrompts(name, slug),
        documentation: `assets/svg/${slug}/README.md`,
        iconSlots: {
          favicon: { title: "Favicon", assetId: "", note: "" },
          appIcon: { title: "Web App Icon", assetId: "", note: "" },
          logoMark: { title: "Logo Mark", assetId: "", note: "" },
          wordmark: { title: "Wordmark", assetId: "", note: "" },
          socialPreview: { title: "Social Preview", assetId: "", note: "" },
        },
        agentSteer: { notes: [], sources: [] },
      };
      manifest.projects.push(project);
    }
    project.slug ||= slug;
    project.documentation ||= `assets/svg/${slug}/README.md`;
    project.samplePrompts ||= projectSamplePrompts(name, slug);
    project.agentSteer ||= { notes: [], sources: [] };
    await writeManifest(root, manifest);
    return { name, slug, alreadyExists };
  });
}

/**
 * Renames a project, moving its directory to the new slug and updating every path, prompt
 * and README that mentions it.
 *
 * Runs under the manifest lock. Sets `favoritesId` to the old slug or name, if it isn't set,
 * so the project's favorites stay attached. A missing directory or README is skipped.
 *
 * @param root - The repository root.
 * @param currentName - The project's current name.
 * @param nextName - The project's new name. Its slug is derived from it.
 * @returns The new name.
 * @throws `PreviewError` with code `project_not_found` if the project doesn't exist, or
 *   `duplicate_project` if another project has the new name ignoring case or the new slug's
 *   directory already exists.
 */
export async function renameProject(root, currentName, nextName) {
  return withManifestLock(root, async () => {
    const manifest = await readManifest(root);
    const project = manifest.projects.find((item) => item.name === currentName);
    if (!project)
      throw new PreviewError("project_not_found", `Unknown project: ${currentName}`, {
        values: { project: currentName },
      });
    if (
      manifest.projects.some(
        (item) => item !== project && item.name.toLowerCase() === nextName.toLowerCase(),
      )
    ) {
      throw new PreviewError("duplicate_project", `A project named ${nextName} already exists`, {
        values: { name: nextName },
      });
    }
    const currentSlug = String(project.slug || slugifyProjectName(currentName));
    const nextSlug = slugifyProjectName(nextName);
    const currentPrefix = `assets/svg/${currentSlug}/`;
    const nextPrefix = `assets/svg/${nextSlug}/`;
    const rewrite = (value) => {
      const path = String(value || "");
      return path.startsWith(currentPrefix)
        ? `${nextPrefix}${path.slice(currentPrefix.length)}`
        : path;
    };
    if (currentSlug !== nextSlug) {
      try {
        await access(join(root, nextPrefix));
        throw new PreviewError(
          "duplicate_project",
          `Project directory already exists: ${nextPrefix}`,
          { values: { name: nextName } },
        );
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      try {
        await rename(join(root, currentPrefix), join(root, nextPrefix));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    project.favoritesId ||= String(project.slug || currentName);
    project.name = nextName;
    project.slug = nextSlug;
    project.documentation = rewrite(project.documentation || `${currentPrefix}README.md`);
    project.samplePrompts = (project.samplePrompts || projectSamplePrompts(nextName, nextSlug)).map(
      (prompt) => normalizeProjectPrompt(prompt, nextName, nextSlug),
    );
    for (const source of project.agentSteer?.sources || []) {
      if (source.src) source.src = rewrite(source.src);
      if (source.path) source.path = rewrite(source.path);
      if (source.alt === `${currentName} grounding reference`)
        source.alt = `${nextName} grounding reference`;
    }
    for (const asset of manifest.assets || []) {
      if (asset.project === currentName || String(asset.source || "").startsWith(currentPrefix)) {
        asset.project = nextName;
        asset.source = rewrite(asset.source);
      }
    }
    try {
      const readmePath = join(root, project.documentation);
      const readme = await readFile(readmePath, "utf-8");
      await writeFile(
        readmePath,
        readme
          .replace(/^# .*$/m, `# ${nextName}`)
          .replace(/^Project:.*$/gm, `Project: ${nextName}`)
          .split(currentPrefix)
          .join(nextPrefix),
        "utf-8",
      );
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await writeManifest(root, manifest);
    return { name: nextName };
  });
}
