import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Download,
  FileCheck2,
  ImageOff,
  Layers,
  Search,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import { productApi } from "../../api/product.api";
import { paymentApi } from "../../api/payment.api";
import ProductCard from "../../components/ProductCard";
import { buttonClass } from "../../components/ui/Button";
import { Skeleton } from "../../components/ui/Skeleton";
import { CATEGORIES } from "../../utils/constants";
import { formatCategory } from "../../utils/format";

const inr = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

const DURATION = { 30: "1 month", 90: "3 months", 180: "6 months" };
const durationLabel = (days) => DURATION[days] ?? `${days} days`;

const heroFeatures = [
  { icon: Download, label: "Instant download" },
  { icon: FileCheck2, label: "Commercial licence" },
  { icon: Wand2, label: "AI image generator" },
  { icon: ShieldCheck, label: "Razorpay checkout" },
];

const trust = [
  {
    icon: ShieldCheck,
    title: "Secure checkout",
    copy: "Payments handled by Razorpay.",
  },
  {
    icon: Download,
    title: "Instant access",
    copy: "Download as soon as your plan is active.",
  },
  {
    icon: FileCheck2,
    title: "Commercial licence",
    copy: "Use every asset in client work.",
  },
  {
    icon: Layers,
    title: "New templates included",
    copy: "Fresh designs land in the same library.",
  },
];

const features = [
  {
    icon: Layers,
    title: "Ready-to-ship files",
    copy: "UI kits, icons, illustrations and mockups by category.",
  },
  {
    icon: Sparkles,
    title: "AI visuals on demand",
    copy: "Describe an image and generate it in seconds.",
  },
  {
    icon: FileCheck2,
    title: "One licence, every asset",
    copy: "Commercial use while your plan is active.",
  },
];

const planSummary =
  "Unlimited downloads, commercial licence and 20 AI images a day.";

