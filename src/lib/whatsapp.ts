import type { FulfillmentType, OrderPaymentMethod } from '../types/database';

export const WHATSAPP_REGEX = /^62[0-9]{8,13}$/;

/**
 * Menormalisasi berbagai format nomor WhatsApp warga Indonesia menjadi format internasional `628...`.
 */
export function normalizeWhatsAppNumber(rawInput: string): string {
  const cleaned = rawInput.trim().replace(/[\s\-()+.]/g, '');

  if (!cleaned) {
    return '';
  }

  if (cleaned.startsWith('0062')) {
    const rest = cleaned.slice(4);
    return rest.startsWith('08') ? `628${rest.slice(2)}` : `62${rest}`;
  }

  if (cleaned.startsWith('6208')) {
    return `628${cleaned.slice(4)}`;
  }

  if (cleaned.startsWith('08')) {
    return `628${cleaned.slice(2)}`;
  }

  if (cleaned.startsWith('8')) {
    return `628${cleaned.slice(1)}`;
  }

  return cleaned;
}

export function isValidWhatsAppNumber(input: string): boolean {
  const normalized = normalizeWhatsAppNumber(input);
  return WHATSAPP_REGEX.test(normalized);
}

/**
 * Membangun URL `https://wa.me/...` untuk tanya/chat umum ke pemilik UMKM.
 */
