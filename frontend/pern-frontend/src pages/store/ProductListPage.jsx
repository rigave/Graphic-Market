import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useProducts } from "../../hooks/useProducts";
import { useDebounce } from "../../hooks/useDebounce";
import ProductCard from "../../components/ProductCard";
import Pagination from "../../components/Pagination";
import { CATEGORIES, SORT_OPTIONS } from "../../utils/constants";
import { formatCategory } from "../../utils/format";

const LIMIT = 12;

export default function ProductListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get("page") ?? 1);
  const category = searchParams.get("category") ?? "";
  const sort = searchParams.get("sort") ?? "newest";

  const [searchInput, setSearchInput] = useState(searchParams.get("search") ?? "");
  const search = useDebounce(searchInput);

  // Update one filter. Changing any filter except page sends you back to page 1.
  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    value ? next.set(key, value) : next.delete(key);
    if (key !== "page") next.delete("page");
    setSearchParams(next);
  };

  // Copy the debounced search into the URL
  useEffect(() => {
    if (search !== (searchParams.get("search") ?? "")) updateParam("search", search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  // Leave out empty values so the backend doesn't get "category="
  const params = { page, limit: LIMIT, sort };
  if (category) params.category = category;
  if (search) params.search = search;

  const { products, meta, loading, error } = useProducts(params);

  const inputClass =
    "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-slate-800">Browse designs</h1>
        <p className="text-slate-500 mt-1">UI kits, icons, templates, and more.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <input
          type="search"
          placeholder="Search products..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className={`${inputClass} flex-1`}
        />
        <select value={category} onChange={(e) => updateParam("category", e.target.value)} className={inputClass}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{formatCategory(c)}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => updateParam("sort", e.target.value)} className={inputClass}>
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {/* Content */}
      {error ? (
        <p className="text-red-600 bg-red-50 rounded-lg p-4">{error}</p>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-slate-200" />
              <div className="p-4 space-y-2">
                <div className="h-3 w-1/3 bg-slate-200 rounded" />
                <div className="h-4 w-2/3 bg-slate-200 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <p className="text-center text-slate-500 py-16">No products found.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      <Pagination
        page={page}
        totalPages={meta?.totalPages}
        onChange={(p) => updateParam("page", String(p))}
      />
    </div>
  );
}