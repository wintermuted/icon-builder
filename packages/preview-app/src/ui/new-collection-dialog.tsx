import { useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { ActionGroup, Dialog, FormField } from "@wm-asset-workflows/ui-components";
import { showToast } from "../app-shell.js";
import { fieldDir, translateMessage } from "../i18n/markup.js";
import type { Asset } from "../types.js";
import type { OrganizationProps } from "./project-organization.js";

/**
 * Lets the user name a new collection that starts with the given asset.
 *
 * On success it closes and shows a toast; on failure it shows `error` and refocuses the name.
 */
export function NewCollectionDialog({
  asset,
  busy,
  error,
  save,
  onClose,
}: Pick<OrganizationProps, "busy" | "save"> & { asset: Asset; error: string; onClose(): void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [showError, setShowError] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const submittedName = name.trim();
  return (
    <Dialog
      title={t("newProject.collection.title")}
      initialFocus={nameInput}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="np-form"
        aria-busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || !submittedName) return;
          setShowError(false);
          const result = await save({
            action: "create-collection",
            name: submittedName,
            assetId: asset.id,
          });
          if (!result) {
            setShowError(true);
            nameInput.current?.focus();
            return;
          }
          onClose();
          showToast(
            translateMessage("newProject.collection.added", {
              label: asset.label,
              name: submittedName,
            }),
          );
        }}
      >
        <FormField
          label={t("newProject.collection.nameLabel")}
          hint={
            <Trans
              t={t}
              i18nKey="newProject.collection.hint"
              values={{ label: asset.label }}
              components={{ asset: <strong translate="no" dir="auto" /> }}
            />
          }
          error={showError ? error : undefined}
          required
        >
          <input
            ref={nameInput}
            className="wm-input"
            dir={fieldDir(name)}
            autoComplete="off"
            maxLength={100}
            readOnly={busy}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setShowError(false);
            }}
          />
        </FormField>
        <ActionGroup justify="flex-end">
          <button type="button" className="btn btn-sm" disabled={busy} onClick={onClose}>
            {t("newProject.collection.cancel")}
          </button>
          <button
            type="submit"
            className="btn btn-sm btn-primary"
            disabled={busy || !submittedName}
          >
            {busy ? t("newProject.collection.creating") : t("newProject.collection.create")}
          </button>
        </ActionGroup>
      </form>
    </Dialog>
  );
}
