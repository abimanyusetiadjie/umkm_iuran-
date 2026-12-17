import type { HTMLAttributes } from 'react';

export function Skeleton({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={['animate-shimmer rounded-lg', className].filter(Boolean).join(' ')}
      {...props}
    />
  );
}

export function BusinessCardSkeleton() {
  return (
    <article aria-hidden="true" className="flex gap-3.5 bg-surface py-4">
      <Skeleton className="h-[98px] w-[98px] shrink-0 rounded-2xl min-[375px]:h-[108px] min-[375px]:w-[108px]" />
      <div className="flex flex-1 flex-col justify-between py-0.5">
        <div className="space-y-2">
          <Skeleton className="h-4 w-4/5 rounded-full" />
          <Skeleton className="h-3.5 w-3/4 rounded-full" />
          <Skeleton className="h-3.5 w-1/2 rounded-full" />
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>
      </div>
    </article>
  );
}

export function BusinessListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="divide-y divide-slate-100"
      role="status"
      aria-live="polite"
      aria-label="Sedang memuat daftar UMKM warga"
    >
      {Array.from({ length: count }).map((_, index) => (
        <BusinessCardSkeleton key={index} />
      ))}
    </div>
  );
}
