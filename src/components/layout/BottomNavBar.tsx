import { Link } from 'react-router-dom';
import { ClipboardList, KeyRound, SquarePlus, Store } from 'lucide-react';

export interface BottomNavBarProps {
  activeTab: 'beranda' | 'pesanan' | 'daftar' | 'toko';
  isVisible?: boolean;
  onSameTabClick?: () => void;
}

/**
 * Bottom Navigation Bar 4 tab profesional khusus ekosistem UMKM Warga Meruya Utara:
 * Beranda (/) · Pesanan (/pesanan) · Daftar (/daftar) · Kelola Toko (/toko).
 * Auto-hide halus saat scroll ke bawah di katalog, muncul lagi saat ditarik ke atas.
 */
export function BottomNavBar({
  activeTab,
  isVisible = true,
  onSameTabClick,
}: BottomNavBarProps) {
  const isBeranda = activeTab === 'beranda';
  const isPesanan = activeTab === 'pesanan';
  const isDaftar = activeTab === 'daftar';
  const isToko = activeTab === 'toko';

  const getItemClass = (active: boolean) =>
    [
      'relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 pt-2 pb-1.5 transition-colors active:scale-[0.97]',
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
      aria-label="Navigasi UMKM Warga"
      aria-hidden={!isVisible}
      className={[
        'fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-surface px-2.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_12px_rgba(15,23,42,0.06)] transition-transform duration-200 ease-out will-change-transform',
        isVisible ? 'translate-y-0' : 'pointer-events-none translate-y-full',
      ].join(' ')}
    >
      <div className="grid grid-cols-4 items-stretch gap-1">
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
              className="absolute top-0 left-1/2 h-[3px] w-9 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <Store
            className={
              isBeranda
                ? 'h-[21px] w-[21px] fill-brand-100 text-brand-600'
                : 'h-[21px] w-[21px] text-slate-500'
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
              className="absolute top-0 left-1/2 h-[3px] w-9 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <ClipboardList
            className={
              isPesanan
                ? 'h-[21px] w-[21px] fill-brand-100 text-brand-600'
                : 'h-[21px] w-[21px] text-slate-500'
            }
            strokeWidth={isPesanan ? 2.25 : 1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(isPesanan)}>Pesanan</span>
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
              className="absolute top-0 left-1/2 h-[3px] w-9 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <SquarePlus
            className={
              isDaftar
                ? 'h-[21px] w-[21px] fill-brand-100 text-brand-600'
                : 'h-[21px] w-[21px] text-slate-500'
            }
            strokeWidth={isDaftar ? 2.25 : 1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(isDaftar)}>Daftar</span>
        </Link>

        <Link
          to="/toko"
          tabIndex={isVisible ? 0 : -1}
          aria-current={isToko ? 'page' : undefined}
          className={getItemClass(isToko)}
        >
          {isToko && (
            <span
              className="absolute top-0 left-1/2 h-[3px] w-9 -translate-x-1/2 rounded-b-full bg-brand-600"
              aria-hidden="true"
            />
          )}
          <KeyRound
            className={
              isToko
                ? 'h-[21px] w-[21px] fill-brand-100 text-brand-600'
                : 'h-[21px] w-[21px] text-slate-500'
            }
            strokeWidth={isToko ? 2.25 : 1.85}
            aria-hidden="true"
          />
          <span className={getLabelClass(isToko)}>Kelola</span>
        </Link>
      </div>
    </nav>
  );
}
