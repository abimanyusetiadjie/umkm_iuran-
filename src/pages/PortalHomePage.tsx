import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Plus, ShieldCheck } from 'lucide-react';
import { FloatingAssistantButton } from '../components/assistant/FloatingAssistantButton';
import { WargaAssistantDrawer } from '../components/assistant/WargaAssistantDrawer';
import { MobileShell } from '../components/layout/MobileShell';
import { InstallAppBanner } from '../components/pwa/InstallAppBanner';
import { BrandLogo } from '../components/ui/BrandLogo';
import { MeruyaHeroIllustration } from '../components/ui/MeruyaHeroIllustration';
import { KasRtArtIcon, UmkmArtIcon } from '../components/ui/ServiceArtIcons';
import { useCategories } from '../hooks/useCategories';
import { usePageTitle } from '../hooks/usePageTitle';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';
import { getSavedRtRw, getTimeBasedGreeting } from '../lib/preferences';
import { supabase } from '../lib/supabase';

/**
 * Halaman Utama ("Layanan Warga — Kelurahan Meruya Utara") versi High-Class:
 * 1. Logo emblem komunitas baru (berbeda tegas dari ikon toko UMKM).
 * 2. Banner ilustrasi vektor editorial custom khas Meruya Utara (ringan & tajam).
 * 3. 2 Squircle kanan–kiri horizontal ber-ikon duotone custom (tanpa deskripsi panjang).
 * 4. Strip "Live Civic Pulse" (jumlah UMKM aktif real-time) + 2 pintasan cepat tanpa login.
 * 5. Footer bebas tabrakan dengan tombol mengambang "Tanya".
 */
