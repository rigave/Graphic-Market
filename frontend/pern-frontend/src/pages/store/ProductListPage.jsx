import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Package, AlertCircle } from "lucide-react";
import { useProducts } from "../../hooks/useProducts";
import { useDebounce } from "../../hooks/useDebounce";
import ProductCard from "../../components/ProductCard";
import Pagination from "../../components/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import Input from "../../components/ui/Input";
import EmptyState from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { CATEGORIES, SORT_OPTIONS } from "../../utils/constants";
import { formatCategory } from "../../utils/format";

const LIMIT = 12;

const selectClass =
  "h-11 w-full rounded-field border border-line-strong bg-surface px-3.5 text-sm text-ink-800 transition-[border-color,box-shadow] hover:border-ink-600 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";

export default function ProductListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get("page") ?? 1);
  const category = searchParams.get("category") ?? "";
  const sort = searchParams.get("sort") ?? "newest";

  const [searchInput, setSearchInput] = useState(searchParams.get("search") ?? "");
  const search = useDebounce(searchInput);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setSearchParams(next);
  };

  useEffect(() => {
    if (search !== (searchParams.get("search") ?? "")) updateParam("search", search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const params = { page, limit: LIMIT, sort };
  if (category) params.category = category;
  if (search) params.search = search;

  const { products, meta, loading, error } = useProducts(params);

  return (
    <div className="container-page space-y-8 py-10 sm:py-12">
      <PageHeader
        title="Browse designs"
        subtitle="UI kits, icons, templates and commercial-ready assets."
      />

      <div className="card grid gap-3 p-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-[1fr_14rem_14rem]">
        <Input
          type="search"
          icon={Search}
          placeholder="Search products..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <select
          value={category}
          onChange={(e) => updateParam("category", e.target.value)}
          className={selectClass}
          aria-label="Category"
        >
          <option value="">All categories</option>
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {formatCategory(value)}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => updateParam("sort", e.target.value)}
          className={selectClass}
          aria-label="Sort by"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-card border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-card border border-line bg-surface shadow-card"
            >
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-2 p-4">
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No products found"
          description="Try clearing your search or choosing another category."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              priority={index === 0}
            />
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
