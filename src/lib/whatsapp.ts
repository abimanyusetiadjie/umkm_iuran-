export const WHATSAPP_REGEX = /^62[0-9]{8,13}$/;

/**
 * Menormalisasi berbagai format nomor WhatsApp warga Indonesia menjadi format internasional `628...`.
 * Contoh:
 * - `0812-3456-7890` -> `6281234567890`
 * - `812 3456 7890` -> `6281234567890`
 * - `+62 812-3456-7890` -> `6281234567890`
 * - `+62 0812-3456-7890` -> `6281234567890`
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

/**
 * Memvalidasi apakah nomor WhatsApp (setelah dinormalisasi) sesuai constraint database `/^62[0-9]{8,13}$/`.
 */
export function isValidWhatsAppNumber(input: string): boolean {
  const normalized = normalizeWhatsAppNumber(input);
  return WHATSAPP_REGEX.test(normalized);
}

/**
 * Membangun URL `https://wa.me/...` lengkap dengan pesan pembuka Bahasa Indonesia yang sopan.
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

  const message = `Halo Bapak/Ibu pemilik ${cleanBusinessName}, saya melihat usaha Anda di direktori ${directoryLabel}. Apakah produk/jasa ini sedang tersedia? Terima kasih.`;

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Membangun tautan WhatsApp pengingat iuran RT secara pribadi (japri), sopan, dan empatik
 * untuk digunakan Bendahara RT dari Panel Admin.
 */
export function buildPoliteDuesReminderUrl(params: {
  phone: string;
  residentLabel: string;
  houseNumber: string;
  rt: string;
  rw: string;
  periodLabel: string;
  amountFormatted: string;
  kelurahanName?: string;
}): string {
  const normalized = normalizeWhatsAppNumber(params.phone);
  const kelurahan = (
    params.kelurahanName ??
    import.meta.env.VITE_KELURAHAN_NAME ??
    'Kelurahan Meruya Utara'
  ).trim();

  const message =
    `Assalamu'alaikum / Selamat pagi Bapak/Ibu ${params.residentLabel.trim()} (${params.houseNumber.trim()}).\n\n` +
    `Izin mengingatkan dengan hormat terkait iuran kebersihan, keamanan & kas RT ${params.rt} / RW ${params.rw} (${kelurahan}) periode ${params.periodLabel} sebesar ${params.amountFormatted}.\n\n` +
    'Apabila Bapak/Ibu sudah melakukan pembayaran atau sedang ada kendala, mohon berkenan mengabari kami. Terima kasih banyak atas kerja sama dan pengertiannya.';

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Membangun tautan WhatsApp untuk warga yang ingin mengonfirmasi pembayaran iuran
 * (misalnya mengirimkan bukti transfer / QRIS) langsung ke Bendahara RT.
 */
export function buildPaymentConfirmationUrl(params: {
  treasurerPhone: string;
  treasurerName: string;
  houseNumber: string;
  residentLabel: string;
  rt: string;
  rw: string;
  periodLabel: string;
  amountFormatted: string;
}): string {
  const normalized = normalizeWhatsAppNumber(params.treasurerPhone);
  const message =
    `Assalamu'alaikum / Selamat pagi ${params.treasurerName.trim()}.\n\n` +
    `Saya dari rumah *${params.houseNumber.trim()} (${params.residentLabel.trim()})*, RT ${params.rt} / RW ${params.rw}, ingin mengonfirmasi pembayaran iuran bulan *${params.periodLabel}* sebesar *${params.amountFormatted}*.\n\n` +
    'Berikut saya lampirkan bukti pembayarannya. Mohon berkenan dicatat sebagai lunas. Terima kasih.';

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Membangun tautan WhatsApp bagi warga senior yang lupa 4 digit Kode Rumah
 * agar dapat menanyakannya langsung kepada Bendahara RT secara sopan.
 */
export function buildForgotAccessCodeUrl(params: {
  treasurerPhone: string;
  treasurerName: string;
  rt: string;
  rw: string;
  houseNumberHint?: string;
}): string {
  const normalized = normalizeWhatsAppNumber(params.treasurerPhone);
  const houseText = params.houseNumberHint?.trim()
    ? ` (rumah ${params.houseNumberHint.trim()})`
    : '';
  const message =
    `Assalamu'alaikum / Selamat pagi ${params.treasurerName.trim()}.\n\n` +
    `Saya warga RT ${params.rt} / RW ${params.rw}${houseText} ingin menanyakan kembali Kode Rumah 4 angka saya untuk mengecek status iuran di Layanan Warga.\n\n` +
    'Terima kasih banyak atas bantuannya.';

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
