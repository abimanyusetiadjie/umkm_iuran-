import { SolarIcon } from '../ui/SolarIcon';

export type MerchantSectionTab = 'orders' | 'menu' | 'performance' | 'settings';

export interface MerchantBottomBarProps {
  activeTab: MerchantSectionTab;
  onSelectTab: (tab: MerchantSectionTab) => void;
  pendingOrdersCount: number;
  menuCount: number;
}

/**
 * Pure GrabMerchant Bottom Navigation Bar — 4 Tab Khusus Seller Center:
 * Pesanan · Menu · Performa · Toko.
 */
export function MerchantBottomBar({
  activeTab,
  onSelectTab,
  pendingOrdersCount,
  menuCount,
}: MerchantBottomBarProps) {
  const getBtnClass = (active: boolean) =>
    [
      'relative flex min-h-[54px] flex-col items-center justify-center gap-1 pt-1 pb-1 transition-transform active:scale-95 cursor-pointer',
      active ? 'text-brand-600' : 'text-slate-500 hover:text-ink-primary',
    ].join(' ');

  const getLabelClass = (active: boolean) =>
    [
      'truncate max-w-full text-xs leading-none tracking-tight',
      active ? 'font-extrabold text-brand-600' : 'font-semibold text-slate-500',
    ].join(' ');

  return (
    <nav
      aria-label="Navigasi Seller Center Pemilik Toko"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-100 bg-surface px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] shadow-[0_-4px_18px_rgba(15,23,42,0.06)]"
    >
      <div className="grid grid-cols-4 items-stretch">
        <button
          type="button"
          onClick={() => onSelectTab('orders')}
          aria-current={activeTab === 'orders' ? 'page' : undefined}
          className={getBtnClass(activeTab === 'orders')}
        >
          <span className="relative">
            <SolarIcon
              name={activeTab === 'orders' ? 'bill-list-bold-duotone' : 'bill-list-linear'}
              size={24}
              className={activeTab === 'orders' ? 'animate-tab-pop' : ''}
            />
            {pendingOrdersCount > 0 && (
              <span className="absolute -top-1.5 -right-3 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] leading-none font-extrabold text-white">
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
          className={getBtnClass(activeTab === 'menu')}
        >
          <span className="relative">
            <SolarIcon
              name={activeTab === 'menu' ? 'book-2-bold-duotone' : 'book-2-linear'}
              size={24}
              className={activeTab === 'menu' ? 'animate-tab-pop' : ''}
            />
            {menuCount > 0 && (
              <span className="absolute -top-1.5 -right-3 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-slate-200 px-1 text-[11px] leading-none font-extrabold text-slate-700">
                {menuCount > 99 ? '99+' : menuCount}
              </span>
            )}
          </span>
          <span className={getLabelClass(activeTab === 'menu')}>Menu</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('performance')}
          aria-current={activeTab === 'performance' ? 'page' : undefined}
          className={getBtnClass(activeTab === 'performance')}
        >
          <SolarIcon
            name="chart-2-bold-duotone"
            size={24}
            className={activeTab === 'performance' ? 'animate-tab-pop' : 'opacity-70'}
          />
          <span className={getLabelClass(activeTab === 'performance')}>Performa</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('settings')}
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          className={getBtnClass(activeTab === 'settings')}
        >
          <SolarIcon
            name={activeTab === 'settings' ? 'settings-bold-duotone' : 'settings-linear'}
            size={24}
            className={activeTab === 'settings' ? 'animate-tab-pop' : ''}
          />
          <span className={getLabelClass(activeTab === 'settings')}>Toko</span>
        </button>
      </div>
    </nav>
  );
}
