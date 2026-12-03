import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Pencil, AlertCircle, BarChart3 } from "lucide-react";
import { adminApi } from "../../api/admin.api";
import { formatDate } from "../../utils/format";
import PageHeader from "../../components/ui/PageHeader";
import Card from "../../components/ui/Card";
import { buttonClass } from "../../components/ui/Button";
import EmptyState from "../../components/ui/EmptyState";
import { Skeleton, SkeletonCard } from "../../components/ui/Skeleton";

const RANGES = [7, 30, 90];

function Chart({ series }) {
  if (!series.length) return null;
  const max = Math.max(...series.map((d) => d.count), 1);

  return (
    <div className="flex h-56 items-end gap-1">
      {series.map((d) => (
        <div key={d.date} className="group relative flex h-full flex-1 flex-col justify-end">
          <div
            className="min-h-[2px] w-full rounded-t bg-brand-500 transition-colors hover:bg-brand-600"
            style={{ height: `${(d.count / max) * 100}%` }}
          />
          <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink-900 px-2 py-0.5 text-xs text-surface group-hover:block">
            {formatDate(d.date)}: {d.count}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function ProductTrendPage() {
  const { id } = useParams();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");

    adminApi
      .productTrend(id, days)
      .then((d) => alive && setData(d))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));

    return () => {
      alive = false;
    };
  }, [id, days]);

  if (error) {
    return (
      <div className="max-w-4xl space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
        <Link to="/admin/products" className={buttonClass({ variant: "secondary", size: "sm" })}>
          Back to products
        </Link>
      </div>
    );
  }

  const busiest = data?.series?.reduce(
    (best, d) => (d.count > (best?.count ?? -1) ? d : best),
    null
  );

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={loading ? "Product trend" : data?.product.name}
        subtitle="Download trend over time."
        actions={
          <>
            <div className="flex rounded-xl border border-ink-200 bg-surface p-1">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setDays(r)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    days === r
                      ? "bg-brand-600 text-surface"
                      : "text-ink-600 hover:bg-ink-100 hover:text-ink-900"
                  }`}
                >
                  {r}d
                </button>
              ))}
            </div>
            <Link
              to={`/admin/products/${id}/edit`}
              className={buttonClass({ variant: "secondary", size: "sm" })}
            >
              <Pencil className="h-4 w-4" /> Edit
            </Link>
          </>
        }
      />

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card>
            <p className="text-sm text-ink-500">Downloads ({days} days)</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-ink-900">
              {data?.total ?? "—"}
            </p>
          </Card>
          <Card>
            <p className="text-sm text-ink-500">All time</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-ink-900">
              {data?.lifetime ?? "—"}
            </p>
          </Card>
          <Card>
            <p className="text-sm text-ink-500">Busiest day</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-ink-900">
              {busiest?.count ?? 0}
            </p>
            {busiest?.count > 0 && (
              <p className="mt-1 text-xs text-ink-400">{formatDate(busiest.date)}</p>
            )}
          </Card>
        </div>
      )}

      <Card>
        <h2 className="mb-4 text-lg font-semibold text-ink-900">Downloads per day</h2>
        {loading ? (
          <Skeleton className="h-56 w-full" />
        ) : data?.total === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No downloads yet"
            description={`No downloads in the last ${days} days.`}
          />
        ) : (
          <Chart series={data.series} />
        )}
      </Card>
    </div>
  );
}
