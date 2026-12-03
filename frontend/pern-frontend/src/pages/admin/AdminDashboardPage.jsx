import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, BarChart3 } from "lucide-react";
import { adminApi } from "../../api/admin.api";
import { paymentApi } from "../../api/payment.api";
import { formatDate } from "../../utils/format";
import PageHeader from "../../components/ui/PageHeader";
import Card from "../../components/ui/Card";
import Badge from "../../components/ui/Badge";
import EmptyState from "../../components/ui/EmptyState";
import { Skeleton, SkeletonCard } from "../../components/ui/Skeleton";

const RANGES = [7, 30, 90];
const PLAN_NAMES = { starter: "Starter", pro: "Pro", premium: "Premium" };

function StatCard({ label, value }) {
  return (
    <Card>
      <p className="text-sm text-ink-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-ink-900">{value ?? "—"}</p>
    </Card>
  );
}

function SubscriptionCard() {
  const [sub, setSub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now] = useState(() => Date.now());

  useEffect(() => {
    paymentApi
      .me()
      .then(setSub)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const active = sub?.status === "ACTIVE" && new Date(sub.currentPeriodEnd).getTime() > now;
  const left = sub?.currentPeriodEnd
    ? Math.max(0, Math.ceil((new Date(sub.currentPeriodEnd).getTime() - now) / 86_400_000))
    : 0;

  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-500">Your subscription</p>
        {!loading && (
          <Badge tone={active ? "success" : sub ? "warn" : "neutral"}>
            {active ? "Active" : sub ? "Expired" : "None"}
          </Badge>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-danger-600">{error}</p>}

      {loading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-7 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : (
        <>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">
            {sub ? PLAN_NAMES[sub.planId] ?? sub.planId : "No plan"}
          </p>
          {sub?.currentPeriodEnd && (
            <p className="mt-1 text-xs text-ink-500">
              {active ? `${left} days left` : "Ended"},{" "}
              {new Date(sub.currentPeriodEnd).toLocaleDateString("en-IN")}
            </p>
          )}
          <Link
            to="/pricing"
            className="mt-auto inline-block pt-4 text-sm font-medium text-brand-600 hover:underline"
          >
            {active ? "Extend plan" : "Choose a plan"}
          </Link>
        </>
      )}
    </Card>
  );
}

function DownloadsChart({ series = [] }) {
  if (series.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No downloads yet"
        description="Downloads in the selected period will appear here."
      />
    );
  }
  const max = Math.max(...series.map((d) => d.count), 1);

  return (
    <div className="flex h-48 items-end gap-1">
      {series.map((d) => (
        <div key={d.date} className="group relative flex h-full flex-1 flex-col items-center justify-end">
          <div
            className="min-h-[2px] w-full rounded-t bg-brand-500 transition-colors hover:bg-brand-600"
            style={{ height: `${(d.count / max) * 100}%` }}
          />
          <span className="pointer-events-none absolute -top-7 hidden whitespace-nowrap rounded-lg bg-ink-900 px-2 py-0.5 text-xs text-surface group-hover:block">
            {formatDate(d.date)}: {d.count}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function AdminDashboardPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    adminApi
      .analytics(days)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [days]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Store performance and download activity."
        actions={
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
                Last {r} days
              </button>
            ))}
          </div>
        }
      />

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <SkeletonCard />
        </div>
      ) : (
        data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total products" value={data.totalProducts} />
              <StatCard label="Published" value={data.publishedProducts} />
              <StatCard label={`Downloads (${days} days)`} value={data.totalDownloads} />
              <SubscriptionCard />
            </div>

            <Card>
              <h2 className="mb-4 text-lg font-semibold text-ink-900">Downloads per day</h2>
              <DownloadsChart series={data.downloadsByDay} />
            </Card>

            <div className="card overflow-hidden p-0">
              <div className="border-b border-ink-100 px-5 py-4">
                <h2 className="text-lg font-semibold text-ink-900">Top products</h2>
              </div>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-ink-100">
                  {(data.topProducts ?? []).length === 0 && (
                    <tr>
                      <td className="px-5 py-8 text-center text-ink-500">No downloads yet.</td>
                    </tr>
                  )}
                  {(data.topProducts ?? []).map((p, i) => (
                    <tr key={p.id} className="transition-colors hover:bg-ink-50/60">
                      <td className="w-10 px-5 py-3.5 text-ink-400">{i + 1}</td>
                      <td className="px-5 py-3.5">
                        <Link
                          to={`/admin/products/${p.id}/trend`}
                          className="font-medium text-ink-900 hover:text-brand-600"
                        >
                          {p.name}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-ink-800">
                        {p.downloads}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </div>
  );
}