export function PortalHomePage() {
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [activeUmkmCount, setActiveUmkmCount] = useState<number | null>(null);
  const { categories } = useCategories();
  usePageTitle();

  const greeting = useMemo(() => getTimeBasedGreeting(), []);
  const savedRtRw = useMemo(() => getSavedRtRw(), []);
  const kasLink = savedRtRw
    ? `/kas?rw=${savedRtRw.rw}&rt=${savedRtRw.rt}`
    : '/kas';
  const cekIuranLink = savedRtRw
    ? `/kas?tab=cek-pribadi&rw=${savedRtRw.rw}&rt=${savedRtRw.rt}`
    : '/kas?tab=cek-pribadi';

  useEffect(() => {
    let cancelled = false;

    async function fetchLiveCount() {
      try {
        const { count, error } = await supabase
          .from('businesses')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'approved');

        if (!cancelled && !error && typeof count === 'number') {
          setActiveUmkmCount(count);
        }
      } catch {
        // Abaikan jika offline; UI tetap tampil rapi tanpa angka.
      }
    }

    void fetchLiveCount();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <MobileShell>
      <div className="flex min-h-dvh flex-col bg-[#F1FBF6]">
        {/* 1. Header Sambutan Hangat + Logo Emblem Baru Layanan Warga (safe-area iOS/Android) */}
        <section className="relative overflow-hidden bg-[#FFF7EC] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-6 min-[375px]:px-5">
          <div
            className="pointer-events-none absolute -top-14 -right-12 h-44 w-44 rounded-full bg-emerald-200/50"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between gap-2.5 min-[375px]:gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-block max-w-full truncate rounded-full bg-amber-300 px-3 py-1 text-xs font-extrabold tracking-tight text-amber-950 min-[375px]:px-3.5">
                {KELURAHAN_PROFILE.name}
              </span>
              <h1 className="mt-2.5 text-[21px] font-extrabold leading-[1.18] tracking-tight text-ink-primary min-[375px]:text-[24px]">
                {greeting}
              </h1>
              <p className="mt-1 text-xs font-semibold text-slate-600">
                Pilih layanan warga · {KELURAHAN_PROFILE.district} {KELURAHAN_PROFILE.postalCode}
              </p>
            </div>

            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white shadow-sm ring-4 ring-emerald-100/90 min-[375px]:h-20 min-[375px]:w-20 min-[375px]:ring-6"
              aria-hidden="true"
            >
              <BrandLogo size="md" variant="filled" className="min-[375px]:h-12 min-[375px]:w-12" />
            </div>
          </div>
        </section>

        {/* 2. Showcase Banner Melengkung dengan Ilustrasi Editorial Custom Meruya Utara */}
        <section
          aria-label="Ilustrasi Layanan Warga Meruya Utara"
          className="relative h-[188px] overflow-hidden rounded-b-[38px] bg-brand-700 shadow-sm min-[375px]:h-[204px] min-[375px]:rounded-b-[42px]"
        >
          <MeruyaHeroIllustration className="absolute inset-0 h-full w-full" />

          {/* Wordmark Layanan Warga bersih di zona langit atas ilustrasi */}
          <div className="relative z-10 px-5 pt-4 text-center text-white min-[375px]:px-6">
            <p className="text-xs font-bold tracking-widest text-emerald-100 uppercase">
              {KELURAHAN_PROFILE.totalRw} RW · {KELURAHAN_PROFILE.totalRt} RT
            </p>
            <p className="mt-0.5 text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_1px_2px_rgba(4,120,87,0.45)] min-[375px]:text-[28px]">
              {KELURAHAN_PROFILE.portalName}
            </p>
            <div
              className="mx-auto mt-1.5 h-1.5 w-12 rounded-full bg-amber-300"
              aria-hidden="true"
            />
          </div>
        </section>

        {/* 3. Menu Utama Kanan–Kiri Horizontal (2 Squircle Ber-ikon Duotone, Tanpa Deskripsi!) */}
        <main className="relative z-20 -mt-11 flex flex-1 flex-col px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] min-[375px]:-mt-12 min-[375px]:px-5">
          <nav
            aria-label="Menu utama layanan warga"
            className="grid grid-cols-2 gap-4 px-0.5 min-[375px]:gap-5 min-[375px]:px-1"
          >
            {/* KIRI: UMKM Warga */}
            <Link
              to="/umkm"
              className="group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
            >
              <span className="flex h-[104px] w-[104px] items-center justify-center rounded-[28px] border-[3px] border-white bg-gradient-to-br from-[#A7F3D0] to-[#6EE7B7] shadow-[0_14px_30px_-8px_rgba(5,150,105,0.34)] transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-95 min-[375px]:h-[116px] min-[375px]:w-[116px] min-[375px]:rounded-[30px] sm:h-32 sm:w-32">
                <UmkmArtIcon className="h-14 w-14 min-[375px]:h-16 min-[375px]:w-16 sm:h-[72px] sm:w-[72px]" />
              </span>
              <span className="mt-2.5 text-center text-[15px] font-extrabold tracking-tight text-ink-primary min-[375px]:text-base">
                UMKM Warga
              </span>
            </Link>

            {/* KANAN: Kas & Iuran RT */}
            <Link
              to={kasLink}
              className="group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
            >
              <span className="flex h-[104px] w-[104px] items-center justify-center rounded-[28px] border-[3px] border-white bg-gradient-to-br from-[#FDE68A] to-[#FBBF24] shadow-[0_14px_30px_-8px_rgba(217,119,6,0.32)] transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-95 min-[375px]:h-[116px] min-[375px]:w-[116px] min-[375px]:rounded-[30px] sm:h-32 sm:w-32">
                <KasRtArtIcon className="h-14 w-14 min-[375px]:h-16 min-[375px]:w-16 sm:h-[72px] sm:w-[72px]" />
              </span>
              <span className="mt-2.5 text-center text-[15px] font-extrabold tracking-tight text-ink-primary min-[375px]:text-base">
                Kas &amp; Iuran RT
              </span>
            </Link>
          </nav>

          {/* 4. Live Civic Pulse + 2 Pintasan Cepat (Responsif mulus 320px–430px+) */}
          <section
            aria-label="Ringkasan langsung dan pintasan cepat"
            className="mt-6 space-y-3 min-[375px]:mt-7"
          >
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-surface px-3 py-3 shadow-[0_2px_10px_rgba(15,23,42,0.04)] min-[375px]:px-4">
              <div className="flex min-w-0 items-center gap-2 min-[375px]:gap-2.5">
                <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-600" />
                </span>
                <p className="truncate text-xs font-bold text-ink-primary min-[375px]:text-sm">
                  {activeUmkmCount !== null
                    ? `${activeUmkmCount.toLocaleString('id-ID')} UMKM Aktif`
                    : 'UMKM & Kas RT Aktif'}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">
                Gratis · Tanpa Login
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 min-[375px]:gap-2.5">
            <Link
              to="/daftar"
              state={{ fromInternal: true }}
              className="inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-surface px-2.5 py-2.5 text-xs font-bold text-ink-primary shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-colors hover:border-brand-600/40 hover:bg-brand-50/40 active:scale-[0.98] min-[375px]:px-3 min-[375px]:text-sm"
            >
                <Plus className="h-4 w-4 shrink-0 text-brand-600 stroke-[2.5]" aria-hidden="true" />
                <span className="truncate">Daftar UMKM</span>
              </Link>

              <Link
                to={cekIuranLink}
                className="inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-surface px-2.5 py-2.5 text-xs font-bold text-ink-primary shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-colors hover:border-amber-400 hover:bg-amber-50/40 active:scale-[0.98] min-[375px]:px-3 min-[375px]:text-sm"
              >
                <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span className="truncate">
                  {savedRtRw ? `Iuran RT ${savedRtRw.rt}` : 'Cek Iuran Saya'}
                </span>
              </Link>
            </div>

            <InstallAppBanner />
          </section>

          {/* 5. Footer Halus Bebas Tabrakan dengan Tombol Mengambang Tanya (pb-24 di atas) */}
          <footer className="mt-7 border-t border-emerald-200/60 pt-4 text-center">
            <Link
              to="/admin"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-brand-700 transition-colors hover:bg-emerald-100/70"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Masuk Panel Pengurus &amp; Bendahara RT</span>
            </Link>
            <p className="mt-1 text-xs font-medium text-slate-600">
              v1.0 · {KELURAHAN_PROFILE.name}, {KELURAHAN_PROFILE.district}
            </p>
          </footer>
        </main>
      </div>

      {/* Tombol Asisten Chat Mengambang Berlabel "Tanya" */}
      <FloatingAssistantButton
        position="bottom"
        onClick={() => setIsAssistantOpen(true)}
      />

      <WargaAssistantDrawer
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        categories={categories}
      />
    </MobileShell>
  );
}
