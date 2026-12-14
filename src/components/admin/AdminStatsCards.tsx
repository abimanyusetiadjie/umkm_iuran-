import { CheckCircle2, Clock } from 'lucide-react';
import { Skeleton } from '../ui/Skeleton';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';

export interface AdminStatsCardsProps {
  approvedCount: number;
  pendingCount: number;
  totalWaClicks: number;
  isLoading?: boolean;
}

export function AdminStatsCards({
  approvedCount,
  pendingCount,
  totalWaClicks,
  isLoading = false,
}: AdminStatsCardsProps) {
  if (isLoading) {
    return (
      <section
        aria-label="Memuat ringkasan statistik"
        className="grid grid-cols-3 gap-2.5 sm:gap-3"
      >
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="space-y-2 rounded-2xl border border-border-subtle bg-surface p-3.5 sm:p-4"
          >
            <Skeleton className="h-8 w-8 rounded-xl" />
            <Skeleton className="h-7 w-14" />
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </section>
    );
  }

  return (
    <section
      aria-label="Ringkasan statistik pengmas"
      className="grid grid-cols-3 gap-2 sm:gap-3"
    >
      <div className="min-w-0 rounded-2xl border border-border-subtle bg-surface p-3 shadow-xs sm:p-4">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-status-approved-bg text-status-approved-text">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="mt-2 truncate text-2xl font-extrabold tracking-tight text-ink-primary sm:mt-2.5 sm:text-3xl">
          {approvedCount.toLocaleString('id-ID')}
        </p>
        <p className="mt-0.5 truncate text-xs font-semibold text-ink-secondary sm:text-sm">
          <span className="sm:hidden">Tayang</span>
          <span className="hidden sm:inline">Total UMKM Tayang</span>
        </p>
      </div>

      <div
        className={[
          'min-w-0 rounded-2xl border bg-surface p-3 shadow-xs sm:p-4',
          pendingCount > 0 ? 'border-amber-300 bg-amber-50/40' : 'border-border-subtle',
        ].join(' ')}
      >
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-status-pending-bg text-status-pending-text">
          <Clock className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="mt-2 truncate text-2xl font-extrabold tracking-tight text-ink-primary sm:mt-2.5 sm:text-3xl">
          {pendingCount.toLocaleString('id-ID')}
        </p>
        <p className="mt-0.5 truncate text-xs font-semibold text-ink-secondary sm:text-sm">
          <span className="sm:hidden">Menunggu</span>
          <span className="hidden sm:inline">Menunggu ACC</span>
        </p>
      </div>

      <div className="min-w-0 rounded-2xl border border-border-subtle bg-surface p-3 shadow-xs sm:p-4">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCFCE7] text-wa-600">
          <WhatsAppIcon className="h-5 w-5" />
        </span>
        <p className="mt-2 truncate text-2xl font-extrabold tracking-tight text-ink-primary sm:mt-2.5 sm:text-3xl">
          {totalWaClicks.toLocaleString('id-ID')}
        </p>
        <p className="mt-0.5 truncate text-xs font-semibold text-ink-secondary sm:text-sm">
          <span className="sm:hidden">Klik WA</span>
          <span className="hidden sm:inline">Total Klik WhatsApp</span>
        </p>
      </div>
    </section>
  );
}
