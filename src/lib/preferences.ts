import { KELURAHAN_PROFILE, RW_OPTIONS } from './kelurahan';

const SAVED_RTRW_STORAGE_KEY = 'lw_meruya_saved_rtrw_v1';

export interface SavedRtRw {
  rw: string;
  rt: string;
}

/**
 * Membaca RT/RW favorit yang terakhir dipilih warga dari localStorage secara aman.
 */
export function getSavedRtRw(): SavedRtRw | null {
  try {
    const raw = window.localStorage.getItem(SAVED_RTRW_STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('rw' in parsed) ||
      !('rt' in parsed)
    ) {
      return null;
    }

    const candidate = parsed as { rw: unknown; rt: unknown };
    if (
      typeof candidate.rw === 'string' &&
      typeof candidate.rt === 'string' &&
      RW_OPTIONS.includes(candidate.rw) &&
      /^\d{2}$/.test(candidate.rt)
    ) {
      return { rw: candidate.rw, rt: candidate.rt };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Menyimpan RT/RW pilihan warga ke localStorage agar bulan depan tidak perlu memilih ulang.
 */
export function saveRtRw(rw: string, rt: string): void {
  try {
    if (!RW_OPTIONS.includes(rw) || !/^\d{2}$/.test(rt)) return;
    window.localStorage.setItem(SAVED_RTRW_STORAGE_KEY, JSON.stringify({ rw, rt }));
  } catch {
    // Abaikan jika browser dalam mode privat yang memblokir storage.
  }
}

/**
 * Sapaan waktu hangat otomatis berdasarkan jam lokal HP warga.
 */
export function getTimeBasedGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'Selamat Pagi, Warga!';
  if (hour >= 11 && hour < 15) return 'Selamat Siang, Warga!';
  if (hour >= 15 && hour < 18) return 'Selamat Sore, Warga!';
  return 'Selamat Malam, Warga!';
}

export interface DuesReceiptParams {
  houseNumber: string;
  residentLabel: string;
  rt: string;
  rw: string;
  periodLabel: string;
  periodCode: string;
  amountFormatted: string;
  paidDateFormatted: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Menghasilkan & mengunduh Kuitansi Digital Lunas Iuran RT berformat PNG (bergaya resi bank resmi).
 * 100% client-side menggunakan Canvas 2D tanpa dependensi tambahan.
 */
export function downloadDuesReceiptPng(params: DuesReceiptParams): boolean {
  const canvas = document.createElement('canvas');
  const width = 720;
  const height = 860;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const fontStack = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  // Latar belakang lembut
  ctx.fillStyle = '#ECFDF5';
  ctx.fillRect(0, 0, width, height);

  // Kartu kuitansi utama
  const cardX = 36;
  const cardY = 36;
  const cardW = width - 72;
  const cardH = height - 72;

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fill();
  ctx.strokeStyle = '#D1FAE5';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Header hijau emerald
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, 172, 32);
  ctx.clip();
  const headerGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + 172);
  headerGrad.addColorStop(0, '#059669');
  headerGrad.addColorStop(1, '#047857');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX, cardY, cardW, 172);
  ctx.restore();

  // Tutup sudut bawah header agar rata
  ctx.fillStyle = '#047857';
  ctx.fillRect(cardX, cardY + 144, cardW, 28);

  // Teks header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FCD34D';
  ctx.font = `700 18px ${fontStack}`;
  ctx.fillText(KELURAHAN_PROFILE.name.toUpperCase(), width / 2, cardY + 54);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 30px ${fontStack}`;
  ctx.fillText('BUKTI PEMBAYARAN IURAN', width / 2, cardY + 98);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = `600 20px ${fontStack}`;
  ctx.fillText(
    `RT ${params.rt} / RW ${params.rw} · ${KELURAHAN_PROFILE.district}`,
    width / 2,
    cardY + 136
  );

  // Lingkaran centang hijau Lunas
  const badgeCenterY = cardY + 242;
  ctx.beginPath();
  ctx.arc(width / 2, badgeCenterY, 40, 0, Math.PI * 2);
  ctx.fillStyle = '#DCFCE7';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(width / 2, badgeCenterY, 28, 0, Math.PI * 2);
  ctx.fillStyle = '#059669';
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 12, badgeCenterY + 1);
  ctx.lineTo(width / 2 - 3, badgeCenterY + 10);
  ctx.lineTo(width / 2 + 13, badgeCenterY - 9);
  ctx.stroke();

  // Label LUNAS & Nominal
  ctx.fillStyle = '#047857';
  ctx.font = `800 24px ${fontStack}`;
  ctx.fillText('STATUS: LUNAS TERCATAT', width / 2, badgeCenterY + 72);

  ctx.fillStyle = '#0F172A';
  ctx.font = `800 44px ${fontStack}`;
  ctx.fillText(params.amountFormatted, width / 2, badgeCenterY + 124);

  // Garis putus-putus ala struk
  const sepY = badgeCenterY + 158;
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 36, sepY);
  ctx.lineTo(cardX + cardW - 36, sepY);
  ctx.stroke();
  ctx.restore();

  // Tabel rincian
  const rows: Array<[string, string]> = [
    ['Nomor Rumah', params.houseNumber],
    ['Nama Warga', params.residentLabel],
    ['Wilayah', `RT ${params.rt} / RW ${params.rw}`],
    ['Periode Iuran', params.periodLabel],
    ['Tanggal Tercatat', params.paidDateFormatted],
  ];

  let rowY = sepY + 52;
  for (const [label, value] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = `600 20px ${fontStack}`;
    ctx.fillText(label, cardX + 40, rowY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 21px ${fontStack}`;
    const safeValue = value.length > 28 ? `${value.slice(0, 27)}…` : value;
    ctx.fillText(safeValue, cardX + cardW - 40, rowY);

    rowY += 52;
  }

  // Kotak catatan resmi bawah
  const noteY = cardY + cardH - 110;
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, cardX + 32, noteY, cardW - 64, 76, 16);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = `600 16px ${fontStack}`;
  ctx.fillText(
    'Dicatat resmi melalui Portal Layanan Warga Meruya Utara',
    width / 2,
    noteY + 32
  );
  ctx.fillStyle = '#059669';
  ctx.font = `700 15px ${fontStack}`;
  ctx.fillText('Transparansi Bermartabat · Bukti Digital Sah', width / 2, noteY + 56);

  const safeHouse = params.houseNumber.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `bukti-lunas-rt${params.rt}-rw${params.rw}-${safeHouse}-${params.periodCode}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return true;
}
