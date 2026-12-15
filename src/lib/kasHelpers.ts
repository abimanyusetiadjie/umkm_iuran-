import type {
  CashTransactionCategory,
  RtCashTransaction,
  RtDuesPayment,
  RtHousehold,
} from '../types/database';

export const CASH_CATEGORY_LABELS: Record<CashTransactionCategory, string> = {
  iuran_warga: 'Iuran Warga',
  donasi_sumbangan: 'Donasi / Sumbangan',
  kebersihan_sampah: 'Kebersihan & Sampah',
  keamanan_ronda: 'Keamanan & Ronda',
  operasional_rt: 'Operasional RT',
  sosial_kegiatan: 'Sosial & Kerja Bakti',
  perbaikan_fasilitas: 'Perbaikan Fasilitas',
  lainnya: 'Lainnya',
};

export const EXPENSE_CATEGORIES: CashTransactionCategory[] = [
  'kebersihan_sampah',
  'keamanan_ronda',
  'operasional_rt',
  'perbaikan_fasilitas',
  'sosial_kegiatan',
  'lainnya',
];

export const INCOME_CATEGORIES: CashTransactionCategory[] = [
  'iuran_warga',
  'donasi_sumbangan',
  'lainnya',
];

export function formatRupiah(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  return amount < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function getCurrentPeriodMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export function parsePeriodMonth(periodMonth: string): { year: number; month: number } {
  const match = periodMonth.match(/^(\d{4})-(\d{2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month >= 1 && month <= 12) {
      return { year, month };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function buildPeriodMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatPeriodMonth(periodMonth: string): string {
  const match = periodMonth.match(/^(\d{4})-(\d{2})$/);
  if (!match) return periodMonth;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const monthName = INDONESIAN_MONTHS[monthIdx];
  return monthName ? `${monthName} ${year}` : periodMonth;
}

export function formatPeriodMonthShort(periodMonth: string): string {
  const match = periodMonth.match(/^(\d{4})-(\d{2})$/);
  if (!match) return periodMonth;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const monthName = INDONESIAN_MONTHS_SHORT[monthIdx];
  return monthName ? `${monthName} ${year}` : periodMonth;
}

/**
 * Mengubah judul mutasi yang mengandung kode bulan `YYYY-MM` (misal dari seed SQL `2026-12`)
 * menjadi bahasa warga yang natural ("Desember 2026").
 */
export function formatTransactionTitle(title: string): string {
  return title.replace(/\b(\d{4})-(0[1-9]|1[0-2])\b/g, (match) =>
    formatPeriodMonth(match)
  );
}

export function getRecentPeriodOptions(monthsBack = 6): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [];
  const now = new Date();

  for (let offset = 0; offset < monthsBack; offset += 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    options.push({
      value,
      label: formatPeriodMonth(value),
    });
  }

  return options;
}

export function formatShortDate(isoDate: string): string {
  try {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
      ? `${isoDate}T00:00:00`
      : isoDate;
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(normalized));
  } catch {
    return isoDate;
  }
}

export function formatDateWithWeekday(isoDate: string): string {
  try {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
      ? `${isoDate}T00:00:00`
      : isoDate;
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(normalized));
  } catch {
    return isoDate;
  }
}

function escapeCsvCell(rawValue: string | number | null | undefined): string {
  if (rawValue === null || rawValue === undefined) {
    return '""';
  }
  let text = String(rawValue).replace(/\r\n|\r|\n/g, ' ').trim();
  if (/^[=+\-@\t]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Mengekspor Laporan Kas & Status Iuran RT bulanan ke CSV UTF-8 BOM (siap buka di Excel & Sheets).
 */
export function exportKasMonthlyCsv(params: {
  rw: string;
  rt: string;
  periodMonth: string;
  totalBalance: number;
  transactions: RtCashTransaction[];
  households: RtHousehold[];
  payments: RtDuesPayment[];
}): void {
  const { rw, rt, periodMonth, totalBalance, transactions, households, payments } = params;
  const paidByHousehold = new Map<string, RtDuesPayment>();
  for (const p of payments) {
    paidByHousehold.set(p.household_id, p);
  }

  const lines: string[] = [];
  lines.push(
    ['LAPORAN TRANSPARANSI KAS & IURAN RT', `RT ${rt} / RW ${rw}`, formatPeriodMonth(periodMonth)]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push(['TOTAL SALDO KAS SAAT INI', totalBalance].map(escapeCsvCell).join(','));
  lines.push('');

  lines.push(['BAGIAN 1: MUTASI KAS BULAN INI'].map(escapeCsvCell).join(','));
  lines.push(
    ['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Nominal (Rp)', 'Catatan', 'Link Foto Struk']
      .map(escapeCsvCell)
      .join(',')
  );

  for (const tx of transactions) {
    lines.push(
      [
        tx.transaction_date,
        tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
        CASH_CATEGORY_LABELS[tx.category],
        tx.title,
        tx.type === 'income' ? tx.amount : -tx.amount,
        tx.note ?? '-',
        tx.receipt_url ?? '-',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  lines.push('');
  lines.push(['BAGIAN 2: STATUS IURAN PER RUMAH'].map(escapeCsvCell).join(','));
  lines.push(
    ['No. Rumah', 'Nama Singkat KK', 'Iuran Bulanan (Rp)', 'Status', 'Tanggal Bayar']
      .map(escapeCsvCell)
      .join(',')
  );

  for (const hh of households) {
    const payment = paidByHousehold.get(hh.id);
    lines.push(
      [
        hh.house_number,
        hh.resident_label,
        hh.monthly_dues_amount,
        payment ? 'LUNAS' : 'BELUM BAYAR',
        payment ? formatShortDate(payment.paid_at) : '-',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `laporan-kas-rt${rt}-rw${rw}-${periodMonth}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
