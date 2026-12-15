import { useMemo } from 'react';
import { PieChart } from 'lucide-react';
import { CASH_CATEGORY_LABELS, formatRupiah } from '../../lib/kasHelpers';
import type { CashTransactionCategory, RtCashTransaction } from '../../types/database';

export interface ExpenseBreakdownCardProps {
  transactions: RtCashTransaction[];
  periodLabel: string;
  activeCategory: CashTransactionCategory | null;
  onSelectCategory: (category: CashTransactionCategory | null) => void;
}

const SEGMENT_COLORS: Record<CashTransactionCategory, { bar: string; dot: string }> = {
  kebersihan_sampah: { bar: 'bg-emerald-600', dot: 'bg-emerald-600' },
  keamanan_ronda: { bar: 'bg-blue-600', dot: 'bg-blue-600' },
  operasional_rt: { bar: 'bg-amber-500', dot: 'bg-amber-500' },
  perbaikan_fasilitas: { bar: 'bg-rose-500', dot: 'bg-rose-500' },
  sosial_kegiatan: { bar: 'bg-violet-500', dot: 'bg-violet-500' },
  iuran_warga: { bar: 'bg-teal-500', dot: 'bg-teal-500' },
  donasi_sumbangan: { bar: 'bg-cyan-500', dot: 'bg-cyan-500' },
  lainnya: { bar: 'bg-slate-500', dot: 'bg-slate-500' },
};

/**
 * Visualisasi Ringkas "Ke Mana Uang Kas Dipakai?" bergaya Bank Jago / Monzo:
 * - 100% pure CSS stacked bar (nol library grafik berat, instan di HP murah).
 * - Ketuk kategori untuk langsung menyaring daftar mutasi di bawahnya.
 */
export function ExpenseBreakdownCard({
  transactions,
  periodLabel,
  activeCategory,
  onSelectCategory,
}: ExpenseBreakdownCardProps) {
  const breakdown = useMemo(() => {
    const totals = new Map<CashTransactionCategory, number>();
    let grandTotal = 0;

    for (const tx of transactions) {
      if (tx.type !== 'expense') continue;
      totals.set(tx.category, (totals.get(tx.category) ?? 0) + tx.amount);
      grandTotal += tx.amount;
    }

    if (grandTotal <= 0) return null;

    const items = Array.from(totals.entries())
      .map(([category, amount]) => ({
        category,
        label: CASH_CATEGORY_LABELS[category],
        amount,
        percent: Math.max(1, Math.round((amount / grandTotal) * 100)),
        colors: SEGMENT_COLORS[category] ?? SEGMENT_COLORS.lainnya,
      }))
      .sort((a, b) => b.amount - a.amount);

    return { grandTotal, items };
  }, [transactions]);

  if (!breakdown) return null;

  return (
    <section
      aria-label="Ringkasan alokasi pengeluaran kas RT"
      className="rounded-2xl border border-slate-200 bg-surface p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600"
            aria-hidden="true"
          >
            <PieChart className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold text-ink-primary">
              Alokasi Pengeluaran
            </h2>
            <p className="truncate text-xs font-medium text-slate-600">{periodLabel}</p>
          </div>
        </div>

        <p className="shrink-0 text-sm font-extrabold text-rose-700 tabular-nums">
          -{formatRupiah(breakdown.grandTotal)}
        </p>
      </div>

      {/* Stacked Horizontal Proportion Bar */}
      <div
        className="mt-3.5 flex h-3 w-full overflow-hidden rounded-full bg-slate-100"
        aria-hidden="true"
      >
        {breakdown.items.map((item) => (
          <div
            key={item.category}
            className={`${item.colors.bar} h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full`}
            style={{ width: `${(item.amount / breakdown.grandTotal) * 100}%` }}
          />
        ))}
      </div>

      {/* Daftar Kategori Interaktif (Ketuk untuk Filter) */}
      <div className="mt-3 space-y-1.5">
        {breakdown.items.map((item) => {
          const isSelected = activeCategory === item.category;
          return (
            <button
              key={item.category}
              type="button"
              onClick={() => onSelectCategory(isSelected ? null : item.category)}
              aria-pressed={isSelected}
              className={[
                'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer',
                isSelected
                  ? 'bg-brand-50 ring-1 ring-brand-600/40'
                  : 'hover:bg-slate-50 active:bg-slate-100',
              ].join(' ')}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.colors.dot}`}
                  aria-hidden="true"
                />
                <span className="truncate text-sm font-bold text-ink-primary">
                  {item.label}
                </span>
              </span>

              <span className="flex shrink-0 items-center gap-2 tabular-nums">
                <span className="text-xs font-bold text-slate-600">{item.percent}%</span>
                <span className="text-sm font-extrabold text-ink-primary">
                  {formatRupiah(item.amount)}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {activeCategory && (
        <p className="mt-2 text-center text-xs font-semibold text-brand-700">
          Menampilkan khusus kategori {CASH_CATEGORY_LABELS[activeCategory]} · Ketuk lagi untuk semua
        </p>
      )}
    </section>
  );
}
