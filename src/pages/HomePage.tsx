import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { notifySuccess } from '../lib/notify';
import { FloatingAssistantButton } from '../components/assistant/FloatingAssistantButton';
import {
  BusinessCard,
  BusinessCarouselCard,
} from '../components/catalog/BusinessCard';
import { CategoryPills } from '../components/catalog/CategoryPills';
import { HomePromoCarousel } from '../components/catalog/HomePromoCarousel';
import { SearchBar } from '../components/catalog/SearchBar';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { InstallAppBanner } from '../components/pwa/InstallAppBanner';
import { ServiceTileArtwork } from '../components/ui/AppArtwork';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { BusinessListSkeleton } from '../components/ui/Skeleton';
import { SolarIcon } from '../components/ui/SolarIcon';

// Lazy-load seluruh drawer berat (vaul/@radix-ui + chatbot engine) — hanya diunduh saat warga benar-benar membukanya!
const WargaAssistantDrawer = lazy(() =>
  import('../components/assistant/WargaAssistantDrawer').then((mod) => ({
    default: mod.WargaAssistantDrawer,
  }))
);
const FilterRTRWDrawer = lazy(() =>
  import('../components/catalog/FilterRTRWDrawer').then((mod) => ({
    default: mod.FilterRTRWDrawer,
  }))
);
const BottomSheet = lazy(() =>
  import('../components/ui/BottomSheet').then((mod) => ({
    default: mod.BottomSheet,
  }))
);
import { getHomePathForRole, useAuth } from '../hooks/useAuth';
import { useBusinesses } from '../hooks/useBusinesses';
import { useCategories } from '../hooks/useCategories';
import { useDebounce } from '../hooks/useDebounce';
import { useDeliveryTariffs } from '../hooks/useDeliveryTariffs';
import { usePageTitle } from '../hooks/usePageTitle';
import { useScrollVisibility } from '../hooks/useScrollDirection';
import { formatRupiah, inferBusinessType } from '../lib/commerce';
import { getRwAreaHint, KELURAHAN_PROFILE, RW_OPTIONS } from '../lib/kelurahan';
import {
  addRecentSearch,
  FAVORITES_CHANGED_EVENT,
  getFavoriteBusinessIds,
  getRecentSearches,
  getTimeBasedGreeting,
  toggleFavoriteBusinessId,
} from '../lib/preferences';
import { supabase } from '../lib/supabase';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import type { Business, BusinessType } from '../types/database';

type SortMode = 'newest' | 'popular';

const QUICK_SEARCH_CHIPS = [
  'Nasi Uduk',
  'Servis AC',
  'Sembako',
  'Jahit',
  'Ayam Bakar',
  'Bimbel',
] as const;

function formatCompactWilayah(rw: string | null, rt: string | null): string | null {
  if (rw && rt) return `RT ${rt} / RW ${rw}`;
  if (rw) return `RW ${rw}`;
  if (rt) return `RT ${rt}`;
  return null;
}

