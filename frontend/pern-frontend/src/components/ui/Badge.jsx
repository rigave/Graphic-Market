const tones = {
  brand: "bg-brand-50 text-brand-700 ring-brand-200",
  success: "bg-success-50 text-success-700 ring-success-200",
  warn: "bg-accent-50 text-accent-700 ring-accent-200",
  danger: "bg-danger-50 text-danger-700 ring-danger-200",
  neutral: "bg-ink-100 text-ink-600 ring-ink-200",
};

export default function Badge({ tone = "neutral", className = "", children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
