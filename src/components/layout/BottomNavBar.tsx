import { Link } from 'react-router-dom';
import { ClipboardList, Handshake, Store } from 'lucide-react';

export interface BottomNavBarProps {
  activeTab: 'beranda' | 'pesanan' | 'mitra';
  isVisible?: boolean;
  onSameTabClick?: () => void;
}

/**
 * Bottom Navigation Bar 3 tab bersih KHUSUS ROLE PEMBELI / WARGA (0-Login):
 * Beranda (/) · Pesanan (/pesanan) · Mitra (/mitra).
 * Akses Pemilik Toko (/toko), Daftar UMKM (/daftar), dan Pengurus RT/RW (/admin)
 * dipisahkan rapi di halaman Pusat Mitra (/mitra) agar pembeli fokus belanja.
 */
export function BottomNavBar({
  activeTab,
  isVisible = true,
  onSameTabClick,
}: BottomNavBarProps) {
  const isBeranda = activeTab === 'beranda';
  const isPesanan = activeTab === 'pesanan';
  const isMitra = activeTab === 'mitra';

  const getItemClass = (active: boolean) =>
    [
      'relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-2 pt-2 pb-1.5 transition-colors active:scale-[0.97]',
      active
        ? 'bg-brand-50 text-brand-700'
        : 'text-slate-600 hover:bg-slate-50 hover:text-ink-primary',
    ].join(' ');

  const getLabelClass = (active: boolean) =>
    [
      'truncate max-w-full text-xs leading-none tracking-tight',
      active ? 'font-extrabold text-brand-700' : 'font-semibold text-slate-600',
    ].join(' ');

  return (
    <nav
      aria-label="Navigasi Pembeli UMKM Warga"
      aria-hidden={!isVisible}
      className={[
        'fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-surface px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_12px_rgba(15,23,42,0.06)] transition-transform duration-200 ease-out will-change-transform',
        isVisible ? 'translate-y-0' : 'pointer-events-none translate-y-full',
      ].join(' ')}
    >
      <div className="grid grid-cols-3 items-stretch gap-1.5">
        <Link
          to="/"
          tabIndex={isVisible ? 0 : -1}
          aria-current={isBeranda ? 'page' : undefined}
          onClick={() => {
            if (isBeranda && onSameTabClick) {
              onSameTabClick();
            }
          }}
          className={getItemClass(isBeranda)}
        >
          {isBeranda && (
            <span
              className="absolute top-0 left-1/2 h-[3px] w-10 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <Store
            className={
              isBeranda
                ? 'h-[22px] w-[22px] fill-brand-100 text-brand-600'
                : 'h-[22px] w-[22px] text-slate-500'
            }
            strokeWidth={isBeranda ? 2.25 : 1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(isBeranda)}>Beranda</span>
        </Link>

        <Link
          to="/pesanan"
          tabIndex={isVisible ? 0 : -1}
          aria-current={isPesanan ? 'page' : undefined}
          className={getItemClass(isPesanan)}
        >
          {isPesanan && (
            <span
              className="absolute top-0 left-1/2 h-[3px] w-10 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <ClipboardList
            className={
              isPesanan
                ? 'h-[22px] w-[22px] fill-brand-100 text-brand-600'
                : 'h-[22px] w-[22px] text-slate-500'
            }
            strokeWidth={isPesanan ? 2.25 : 1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(isPesanan)}>Pesanan</span>
        </Link>

        <Link
          to="/mitra"
          tabIndex={isVisible ? 0 : -1}
          aria-current={isMitra ? 'page' : undefined}
          className={getItemClass(isMitra)}
        >
          {isMitra && (
            <span
              className="absolute top-0 left-1/2 h-[3px] w-10 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <Handshake
            className={
              isMitra
                ? 'h-[22px] w-[22px] text-brand-600'
                : 'h-[22px] w-[22px] text-slate-500'
            }
            strokeWidth={isMitra ? 2.25 : 1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(isMitra)}>Mitra</span>
        </Link>
      </div>
    </nav>
  );
}
