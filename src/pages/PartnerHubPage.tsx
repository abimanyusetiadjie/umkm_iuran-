import { Link } from 'react-router-dom';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { RoleArtwork } from '../components/ui/AppArtwork';
import { BrandLogo } from '../components/ui/BrandLogo';
import { SolarIcon } from '../components/ui/SolarIcon';
import { getHomePathForRole, useAuth, USER_ROLE_LABELS } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';

/**
 * Portal 3 Role (/mitra) — kompatibilitas tautan lama, mengarahkan ke gerbang `/masuk`
 * dan menampilkan ringkasan 3 peran (Pembeli · Penjual UMKM · Admin Pengelola).
 */
export function PartnerHubPage() {
  usePageTitle('Portal 3 Role');
  const { user, role } = useAuth();

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-canvas">
        <header className="bg-brand-600 px-4 pt-[max(0.85rem,env(safe-area-inset-top))] pb-7 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandLogo size="sm" variant="light" />
              <div className="min-w-0">
                <h1 className="truncate text-base font-extrabold tracking-tight text-white">
                  Portal 3 Role UMKM Warga
                </h1>
                <p className="truncate text-xs font-medium text-emerald-50/90">
                  {KELURAHAN_PROFILE.name}
                </p>
              </div>
            </div>

            <Link
              to={user && role ? getHomePathForRole(role) : '/masuk'}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-brand-700"
            >
              <span>{user && role ? USER_ROLE_LABELS[role] : 'Masuk'}</span>
            </Link>
          </div>
        </header>

        <main className="-mt-4 flex-1 space-y-3 px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
          <Link
            to="/pembeli"
            className="flex items-center justify-between gap-3 rounded-3xl bg-surface p-4 shadow-xs"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                <SolarIcon name="user-rounded-bold-duotone" size={30} />
              </span>
              <div className="min-w-0">
                <span className="rounded bg-brand-50 px-2 py-0.5 text-[11px] font-extrabold text-brand-700">
                  ROLE 1 · PEMBELI
                </span>
                <h2 className="mt-1 truncate text-base font-extrabold text-ink-primary">
                  Dashboard Pembeli
                </h2>
                <p className="truncate text-xs text-slate-500">
                  Belanja, riwayat lintas HP, favorit &amp; ulasan
                </p>
              </div>
            </div>
            <SolarIcon name="alt-arrow-right-linear" size={18} className="shrink-0 text-slate-400" />
          </Link>

          <Link
            to="/toko"
            className="flex items-center justify-between gap-3 rounded-3xl bg-surface p-4 shadow-xs"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <RoleArtwork role="merchant" className="h-14 w-14 shrink-0" />
              <div className="min-w-0">
                <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                  ROLE 2 · PENJUAL UMKM
                </span>
                <h2 className="mt-1 truncate text-base font-extrabold text-ink-primary">
                  Seller Center Penjual
                </h2>
                <p className="truncate text-xs text-slate-500">
                  Pesanan masuk, menu, performa &amp; QRIS toko
                </p>
              </div>
            </div>
            <SolarIcon name="alt-arrow-right-linear" size={18} className="shrink-0 text-slate-400" />
          </Link>

          <Link
            to="/admin"
            className="flex items-center justify-between gap-3 rounded-3xl bg-surface p-4 shadow-xs"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <RoleArtwork role="admin" className="h-14 w-14 shrink-0" />
              <div className="min-w-0">
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-extrabold text-emerald-300">
                  ROLE 3 · ADMIN PENGELOLA
                </span>
                <h2 className="mt-1 truncate text-base font-extrabold text-ink-primary">
                  Community Dashboard Admin
                </h2>
                <p className="truncate text-xs text-slate-500">
                  Produk vs Jasa, Top Transaksi, Best Seller &amp; ACC
                </p>
              </div>
            </div>
            <SolarIcon name="alt-arrow-right-linear" size={18} className="shrink-0 text-slate-400" />
          </Link>
        </main>
      </div>

      <BottomNavBar activeTab="akun" />
    </MobileShell>
  );
}
