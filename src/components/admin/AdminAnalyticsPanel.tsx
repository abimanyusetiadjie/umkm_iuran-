import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  QrCode,
  RefreshCw,
  Star,
  Store,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatRupiah } from '../../lib/commerce';
import {
  buildRwSummary,
  exportBusinessesToCsv,
  exportRwSummaryToCsv,
} from '../../lib/csvExport';
import { KELURAHAN_PROFILE } from '../../lib/kelurahan';
import { supabase } from '../../lib/supabase';
import type { Business } from '../../types/database';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';

export interface AdminAnalyticsPanelProps {
  businesses: Business[];
}

interface LightOrderRow {
  id: string;
  business_id: string;
  total_amount: number;
  status: string;
}

/**
 * Panel Laporan Dampak Pengabdian Masyarakat & Kesiapan Rilis RW 01–11
 * untuk evaluasi Kelurahan Meruya Utara dan pelaporan kampus.
 */
export function AdminAnalyticsPanel({ businesses }: AdminAnalyticsPanelProps) {
  const [orders, setOrders] = useState<LightOrderRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data } = await supabase
        .from('orders')
        .select('id, business_id, total_amount, status')
        .limit(500);
      if (Array.isArray(data)) {
        setOrders(data as LightOrderRow[]);
      }
    } catch {
      // Abaikan jika tabel orders belum siap
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const approvedBusinesses = useMemo(
    () => businesses.filter((b) => b.status === 'approved'),
    [businesses]
  );

  const rwSummary = useMemo(() => buildRwSummary(businesses), [businesses]);
  const maxRwCount = useMemo(
    () => Math.max(1, ...rwSummary.map((r) => r.total)),
    [rwSummary]
  );

  const metrics = useMemo(() => {
    const coveredRw = rwSummary.filter((r) => r.approved > 0).length;
    const qrisCount = approvedBusinesses.filter((b) => Boolean(b.qris_image_url)).length;
    const qrisPercent =
      approvedBusinesses.length > 0
        ? Math.round((qrisCount / approvedBusinesses.length) * 100)
        : 0;
    const demoCount = businesses.filter((b) => /-dm0\d$/i.test(b.slug)).length;

    let completedOrders = 0;
    let totalGmv = 0;
    const orderCountByBiz = new Map<string, number>();

    for (const o of orders) {
      if (o.status !== 'cancelled') {
        totalGmv += o.total_amount;
        orderCountByBiz.set(o.business_id, (orderCountByBiz.get(o.business_id) ?? 0) + 1);
      }
      if (o.status === 'completed') completedOrders += 1;
    }

    const ratedStores = approvedBusinesses.filter(
      (b) => (b.rating_count ?? 0) > 0 && typeof b.rating_avg === 'number'
    );
    const avgRating =
      ratedStores.length > 0
        ? ratedStores.reduce((s, b) => s + Number(b.rating_avg ?? 0), 0) / ratedStores.length
        : null;

    const topStores = [...approvedBusinesses]
      .map((b) => ({
        business: b,
        ordersCount: orderCountByBiz.get(b.id) ?? 0,
        score: (orderCountByBiz.get(b.id) ?? 0) * 5 + b.wa_clicks,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    return {
      coveredRw,
      qrisCount,
      qrisPercent,
      demoCount,
      completedOrders,
      totalOrders: orders.filter((o) => o.status !== 'cancelled').length,
      totalGmv,
      avgRating,
      ratedCount: ratedStores.length,
      topStores,
    };
  }, [approvedBusinesses, businesses, orders, rwSummary]);

  const handleCopyRoleLinks = async () => {
    const origin = window.location.origin;
    const text = [
      `*Peta Link Resmi UMKM Warga — ${KELURAHAN_PROFILE.name}*`,
      ``,
      `1. *Warga / Pembeli (Belanja 0-Login):*`,
      `${origin}/`,
      ``,
      `2. *Pemilik Toko (Kelola Buka/Tutup, Menu, QRIS, Pesanan):*`,
      `${origin}/toko`,
      ``,
      `3. *Pendaftaran UMKM Baru (Gratis):*`,
      `${origin}/daftar`,
      ``,
      `4. *Panel Pengurus RT/RW:*`,
      `${origin}/admin`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      toast.success('Peta Link 3 Role siap tempel ke Grup WA Kelurahan berhasil disalin!');
    } catch {
      toast.error('Gagal menyalin peta link.');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. 4 KPI Dampak Pengabdian Masyarakat */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-xs">
          <Store className="h-5 w-5 text-brand-600" aria-hidden="true" />
          <p className="mt-2 text-2xl font-extrabold text-ink-primary tabular-nums">
            {approvedBusinesses.length}
          </p>
          <p className="text-xs font-semibold text-slate-600">
            UMKM · {metrics.coveredRw}/{KELURAHAN_PROFILE.totalRw} RW
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-brand-50/40 p-3.5 shadow-xs">
          <TrendingUp className="h-5 w-5 text-brand-700" aria-hidden="true" />
          <p className="mt-2 truncate text-lg font-extrabold text-brand-700 tabular-nums sm:text-xl">
            {formatRupiah(metrics.totalGmv)}
          </p>
          <p className="text-xs font-semibold text-slate-600">
            {metrics.totalOrders} pesanan ({metrics.completedOrders} selesai)
          </p>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-3.5 shadow-xs">
          <QrCode className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <p className="mt-2 text-2xl font-extrabold text-blue-800 tabular-nums">
            {metrics.qrisPercent}%
          </p>
          <p className="text-xs font-semibold text-slate-600">
            {metrics.qrisCount}/{approvedBusinesses.length} aktif QRIS
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5 shadow-xs">
          <Star className="h-5 w-5 text-amber-600" aria-hidden="true" />
          <p className="mt-2 text-2xl font-extrabold text-amber-800 tabular-nums">
            {metrics.avgRating !== null ? metrics.avgRating.toFixed(1) : '—'}
          </p>
          <p className="text-xs font-semibold text-slate-600">
            {metrics.ratedCount > 0 ? `Rating (${metrics.ratedCount} toko)` : 'Belum ada ulasan'}
          </p>
        </div>
      </section>

      {/* 2. Bar Aksi Laporan Ekspor & Salin Link Grup WA */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleCopyRoleLinks()}
            leftIcon={<Copy className="h-4 w-4" />}
          >
            Salin Link 3 Role (WA)
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              exportBusinessesToCsv(businesses, 'laporan-pengmas');
              toast.success('CSV daftar seluruh UMKM berhasil diunduh!');
            }}
            leftIcon={<FileSpreadsheet className="h-4 w-4 text-brand-600" />}
          >
            CSV UMKM
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              exportRwSummaryToCsv(businesses);
              toast.success('CSV sebaran RW 01–11 berhasil diunduh!');
            }}
            leftIcon={<Download className="h-4 w-4 text-brand-600" />}
          >
            CSV RW 01–11
          </Button>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void loadAnalytics()}
          leftIcon={<RefreshCw className="h-4 w-4" />}
        >
          Segarkan
        </Button>
      </section>

      {/* 3. Grafik Batang Sebaran UMKM RW 01–11 */}
      <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-ink-primary">
            Sebaran UMKM per RW ({KELURAHAN_PROFILE.name})
          </h2>
          <span className="text-xs font-bold text-brand-700">
            {metrics.coveredRw} / {KELURAHAN_PROFILE.totalRw} RW Terisi
          </span>
        </div>

        <div className="space-y-2">
          {rwSummary.map((row) => {
            const pct = Math.round((row.total / maxRwCount) * 100);
            return (
              <div key={row.rwCode} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate font-bold text-ink-primary">
                    {row.label}{' '}
                    <span className="font-normal text-slate-500">· {row.areaHint}</span>
                  </span>
                  <span className="shrink-0 font-extrabold text-brand-700 tabular-nums">
                    {row.approved} tayang · {row.waClicks} WA
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${
                      row.approved > 0 ? 'bg-brand-600' : 'bg-slate-200'
                    }`}
                    style={{ width: `${Math.max(row.total > 0 ? 8 : 0, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Top 5 UMKM Paling Aktif & Checklist Kesiapan Rilis */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="space-y-2.5 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
          <h3 className="text-sm font-extrabold text-ink-primary">Top 5 UMKM Paling Aktif</h3>
          {metrics.topStores.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada data aktivitas.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {metrics.topStores.map((entry, index) => (
                <div key={entry.business.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-extrabold text-brand-700">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-ink-primary">
                        {entry.business.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        RW {entry.business.rw} / RT {entry.business.rt}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-right text-xs font-bold text-brand-700 tabular-nums">
                    {entry.ordersCount} order · {entry.business.wa_clicks} WA
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2.5 rounded-2xl border border-emerald-200 bg-brand-50/40 p-4 shadow-xs">
          <h3 className="text-sm font-extrabold text-ink-primary">Checklist Kesiapan Rilis Lapangan</h3>
          <ul className="space-y-2 text-xs">
            <li className="flex items-start gap-2">
              <CheckCircle2
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  approvedBusinesses.length >= 5 ? 'text-brand-600' : 'text-amber-600'
                }`}
              />
              <span>
                <strong>Minimal 5 UMKM tayang:</strong> Saat ini {approvedBusinesses.length} toko aktif.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  metrics.qrisCount > 0 ? 'text-brand-600' : 'text-amber-600'
                }`}
              />
              <span>
                <strong>Adopsi QRIS Toko:</strong> {metrics.qrisCount} toko sudah memasang QRIS.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  metrics.demoCount === 0 ? 'text-brand-600' : 'text-amber-600'
                }`}
              />
              <span>
                <strong>Pembersihan Data Demo:</strong>{' '}
                {metrics.demoCount === 0
                  ? 'Seluruh data adalah UMKM asli!'
                  : `Masih ada ${metrics.demoCount} toko demo (hapus saat peluncuran memakai docs/cleanup_demo_data.sql).`}
              </span>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
