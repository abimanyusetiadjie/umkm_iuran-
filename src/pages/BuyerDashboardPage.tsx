import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { OrderEmptyArtwork } from '../components/ui/AppArtwork';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { SolarIcon } from '../components/ui/SolarIcon';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  BUSINESS_TYPE_META,
  formatDateTimeShort,
  formatRupiah,
  FULFILLMENT_LABELS,
  getSavedOrderHistory,
  inferBusinessType,
  ORDER_STATUS_META,
  type SavedOrderSummary,
} from '../lib/commerce';
import {
  getRtOptionsForRw,
  getRwAreaHint,
  KELURAHAN_PROFILE,
  RW_OPTIONS,
} from '../lib/kelurahan';
import {
  clearSavedBuyerProfile,
  FAVORITES_CHANGED_EVENT,
  getFavoriteBusinessIds,
  getSavedBuyerProfile,
  saveBuyerProfile,
  toggleFavoriteBusinessId,
} from '../lib/preferences';
import { supabase } from '../lib/supabase';
import { isValidWhatsAppNumber, normalizeWhatsAppNumber } from '../lib/whatsapp';
import type { Business, Category, OrderRecord } from '../types/database';

type BuyerTab = 'overview' | 'favorites' | 'profile';

type CategorySummary = Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;

interface RawFavBusiness extends Omit<Business, 'categories'> {
  categories?: CategorySummary | CategorySummary[] | null;
}

function normalizeFavBusiness(row: RawFavBusiness): Business {
  const categoryRelation = Array.isArray(row.categories)
    ? row.categories[0]
    : (row.categories ?? undefined);
  return { ...row, categories: categoryRelation };
}

/**
 * Dashboard Pembeli (/pembeli) — Khusus Role Pembeli (0-Login, data tersimpan aman di HP warga).
 * Menyajikan ringkasan belanja, pesanan yang belum diulas, UMKM favorit, dan profil alamat cepat.
 */
