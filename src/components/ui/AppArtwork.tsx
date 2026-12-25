/**
 * Paket Ikon 3D Clay / Glossy Studio Lokal (WebP 256×256, ~3–6 KB per ikon).
 * Tersimpan langsung di `/icons-3d/` agar super cepat, 100% jalan offline di PWA,
 * dan memberikan karakter visual premium seragam ala Grab / Shopee / Tokopedia.
 */

const CATEGORY_3D_MAP: Record<string, { src: string; bg: string }> = {
  all: { src: '/icons-3d/all.webp', bg: 'bg-[#EBFBF1]' },
  utensils: { src: '/icons-3d/kuliner.webp', bg: 'bg-[#FFF2E6]' },
  wrench: { src: '/icons-3d/servis.webp', bg: 'bg-[#EAF4FF]' },
  'shopping-basket': { src: '/icons-3d/sembako.webp', bg: 'bg-[#E6FBF3]' },
  scissors: { src: '/icons-3d/jahit.webp', bg: 'bg-[#FFF0F5]' },
  'book-open': { src: '/icons-3d/les.webp', bg: 'bg-[#F3EEFF]' },
  store: { src: '/icons-3d/lainnya.webp', bg: 'bg-[#FEF8E7]' },
};

export interface CategoryAppIconProps {
  iconName?: string | null;
  className?: string;
}

export function CategoryAppIcon({ iconName, className = 'h-12 w-12' }: CategoryAppIconProps) {
  const key = (iconName ?? 'all').toLowerCase();
  const asset = CATEGORY_3D_MAP[key] ?? CATEGORY_3D_MAP.store;

  return (
    <img
      src={asset.src}
      alt=""
      aria-hidden="true"
      width={54}
      height={54}
      loading="eager"
      decoding="async"
      draggable={false}
      className={`object-cover select-none ${asset.bg} ${className}`.trim()}
    />
  );
}

export type ServiceArtType = 'pickup' | 'local_delivery' | 'customer_courier' | 'qris' | 'cash';

const SERVICE_3D_MAP: Record<ServiceArtType, { src: string; bg: string }> = {
  pickup: { src: '/icons-3d/pickup.webp', bg: 'bg-[#EBFBF1]' },
  local_delivery: { src: '/icons-3d/ojek.webp', bg: 'bg-[#EBFBF1]' },
  customer_courier: { src: '/icons-3d/kurir.webp', bg: 'bg-[#EEF2FF]' },
  qris: { src: '/icons-3d/qris.webp', bg: 'bg-[#EAF4FF]' },
  cash: { src: '/icons-3d/cash.webp', bg: 'bg-[#EBFBF1]' },
};

export function ServiceTileArtwork({
  type,
  className = 'h-11 w-11',
}: {
  type: ServiceArtType;
  className?: string;
}) {
  const asset = SERVICE_3D_MAP[type];

  return (
    <img
      src={asset.src}
      alt=""
      aria-hidden="true"
      width={56}
      height={56}
      loading="eager"
      decoding="async"
      draggable={false}
      className={`rounded-2xl object-cover select-none ${asset.bg} ${className}`.trim()}
    />
  );
}

export type RoleArtType = 'merchant' | 'register' | 'admin';

const ROLE_3D_MAP: Record<RoleArtType, { src: string; bg: string }> = {
  merchant: { src: '/icons-3d/merchant.webp', bg: 'bg-[#EBFBF1]' },
  register: { src: '/icons-3d/register.webp', bg: 'bg-[#FFF4E5]' },
  admin: { src: '/icons-3d/admin.webp', bg: 'bg-[#EDF2F7]' },
};

export function RoleArtwork({
  role,
  className = 'h-16 w-16',
}: {
  role: RoleArtType;
  className?: string;
}) {
  const asset = ROLE_3D_MAP[role];

  return (
    <img
      src={asset.src}
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      loading="eager"
      draggable={false}
      className={`rounded-2xl object-cover shadow-xs select-none ${asset.bg} ${className}`.trim()}
    />
  );
}

export function OrderEmptyArtwork({ className = 'h-24 w-24' }: { className?: string }) {
  return (
    <img
      src="/icons-3d/empty-bag.webp"
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      loading="eager"
      draggable={false}
      className={`rounded-3xl bg-[#EBFBF1] object-cover shadow-xs select-none ${className}`.trim()}
    />
  );
}
