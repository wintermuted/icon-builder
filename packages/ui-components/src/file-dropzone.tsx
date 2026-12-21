import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icon.js";

/** Props for {@link FileDropzone}. */
export interface FileDropzoneProps {
  /** The id of the dropzone's `label` element. */
  id?: string;
  /** The id of the hidden file input. Defaults to a generated id. */
  inputId?: string;
  /** The class names of the dropzone. Defaults to `project-grounding-dropzone`. */
  className?: string;
  /** The file types the file picker offers, in the `accept` attribute's format. */
  accept?: string;
  /** Whether the user can pick or drop more than one file. Defaults to `false`. */
  multiple?: boolean;
  /** Whether the dropzone ignores picked and dropped files. Defaults to `false`. */
  disabled?: boolean;
  /** The main text. Defaults to "Drop files here or choose files". */
  label?: ReactNode;
  /** Secondary text shown under the label, such as the allowed file types. */
  hint?: ReactNode;
  /**
   * Called when the user picks or drops files, with the files. Only the first dropped file
   * is passed when `multiple` is `false`. Not called for an empty selection.
   */
  onFilesSelected(files: File[]): void;
}

/** Lets the user choose files with a file picker or by dragging them onto the dropzone. */
export function FileDropzone({
  id,
  inputId,
  className = "project-grounding-dropzone",
  accept,
  multiple = false,
  disabled = false,
  label,
  hint,
  onFilesSelected,
}: FileDropzoneProps) {
  const { t } = useTranslation();
  const generatedId = useId();
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  return (
    <label
      id={id}
      htmlFor={inputId ?? generatedId}
      className={`${className}${dragging && !disabled ? " is-dragging" : ""}`}
      aria-disabled={disabled || undefined}
      onDragEnter={(event) => {
        event.preventDefault();
        depth.current += 1;
        if (!disabled) setDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (!depth.current) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        depth.current = 0;
        setDragging(false);
        const files = Array.from(event.dataTransfer.files);
        if (!disabled && files.length) onFilesSelected(multiple ? files : files.slice(0, 1));
      }}
    >
      <input
        id={inputId ?? generatedId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) onFilesSelected(files);
        }}
      />
      <Icon name="ImageUp" />
      <span>{label ?? t("components.fileDropzone.label")}</span>
      {hint && <small>{hint}</small>}
    </label>
  );
}
