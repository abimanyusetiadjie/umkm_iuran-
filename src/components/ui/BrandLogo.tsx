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
 * Logo resmi Pasar & Jasa Warga Kelurahan Meruya Utara:
 * Memadukan atap gerai UMKM warga dengan siluet pin lokasi hyperlocal.
 */
export function BrandLogo({
  size = 'md',
  variant = 'filled',
  className = '',
}: BrandLogoProps) {
  const isLight = variant === 'light';

  return (
    <span
      className={[
        'inline-flex shrink-0 items-center justify-center rounded-xl shadow-xs',
        isLight ? 'bg-white text-brand-600' : 'bg-brand-600 text-white',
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
        className="h-[72%] w-[72%]"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Atap kanopi gerai UMKM */}
        <path
          d="M7 15.5L10.2 8.5H29.8L33 15.5"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M6.5 16C6.5 18.4 8.4 20.2 10.8 20.2C13.2 20.2 15.1 18.4 15.1 16C15.1 18.4 17.3 20.2 20 20.2C22.7 20.2 24.9 18.4 24.9 16C24.9 18.4 26.8 20.2 29.2 20.2C31.6 20.2 33.5 18.4 33.5 16"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Badan gerai */}
        <path
          d="M10 20.5V31.5H30V20.5"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Pin lokasi hyperlocal di tengah gerai */}
        <path
          d="M20 31.2C20 31.2 24.2 27.6 24.2 24.8C24.2 22.5 22.3 20.8 20 20.8C17.7 20.8 15.8 22.5 15.8 24.8C15.8 27.6 20 31.2 20 31.2Z"
          fill="currentColor"
        />
        <circle
          cx="20"
          cy="24.7"
          r="1.6"
          fill={isLight ? '#FFFFFF' : '#059669'}
        />
      </svg>
    </span>
  );
}
