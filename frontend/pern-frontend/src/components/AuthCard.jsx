// Shared frame for the auth screens (login helpers, verification, reset).
export default function AuthCard({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-md rounded-card border border-line bg-surface p-8 shadow-card">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">
          {title}
        </h1>
        {subtitle && <p className="mb-6 mt-1 text-sm text-ink-500">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}