export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile, role } = useAuth();

  const [searchInput, setSearchInput] = useState<string>(() => searchParams.get('q') ?? '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    () => searchParams.get('cat') || null
  );
  const [selectedRw, setSelectedRw] = useState<string | null>(() => {
    const rwParam = searchParams.get('rw');
    return rwParam && RW_OPTIONS.includes(rwParam) ? rwParam : null;
  });
  const [selectedRt, setSelectedRt] = useState<string | null>(() => {
    const rtParam = searchParams.get('rt');
    return rtParam && /^\d{2}$/.test(rtParam) ? rtParam : null;
  });
  const [sortMode, setSortMode] = useState<SortMode>(() =>
    searchParams.get('sort') === 'popular' ? 'popular' : 'newest'
  );
  const [onlyOpen, setOnlyOpen] = useState<boolean>(() => searchParams.get('buka') === '1');
  const [selectedBusinessType, setSelectedBusinessType] = useState<'all' | BusinessType>(() => {
    const jenis = searchParams.get('jenis');
    return jenis === 'product' || jenis === 'service' ? jenis : 'all';
  });
  const [onlyQris, setOnlyQris] = useState<boolean>(() => searchParams.get('qris') === '1');
  const [onlyOpenPo, setOnlyOpenPo] = useState<boolean>(() => searchParams.get('po') === '1');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoriteBusinessIds());
  const [recentSearches, setRecentSearches] = useState<string[]>(() => getRecentSearches());

  const [isWilayahOpen, setIsWilayahOpen] = useState(false);
  const [isTariffInfoOpen, setIsTariffInfoOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const debouncedSearch = useDebounce(searchInput, 300);
  const greeting = useMemo(() => getTimeBasedGreeting(), []);
  usePageTitle();

  // Tunda query tarif Supabase hingga warga benar-benar membuka lembar Tarif Ojek (hemat 1 request saat first load!)
  const { tariffs } = useDeliveryTariffs(false, isTariffInfoOpen);

  // Prefetch ringan chunk halaman Detail Toko saat browser sedang santai (lewati jika mode hemat kuota aktif)
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    const timerId = window.setTimeout(() => {
      void import('./BusinessDetailPage').catch(() => undefined);
    }, 2200);
    return () => window.clearTimeout(timerId);
  }, []);

  // Sinkronkan filter aktif ke URL agar saat kembali dari detail toko filter tetap utuh
  useEffect(() => {
    const nextParams = new URLSearchParams();
    const trimmed = debouncedSearch.trim();
    if (trimmed) nextParams.set('q', trimmed);
    if (selectedCategoryId) nextParams.set('cat', selectedCategoryId);
    if (selectedRw) nextParams.set('rw', selectedRw);
    if (selectedRt) nextParams.set('rt', selectedRt);
    if (sortMode === 'popular') nextParams.set('sort', 'popular');
    if (onlyOpen) nextParams.set('buka', '1');
    if (selectedBusinessType !== 'all') nextParams.set('jenis', selectedBusinessType);
    if (onlyQris) nextParams.set('qris', '1');
    if (onlyOpenPo) nextParams.set('po', '1');

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [
    debouncedSearch,
    selectedCategoryId,
    selectedRw,
    selectedRt,
    sortMode,
    onlyOpen,
    selectedBusinessType,
    onlyQris,
    onlyOpenPo,
    searchParams,
    setSearchParams,
  ]);

  useEffect(() => {
    const clean = debouncedSearch.trim();
    if (clean.length >= 2) {
      setRecentSearches(addRecentSearch(clean));
    }
  }, [debouncedSearch]);

  useEffect(() => {
    const syncFavs = () => setFavoriteIds(getFavoriteBusinessIds());
    window.addEventListener(FAVORITES_CHANGED_EVENT, syncFavs);
    window.addEventListener('storage', syncFavs);
    return () => {
      window.removeEventListener(FAVORITES_CHANGED_EVENT, syncFavs);
      window.removeEventListener('storage', syncFavs);
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 650);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isFooterVisible = useScrollVisibility({
    forceVisible: isWilayahOpen || isAssistantOpen || isTariffInfoOpen,
  });

  const {
    categories,
    isLoading: isCategoriesLoading,
    error: categoriesError,
    refetch: refetchCategories,
  } = useCategories();

  const {
    businesses,
    isLoading: isBusinessesLoading,
    error: businessesError,
    refetch: refetchBusinesses,
  } = useBusinesses({
    search: debouncedSearch,
    categoryId: selectedCategoryId,
    rw: selectedRw,
    rt: selectedRt,
  });

  const selectedCategoryName = useMemo(() => {
    if (!selectedCategoryId) return null;
    return categories.find((cat) => cat.id === selectedCategoryId)?.name ?? null;
  }, [categories, selectedCategoryId]);

  const compactWilayah = formatCompactWilayah(selectedRw, selectedRt);
  const activeRwHint = getRwAreaHint(selectedRw);

  const hasActiveFilter = Boolean(
    searchInput.trim() ||
      selectedCategoryId ||
      selectedRw ||
      selectedRt ||
      onlyOpen ||
      selectedBusinessType !== 'all' ||
      onlyQris ||
      onlyOpenPo
  );

  // Filter buka/jenis/QRIS/Open PO & urutkan toko BUKA terlebih dahulu agar warga tidak kecewa
  const displayedBusinesses = useMemo(() => {
    const filtered = businesses.filter((item) => {
      if (onlyOpen && item.is_open === false) return false;
      if (selectedBusinessType !== 'all' && inferBusinessType(item) !== selectedBusinessType) {
        return false;
      }
      if (onlyQris && !item.qris_image_url) return false;
      if (onlyOpenPo && !item.is_open_po) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      const aOpen = a.is_open !== false ? 1 : 0;
      const bOpen = b.is_open !== false ? 1 : 0;
      if (aOpen !== bOpen) return bOpen - aOpen;
      if (sortMode === 'popular') return b.wa_clicks - a.wa_clicks;
      return 0;
    });
  }, [businesses, sortMode, onlyOpen, selectedBusinessType, onlyQris, onlyOpenPo]);

  const openStoreCount = useMemo(
    () => businesses.filter((b) => b.is_open !== false).length,
    [businesses]
  );

  const popularCarousel = useMemo(() => {
    if (hasActiveFilter || businesses.length < 2) return [];
    return [...businesses]
      .filter((b) => b.is_open !== false)
      .sort((a, b) => b.wa_clicks - a.wa_clicks)
      .slice(0, 6);
  }, [businesses, hasActiveFilter]);

  const lowestTariffFee = useMemo(() => {
    if (tariffs.length === 0) return 3000;
    return Math.min(...tariffs.map((t) => t.fee));
  }, [tariffs]);

  const handleOpenTariffs = useCallback(() => setIsTariffInfoOpen(true), []);
  const handleToggleQris = useCallback(() => setOnlyQris((prev) => !prev), []);
  const handleToggleOpenPo = useCallback(() => setOnlyOpenPo((prev) => !prev), []);

  const handleApplyWilayah = useCallback((rw: string | null, rt: string | null) => {
    setSelectedRw(rw);
    setSelectedRt(rt);
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchInput('');
    setSelectedCategoryId(null);
    setSelectedRw(null);
    setSelectedRt(null);
    setSortMode('newest');
    setOnlyOpen(false);
    setSelectedBusinessType('all');
    setOnlyQris(false);
    setOnlyOpenPo(false);
  }, []);

  const handleToggleFavorite = useCallback(
    (business: Business) => {
      const { isFavorite, ids } = toggleFavoriteBusinessId(business.id);
      setFavoriteIds(ids);
      if (user) {
        if (isFavorite) {
          void supabase
            .from('buyer_favorites')
            .upsert({ user_id: user.id, business_id: business.id })
            .then(
              () => undefined,
              () => undefined
            );
        } else {
          void supabase
            .from('buyer_favorites')
            .delete()
            .eq('user_id', user.id)
            .eq('business_id', business.id)
            .then(
              () => undefined,
              () => undefined
            );
        }
      }
      notifySuccess(
        isFavorite
          ? `${business.name} disimpan ke Favorit!`
          : `${business.name} dihapus dari Favorit.`
      );
    },
    [user]
  );

  const handleRetry = useCallback(() => {
    if (categoriesError) {
      void refetchCategories();
    }
    void refetchBusinesses();
  }, [categoriesError, refetchBusinesses, refetchCategories]);

  const handleWhatsAppClick = useCallback((business: Business) => {
    const waUrl = buildWhatsAppUrl(
      business.whatsapp_number,
      business.name,
      KELURAHAN_PROFILE.name
    );

    void supabase.rpc('increment_wa_clicks', { target_id: business.id }).then(
      () => undefined,
      () => undefined
    );

    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }, []);

  const handleScrollHome = useCallback(() => {
    setIsWilayahOpen(false);
    setIsAssistantOpen(false);
    setIsTariffInfoOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-surface">
        <h1 className="sr-only">
          {KELURAHAN_PROFILE.appName} — Platform Pesan, Jemput &amp; Antar UMKM {KELURAHAN_PROFILE.name},{' '}
          {KELURAHAN_PROFILE.district}, {KELURAHAN_PROFILE.city}
        </h1>

        {/* 1. Header Grab Green (#00B14F) + Floating White Pill Search */}
        <header className="bg-brand-600 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-9 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <BrandLogo size="sm" variant="light" />

              <button
                type="button"
                onClick={() => setIsWilayahOpen(true)}
                aria-label="Ubah filter wilayah RW dan RT"
                className="flex min-w-0 flex-1 flex-col text-left cursor-pointer"
              >
                <span className="text-xs font-semibold text-emerald-50/90">{greeting}</span>
                <span className="flex items-center gap-1 text-sm font-extrabold text-white">
                  <SolarIcon name="map-point-bold-duotone" size={16} className="text-amber-300" />
                  <span className="truncate">
                    {compactWilayah ? `${compactWilayah} · Meruya Utara` : 'Meruya Utara · 11 RW'}
                  </span>
                  <SolarIcon name="alt-arrow-down-linear" size={15} className="text-white/85" />
                </span>
              </button>
            </div>

            {user && role ? (
              <Link
                to={getHomePathForRole(role)}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-brand-700 shadow-xs transition-transform active:scale-95"
              >
                <SolarIcon
                  name={
                    role === 'admin'
                      ? 'shield-check-bold-duotone'
                      : role === 'seller'
                        ? 'shop-2-bold-duotone'
                        : 'user-rounded-bold-duotone'
                  }
                  size={15}
                />
                <span className="max-w-[92px] truncate">
                  {role === 'admin'
                    ? 'Admin'
                    : role === 'seller'
                      ? 'Toko Saya'
                      : profile?.full_name.split(' ')[0] || 'Akun'}
                </span>
              </Link>
            ) : (
              <Link
                to="/masuk"
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-extrabold text-brand-700 shadow-xs transition-transform active:scale-95"
              >
                <SolarIcon name="login-2-bold-duotone" size={15} />
                <span>Masuk</span>
              </Link>
            )}
          </div>
        </header>

        {/* Floating Grab Search Pill (Sticky, bersih tanpa ikon duplikat) */}
        <div className="sticky top-0 z-20 -mt-6 px-4 pb-2">
          <SearchBar
            variant="grab"
            value={searchInput}
            onChange={setSearchInput}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            placeholder="Cari makanan, jasa, atau warung..."
          />

          {isSearchFocused && searchInput.trim() === '' && (
            <div
              aria-label="Saran pencarian cepat"
              className="mt-2 flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-100 bg-surface p-2 shadow-sm no-scrollbar"
            >
              {recentSearches.map((recent) => (
                <button
                  key={`rec-${recent}`}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setSearchInput(recent);
                    setIsSearchFocused(false);
                  }}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-canvas px-3 py-1.5 text-xs font-bold text-ink-primary hover:bg-slate-100 active:scale-95 cursor-pointer"
                >
                  <SolarIcon name="clock-circle-bold-duotone" size={14} className="text-slate-400" />
                  <span>{recent}</span>
                </button>
              ))}
              {QUICK_SEARCH_CHIPS.filter(
                (chip) => !recentSearches.some((r) => r.toLowerCase() === chip.toLowerCase())
              ).map((keyword) => (
                <button
                  key={keyword}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setSearchInput(keyword);
                    setIsSearchFocused(false);
                  }}
                  className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-brand-50 px-3.5 py-1.5 text-xs font-bold text-brand-700 transition-colors hover:bg-brand-100 active:scale-95 cursor-pointer"
                >
                  {keyword}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. ANATOMI ASLI GRAB: Ikon Bulat 3D Kategori → Banner Promo Geser → Chip Filter */}
        <section aria-label="Kategori dan sorotan UMKM warga" className="bg-surface pt-2 pb-3.5">
          <div className="px-4">
            <CategoryPills
              categories={categories}
              selectedCategoryId={selectedCategoryId}
              onSelect={setSelectedCategoryId}
              isLoading={isCategoriesLoading}
            />
          </div>

          {/* Banner Promo Visual Geser Khusus Pembeli (Ojek · Open PO · QRIS) */}
          {!hasActiveFilter && (
            <HomePromoCarousel
              lowestTariffFee={lowestTariffFee}
              onlyQris={onlyQris}
              onlyOpenPo={onlyOpenPo}
              onOpenTariffs={handleOpenTariffs}
              onToggleQris={handleToggleQris}
              onToggleOpenPo={handleToggleOpenPo}
            />
          )}

          {/* Baris Filter Ringkas Solar Bold-Duotone */}
          <div className="mt-3 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => setOnlyOpen((prev) => !prev)}
              aria-pressed={onlyOpen}
              className={[
                'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                onlyOpen
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-ink-primary hover:bg-slate-200/70',
              ].join(' ')}
            >
              <SolarIcon name="check-circle-bold-duotone" size={16} />
              <span>Buka</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setSelectedBusinessType((prev) => (prev === 'product' ? 'all' : 'product'))
              }
              aria-pressed={selectedBusinessType === 'product'}
              className={[
                'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                selectedBusinessType === 'product'
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-ink-primary hover:bg-slate-200/70',
              ].join(' ')}
            >
              <SolarIcon name="bag-4-bold-duotone" size={16} />
              <span>Produk</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setSelectedBusinessType((prev) => (prev === 'service' ? 'all' : 'service'))
              }
              aria-pressed={selectedBusinessType === 'service'}
              className={[
                'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                selectedBusinessType === 'service'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-ink-primary hover:bg-slate-200/70',
              ].join(' ')}
            >
              <SolarIcon name="settings-bold-duotone" size={16} />
              <span>Jasa</span>
            </button>

            <button
              type="button"
              onClick={() => setOnlyOpenPo((prev) => !prev)}
              aria-pressed={onlyOpenPo}
              className={[
                'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                onlyOpenPo
                  ? 'bg-amber-500 text-white'
                  : 'bg-amber-50 text-amber-900 hover:bg-amber-100',
              ].join(' ')}
            >
              <SolarIcon name="clock-circle-bold-duotone" size={16} />
              <span>Open PO</span>
            </button>

            <button
              type="button"
              onClick={() => setIsWilayahOpen(true)}
              className={[
                'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                compactWilayah
                  ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-600/40'
                  : 'bg-slate-100 text-ink-primary hover:bg-slate-200/70',
              ].join(' ')}
            >
              <SolarIcon name="tuning-2-bold-duotone" size={16} />
              <span>{compactWilayah ?? 'RW / RT'}</span>
            </button>

            <button
              type="button"
              onClick={() => setOnlyQris((prev) => !prev)}
              aria-pressed={onlyQris}
              className={[
                'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                onlyQris
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-ink-primary hover:bg-slate-200/70',
              ].join(' ')}
            >
              <SolarIcon name="qr-code-bold-duotone" size={16} />
              <span>QRIS</span>
            </button>

            <button
              type="button"
              onClick={() => setSortMode(sortMode === 'popular' ? 'newest' : 'popular')}
              aria-pressed={sortMode === 'popular'}
              className={[
                'inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                sortMode === 'popular'
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-ink-primary hover:bg-slate-200/70',
              ].join(' ')}
            >
              {sortMode === 'popular' ? (
                <SolarIcon name="fire-bold-duotone" size={16} />
              ) : (
                <SolarIcon name="stars-minimalistic-bold-duotone" size={16} />
              )}
              <span>Ramai</span>
            </button>

            {selectedCategoryName && (
              <button
                type="button"
                onClick={() => setSelectedCategoryId(null)}
                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-brand-50 px-3.5 py-1.5 text-xs font-bold text-brand-700 cursor-pointer"
              >
                <span>{selectedCategoryName}</span>
                <SolarIcon name="close-circle-bold-duotone" size={16} />
              </button>
            )}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
              >
                <SolarIcon name="restart-bold-duotone" size={16} />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="mt-2.5 px-4">
            <InstallAppBanner />
          </div>
        </section>

        {/* Pemisah seksi halus khas Grab */}
        <div className="h-2 bg-slate-100" aria-hidden="true" />

        {/* 3. Konten Katalog Pure Grab Clean List */}
        <main className="flex-1 bg-surface pb-[calc(9rem+env(safe-area-inset-bottom))]">
          {isBusinessesLoading ? (
            <div className="px-4">
              <BusinessListSkeleton count={4} />
            </div>
          ) : businessesError ? (
            <div className="p-4">
              <section
                role="alert"
                className="rounded-2xl border border-red-200 bg-surface p-6 text-center"
              >
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-rejected-bg text-status-rejected-text">
                  <SolarIcon name="danger-circle-bold-duotone" size={24} />
                </div>
                <h2 className="mt-3 text-lg font-bold text-ink-primary">
                  Gagal Memuat Daftar UMKM
                </h2>
                <p className="mt-1.5 text-base leading-relaxed text-ink-secondary">
                  {businessesError}
                </p>
                <div className="mt-5">
                  <Button
                    variant="primary"
                    fullWidth
                    onClick={handleRetry}
                    leftIcon={<SolarIcon name="refresh-bold-duotone" size={19} />}
                  >
                    Coba Lagi
                  </Button>
                </div>
              </section>
            </div>
          ) : displayedBusinesses.length === 0 ? (
            <div className="p-4">
              <section className="rounded-2xl border border-border-subtle bg-canvas p-6 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                  {hasActiveFilter ? (
                    <SolarIcon name="magnifer-bold-duotone" size={28} />
                  ) : (
                    <SolarIcon name="shop-2-bold-duotone" size={28} />
                  )}
                </div>

                <h2 className="mt-3.5 text-lg font-bold text-ink-primary">
                  {hasActiveFilter ? 'UMKM Belum Ditemukan' : 'Belum Ada UMKM yang Tayang'}
                </h2>

                <p className="mt-1.5 text-base leading-relaxed text-ink-secondary">
                  {hasActiveFilter
                    ? 'Coba ubah kata kunci, matikan filter tertentu, atau pilih Semua RW.'
                    : `Jadilah pelaku UMKM pertama di ${KELURAHAN_PROFILE.name}. Gratis tanpa buat akun!`}
                </p>

                {hasActiveFilter && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                    {QUICK_SEARCH_CHIPS.slice(0, 4).map((keyword) => (
                      <button
                        key={`empty-${keyword}`}
                        type="button"
                        onClick={() => {
                          setSelectedCategoryId(null);
                          setSelectedRw(null);
                          setSelectedRt(null);
                          setOnlyOpen(false);
                          setSelectedBusinessType('all');
                          setOnlyQris(false);
                          setOnlyOpenPo(false);
                          setSearchInput(keyword);
                        }}
                        className="inline-flex min-h-10 items-center rounded-full border border-emerald-200 bg-surface px-3 py-1 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
                      >
                        Coba “{keyword}”
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-5 space-y-3">
                  {hasActiveFilter && (
                    <Button
                      variant="primary"
                      fullWidth
                      onClick={handleResetFilters}
                      leftIcon={<SolarIcon name="restart-bold-duotone" size={19} />}
                    >
                      Reset Semua Filter
                    </Button>
                  )}

                  <Link
                    to="/daftar"
                    state={{ fromInternal: true }}
                    className={[
                      'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-base font-semibold transition-colors',
                      hasActiveFilter
                        ? 'border border-slate-300 bg-surface text-ink-primary hover:bg-slate-50'
                        : 'bg-brand-600 text-white hover:bg-brand-700',
                    ].join(' ')}
                  >
                    <SolarIcon name="add-circle-bold-duotone" size={20} />
                    <span>Daftarkan Usaha Gratis</span>
                  </Link>
                </div>
              </section>
            </div>
          ) : (
            <>
              {/* Strip Horizontal "Populer & Buka di Meruya Utara" */}
              {popularCarousel.length > 0 && (
                <>
                  <section aria-label="UMKM populer di Meruya Utara" className="py-3.5">
                    <div className="mb-2.5 flex items-center justify-between gap-2 px-4">
                      <h2 className="text-base font-extrabold tracking-tight text-ink-primary">
                        Populer &amp; Sedang Buka
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setSortMode('popular');
                          document
                            .getElementById('semua-umkm-heading')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        aria-label="Urutkan semua UMKM berdasarkan paling ramai"
                        className="inline-flex min-h-8 items-center gap-1 rounded-full bg-slate-100 px-2.5 text-xs font-extrabold text-brand-700 transition-colors hover:bg-brand-50 cursor-pointer"
                      >
                        <span>Lihat Semua</span>
                        <SolarIcon name="arrow-right-linear" size={14} />
                      </button>
                    </div>

                    <div className="flex scroll-pl-4 snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-1 no-scrollbar">
                      {popularCarousel.map((business, idx) => (
                        <BusinessCarouselCard
                          key={`pop-${business.id}`}
                          business={business}
                          priority={idx < 2}
                          isFavorite={favoriteIds.includes(business.id)}
                          onToggleFavorite={handleToggleFavorite}
                          onWhatsAppClick={handleWhatsAppClick}
                        />
                      ))}
                    </div>
                  </section>
                  <div className="h-2 bg-slate-100" aria-hidden="true" />
                </>
              )}

              {/* Daftar Lengkap UMKM Warga */}
              <section aria-label="Daftar seluruh UMKM warga" className="px-4 pt-4">
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <h2
                    id="semua-umkm-heading"
                    className="scroll-mt-16 text-base font-extrabold tracking-tight text-ink-primary"
                  >
                    {hasActiveFilter
                      ? 'Hasil Pencarian'
                      : sortMode === 'popular'
                        ? 'UMKM Paling Ramai'
                        : 'Semua UMKM Warga'}
                  </h2>
                  <p className="shrink-0 text-xs font-semibold text-slate-600">
                    {displayedBusinesses.length} toko
                  </p>
                </div>

                {activeRwHint && (
                  <p className="mb-1 truncate text-xs font-medium text-emerald-800">
                    Kawasan RW {selectedRw}: {activeRwHint}
                  </p>
                )}

                <div className="divide-y divide-slate-100">
                  {displayedBusinesses.map((business) => (
                    <BusinessCard
                      key={business.id}
                      business={business}
                      isFavorite={favoriteIds.includes(business.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onWhatsAppClick={handleWhatsAppClick}
                    />
                  ))}
                </div>
              </section>
            </>
          )}

          {/* Footer 1 Baris Super Bersih */}
          <footer className="mt-4 border-t border-slate-100 px-4 py-4 text-center text-xs text-slate-500">
            <span className="font-semibold text-ink-primary">{KELURAHAN_PROFILE.name}</span> ·{' '}
            <span>{openStoreCount} toko buka</span> ·{' '}
            <Link
              to={user && role ? getHomePathForRole(role) : '/masuk'}
              className="font-bold whitespace-nowrap text-brand-700 hover:underline"
            >
              {user && role ? 'Dashboard Akun →' : 'Masuk / Daftar →'}
            </Link>
          </footer>
        </main>
      </div>

      {/* Bottom Sheet Visual Tarif Ojek & Opsi Pengambilan (Lazy-Loaded hanya saat dibuka) */}
      {isTariffInfoOpen && (
        <Suspense fallback={null}>
          <BottomSheet
            isOpen={isTariffInfoOpen}
            onClose={() => setIsTariffInfoOpen(false)}
            title="Opsi & Tarif Antar"
            footer={
              <Button variant="primary" fullWidth onClick={() => setIsTariffInfoOpen(false)}>
                Tutup
              </Button>
            }
          >
            <div className="space-y-3">
              {/* Opsi 1: Ambil */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-brand-50/70 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <ServiceTileArtwork type="pickup" className="h-11 w-11 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-ink-primary">Ambil Sendiri</p>
                    <p className="text-xs font-medium text-slate-600">Langsung ke toko</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-brand-600 px-3 py-1 text-xs font-extrabold text-white">
                  Rp 0
                </span>
              </div>

              {/* Opsi 2: Ojek Warga (Tabel Tarif Zona RW) */}
              <div className="rounded-2xl border border-slate-200 bg-surface p-3">
                <div className="flex items-center gap-3">
                  <ServiceTileArtwork type="local_delivery" className="h-11 w-11 shrink-0" />
                  <div>
                    <p className="text-sm font-extrabold text-ink-primary">Antar Ojek Warga</p>
                    <p className="text-xs font-medium text-slate-600">Otomatis per zona RW</p>
                  </div>
                </div>

                <div className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-canvas">
                  {tariffs.map((tariff) => (
                    <div
                      key={tariff.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-ink-primary">{tariff.zone_name}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-full bg-slate-200/70 px-2 py-0.5 font-bold text-slate-600">
                          ~{tariff.estimated_minutes}m
                        </span>
                        <span className="font-extrabold text-brand-700 tabular-nums">
                          {formatRupiah(tariff.fee)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Opsi 3: Kirim Ojek Sendiri */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-surface p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <ServiceTileArtwork type="customer_courier" className="h-11 w-11 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-ink-primary">Kirim Ojek Sendiri</p>
                    <p className="text-xs font-medium text-slate-600">GoSend · Grab · Pribadi</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-extrabold text-indigo-700">
                  Driver Anda
                </span>
              </div>
            </div>
          </BottomSheet>
        </Suspense>
      )}

      {/* Bottom Sheet Pemilih RW 01–11 & RT (Lazy-Loaded hanya saat dibuka) */}
      {isWilayahOpen && (
        <Suspense fallback={null}>
          <FilterRTRWDrawer
            hideTrigger
            isOpen={isWilayahOpen}
            onOpenChange={setIsWilayahOpen}
            selectedRw={selectedRw}
            selectedRt={selectedRt}
            onApply={handleApplyWilayah}
          />
        </Suspense>
      )}

      {/* Smart Asisten UMKM Warga Chatbot Drawer (Lazy-Loaded hanya saat dibuka) */}
      {isAssistantOpen && (
        <Suspense fallback={null}>
          <WargaAssistantDrawer
            isOpen={isAssistantOpen}
            onClose={() => setIsAssistantOpen(false)}
            categories={categories}
          />
        </Suspense>
      )}

      {/* Tombol Ringan "Ke Atas" di Sisi Kiri Bawah */}
      {showBackToTop && !isWilayahOpen && !isAssistantOpen && !isTariffInfoOpen && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Kembali ke atas halaman"
            className={[
              'pointer-events-auto absolute left-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-surface text-ink-primary shadow-md shadow-slate-900/10 transition-all duration-200 hover:bg-slate-50 active:scale-95 cursor-pointer',
              isFooterVisible
                ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))]'
                : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]',
            ].join(' ')}
          >
            <SolarIcon name="arrow-up-linear" size={21} className="text-brand-700" />
          </button>
        </div>
      )}

      {/* Tombol Asisten Chat Mengambang Bulat Ringkas (Tidak Menutup Kartu/Footer) */}
      <FloatingAssistantButton
        position="above-nav"
        extended={false}
        isNavVisible={isFooterVisible}
        onClick={() => {
          setIsWilayahOpen(false);
          setIsTariffInfoOpen(false);
          setIsAssistantOpen(true);
        }}
      />

      {/* Footer 3 Tab Khusus Pembeli: Beranda · Pesanan · Mitra */}
      <BottomNavBar
        activeTab="beranda"
        isVisible={isFooterVisible}
        onSameTabClick={handleScrollHome}
      />
    </MobileShell>
  );
}
