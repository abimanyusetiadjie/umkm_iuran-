import type { RtCashTransaction } from '../types/database';
import { formatPeriodMonth, formatRupiah } from './kasHelpers';
import { getRwAreaHint, KELURAHAN_PROFILE } from './kelurahan';

export interface MonthlyKasPosterInput {
  rw: string;
  rt: string;
  periodMonth: string;
  totalBalance: number;
  periodIncome: number;
  periodExpense: number;
  paidCount: number;
  totalHouseholds: number;
  periodTransactions: RtCashTransaction[];
  qrCanvas: HTMLCanvasElement | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 4 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

/**
 * Merender & mengunduh 1 gambar PNG Laporan Kas Bulanan RT siap kirim ke Grup WhatsApp RT.
 * Resolusi 800×1120 — teks besar, kontras tinggi, ramah dibaca orang tua di layar HP,
 * lengkap dengan QR Code asli menuju halaman transparansi `/kas`.
 */
export function downloadMonthlyKasPosterPng(input: MonthlyKasPosterInput): void {
  const width = 800;
  const height = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pembuatan gambar laporan.');
  }

  const fontStack =
    '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const periodLabel = formatPeriodMonth(input.periodMonth);
  const rwHint = getRwAreaHint(input.rw);
  const percent =
    input.totalHouseholds > 0
      ? Math.round((input.paidCount / input.totalHouseholds) * 100)
      : 0;

