export const Skeleton = ({ className = "" }) => (
  <div
    className={`rounded-lg bg-ink-200/70 motion-safe:animate-pulse ${className}`}
  />
);

export const SkeletonCard = () => (
  <div className="card space-y-3 p-5">
    <Skeleton className="h-4 w-1/3" />
    <Skeleton className="h-8 w-1/2" />
    <Skeleton className="h-3 w-2/3" />
  </div>
);
