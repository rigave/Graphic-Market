import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileArchive, AlertCircle } from "lucide-react";
import { productApi } from "../../api/product.api";
import { CATEGORIES } from "../../utils/constants";
import { formatBytes, formatCategory } from "../../utils/format";
import { notify } from "../../lib/notify";
import PageHeader from "../../components/ui/PageHeader";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import FileDropzone from "../../components/upload/FileDropzone";

const MB = 1024 * 1024;
const DESIGN_MAX = 500 * MB;

const initialForm = {
  name: "",
  description: "",
  category: CATEGORIES[0],
  price: "0",
  currency: "USD",
  isPublished: false,
};

const selectClass =
  "h-11 w-full rounded-xl border border-ink-200 bg-surface px-3.5 text-sm text-ink-900 transition-shadow hover:border-ink-300 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100";

export default function CreateProductPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [designFile, setDesignFile] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewSrc, setPreviewSrc] = useState("");
  const [progress, setProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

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

  const handleDesign = (e) => {
    const file = e.target.files[0];
    setError("");
    if (file && file.size > DESIGN_MAX) {
      notify.error("Design file is too large (max 500 MB)");
      e.target.value = "";
      return;
    }
    setDesignFile(file ?? null);
  };

  const handlePreviewFile = (file) => {
    setError("");
    setPreviewFile(file);
    setPreviewSrc(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!designFile || !previewFile) {
      setError("Please choose both a design file and a preview image.");
      return;
    }

    const data = new FormData();
    data.append("name", form.name);
    data.append("description", form.description);
    data.append("category", form.category);
    data.append("price", form.price);
    data.append("currency", form.currency);
    data.append("isPublished", String(form.isPublished));
    data.append("designFile", designFile);
    data.append("previewFile", previewFile);

    setError("");
    setProgress(0);
    setSubmitting(true);
    try {
      await productApi.createWithFiles(data, setProgress);
      notify.success("Product created");
      navigate("/admin/products");
    } catch (err) {
      setError(err.errors?.length ? err.errors.map((x) => x.message).join(". ") : err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Create product"
        subtitle="Upload a design archive and preview image."
      />

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Input
            label="Name"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="Modern SaaS UI Kit"
            required
          />

          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink-700">Description</label>
            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              rows={4}
              required
              placeholder="What's included in this asset pack..."
              className="w-full rounded-xl border border-ink-200 bg-surface px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 transition-shadow hover:border-ink-300 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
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

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-sm font-medium text-ink-700">Design file (max 500 MB)</p>
              <label className="flex h-56 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ink-200 bg-ink-50/60 px-6 text-center transition-colors hover:border-brand-300 hover:bg-brand-50/40">
                <input type="file" onChange={handleDesign} className="sr-only" />
                <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-surface text-brand-600 shadow-sm">
                  <FileArchive className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-ink-700">
                  {designFile ? designFile.name : "Choose design archive"}
                </p>
                <p className="mt-1 text-xs text-ink-500">
                  {designFile ? formatBytes(designFile.size) : "ZIP or source package up to 500 MB"}
                </p>
              </label>
            </div>

            <FileDropzone
              label="Preview image"
              accept={{ "image/png": [], "image/jpeg": [], "image/webp": [] }}
              maxMb={10}
              hint="PNG, JPG or WEBP up to 10MB"
              preview={previewSrc}
              uploading={submitting}
              progress={progress}
              onFile={handlePreviewFile}
              onRemove={() => {
                setPreviewFile(null);
                setPreviewSrc("");
              }}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink-700">
            <input
              type="checkbox"
              name="isPublished"
              checked={form.isPublished}
              onChange={handleChange}
              className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
            />
            Publish immediately
          </label>

          {submitting && (
            <div>
              <div className="mb-1.5 flex justify-between text-xs text-ink-500">
                <span>{progress < 100 ? "Uploading files..." : "Saving to storage..."}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-ink-100">
                <div className="h-full bg-brand-600" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <Button type="submit" loading={submitting}>
              Create product
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate("/admin/products")}
              disabled={submitting}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