  // Kanvas latar lembut
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Kartu utama
  const cardX = 32;
  const cardY = 32;
  const cardW = width - 64;
  const cardH = height - 64;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  // Header Emerald
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.clip();
  ctx.fillStyle = '#059669';
  ctx.fillRect(cardX, cardY, cardW, 178);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#D1FAE5';
  ctx.font = `700 21px ${fontStack}`;
  ctx.fillText('TRANSPARANSI BERMARTABAT · LAPORAN BULANAN', width / 2, cardY + 46);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 40px ${fontStack}`;
  ctx.fillText(`KAS RT ${input.rt} / RW ${input.rw}`, width / 2, cardY + 98);

  ctx.fillStyle = '#ECFDF5';
  ctx.font = `600 22px ${fontStack}`;
  const subHeader = rwHint
    ? `${periodLabel} · ${KELURAHAN_PROFILE.name}`
    : `${periodLabel} · ${KELURAHAN_PROFILE.name}, ${KELURAHAN_PROFILE.district}`;
  ctx.fillText(subHeader, width / 2, cardY + 142);

  // Blok Saldo Kas Utama
  const innerX = cardX + 36;
  const innerW = cardW - 72;
  const saldoY = cardY + 206;
  const saldoH = 136;

  drawRoundedRect(ctx, innerX, saldoY, innerW, saldoH, 24);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText('SALDO KAS RT SAAT INI', width / 2, saldoY + 40);

  ctx.fillStyle = '#0F172A';
  ctx.font = `800 50px ${fontStack}`;
  ctx.fillText(formatRupiah(input.totalBalance), width / 2, saldoY + 96, innerW - 48);

  // 2 Kotak Masuk & Keluar
  const flowY = saldoY + saldoH + 20;
  const flowGap = 20;
  const flowW = (innerW - flowGap) / 2;
  const flowH = 108;

  // Masuk
  drawRoundedRect(ctx, innerX, flowY, flowW, flowH, 20);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#A7F3D0';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#065F46';
  ctx.font = `700 20px ${fontStack}`;
  ctx.fillText('PEMASUKAN BULAN INI', innerX + 24, flowY + 34);
  ctx.fillStyle = '#047857';
  ctx.font = `800 32px ${fontStack}`;
  ctx.fillText(`+${formatRupiah(input.periodIncome)}`, innerX + 24, flowY + 74, flowW - 48);

  // Keluar
  const rightX = innerX + flowW + flowGap;
  drawRoundedRect(ctx, rightX, flowY, flowW, flowH, 20);
  ctx.fillStyle = '#FEF2F2';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#FECACA';
  ctx.stroke();

  ctx.fillStyle = '#991B1B';
  ctx.font = `700 20px ${fontStack}`;
  ctx.fillText('PENGELUARAN BULAN INI', rightX + 24, flowY + 34);
  ctx.fillStyle = '#B91C1C';
  ctx.font = `800 32px ${fontStack}`;
  ctx.fillText(`-${formatRupiah(input.periodExpense)}`, rightX + 24, flowY + 74, flowW - 48);

  // Bar Partisipasi Iuran (Agregat, Tanpa Nama Penunggak!)
  const partY = flowY + flowH + 24;
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText(
    `Partisipasi Iuran ${periodLabel}: ${input.paidCount} dari ${input.totalHouseholds} rumah lunas`,
    innerX,
    partY + 14
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#047857';
  ctx.font = `800 24px ${fontStack}`;
  ctx.fillText(`${percent}%`, innerX + innerW, partY + 14);

  const barY = partY + 36;
  const barH = 18;
  drawRoundedRect(ctx, innerX, barY, innerW, barH, 9);
  ctx.fillStyle = '#E2E8F0';
  ctx.fill();

  if (percent > 0) {
    const fillW = Math.max(20, (innerW * Math.min(100, percent)) / 100);
    drawRoundedRect(ctx, innerX, barY, fillW, barH, 9);
    ctx.fillStyle = '#059669';
    ctx.fill();
  }

  // Ringkasan 3 Pengeluaran Utama Bulan Ini
  const expY = barY + 46;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = `700 20px ${fontStack}`;
  ctx.fillText('RINGKASAN PENGELUARAN BULAN INI (STRUK TERLAMPIR DI WEB)', innerX, expY);

  const allExpenses = input.periodTransactions
    .filter((tx) => tx.type === 'expense')
    .sort((a, b) => b.amount - a.amount);
  const expenses = allExpenses.slice(0, 3);
  const extraExpenseCount = Math.max(0, allExpenses.length - 3);

  const expBoxY = expY + 20;
  const expBoxH = 180;
  drawRoundedRect(ctx, innerX, expBoxY, innerW, expBoxH, 20);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  if (expenses.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = `600 22px ${fontStack}`;
    ctx.fillText(
      `Belum ada pengeluaran operasional pada ${periodLabel}.`,
      width / 2,
      expBoxY + expBoxH / 2
    );
  } else {
    expenses.forEach((tx, index) => {
      const rowY = expBoxY + (extraExpenseCount > 0 ? 34 : 38) + index * 48;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = `600 21px ${fontStack}`;
      const label = truncateText(ctx, `${index + 1}. ${tx.title}`, innerW - 210);
      ctx.fillText(label, innerX + 22, rowY);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#B91C1C';
      ctx.font = `700 21px ${fontStack}`;
      ctx.fillText(`-${formatRupiah(tx.amount)}`, innerX + innerW - 22, rowY, 175);
    });

    if (extraExpenseCount > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748B';
      ctx.font = `600 17px ${fontStack}`;
      ctx.fillText(
        `+${extraExpenseCount} pengeluaran lainnya beserta foto struk tersedia di web`,
        width / 2,
        expBoxY + expBoxH - 18,
        innerW - 40
      );
    }
  }

  // Kartu QR Code Transparansi di Bagian Bawah
  const qrBoxY = expBoxY + expBoxH + 24;
  const qrBoxH = 216;
  drawRoundedRect(ctx, innerX, qrBoxY, innerW, qrBoxH, 24);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#A7F3D0';
  ctx.stroke();

  const qrSize = 172;
  const qrX = innerX + 22;
  const qrY = qrBoxY + (qrBoxH - qrSize) / 2;

  drawRoundedRect(ctx, qrX - 8, qrY - 8, qrSize + 16, qrSize + 16, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  if (input.qrCanvas) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(input.qrCanvas, qrX, qrY, qrSize, qrSize);
    ctx.imageSmoothingEnabled = true;
  }

  const textX = qrX + qrSize + 28;
  const textMaxW = innerX + innerW - textX - 18;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#065F46';
  ctx.font = `800 23px ${fontStack}`;
  ctx.fillText('Cek Foto Struk & Iuran Pribadi', textX, qrBoxY + 58, textMaxW);

  ctx.fillStyle = '#334155';
  ctx.font = `500 19px ${fontStack}`;
  ctx.fillText('Scan QR ini pakai kamera HP untuk:', textX, qrBoxY + 98, textMaxW);
  ctx.fillText('• Lihat seluruh foto struk belanja RT', textX, qrBoxY + 130, textMaxW);
  ctx.fillText('• Cek status iuran rumah sendiri', textX, qrBoxY + 162, textMaxW);

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = `600 18px ${fontStack}`;
  ctx.fillText(
    `${KELURAHAN_PROFILE.appName} · ${KELURAHAN_PROFILE.name}, ${KELURAHAN_PROFILE.district} ${KELURAHAN_PROFILE.postalCode}`,
    width / 2,
    cardY + cardH - 26
  );

  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = `laporan-kas-rt${input.rt}-rw${input.rw}-${input.periodMonth}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
