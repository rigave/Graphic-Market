import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FileArchive, AlertCircle } from "lucide-react";
import { productApi } from "../../api/product.api";
import { CATEGORIES } from "../../utils/constants";
import { formatBytes, formatCategory } from "../../utils/format";
import { notify } from "../../lib/notify";
import PageHeader from "../../components/ui/PageHeader";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import { SkeletonCard } from "../../components/ui/Skeleton";
import FileDropzone from "../../components/upload/FileDropzone";

const DESIGN_MAX = 500 * 1024 * 1024;

const selectClass =
  "h-11 w-full rounded-xl border border-ink-200 bg-surface px-3.5 text-sm text-ink-900 transition-shadow hover:border-ink-300 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100";

export default function EditProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [designFile, setDesignFile] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewSrc, setPreviewSrc] = useState("");
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState("");

  useEffect(() => {
    productApi
      .getById(id)
      .then((p) => {
        setForm({
          name: p.name ?? "",
          description: p.description ?? "",
          category: p.category ?? CATEGORIES[0],
          price: String(p.price ?? 0),
          currency: p.currency ?? "USD",
          isPublished: !!p.isPublished,
          designFileName: p.designFileName ?? "",
          designFileSize: p.designFileSize ?? 0,
          previewUrl: p.previewUrl ?? "",
        });
      })
      .catch((err) => setLoadError(err.status === 404 ? "Product not found." : err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(
    () => () => {
      if (previewSrc?.startsWith("blob:")) URL.revokeObjectURL(previewSrc);
    },
    [previewSrc]
  );

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError("");
    setSaving(true);
    try {
      await productApi.update(id, {
        name: form.name,
        description: form.description,
        category: form.category,
        price: Number(form.price),
        currency: form.currency,
        isPublished: form.isPublished,
      });
      notify.success("Product details saved");
    } catch (err) {
      setSaveError(err.errors?.length ? err.errors.map((x) => x.message).join(". ") : err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDesign = (e) => {
    const file = e.target.files[0];
    setFileError("");
    if (!file) return setDesignFile(null);
    if (!file.name.toLowerCase().endsWith(".zip")) {
      notify.error("Design file must be a .zip file");
      e.target.value = "";
      return setDesignFile(null);
    }
    if (file.size > DESIGN_MAX) {
      notify.error("Design file is too large (max 500 MB)");
      e.target.value = "";
      return setDesignFile(null);
    }
    setDesignFile(file);
  };

  const handlePreviewFile = (file) => {
    setFileError("");
    setPreviewFile(file);
    setPreviewSrc(URL.createObjectURL(file));
  };

  const handleReplaceFiles = async () => {
    if (!designFile && !previewFile) {
      setFileError("Choose a new design ZIP or preview image first.");
      return;
    }
    const data = new FormData();
    if (designFile) data.append("designFile", designFile);
    if (previewFile) data.append("previewFile", previewFile);

    setFileError("");
    setProgress(0);
    setUploading(true);
    try {
      const updated = await productApi.replaceFiles(id, data, setProgress);
      setForm((f) => ({
        ...f,
        designFileName: updated.designFileName ?? f.designFileName,
        designFileSize: updated.designFileSize ?? f.designFileSize,
        previewUrl: updated.previewUrl ?? f.previewUrl,
      }));
      setDesignFile(null);
      setPreviewFile(null);
      setPreviewSrc("");
      notify.success("Files replaced");
    } catch (err) {
      setFileError(err.message);
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl space-y-6">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl">
        <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Edit product"
        subtitle="Update metadata or replace uploaded design files."
      />

      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-5">
          {saveError && (
            <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}

          <Input label="Name" name="name" value={form.name} onChange={handleChange} required />

          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink-700">Description</label>
            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              rows={4}
              required
              className="w-full rounded-xl border border-ink-200 bg-surface px-3.5 py-2.5 text-sm text-ink-900 transition-shadow hover:border-ink-300 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-ink-700">Category</label>
              <select name="category" value={form.category} onChange={handleChange} className={selectClass}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {formatCategory(c)}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Price (cents, 0 = free)"
              type="number"
              name="price"
              min="0"
              step="1"
              value={form.price}
              onChange={handleChange}
              required
            />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-ink-700">Currency</label>
              <select name="currency" value={form.currency} onChange={handleChange} className={selectClass}>
                <option value="USD">USD</option>
                <option value="INR">INR</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink-700">
            <input
              type="checkbox"
              name="isPublished"
              checked={form.isPublished}
              onChange={handleChange}
              className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
            />
            Published
          </label>

          <div className="flex gap-3 pt-1">
            <Button type="submit" loading={saving}>
              Save details
            </Button>
            <Button variant="secondary" onClick={() => navigate("/admin/products")}>
              Back
            </Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-5 p-6">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Files</h2>
          <p className="mt-1 text-sm text-ink-500">
            Current design: {form.designFileName || "none"}
            {form.designFileSize ? `, ${formatBytes(form.designFileSize)}` : ""}
          </p>
        </div>

        {fileError && (
          <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{fileError}</span>
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-sm font-medium text-ink-700">Replace design ZIP (optional)</p>
            <label className="flex h-56 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ink-200 bg-ink-50/60 px-6 text-center transition-colors hover:border-brand-300 hover:bg-brand-50/40">
              <input
                type="file"
                accept=".zip,application/zip,application/x-zip-compressed"
                onChange={handleDesign}
                className="sr-only"
              />
              <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-surface text-brand-600 shadow-sm">
                <FileArchive className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-ink-700">
                {designFile ? designFile.name : "Choose new .zip file"}
              </p>
              <p className="mt-1 text-xs text-ink-500">
                {designFile ? formatBytes(designFile.size) : "Leave empty to keep current file"}
              </p>
            </label>
          </div>

          <FileDropzone
            label="Replace preview image (optional)"
            accept={{ "image/png": [], "image/jpeg": [], "image/webp": [] }}
            maxMb={10}
            hint="PNG, JPG or WEBP up to 10MB"
            preview={previewSrc || form.previewUrl}
            uploading={uploading}
            progress={progress}
            onFile={handlePreviewFile}
            onRemove={
              previewFile
                ? () => {
                    setPreviewFile(null);
                    setPreviewSrc("");
                  }
                : undefined
            }
          />
        </div>

        {uploading && (
          <div>
            <div className="mb-1.5 flex justify-between text-xs text-ink-500">
              <span>{progress < 100 ? "Uploading..." : "Saving to storage..."}</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-ink-100">
              <div className="h-full bg-brand-600" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        <Button
          variant="secondary"
          onClick={handleReplaceFiles}
          loading={uploading}
          disabled={!designFile && !previewFile}
        >
          Replace files
        </Button>
      </Card>
    </div>
  );
}
