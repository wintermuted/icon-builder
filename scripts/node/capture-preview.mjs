import { capturePreview } from "../../dist/packages/workflows/src/capture-preview.js";

capturePreview().catch((error) => {
  console.error("Preview capture failed", error);
  process.exitCode = 1;
});
