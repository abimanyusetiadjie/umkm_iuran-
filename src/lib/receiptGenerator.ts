import {
  formatDateTimeShort,
  formatRupiah,
  FULFILLMENT_LABELS,
  getPaymentStatusLabel,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
} from './commerce';
import { KELURAHAN_PROFILE } from './kelurahan';
import type { OrderRecord } from '../types/database';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function triggerCanvasDownload(canvas: HTMLCanvasElement, filename: string): void {
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Menghasilkan Struk Digital Pesanan (PNG siap simpan ke galeri / kirim ke WhatsApp)
 * 100% di sisi browser tanpa library tambahan.
 */
export function downloadOrderReceiptPng(order: OrderRecord): void {
  const width = 760;
  const itemRowsHeight = Math.max(1, order.items.length) * 44;
  const extraAddressHeight = order.delivery_address ? 56 : 0;
  const extraNoteHeight = order.customer_note ? 44 : 0;
  const height = 560 + itemRowsHeight + extraAddressHeight + extraNoteHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pembuatan gambar struk.');

  // Latar belakang lembut
  ctx.fillStyle = '#F7F9F8';
  ctx.fillRect(0, 0, width, height);

  // Kartu struk putih utama
  drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header Grab Green
  drawRoundedRect(ctx, 28, 28, width - 56, 134, 28);
  ctx.fillStyle = '#00B14F';
  ctx.fill();
  ctx.fillRect(28, 120, width - 56, 42);

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('STRUK PESANAN UMKM WARGA', width / 2, 82);
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#EBFBF1';
  ctx.fillText(
    `${KELURAHAN_PROFILE.name} · ${KELURAHAN_PROFILE.district}, ${KELURAHAN_PROFILE.city}`,
    width / 2,
    120
  );

  let y = 204;
  const padX = 60;
  const rightX = width - 60;

  // Kode Pesanan & Status
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('KODE PESANAN', padX, y);

  ctx.textAlign = 'right';
  ctx.fillText('STATUS', rightX, y);

  y += 34;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(order.order_code, padX, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = order.status === 'cancelled' ? '#B91C1C' : '#008F40';
  ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(ORDER_STATUS_META[order.status].label, rightX, y - 4);

  // Info Toko & Pemesan
  y += 38;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();

  y += 32;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(order.business?.name ?? 'UMKM Warga Meruya Utara', padX, y);

  y += 28;
  ctx.fillStyle = '#475569';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Pemesan: ${order.customer_name} · ${formatDateTimeShort(order.created_at)}`, padX, y);

  y += 26;
  ctx.fillText(
    `Layanan: ${FULFILLMENT_LABELS[order.fulfillment_type].shortLabel}${
      order.delivery_zone_name ? ` (${order.delivery_zone_name})` : ''
    }`,
    padX,
    y
  );

  if (order.delivery_address) {
    y += 26;
    const addrText = `Tujuan: ${order.delivery_rt ? `RT ${order.delivery_rt}/` : ''}${
      order.delivery_rw ? `RW ${order.delivery_rw}, ` : ''
    }${order.delivery_address}`;
    const addrLines = wrapTextLines(ctx, addrText, rightX - padX).slice(0, 2);
    for (const line of addrLines) {
      ctx.fillText(line, padX, y);
      y += 22;
    }
  }

  // Garis putus-putus item
  y += 18;
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();
  ctx.restore();

  y += 34;
  for (const item of order.items) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
    const label = `${item.item_name} ×${item.quantity}`;
    ctx.fillText(label.length > 38 ? `${label.slice(0, 37)}…` : label, padX, y);

    ctx.textAlign = 'right';
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(formatRupiah(item.line_total), rightX, y);
    y += 40;
  }

  // Garis pemisah total
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();
  ctx.restore();

  y += 34;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Subtotal Produk', padX, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(formatRupiah(order.subtotal), rightX, y);

  y += 30;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.fillText('Tarif Antar / Ojek', padX, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#008F40';
  ctx.fillText(order.delivery_fee > 0 ? formatRupiah(order.delivery_fee) : 'Gratis', rightX, y);

  y += 42;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('TOTAL BAYAR', padX, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#008F40';
  ctx.fillText(formatRupiah(order.total_amount), rightX, y);

  y += 32;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `${PAYMENT_METHOD_LABELS[order.payment_method]} · ${getPaymentStatusLabel(
      order.payment_status,
      order.payment_method
    )}`,
    padX,
    y
  );

  if (order.customer_note) {
    y += 30;
    ctx.fillStyle = '#64748B';
    ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Catatan: ${order.customer_note.slice(0, 68)}`, padX, y);
  }

  // Footer terima kasih
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Terima kasih telah mendukung UMKM tetangga Meruya Utara!', width / 2, height - 52);

  triggerCanvasDownload(canvas, `struk-${order.order_code}.png`);
}

