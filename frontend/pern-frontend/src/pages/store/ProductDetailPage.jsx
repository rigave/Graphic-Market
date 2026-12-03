import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Download,
  AlertCircle,
  FileArchive,
  ImageIcon,
  FileCheck2,
  ImageOff,
} from "lucide-react";
import { productApi } from "../../api/product.api";
import { useAuth } from "../../context/AuthContext";
import {
  formatBytes,
  formatCategory,
  formatDate,
  formatPrice,
} from "../../utils/format";
import { notify } from "../../lib/notify";
import Badge from "../../components/ui/Badge";
import Button, { buttonClass } from "../../components/ui/Button";
import { Skeleton, SkeletonCard } from "../../components/ui/Skeleton";

const included = [
  { icon: FileArchive, label: "Design file" },
  { icon: ImageIcon, label: "Preview image" },
  { icon: FileCheck2, label: "Commercial licence" },
];

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    setLoading(true);
    productApi
      .getById(id)
      .then(setProduct)
      .catch((err) =>
        setError(err.status === 404 ? "Product not found." : err.message)
      )
      .finally(() => setLoading(false));
  }, [id]);

  const handleDownload = async () => {
    if (!user) {
      navigate("/login", { state: { from: `/products/${id}` } });
      return;
    }
    setDownloadError("");
    setDownloading(true);
    try {
      const { url } = await productApi.getDownloadUrl(id);
      notify.success("Starting download");
      window.location.href = url;
    } catch (err) {
      const message =
        err.status === 403
          ? "You need an active subscription to download this product."
          : err.message;
      setDownloadError(message);
      notify.error(message);
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="container-page grid gap-8 py-10 md:grid-cols-2">
        <Skeleton className="aspect-[4/3] w-full rounded-card" />
        <SkeletonCard />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container-page space-y-5 py-20 text-center">
        <p className="text-sm font-medium text-danger-700">{error}</p>
        <Link
          to="/products"
          className={buttonClass({ variant: "secondary", size: "sm" })}
        >
          <ArrowLeft className="h-4 w-4" /> Back to designs
        </Link>
      </div>
    );
  }

  return (
    <div className="container-page space-y-8 py-10 sm:py-12">
      <Link
        to="/products"
        className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-ink-500 transition-colors hover:text-ink-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back to designs
      </Link>

      <div className="grid gap-8 md:grid-cols-[1.08fr_0.92fr] md:gap-10 lg:gap-12">
        <div className="glass min-w-0 rounded-card p-3">
          {product.previewUrl ? (
            <img
              src={product.previewUrl}
              alt={product.name}
              className="aspect-[4/3] w-full rounded-2xl bg-ink-50 object-contain"
            />
          ) : (
            <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-2xl bg-ink-50 text-ink-400">
              <ImageOff className="h-6 w-6" />
              <span className="text-xs">No preview</span>
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <div>
            <Badge tone="brand">{formatCategory(product.category)}</Badge>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
              {product.name}
            </h1>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-brand-700">
              {formatPrice(product.price, product.currency)}
            </p>
          </div>

          <p className="whitespace-pre-line text-sm leading-relaxed text-ink-600">
            {product.description}
          </p>

          <div className="card p-5">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <dt className="text-ink-500">File</dt>
              <dd className="truncate text-right font-medium text-ink-800">
                {product.designFileName}
              </dd>
              <dt className="text-ink-500">Size</dt>
              <dd className="text-right font-medium text-ink-800">
                {formatBytes(product.designFileSize)}
              </dd>
              {product.createdAt && (
                <>
                  <dt className="text-ink-500">Added</dt>
                  <dd className="text-right font-medium text-ink-800">
                    {formatDate(product.createdAt)}
                  </dd>
                </>
              )}
            </dl>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {included.map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex flex-col items-center gap-2 rounded-card border border-line bg-surface px-3 py-4 text-center"
              >
                <Icon className="h-4 w-4 text-brand-600" />
                <span className="text-xs font-medium text-ink-600">
                  {label}
                </span>
              </div>
            ))}
          </div>

          {downloadError && (
            <div className="flex items-start gap-2 rounded-card border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {downloadError}{" "}
                <Link to="/pricing" className="font-medium underline">
                  View plans
                </Link>
              </span>
            </div>
          )}

          <Button
            size="lg"
            className="w-full"
            onClick={handleDownload}
            loading={downloading}
          >
            <Download className="h-4 w-4" />
            {downloading
              ? "Preparing download..."
              : user
                ? "Download"
                : "Log in to download"}
          </Button>
        </div>
      </div>
    </div>
  );
}
