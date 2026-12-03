import { Link } from "react-router-dom";
import { formatCategory, formatPrice } from "../utils/format";

export default function ProductCard({ product }) {
  return (
    <Link
      to={`/products/${product.id}`}
      className="group bg-white rounded-xl border border-slate-200 overflow-hidden hover:shadow-md transition"
    >
      <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
        {product.previewUrl ? (
          <img
            src={product.previewUrl}
            alt={product.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-400">No preview</div>
        )}
      </div>

      <div className="p-4 space-y-1">
        <p className="text-xs font-medium text-indigo-600">{formatCategory(product.category)}</p>
        <h3 className="font-semibold text-slate-800 line-clamp-1">{product.name}</h3>
        <div className="flex items-center justify-between pt-1">
          <span className="font-bold text-slate-900">{formatPrice(product.price, product.currency)}</span>
          {product.isPublished === false && (
            <span className="text-xs rounded bg-amber-100 text-amber-700 px-2 py-0.5">Draft</span>
          )}
        </div>
      </div>
    </Link>
  );
}