/**
 * Komponen Ikon Resmi Google Material Symbols Rounded (Android Material Design 3).
 * Daftar `MaterialIconName` disinkronkan 100% dengan subset font di index.html
 * sehingga ikon selalu tajam, super ringan, dan bebas salah ketik.
 */
export type MaterialIconName =
  | 'add'
  | 'add_business'
  | 'admin_panel_settings'
  | 'arrow_back'
  | 'arrow_upward'
  | 'auto_awesome'
  | 'cancel'
  | 'chat'
  | 'check_circle'
  | 'chevron_right'
  | 'close'
  | 'content_copy'
  | 'delete'
  | 'delivery_dining'
  | 'directions_bike'
  | 'download'
  | 'edit'
  | 'error'
  | 'expand_less'
  | 'expand_more'
  | 'handshake'
  | 'home'
  | 'inventory_2'
  | 'key'
  | 'local_fire_department'
  | 'location_on'
  | 'login'
  | 'logout'
  | 'menu_book'
  | 'open_in_new'
  | 'person'
  | 'power_settings_new'
  | 'qr_code_2'
  | 'qr_code_scanner'
  | 'receipt_long'
  | 'refresh'
  | 'remove'
  | 'restart_alt'
  | 'schedule'
  | 'search'
  | 'search_off'
  | 'send'
  | 'settings'
  | 'share'
  | 'shopping_bag'
  | 'smartphone'
  | 'storefront'
  | 'tune'
  | 'verified'
  | 'visibility'
  | 'visibility_off'
  | 'zoom_in';

export interface MaterialIconProps {
  name: MaterialIconName;
  /** Mode Material 3: true = Filled (tab aktif / aksen utama), false = Outlined */
  filled?: boolean;
  weight?: 400 | 500 | 600 | 700;
  /** Ukuran ikon dalam px (default 22) */
  size?: number;
  className?: string;
}

export function MaterialIcon({
  name,
  filled = false,
  weight = 500,
  size = 22,
  className = '',
}: MaterialIconProps) {
  return (
    <span
      aria-hidden="true"
      className={`material-symbols-rounded shrink-0 ${className}`.trim()}
      style={{
        fontSize: `${size}px`,
        width: `${size}px`,
        height: `${size}px`,
        fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' ${weight}, 'GRAD' 0, 'opsz' 24`,
      }}
    >
      {name}
    </span>
  );
}
