import { Link } from 'react-router-dom';
import { Home, SquarePlus, Store } from 'lucide-react';

export interface BottomNavBarProps {
  activeTab: 'umkm' | 'daftar';
  isVisible?: boolean;
  onSameTabClick?: () => void;
}

/**
 * Bottom Navigation Bar datar standar bergaya Grab untuk Ruang UMKM Warga:
 * - Otomatis meluncur sembunyi saat pengguna menggulir ke bawah (`isVisible === false`),
 *   dan meluncur muncul kembali saat ditarik ke atas (`isVisible === true`).
 * - 3 tab lega & bersih: Beranda · UMKM · Daftar (Asisten Chat mengambang bulat terpisah).
 */
export function BottomNavBar({
  activeTab,
  isVisible = true,
  onSameTabClick,
}: BottomNavBarProps) {
  const isUmkm = activeTab === 'umkm';
  const isDaftar = activeTab === 'daftar';

  const getItemClass = (active: boolean) =>
    [
      'relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-2 pt-2 pb-1.5 transition-colors active:scale-[0.97]',
      active
        ? 'bg-brand-50 text-brand-700'
        : 'text-slate-500 hover:bg-slate-50 hover:text-ink-primary',
    ].join(' ');

  const getLabelClass = (active: boolean) =>
    [
      'text-xs leading-none tracking-tight',
      active ? 'font-extrabold text-brand-700' : 'font-semibold text-slate-500',
    ].join(' ');

  return (
    <nav
      aria-label="Navigasi UMKM Warga"
      aria-hidden={!isVisible}
      className={[
        'fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-surface px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_12px_rgba(15,23,42,0.06)] transition-transform duration-200 ease-out will-change-transform',
        isVisible ? 'translate-y-0' : 'pointer-events-none translate-y-full',
      ].join(' ')}
    >
      <div className="grid grid-cols-3 items-stretch gap-2">
        <Link
          to="/"
          tabIndex={isVisible ? 0 : -1}
          aria-label="Kembali ke Menu Utama Layanan Warga"
          className={getItemClass(false)}
        >
          <Home
            className="h-[22px] w-[22px] text-slate-500"
            strokeWidth={1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(false)}>Beranda</span>
        </Link>

        <Link
          to="/umkm"
          tabIndex={isVisible ? 0 : -1}
          aria-current={isUmkm ? 'page' : undefined}
          onClick={() => {
            if (isUmkm && onSameTabClick) {
              onSameTabClick();
            }
          }}
          className={getItemClass(isUmkm)}
        >
          {isUmkm && (
            <span
              className="absolute top-0 left-1/2 h-[3px] w-10 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <Store
            className={
              isUmkm
                ? 'h-[22px] w-[22px] fill-brand-100 text-brand-600'
                : 'h-[22px] w-[22px] text-slate-500'
            }
            strokeWidth={isUmkm ? 2.25 : 1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(isUmkm)}>UMKM</span>
        </Link>

        <Link
          to="/daftar"
          state={{ fromInternal: true }}
          tabIndex={isVisible ? 0 : -1}
          aria-current={isDaftar ? 'page' : undefined}
          className={getItemClass(isDaftar)}
        >
          {isDaftar && (
            <span
              className="absolute top-0 left-1/2 h-[3px] w-10 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <SquarePlus
            className={
              isDaftar
                ? 'h-[22px] w-[22px] fill-brand-100 text-brand-600'
                : 'h-[22px] w-[22px] text-slate-500'
            }
            strokeWidth={isDaftar ? 2.25 : 1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(isDaftar)}>Daftar</span>
        </Link>
      </div>
    </nav>
  );
}
