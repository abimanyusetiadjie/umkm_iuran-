import { Link } from 'react-router-dom';
import { ClipboardList, Settings, ShoppingBag, Store } from 'lucide-react';

export type MerchantSectionTab = 'orders' | 'menu' | 'settings';

export interface MerchantBottomBarProps {
  activeTab: MerchantSectionTab;
  onSelectTab: (tab: MerchantSectionTab) => void;
  pendingOrdersCount: number;
  menuCount: number;
}

/**
 * Bottom Navigation Bar khusus ROLE PENGUSAHA / PEMILIK TOKO (/toko).
 * Terpisah total dari BottomNavBar Pembeli agar pengalaman terasa seperti aplikasi Seller (GoBiz/GrabMerchant).
 */
export function MerchantBottomBar({
  activeTab,
  onSelectTab,
  pendingOrdersCount,
  menuCount,
}: MerchantBottomBarProps) {
  const getBtnClass = (active: boolean) =>
    [
      'relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 pt-2 pb-1.5 transition-colors active:scale-[0.97] cursor-pointer',
      active
        ? 'bg-emerald-50 text-brand-700'
        : 'text-slate-600 hover:bg-slate-50 hover:text-ink-primary',
    ].join(' ');

  const getLabelClass = (active: boolean) =>
    [
      'truncate max-w-full text-xs leading-none tracking-tight',
      active ? 'font-extrabold text-brand-700' : 'font-semibold text-slate-600',
    ].join(' ');

  return (
    <nav
      aria-label="Navigasi Dashboard Pemilik Toko"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-emerald-200 bg-surface px-2.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_14px_rgba(15,23,42,0.08)]"
    >
      <div className="grid grid-cols-4 items-stretch gap-1">
        <button
          type="button"
          onClick={() => onSelectTab('orders')}
          aria-current={activeTab === 'orders' ? 'page' : undefined}
          className={getBtnClass(activeTab === 'orders')}
        >
          {activeTab === 'orders' && (
            <span
              className="absolute top-0 left-1/2 h-[3px] w-9 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <span className="relative">
            <ClipboardList
              className={
                activeTab === 'orders'
                  ? 'h-[21px] w-[21px] text-brand-600'
                  : 'h-[21px] w-[21px] text-slate-500'
              }
              strokeWidth={activeTab === 'orders' ? 2.25 : 1.85}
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
          {activeTab === 'menu' && (
            <span
              className="absolute top-0 left-1/2 h-[3px] w-9 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <span className="relative">
            <ShoppingBag
              className={
                activeTab === 'menu'
                  ? 'h-[21px] w-[21px] text-brand-600'
                  : 'h-[21px] w-[21px] text-slate-500'
              }
              strokeWidth={activeTab === 'menu' ? 2.25 : 1.85}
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
          {activeTab === 'settings' && (
            <span
              className="absolute top-0 left-1/2 h-[3px] w-9 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <Settings
            className={
              activeTab === 'settings'
                ? 'h-[21px] w-[21px] text-brand-600'
                : 'h-[21px] w-[21px] text-slate-500'
            }
            strokeWidth={activeTab === 'settings' ? 2.25 : 1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(activeTab === 'settings')}>QRIS &amp; Toko</span>
        </button>

        <Link
          to="/"
          className="relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 pt-2 pb-1.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-ink-primary active:scale-[0.97]"
        >
          <Store className="h-[21px] w-[21px] text-slate-500" strokeWidth={1.85} aria-hidden="true" />
          <span className="max-w-full truncate text-xs leading-none font-semibold tracking-tight text-slate-600">
            Katalog
          </span>
        </Link>
      </div>
    </nav>
  );
}
