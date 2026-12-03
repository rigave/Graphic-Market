import { Loader2 } from "lucide-react";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none cursor-pointer " +
  "transition-[background-color,border-color,color,box-shadow,transform] duration-150 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas " +
  "disabled:pointer-events-none disabled:opacity-55";

const variants = {
  primary:
    "bg-brand-600 text-surface shadow-sm hover:bg-brand-700 active:bg-brand-800 active:translate-y-px",
  secondary:
    "border border-line-strong/70 bg-surface text-ink-700 shadow-sm hover:bg-ink-50 active:bg-ink-100 active:translate-y-px",
  soft: "bg-brand-50 text-brand-700 hover:bg-brand-100 active:bg-brand-200",
  ghost: "text-ink-600 hover:bg-ink-100 hover:text-ink-900 active:bg-ink-200",
  danger:
    "bg-danger-600 text-surface shadow-sm hover:bg-danger-700 active:bg-danger-700 active:translate-y-px",
  dangerSoft:
    "border border-danger-200 bg-danger-50 text-danger-700 hover:bg-danger-100 active:bg-danger-200",
};

const sizes = {
  sm: "h-9 rounded-xl px-3 text-sm",
  md: "h-11 rounded-field px-4 text-sm",
  lg: "h-12 rounded-field px-6 text-[15px]",
  icon: "h-10 w-10 rounded-field",
};

export const buttonClass = ({ variant = "primary", size = "md", className = "" } = {}) =>
  `${base} ${variants[variant]} ${sizes[size]} ${className}`;

export default function Button({
  variant = "primary",
  size = "md",
  className = "",
  loading = false,
  children,
  disabled,
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, size, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && (
        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />
      )}
      {children}
    </button>
  );
}
