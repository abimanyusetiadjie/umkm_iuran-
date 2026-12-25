import { memo } from 'react';
import { Link } from 'react-router-dom';
import { SolarIcon, type SolarIconName } from '../ui/SolarIcon';

export interface BottomNavBarProps {
  activeTab: 'beranda' | 'pesanan' | 'favorit' | 'akun';
  isVisible?: boolean;
  onSameTabClick?: () => void;
}

const BUYER_TABS: Array<{
  key: 'beranda' | 'pesanan' | 'favorit' | 'akun';
  label: string;
  to: string;
  activeIcon: SolarIconName;
  inactiveIcon: SolarIconName;
}> = [
  {
    key: 'beranda',
    label: 'Beranda',
    to: '/',
    activeIcon: 'shop-2-bold-duotone',
    inactiveIcon: 'shop-2-linear',
  },
  {
    key: 'pesanan',
    label: 'Pesanan',
    to: '/pesanan',
    activeIcon: 'bill-list-bold-duotone',
    inactiveIcon: 'bill-list-linear',
  },
  {
    key: 'favorit',
    label: 'Favorit',
    to: '/favorit',
    activeIcon: 'heart-bold-duotone',
    inactiveIcon: 'heart-linear',
  },
  {
    key: 'akun',
    label: 'Akun',
    to: '/pembeli',
    activeIcon: 'user-rounded-bold-duotone',
    inactiveIcon: 'user-rounded-linear',
  },
];

/**
 * Pure Grab Bottom Navigation Bar Pembeli (4 tab 100% berbeda fungsi, nol duplikasi):
 * Beranda (/) · Pesanan (/pesanan) · Favorit (/favorit) · Akun (/pembeli).
 */
export const BottomNavBar = memo(function BottomNavBar({
  activeTab,
  isVisible = true,
  onSameTabClick,
}: BottomNavBarProps) {
  return (
    <nav
      aria-label="Navigasi Pembeli UMKM Warga"
      aria-hidden={!isVisible}
      className={[
        'fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-100 bg-surface px-3 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] shadow-[0_-4px_18px_rgba(15,23,42,0.05)] transition-transform duration-200 ease-out will-change-transform',
        isVisible ? 'translate-y-0' : 'pointer-events-none translate-y-full',
      ].join(' ')}
    >
      <div className="grid grid-cols-4 items-stretch">
        {BUYER_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <Link
              key={tab.key}
              to={tab.to}
              tabIndex={isVisible ? 0 : -1}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                if (isActive && tab.key === 'beranda' && onSameTabClick) {
                  onSameTabClick();
                }
              }}
              className={[
                'relative flex min-h-[54px] flex-col items-center justify-center gap-1 pt-1 pb-1 transition-transform active:scale-95',
                isActive ? 'text-brand-600' : 'text-slate-500 hover:text-ink-primary',
              ].join(' ')}
            >
              <SolarIcon
                name={isActive ? tab.activeIcon : tab.inactiveIcon}
                size={24}
                className={isActive ? 'animate-tab-pop' : ''}
              />
              <span
                className={[
                  'max-w-full truncate text-xs leading-none tracking-tight',
                  isActive ? 'font-extrabold text-brand-600' : 'font-semibold text-slate-500',
                ].join(' ')}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
});
