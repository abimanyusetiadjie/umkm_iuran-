import type { Business, BusinessStatus, OrderRecord } from '../types/database';
import {
  BUSINESS_TYPE_META,
  FULFILLMENT_LABELS,
  inferBusinessType,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
} from './commerce';
import type { BestSellerItemEntry, TopTransactionEntry } from './communityAnalytics';
import { getRwAreaHint, KELURAHAN_PROFILE, MERUYA_UTARA_RW_LIST } from './kelurahan';

const STATUS_ID_LABELS: Record<BusinessStatus, string> = {
  pending: 'Menunggu ACC',
  approved: 'Tayang',
  rejected: 'Ditolak',
};

/**
 * Mengamankan nilai sel CSV sesuai RFC 4180 sekaligus mencegah CSV/Excel Formula Injection
 * apabila input warga diawali karakter `=`, `+`, `-`, `@`, tab, atau carriage return.
 */
function escapeCsvCell(rawValue: string | number | null | undefined): string {
  if (rawValue === null || rawValue === undefined) {
    return '""';
  }

  let text = String(rawValue).replace(/\r\n|\r|\n/g, ' ').trim();

  if (/^[=+\-@\t]/.test(text)) {
    text = `'${text}`;
  }

  const escaped = text.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Memformat nomor WhatsApp `628...` dengan spasi pemisah agar tidak otomatis diubah
 * menjadi notasi ilmiah (6.28E+12) saat dibuka di Microsoft Excel.
 */
function formatPhoneForSpreadsheet(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('62') && digits.length > 5) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 5)}-${digits.slice(5, 9)}-${digits.slice(9)}`.replace(
      /-$/,
      ''
    );
  }
  return phone;
}

function formatDateForCsv(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

function triggerCsvDownload(csvContent: string, filename: string): void {
  // Tambahkan UTF-8 BOM (\uFEFF) agar Microsoft Excel Indonesia langsung membaca karakter UTF-8 rapi.
  const blob = new Blob([`\uFEFF${csvContent}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getTodayStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * Mengunduh rekap daftar UMKM lengkap dalam format CSV siap buka di Microsoft Excel & Google Sheets.
 */
