import { Link } from 'react-router-dom';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { RoleArtwork } from '../components/ui/AppArtwork';
import { BrandLogo } from '../components/ui/BrandLogo';
import { MaterialIcon } from '../components/ui/MaterialIcon';
import { usePageTitle } from '../hooks/usePageTitle';
import { hasSavedMerchantSession } from '../lib/commerce';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';

/**
 * Pusat Mitra & Pengurus (/mitra) bergaya Android Material 3 Native Hub:
 * Dominan kartu ilustrasi multi-warna + Google Material Symbols + transisi halus.
 */
export function PartnerHubPage() {
  usePageTitle('Mitra & Pengurus');
  const hasSavedMerchant = hasSavedMerchantSession();

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-canvas">
        {/* Header Hijau Ringkas Khas Grab */}
        <header className="bg-brand-600 px-4 pt-[max(0.85rem,env(safe-area-inset-top))] pb-7 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandLogo size="sm" variant="light" />
              <div className="min-w-0">
                <h1 className="truncate text-base font-extrabold tracking-tight text-white">
                  Mitra &amp; Pengurus
                </h1>
                <p className="truncate text-xs font-medium text-emerald-100">
                  {KELURAHAN_PROFILE.name}
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold text-white">
              <MaterialIcon name="verified" filled size={15} className="text-emerald-200" />
              <span>Belanja 0-Login</span>
            </span>
          </div>
        </header>

        <main className="-mt-4 flex-1 space-y-3.5 px-4 pb-[calc(6.25rem+env(safe-area-inset-bottom))]">
          {/* 1. Grid 2 Kartu Besar Visual: Pemilik Toko & Daftar UMKM */}
          <section aria-label="Akses Mitra UMKM" className="grid grid-cols-2 gap-3">
            <Link
              to="/toko"
              className="group flex flex-col items-center rounded-3xl border border-emerald-200 bg-surface p-4 text-center shadow-sm transition-all hover:border-brand-600 active:scale-[0.97]"
            >
              <RoleArtwork
                role="merchant"
                className="h-16 w-16 transition-transform group-hover:scale-105"
              />
              <h2 className="mt-3 text-base font-extrabold text-ink-primary">Pemilik Toko</h2>
              <span
                className={[
                  'mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold',
                  hasSavedMerchant ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-700',
                ].join(' ')}
              >
                {hasSavedMerchant ? 'Tersimpan ✓' : 'PIN 6 Angka'}
              </span>
            </Link>

            <Link
              to="/daftar"
              state={{ fromInternal: true }}
              className="group flex flex-col items-center rounded-3xl border border-orange-200/80 bg-surface p-4 text-center shadow-sm transition-all hover:border-orange-500 active:scale-[0.97]"
            >
              <RoleArtwork
                role="register"
                className="h-16 w-16 transition-transform group-hover:scale-105"
              />
              <h2 className="mt-3 text-base font-extrabold text-ink-primary">Daftar UMKM</h2>
              <span className="mt-1.5 inline-flex items-center rounded-full bg-orange-100 px-2.5 py-1 text-xs font-extrabold text-orange-800">
                Gratis · 2 Mnt
              </span>
            </Link>
          </section>

          {/* 2. Kartu Role 3: Pengurus RT / RW */}
          <Link
            to="/admin"
            className="group flex items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-surface p-4 shadow-xs transition-all hover:border-slate-400 active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <RoleArtwork role="admin" className="h-14 w-14 shrink-0" />
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-slate-800 px-2 py-0.5 text-xs leading-none font-extrabold text-emerald-300">
                  RT / RW
                </span>
                <h2 className="mt-1 truncate text-base font-extrabold text-ink-primary">
                  Panel Pengurus
                </h2>
                <p className="truncate text-xs font-semibold text-slate-500">
                  ACC UMKM · Pesanan · Tarif
                </p>
              </div>
            </div>

            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-transform group-hover:translate-x-0.5">
              <MaterialIcon name="chevron_right" size={22} />
            </span>
          </Link>

          {/* 3. Strip 4 Ikon Fitur Google Material (Visual Tanpa Paragraf!) */}
          <section
            aria-label="Fitur utama ekosistem"
            className="grid grid-cols-4 gap-2 rounded-3xl border border-slate-200 bg-surface p-3 shadow-xs"
          >
            <div className="flex flex-col items-center gap-1.5 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-brand-600">
                <MaterialIcon name="power_settings_new" weight={600} size={22} />
              </span>
              <span className="text-xs font-bold text-ink-primary">Buka/Tutup</span>
            </div>

            <div className="flex flex-col items-center gap-1.5 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
                <MaterialIcon name="menu_book" filled size={22} />
              </span>
              <span className="text-xs font-bold text-ink-primary">Menu</span>
            </div>

            <div className="flex flex-col items-center gap-1.5 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <MaterialIcon name="qr_code_scanner" weight={600} size={22} />
              </span>
              <span className="text-xs font-bold text-ink-primary">QRIS Asli</span>
            </div>

            <div className="flex flex-col items-center gap-1.5 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                <MaterialIcon name="delivery_dining" filled size={22} />
              </span>
              <span className="text-xs font-bold text-ink-primary">Ojek RW</span>
            </div>
          </section>

          {/* 4. Pill Ringkas 3 Role */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-xs font-bold">
            <span className="rounded-full bg-brand-50 px-3 py-1 text-brand-700">
              Pembeli: 0-Login
            </span>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-800">
              Toko: PIN 6 Angka
            </span>
            <span className="rounded-full bg-slate-200/80 px-3 py-1 text-slate-700">
              RT/RW: Panel Khusus
            </span>
          </div>
        </main>
      </div>

      <BottomNavBar activeTab="mitra" />
    </MobileShell>
  );
}
