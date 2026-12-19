import { useRef, useState } from "react";
import { ActionGroup, Dialog, FormField } from "@wm-asset-workflows/ui-components";
import { showToast } from "../app-shell.js";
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
  const [name, setName] = useState("");
  const [showError, setShowError] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const submittedName = name.trim();
  return (
    <Dialog
      title="New collection"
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
          showToast(`${asset.label} added to ${submittedName}.`);
        }}
      >
        <FormField
          label="Collection name"
          hint={
            <>
              Add <strong>{asset.label}</strong> to the new collection.
            </>
          }
          error={showError ? error : undefined}
          required
        >
          <input
            ref={nameInput}
            className="wm-input"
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
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-sm btn-primary"
            disabled={busy || !submittedName}
          >
            {busy ? "Creating..." : "Create collection"}
          </button>
        </ActionGroup>
      </form>
    </Dialog>
  );
}