export function exportBusinessesToCsv(businesses: Business[], scopeLabel = 'semua'): void {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const headers = [
    'No',
    'Nama Usaha',
    'Jenis Usaha',
    'Nama Pemilik',
    'Kategori',
    'RW',
    'RT',
    'Kawasan RW',
    'Patokan Alamat',
    'Nomor WhatsApp',
    'Kisaran Harga',
    'Jam Buka',
    'Status Moderasi',
    'Total Klik WA',
    'Tanggal Daftar',
    'Tautan Katalog Publik',
  ];

  const rows = businesses.map((item, index) => [
    index + 1,
    item.name,
    BUSINESS_TYPE_META[inferBusinessType(item)].label,
    item.owner_name,
    item.categories?.name ?? 'Lainnya',
    `RW ${item.rw}`,
    `RT ${item.rt}`,
    getRwAreaHint(item.rw) ?? KELURAHAN_PROFILE.name,
    item.address_landmark,
    formatPhoneForSpreadsheet(item.whatsapp_number),
    item.price_range ?? '-',
    item.open_hours ?? '-',
    STATUS_ID_LABELS[item.status],
    item.wa_clicks,
    formatDateForCsv(item.created_at),
    item.status === 'approved' && origin ? `${origin}/usaha/${item.slug}` : '-',
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  const cleanScope = scopeLabel.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  triggerCsvDownload(
    lines.join('\r\n'),
    `rekap-umkm-meruya-utara-${cleanScope}-${getTodayStamp()}.csv`
  );
}

export interface RwSummaryRow {
  rwCode: string;
  label: string;
  areaHint: string;
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  waClicks: number;
}

/**
 * Menghitung rekap jumlah UMKM dan klik WhatsApp untuk setiap RW (RW 01–11).
 */
export function buildRwSummary(businesses: Business[]): RwSummaryRow[] {
  const summaryMap = new Map<string, RwSummaryRow>();

  for (const rw of MERUYA_UTARA_RW_LIST) {
    summaryMap.set(rw.code, {
      rwCode: rw.code,
      label: rw.label,
      areaHint: rw.areaHint,
      total: 0,
      approved: 0,
      pending: 0,
      rejected: 0,
      waClicks: 0,
    });
  }

  for (const business of businesses) {
    let row = summaryMap.get(business.rw);
    if (!row) {
      row = {
        rwCode: business.rw,
        label: `RW ${business.rw}`,
        areaHint: KELURAHAN_PROFILE.name,
        total: 0,
        approved: 0,
        pending: 0,
        rejected: 0,
        waClicks: 0,
      };
      summaryMap.set(business.rw, row);
    }

    row.total += 1;
    row.waClicks += business.wa_clicks;
    if (business.status === 'approved') row.approved += 1;
    else if (business.status === 'pending') row.pending += 1;
    else if (business.status === 'rejected') row.rejected += 1;
  }

  return Array.from(summaryMap.values());
}

/**
 * Mengunduh rekap agregat per RW (RW 01–11) untuk laporan kelurahan dan Ketua RW.
 */
export function exportRwSummaryToCsv(businesses: Business[]): void {
  const summary = buildRwSummary(businesses);

  const headers = [
    'RW',
    'Kawasan Utama',
    'Total Pendaftar',
    'UMKM Tayang',
    'Menunggu ACC',
    'Ditolak',
    'Total Klik WA',
  ];

  const rows = summary.map((row) => [
    row.label,
    row.areaHint,
    row.total,
    row.approved,
    row.pending,
    row.rejected,
    row.waClicks,
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  triggerCsvDownload(
    lines.join('\r\n'),
    `rekap-per-rw-meruya-utara-${getTodayStamp()}.csv`
  );
}

/**
 * Mengunduh rekap seluruh pesanan UMKM warga (beserta metode jemput/antar, tarif ongkir, & omzet) ke CSV.
 */
export function exportOrdersToCsv(orders: OrderRecord[], businessNameMap: Map<string, string>): void {
  const headers = [
    'Kode Pesanan',
    'Tanggal',
    'Nama UMKM',
    'Nama Pembeli',
    'No. WA Pembeli',
    'Layanan Jemput/Antar',
    'Zona Tarif',
    'Subtotal (Rp)',
    'Ongkir (Rp)',
    'Total Bayar (Rp)',
    'Metode Bayar',
    'Status Pesanan',
    'Daftar Item',
  ];

  const rows = orders.map((order) => [
    order.order_code,
    formatDateForCsv(order.created_at),
    order.business?.name ?? businessNameMap.get(order.business_id) ?? '-',
    order.customer_name,
    formatPhoneForSpreadsheet(order.customer_whatsapp),
    FULFILLMENT_LABELS[order.fulfillment_type].shortLabel,
    order.delivery_zone_name ?? '-',
    order.subtotal,
    order.delivery_fee,
    order.total_amount,
    PAYMENT_METHOD_LABELS[order.payment_method],
    ORDER_STATUS_META[order.status].label,
    order.items.map((it) => `${it.item_name} x${it.quantity}`).join('; '),
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  triggerCsvDownload(
    lines.join('\r\n'),
    `rekap-pesanan-umkm-meruya-utara-${getTodayStamp()}.csv`
  );
}

/**
 * Mengunduh Laporan Transaksi dengan Nominal Terbesar dari Community Dashboard ke CSV.
 */
export function exportTopTransactionsToCsv(entries: TopTransactionEntry[]): void {
  const headers = [
    'Peringkat',
    'Kode Pesanan',
    'Tanggal',
    'Nama UMKM',
    'Jenis Usaha',
    'RW UMKM',
    'Nama Pembeli',
    'Jumlah Item',
    'Nominal Total (Rp)',
    'Metode Bayar',
    'Status Pesanan',
    'Rincian Item',
  ];

  const rows = entries.map((e) => [
    e.rank,
    e.order.order_code,
    formatDateForCsv(e.order.created_at),
    e.businessName,
    BUSINESS_TYPE_META[e.businessType].label,
    `RW ${e.businessRw}`,
    e.order.customer_name,
    e.itemCount,
    e.order.total_amount,
    PAYMENT_METHOD_LABELS[e.order.payment_method],
    ORDER_STATUS_META[e.order.status].label,
    e.order.items.map((it) => `${it.item_name} x${it.quantity}`).join('; '),
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  triggerCsvDownload(
    lines.join('\r\n'),
    `laporan-transaksi-terbesar-meruya-utara-${getTodayStamp()}.csv`
  );
}

/**
 * Mengunduh Laporan Item / Produk & Jasa Terlaris (Best Seller) ke CSV.
 */
export function exportBestSellersToCsv(entries: BestSellerItemEntry[]): void {
  const headers = [
    'Peringkat',
    'Nama Produk / Jasa',
    'Nama UMKM',
    'Jenis Usaha',
    'RW UMKM',
    'Total Terjual (Qty)',
    'Jumlah Transaksi',
    'Total Omzet Item (Rp)',
  ];

  const rows = entries.map((e) => [
    e.rank,
    e.itemName,
    e.businessName,
    BUSINESS_TYPE_META[e.businessType].label,
    `RW ${e.businessRw}`,
    e.totalQtySold,
    e.orderCount,
    e.totalRevenue,
  ]);

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  triggerCsvDownload(
    lines.join('\r\n'),
    `laporan-best-seller-meruya-utara-${getTodayStamp()}.csv`
  );
}
