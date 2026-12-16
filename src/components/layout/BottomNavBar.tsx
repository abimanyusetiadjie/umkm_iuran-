import { Link } from 'react-router-dom';
import { MaterialIcon, type MaterialIconName } from '../ui/MaterialIcon';

export interface BottomNavBarProps {
  activeTab: 'beranda' | 'pesanan' | 'mitra';
  isVisible?: boolean;
  onSameTabClick?: () => void;
}

const BUYER_TABS: Array<{
  key: 'beranda' | 'pesanan' | 'mitra';
  label: string;
  to: string;
  icon: MaterialIconName;
}> = [
  { key: 'beranda', label: 'Beranda', to: '/', icon: 'storefront' },
  { key: 'pesanan', label: 'Pesanan', to: '/pesanan', icon: 'receipt_long' },
  { key: 'mitra', label: 'Mitra', to: '/mitra', icon: 'handshake' },
];

/**
 * Navigation Bar bergaya Android Material Design 3 khusus ROLE PEMBELI (0-Login):
 * Memakai kapsul indikator aktif khas Android + Google Material Symbols (Outlined ↔ Filled).
 */
export function BottomNavBar({
  activeTab,
  isVisible = true,
  onSameTabClick,
}: BottomNavBarProps) {
  return (
    <nav
      aria-label="Navigasi Pembeli UMKM Warga"
      aria-hidden={!isVisible}
      className={[
        'fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-surface px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_12px_rgba(15,23,42,0.06)] transition-transform duration-200 ease-out will-change-transform',
        isVisible ? 'translate-y-0' : 'pointer-events-none translate-y-full',
      ].join(' ')}
    >
      <div className="grid grid-cols-3 items-stretch gap-1">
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
              className="group flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl py-0.5 transition-transform active:scale-95"
            >
              {/* Kapsul Indikator Aktif Khas Android Material Design 3 */}
              <span
                className={[
                  'inline-flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200',
                  isActive
                    ? 'bg-brand-100 text-brand-700'
                    : 'bg-transparent text-slate-600 group-hover:bg-slate-100',
                ].join(' ')}
              >
                <MaterialIcon
                  name={tab.icon}
                  filled={isActive}
                  weight={isActive ? 600 : 500}
                  size={23}
                  className={isActive ? 'animate-tab-pop' : ''}
                />
              </span>
              <span
                className={[
                  'max-w-full truncate text-xs leading-none tracking-tight',
                  isActive ? 'font-extrabold text-brand-700' : 'font-semibold text-slate-600',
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
}
