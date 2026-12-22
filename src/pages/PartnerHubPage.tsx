import { Link } from 'react-router-dom';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { RoleArtwork } from '../components/ui/AppArtwork';
import { BrandLogo } from '../components/ui/BrandLogo';
import { SolarIcon } from '../components/ui/SolarIcon';
import { usePageTitle } from '../hooks/usePageTitle';
import { hasSavedMerchantSession } from '../lib/commerce';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';

/**
 * Pusat Mitra & Pengurus (/mitra) bergaya Grab Account / Partner Hub
 * dengan Ikon 3D Studio + Solar Bold-Duotone.
 */
export function PartnerHubPage() {
  usePageTitle('Mitra & Pengurus');
  const hasSavedMerchant = hasSavedMerchantSession();

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-canvas">
        <header className="bg-brand-600 px-4 pt-[max(0.85rem,env(safe-area-inset-top))] pb-7 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandLogo size="sm" variant="light" />
              <div className="min-w-0">
                <h1 className="truncate text-base font-extrabold tracking-tight text-white">
                  Mitra &amp; Pengurus
                </h1>
                <p className="truncate text-xs font-medium text-emerald-50/90">
                  {KELURAHAN_PROFILE.name}
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold text-white">
              <SolarIcon name="verified-check-bold-duotone" size={16} className="text-lime-200" />
              <span>Belanja 0-Login</span>
            </span>
          </div>
        </header>

        <main className="-mt-4 flex-1 space-y-3.5 px-4 pb-[calc(6.25rem+env(safe-area-inset-bottom))]">
          {/* 1. Grid 2 Kartu Besar Visual 3D: Pemilik Toko & Daftar UMKM */}
          <section aria-label="Akses Mitra UMKM" className="grid grid-cols-2 gap-3">
            <Link
              to="/toko"
              className="group flex flex-col items-center rounded-3xl bg-surface p-4 text-center shadow-[0_2px_14px_rgba(15,23,42,0.06)] transition-transform active:scale-[0.97]"
            >
              <RoleArtwork
                role="merchant"
                className="h-18 w-18 transition-transform group-hover:scale-105"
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
              className="group flex flex-col items-center rounded-3xl bg-surface p-4 text-center shadow-[0_2px_14px_rgba(15,23,42,0.06)] transition-transform active:scale-[0.97]"
            >
              <RoleArtwork
                role="register"
                className="h-18 w-18 transition-transform group-hover:scale-105"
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
            className="group flex items-center justify-between gap-3 rounded-3xl bg-surface p-4 shadow-[0_2px_14px_rgba(15,23,42,0.05)] transition-transform active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <RoleArtwork role="admin" className="h-15 w-15 shrink-0" />
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-slate-800 px-2 py-0.5 text-xs leading-none font-extrabold text-emerald-300">
                  RT / RW
                </span>
                <h2 className="mt-1 truncate text-base font-extrabold text-ink-primary">
                  Community Dashboard Admin
                </h2>
                <p className="truncate text-xs font-semibold text-slate-500">
                  Produk/Jasa · Best Seller · ACC
                </p>
              </div>
            </div>

            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-transform group-hover:translate-x-0.5">
              <SolarIcon name="alt-arrow-right-linear" size={18} />
            </span>
          </Link>

          {/* 3. Strip 4 Ikon Fitur Solar Bold-Duotone */}
          <section
            aria-label="Fitur utama ekosistem"
            className="grid grid-cols-4 gap-2 rounded-3xl bg-surface p-3.5 shadow-[0_2px_14px_rgba(15,23,42,0.04)]"
          >
            <div className="flex flex-col items-center gap-1.5 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <SolarIcon name="power-bold-duotone" size={23} />
              </span>
              <span className="text-xs font-bold text-ink-primary">Buka/Tutup</span>
            </div>

            <div className="flex flex-col items-center gap-1.5 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-50 text-orange-600">
                <SolarIcon name="book-2-bold-duotone" size={23} />
              </span>
              <span className="text-xs font-bold text-ink-primary">Menu</span>
            </div>

            <div className="flex flex-col items-center gap-1.5 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <SolarIcon name="qr-code-bold-duotone" size={23} />
              </span>
              <span className="text-xs font-bold text-ink-primary">QRIS Asli</span>
            </div>

            <div className="flex flex-col items-center gap-1.5 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <SolarIcon name="scooter-bold-duotone" size={23} />
              </span>
              <span className="text-xs font-bold text-ink-primary">Ojek RW</span>
            </div>
          </section>

          {/* 4. Pill Ringkas 3 Role (Bisa Langsung Diketik / Diketuk) */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-xs font-bold">
            <Link
              to="/pembeli"
              className="rounded-full bg-brand-50 px-3 py-1 text-brand-700 hover:bg-brand-100"
            >
              Pembeli: Dashboard
            </Link>
            <Link
              to="/toko"
              className="rounded-full bg-amber-50 px-3 py-1 text-amber-800 hover:bg-amber-100"
            >
              Penjual: PIN 6 Angka
            </Link>
            <Link
              to="/admin"
              className="rounded-full bg-slate-200/80 px-3 py-1 text-slate-700 hover:bg-slate-200"
            >
              Admin: Community
            </Link>
          </div>
        </main>
      </div>

      <BottomNavBar activeTab="mitra" />
    </MobileShell>
  );
}
