import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ExternalLink,
  FileText,
  Receipt,
  Tag,
  ZoomIn,
} from 'lucide-react';
import {
  CASH_CATEGORY_LABELS,
  formatDateWithWeekday,
  formatRupiah,
  formatTransactionTitle,
} from '../../lib/kasHelpers';
import type { RtCashTransaction } from '../../types/database';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { ImageLightbox } from '../ui/ImageLightbox';

export interface TransactionDetailSheetProps {
  transaction: RtCashTransaction | null;
  onClose: () => void;
}

/**
 * Sheet Rincian Mutasi Kas RT bergaya struk detail transaksi Livin' / Bank Jago:
 * - Menampilkan nominal tegas, jenis (Masuk/Keluar), tanggal lengkap, kategori,
 *   catatan Bendahara, serta pratinjau foto struk belanja (bisa diketuk untuk zoom penuh).
 */
export function TransactionDetailSheet({
  transaction,
  onClose,
}: TransactionDetailSheetProps) {
  const [isReceiptZoomOpen, setIsReceiptZoomOpen] = useState(false);

  if (!transaction) return null;

  const isIncome = transaction.type === 'income';
  const cleanTitle = formatTransactionTitle(transaction.title);

  return (
    <>
      <BottomSheet
        isOpen={Boolean(transaction)}
        onClose={onClose}
        title="Rincian Mutasi Kas"
        footer={
          <Button variant="primary" fullWidth onClick={onClose}>
            Tutup Rincian
          </Button>
        }
      >
        <div className="space-y-4">
          {/* Header Nominal Ala Struk Digital Bank */}
          <div
            className={[
              'rounded-2xl border p-4 text-center',
              isIncome
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-rose-200 bg-rose-50/70',
            ].join(' ')}
          >
            <span
              className={[
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold',
                isIncome
                  ? 'bg-brand-600 text-white'
                  : 'bg-rose-600 text-white',
              ].join(' ')}
            >
              {isIncome ? (
                <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isIncome ? 'Uang Masuk' : 'Uang Keluar'}</span>
            </span>

            <p
              className={[
                'mt-2.5 text-3xl font-extrabold tracking-tight tabular-nums',
                isIncome ? 'text-brand-700' : 'text-rose-700',
              ].join(' ')}
            >
              {isIncome ? '+' : '-'}
              {formatRupiah(transaction.amount)}
            </p>

            <p className="mt-1.5 break-words text-base font-bold text-ink-primary">
              {cleanTitle}
            </p>
          </div>

          {/* Detail Baris Metadata */}
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-surface">
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-600">
                <CalendarDays className="h-4 w-4 text-brand-600" aria-hidden="true" />
                <span>Tanggal</span>
              </span>
              <span className="text-right font-bold text-ink-primary">
                {formatDateWithWeekday(transaction.transaction_date)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-600">
                <Tag className="h-4 w-4 text-brand-600" aria-hidden="true" />
                <span>Kategori</span>
              </span>
              <span className="text-right font-bold text-ink-primary">
                {CASH_CATEGORY_LABELS[transaction.category]}
              </span>
            </div>

            {transaction.note && (
              <div className="space-y-1 px-4 py-3 text-sm">
                <span className="inline-flex items-center gap-2 font-semibold text-slate-600">
                  <FileText className="h-4 w-4 text-brand-600" aria-hidden="true" />
                  <span>Catatan Bendahara</span>
                </span>
                <p className="break-words text-sm leading-relaxed font-medium text-ink-primary">
                  {transaction.note}
                </p>
              </div>
            )}
          </div>

          {/* Bukti Foto Struk Belanja (Bisa Diketuk untuk Zoom Penuh) */}
          {transaction.receipt_url && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-ink-primary">
                  <Receipt className="h-4 w-4 text-brand-600" aria-hidden="true" />
                  <span>Bukti Foto Struk Belanja</span>
                </p>
                <a
                  href={transaction.receipt_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-bold text-brand-700 hover:bg-brand-50"
                >
                  <span>Buka Asli</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <button
                type="button"
                onClick={() => setIsReceiptZoomOpen(true)}
                aria-label="Perbesar foto struk belanja"
                className="group relative block w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 cursor-zoom-in"
              >
                <img
                  src={transaction.receipt_url}
                  alt={`Struk ${cleanTitle}`}
                  className="max-h-64 w-full object-contain bg-slate-100"
                />
                <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-white">
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Perbesar</span>
                </span>
              </button>
            </div>
          )}
        </div>
      </BottomSheet>

      {transaction.receipt_url && (
        <ImageLightbox
          isOpen={isReceiptZoomOpen}
          imageUrl={transaction.receipt_url}
          alt={`Struk: ${cleanTitle}`}
          caption={`${formatDateWithWeekday(transaction.transaction_date)} · -${formatRupiah(transaction.amount)}`}
          onClose={() => setIsReceiptZoomOpen(false)}
        />
      )}
    </>
  );
}
