import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { productApi } from "../../api/product.api";
import { useAuth } from "../../context/AuthContext";
import { formatBytes, formatCategory, formatDate, formatPrice } from "../../utils/format";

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
      .catch((err) => setError(err.status === 404 ? "Product not found." : err.message))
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
      // The signed URL expires in 5 minutes, so open it right away
      window.location.href = url;
    } catch (err) {
      setDownloadError(
        err.status === 403 ? "You need an active subscription to download this product." : err.message
      );
    } finally {
      setDownloading(false);
    }
  };

  if (loading) return <p className="text-slate-500">Loading...</p>;

  if (error) {
    return (
      <div className="text-center py-16 space-y-3">
        <p className="text-red-600">{error}</p>
        <Link to="/" className="text-indigo-600 underline">Back to products</Link>
      </div>
    );
  }

  return (
    <div>
      <Link to="/" className="text-sm text-slate-500 hover:text-slate-800">← Back to products</Link>

      <div className="grid md:grid-cols-2 gap-8 mt-4">
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {product.previewUrl ? (
            <img src={product.previewUrl} alt={product.name} className="w-full h-full object-cover" />
          ) : (
            <div className="aspect-[4/3] flex items-center justify-center text-slate-400">No preview</div>
          )}
        </div>

        <div className="space-y-5">
          <div>
            <p className="text-sm font-medium text-indigo-600">{formatCategory(product.category)}</p>
            <h1 className="text-3xl font-bold text-slate-800 mt-1">{product.name}</h1>
            <p className="text-2xl font-bold text-slate-900 mt-3">
              {formatPrice(product.price, product.currency)}
            </p>
          </div>

          <p className="text-slate-600 whitespace-pre-line">{product.description}</p>

          <dl className="grid grid-cols-2 gap-3 text-sm bg-white rounded-xl border border-slate-200 p-4">
            <dt className="text-slate-500">File</dt>
            <dd className="text-slate-800 truncate">{product.designFileName}</dd>
            <dt className="text-slate-500">Size</dt>
            <dd className="text-slate-800">{formatBytes(product.designFileSize)}</dd>
            {product.createdAt && (
              <>
                <dt className="text-slate-500">Added</dt>
                <dd className="text-slate-800">{formatDate(product.createdAt)}</dd>
              </>
            )}
          </dl>

          {downloadError && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{downloadError}</p>
          )}

          <button
            onClick={handleDownload}
            disabled={downloading}
            className="w-full rounded-lg bg-indigo-600 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {downloading ? "Preparing download..." : user ? "Download" : "Log in to download"}
          </button>
        </div>
      </div>
    </div>
  );
}