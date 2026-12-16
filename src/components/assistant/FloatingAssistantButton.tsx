import { MaterialIcon } from '../ui/MaterialIcon';

export interface FloatingAssistantButtonProps {
  onClick: () => void;
  /** Gunakan 'above-nav' saat berada di halaman yang memiliki bottom navigation bar */
  position?: 'bottom' | 'above-nav';
  /** Saat footer sedang sembunyi karena scroll ke bawah, tombol ikut turun & menyusut menjadi bulat */
  isNavVisible?: boolean;
  /** Tampilkan label jelas "Tanya" agar warga senior langsung paham fungsinya */
  extended?: boolean;
}

/**
 * Android Material Design 3 Extended → Collapsed Circle FAB untuk Asisten Chat Warga.
 */
export function FloatingAssistantButton({
  onClick,
  position = 'bottom',
  isNavVisible = true,
  extended = true,
}: FloatingAssistantButtonProps) {
  const showAboveNav = position === 'above-nav' && isNavVisible;
  const isExtended = extended && (position === 'bottom' || isNavVisible);

  const bottomClass = showAboveNav
    ? 'bottom-[calc(4.9rem+env(safe-area-inset-bottom))]'
    : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md">
      <button
        type="button"
        onClick={onClick}
        aria-label="Buka Asisten Chat Warga"
        title="Tanya Asisten Warga"
        className={[
          'pointer-events-auto absolute right-4 inline-flex h-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-[0_8px_24px_rgba(5,150,105,0.38)] ring-4 ring-white transition-all duration-200 ease-out hover:bg-brand-700 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 cursor-pointer',
          isExtended ? 'gap-2 px-4' : 'w-14 px-0',
          bottomClass,
        ].join(' ')}
      >
        <MaterialIcon name="chat" filled weight={600} size={22} />
        {isExtended && (
          <span className="text-sm font-extrabold tracking-tight whitespace-nowrap">
            Tanya
          </span>
        )}
      </button>
    </div>
  );
}
