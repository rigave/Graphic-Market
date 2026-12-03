export default function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null;

  const btn =
    "px-3 py-1.5 rounded-lg border border-slate-300 text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100";

  return (
    <div className="flex items-center justify-center gap-3 mt-8">
      <button className={btn} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </button>
      <span className="text-sm text-slate-600">Page {page} of {totalPages}</span>
      <button className={btn} disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next
      </button>
    </div>
  );
}