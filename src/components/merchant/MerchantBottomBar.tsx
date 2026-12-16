import { Link } from 'react-router-dom';
import { MaterialIcon } from '../ui/MaterialIcon';

export type MerchantSectionTab = 'orders' | 'menu' | 'settings';

export interface MerchantBottomBarProps {
  activeTab: MerchantSectionTab;
  onSelectTab: (tab: MerchantSectionTab) => void;
  pendingOrdersCount: number;
  menuCount: number;
}

/**
 * Navigation Bar bergaya Android Material Design 3 khusus ROLE PENGUSAHA (/toko):
 * Kapsul indikator aktif + Google Material Symbols Rounded (Outlined ↔ Filled).
 */
export function MerchantBottomBar({
  activeTab,
  onSelectTab,
  pendingOrdersCount,
  menuCount,
}: MerchantBottomBarProps) {
  const getPillClass = (active: boolean) =>
    [
      'relative inline-flex h-8 w-12 items-center justify-center rounded-full transition-colors duration-200',
      active ? 'bg-brand-100 text-brand-700' : 'bg-transparent text-slate-600 group-hover:bg-slate-100',
    ].join(' ');

  const getLabelClass = (active: boolean) =>
    [
      'truncate max-w-full text-xs leading-none tracking-tight',
      active ? 'font-extrabold text-brand-700' : 'font-semibold text-slate-600',
    ].join(' ');

  return (
    <nav
      aria-label="Navigasi Dashboard Pemilik Toko"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-emerald-200 bg-surface px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_14px_rgba(15,23,42,0.08)]"
    >
      <div className="grid grid-cols-4 items-stretch gap-1">
        <button
          type="button"
          onClick={() => onSelectTab('orders')}
          aria-current={activeTab === 'orders' ? 'page' : undefined}
          className="group flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl py-0.5 transition-transform active:scale-95 cursor-pointer"
        >
          <span className={getPillClass(activeTab === 'orders')}>
            <MaterialIcon
              name="receipt_long"
              filled={activeTab === 'orders'}
              weight={activeTab === 'orders' ? 600 : 500}
              size={22}
              className={activeTab === 'orders' ? 'animate-tab-pop' : ''}
            />
            {pendingOrdersCount > 0 && (
              <span className="absolute -top-1 right-0 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-xs leading-none font-extrabold text-white">
                {pendingOrdersCount > 9 ? '9+' : pendingOrdersCount}
              </span>
            )}
          </span>
          <span className={getLabelClass(activeTab === 'orders')}>Pesanan</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('menu')}
          aria-current={activeTab === 'menu' ? 'page' : undefined}
          className="group flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl py-0.5 transition-transform active:scale-95 cursor-pointer"
        >
          <span className={getPillClass(activeTab === 'menu')}>
            <MaterialIcon
              name="menu_book"
              filled={activeTab === 'menu'}
              weight={activeTab === 'menu' ? 600 : 500}
              size={22}
              className={activeTab === 'menu' ? 'animate-tab-pop' : ''}
            />
            {menuCount > 0 && (
              <span className="absolute -top-1 right-0 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-slate-200 px-1 text-xs leading-none font-extrabold text-slate-700">
                {menuCount > 99 ? '99+' : menuCount}
              </span>
            )}
          </span>
          <span className={getLabelClass(activeTab === 'menu')}>Menu</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('settings')}
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          className="group flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl py-0.5 transition-transform active:scale-95 cursor-pointer"
        >
          <span className={getPillClass(activeTab === 'settings')}>
            <MaterialIcon
              name="settings"
              filled={activeTab === 'settings'}
              weight={activeTab === 'settings' ? 600 : 500}
              size={22}
              className={activeTab === 'settings' ? 'animate-tab-pop' : ''}
            />
          </span>
          <span className={getLabelClass(activeTab === 'settings')}>QRIS &amp; Toko</span>
        </button>

        <Link
          to="/"
          className="group flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl py-0.5 transition-transform active:scale-95"
        >
          <span className="inline-flex h-8 w-12 items-center justify-center rounded-full text-slate-600 transition-colors group-hover:bg-slate-100">
            <MaterialIcon name="storefront" size={22} />
          </span>
          <span className="max-w-full truncate text-xs leading-none font-semibold tracking-tight text-slate-600">
            Katalog
          </span>
        </Link>
      </div>
    </nav>
  );
}
