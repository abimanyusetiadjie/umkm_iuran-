/**
 * Paket Ikon & Ilustrasi Multi-Warna bergaya Aplikasi Android Native (Grab / Gojek / Shopee).
 * Ringan (pure inline SVG, 0 network request), tajam di layar HiDPI, dan kontras tinggi di Light Mode.
 */

export interface CategoryAppIconProps {
  iconName?: string | null;
  className?: string;
}

export function CategoryAppIcon({ iconName, className = 'h-9 w-9' }: CategoryAppIconProps) {
  const key = (iconName ?? 'all').toLowerCase();

  switch (key) {
    case 'utensils':
      // Kuliner: Mangkuk hangat berisi mi/nasi, sumpit & uap harum
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#FFF1E6" />
          {/* Uap hangat */}
          <path
            d="M18 13C18 11.2 19.5 11.2 19.5 9.5M24 12C24 10.2 25.5 10.2 25.5 8.5M30 13C30 11.2 31.5 11.2 31.5 9.5"
            stroke="#FB923C"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Sumpit */}
          <path d="M27 20L37 12" stroke="#B45309" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M30 22L39 16" stroke="#D97706" strokeWidth="2.4" strokeLinecap="round" />
          {/* Isi makanan */}
          <ellipse cx="24" cy="23" rx="12" ry="4.5" fill="#FDE68A" />
          <circle cx="20" cy="22" r="2.2" fill="#EF4444" />
          <circle cx="26" cy="21.5" r="2.1" fill="#16A34A" />
          {/* Mangkuk oranye-coral */}
          <path d="M11 23H37C36.4 31.5 31.2 36.5 24 36.5C16.8 36.5 11.6 31.5 11 23Z" fill="#EA580C" />
          <path d="M13 25.5H35" stroke="#FDBA74" strokeWidth="2" strokeLinecap="round" />
          <rect x="18" y="36" width="12" height="3" rx="1.5" fill="#C2410C" />
        </svg>
      );

    case 'wrench':
      // Jasa & Servis: Kunci pas biru metalik + roda gigi emas
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#EBF5FF" />
          {/* Roda gigi emas */}
          <circle cx="31" cy="17" r="7" fill="#F59E0B" />
          <circle cx="31" cy="17" r="3" fill="#FFFBEB" />
          {/* Kunci pas biru */}
          <path
            d="M15.5 36.5L26.2 25.8C28.8 26.8 31.9 26.2 34 24.1C35.8 22.3 36.4 19.7 35.8 17.4L31.8 21.4L28.6 18.2L32.6 14.2C30.3 13.6 27.7 14.2 25.9 16C23.8 18.1 23.2 21.2 24.2 23.8L13.5 34.5C12.7 35.3 12.7 36.6 13.5 37.4C14.3 38.2 15.6 38.2 16.4 37.4L15.5 36.5Z"
            fill="#2563EB"
          />
          <circle cx="15.5" cy="34.5" r="1.6" fill="#BFDBFE" />
        </svg>
      );

    case 'shopping-basket':
      // Sembako: Keranjang belanja hijau-tosca berisi bahan pokok
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#E6FBF3" />
          {/* Isi belanjaan */}
          <rect x="16" y="13" width="6.5" height="11" rx="2.5" fill="#F59E0B" />
          <rect x="24" y="15" width="7.5" height="9" rx="2" fill="#EF4444" />
          <circle cx="32.5" cy="20" r="3.5" fill="#22C55E" />
          {/* Gagang keranjang */}
          <path
            d="M17 22L21 12M31 22L27 12"
            stroke="#0F766E"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Badan keranjang */}
          <path d="M10.5 22H37.5L34.8 36.2C34.5 37.5 33.4 38.5 32 38.5H16C14.6 38.5 13.5 37.5 13.2 36.2L10.5 22Z" fill="#0D9488" />
          <rect x="9.5" y="20.5" width="29" height="4" rx="2" fill="#14B8A6" />
          <path d="M18 28V34M24 28V34M30 28V34" stroke="#99F6E4" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'scissors':
      // Jahit & Fashion: Benang & gunting jahit pink-coral
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#FFF0F5" />
          {/* Baju / Pola */}
          <path
            d="M15 15L20 12H28L33 15L36 21L31.5 23L30 20V36H18V20L16.5 23L12 21L15 15Z"
            fill="#F43F5E"
          />
          <path d="M20 12C20.6 14.5 22.1 15.8 24 15.8C25.9 15.8 27.4 14.5 28 12" fill="#FFF0F5" />
          {/* Aksen kancing emas */}
          <circle cx="24" cy="21" r="1.5" fill="#FDE68A" />
          <circle cx="24" cy="26" r="1.5" fill="#FDE68A" />
          <circle cx="24" cy="31" r="1.5" fill="#FDE68A" />
        </svg>
      );

    case 'book-open':
      // Les & Kesehatan: Buku edukasi ungu + bintang prestasi emas
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#F3EEFF" />
          {/* Buku terbuka */}
          <path
            d="M11 17C11 15.3 12.3 14 14 14H22C23.1 14 24 14.9 24 16V35C24 33.9 23.1 33 22 33H14C12.3 33 11 31.7 11 30V17Z"
            fill="#7C3AED"
          />
          <path
            d="M37 17C37 15.3 35.7 14 34 14H26C24.9 14 24 14.9 24 16V35C24 33.9 24.9 33 26 33H34C35.7 33 37 31.7 37 30V17Z"
            fill="#8B5CF6"
          />
          <path d="M15 20H20.5M15 24.5H20.5M27.5 20H33M27.5 24.5H33" stroke="#DDD6FE" strokeWidth="2.2" strokeLinecap="round" />
          {/* Bintang prestasi */}
          <circle cx="34" cy="14" r="5.5" fill="#F59E0B" />
          <path d="M34 10.8L35 13L37.4 13.2L35.6 14.7L36.2 17L34 15.8L31.8 17L32.4 14.7L30.6 13.2L33 13L34 10.8Z" fill="#FFF" />
        </svg>
      );

    case 'store':
      // Lainnya: Tenda warung hangat
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#FEF9E7" />
          <path d="M11 20L14 13H34L37 20H11Z" fill="#F59E0B" />
          <path d="M11 20C11 22.5 13.2 24 15.3 24C17.4 24 19.6 22.5 19.6 20C19.6 22.5 21.8 24 24 24C26.2 24 28.4 22.5 28.4 20C28.4 22.5 30.6 24 32.7 24C34.8 24 37 22.5 37 20" fill="#D97706" />
          <rect x="13.5" y="23" width="21" height="14" rx="2.5" fill="#FDE68A" />
          <rect x="20" y="27" width="8" height="10" rx="2" fill="#B45309" />
        </svg>
      );

    default:
      // Semua: Grid 4 kotak warna-warni khas Superapp Grab
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect width="48" height="48" rx="16" fill="#E6F9EE" />
          <rect x="11" y="11" width="11.5" height="11.5" rx="4" fill="#00B14F" />
          <rect x="25.5" y="11" width="11.5" height="11.5" rx="4" fill="#F59E0B" />
          <rect x="11" y="25.5" width="11.5" height="11.5" rx="4" fill="#2563EB" />
          <rect x="25.5" y="25.5" width="11.5" height="11.5" rx="4" fill="#EA580C" />
        </svg>
      );
  }
}

