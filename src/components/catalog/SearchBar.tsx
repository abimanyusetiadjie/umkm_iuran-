import { useRef } from 'react';
import { MaterialIcon } from '../ui/MaterialIcon';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  elevated?: boolean;
  variant?: 'default' | 'grab';
  onFocus?: () => void;
  onBlur?: () => void;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Mau pesan atau cari apa?',
  elevated = false,
  variant = 'default',
  onFocus,
  onBlur,
}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = () => {
    onChange('');
    inputRef.current?.focus();
  };

  return (
    <div className="relative">
      <span
        className={[
          'pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2',
          variant === 'grab' ? 'text-slate-500' : 'text-brand-600',
        ].join(' ')}
      >
        <MaterialIcon name="search" weight={600} size={22} />
      </span>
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
          'w-full pr-12 pl-11 text-base text-ink-primary placeholder:text-slate-500 transition-all',
          'focus:border-brand-600 focus:bg-surface focus:ring-2 focus:ring-brand-600/20 focus:outline-none',
          variant === 'grab'
            ? 'h-11 rounded-full border border-slate-200 bg-slate-100'
            : elevated
              ? 'h-13 rounded-2xl border border-slate-200 bg-surface shadow-md shadow-slate-900/5'
              : 'h-12 rounded-xl border border-slate-300 bg-surface',
        ].join(' ')}
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Hapus kata kunci pencarian"
          className="absolute top-1/2 right-2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-slate-100 hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-brand-600 cursor-pointer"
        >
          <MaterialIcon name="close" size={20} />
        </button>
      )}
    </div>
  );
}
