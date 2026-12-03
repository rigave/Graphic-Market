import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Check, CheckCircle2, AlertCircle } from "lucide-react";
import { paymentApi } from "../../api/payment.api";
import { useAuth } from "../../context/AuthContext";
import { startSubscription } from "../../utils/razorpay";
import { notify } from "../../lib/notify";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import { SkeletonCard } from "../../components/ui/Skeleton";

const inr = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

const DURATION = { 30: "1 month", 90: "3 months", 180: "6 months" };
const durationLabel = (days) => DURATION[days] ?? `${days} days`;
const PLAN_NAMES = { starter: "Starter", pro: "Pro", premium: "Premium" };

const planFeatures = [
  "Unlimited downloads",
  "Commercial licence",
  "20 AI images a day",
  "New templates included",
];

export default function PricingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated } = useAuth();

  const [plans, setPlans] = useState([]);
  const [sub, setSub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [buyingId, setBuyingId] = useState(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;

    const requests = [paymentApi.plans()];
    if (isAuthenticated) requests.push(paymentApi.me());

    Promise.all(requests)
      .then(([planList, mySub]) => {
        if (!alive) return;
        setPlans(planList);
        if (mySub !== undefined) setSub(mySub);
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));

    return () => {
      alive = false;
    };
  }, [isAuthenticated]);

  const handleBuy = async (planId) => {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }

    setError("");
    setBuyingId(planId);
    try {
      const updated = await startSubscription({ planId, user });
      setSub(updated);
      notify.success("Payment successful. Your plan is active!");
    } catch (err) {
      notify.error(err.message);
      paymentApi.me().then(setSub).catch(() => {});
    } finally {
      setBuyingId(null);
    }
  };

  const active =
    sub?.status === "ACTIVE" && new Date(sub.currentPeriodEnd).getTime() > now;
  const daysLeft = sub?.currentPeriodEnd
    ? Math.max(
        0,
        Math.ceil((new Date(sub.currentPeriodEnd).getTime() - now) / 86_400_000)
      )
    : 0;

  return (
    <div className="container-page space-y-10 py-12 sm:py-16">
      <section className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
          Choose your plan
        </h1>
        <p className="mt-3 text-sm text-ink-600">
          Unlimited downloads and higher AI Studio limits while your plan is
          active.
        </p>
        <ul className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-x-6 gap-y-2 text-left text-sm text-ink-600">
          {planFeatures.map((feature) => (
            <li key={feature} className="flex items-center gap-1.5">
              <Check className="h-4 w-4 shrink-0 text-success-600" />
              {feature}
            </li>
          ))}
        </ul>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-card border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {active && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-success-200 bg-success-50 p-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-success-600" />
            <div>
              <p className="text-sm font-semibold text-ink-900">
                Current plan: {PLAN_NAMES[sub.planId] ?? sub.planId}
              </p>
              <p className="text-xs text-ink-600">
                {daysLeft} days left, valid until{" "}
                {new Date(sub.currentPeriodEnd).toLocaleDateString("en-IN")}
              </p>
            </div>
          </div>
          <Badge tone="success">Active</Badge>
        </div>
      )}

      <section aria-label="Plans">
        {loading ? (
          <div className="grid gap-6 md:grid-cols-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-3 lg:items-stretch">
            {plans.map((plan, index) => {
              const featured = index === 1;
              const isCurrent = active && sub.planId === plan.id;

              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col rounded-card p-6 ${
                    featured
                      ? "glass ring-2 ring-brand-500 lg:-mt-3 lg:mb-3"
                      : "glass"
                  }`}
                >
                  {featured && (
                    <span className="absolute -top-3 left-6 rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-surface shadow-sm">
                      Most popular
                    </span>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-title font-semibold text-ink-900">
                      {plan.name}
                    </h2>
                    {isCurrent && <Badge tone="brand">Current</Badge>}
                  </div>

                  <p className="mt-3 flex items-baseline gap-1">
                    <span className="text-4xl font-semibold tracking-tight text-ink-900">
                      {inr(plan.amount)}
                    </span>
                    <span className="text-sm text-ink-500">
                      / {durationLabel(plan.durationDays)}
                    </span>
                  </p>

                  <Button
                    onClick={() => handleBuy(plan.id)}
                    loading={buyingId === plan.id}
                    disabled={buyingId !== null}
                    variant={featured ? "primary" : "secondary"}
                    size="lg"
                    className="mt-8 w-full"
                  >
                    {isCurrent
                      ? "Extend plan"
                      : active
                        ? "Switch plan"
                        : "Subscribe"}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {!isAuthenticated && (
        <p className="text-center text-sm text-ink-500">
          <Link
            to="/login"
            state={{ from: location.pathname }}
            className="font-medium text-brand-700 hover:underline"
          >
            Log in
          </Link>{" "}
          to subscribe.
        </p>
      )}
    </div>
  );
}
