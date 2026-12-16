import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  Flame,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  SearchX,
  SlidersHorizontal,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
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
import { Button } from '../components/ui/Button';
import { BusinessListSkeleton } from '../components/ui/Skeleton';
import { useBusinesses } from '../hooks/useBusinesses';
import { useCategories } from '../hooks/useCategories';
import { useDebounce } from '../hooks/useDebounce';
import { usePageTitle } from '../hooks/usePageTitle';
import { useScrollVisibility } from '../hooks/useScrollDirection';
import { getRwAreaHint, KELURAHAN_PROFILE, RW_OPTIONS } from '../lib/kelurahan';
import { supabase } from '../lib/supabase';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import type { Business } from '../types/database';

type SortMode = 'newest' | 'popular';

const QUICK_SEARCH_CHIPS = [
  'Nasi Uduk',
  'Servis AC',
  'Sembako',
  'Jahit',
  'Laundry',
  'Les Privat',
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

  const [isWilayahOpen, setIsWilayahOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const debouncedSearch = useDebounce(searchInput, 300);
  usePageTitle(KELURAHAN_PROFILE.appName);

  // Sinkronkan filter aktif ke URL agar saat kembali dari detail usaha filter tidak hilang
  useEffect(() => {
    const nextParams = new URLSearchParams();
    const trimmed = debouncedSearch.trim();
    if (trimmed) nextParams.set('q', trimmed);
    if (selectedCategoryId) nextParams.set('cat', selectedCategoryId);
    if (selectedRw) nextParams.set('rw', selectedRw);
    if (selectedRt) nextParams.set('rt', selectedRt);
    if (sortMode === 'popular') nextParams.set('sort', 'popular');

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [debouncedSearch, selectedCategoryId, selectedRw, selectedRt, sortMode, searchParams, setSearchParams]);

  // Tampilkan tombol ringan "Ke Atas" hanya ketika warga sudah menggulir agak jauh
  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 650);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Auto-hide footer saat scroll ke bawah, muncul kembali saat ditarik ke atas (gaya Grab)
  const isFooterVisible = useScrollVisibility({
    forceVisible: isWilayahOpen || isAssistantOpen,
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
    searchInput.trim() || selectedCategoryId || selectedRw || selectedRt
  );

  // Daftar tersortir ringan di sisi klien (Terbaru vs Paling Ramai)
  const displayedBusinesses = useMemo(() => {
    if (sortMode === 'popular') {
      return [...businesses].sort((a, b) => b.wa_clicks - a.wa_clicks);
    }
    return businesses;
  }, [businesses, sortMode]);

  // Carousel Horizontal "Populer di Meruya Utara" (gaya GrabFood anti-deep-scroll)
  const popularCarousel = useMemo(() => {
    if (hasActiveFilter || businesses.length < 2) return [];
    return [...businesses]
      .sort((a, b) => b.wa_clicks - a.wa_clicks)
      .slice(0, 6);
  }, [businesses, hasActiveFilter]);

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

    // Catat klik WhatsApp secara fire-and-forget agar tidak memblokir pop-up browser mobile.
    void supabase.rpc('increment_wa_clicks', { target_id: business.id }).then(
      () => undefined,
      () => undefined
    );

    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }, []);

  const handleScrollHome = useCallback(() => {
    setIsWilayahOpen(false);
    setIsAssistantOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <MobileShell>
      <div className="flex min-h-dvh flex-col bg-surface">
        <h1 className="sr-only">
          {KELURAHAN_PROFILE.appName} — Direktori UMKM dan Jasa Lokal {KELURAHAN_PROFILE.name},{' '}
          {KELURAHAN_PROFILE.district}, {KELURAHAN_PROFILE.city}
        </h1>

        {/* 1. Sticky Top Bar Pure Grab (Lokasi Wilayah + Pill Search Bar + safe-area top) */}
        <header className="sticky top-0 z-20 border-b border-slate-100 bg-surface px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <div className="flex items-center gap-2">
            <Link
              to="/"
              aria-label="Kembali ke Menu Utama Layanan Warga"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-primary transition-colors hover:bg-slate-100 active:scale-95"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => setIsWilayahOpen(true)}
              aria-label="Ubah filter wilayah RW dan RT"
              className="flex min-w-0 flex-1 flex-col text-left cursor-pointer"
            >
              <span className="text-xs font-bold tracking-wide text-brand-700 uppercase">
                {KELURAHAN_PROFILE.appName}
              </span>
              <span className="flex items-center gap-1 text-sm font-extrabold text-ink-primary">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden="true" />
                <span className="truncate">
                  {compactWilayah ? `${compactWilayah} · Meruya Utara` : 'Meruya Utara · Semua RW'}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              </span>
            </button>
          </div>

          <div className="mt-2.5">
            <SearchBar
              variant="grab"
              value={searchInput}
              onChange={setSearchInput}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              placeholder="Cari makanan, servis AC, warung..."
            />

            {isSearchFocused && searchInput.trim() === '' && (
              <div
                aria-label="Saran pencarian cepat"
                className="mt-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              >
                <span className="shrink-0 text-xs font-bold text-slate-600">
                  Sering dicari:
                </span>
                {QUICK_SEARCH_CHIPS.map((keyword) => (
                  <button
                    key={keyword}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setSearchInput(keyword);
                      setIsSearchFocused(false);
                    }}
                    className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-emerald-200 bg-brand-50 px-3.5 py-1.5 text-xs font-bold text-brand-700 transition-colors hover:bg-brand-100 active:scale-95 cursor-pointer"
                  >
                    {keyword}
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>

        {/* 2. Kategori Bulat Minimalis + Filter Chip 1 Baris (Gaya GrabFood) */}
        <section
          aria-label="Kategori dan filter cepat UMKM warga"
          className="bg-surface px-4 pt-3 pb-3.5"
        >
        <CategoryPills
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          onSelect={setSelectedCategoryId}
          isLoading={isCategoriesLoading}
        />

        <div className="mt-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setIsWilayahOpen(true)}
            className={[
              'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer',
              compactWilayah
                ? 'border-brand-600 bg-brand-50 text-brand-700'
                : 'border-slate-200 bg-surface text-ink-primary hover:bg-slate-50',
            ].join(' ')}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{compactWilayah ?? 'Pilih RW/RT'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSortMode('popular')}
            className={[
              'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer',
              sortMode === 'popular'
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-slate-200 bg-surface text-ink-primary hover:bg-slate-50',
            ].join(' ')}
          >
            <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Paling Ramai</span>
          </button>

          <button
            type="button"
            onClick={() => setSortMode('newest')}
            className={[
              'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer',
              sortMode === 'newest'
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-slate-200 bg-surface text-ink-primary hover:bg-slate-50',
            ].join(' ')}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Terbaru</span>
          </button>

          {selectedCategoryName && (
            <button
              type="button"
              onClick={() => setSelectedCategoryId(null)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 cursor-pointer"
            >
              <span>{selectedCategoryName}</span>
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          )}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </section>

      {/* Pemisah seksi halus khas Grab */}
      <div className="h-2 bg-slate-100" aria-hidden="true" />

      {/* 3. Konten Katalog Pure Grab Clean List (Latar Putih Penuh, Tanpa Border Kartu) */}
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
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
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
                  leftIcon={<RefreshCw className="h-5 w-5" aria-hidden="true" />}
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
                  <SearchX className="h-7 w-7" aria-hidden="true" />
                ) : (
                  <Store className="h-7 w-7" aria-hidden="true" />
                )}
              </div>

              <h2 className="mt-3.5 text-lg font-bold text-ink-primary">
                {hasActiveFilter
                  ? 'UMKM Belum Ditemukan'
                  : 'Belum Ada UMKM yang Tayang'}
              </h2>

              <p className="mt-1.5 text-base leading-relaxed text-ink-secondary">
                {hasActiveFilter
                  ? 'Coba ubah kata kunci, kategori, atau pilih Semua RW.'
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
                        setSearchInput(keyword);
                      }}
                      className="inline-flex min-h-9 items-center rounded-full border border-emerald-200 bg-surface px-3 py-1 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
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
                    leftIcon={<RotateCcw className="h-5 w-5" aria-hidden="true" />}
                  >
                    Reset Filter
                  </Button>
                )}

                <Link
                  to="/daftar"
                  className={[
                    'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-base font-semibold transition-colors',
                    hasActiveFilter
                      ? 'border border-slate-300 bg-surface text-ink-primary hover:bg-slate-50'
                      : 'bg-brand-600 text-white hover:bg-brand-700',
                  ].join(' ')}
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                  <span>Daftarkan Usaha Gratis</span>
                </Link>
              </div>
            </section>
          </div>
        ) : (
          <>
            {/* Strip Horizontal Geser Kanan-Kiri "Populer di Meruya Utara" (Pure Grab) */}
            {popularCarousel.length > 0 && (
              <>
                <section aria-label="UMKM populer di Meruya Utara" className="py-4">
                  <div className="mb-3 flex items-baseline justify-between gap-2 px-4">
                    <h2 className="text-base font-extrabold tracking-tight text-ink-primary">
                      Populer di Meruya Utara
                    </h2>
                    <span className="text-xs font-semibold text-brand-700">Geser →</span>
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

            {/* Pure Grab Clean List: Foto 116×116px, Tanpa Kotak Border, Garis Rambut Halus */}
            <section aria-label="Daftar seluruh UMKM warga" className="px-4 pt-4">
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <h2 className="text-base font-extrabold tracking-tight text-ink-primary">
                  {hasActiveFilter
                    ? 'Hasil Pencarian'
                    : sortMode === 'popular'
                      ? 'UMKM Paling Ramai'
                      : 'Semua UMKM Warga'}
                </h2>
                <p className="shrink-0 text-xs font-semibold text-slate-500">
                  {displayedBusinesses.length} UMKM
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

        {/* Footer Ringkas Kelurahan */}
        <footer className="mt-4 border-t border-slate-100 px-4 pt-5 pb-3 text-center text-xs text-slate-600">
          <p className="font-semibold text-ink-primary">
            {KELURAHAN_PROFILE.appName} · {KELURAHAN_PROFILE.name}
          </p>
          <p className="mt-1">
            {KELURAHAN_PROFILE.district}, {KELURAHAN_PROFILE.city} {KELURAHAN_PROFILE.postalCode} ·{' '}
            <Link
              to="/admin/login"
              className="font-bold text-brand-700 underline-offset-2 hover:underline"
            >
              Panel Pengurus
            </Link>
          </p>
        </footer>
      </main>
      </div>

      {/* Bottom Sheet Pemilih RW 01–11 & RT */}
      <FilterRTRWDrawer
        hideTrigger
        isOpen={isWilayahOpen}
        onOpenChange={setIsWilayahOpen}
        selectedRw={selectedRw}
        selectedRt={selectedRt}
        onApply={handleApplyWilayah}
      />

      {/* Smart Asisten Warga Chatbot Drawer */}
      <WargaAssistantDrawer
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        categories={categories}
      />

      {/* Tombol Ringan "Ke Atas" di Sisi Kiri Bawah (Anti-Tabrakan dengan FAB Kanan & Footer) */}
      {showBackToTop && !isWilayahOpen && !isAssistantOpen && (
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
            <ArrowUp className="h-5 w-5 text-brand-700" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Tombol Asisten Chat Mengambang Bulat (ikut turun halus saat footer sembunyi) */}
      <FloatingAssistantButton
        position="above-nav"
        isNavVisible={isFooterVisible}
        onClick={() => {
          setIsWilayahOpen(false);
          setIsAssistantOpen(true);
        }}
      />

      {/* Footer Datar Auto-Hide saat Scroll ke Bawah, Muncul Lagi saat Tarik ke Atas */}
      <BottomNavBar
        activeTab="umkm"
        isVisible={isFooterVisible}
        onSameTabClick={handleScrollHome}
      />
    </MobileShell>
  );
}
