import { useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { projectRouteHref } from "../project/model.js";
import { slugify } from "../app-shell.js";
import { fieldDir } from "../i18n/markup.js";
import {
  ActionGroup,
  CodeBlock,
  Dialog,
  FormField,
  Icon,
  ResourceLinkList,
  StatusMessage,
} from "@wm-asset-workflows/ui-components";
import { errorMessage, fetchServer, readServerResponse } from "../server-errors.js";

/** The manifest's repository-relative path. */
const manifestPath = "manifests/assets.json";

/** The repository-relative path of the prompt that authors a new SVG asset. */
const promptPath = ".github/prompts/create-svg-asset.prompt.md";

/** The response from the `/~scaffold` endpoint after it creates a project. */
interface ScaffoldResult {
  /** Whether the manifest already had the project. Left out when it was added. */
  alreadyExists?: boolean;
  /** The repository-relative directory for the project's SVG sources. */
  svgDir: string;
  /** The repository-relative directory for the project's grounding material. */
  groundingDir: string;
  /** The repository-relative path of the project's README. */
  documentation: string;
}

/**
 * Lets the user create a new project through the scaffold endpoint, then shows what was
 * created and a prompt for authoring the first asset.
 *
 * Choosing Done navigates to the new project and reloads the page.
 */
export function NewProject({ onClose }: { onClose(): void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScaffoldResult | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (result) doneButton.current?.focus();
  }, [result]);
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    const submittedName = name.trim();
    const directory = slugify(slug || name);
    if (!submittedName || !directory) {
      setError(t("newProject.required"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetchServer("/~scaffold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: submittedName, slug: directory }),
      });
      const value = await readServerResponse(response, t("newProject.scaffoldFailed"));
      setName(submittedName);
      setSlug(directory);
      setResult(value);
    } catch (reason) {
      setError(errorMessage(reason, t("newProject.scaffoldFailed")));
    } finally {
      setBusy(false);
    }
  };
  const authoringPrompt = result
    ? `/create-svg-asset\n\nProject: ${name}\nDirectory: ${result.svgDir}`
    : "";
  return (
    <Dialog
      id="new-project-modal"
      title={t("newProject.title")}
      titleId="np-modal-title"
      initialFocus={nameInput}
      onClose={onClose}
    >
      {!result ? (
        <div id="np-form-view">
          <div className="np-instructions">
            <p>{t("newProject.intro")}</p>
            <ul>
              <li>
                <Trans
                  t={t}
                  i18nKey="newProject.createDirectory"
                  values={{ path: "assets/svg/<slug>/" }}
                  components={{ code: <code translate="no" dir="ltr" /> }}
                />
              </li>
              <li>
                <Trans
                  t={t}
                  i18nKey="newProject.addManifestEntry"
                  values={{ path: manifestPath }}
                  components={{ code: <code translate="no" dir="ltr" /> }}
                />
              </li>
            </ul>
            <p>
              <Trans
                t={t}
                i18nKey="newProject.authorHint"
                values={{ path: promptPath }}
                components={{
                  strong: <strong />,
                  file: (
                    <a
                      href={`../${promptPath}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      translate="no"
                      dir="ltr"
                    >
                      {promptPath}
                    </a>
                  ),
                }}
              />
            </p>
          </div>
          <form id="np-form" className="np-form" noValidate onSubmit={create}>
            <FormField
              className="np-field"
              label={t("newProject.nameLabel")}
              controlId="np-name"
              required
            >
              <input
                ref={nameInput}
                id="np-name"
                name="name"
                type="text"
                className="wm-input"
                dir={fieldDir(name)}
                placeholder={t("newProject.namePlaceholder")}
                required
                autoComplete="off"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setSlug(slugify(event.target.value));
                }}
              />
            </FormField>
            <FormField
              className="np-field"
              label={t("newProject.slugLabel")}
              controlId="np-slug"
              required
              hint={
                <Trans
                  t={t}
                  i18nKey="newProject.slugHint"
                  values={{ path: "assets/svg/" }}
                  components={{ code: <code translate="no" dir="ltr" /> }}
                />
              }
            >
              <input
                id="np-slug"
                name="slug"
                type="text"
                className="wm-input"
                dir={fieldDir(slug, "ltr")}
                placeholder={t("newProject.slugPlaceholder")}
                required
                autoComplete="off"
                pattern="[a-z0-9-]+"
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
              />
            </FormField>
            <StatusMessage id="np-error" className="np-error" tone="error" hidden={!error}>
              {error}
            </StatusMessage>
            <ActionGroup className="np-actions" align="stretch" wrap={false}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {busy ? t("newProject.creating") : t("newProject.create")}
              </button>
              <button type="button" className="btn btn-sm np-cancel" onClick={onClose}>
                {t("newProject.cancel")}
              </button>
            </ActionGroup>
          </form>
        </div>
      ) : (
        <div id="np-success-view">
          <div className="np-success-header">
            <Icon name="CircleCheck" />
            <Trans
              t={t}
              i18nKey="newProject.created"
              values={{ name }}
              components={{ name: <strong id="np-success-name" translate="no" dir="auto" /> }}
            />
          </div>
          <ul className="np-created-items" id="np-created-items">
            <li>
              <Icon name={result.alreadyExists ? "Info" : "Check"} />
              {result.alreadyExists ? (
                t("newProject.alreadyExisted")
              ) : (
                <Trans
                  t={t}
                  i18nKey="newProject.addedToManifest"
                  values={{ name, path: manifestPath }}
                  components={{
                    name: <code translate="no" dir="auto" />,
                    path: <code translate="no" dir="ltr" />,
                  }}
                />
              )}
            </li>
            {[result.svgDir, result.groundingDir, result.documentation].map((path) => (
              <li key={path}>
                <Icon name="Check" />
                <Trans
                  t={t}
                  i18nKey="newProject.createdPath"
                  values={{ path }}
                  components={{ code: <code translate="no" dir="ltr" /> }}
                />
              </li>
            ))}
          </ul>
          <div className="np-next-steps">
            <h4>{t("newProject.nextSteps")}</h4>
            <p>{t("newProject.copyPrompt")}</p>
            <CodeBlock
              id="np-prompt-snippet"
              className="np-prompt-snippet"
              translate="no"
              dir="ltr"
            >
              {authoringPrompt}
            </CodeBlock>
            <div className="np-resource-links">
              <strong>{t("newProject.relevantFiles")}</strong>
              <ResourceLinkList
                id="np-resource-list"
                translate="no"
                items={[
                  manifestPath,
                  promptPath,
                  ".github/skills/wm-asset-manifest-spec/SKILL.md",
                  ".github/skills/wm-asset-authoring-workflow/SKILL.md",
                ].map((path) => ({
                  href: `../${path}`,
                  label: <span dir="ltr">{path}</span>,
                  external: true,
                }))}
              />
            </div>
          </div>
          <ActionGroup className="np-actions" align="stretch" wrap={false}>
            <button
              ref={doneButton}
              type="button"
              className="btn btn-sm np-done"
              onClick={() => {
                window.location.hash = projectRouteHref(name).slice(1);
                window.location.reload();
              }}
            >
              {t("newProject.done")}
            </button>
          </ActionGroup>
        </div>
      )}
    </Dialog>
  );
}
