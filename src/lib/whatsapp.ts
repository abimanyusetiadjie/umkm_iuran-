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
