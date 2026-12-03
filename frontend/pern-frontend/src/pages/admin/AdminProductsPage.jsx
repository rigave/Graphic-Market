import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Plus, TrendingUp, Pencil, Trash2, Package, AlertCircle } from "lucide-react";
import { productApi } from "../../api/product.api";
import Pagination from "../../components/Pagination";
import { formatCategory, formatDate, formatPrice } from "../../utils/format";
import { notify } from "../../lib/notify";
import PageHeader from "../../components/ui/PageHeader";
import Badge from "../../components/ui/Badge";
import Button, { buttonClass } from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import EmptyState from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";

const LIMIT = 10;

const IconLink = ({ to, label, children }) => (
  <Link
    to={to}
    aria-label={label}
    title={label}
    className="rounded-xl p-2 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-800"
  >
    {children}
  </Link>
);

export default function AdminProductsPage() {
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [toDelete, setToDelete] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = () => {
    setLoading(true);
    setError("");
    const params = { page, limit: LIMIT };
    if (query) params.search = query;
    productApi
      .list(params)
      .then((res) => {
        setProducts(res.data ?? []);
        setMeta(res.meta ?? null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [page, query]);

  const togglePublish = async (product) => {
    setBusyId(product.id);
    try {
      const updated = await productApi.update(product.id, { isPublished: !product.isPublished });
      setProducts((list) =>
        list.map((p) => (p.id === product.id ? { ...p, isPublished: updated.isPublished } : p))
      );
      notify.success(updated.isPublished ? `"${product.name}" published` : `"${product.name}" moved to drafts`);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setBusyId(toDelete.id);
    try {
      await productApi.remove(toDelete.id);
      notify.success(`Deleted "${toDelete.name}"`);
      setToDelete(null);
      if (products.length === 1 && page > 1) setPage(page - 1);
      else load();
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        subtitle="Create, publish, and monitor digital design assets."
        actions={
          <Link to="/admin/products/new" className={buttonClass({ size: "sm" })}>
            <Plus className="h-4 w-4" /> New product
          </Link>
        }
      />

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="card overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-ink-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products"
              className="w-56 bg-transparent text-sm text-ink-800 placeholder:text-ink-400 focus:outline-none"
            />
          </div>
          {meta && (
            <span className="text-xs text-ink-500">{meta.total ?? products.length} total</span>
          )}
        </div>

        {!loading && products.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Package}
              title="No products found"
              description={query ? "Try a different search term." : "Upload your first design asset to get started."}
              action={
                !query && (
                  <Link to="/admin/products/new" className={buttonClass({ size: "sm" })}>
                    <Plus className="h-4 w-4" /> Create product
                  </Link>
                )
              }
            />
          </div>
        ) : (
          <>
            <div className="divide-y divide-ink-100 md:hidden">
              {loading
                ? Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex gap-3 p-4">
                      <Skeleton className="h-12 w-12 rounded-xl" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-1/2" />
                        <Skeleton className="h-3 w-1/3" />
                      </div>
                    </div>
                  ))
                : products.map((p) => (
                    <div
                      key={p.id}
                      className={`flex gap-3 p-4 ${
                        busyId === p.id ? "opacity-50" : ""
                      }`}
                    >
                      {p.previewUrl ? (
                        <img
                          src={p.previewUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-12 w-12 shrink-0 rounded-xl border border-ink-200 bg-ink-100 object-cover"
                        />
                      ) : (
                        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-ink-200 bg-ink-50 text-ink-400">
                          <Package className="h-4 w-4" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/products/${p.id}`}
                            className="line-clamp-2 min-w-0 font-medium text-ink-900 hover:text-brand-600"
                          >
                            {p.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() => togglePublish(p)}
                            disabled={busyId === p.id}
                            title={
                              p.isPublished
                                ? "Click to unpublish"
                                : "Click to publish"
                            }
                            className="shrink-0 cursor-pointer"
                          >
                            <Badge tone={p.isPublished ? "success" : "warn"}>
                              {p.isPublished ? "Published" : "Draft"}
                            </Badge>
                          </button>
                        </div>

                        <p className="mt-0.5 text-xs text-ink-500">
                          {p.category ? formatCategory(p.category) : "—"}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                          <span className="font-medium text-ink-700">
                            {formatPrice(p.price, p.currency)}
                          </span>
                          <span>{p.downloadCount ?? 0} downloads</span>
                          <span>
                            {p.createdAt ? formatDate(p.createdAt) : "—"}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center gap-1">
                          <IconLink
                            to={`/admin/products/${p.id}/trend`}
                            label="Trend"
                          >
                            <TrendingUp className="h-4 w-4" />
                          </IconLink>
                          <IconLink
                            to={`/admin/products/${p.id}/edit`}
                            label="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </IconLink>
                          <button
                            type="button"
                            onClick={() => setToDelete(p)}
                            disabled={busyId === p.id}
                            className="rounded-xl p-2 text-ink-400 transition-colors hover:bg-danger-50 hover:text-danger-600 active:bg-danger-100"
                            aria-label="Delete"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
              <thead className="bg-ink-50/60 text-left text-xs font-medium text-ink-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="hidden px-5 py-3 font-medium md:table-cell">
                    Price
                  </th>
                  <th className="hidden px-5 py-3 text-right font-medium lg:table-cell">
                    Downloads
                  </th>
                  <th className="hidden px-5 py-3 font-medium xl:table-cell">
                    Created
                  </th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {loading
                  ? Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i}>
                        <td className="px-5 py-3.5" colSpan={6}>
                          <Skeleton className="h-10 w-full" />
                        </td>
                      </tr>
                    ))
                  : products.map((p) => (
                      <tr
                        key={p.id}
                        className={`transition-colors hover:bg-ink-50/60 ${busyId === p.id ? "opacity-50" : ""}`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            {p.previewUrl ? (
                              <img
                                src={p.previewUrl}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="h-10 w-10 shrink-0 rounded-xl border border-ink-200 bg-ink-100 object-cover"
                              />
                            ) : (
                              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-ink-200 bg-ink-50 text-ink-400">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                            <div>
                              <Link
                                to={`/products/${p.id}`}
                                className="font-medium text-ink-900 hover:text-brand-600"
                              >
                                {p.name}
                              </Link>
                              <p className="text-xs text-ink-500">
                                {p.category ? formatCategory(p.category) : "—"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => togglePublish(p)}
                            disabled={busyId === p.id}
                            title={p.isPublished ? "Click to unpublish" : "Click to publish"}
                            className="cursor-pointer"
                          >
                            <Badge tone={p.isPublished ? "success" : "warn"}>
                              {p.isPublished ? "Published" : "Draft"}
                            </Badge>
                          </button>
                        </td>
                        <td className="hidden whitespace-nowrap px-5 py-3.5 font-medium text-ink-800 md:table-cell">
                          {formatPrice(p.price, p.currency)}
                        </td>
                        <td className="hidden px-5 py-3.5 text-right font-medium text-ink-700 lg:table-cell">
                          {p.downloadCount ?? 0}
                        </td>
                        <td className="hidden whitespace-nowrap px-5 py-3.5 text-ink-500 xl:table-cell">
                          {p.createdAt ? formatDate(p.createdAt) : "—"}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex justify-end gap-1">
                            <IconLink to={`/admin/products/${p.id}/trend`} label="Trend">
                              <TrendingUp className="h-4 w-4" />
                            </IconLink>
                            <IconLink to={`/admin/products/${p.id}/edit`} label="Edit">
                              <Pencil className="h-4 w-4" />
                            </IconLink>
                            <button
                              type="button"
                              onClick={() => setToDelete(p)}
                              disabled={busyId === p.id}
                              className="rounded-xl p-2 text-ink-400 transition-colors hover:bg-danger-50 hover:text-danger-600 active:bg-danger-100"
                              aria-label="Delete"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
              </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <Pagination page={page} totalPages={meta?.totalPages} onChange={setPage} />

      <Modal
        open={!!toDelete}
        onClose={() => !busyId && setToDelete(null)}
        title="Delete product?"
        description={
          toDelete
            ? `Delete "${toDelete.name}"? This also removes its uploaded design and preview files.`
            : ""
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)} disabled={!!busyId}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={busyId === toDelete?.id}>
              Delete product
            </Button>
          </>
        }
      />
    </div>
  );
}