export function buildWhatsAppUrl(
  phone: string,
  businessName: string,
  kelurahanName?: string
): string {
  const normalized = normalizeWhatsAppNumber(phone);
  const cleanBusinessName = businessName.trim() || 'usaha ini';
  const resolvedKelurahan = (kelurahanName ?? import.meta.env.VITE_KELURAHAN_NAME ?? '').trim();

  const directoryLabel = resolvedKelurahan
    ? `UMKM Warga ${resolvedKelurahan}`
    : 'UMKM Warga';

  const message = `Halo Bapak/Ibu pemilik ${cleanBusinessName}, saya melihat toko Anda di ${directoryLabel}. Apakah produk/jasa ini sedang tersedia? Terima kasih.`;

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Membangun URL WhatsApp berisi rincian pesanan lengkap (kode pesanan, daftar menu, metode jemput/antar,
 * tarif, metode pembayaran, dan tautan pelacakan) untuk dikirim ke pemilik UMKM.
 */
export function buildOrderWhatsAppUrl(params: {
  phone: string;
  businessName: string;
  orderCode: string;
  customerName: string;
  items: Array<{ item_name: string; quantity: number; line_total: number }>;
  fulfillmentType: FulfillmentType;
  deliveryRw?: string | null;
  deliveryRt?: string | null;
  deliveryAddress?: string | null;
  courierNote?: string | null;
  deliveryFeeFormatted: string;
  totalFormatted: string;
  paymentMethod: OrderPaymentMethod;
  hasPaymentProof?: boolean;
  customerNote?: string | null;
  trackingUrl: string;
}): string {
  const normalized = normalizeWhatsAppNumber(params.phone);
  const fulfillmentLabel =
    params.fulfillmentType === 'pickup'
      ? 'Ambil Sendiri ke Toko (Gratis)'
      : params.fulfillmentType === 'local_delivery'
        ? `Antar Ojek / Kurir Warga (${params.deliveryFeeFormatted})`
        : 'Kirim Ojek Sendiri / GoSend / Grab (Jemput di Toko)';

  const itemsLines = params.items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.item_name} × ${item.quantity} (Rp ${new Intl.NumberFormat('id-ID').format(item.line_total)})`
    )
    .join('\n');

  const lines: string[] = [
    `Halo *${params.businessName.trim()}*, ada pesanan baru dari *UMKM Warga Meruya Utara*:`,
    '',
    `Kode Pesanan: *${params.orderCode}*`,
    `Pemesan: *${params.customerName.trim()}*`,
    '',
    '*Daftar Pesanan:*',
    itemsLines,
    '',
    `Layanan: *${fulfillmentLabel}*`,
  ];

  if (params.fulfillmentType === 'local_delivery' && params.deliveryAddress) {
    const rtrw =
      params.deliveryRt && params.deliveryRw
        ? `RT ${params.deliveryRt} / RW ${params.deliveryRw}, `
        : params.deliveryRw
          ? `RW ${params.deliveryRw}, `
          : '';
    lines.push(`Alamat Antar: ${rtrw}${params.deliveryAddress}`);
  }

  if (params.courierNote?.trim()) {
    lines.push(`Info Ojek / Patokan: ${params.courierNote.trim()}`);
  }

  lines.push(
    `Pembayaran: *${params.paymentMethod === 'qris' ? 'QRIS Toko' : 'Tunai / COD'}*${
      params.paymentMethod === 'qris' && params.hasPaymentProof ? ' (Bukti bayar terlampir)' : ''
    }`
  );
  lines.push(`*Total Bayar: ${params.totalFormatted}*`);

  if (params.customerNote?.trim()) {
    lines.push(`Catatan: ${params.customerNote.trim()}`);
  }

  lines.push('');
  lines.push(`Lacak pesanan: ${params.trackingUrl}`);
  lines.push('Mohon dikonfirmasi ya, terima kasih!');

  return `https://wa.me/${normalized}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Mesin Distribusi Grup WA RT/RW:
 * Menyusun pesan promo harian / Open PO siap tempel atau langsung kirim ke Grup WA RT, PKK, atau warga.
 */
export function buildMerchantGroupPromoMessage(params: {
  businessName: string;
  rt: string;
  rw: string;
  addressLandmark: string;
  isOpen: boolean;
  isOpenPo?: boolean;
  poSchedule?: string | null;
  poQuota?: number | null;
  poBookedCount?: number;
  hasQris?: boolean;
  supportsLocalDelivery?: boolean;
  storeUrl: string;
  items: Array<{ name: string; price: number; unit_label: string; is_available: boolean }>;
}): string {
  const fmt = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(n)}`;
  const availableItems = params.items.filter((i) => i.is_available).slice(0, 6);
  const headerTag = params.isOpenPo
    ? 'OPEN PO TETANGGA'
    : params.isOpen
      ? 'BUKA HARI INI'
      : 'INFO TOKO WARGA';

  const lines: string[] = [
    `*[${headerTag}] ${params.businessName.trim()}*`,
    `RT ${params.rt} / RW ${params.rw} · Kelurahan Meruya Utara`,
    `Lokasi: ${params.addressLandmark.trim()}`,
  ];

  if (params.isOpenPo) {
    lines.push('');
    if (params.poSchedule?.trim()) {
      lines.push(`Jadwal PO: *${params.poSchedule.trim()}*`);
    }
    if (typeof params.poQuota === 'number' && params.poQuota > 0) {
      const remaining = Math.max(0, params.poQuota - (params.poBookedCount ?? 0));
      lines.push(
        remaining > 0
          ? `Kuota tersisa: *${remaining} dari ${params.poQuota} slot*`
          : `Kuota PO saat ini: *Penuh (${params.poQuota}/${params.poQuota})*`
      );
    }
  }

  if (availableItems.length > 0) {
    lines.push('');
    lines.push('*Menu / Layanan Tersedia (Harga Asli Warung, 0% Komisi):*');
    for (const item of availableItems) {
      lines.push(`• ${item.name} — *${fmt(item.price)}*/${item.unit_label}`);
    }
  }

  const perks: string[] = ['Ambil Sendiri Rp 0'];
  if (params.supportsLocalDelivery !== false) perks.push('Antar Ojek Warga mulai Rp 3.000');
  if (params.hasQris) perks.push('Bisa QRIS Asli / Tunai');

  lines.push('');
  lines.push(`Layanan: ${perks.join(' · ')}`);
  lines.push('Pesan langsung tanpa install aplikasi (0% komisi untuk warga):');
  lines.push(params.storeUrl);

  return lines.join('\n');
}

/**
 * Membuka aplikasi WhatsApp dengan pesan siap pilih tujuan (Grup WA RT / RW / PKK / Status).
 */
export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
