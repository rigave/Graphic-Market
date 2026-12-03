import { useEffect, useState } from "react";
import { productApi } from "../api/product.api";

export function useProducts(params) {
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Turn params into a string so the effect only re-runs when values change
  const key = JSON.stringify(params);

  useEffect(() => {
    let cancelled = false; // ignore old responses if the filters change quickly
    setLoading(true);
    setError("");

    productApi
      .list(JSON.parse(key))
      .then((res) => {
        if (cancelled) return;
        setProducts(res.data ?? []);
        setMeta(res.meta ?? null);
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [key]);

  return { products, meta, loading, error };
}