export interface StorePosterInput {
  name: string;
  ownerName: string;
  rt: string;
  rw: string;
  addressLandmark: string;
  openHours: string | null;
  slug: string;
  storeUrl: string;
}

/**
 * Menghasilkan Poster Standee A5 Siap Cetak (PNG) untuk dipajang di gerobak/warung UMKM.
 */
export function downloadStorePosterPng(
  store: StorePosterInput,
  qrCanvas: HTMLCanvasElement
): void {
  const width = 900;
  const height = 1260;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pembuatan poster QR.');

  // Latar belakang Grab Green cerah
  ctx.fillStyle = '#00B14F';
  ctx.fillRect(0, 0, width, height);

  // Header Civic Badge
  ctx.textAlign = 'center';
  ctx.fillStyle = '#EBFBF1';
  ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`UMKM WARGA · ${KELURAHAN_PROFILE.name.toUpperCase()}`, width / 2, 76);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('SCAN UNTUK PESAN ONLINE', width / 2, 134);

  // Kartu Putih Utama
  drawRoundedRect(ctx, 52, 174, width - 104, 960, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Nama Usaha
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 38px "Plus Jakarta Sans", system-ui, sans-serif';
  const titleLines = wrapTextLines(ctx, store.name, width - 180).slice(0, 2);
  let y = 248;
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, y);
    y += 48;
  }

  ctx.fillStyle = '#008F40';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`RT ${store.rt} / RW ${store.rw} · ${store.ownerName}`, width / 2, y + 6);

  // Bingkai QR di tengah
  const qrBoxSize = 480;
  const qrX = (width - qrBoxSize) / 2;
  const qrY = y + 48;

  drawRoundedRect(ctx, qrX - 24, qrY - 24, qrBoxSize + 48, qrBoxSize + 48, 32);
  ctx.fillStyle = '#F7F9F8';
  ctx.fill();
  ctx.strokeStyle = '#00B14F';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.drawImage(qrCanvas, qrX, qrY, qrBoxSize, qrBoxSize);

  // 3 Keunggulan Layanan
  const pillsY = qrY + qrBoxSize + 78;
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Ambil Sendiri (Rp 0)  ·  Ojek Warga  ·  Tunai / QRIS', width / 2, pillsY);

  // Alamat & Jam Buka
  ctx.fillStyle = '#475569';
  ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
  const addrLines = wrapTextLines(ctx, store.addressLandmark, width - 180).slice(0, 2);
  let addrY = pillsY + 46;
  for (const line of addrLines) {
    ctx.fillText(line, width / 2, addrY);
    addrY += 30;
  }
  if (store.openHours) {
    ctx.fillStyle = '#008F40';
    ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Jam Buka: ${store.openHours}`, width / 2, addrY + 12);
  }

  // Footer Link Pendek
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(store.storeUrl.replace(/^https?:\/\//, ''), width / 2, height - 56);

  triggerCanvasDownload(canvas, `poster-warung-${store.slug}.png`);
}
