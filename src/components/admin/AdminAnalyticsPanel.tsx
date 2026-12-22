import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Package,
  PiggyBank,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  TrendingUp,
  Trophy,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BUSINESS_TYPE_META,
  formatDateTimeShort,
  formatRupiah,
  ORDER_STATUS_META,
} from '../../lib/commerce';
import {
  computeBestSellerItems,
  computeCommunitySavings,
  computeProductVsServiceStats,
  computeTopTransactions,
  filterOrdersByPeriod,
  type AnalyticsPeriod,
} from '../../lib/communityAnalytics';
import {
  buildRwSummary,
  exportBestSellersToCsv,
  exportBusinessesToCsv,
  exportRwSummaryToCsv,
  exportTopTransactionsToCsv,
} from '../../lib/csvExport';
import { KELURAHAN_PROFILE } from '../../lib/kelurahan';
import { supabase } from '../../lib/supabase';
import type {
  Business,
  BusinessType,
  ItemReview,
  OrderRecord,
  OrderReview,
} from '../../types/database';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';

export interface AdminAnalyticsPanelProps {
  businesses: Business[];
}

interface RawAdminOrderRow extends Omit<OrderRecord, 'items' | 'business'> {
  order_items?: OrderRecord['items'] | null;
}

const PERIOD_LABELS: Record<AnalyticsPeriod, string> = {
  all: 'Semua Waktu',
  '30d': '30 Hari',
  '7d': '7 Hari',
  today: 'Hari Ini',
};

/**
 * Community Dashboard Khusus Admin Pengelola (/admin)
 * Menampilkan statistik terpusat aktivitas UMKM warga:
 * 1. Statistik pelaku usaha dipisah eksplisit antara kategori Produk dan Jasa.
 * 2. Laporan transaksi dengan nominal terbesar (Top 10 + CSV).
 * 3. Laporan item/produk & jasa yang paling banyak terjual (Best Seller + CSV).
 * 4. Moderasi ulasan terbaru, sebaran RW 01–11, dan checklist kesiapan rilis.
 */
