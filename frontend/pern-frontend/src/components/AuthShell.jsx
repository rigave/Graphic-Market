import { Link } from "react-router-dom";
import { Check } from "lucide-react";

const YEAR = new Date().getFullYear();

const bullets = [
  "Unlimited template downloads",
  "AI image generator included",
  "Commercial licence on every asset",
];

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen bg-surface lg:grid-cols-2">
      {/* Brand panel */}
      <div className="on-dark relative hidden overflow-hidden bg-ink-900 p-12 text-surface lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -left-24 top-1/4 h-80 w-80 rounded-full bg-brand-500/25 blur-3xl" />
          <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-accent-400/15 blur-3xl" />
        </div>

        <Link
          to="/"
          aria-label="MG World home"
          className="relative flex w-fit items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-light focus-visible:ring-offset-2 focus-visible:ring-offset-ink-900"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-white p-1.5 shadow-sm">
            <img
              src="/favicon.svg"
              alt=""
              width={512}
              height={512}
              className="h-full w-full"
            />
          </span>
          <span className="text-lg font-semibold tracking-tight">MG World</span>
        </Link>

        <div className="relative max-w-sm">
          <h2 className="text-3xl font-semibold leading-snug tracking-tight text-surface">
            Design assets that ship faster.
          </h2>
          <ul className="mt-6 space-y-3 text-sm text-surface/75">
            {bullets.map((bullet) => (
              <li key={bullet} className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-success-200" />
                {bullet}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-surface/40">© {YEAR} MG World.</p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-surface px-5 py-12 sm:px-8">
        <div className="w-full max-w-sm motion-safe:animate-fade-up">
          <Link
            to="/"
            aria-label="MG World home"
            className="mb-8 flex w-fit items-center rounded-xl lg:hidden"
          >
            <img
              src="/brand-logo.svg"
              alt="MG World"
              width={350}
              height={100}
              className="h-9 w-auto"
            />
          </Link>

          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1.5 text-sm text-ink-500">{subtitle}</p>
          )}
          <div className="mt-8">{children}</div>
          {footer && (
            <div className="mt-6 text-center text-sm text-ink-500">{footer}</div>
          )}
        </div>
      </div>
    </div>
  );
}
