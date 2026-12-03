import { Link } from "react-router-dom";
import { ImageOff } from "lucide-react";
import { formatCategory, formatPrice } from "../utils/format";

export default function ProductCard({ product, priority = false }) {
  return (
    <Link
      to={`/products/${product.id}`}
      className="group flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
    >
      <div className="aspect-[4/3] overflow-hidden bg-ink-100">
        {product.previewUrl ? (
          <img
            src={product.previewUrl}
            alt={product.name}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
            className="h-full w-full bg-ink-100 object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink-400">
            <ImageOff className="h-5 w-5" />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-4">
        <p className="text-xs font-medium text-ink-500">
          {formatCategory(product.category)}
        </p>
        <h3 className="line-clamp-2 text-sm font-semibold text-ink-900">
          {product.name}
        </h3>
        <p className="mt-auto pt-2 text-sm font-semibold text-brand-700">
          {formatPrice(product.price, product.currency)}
        </p>
      </div>
    </Link>
  );
}
