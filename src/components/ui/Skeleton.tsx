import type { HTMLAttributes } from 'react';

export function Skeleton({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={['animate-pulse rounded-lg bg-slate-200', className].filter(Boolean).join(' ')}
      {...props}
    />
  );
}

export function BusinessCardSkeleton() {
  return (
    <article aria-hidden="true" className="flex gap-3 bg-surface py-4 min-[375px]:gap-3.5">
      <Skeleton className="h-[96px] w-[96px] shrink-0 rounded-2xl min-[375px]:h-[112px] min-[375px]:w-[112px] sm:h-[116px] sm:w-[116px]" />
      <div className="flex flex-1 flex-col justify-between py-0.5">
        <div className="space-y-2">
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
        <div className="flex items-center justify-between pt-2">
          <Skeleton className="h-4 w-16 rounded-full" />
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