export function BuyerDashboardPage() {
  const navigate = useNavigate();
  usePageTitle('Dashboard Pembeli');

  const [activeTab, setActiveTab] = useState<BuyerTab>('overview');
  const [history, setHistory] = useState<SavedOrderSummary[]>(() => getSavedOrderHistory());
  const [liveOrders, setLiveOrders] = useState<Record<string, OrderRecord>>({});
  const [isLoadingOrders, setIsLoadingOrders] = useState<boolean>(false);

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoriteBusinessIds());
  const [favoriteBusinesses, setFavoriteBusinesses] = useState<Business[]>([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState<boolean>(false);

  const [quickCode, setQuickCode] = useState('');

  // Form Profil Pembeli 0-Login
  const initialProfile = useMemo(() => getSavedBuyerProfile(), []);
  const [buyerName, setBuyerName] = useState<string>(initialProfile?.name ?? '');
  const [buyerWa, setBuyerWa] = useState<string>(initialProfile?.whatsapp ?? '');
  const [buyerRw, setBuyerRw] = useState<string>(initialProfile?.rw ?? '');
  const [buyerRt, setBuyerRt] = useState<string>(initialProfile?.rt ?? '');
  const [buyerAddress, setBuyerAddress] = useState<string>(initialProfile?.address ?? '');

  const loadBuyerOrders = useCallback(async (savedList: SavedOrderSummary[]) => {
    if (savedList.length === 0) {
      setLiveOrders({});
      return;
    }

    setIsLoadingOrders(true);
    try {
      const results = await Promise.all(
        savedList.slice(0, 15).map(async (item) => {
          try {
            const { data } = await supabase.rpc('get_order_by_code', {
              p_order_code: item.order_code,
            });
            if (data && typeof data === 'object' && 'order_code' in data) {
              return [item.order_code, data as OrderRecord] as const;
            }
          } catch {
            // Abaikan error per pesanan
          }
          return null;
        })
      );

      const nextMap: Record<string, OrderRecord> = {};
      for (const entry of results) {
        if (entry) nextMap[entry[0]] = entry[1];
      }
      setLiveOrders(nextMap);
    } finally {
      setIsLoadingOrders(false);
    }
  }, []);

  const loadFavoriteBusinesses = useCallback(async (ids: string[]) => {
    if (ids.length === 0) {
      setFavoriteBusinesses([]);
      return;
    }

    setIsLoadingFavorites(true);
    try {
      const { data, error } = await supabase
        .from('businesses')
        .select('*, categories(id, name, slug, icon)')
        .eq('status', 'approved')
        .in('id', ids.slice(0, 30));

      if (!error && Array.isArray(data)) {
        const normalized = (data as RawFavBusiness[]).map(normalizeFavBusiness);
        const byId = new Map(normalized.map((b) => [b.id, b]));
        const ordered = ids.map((id) => byId.get(id)).filter((b): b is Business => Boolean(b));
        setFavoriteBusinesses(ordered);
      }
    } finally {
      setIsLoadingFavorites(false);
    }
  }, []);

  useEffect(() => {
    const saved = getSavedOrderHistory();
    setHistory(saved);
    void loadBuyerOrders(saved);
  }, [loadBuyerOrders]);

  useEffect(() => {
    void loadFavoriteBusinesses(favoriteIds);
  }, [favoriteIds, loadFavoriteBusinesses]);

  useEffect(() => {
    const syncFavs = () => setFavoriteIds(getFavoriteBusinessIds());
    window.addEventListener(FAVORITES_CHANGED_EVENT, syncFavs);
    window.addEventListener('storage', syncFavs);
    return () => {
      window.removeEventListener(FAVORITES_CHANGED_EVENT, syncFavs);
      window.removeEventListener('storage', syncFavs);
    };
  }, []);

  const handleRefreshAll = () => {
    const saved = getSavedOrderHistory();
    const favs = getFavoriteBusinessIds();
    setHistory(saved);
    setFavoriteIds(favs);
    void loadBuyerOrders(saved);
    void loadFavoriteBusinesses(favs);
    toast.success('Data Dashboard Pembeli diperbarui.');
  };

  const metrics = useMemo(() => {
    let totalSpent = 0;
    let activeCount = 0;
    let completedCount = 0;
    let reviewedCount = 0;
    const unreviewedOrders: OrderRecord[] = [];

    for (const item of history) {
      const live = liveOrders[item.order_code];
      if (live) {
        if (live.status !== 'cancelled') {
          totalSpent += live.total_amount;
        }
        if (live.status === 'completed') {
          completedCount += 1;
          if (live.review) {
            reviewedCount += 1;
          } else {
            unreviewedOrders.push(live);
          }
        } else if (live.status !== 'cancelled') {
          activeCount += 1;
        }
      } else {
        totalSpent += item.total_amount;
      }
    }

    return {
      totalOrders: history.length,
      totalSpent,
      activeCount,
      completedCount,
      reviewedCount,
      unreviewedOrders,
    };
  }, [history, liveOrders]);

  const rtOptions = getRtOptionsForRw(buyerRw);
  const rwHint = getRwAreaHint(buyerRw);

  const handleQuickTrackSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = quickCode.trim().toUpperCase();
    if (!clean) {
      toast.error('Masukkan kode pesanan (contoh: MU-8010).');
      return;
    }
    navigate(`/pesanan/${encodeURIComponent(clean)}`);
  };

  const handleRemoveFavorite = (business: Business) => {
    const { ids } = toggleFavoriteBusinessId(business.id);
    setFavoriteIds(ids);
    toast.success(`${business.name} dihapus dari UMKM Favorit.`);
  };

  const handleSaveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = buyerName.trim();
    const cleanWa = buyerWa.trim();
    if (cleanName.length < 2) {
      toast.error('Nama pembeli minimal 2 karakter.');
      return;
    }
    if (cleanWa && !isValidWhatsAppNumber(cleanWa)) {
      toast.error('Format nomor WhatsApp tidak valid (contoh: 081234567890).');
      return;
    }

    const normalizedWa = cleanWa ? normalizeWhatsAppNumber(cleanWa) : '';
    saveBuyerProfile({
      name: cleanName,
      whatsapp: normalizedWa,
      rw: buyerRw,
      rt: buyerRt,
      address: buyerAddress.trim(),
    });
    if (normalizedWa) setBuyerWa(normalizedWa);
    toast.success('Profil & alamat pembeli disimpan di perangkat Anda!');
  };

  const handleClearProfile = () => {
    clearSavedBuyerProfile();
    setBuyerName('');
    setBuyerWa('');
    setBuyerRw('');
    setBuyerRt('');
    setBuyerAddress('');
    toast.success('Data profil pembeli di HP ini telah dikosongkan.');
  };

  const displayName = buyerName.trim() || 'Warga Meruya Utara';
  const displayWilayah =
    buyerRt && buyerRw
      ? `RT ${buyerRt} / RW ${buyerRw}`
      : buyerRw
        ? `RW ${buyerRw}`
        : KELURAHAN_PROFILE.name;

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-canvas">
        {/* Header Grab Green Khusus Role Pembeli */}
        <header className="bg-brand-600 px-4 pt-[max(0.85rem,env(safe-area-inset-top))] pb-7 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-white">
                <SolarIcon name="user-rounded-bold-duotone" size={25} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-white/20 px-1.5 py-0.5 text-[11px] leading-none font-extrabold tracking-wide uppercase">
                    Pembeli · 0-Login
                  </span>
                </div>
                <h1 className="mt-1 truncate text-base font-extrabold tracking-tight text-white">
                  {displayName}
                </h1>
                <p className="truncate text-xs font-medium text-emerald-50/90">{displayWilayah}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isLoadingOrders}
              aria-label="Segarkan data pembeli"
              className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white/20 px-3 text-xs font-extrabold text-white transition-colors hover:bg-white/30 disabled:opacity-60 cursor-pointer"
            >
              <SolarIcon
                name="refresh-bold-duotone"
                size={18}
                className={isLoadingOrders ? 'animate-spin' : ''}
              />
              <span>Segarkan</span>
            </button>
          </div>
        </header>

        <main className="-mt-4 flex-1 space-y-4 px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
          {/* 1. 4 Kartu KPI Pembeli */}
          <section aria-label="Ringkasan aktivitas pembeli" className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-slate-200 bg-surface p-3.5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">Total Pesanan</span>
                <SolarIcon name="bill-list-bold-duotone" size={18} className="text-brand-600" />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold text-ink-primary tabular-nums">
                {metrics.totalOrders}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-600">
                {metrics.activeCount > 0
                  ? `${metrics.activeCount} sedang diproses`
                  : `${metrics.completedCount} selesai`}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-brand-50/50 p-3.5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-800">Total Belanja</span>
                <SolarIcon name="wallet-money-bold-duotone" size={18} className="text-brand-600" />
              </div>
              <p className="mt-1.5 truncate text-lg font-extrabold text-brand-700 tabular-nums">
                {formatRupiah(metrics.totalSpent)}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-emerald-800">Dukung UMKM warga</p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (metrics.unreviewedOrders.length > 0) {
                  navigate(`/pesanan/${metrics.unreviewedOrders[0].order_code}`);
                } else {
                  setActiveTab('overview');
                }
              }}
              className={[
                'rounded-2xl border p-3.5 text-left shadow-xs transition-transform active:scale-[0.98] cursor-pointer',
                metrics.unreviewedOrders.length > 0
                  ? 'border-amber-300 bg-amber-50/70'
                  : 'border-slate-200 bg-surface',
              ].join(' ')}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-800">Belum Diulas</span>
                <SolarIcon name="star-bold-duotone" size={18} className="text-amber-500" />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold text-ink-primary tabular-nums">
                {metrics.unreviewedOrders.length}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-amber-800">
                {metrics.unreviewedOrders.length > 0
                  ? 'Ketuk untuk beri ★ →'
                  : `${metrics.reviewedCount} sudah diulas`}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('favorites')}
              className="rounded-2xl border border-slate-200 bg-surface p-3.5 text-left shadow-xs transition-transform active:scale-[0.98] cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-700">UMKM Favorit</span>
                <SolarIcon name="heart-bold-duotone" size={18} className="text-rose-500" />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold text-ink-primary tabular-nums">
                {favoriteIds.length}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-600">Toko langganan</p>
            </button>
          </section>

          {/* Banner Pengingat Ulasan (jika ada pesanan selesai belum diulas) */}
          {metrics.unreviewedOrders.length > 0 && (
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 shadow-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                  <SolarIcon name="star-bold-duotone" size={22} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-amber-950">
                    {metrics.unreviewedOrders.length} Pesanan Menunggu Rating
                  </p>
                  <p className="truncate text-xs font-medium text-amber-800">
                    Beri bintang untuk produk &amp; layanan UMKM warga
                  </p>
                </div>
              </div>
              <Link
                to={`/pesanan/${metrics.unreviewedOrders[0].order_code}`}
                className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-amber-500 px-3 text-xs font-extrabold text-white shadow-xs hover:bg-amber-600"
              >
                Nilai ★
              </Link>
            </section>
          )}

          {/* 2. Switcher 3 Tab Internal Pembeli */}
          <div
            role="tablist"
            aria-label="Menu Dashboard Pembeli"
            className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-surface p-1 shadow-xs"
          >
            {(
              [
                { key: 'overview', label: 'Pesanan', count: history.length },
                { key: 'favorites', label: 'Favorit', count: favoriteIds.length },
                { key: 'profile', label: 'Profil Saya', count: null },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.key)}
                  className={[
                    'inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-extrabold transition-colors cursor-pointer',
                    isActive
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100',
                  ].join(' ')}
                >
                  <span className="truncate">{tab.label}</span>
                  {tab.count !== null && tab.count > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none font-extrabold ${
                        isActive ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* 3. Konten per Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-3.5">
              {/* Bar Cepat Lacak Kode Pesanan */}
              <form
                onSubmit={handleQuickTrackSubmit}
                className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-surface p-2 shadow-xs"
              >
                <div className="relative min-w-0 flex-1">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400">
                    <SolarIcon name="magnifer-bold-duotone" size={18} />
                  </span>
                  <input
                    type="text"
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                    placeholder="Lacak kode MU-8010"
                    aria-label="Lacak kode pesanan"
                    className="h-11 w-full rounded-xl bg-canvas pr-3 pl-9 text-base font-bold tracking-wider text-ink-primary uppercase placeholder:font-medium placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-500 focus:bg-surface focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
                  />
                </div>
                <Button type="submit" variant="primary" size="sm" className="min-h-11 px-4">
                  Lacak
                </Button>
              </form>

              {isLoadingOrders && history.length > 0 && Object.keys(liveOrders).length === 0 ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-28 w-full rounded-2xl" />
                  <Skeleton className="h-28 w-full rounded-2xl" />
                </div>
              ) : history.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 bg-surface p-6 text-center shadow-xs">
                  <OrderEmptyArtwork className="mx-auto h-24 w-24" />
                  <h2 className="mt-3 text-base font-extrabold text-ink-primary">
                    Belum Ada Riwayat Belanja
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Pesan makanan atau jasa UMKM Meruya Utara langsung tanpa login. Riwayat, status
                    pesanan, dan rating otomatis muncul di sini.
                  </p>
                  <div className="mt-4">
                    <Link
                      to="/"
                      className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand-600 px-4 text-base font-extrabold text-white hover:bg-brand-700"
                    >
                      Jelajahi UMKM Warga →
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {history.map((item) => {
                    const live = liveOrders[item.order_code];
                    const statusMeta = live ? ORDER_STATUS_META[live.status] : null;
                    const needsReview = Boolean(live && live.status === 'completed' && !live.review);
                    const hasReview = Boolean(live?.review);

                    return (
                      <article
                        key={item.order_code}
                        className="space-y-2.5 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-extrabold text-brand-700">
                                {item.order_code}
                              </span>
                              {statusMeta ? (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${statusMeta.badgeClass}`}
                                >
                                  {statusMeta.label}
                                </span>
                              ) : (
                                <span className="text-xs font-semibold text-slate-500">
                                  {FULFILLMENT_LABELS[item.fulfillment_type]?.shortLabel ?? 'Pesanan'}
                                </span>
                              )}
                            </div>
                            <h3 className="mt-1 truncate text-base font-extrabold text-ink-primary">
                              {live?.business?.name ?? item.business_name}
                            </h3>
                            <p className="text-xs text-slate-500">
                              {formatDateTimeShort(live?.created_at ?? item.created_at)}
                            </p>
                          </div>

                          <p className="shrink-0 text-sm font-extrabold text-brand-700 tabular-nums">
                            {formatRupiah(live?.total_amount ?? item.total_amount)}
                          </p>
                        </div>

                        {live && live.items.length > 0 && (
                          <p className="truncate rounded-xl bg-canvas px-3 py-1.5 text-xs font-medium text-slate-700">
                            {live.items.map((it) => `${it.quantity}× ${it.item_name}`).join(', ')}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <div className="flex items-center gap-1.5">
                            {needsReview ? (
                              <Link
                                to={`/pesanan/${item.order_code}`}
                                className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-amber-500 px-3 text-xs font-extrabold text-white hover:bg-amber-600"
                              >
                                <SolarIcon name="star-bold-duotone" size={15} />
                                <span>Beri Rating &amp; Ulasan</span>
                              </Link>
                            ) : hasReview && live?.review ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-700">
                                <SolarIcon
                                  name="star-bold-duotone"
                                  size={14}
                                  className="text-amber-500"
                                />
                                <span>
                                  Diulas {live.review.rating}/5
                                  {live.item_reviews && live.item_reviews.length > 0
                                    ? ` · ${live.item_reviews.length} item`
                                    : ''}
                                </span>
                              </span>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-2">
                            {live?.business?.slug && (
                              <Link
                                to={`/usaha/${live.business.slug}`}
                                className="inline-flex min-h-10 items-center rounded-xl bg-brand-50 px-3 text-xs font-extrabold text-brand-700 hover:bg-brand-100"
                              >
                                Pesan Lagi
                              </Link>
                            )}
                            <Link
                              to={`/pesanan/${item.order_code}`}
                              className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-xs font-extrabold text-ink-primary hover:bg-slate-50"
                            >
                              Detail →
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'favorites' && (
            <div className="space-y-2.5">
              {isLoadingFavorites ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-24 w-full rounded-2xl" />
                  <Skeleton className="h-24 w-full rounded-2xl" />
                </div>
              ) : favoriteBusinesses.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 bg-surface p-6 text-center shadow-xs">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-500">
                    <SolarIcon name="heart-bold-duotone" size={28} />
                  </div>
                  <h2 className="mt-3 text-base font-extrabold text-ink-primary">
                    Belum Ada UMKM Favorit
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Ketuk ikon hati (♡) di katalog atau halaman toko agar warung dan jasa langganan
                    mudah diakses lagi.
                  </p>
                  <div className="mt-4">
                    <Link
                      to="/"
                      className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand-600 px-4 text-base font-extrabold text-white hover:bg-brand-700"
                    >
                      Cari UMKM Langganan →
                    </Link>
                  </div>
                </div>
              ) : (
                favoriteBusinesses.map((biz) => {
                  const isOpen = biz.is_open !== false;
                  const bType = inferBusinessType(biz);
                  return (
                    <article
                      key={biz.id}
                      className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-surface p-3 shadow-xs"
                    >
                      <Link
                        to={`/usaha/${biz.slug}`}
                        className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100"
                      >
                        <img
                          src={biz.image_url}
                          alt={biz.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                              isOpen
                                ? 'bg-brand-50 text-brand-700'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {isOpen ? 'BUKA' : 'TUTUP'}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                              bType === 'service'
                                ? 'bg-indigo-50 text-indigo-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {BUSINESS_TYPE_META[bType].label}
                          </span>
                          {(biz.rating_count ?? 0) > 0 && typeof biz.rating_avg === 'number' && (
                            <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-amber-700">
                              <SolarIcon
                                name="star-bold-duotone"
                                size={13}
                                className="text-amber-500"
                              />
                              {biz.rating_avg.toFixed(1)}
                            </span>
                          )}
                        </div>
                        <Link
                          to={`/usaha/${biz.slug}`}
                          className="mt-1 block truncate text-sm font-extrabold text-ink-primary hover:text-brand-700"
                        >
                          {biz.name}
                        </Link>
                        <p className="truncate text-xs text-slate-500">
                          RT {biz.rt}/RW {biz.rw} · {biz.address_landmark}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRemoveFavorite(biz)}
                          aria-label={`Hapus ${biz.name} dari favorit`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-500 hover:bg-rose-100 cursor-pointer"
                        >
                          <SolarIcon name="heart-bold-duotone" size={18} />
                        </button>
                        <Link
                          to={`/usaha/${biz.slug}`}
                          className="inline-flex min-h-9 items-center rounded-xl bg-brand-600 px-3 text-xs font-extrabold text-white hover:bg-brand-700"
                        >
                          Pesan
                        </Link>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveProfile}
                className="space-y-3.5 rounded-3xl border border-slate-200 bg-surface p-4 shadow-xs"
              >
                <div>
                  <h2 className="text-base font-extrabold text-ink-primary">
                    Profil &amp; Alamat Cepat Pembeli
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Disimpan lokal di HP Anda agar checkout pesanan berikutnya otomatis terisi.
                  </p>
                </div>

                <div className="space-y-1">
                  <label htmlFor="buyer-name" className="block text-sm font-bold text-ink-primary">
                    Nama Pembeli
                  </label>
                  <input
                    id="buyer-name"
                    type="text"
                    maxLength={60}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Contoh: Ibu Rina / Pak Budi"
                    className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="buyer-wa" className="block text-sm font-bold text-ink-primary">
                    Nomor WhatsApp Aktif
                  </label>
                  <input
                    id="buyer-wa"
                    type="tel"
                    inputMode="tel"
                    value={buyerWa}
                    onChange={(e) => setBuyerWa(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="buyer-rw" className="block text-sm font-bold text-ink-primary">
                      RW
                    </label>
                    <div className="relative">
                      <select
                        id="buyer-rw"
                        value={buyerRw}
                        onChange={(e) => {
                          setBuyerRw(e.target.value);
                          setBuyerRt('');
                        }}
                        className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-canvas pr-9 pl-3.5 text-base text-ink-primary focus:border-brand-600 focus:bg-surface focus:outline-none"
                      >
                        <option value="">Pilih RW</option>
                        {RW_OPTIONS.map((rw) => (
                          <option key={rw} value={rw}>
                            RW {rw}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="buyer-rt" className="block text-sm font-bold text-ink-primary">
                      RT
                    </label>
                    <div className="relative">
                      <select
                        id="buyer-rt"
                        value={buyerRt}
                        onChange={(e) => setBuyerRt(e.target.value)}
                        className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-canvas pr-9 pl-3.5 text-base text-ink-primary focus:border-brand-600 focus:bg-surface focus:outline-none"
                      >
                        <option value="">Pilih RT</option>
                        {rtOptions.map((rt) => (
                          <option key={rt} value={rt}>
                            RT {rt}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>

                {rwHint && (
                  <p className="rounded-xl bg-brand-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                    Kawasan RW {buyerRw}: {rwHint}
                  </p>
                )}

                <div className="space-y-1">
                  <label
                    htmlFor="buyer-address"
                    className="block text-sm font-bold text-ink-primary"
                  >
                    Alamat / Patokan Rumah
                  </label>
                  <input
                    id="buyer-address"
                    type="text"
                    maxLength={160}
                    value={buyerAddress}
                    onChange={(e) => setBuyerAddress(e.target.value)}
                    placeholder="Contoh: Jl. Meruya Utara No. 12, pagar putih"
                    className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                  <Button type="submit" variant="primary" fullWidth>
                    Simpan Profil Pembeli
                  </Button>
                  <Button type="button" variant="secondary" fullWidth onClick={handleClearProfile}>
                    Kosongkan Data HP
                  </Button>
                </div>
              </form>

              {/* Peta Akses 3 Role Pengguna */}
              <section className="space-y-2.5 rounded-3xl border border-slate-200 bg-surface p-4 shadow-xs">
                <h3 className="text-sm font-extrabold text-ink-primary">
                  Akses 3 Role UMKM Warga
                </h3>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-brand-50/70 px-3 py-2.5">
                    <div>
                      <p className="font-extrabold text-brand-700">1. Dashboard Pembeli (Aktif)</p>
                      <p className="text-slate-600">0-Login · Pesanan, Favorit &amp; Ulasan</p>
                    </div>
                    <span className="rounded-full bg-brand-600 px-2.5 py-0.5 font-extrabold text-white">
                      Anda di sini
                    </span>
                  </div>

                  <Link
                    to="/toko"
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-canvas px-3 py-2.5 hover:border-brand-600/40"
                  >
                    <div>
                      <p className="font-extrabold text-ink-primary">
                        2. Dashboard Penjual (Pelaku Usaha)
                      </p>
                      <p className="text-slate-600">Masuk dengan No. WA &amp; PIN 6 angka</p>
                    </div>
                    <span className="font-extrabold text-brand-700">Buka →</span>
                  </Link>

                  <Link
                    to="/admin"
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-canvas px-3 py-2.5 hover:border-brand-600/40"
                  >
                    <div>
                      <p className="font-extrabold text-ink-primary">
                        3. Community Dashboard Admin
                      </p>
                      <p className="text-slate-600">Statistik Produk/Jasa, Best Seller &amp; ACC</p>
                    </div>
                    <span className="font-extrabold text-brand-700">Buka →</span>
                  </Link>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      <BottomNavBar activeTab="pembeli" />
    </MobileShell>
  );
}
