export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'filled' | 'light';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-9 w-9',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
};

/**
 * Emblem resmi Layanan Warga — Kelurahan Meruya Utara:
 * Memadukan naungan atap kebersamaan, aksen mentari emas, dan siluet dua warga
 * (gotong royong ekonomi & transparansi lingkungan) — berbeda tegas dari ikon toko UMKM.
 */
export function BrandLogo({
  size = 'md',
  variant = 'filled',
  className = '',
}: BrandLogoProps) {
  const isLight = variant === 'light';
  const accentGold = '#FBBF24';
  const secondaryMint = isLight ? '#A7F3D0' : '#6EE7B7';

  return (
    <span
      className={[
        'inline-flex shrink-0 items-center justify-center rounded-2xl shadow-xs',
        isLight
          ? 'bg-white text-brand-700'
          : 'bg-gradient-to-br from-brand-600 to-emerald-700 text-white',
        SIZE_CLASSES[size],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className="h-[74%] w-[74%]"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Atap pelindung kebersamaan kelurahan */}
        <path
          d="M6.5 18.8L20 7.8L33.5 18.8"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Titik mentari emas di puncak naungan */}
        <circle cx="20" cy="14.2" r="2.6" fill={accentGold} />

        {/* Siluet dua warga saling berdampingan (gotong royong) */}
        <circle cx="14.2" cy="21.5" r="2.9" fill={secondaryMint} />
        <path
          d="M9.4 31.2C9.4 27.9 11.5 25.8 14.2 25.8C16.9 25.8 19 27.9 19 31.2"
          fill={secondaryMint}
        />

        <circle cx="25.2" cy="20.6" r="3.2" fill="currentColor" />
        <path
          d="M19.4 31.2C19.4 27.5 21.9 25.2 25.2 25.2C28.5 25.2 31 27.5 31 31.2"
          fill="currentColor"
        />

        {/* Garis pondasi persatuan */}
        <path
          d="M8.5 32.2H31.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
