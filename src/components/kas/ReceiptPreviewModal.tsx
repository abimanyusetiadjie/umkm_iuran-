import { useEffect } from 'react';
import { Calendar, ExternalLink, Receipt, X } from 'lucide-react';
import {
  CASH_CATEGORY_LABELS,
  formatRupiah,
  formatShortDate,
} from '../../lib/kasHelpers';
import type { RtCashTransaction } from '../../types/database';

export interface ReceiptPreviewModalProps {
  transaction: RtCashTransaction | null;
  onClose: () => void;
}

export function ReceiptPreviewModal({
  transaction,
  onClose,
}: ReceiptPreviewModalProps) {
  useEffect(() => {
    if (!transaction) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [transaction, onClose]);

  if (!transaction || !transaction.receipt_url) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-4 py-3.5">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 uppercase">
              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bukti Struk Pengeluaran</span>
            </p>
            <h2
              id="receipt-modal-title"
              className="mt-0.5 break-words text-base font-bold text-ink-primary"
            >
              {transaction.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup foto struk"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-secondary hover:bg-slate-100 hover:text-ink-primary cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-canvas p-4">
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <img
              src={transaction.receipt_url}
              alt={`Foto struk: ${transaction.title}`}
              className="max-h-[55dvh] w-full object-contain bg-slate-100"
            />
          </div>

          <div className="mt-3.5 space-y-2 rounded-xl border border-border-subtle bg-surface p-3.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-secondary">Nominal</span>
              <strong className="text-base font-extrabold text-red-700">
                -{formatRupiah(transaction.amount)}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-secondary">Kategori</span>
              <span className="font-semibold text-ink-primary">
                {CASH_CATEGORY_LABELS[transaction.category]}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-ink-secondary">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Tanggal
              </span>
              <span className="font-semibold text-ink-primary">
                {formatShortDate(transaction.transaction_date)}
              </span>
            </div>
            {transaction.note && (
              <p className="border-t border-border-subtle pt-2 text-xs leading-relaxed text-ink-secondary">
                {transaction.note}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 border-t border-border-subtle bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <a
            href={transaction.receipt_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3 text-sm font-semibold text-ink-primary hover:bg-slate-50"
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Buka Asli</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-3 text-sm font-bold text-white hover:bg-brand-700 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
