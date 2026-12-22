import type {
  BusinessType,
  DeliveryTariff,
  FulfillmentType,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderStatus,
} from '../types/database';

const SERVICE_CATEGORY_SLUGS = new Set(['jasa-servis', 'jahit-fashion', 'kesehatan-les']);

export const BUSINESS_TYPE_META: Record<
  BusinessType,
  { label: string; fullLabel: string; badgeClass: string }
> = {
  product: {
    label: 'Produk',
    fullLabel: 'Produk (Makanan / Barang)',
    badgeClass: 'bg-brand-50 text-brand-700',
  },
  service: {
    label: 'Jasa',
    fullLabel: 'Jasa (Servis / Layanan)',
    badgeClass: 'bg-indigo-50 text-indigo-700',
  },
};

export function inferBusinessTypeByCategorySlug(slug?: string | null): BusinessType {
  if (slug && SERVICE_CATEGORY_SLUGS.has(slug.toLowerCase())) {
    return 'service';
  }
  return 'product';
}

export function inferBusinessType(business: {
  business_type?: BusinessType | null;
  categories?: { slug?: string | null; name?: string | null } | null;
}): BusinessType {
  if (business.business_type === 'product' || business.business_type === 'service') {
    return business.business_type;
  }
  if (business.categories?.slug) {
    return inferBusinessTypeByCategorySlug(business.categories.slug);
  }
  const catName = (business.categories?.name ?? '').toLowerCase();
  if (
    catName.includes('jasa') ||
    catName.includes('servis') ||
    catName.includes('jahit') ||
    catName.includes('les') ||
    catName.includes('bimbel')
  ) {
    return 'service';
  }
  return 'product';
}

export function formatRupiah(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  return amount < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function formatDateTimeShort(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export const DEFAULT_DELIVERY_TARIFFS: DeliveryTariff[] = [
  {
    id: 'default-same-rw',
    zone_code: 'same_rw',
    zone_name: 'Zona 1 · Satu RW (Tetangga Dekat)',
    description: 'Lokasi pembeli berada di RW yang sama dengan toko/warung.',
    min_rw_diff: 0,
    max_rw_diff: 0,
    fee: 3000,
    estimated_minutes: 15,
    is_active: true,
  },
  {
    id: 'default-nearby-rw',
    zone_code: 'nearby_rw',
    zone_name: 'Zona 2 · RW Tetangga (Jarak Sedang)',
    description: 'Antar lintas 1 sampai 3 RW di Kelurahan Meruya Utara.',
    min_rw_diff: 1,
    max_rw_diff: 3,
    fee: 5000,
    estimated_minutes: 25,
    is_active: true,
  },
  {
    id: 'default-far-rw',
    zone_code: 'far_rw',
    zone_name: 'Zona 3 · Lintas Wilayah Meruya Utara',
    description: 'Antar lintas 4 RW atau lebih di Kelurahan Meruya Utara.',
    min_rw_diff: 4,
    max_rw_diff: 20,
    fee: 8000,
    estimated_minutes: 35,
    is_active: true,
  },
];

/**
 * Menghitung tarif antar ojek/kurir warga secara otomatis berdasarkan selisih zona RW Meruya Utara.
 */
export function calculateDeliveryTariff(
  storeRw: string,
  targetRw: string | null,
  tariffs: DeliveryTariff[] = DEFAULT_DELIVERY_TARIFFS
): DeliveryTariff {
  const activeTariffs = tariffs.filter((t) => t.is_active);
  const source = activeTariffs.length > 0 ? activeTariffs : DEFAULT_DELIVERY_TARIFFS;

  const storeNum = Number.parseInt(storeRw.replace(/\D/g, ''), 10) || 1;
  const targetNum = targetRw ? Number.parseInt(targetRw.replace(/\D/g, ''), 10) || storeNum : storeNum;
  const diff = Math.abs(storeNum - targetNum);

  const matched = source.find((t) => diff >= t.min_rw_diff && diff <= t.max_rw_diff);
  return matched ?? source[source.length - 1] ?? DEFAULT_DELIVERY_TARIFFS[1];
}

export const FULFILLMENT_LABELS: Record<
  FulfillmentType,
  { title: string; shortLabel: string; description: string }
> = {
  pickup: {
    title: 'Ambil Sendiri ke Toko',
    shortLabel: 'Ambil di Toko',
    description: 'Datang langsung ke warung/toko saat pesanan siap (Gratis Ongkir).',
  },
  local_delivery: {
    title: 'Antar Ojek / Kurir Warga',
    shortLabel: 'Antar Ojek Warga',
    description: 'Diantar langsung ke rumah dengan tarif zona RW Meruya Utara yang jelas.',
  },
  customer_courier: {
    title: 'Kirim Ojek Sendiri (GoSend / Grab / Ojek)',
    shortLabel: 'Kirim Ojek Sendiri',
    description: 'Anda memesan ojek/kurir untuk menjemput pesanan di alamat toko.',
  },
};

export const PAYMENT_METHOD_LABELS: Record<OrderPaymentMethod, string> = {
  cash: 'Tunai / Bayar di Tempat (COD)',
  qris: 'QRIS Pembayaran Toko',
};

export const PAYMENT_STATUS_META: Record<
  OrderPaymentStatus,
  { label: string; badgeClass: string }
> = {
  unpaid: {
    label: 'Bayar Tunai (COD)',
    badgeClass: 'bg-slate-100 text-slate-700',
  },
  pending_verification: {
    label: 'Menunggu Cek Bukti QRIS',
    badgeClass: 'bg-amber-100 text-amber-900',
  },
  paid: {
    label: 'Lunas Terkonfirmasi',
    badgeClass: 'bg-emerald-100 text-emerald-800',
  },
};

export function getPaymentStatusLabel(
  status: OrderPaymentStatus,
  method: OrderPaymentMethod
): string {
  if (status === 'unpaid') {
    return method === 'qris' ? 'Menunggu Bayar QRIS' : 'Bayar Tunai (COD)';
  }
  return PAYMENT_STATUS_META[status].label;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; customerDesc: string; stepIndex: number; badgeClass: string }
> = {
  pending: {
    label: 'Menunggu Konfirmasi',
    customerDesc: 'Pesanan sudah masuk. Menunggu pemilik toko menerima pesanan Anda.',
    stepIndex: 0,
    badgeClass: 'bg-amber-100 text-amber-900',
  },
  confirmed: {
    label: 'Diterima Toko',
    customerDesc: 'Pemilik toko sudah menerima pesanan dan segera memprosesnya.',
    stepIndex: 1,
    badgeClass: 'bg-blue-100 text-blue-800',
  },
  preparing: {
    label: 'Sedang Disiapkan',
    customerDesc: 'Pesanan Anda sedang dimasak / dikerjakan oleh pemilik UMKM.',
    stepIndex: 1,
    badgeClass: 'bg-blue-100 text-blue-800',
  },
  ready_or_delivering: {
    label: 'Siap Diambil / Dalam Pengantaran',
    customerDesc: 'Pesanan sudah siap di toko atau sedang dalam perjalanan menuju rumah Anda.',
    stepIndex: 2,
    badgeClass: 'bg-emerald-100 text-emerald-800',
  },
  completed: {
    label: 'Pesanan Selesai',
    customerDesc: 'Terima kasih telah mendukung UMKM tetangga di Meruya Utara!',
    stepIndex: 3,
    badgeClass: 'bg-emerald-600 text-white',
  },
  cancelled: {
    label: 'Dibatalkan',
    customerDesc: 'Pesanan ini telah dibatalkan.',
    stepIndex: -1,
    badgeClass: 'bg-red-100 text-red-800',
  },
};

// Penyimpanan riwayat kode pesanan milik warga di HP sendiri (tanpa perlu login!)
const SAVED_ORDERS_KEY = 'umkm_meruya_saved_orders_v1';

export interface SavedOrderSummary {
  order_code: string;
  business_name: string;
  total_amount: number;
  fulfillment_type: FulfillmentType;
  created_at: string;
}

export function getSavedOrderHistory(): SavedOrderSummary[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ORDERS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 20) as SavedOrderSummary[];
  } catch {
    return [];
  }
}