export function AdminAnalyticsPanel({ businesses }: AdminAnalyticsPanelProps) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [storeReviews, setStoreReviews] = useState<OrderReview[]>([]);
  const [itemReviews, setItemReviews] = useState<ItemReview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  const [period, setPeriod] = useState<AnalyticsPeriod>('all');
  const [bestSellerType, setBestSellerType] = useState<'all' | BusinessType>('all');
  const [bestSellerSort, setBestSellerSort] = useState<'qty' | 'revenue'>('qty');

  const businessById = useMemo(
    () => new Map(businesses.map((b) => [b.id, b])),
    [businesses]
  );

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true);
    try {
      const [ordersRes, revRes, itemRevRes] = await Promise.all([
        supabase
          .from('orders')
          .select('*, order_items(*)')
          .order('created_at', { ascending: false })
          .limit(1000),
        supabase
          .from('business_reviews')
          .select('id, order_id, business_id, reviewer_name, rating, comment, created_at')
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('business_item_reviews')
          .select(
            'id, order_id, business_id, business_item_id, item_name, reviewer_name, rating, comment, created_at'
          )
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

      if (!ordersRes.error && Array.isArray(ordersRes.data)) {
        const normalized: OrderRecord[] = (ordersRes.data as RawAdminOrderRow[]).map((row) => {
          const { order_items: rawItems, ...rest } = row;
          return {
            ...rest,
            total_amount: Number(rest.total_amount) || 0,
            subtotal: Number(rest.subtotal) || 0,
            delivery_fee: Number(rest.delivery_fee) || 0,
            items: Array.isArray(rawItems)
              ? rawItems.map((it) => ({
                  ...it,
                  unit_price: Number(it.unit_price) || 0,
                  quantity: Number(it.quantity) || 0,
                  line_total: Number(it.line_total) || 0,
                }))
              : [],
          };
        });
        setOrders(normalized);
      }

      if (!revRes.error && Array.isArray(revRes.data)) {
        setStoreReviews(revRes.data as OrderReview[]);
      }

      if (!itemRevRes.error && Array.isArray(itemRevRes.data)) {
        setItemReviews(itemRevRes.data as ItemReview[]);
      }
    } catch {
      // Abaikan jika skema belum siap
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

  const periodOrders = useMemo(
    () => filterOrdersByPeriod(orders, period),
    [orders, period]
  );

  const productVsService = useMemo(
    () => computeProductVsServiceStats(businesses, periodOrders),
    [businesses, periodOrders]
  );

  const topTransactions = useMemo(
    () => computeTopTransactions(periodOrders, businesses, 10),
    [periodOrders, businesses]
  );

  const bestSellers = useMemo(
    () =>
      computeBestSellerItems(periodOrders, businesses, {
        typeFilter: bestSellerType,
        sortBy: bestSellerSort,
        limit: 10,
      }),
    [periodOrders, businesses, bestSellerType, bestSellerSort]
  );

  const maxBestSellerMetric = useMemo(() => {
    if (bestSellers.length === 0) return 1;
    return Math.max(
      1,
      ...bestSellers.map((it) =>
        bestSellerSort === 'revenue' ? it.totalRevenue : it.totalQtySold
      )
    );
  }, [bestSellers, bestSellerSort]);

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
    let activeOrders = 0;

    for (const o of periodOrders) {
      if (o.status !== 'cancelled') {
        totalGmv += o.total_amount;
        activeOrders += 1;
      }
      if (o.status === 'completed') completedOrders += 1;
    }

    const ratedStores = approvedBusinesses.filter(
      (b) => (b.rating_count ?? 0) > 0 && typeof b.rating_avg === 'number'
    );
    const avgRating =
      ratedStores.length > 0
        ? ratedStores.reduce((s, b) => s + Number(b.rating_avg ?? 0), 0) / ratedStores.length
        : storeReviews.length > 0
          ? storeReviews.reduce((s, r) => s + r.rating, 0) / storeReviews.length
          : null;

    const openPoCount = approvedBusinesses.filter((b) => Boolean(b.is_open_po)).length;
    const communitySavings = computeCommunitySavings(totalGmv, 0.25);

    return {
      coveredRw,
      qrisCount,
      qrisPercent,
      demoCount,
      completedOrders,
      totalOrders: activeOrders,
      totalGmv,
      avgRating,
      reviewTotalCount: storeReviews.length + itemReviews.length,
      openPoCount,
      communitySavings,
    };
  }, [approvedBusinesses, businesses, periodOrders, rwSummary, storeReviews, itemReviews]);

  const handleDeleteReview = async (kind: 'store' | 'item', reviewId: string) => {
    if (deletingReviewId) return;
    if (!window.confirm('Hapus ulasan ini secara permanen dari tampilan publik?')) return;
    setDeletingReviewId(reviewId);
    try {
      const table = kind === 'store' ? 'business_reviews' : 'business_item_reviews';
      const { error } = await supabase.from(table).delete().eq('id', reviewId);
      if (error) throw new Error(error.message);

      if (kind === 'store') {
        setStoreReviews((prev) => prev.filter((r) => r.id !== reviewId));
      } else {
        setItemReviews((prev) => prev.filter((r) => r.id !== reviewId));
      }
      toast.success('Ulasan berhasil dihapus.');
    } catch {
      toast.error('Gagal menghapus ulasan.');
    } finally {
      setDeletingReviewId(null);
    }
  };

  const handleCopyRoleLinks = async () => {
    const origin = window.location.origin;
    const text = [
      `*Peta Link Resmi 3 Role UMKM Warga — ${KELURAHAN_PROFILE.name}*`,
      ``,
      `Gerbang Masuk / Daftar Akun 3 Role:`,
      `• Login & Registrasi: ${origin}/masuk`,
      ``,
      `1. *Warga / Pembeli (Belanja, Lacak & Favorit):*`,
      `• Katalog Publik: ${origin}/`,
      `• Akun & Dashboard Pembeli: ${origin}/pembeli`,
      ``,
      `2. *Penjual / Pelaku Usaha (Seller Center):*`,
      `• Dashboard Penjual: ${origin}/toko`,
      `• Daftar UMKM Baru: ${origin}/daftar`,
      ``,
      `3. *Admin Pengelola / Pengurus RT-RW:*`,
      `• Community Dashboard & Moderasi: ${origin}/admin`,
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
      <div className="space-y-3" role="status" aria-label="Memuat Community Dashboard">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-52 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Community Dashboard + Filter Periode */}
      <section className="space-y-3 rounded-2xl border border-emerald-200 bg-surface p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-extrabold text-brand-700">
              Community Dashboard · Admin Pengelola
            </span>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight text-ink-primary">
              Statistik Terpusat UMKM {KELURAHAN_PROFILE.name}
            </h2>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadAnalytics()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Segarkan
          </Button>
        </div>

        {/* Filter Periode Analisis Transaksi */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter periode statistik"
          >
            {(['all', '30d', '7d', 'today'] as const).map((pKey) => (
              <button
                key={pKey}
                type="button"
                onClick={() => setPeriod(pKey)}
                aria-pressed={period === pKey}
                className={[
                  'inline-flex min-h-10 items-center rounded-full px-3 text-xs font-extrabold transition-colors cursor-pointer',
                  period === pKey
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-100 text-ink-primary hover:bg-slate-200/70',
                ].join(' ')}
              >
                {PERIOD_LABELS[pKey]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleCopyRoleLinks()}
              leftIcon={<Copy className="h-4 w-4" />}
            >
              Link 3 Role (WA)
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                exportBusinessesToCsv(businesses, 'community-umkm');
                toast.success('CSV seluruh UMKM (dengan jenis Produk/Jasa) diunduh!');
              }}
              leftIcon={<FileSpreadsheet className="h-4 w-4 text-brand-600" />}
            >
              CSV UMKM
            </Button>
          </div>
        </div>
      </section>

      {/* 1. 4 KPI Ringkas Ekosistem */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-xs">
          <Store className="h-5 w-5 text-brand-600" aria-hidden="true" />
          <p className="mt-2 text-2xl font-extrabold text-ink-primary tabular-nums">
            {approvedBusinesses.length}
          </p>
          <p className="text-xs font-semibold text-slate-600">
            UMKM Tayang · {metrics.coveredRw}/{KELURAHAN_PROFILE.totalRw} RW
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-brand-50/40 p-3.5 shadow-xs">
          <TrendingUp className="h-5 w-5 text-brand-700" aria-hidden="true" />
          <p className="mt-2 truncate text-lg font-extrabold text-brand-700 tabular-nums sm:text-xl">
            {formatRupiah(metrics.totalGmv)}
          </p>
          <p className="text-xs font-semibold text-slate-600">
            {metrics.totalOrders} transaksi ({metrics.completedOrders} selesai)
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
            {metrics.reviewTotalCount > 0
              ? `${metrics.reviewTotalCount} ulasan warga`
              : 'Belum ada ulasan'}
          </p>
        </div>
      </section>

      {/* 1B. KALKULATOR DAMPAK EKONOMI LOKAL (0% KOMISI · PENGABDIAN MASYARAKAT) */}
      <section
        aria-labelledby="dampak-ekonomi-heading"
        className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>0% Komisi Platform · 100% untuk Warga</span>
            </span>
            <h3
              id="dampak-ekonomi-heading"
              className="mt-1.5 text-base font-extrabold text-ink-primary"
            >
              Dampak Ekonomi Sirkular {KELURAHAN_PROFILE.name}
            </h3>
          </div>
          <span className="text-xs font-bold text-emerald-900">
            Periode: {PERIOD_LABELS[period]}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-xl border border-emerald-200 bg-surface p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-brand-700">
              <PiggyBank className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Estimasi Komisi Dihemat UMKM</span>
            </div>
            <p className="mt-1.5 text-xl font-extrabold text-brand-700 tabular-nums">
              {formatRupiah(metrics.communitySavings.estimatedCommissionSaved)}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
              Tidak terpotong komisi {metrics.communitySavings.commissionRatePercent}% aplikator
              besar, utuh masuk kantong pelaku usaha.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-surface p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
              <TrendingUp className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span>Perputaran Ekonomi Lokal</span>
            </div>
            <p className="mt-1.5 text-xl font-extrabold text-ink-primary tabular-nums">
              {formatRupiah(metrics.communitySavings.totalGmv)}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
              {metrics.communitySavings.retainedByUmkmPercent}% nilai belanja warga berputar kembali
              di RT/RW setempat.
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <CalendarClock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>UMKM Open PO Tetangga</span>
            </div>
            <p className="mt-1.5 text-xl font-extrabold text-amber-900 tabular-nums">
              {metrics.openPoCount} toko aktif
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-amber-900/80">
              Pre-order masakan rumahan &amp; jadwal jasa terjadwal yang bebas tenggelam di Grup WA.
            </p>
          </div>
        </div>
      </section>

      {/* 2. WAJIB #1: STATISTIK PELAKU USAHA — PRODUK vs JASA */}
      <section
        aria-labelledby="produk-vs-jasa-heading"
        className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 id="produk-vs-jasa-heading" className="text-base font-extrabold text-ink-primary">
              Statistik Pelaku Usaha: Produk vs Jasa
            </h3>
            <p className="text-xs text-slate-600">
              Pemisahan jumlah UMKM, pesanan, dan perputaran omzet ({PERIOD_LABELS[period]})
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-700 tabular-nums">
            Total {productVsService.product.total + productVsService.service.total} Terdaftar
          </span>
        </div>

        {/* Visual Donut SVG + 2 Kartu Rincian Terpisah: Kategori Produk & Kategori Jasa */}
        <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-[170px_1fr]">
          {/* Donut Chart SVG Tajam untuk Layar Proyektor & Mobile */}
          {(() => {
            const radius = 56;
            const circumference = 2 * Math.PI * radius;
            const prodLength = (productVsService.product.percent / 100) * circumference;
            const servLength = circumference - prodLength;
            const totalAll = productVsService.product.total + productVsService.service.total;

            return (
              <div className="mx-auto flex flex-col items-center">
                <div className="relative h-36 w-36">
                  <svg
                    viewBox="0 0 144 144"
                    className="h-full w-full -rotate-90"
                    role="img"
                    aria-label={`Proporsi UMKM: ${productVsService.product.percent}% Produk, ${productVsService.service.percent}% Jasa`}
                  >
                    <circle
                      cx="72"
                      cy="72"
                      r={radius}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="18"
                    />
                    {totalAll > 0 && (
                      <>
                        <circle
                          cx="72"
                          cy="72"
                          r={radius}
                          fill="none"
                          stroke="#00B14F"
                          strokeWidth="18"
                          strokeDasharray={`${prodLength} ${circumference}`}
                          strokeDashoffset={0}
                        />
                        <circle
                          cx="72"
                          cy="72"
                          r={radius}
                          fill="none"
                          stroke="#4F46E5"
                          strokeWidth="18"
                          strokeDasharray={`${servLength} ${circumference}`}
                          strokeDashoffset={-prodLength}
                        />
                      </>
                    )}
                  </svg>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-2xl font-extrabold text-ink-primary tabular-nums">
                      {totalAll}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">Pelaku UMKM</span>
                  </div>
                </div>
                <div className="mt-2 flex items-center gap-3 text-xs font-extrabold">
                  <span className="inline-flex items-center gap-1 text-brand-700">
                    <span className="h-2.5 w-2.5 rounded-full bg-brand-600" />
                    Produk {productVsService.product.percent}%
                  </span>
                  <span className="inline-flex items-center gap-1 text-indigo-700">
                    <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
                    Jasa {productVsService.service.percent}%
                  </span>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-brand-50/40 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-950">
                <Package className="h-4 w-4 text-brand-600" aria-hidden="true" />
                <span>Kategori Produk</span>
              </span>
              <span className="rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-extrabold text-white tabular-nums">
                {productVsService.product.percent}%
              </span>
            </div>
            <p className="text-xs text-slate-600">Makanan, Jajanan, Warung Sembako &amp; Barang</p>
            <div className="grid grid-cols-2 gap-2 border-t border-emerald-200/70 pt-2.5">
              <div>
                <p className="text-2xl font-extrabold text-brand-700 tabular-nums">
                  {productVsService.product.approved}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  UMKM Tayang
                  {productVsService.product.pending > 0
                    ? ` (+${productVsService.product.pending} antre)`
                    : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="truncate text-base font-extrabold text-ink-primary tabular-nums">
                  {formatRupiah(productVsService.product.revenue)}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  {productVsService.product.ordersCount} transaksi
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-indigo-950">
                <Wrench className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>Kategori Jasa</span>
              </span>
              <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-extrabold text-white tabular-nums">
                {productVsService.service.percent}%
              </span>
            </div>
            <p className="text-xs text-slate-600">Servis AC/Elektronik, Jahit, Kesehatan &amp; Les</p>
            <div className="grid grid-cols-2 gap-2 border-t border-indigo-200/70 pt-2.5">
              <div>
                <p className="text-2xl font-extrabold text-indigo-700 tabular-nums">
                  {productVsService.service.approved}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  UMKM Tayang
                  {productVsService.service.pending > 0
                    ? ` (+${productVsService.service.pending} antre)`
                    : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="truncate text-base font-extrabold text-ink-primary tabular-nums">
                  {formatRupiah(productVsService.service.revenue)}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  {productVsService.service.ordersCount} transaksi
                </p>
              </div>
            </div>
          </div>
        </div>
        </div>

        {/* Rincian Sub-Kategori */}
        {productVsService.byCategory.length > 0 && (
          <div className="space-y-1.5 border-t border-slate-100 pt-3">
            <p className="text-xs font-bold text-slate-500">Rincian per Sub-Kategori:</p>
            <div className="flex flex-wrap gap-1.5">
              {productVsService.byCategory.map((sub) => (
                <span
                  key={`${sub.businessType}-${sub.name}`}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
                    sub.businessType === 'service'
                      ? 'bg-indigo-50 text-indigo-800'
                      : 'bg-emerald-50 text-emerald-800'
                  }`}
                >
                  <span>{sub.name}</span>
                  <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums">
                    {sub.approved}/{sub.total}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 3 & 4. Grid 2 Kolom di Layar Lebar: Transaksi Nominal Terbesar & Item Best Seller */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <section
        aria-labelledby="top-transactions-heading"
        className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3
              id="top-transactions-heading"
              className="flex items-center gap-1.5 text-base font-extrabold text-ink-primary"
            >
              <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
              <span>Laporan Transaksi Nominal Terbesar</span>
            </h3>
            <p className="text-xs text-slate-600">
              Top 10 pesanan dengan nilai rupiah tertinggi ({PERIOD_LABELS[period]})
            </p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            disabled={topTransactions.length === 0}
            onClick={() => {
              exportTopTransactionsToCsv(topTransactions);
              toast.success('Laporan CSV Transaksi Terbesar berhasil diunduh!');
            }}
            leftIcon={<Download className="h-4 w-4 text-brand-600" />}
          >
            CSV Transaksi
          </Button>
        </div>

        {topTransactions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-canvas p-5 text-center text-xs font-semibold text-slate-500">
            Belum ada transaksi tercatat pada periode {PERIOD_LABELS[period]}.
          </div>
        ) : (
          <div className="space-y-2">
            {topTransactions.map((tx) => {
              const stMeta = ORDER_STATUS_META[tx.order.status];
              const rankBg =
                tx.rank === 1
                  ? 'bg-amber-400 text-amber-950'
                  : tx.rank === 2
                    ? 'bg-slate-300 text-slate-800'
                    : tx.rank === 3
                      ? 'bg-orange-300 text-orange-950'
                      : 'bg-slate-100 text-slate-600';

              return (
                <article
                  key={tx.order.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-canvas p-3"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${rankBg}`}
                    >
                      #{tx.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold text-brand-700">
                          {tx.order.order_code}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                            tx.businessType === 'service'
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {BUSINESS_TYPE_META[tx.businessType].label}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${stMeta.badgeClass}`}
                        >
                          {stMeta.label}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-extrabold text-ink-primary">
                        {tx.businessName}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-600">
                        Pembeli: {tx.order.customer_name} · {tx.itemCount} pcs ·{' '}
                        {formatDateTimeShort(tx.order.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-sm font-extrabold text-brand-700 tabular-nums sm:text-base">
                      {formatRupiah(tx.order.total_amount)}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. WAJIB #3: LAPORAN ITEM / PRODUK & JASA PALING BANYAK TERJUAL (BEST SELLER) */}
      <section
        aria-labelledby="best-seller-heading"
        className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3
              id="best-seller-heading"
              className="flex items-center gap-1.5 text-base font-extrabold text-ink-primary"
            >
              <Award className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <span>Laporan Item Paling Banyak Terjual (Best Seller)</span>
            </h3>
            <p className="text-xs text-slate-600">
              Peringkat produk makanan &amp; jasa warga berdasarkan jumlah unit terjual
            </p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            disabled={bestSellers.length === 0}
            onClick={() => {
              exportBestSellersToCsv(bestSellers);
              toast.success('Laporan CSV Item Best Seller berhasil diunduh!');
            }}
            leftIcon={<Download className="h-4 w-4 text-brand-600" />}
          >
            CSV Best Seller
          </Button>
        </div>

        {/* Filter Produk/Jasa & Urutan */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: 'Semua' },
                { key: 'product', label: 'Produk' },
                { key: 'service', label: 'Jasa' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setBestSellerType(opt.key)}
                className={[
                  'inline-flex min-h-9 items-center rounded-full px-3 text-xs font-extrabold transition-colors cursor-pointer',
                  bestSellerType === opt.key
                    ? opt.key === 'service'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-ink-primary hover:bg-slate-200/70',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-full bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setBestSellerSort('qty')}
              className={`min-h-8 rounded-full px-2.5 cursor-pointer ${
                bestSellerSort === 'qty'
                  ? 'bg-surface text-brand-700 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Terbanyak
            </button>
            <button
              type="button"
              onClick={() => setBestSellerSort('revenue')}
              className={`min-h-8 rounded-full px-2.5 cursor-pointer ${
                bestSellerSort === 'revenue'
                  ? 'bg-surface text-brand-700 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Omzet
            </button>
          </div>
        </div>

        {bestSellers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-canvas p-5 text-center text-xs font-semibold text-slate-500">
            Belum ada penjualan item tercatat pada filter ini.
          </div>
        ) : (
          <div className="space-y-2.5">
            {bestSellers.map((item) => {
              const metricVal =
                bestSellerSort === 'revenue' ? item.totalRevenue : item.totalQtySold;
              const widthPct = Math.max(8, Math.round((metricVal / maxBestSellerMetric) * 100));

              return (
                <div
                  key={item.key}
                  className="space-y-1.5 rounded-xl border border-slate-200 bg-canvas p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-extrabold text-white">
                        {item.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-extrabold text-ink-primary">
                            {item.itemName}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                              item.businessType === 'service'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {BUSINESS_TYPE_META[item.businessType].label}
                          </span>
                        </div>
                        <p className="truncate text-xs text-slate-600">
                          {item.businessName} · RW {item.businessRw} · {item.orderCount} transaksi
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-sm font-extrabold text-brand-700 tabular-nums">
                        {item.totalQtySold}× terjual
                      </p>
                      <p className="text-xs font-bold text-slate-600 tabular-nums">
                        {formatRupiah(item.totalRevenue)}
                      </p>
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className={`h-full rounded-full ${
                        item.businessType === 'service' ? 'bg-indigo-600' : 'bg-brand-600'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>

      {/* 5. Moderasi Rating & Ulasan Terbaru Warga */}
      {(storeReviews.length > 0 || itemReviews.length > 0) && (
        <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-base font-extrabold text-ink-primary">
              <Star className="h-5 w-5 text-amber-500" aria-hidden="true" />
              <span>Ulasan &amp; Rating Terbaru Warga</span>
            </h3>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
              {storeReviews.length} transaksi · {itemReviews.length} item
            </span>
          </div>

          <div className="space-y-2">
            {storeReviews.slice(0, 5).map((rev) => (
              <div
                key={`sr-${rev.id}`}
                className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-canvas p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold text-amber-600">★ {rev.rating}/5</span>
                    <span className="truncate font-extrabold text-ink-primary">
                      {businessById.get(rev.business_id)?.name ?? 'UMKM Warga'}
                    </span>
                    <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      Transaksi
                    </span>
                  </div>
                  {rev.comment && <p className="mt-1 text-slate-700">“{rev.comment}”</p>}
                  <p className="mt-1 text-[11px] text-slate-500">
                    {rev.reviewer_name} · {formatDateTimeShort(rev.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deletingReviewId === rev.id}
                  onClick={() => void handleDeleteReview('store', rev.id)}
                  aria-label="Hapus ulasan"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}

            {itemReviews.slice(0, 5).map((ir) => (
              <div
                key={`ir-${ir.id}`}
                className="flex items-start justify-between gap-2 rounded-xl border border-emerald-200/70 bg-brand-50/30 p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold text-amber-600">★ {ir.rating}/5</span>
                    <span className="truncate font-extrabold text-brand-700">{ir.item_name}</span>
                    <span className="truncate text-slate-600">
                      ({businessById.get(ir.business_id)?.name ?? 'UMKM'})
                    </span>
                  </div>
                  {ir.comment && <p className="mt-1 text-slate-700">“{ir.comment}”</p>}
                  <p className="mt-1 text-[11px] text-slate-500">
                    {ir.reviewer_name} · {formatDateTimeShort(ir.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deletingReviewId === ir.id}
                  onClick={() => void handleDeleteReview('item', ir.id)}
                  aria-label="Hapus ulasan item"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6. Grafik Batang Sebaran UMKM RW 01–11 */}
      <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-ink-primary">
              Sebaran UMKM per RW ({KELURAHAN_PROFILE.name})
            </h3>
            <p className="text-xs font-bold text-brand-700">
              {metrics.coveredRw} / {KELURAHAN_PROFILE.totalRw} RW Terisi
            </p>
          </div>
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

      {/* 7. Checklist Kesiapan Rilis Lapangan */}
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
              <strong>Minimal 5 UMKM tayang:</strong> Saat ini {approvedBusinesses.length} toko
              aktif ({productVsService.product.approved} Produk, {productVsService.service.approved}{' '}
              Jasa).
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
  );
}
