import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud, ImageIcon, X, Loader2 } from "lucide-react";
import { notify } from "../../lib/notify";

export default function FileDropzone({
  onFile,
  onRemove,
  preview,
  accept = { "image/png": [], "image/jpeg": [], "image/webp": [], "image/svg+xml": [] },
  maxMb = 5,
  uploading = false,
  progress = 0,
  label = "Preview image",
  hint,
  error,
}) {
  const effectiveHint = hint ?? `PNG, JPG, WEBP or SVG up to ${maxMb}MB`;

  const onDrop = useCallback(
    (accepted, rejected) => {
      if (rejected.length) {
        const reason = rejected[0].errors[0]?.code;
        notify.error(
          reason === "file-too-large" ? `File must be under ${maxMb}MB` : "Unsupported file type"
        );
        return;
      }
      if (accepted[0]) onFile(accepted[0]);
    },
    [onFile, maxMb]
  );

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept,
    multiple: false,
    maxSize: maxMb * 1024 * 1024,
    disabled: uploading,
  });

  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-sm font-medium text-ink-700">{label}</p>

      {preview ? (
        <div className="group relative overflow-hidden rounded-card border border-line bg-ink-50">
          <img src={preview} alt="Preview" className="h-56 w-full object-contain" />
          {uploading && (
            <div className="absolute inset-0 grid place-items-center bg-surface/70 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="h-5 w-5 text-brand-600 motion-safe:animate-spin" />
                <span className="text-xs font-medium text-ink-600">{progress}%</span>
              </div>
            </div>
          )}
          {!uploading && onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="absolute right-2 top-2 rounded-lg bg-surface/90 p-1.5 text-ink-600 shadow-sm transition-colors hover:bg-surface hover:text-danger-600 active:bg-ink-100"
              aria-label="Remove image"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      ) : (
        <div
          {...getRootProps()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-card border-2 border-dashed px-6 py-10 text-center transition-[border-color,background-color]
            ${
              isDragReject
                ? "border-danger-600 bg-danger-50"
                : isDragActive
                  ? "border-brand-500 bg-brand-50"
                  : "border-line-strong/60 bg-ink-50/60 hover:border-brand-400 hover:bg-brand-50/40"
            }`}
        >
          <input {...getInputProps()} />
          <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-surface text-brand-600 shadow-sm">
            {isDragActive ? (
              <ImageIcon className="h-5 w-5" />
            ) : (
              <UploadCloud className="h-5 w-5" />
            )}
          </div>
          <p className="text-sm font-medium text-ink-700">
            {isDragActive ? "Drop the image here" : "Drag & drop, or click to browse"}
          </p>
          <p className="mt-1 text-xs text-ink-500">{effectiveHint}</p>
        </div>
      )}

      {error && (
        <p className="mt-1.5 text-xs font-medium text-danger-700">{error}</p>
      )}
    </div>
  );
}
