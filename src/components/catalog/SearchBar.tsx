import { useRef } from 'react';
import { MagnifyingGlass, QrCode, X } from '@phosphor-icons/react';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  elevated?: boolean;
  variant?: 'default' | 'grab';
  onFocus?: () => void;
  onBlur?: () => void;
  /** Shortcut tombol QRIS di kanan search pill khas Grab Superapp */
  onQrisToggle?: () => void;
  isQrisActive?: boolean;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Cari makanan, servis, warung...',
  elevated = false,
  variant = 'default',
  onFocus,
  onBlur,
  onQrisToggle,
  isQrisActive = false,
}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = () => {
    onChange('');
    inputRef.current?.focus();
  };

  return (
    <div className="relative flex items-center">
      <MagnifyingGlass
        size={20}
        weight="bold"
        className={[
          'pointer-events-none absolute left-4',
          variant === 'grab' ? 'text-slate-500' : 'text-brand-600',
        ].join(' ')}
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="text"
        inputMode="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={placeholder}
        aria-label="Cari UMKM, jasa, atau patokan alamat"
        className={[
          'w-full pl-11 text-base text-ink-primary placeholder:text-slate-400 transition-all',
          onQrisToggle && value.length === 0 ? 'pr-14' : 'pr-11',
          'focus:border-brand-600 focus:bg-surface focus:ring-2 focus:ring-brand-600/20 focus:outline-none',
          variant === 'grab'
            ? 'h-12 rounded-full border border-slate-100 bg-surface shadow-[0_4px_16px_rgba(15,23,42,0.09)]'
            : elevated
              ? 'h-12 rounded-full border border-slate-100 bg-surface shadow-[0_4px_16px_rgba(15,23,42,0.09)]'
              : 'h-12 rounded-xl border border-slate-300 bg-surface',
        ].join(' ')}
      />

      {value.length > 0 ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Hapus kata kunci pencarian"
          className="absolute right-2 inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink-primary cursor-pointer"
        >
          <X size={18} weight="bold" aria-hidden="true" />
        </button>
      ) : (
        onQrisToggle && (
          <button
            type="button"
            onClick={onQrisToggle}
            aria-pressed={isQrisActive}
            aria-label="Filter toko yang terima QRIS"
            title="Filter QRIS"
            className={[
              'absolute right-2 inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-extrabold transition-all active:scale-95 cursor-pointer',
              isQrisActive
                ? 'bg-blue-600 text-white shadow-xs'
                : 'border-l border-slate-100 bg-slate-50 text-slate-600 hover:bg-brand-50 hover:text-brand-700',
            ].join(' ')}
          >
            <QrCode size={17} weight={isQrisActive ? 'fill' : 'duotone'} aria-hidden="true" />
          </button>
        )
      )}
    </div>
  );
}