export type ServiceArtType = 'pickup' | 'local_delivery' | 'customer_courier' | 'qris' | 'cash';

export function ServiceTileArtwork({
  type,
  className = 'h-10 w-10',
}: {
  type: ServiceArtType;
  className?: string;
}) {
  switch (type) {
    case 'pickup':
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <rect width="44" height="44" rx="14" fill="#E6F9EE" />
          <path d="M11 19L13.5 12.5H30.5L33 19H11Z" fill="#00B14F" />
          <rect x="13" y="19" width="18" height="14" rx="2.5" fill="#FFFFFF" stroke="#00B14F" strokeWidth="2" />
          <rect x="18.5" y="24" width="7" height="9" rx="1.5" fill="#F59E0B" />
          <circle cx="31.5" cy="13.5" r="4.5" fill="#F59E0B" />
          <path d="M29.8 13.5L31 14.8L33.4 12.2" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'local_delivery':
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <rect width="44" height="44" rx="14" fill="#FFF4E5" />
          {/* Box pengantaran hijau */}
          <rect x="10" y="15" width="10" height="8.5" rx="2.5" fill="#00B14F" />
          {/* Badan motor ojek */}
          <path d="M12 27.5H27L30.5 20.5H25.5L23.5 24H14.5C12.8 24 12 25.5 12 27.5Z" fill="#F97316" />
          <path d="M26 16H30.5L33 27" stroke="#EA580C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* Roda */}
          <circle cx="15" cy="29.5" r="4" fill="#1E293B" />
          <circle cx="15" cy="29.5" r="1.5" fill="#FFFFFF" />
          <circle cx="31" cy="29.5" r="4" fill="#1E293B" />
          <circle cx="31" cy="29.5" r="1.5" fill="#FFFFFF" />
          {/* Garis cepat */}
          <path d="M7 20H9M6.5 23.5H9" stroke="#FB923C" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'customer_courier':
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <rect width="44" height="44" rx="14" fill="#EEF2FF" />
          {/* Pin lokasi toko */}
          <path
            d="M22 10C17 10 13 13.8 13 18.8C13 24.5 22 33.5 22 33.5C22 33.5 31 24.5 31 18.8C31 13.8 27 10 22 10Z"
            fill="#4F46E5"
          />
          <circle cx="22" cy="18.5" r="4" fill="#FFFFFF" />
          <circle cx="32.5" cy="30.5" r="5" fill="#00B14F" />
          <path d="M30.5 30.5H34.5M32.8 28.8L34.5 30.5L32.8 32.2" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'qris':
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <rect width="44" height="44" rx="14" fill="#EBF5FF" />
          {/* Bingkai scan QRIS */}
          <path d="M11 16V13C11 11.9 11.9 11 13 11H16M28 11H31C32.1 11 33 11.9 33 13V16M33 28V31C33 32.1 32.1 33 31 33H28M16 33H13C11.9 33 11 32.1 11 31V28" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" />
          {/* Pola QR */}
          <rect x="15" y="15" width="5.5" height="5.5" rx="1.2" fill="#1E40AF" />
          <rect x="23.5" y="15" width="5.5" height="5.5" rx="1.2" fill="#1E40AF" />
          <rect x="15" y="23.5" width="5.5" height="5.5" rx="1.2" fill="#1E40AF" />
          <rect x="23.5" y="23.5" width="2.5" height="2.5" rx="0.6" fill="#00B14F" />
          <rect x="26.5" y="26.5" width="2.5" height="2.5" rx="0.6" fill="#00B14F" />
          {/* Garis laser scan */}
          <path d="M12.5 22H31.5" stroke="#00B14F" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'cash':
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <rect width="44" height="44" rx="14" fill="#ECFDF5" />
          <rect x="9" y="14" width="26" height="16" rx="4" fill="#059669" />
          <rect x="12" y="17" width="20" height="10" rx="2" fill="#D1FAE5" />
          <circle cx="22" cy="22" r="3.5" fill="#059669" />
          <circle cx="32.5" cy="28.5" r="5" fill="#F59E0B" />
          <path d="M31 28.5H34" stroke="#FFFBEB" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

export type RoleArtType = 'merchant' | 'register' | 'admin';

export function RoleArtwork({
  role,
  className = 'h-14 w-14',
}: {
  role: RoleArtType;
  className?: string;
}) {
  switch (role) {
    case 'merchant':
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="18" fill="#E6F9EE" />
          <path d="M12 24L15.5 14.5H40.5L44 24H12Z" fill="#00B14F" />
          <path d="M18 14.5L16.5 24M25 14.5L24.5 24M31 14.5L31.5 24M38 14.5L39.5 24" stroke="#6EE7B7" strokeWidth="2" />
          <rect x="14.5" y="24" width="27" height="19" rx="3.5" fill="#FFFFFF" stroke="#009440" strokeWidth="2.2" />
          <rect x="22" y="30" width="12" height="13" rx="2.5" fill="#F59E0B" />
          <circle cx="42" cy="15" r="6.5" fill="#F59E0B" />
          <path d="M39.5 15L41.2 16.8L44.6 13.2" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'register':
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="18" fill="#FFF4E5" />
          <rect x="13" y="13" width="24" height="30" rx="5" fill="#FFFFFF" stroke="#EA580C" strokeWidth="2.2" />
          <path d="M18.5 21H31.5M18.5 27H28.5M18.5 33H25" stroke="#FDBA74" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="39" cy="37" r="9" fill="#00B14F" />
          <path d="M39 33V41M35 37H43" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'admin':
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <rect width="56" height="56" rx="18" fill="#E2E8F0" />
          <path
            d="M28 11L41 16.2V26.5C41 35 35.5 42.1 28 45C20.5 42.1 15 35 15 26.5V16.2L28 11Z"
            fill="#1E293B"
          />
          <path
            d="M28 15.5L37 19.1V26.3C37 32.5 33.1 37.8 28 40C22.9 37.8 19 32.5 19 26.3V19.1L28 15.5Z"
            fill="#334155"
          />
          <path d="M23 27.5L26.5 31L33.5 23.5" stroke="#34D399" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export function OrderEmptyArtwork({ className = 'h-24 w-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
      <circle cx="48" cy="48" r="42" fill="#E6F9EE" />
      <rect x="26" y="28" width="44" height="44" rx="12" fill="#FFFFFF" stroke="#00B14F" strokeWidth="3" />
      <path d="M37 28V24C37 18.5 41.5 14 47 14H49C54.5 14 59 18.5 59 24V28" stroke="#009440" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="40" cy="46" r="2.8" fill="#1E293B" />
      <circle cx="56" cy="46" r="2.8" fill="#1E293B" />
      <path d="M42 54.5C44 57.5 52 57.5 54 54.5" stroke="#00B14F" strokeWidth="3" strokeLinecap="round" />
      <circle cx="71" cy="30" r="9" fill="#F59E0B" />
      <path d="M71 26V34M67 30H75" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}
