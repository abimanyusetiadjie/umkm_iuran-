import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowCounterClockwise,
  ArrowRight,
  ArrowUp,
  ArrowsClockwise,
  CaretDown,
  CheckCircle,
  Fire,
  MagnifyingGlass,
  MapPin,
  Plus,
  SlidersHorizontal,
  Sparkle,
  Storefront,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { FloatingAssistantButton } from '../components/assistant/FloatingAssistantButton';
import { WargaAssistantDrawer } from '../components/assistant/WargaAssistantDrawer';
import {
  BusinessCard,
  BusinessCarouselCard,
} from '../components/catalog/BusinessCard';
import { CategoryPills } from '../components/catalog/CategoryPills';
import { FilterRTRWDrawer } from '../components/catalog/FilterRTRWDrawer';
import { SearchBar } from '../components/catalog/SearchBar';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { InstallAppBanner } from '../components/pwa/InstallAppBanner';
import { ServiceTileArtwork } from '../components/ui/AppArtwork';
import { BottomSheet } from '../components/ui/BottomSheet';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { BusinessListSkeleton } from '../components/ui/Skeleton';
import { useBusinesses } from '../hooks/useBusinesses';
import { useCategories } from '../hooks/useCategories';
import { useDebounce } from '../hooks/useDebounce';
import { useDeliveryTariffs } from '../hooks/useDeliveryTariffs';
import { usePageTitle } from '../hooks/usePageTitle';
import { useScrollVisibility } from '../hooks/useScrollDirection';
import { formatRupiah } from '../lib/commerce';
import { getRwAreaHint, KELURAHAN_PROFILE, RW_OPTIONS } from '../lib/kelurahan';
import { getTimeBasedGreeting } from '../lib/preferences';
import { supabase } from '../lib/supabase';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import type { Business } from '../types/database';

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
  const [onlyQris, setOnlyQris] = useState<boolean>(() => searchParams.get('qris') === '1');

  const [isWilayahOpen, setIsWilayahOpen] = useState(false);
  const [isTariffInfoOpen, setIsTariffInfoOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const debouncedSearch = useDebounce(searchInput, 300);
  const greeting = useMemo(() => getTimeBasedGreeting(), []);
  usePageTitle();

  const { tariffs } = useDeliveryTariffs();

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
    if (onlyQris) nextParams.set('qris', '1');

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
    onlyQris,
    searchParams,
    setSearchParams,
  ]);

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
    searchInput.trim() || selectedCategoryId || selectedRw || selectedRt || onlyOpen || onlyQris
  );

  // Filter buka/QRIS & urutkan toko BUKA terlebih dahulu agar warga tidak kecewa
  const displayedBusinesses = useMemo(() => {
    const filtered = businesses.filter((item) => {
      if (onlyOpen && item.is_open === false) return false;
      if (onlyQris && !item.qris_image_url) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      const aOpen = a.is_open !== false ? 1 : 0;
      const bOpen = b.is_open !== false ? 1 : 0;
      if (aOpen !== bOpen) return bOpen - aOpen;
      if (sortMode === 'popular') return b.wa_clicks - a.wa_clicks;
      return 0;
    });
  }, [businesses, sortMode, onlyOpen, onlyQris]);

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
    setOnlyQris(false);
  }, []);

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
                  <MapPin size={15} weight="fill" className="shrink-0 text-amber-300" aria-hidden="true" />
                  <span className="truncate">
                    {compactWilayah ? `${compactWilayah} · Meruya Utara` : 'Meruya Utara · RW 01–11'}
                  </span>
                  <CaretDown size={14} weight="bold" className="shrink-0 text-white/85" aria-hidden="true" />
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setOnlyOpen((prev) => !prev)}
              aria-pressed={onlyOpen}
              className={[
                'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition-transform active:scale-95 cursor-pointer',
                onlyOpen
                  ? 'bg-amber-300 text-slate-900 shadow-xs'
                  : 'bg-white/20 text-white hover:bg-white/30',
              ].join(' ')}
            >
              <span
                className={`h-2 w-2 rounded-full ${onlyOpen ? 'bg-brand-700' : 'bg-lime-300'}`}
                aria-hidden="true"
              />
              <span>{openStoreCount} Buka</span>
            </button>
          </div>
        </header>

        {/* Floating Grab Search Pill (Sticky + Pintasan Filter QRIS di sisi kanan) */}
        <div className="sticky top-0 z-20 -mt-6 px-4 pb-2">
          <SearchBar
            variant="grab"
            value={searchInput}
            onChange={setSearchInput}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            onQrisToggle={() => setOnlyQris((prev) => !prev)}
            isQrisActive={onlyQris}
            placeholder="Mau pesan atau cari apa?"
          />

          {isSearchFocused && searchInput.trim() === '' && (
            <div
              aria-label="Saran pencarian cepat"
              className="mt-2 flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-100 bg-surface p-2 shadow-sm no-scrollbar"
            >
              {QUICK_SEARCH_CHIPS.map((keyword) => (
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

        {/* 2. ANATOMI ASLI GRAB: Ikon Bulat Kategori Langsung di Atas → Strip Layanan → Chip Filter */}
        <section
          aria-label="Kategori dan layanan UMKM warga"
          className="bg-surface px-4 pt-2 pb-3.5"
        >
          {/* Baris Ikon Bulat Kategori Grab (Tanpa Border Kartu!) */}
          <CategoryPills
            categories={categories}
            selectedCategoryId={selectedCategoryId}
            onSelect={setSelectedCategoryId}
            isLoading={isCategoriesLoading}
          />

          {/* Strip Layanan Ringkas Bergaya Grab Promo Pills (Ambil · Ojek · QRIS) */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setIsTariffInfoOpen(true)}
              className="flex items-center gap-2 rounded-2xl bg-brand-50 px-2.5 py-2 text-left transition-transform active:scale-95 cursor-pointer"
            >
              <ServiceTileArtwork type="pickup" className="h-8 w-8 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-ink-primary">Ambil</p>
                <p className="truncate text-xs font-extrabold text-brand-700">Rp 0</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsTariffInfoOpen(true)}
              className="flex items-center gap-2 rounded-2xl bg-orange-50 px-2.5 py-2 text-left transition-transform active:scale-95 cursor-pointer"
            >
              <ServiceTileArtwork type="local_delivery" className="h-8 w-8 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-ink-primary">Ojek</p>
                <p className="truncate text-xs font-extrabold text-orange-700">
                  {lowestTariffFee >= 1000 ? `${Math.round(lowestTariffFee / 1000)}rb+` : 'Murah'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setOnlyQris((prev) => !prev)}
              aria-pressed={onlyQris}
              className={[
                'flex items-center gap-2 rounded-2xl px-2.5 py-2 text-left transition-all active:scale-95 cursor-pointer',
                onlyQris
                  ? 'bg-blue-600 text-white ring-2 ring-blue-600/25'
                  : 'bg-blue-50 text-ink-primary',
              ].join(' ')}
            >
              <ServiceTileArtwork type="qris" className="h-8 w-8 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold">QRIS</p>
                <p
                  className={`truncate text-xs font-extrabold ${
                    onlyQris ? 'text-blue-100' : 'text-blue-700'
                  }`}
                >
                  {onlyQris ? 'Aktif ✓' : 'Instan'}
                </p>
              </div>
            </button>
          </div>

          {/* Baris Filter Ringkas Tanpa Beban Visual */}
          <div className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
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
              <CheckCircle size={15} weight={onlyOpen ? 'fill' : 'duotone'} aria-hidden="true" />
              <span>Buka</span>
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
              <SlidersHorizontal size={15} weight="bold" aria-hidden="true" />
              <span>{compactWilayah ?? 'RW / RT'}</span>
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
                <Fire size={15} weight="fill" aria-hidden="true" />
              ) : (
                <Sparkle size={15} weight="duotone" aria-hidden="true" />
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
                <X size={14} weight="bold" aria-hidden="true" />
              </button>
            )}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
              >
                <ArrowCounterClockwise size={15} weight="bold" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="mt-2.5">
            <InstallAppBanner />
          </div>
        </section>

        {/* Pemisah seksi halus khas Grab */}
        <div className="h-2 bg-slate-100" aria-hidden="true" />

        {/* 3. Konten Katalog Pure Grab Clean List */}
        <main className="flex-1 bg-surface pb-[calc(6.25rem+env(safe-area-inset-bottom))]">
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
                  <WarningCircle size={24} weight="fill" aria-hidden="true" />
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
                    leftIcon={<ArrowsClockwise size={18} weight="bold" aria-hidden="true" />}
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
                    <MagnifyingGlass size={28} weight="duotone" aria-hidden="true" />
                  ) : (
                    <Storefront size={28} weight="duotone" aria-hidden="true" />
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
                          setOnlyQris(false);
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
                      leftIcon={<ArrowCounterClockwise size={18} weight="bold" aria-hidden="true" />}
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
                    <Plus size={18} weight="bold" aria-hidden="true" />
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
                  <section aria-label="UMKM populer di Meruya Utara" className="py-4">
                    <div className="mb-3 flex items-center justify-between gap-2 px-4">
                      <h2 className="text-base font-extrabold tracking-tight text-ink-primary">
                        Populer &amp; Sedang Buka
                      </h2>
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-ink-primary">
                        <ArrowRight size={15} weight="bold" aria-hidden="true" />
                      </span>
                    </div>

                    <div className="flex scroll-pl-4 snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-1 no-scrollbar">
                      {popularCarousel.map((business) => (
                        <BusinessCarouselCard
                          key={`pop-${business.id}`}
                          business={business}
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
                  <h2 className="text-base font-extrabold tracking-tight text-ink-primary">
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
            <Link to="/mitra" className="font-bold text-brand-700 hover:underline">
              Mitra &amp; RT/RW →
            </Link>
          </footer>
        </main>
      </div>

      {/* Bottom Sheet Visual Tarif Ojek & Opsi Pengambilan (Minim Teks!) */}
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

      {/* Bottom Sheet Pemilih RW 01–11 & RT */}
      <FilterRTRWDrawer
        hideTrigger
        isOpen={isWilayahOpen}
        onOpenChange={setIsWilayahOpen}
        selectedRw={selectedRw}
        selectedRt={selectedRt}
        onApply={handleApplyWilayah}
      />

      {/* Smart Asisten UMKM Warga Chatbot Drawer */}
      <WargaAssistantDrawer
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        categories={categories}
      />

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
            <ArrowUp size={20} weight="bold" className="text-brand-700" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Tombol Asisten Chat Mengambang */}
      <FloatingAssistantButton
        position="above-nav"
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
