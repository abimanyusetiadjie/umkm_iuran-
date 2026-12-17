import { Link } from 'react-router-dom';
import { Handshake, Receipt, Storefront } from '@phosphor-icons/react';

export interface BottomNavBarProps {
  activeTab: 'beranda' | 'pesanan' | 'mitra';
  isVisible?: boolean;
  onSameTabClick?: () => void;
}

/**
 * Pure Grab Bottom Navigation Bar khusus ROLE PEMBELI (0-Login):
 * - Permukaan putih murni tanpa kapsul oval ala Google Material 3.
 * - Tab aktif memakai Phosphor `fill` berwarna Grab Green (#00B14F) + efek pop halus.
 * - Tab non-aktif memakai Phosphor `regular` abu-abu bersih yang ringan di mata.
 */
export function BottomNavBar({
  activeTab,
  isVisible = true,
  onSameTabClick,
}: BottomNavBarProps) {
  const isBeranda = activeTab === 'beranda';
  const isPesanan = activeTab === 'pesanan';
  const isMitra = activeTab === 'mitra';

  const getTabClass = (active: boolean) =>
    [
      'relative flex min-h-[54px] flex-col items-center justify-center gap-1 pt-1.5 pb-1 transition-transform active:scale-95',
      active ? 'text-brand-600' : 'text-slate-500 hover:text-ink-primary',
    ].join(' ');

  const getLabelClass = (active: boolean) =>
    [
      'max-w-full truncate text-xs leading-none tracking-tight',
      active ? 'font-extrabold text-brand-600' : 'font-semibold text-slate-500',
    ].join(' ');

  return (
    <nav
      aria-label="Navigasi Pembeli UMKM Warga"
      aria-hidden={!isVisible}
      className={[
        'fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-100 bg-surface px-4 pt-1 pb-[max(0.45rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,23,42,0.05)] transition-transform duration-200 ease-out will-change-transform',
        isVisible ? 'translate-y-0' : 'pointer-events-none translate-y-full',
      ].join(' ')}
    >
      <div className="grid grid-cols-3 items-stretch">
        <Link
          to="/"
          tabIndex={isVisible ? 0 : -1}
          aria-current={isBeranda ? 'page' : undefined}
          onClick={() => {
            if (isBeranda && onSameTabClick) {
              onSameTabClick();
            }
          }}
          className={getTabClass(isBeranda)}
        >
          <Storefront
            size={24}
            weight={isBeranda ? 'fill' : 'regular'}
            className={isBeranda ? 'animate-tab-pop' : ''}
            aria-hidden="true"
          />
          <span className={getLabelClass(isBeranda)}>Beranda</span>
        </Link>

        <Link
          to="/pesanan"
          tabIndex={isVisible ? 0 : -1}
          aria-current={isPesanan ? 'page' : undefined}
          className={getTabClass(isPesanan)}
        >
          <Receipt
            size={24}
            weight={isPesanan ? 'fill' : 'regular'}
            className={isPesanan ? 'animate-tab-pop' : ''}
            aria-hidden="true"
          />
          <span className={getLabelClass(isPesanan)}>Pesanan</span>
        </Link>

        <Link
          to="/mitra"
          tabIndex={isVisible ? 0 : -1}
          aria-current={isMitra ? 'page' : undefined}
          className={getTabClass(isMitra)}
        >
          <Handshake
            size={24}
            weight={isMitra ? 'fill' : 'regular'}
            className={isMitra ? 'animate-tab-pop' : ''}
            aria-hidden="true"
          />
          <span className={getLabelClass(isMitra)}>Mitra</span>
        </Link>
      </div>
    </nav>
  );
}