export function saveOrderToHistory(entry: SavedOrderSummary): void {
  try {
    const current = getSavedOrderHistory().filter((item) => item.order_code !== entry.order_code);
    const next = [entry, ...current].slice(0, 20);
    window.localStorage.setItem(SAVED_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // Abaikan jika browser membatasi localStorage
  }
}

// Sesi Kunci Toko pemilik UMKM (/toko): mendukung "Ingat di HP ini" (localStorage) atau sementara (sessionStorage)
const MERCHANT_AUTH_KEY = 'umkm_meruya_merchant_session_v1';

export interface StoredMerchantCredentials {
  whatsapp: string;
  pin: string;
}

function parseMerchantCredentials(raw: string | null): StoredMerchantCredentials | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'whatsapp' in parsed &&
      'pin' in parsed
    ) {
      const candidate = parsed as { whatsapp: unknown; pin: unknown };
      if (typeof candidate.whatsapp === 'string' && typeof candidate.pin === 'string') {
        return { whatsapp: candidate.whatsapp, pin: candidate.pin };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoredMerchantCredentials(): StoredMerchantCredentials | null {
  try {
    const fromSession = parseMerchantCredentials(window.sessionStorage.getItem(MERCHANT_AUTH_KEY));
    if (fromSession) return fromSession;
    return parseMerchantCredentials(window.localStorage.getItem(MERCHANT_AUTH_KEY));
  } catch {
    return null;
  }
}

export function hasSavedMerchantSession(): boolean {
  return getStoredMerchantCredentials() !== null;
}

export function isMerchantSessionPersistent(): boolean {
  try {
    return parseMerchantCredentials(window.localStorage.getItem(MERCHANT_AUTH_KEY)) !== null;
  } catch {
    return false;
  }
}

export function saveMerchantCredentials(
  creds: StoredMerchantCredentials,
  rememberOnDevice = true
): void {
  try {
    const serialized = JSON.stringify(creds);
    if (rememberOnDevice) {
      window.localStorage.setItem(MERCHANT_AUTH_KEY, serialized);
      window.sessionStorage.removeItem(MERCHANT_AUTH_KEY);
    } else {
      window.sessionStorage.setItem(MERCHANT_AUTH_KEY, serialized);
      window.localStorage.removeItem(MERCHANT_AUTH_KEY);
    }
  } catch {
    // Abaikan jika browser membatasi penyimpanan lokal
  }
}

export function clearMerchantCredentials(): void {
  try {
    window.localStorage.removeItem(MERCHANT_AUTH_KEY);
    window.sessionStorage.removeItem(MERCHANT_AUTH_KEY);
  } catch {
    // Abaikan jika dibatasi
  }
}
