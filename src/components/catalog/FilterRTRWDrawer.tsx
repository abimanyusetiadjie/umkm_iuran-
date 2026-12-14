import { useEffect, useState } from 'react';
import { ChevronDown, MapPin, SlidersHorizontal } from 'lucide-react';
import {
  getRtOptionsForRw,
  getRwAreaHint,
  KELURAHAN_PROFILE,
  MERUYA_UTARA_RW_LIST,
} from '../../lib/kelurahan';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';

export interface FilterRTRWDrawerProps {
  selectedRw: string | null;
  selectedRt: string | null;
  onApply: (rw: string | null, rt: string | null) => void;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

function formatWilayahLabel(rw: string | null, rt: string | null): string {
  if (rw && rt) return `RW ${rw} / RT ${rt}`;
  if (rw) return `RW ${rw}`;
  if (rt) return `RT ${rt}`;
  return 'Filter RT / RW';
}

export function FilterRTRWDrawer({
  selectedRw,
  selectedRt,
  onApply,
  isOpen: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: FilterRTRWDrawerProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [draftRw, setDraftRw] = useState<string>(selectedRw ?? '');
  const [draftRt, setDraftRt] = useState<string>(selectedRt ?? '');

  const isOpen = controlledOpen ?? internalOpen;

  const setOpen = (nextOpen: boolean) => {
    if (onOpenChange) {
      onOpenChange(nextOpen);
    } else {
      setInternalOpen(nextOpen);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setDraftRw(selectedRw ?? '');
      setDraftRt(selectedRt ?? '');
    }
  }, [isOpen, selectedRw, selectedRt]);

  const isActive = Boolean(selectedRw || selectedRt);
  const activeRwHint = getRwAreaHint(draftRw || null);
  const rtOptions = getRtOptionsForRw(draftRw || null);

  const handleApply = () => {
    onApply(draftRw || null, draftRt || null);
    setOpen(false);
  };

  const handleReset = () => {
    setDraftRw('');
    setDraftRt('');
    onApply(null, null);
    setOpen(false);
  };

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={[
            'inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
            isActive
              ? 'border-brand-600 bg-brand-50 text-brand-700'
              : 'border-slate-300 bg-surface text-ink-primary hover:bg-slate-50',
          ].join(' ')}
        >
          <span className="inline-flex items-center gap-2">
            {isActive ? (
              <MapPin className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            ) : (
              <SlidersHorizontal
                className="h-4 w-4 shrink-0 text-ink-secondary"
                aria-hidden="true"
              />
            )}
            <span>{formatWilayahLabel(selectedRw, selectedRt)}</span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />
        </button>
      )}

      <BottomSheet
        isOpen={isOpen}
        onClose={() => setOpen(false)}
        title={`Filter Wilayah ${KELURAHAN_PROFILE.name}`}
        description={`Pilih dari ${KELURAHAN_PROFILE.totalRw} RW (RW 01–11) & RT sekitar Anda untuk melihat usaha tetangga terdekat.`}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" fullWidth onClick={handleReset}>
              Reset
            </Button>
            <Button variant="primary" fullWidth onClick={handleApply}>
              Terapkan
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Pemilih RW berbasis Tap-Chip cepat (11 RW resmi Meruya Utara) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-base font-semibold text-ink-primary">
                Pilih RW <span className="text-xs font-medium text-ink-secondary">(01–11)</span>
              </p>
              {draftRw && (
                <button
                  type="button"
                  onClick={() => setDraftRw('')}
                  className="text-xs font-semibold text-brand-700 hover:underline cursor-pointer"
                >
                  Semua RW
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 min-[360px]:grid-cols-4">
              <button
                type="button"
                onClick={() => setDraftRw('')}
                className={[
                  'min-h-11 rounded-xl border px-2 py-2 text-sm font-semibold transition-all active:scale-95 cursor-pointer',
                  draftRw === ''
                    ? 'border-brand-600 bg-brand-600 text-white shadow-xs'
                    : 'border-slate-300 bg-surface text-ink-primary hover:bg-slate-50',
                ].join(' ')}
              >
                Semua
              </button>

              {MERUYA_UTARA_RW_LIST.map((rwItem) => {
                const selected = draftRw === rwItem.code;
                return (
                  <button
                    key={rwItem.code}
                    type="button"
                    onClick={() => setDraftRw(selected ? '' : rwItem.code)}
                    className={[
                      'min-h-11 rounded-xl border px-2 py-2 text-sm font-semibold transition-all active:scale-95 cursor-pointer',
                      selected
                        ? 'border-brand-600 bg-brand-600 text-white shadow-xs'
                        : 'border-slate-300 bg-surface text-ink-primary hover:bg-slate-50',
                    ].join(' ')}
                  >
                    {rwItem.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pemilih RT */}
          <div className="space-y-1.5">
            <label
              htmlFor="filter-rt-select"
              className="block text-base font-semibold text-ink-primary"
            >
              Pilih RT{' '}
              <span className="text-xs font-medium text-ink-secondary">(Opsional)</span>
            </label>
            <div className="relative">
              <select
                id="filter-rt-select"
                value={draftRt}
                onChange={(event) => setDraftRt(event.target.value)}
                className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-surface pr-10 pl-3.5 text-base text-ink-primary transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
              >
                <option value="">Semua RT</option>
                {rtOptions.map((num) => (
                  <option key={num} value={num}>
                    RT {num}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-3.5 h-5 w-5 -translate-y-1/2 text-ink-secondary"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Ringkasan Pilihan Wilayah + Petunjuk Kawasan RW */}
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-brand-50/60 px-3.5 py-3 text-sm text-ink-secondary">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              {draftRw || draftRt ? (
                <>
                  <p className="text-ink-primary">
                    Wilayah dipilih:{' '}
                    <strong className="font-bold">
                      {formatWilayahLabel(draftRw || null, draftRt || null)}
                    </strong>
                  </p>
                  {activeRwHint && (
                    <p className="text-xs text-emerald-800">Kawasan: {activeRwHint}</p>
                  )}
                </>
              ) : (
                <p>
                  Menampilkan seluruh UMKM di{' '}
                  <strong className="font-semibold text-ink-primary">
                    {KELURAHAN_PROFILE.name}
                  </strong>{' '}
                  (RW 01–{KELURAHAN_PROFILE.totalRw})
                </p>
              )}
            </div>
          </div>
        </div>
      </BottomSheet>
    </>
  );
}
