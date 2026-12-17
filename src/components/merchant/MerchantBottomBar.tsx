import { Link } from 'react-router-dom';
import { BookOpen, GearSix, Receipt, Storefront } from '@phosphor-icons/react';

export type MerchantSectionTab = 'orders' | 'menu' | 'settings';

export interface MerchantBottomBarProps {
  activeTab: MerchantSectionTab;
  onSelectTab: (tab: MerchantSectionTab) => void;
  pendingOrdersCount: number;
  menuCount: number;
}

/**
 * Pure GrabMerchant Bottom Navigation Bar khusus ROLE PENGUSAHA (/toko):
 * Putih bersih tanpa kapsul oval, ikon Phosphor `fill` Grab Green (#00B14F) saat aktif.
 */
export function MerchantBottomBar({
  activeTab,
  onSelectTab,
  pendingOrdersCount,
  menuCount,
}: MerchantBottomBarProps) {
  const getBtnClass = (active: boolean) =>
    [
      'relative flex min-h-[54px] flex-col items-center justify-center gap-1 pt-1.5 pb-1 transition-transform active:scale-95 cursor-pointer',
      active ? 'text-brand-600' : 'text-slate-500 hover:text-ink-primary',
    ].join(' ');

  const getLabelClass = (active: boolean) =>
    [
      'truncate max-w-full text-xs leading-none tracking-tight',
      active ? 'font-extrabold text-brand-600' : 'font-semibold text-slate-500',
    ].join(' ');

  return (
    <nav
      aria-label="Navigasi Dashboard Pemilik Toko"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-100 bg-surface px-2 pt-1 pb-[max(0.45rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
    >
      <div className="grid grid-cols-4 items-stretch">
        <button
          type="button"
          onClick={() => onSelectTab('orders')}
          aria-current={activeTab === 'orders' ? 'page' : undefined}
          className={getBtnClass(activeTab === 'orders')}
        >
          <span className="relative">
            <Receipt
              size={24}
              weight={activeTab === 'orders' ? 'fill' : 'regular'}
              className={activeTab === 'orders' ? 'animate-tab-pop' : ''}
              aria-hidden="true"
            />
            {pendingOrdersCount > 0 && (
              <span className="absolute -top-1.5 -right-3 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-xs leading-none font-extrabold text-white">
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
            <BookOpen
              size={24}
              weight={activeTab === 'menu' ? 'fill' : 'regular'}
              className={activeTab === 'menu' ? 'animate-tab-pop' : ''}
              aria-hidden="true"
            />
            {menuCount > 0 && (
              <span className="absolute -top-1.5 -right-3 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-slate-200 px-1 text-xs leading-none font-extrabold text-slate-700">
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
          className={getBtnClass(activeTab === 'settings')}
        >
          <GearSix
            size={24}
            weight={activeTab === 'settings' ? 'fill' : 'regular'}
            className={activeTab === 'settings' ? 'animate-tab-pop' : ''}
            aria-hidden="true"
          />
          <span className={getLabelClass(activeTab === 'settings')}>QRIS &amp; Toko</span>
        </button>

        <Link
          to="/"
          className="relative flex min-h-[54px] flex-col items-center justify-center gap-1 pt-1.5 pb-1 text-slate-500 transition-transform hover:text-ink-primary active:scale-95"
        >
          <Storefront size={24} weight="regular" aria-hidden="true" />
          <span className="max-w-full truncate text-xs leading-none font-semibold tracking-tight text-slate-500">
            Katalog
          </span>
        </Link>
      </div>
    </nav>
  );
}