function Thumb({ product }) {
  if (!product?.previewUrl) {
    return (
      <div className="grid aspect-[4/3] place-items-center rounded-xl bg-ink-100 text-ink-400">
        <ImageOff className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={product.previewUrl}
      alt={product.name}
      loading="lazy"
      decoding="async"
      className="aspect-[4/3] w-full rounded-xl object-cover"
    />
  );
}

function HeroVisual({ products }) {
  const shown = products.slice(0, 4);
  const aiTiles = Math.min(1, 4 - shown.length);
  const placeholders = Math.max(0, 4 - shown.length - aiTiles);

  return (
    <div className="relative mx-auto w-full max-w-lg">
      <div
        aria-hidden
        className="absolute -inset-6 rounded-[2.5rem] bg-brand-200/40 blur-3xl"
      />
      <div className="glass relative rounded-card p-3">
        <div className="grid grid-cols-2 gap-3">
          {shown.map((product) => (
            <Thumb key={product.id} product={product} />
          ))}
          {Array.from({ length: aiTiles }).map((_, index) => (
            <div
              key={`ai-tile-${index}`}
              className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl bg-brand-600 text-center text-surface"
            >
              <Sparkles className="h-5 w-5" />
              <span className="text-xs font-medium">AI Studio</span>
            </div>
          ))}
          {Array.from({ length: placeholders }).map((_, index) => (
            <div
              key={`placeholder-${index}`}
              className="grid aspect-[4/3] place-items-center rounded-xl bg-ink-100 text-ink-300"
            >
              <ImageOff className="h-5 w-5" />
            </div>
          ))}
        </div>
      </div>

      <div className="absolute -bottom-6 -left-3 flex w-72 max-w-[calc(100%-1rem)] items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-card sm:-left-6">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-surface">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-ink-500">AI Studio</p>
          <p className="text-sm font-semibold leading-snug text-ink-900">
            Generate visuals in seconds
          </p>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [plans, setPlans] = useState([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");

  const handleSearch = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("search", query.trim());
    if (category) params.set("category", category);
    navigate(params.toString() ? `/products?${params}` : "/products");
  };

  useEffect(() => {
    let alive = true;

    productApi
      .list({ page: 1, limit: 6, sort: "newest" })
      .then((res) => {
        if (alive) setProducts(res.data ?? []);
      })
      .catch(() => {})
      .finally(() => alive && setProductsLoading(false));

    paymentApi
      .plans()
      .then((list) => {
        if (alive) setPlans(list ?? []);
      })
      .catch(() => {})
      .finally(() => alive && setPlansLoading(false));

    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-48 left-1/2 h-[40rem] w-[40rem] -translate-x-1/2 rounded-full bg-brand-200/45 blur-3xl" />
          <div className="absolute -right-24 top-32 h-72 w-72 rounded-full bg-accent-200/35 blur-3xl" />
        </div>

        <div className="container-page grid items-center gap-16 py-16 lg:min-h-[calc(100vh-4rem)] lg:grid-cols-[1.02fr_0.98fr] lg:gap-12 lg:py-20">
          <div className="min-w-0">
            <h1 className="text-display text-ink-900">
              Design assets that ship faster.
            </h1>
            <p className="mt-5 max-w-lg text-lg text-ink-600">
              Templates, icons and AI visuals, ready for your next launch.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/products" className={buttonClass({ size: "lg" })}>
                Browse designs
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/ai"
                className={buttonClass({ variant: "secondary", size: "lg" })}
              >
                Try AI Studio
              </Link>
            </div>

            <ul className="mt-10 grid max-w-lg gap-3 sm:grid-cols-2">
              {heroFeatures.map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="flex items-center gap-2.5 text-sm font-medium text-ink-700"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface text-brand-600 shadow-sm ring-1 ring-line">
                    <Icon className="h-4 w-4" />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <HeroVisual products={products} />
        </div>
      </section>

      {/* Trust strip */}
      <section className="border-y border-line bg-surface/80">
        <div className="container-page grid gap-5 py-7 sm:grid-cols-2 lg:grid-cols-4">
          {trust.map(({ icon: Icon, title, copy }) => (
            <div key={title} className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-900">{title}</p>
                <p className="mt-0.5 text-xs text-ink-500">{copy}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Latest designs */}
      <section className="container-page py-20 sm:py-24 lg:py-28">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-section text-ink-900">Latest designs</h2>
            <p className="mt-2 max-w-xl text-sm text-ink-600">
              A look at what was added most recently. Every file is ready to
              download.
            </p>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-brand-700 hover:text-brand-800"
          >
            Browse all
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <form
          onSubmit={handleSearch}
          className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              name="search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search designs"
              aria-label="Search designs"
              className="h-11 w-full rounded-field border border-line-strong bg-surface pl-10 pr-3 text-sm text-ink-900 placeholder:text-ink-400 transition-[border-color,box-shadow] hover:border-ink-600 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />
          </div>
          <select
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Category"
            className="h-11 rounded-field border border-line-strong bg-surface px-3 text-sm text-ink-800 transition-[border-color,box-shadow] hover:border-ink-600 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 sm:w-52"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {formatCategory(value)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className={buttonClass({ size: "md", className: "sm:w-auto" })}
          >
            Search
          </button>
        </form>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {productsLoading
            ? Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={`skeleton-${index}`}
                  className="overflow-hidden rounded-card border border-line bg-surface shadow-card"
                >
                  <Skeleton className="aspect-[4/3] w-full rounded-none" />
                  <div className="space-y-2 p-4">
                    <Skeleton className="h-3 w-1/3" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                </div>
              ))
            : products.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  priority={index === 0}
                />
              ))}
        </div>

        {!productsLoading && products.length === 0 && (
          <p className="mt-6 text-sm text-ink-500">
            No designs published yet. Check back soon.
          </p>
        )}
      </section>

      {/* Features */}
      <section className="on-dark bg-ink-900">
        <div className="container-page py-20 sm:py-24 lg:py-28">
          <div className="max-w-2xl">
            <h2 className="text-section text-surface">
              Make the next launch lighter.
            </h2>
            <p className="mt-3 text-base text-surface/65">
              Browse, download and generate from one place.
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {features.map(({ icon: Icon, title, copy }) => (
              <div
                key={title}
                className="rounded-card border border-surface/15 bg-surface/10 p-6 backdrop-blur"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface/10 text-brand-200">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="text-title text-surface">{title}</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-surface/65">
                  {copy}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="container-page py-20 sm:py-24 lg:py-28">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-section text-ink-900">Simple plans</h2>
          <p className="mt-3 text-sm text-ink-600">{planSummary}</p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3 lg:items-stretch">
          {plansLoading
            ? Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={`plan-skeleton-${index}`}
                  className="glass rounded-card p-6"
                >
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="mt-4 h-10 w-1/2" />
                  <Skeleton className="mt-6 h-11 w-full" />
                </div>
              ))
            : plans.map((plan, index) => {
                const featured = index === 1;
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
                      <h3 className="text-base font-semibold text-ink-900">
                        {plan.name}
                      </h3>
                    </div>

                    <p className="mt-3 flex items-baseline gap-1">
                      <span className="text-4xl font-semibold tracking-tight text-ink-900">
                        {inr(plan.amount)}
                      </span>
                      <span className="text-sm text-ink-500">
                        / {durationLabel(plan.durationDays)}
                      </span>
                    </p>

                    <Link
                      to="/pricing"
                      className={buttonClass({
                        variant: featured ? "primary" : "secondary",
                        size: "lg",
                        className: "mt-6 w-full",
                      })}
                    >
                      Choose plan
                    </Link>
                  </div>
                );
              })}
        </div>

        {!plansLoading && plans.length === 0 && (
          <p className="mt-6 text-center text-sm text-ink-500">
            Plans are unavailable right now. Please try again shortly.
          </p>
        )}
      </section>

      {/* Close */}
      <section className="container-page pb-20 sm:pb-24">
        <div className="glass relative overflow-hidden rounded-card px-6 py-12 text-center sm:px-12">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-200/50 blur-3xl"
          />
          <h2 className="relative text-section text-ink-900">
            Browse first, sign up when it fits.
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-sm text-ink-600">
            Create an account to download with a plan or generate with your
            free daily quota.
          </p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/register" className={buttonClass({ size: "lg" })}>
              Create account
            </Link>
            <Link
              to="/products"
              className={buttonClass({ variant: "secondary", size: "lg" })}
            >
              Browse designs
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
