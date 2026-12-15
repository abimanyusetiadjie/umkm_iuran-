import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  buildPeriodMonth,
  formatDateWithWeekday,
  formatPeriodMonth,
  getTodayIsoDate,
  INDONESIAN_MONTHS_SHORT,
  parsePeriodMonth,
} from '../../lib/kasHelpers';
import type { RtCashTransaction } from '../../types/database';
import { BottomSheet } from '../ui/BottomSheet';

export interface KasCalendarPickerProps {
  /** Periode bulan aktif berformat YYYY-MM */
  periodMonth: string;
  /** Tanggal spesifik terpilih berformat YYYY-MM-DD, atau null jika menampilkan semua tanggal di bulan aktif */
  selectedDate: string | null;
  /** Daftar transaksi pada bulan aktif untuk memberi titik penanda aktivitas pada tanggal kalender */
  transactions: RtCashTransaction[];
  /** Dipanggil saat warga memilih bulan baru (selectedDate otomatis null) atau tanggal spesifik */
  onChange: (nextPeriodMonth: string, nextSelectedDate: string | null) => void;
  /** Kontrol eksternal opsional agar tombol kalender di header/kartu saldo ikut membuka sheet yang sama */
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

type PickerViewMode = 'calendar' | 'months';

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

interface CalendarDayCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function buildMonthCalendarGrid(year: number, month: number): CalendarDayCell[] {
  const firstDayOfMonth = new Date(year, month - 1, 1);
  // Ubah getDay() (0=Min..6=Sab) menjadi (0=Sen..6=Min)
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: CalendarDayCell[] = [];

  // Tanggal pengisi bulan sebelumnya
  const prevMonthDays = new Date(year, month - 1, 0).getDate();
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  for (let i = startOffset - 1; i >= 0; i -= 1) {
    const day = prevMonthDays - i;
    cells.push({
      isoDate: `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      dayNumber: day,
      inCurrentMonth: false,
    });
  }

  // Tanggal bulan aktif
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      dayNumber: day,
      inCurrentMonth: true,
    });
  }

  // Tanggal pengisi bulan berikutnya agar rapi kelipatan 7
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const remainder = cells.length % 7;
  const trailingCount = remainder === 0 ? 0 : 7 - remainder;
  for (let day = 1; day <= trailingCount; day += 1) {
    cells.push({
      isoDate: `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      dayNumber: day,
      inCurrentMonth: false,
    });
  }

  return cells;
}

/**
 * Pemilih Tanggal & Periode Kas RT bergaya Kalender Form Profesional:
 * - Pemicu tombol kalender mirip input form aplikasi perbankan digital.
 * - Klik tombol membuka Kalender Visual (Sen–Min) lengkap dengan titik penanda mutasi masuk/keluar,
 *   mode Pilih Bulan & Tahun (12 bulan lintas tahun), serta input tanggal native untuk lompat cepat.
 */
export function KasCalendarPicker({
  periodMonth,
  selectedDate,
  transactions,
  onChange,
  isOpen: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: KasCalendarPickerProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setIsOpen = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };
  const [viewMode, setViewMode] = useState<PickerViewMode>('calendar');
  const initialParsed = parsePeriodMonth(periodMonth);
  const [viewYear, setViewYear] = useState<number>(initialParsed.year);
  const [viewMonth, setViewMonth] = useState<number>(initialParsed.month);
  const nativeDateInputRef = useRef<HTMLInputElement>(null);

  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const activeViewPeriod = buildPeriodMonth(viewYear, viewMonth);

  useEffect(() => {
    if (!isOpen) return;
    const parsed = parsePeriodMonth(periodMonth);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setViewMode('calendar');
  }, [isOpen, periodMonth]);

  // Peta tanggal yang memiliki mutasi (hijau = masuk, merah = keluar) untuk bulan yang sedang dimuat
  const txIndicatorsByDate = useMemo(() => {
    const map = new Map<string, { income: boolean; expense: boolean }>();
    for (const tx of transactions) {
      const dateKey = tx.transaction_date.slice(0, 10);
      const current = map.get(dateKey) ?? { income: false, expense: false };
      if (tx.type === 'income') current.income = true;
      else current.expense = true;
      map.set(dateKey, current);
    }
    return map;
  }, [transactions]);

  const calendarCells = useMemo(
    () => buildMonthCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const handleOpenPicker = () => {
    const parsed = parsePeriodMonth(periodMonth);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setViewMode('calendar');
    setIsOpen(true);
  };

  const handleStepCalendarMonth = (delta: -1 | 1) => {
    const nextDate = new Date(viewYear, viewMonth - 1 + delta, 1);
    const nextY = nextDate.getFullYear();
    const nextM = nextDate.getMonth() + 1;
    setViewYear(nextY);
    setViewMonth(nextM);
    // Langsung perbarui bulan aktif di latar belakang agar indikator titik mutasi langsung sinkron
    onChange(buildPeriodMonth(nextY, nextM), null);
  };

  const handlePickDay = (cell: CalendarDayCell) => {
    const nextPeriod = cell.isoDate.slice(0, 7);
    onChange(nextPeriod, cell.isoDate);
    setIsOpen(false);
  };

  const handlePickWholeMonth = (year: number, month: number) => {
    setViewYear(year);
    setViewMonth(month);
    onChange(buildPeriodMonth(year, month), null);
    setIsOpen(false);
  };

  const handleJumpToday = () => {
    const [yStr, mStr] = todayIso.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    setViewYear(y);
    setViewMonth(m);
    onChange(buildPeriodMonth(y, m), todayIso);
    setIsOpen(false);
  };

  const handleNativeDateChange = (isoValue: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoValue)) return;
    const [yStr, mStr] = isoValue.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    setViewYear(y);
    setViewMonth(m);
    onChange(buildPeriodMonth(y, m), isoValue);
    setIsOpen(false);
  };

  return (
    <>
      {/* Tombol Input Kalender Bergaya Form Profesional */}
      {!hideTrigger && (
        <div className="flex items-stretch gap-2">
        <button
          type="button"
          onClick={handleOpenPicker}
          aria-label="Buka kalender untuk memilih tanggal atau bulan laporan kas"
          className="group flex min-h-13 min-w-0 flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-surface px-3.5 py-2 text-left shadow-[0_1px_4px_rgba(15,23,42,0.04)] transition-all hover:border-brand-600/50 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-brand-600 cursor-pointer"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-100"
            aria-hidden="true"
          >
            <CalendarDays className="h-5 w-5" />
          </span>

          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-semibold tracking-wide text-slate-500">
              {selectedDate ? 'Tanggal Dipilih' : 'Periode Kalender Kas'}
            </span>
            <span className="mt-0.5 block truncate text-sm font-extrabold text-ink-primary min-[375px]:text-[15px]">
              {selectedDate
                ? formatDateWithWeekday(selectedDate)
                : `${formatPeriodMonth(periodMonth)} · Semua Tanggal`}
            </span>
          </span>

          <ChevronDown
            className="h-5 w-5 shrink-0 text-slate-400 transition-colors group-hover:text-brand-700"
            aria-hidden="true"
          />
        </button>

        {selectedDate && (
          <button
            type="button"
            onClick={() => onChange(periodMonth, null)}
            aria-label="Tampilkan semua tanggal di bulan ini"
            title="Kembali ke semua tanggal bulan ini"
            className="inline-flex min-h-13 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-surface text-slate-600 shadow-[0_1px_4px_rgba(15,23,42,0.04)] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:scale-95 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
      )}

      {/* Bottom Sheet Kalender Interaktif Profesional */}
      <BottomSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Pilih Tanggal & Periode Kas"
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleJumpToday}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3.5 text-sm font-bold text-ink-primary transition-colors hover:bg-slate-50 active:scale-95 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-brand-600" aria-hidden="true" />
              <span>Hari Ini</span>
            </button>
            <button
              type="button"
              onClick={() => handlePickWholeMonth(viewYear, viewMonth)}
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-bold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] cursor-pointer"
            >
              Semua {formatPeriodMonth(activeViewPeriod)}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Segmen Switch Mode: Kalender Tanggal vs Pilih Bulan & Tahun */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={[
                'min-h-10 rounded-lg px-3 text-xs font-bold transition-colors min-[375px]:text-sm cursor-pointer',
                viewMode === 'calendar'
                  ? 'bg-surface text-brand-700 shadow-xs'
                  : 'text-slate-600 hover:text-ink-primary',
              ].join(' ')}
            >
              Kalender Tanggal
            </button>
            <button
              type="button"
              onClick={() => setViewMode('months')}
              className={[
                'min-h-10 rounded-lg px-3 text-xs font-bold transition-colors min-[375px]:text-sm cursor-pointer',
                viewMode === 'months'
                  ? 'bg-surface text-brand-700 shadow-xs'
                  : 'text-slate-600 hover:text-ink-primary',
              ].join(' ')}
            >
              Bulan &amp; Tahun
            </button>
          </div>

          {viewMode === 'calendar' ? (
            <div className="space-y-3">
              {/* Baris Navigasi Bulan di Atas Kalender */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleStepCalendarMonth(-1)}
                  aria-label="Bulan sebelumnya"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-surface text-ink-primary hover:bg-slate-50 active:scale-95 cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('months')}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-base font-extrabold text-ink-primary hover:bg-slate-100 cursor-pointer"
                >
                  <span>{formatPeriodMonth(activeViewPeriod)}</span>
                  <ChevronDown className="h-4 w-4 text-brand-600" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => handleStepCalendarMonth(1)}
                  aria-label="Bulan berikutnya"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-surface text-ink-primary hover:bg-slate-50 active:scale-95 cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              {/* Header Hari (Sen–Min) */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAY_HEADERS.map((day) => (
                  <span
                    key={day}
                    className="py-1 text-[11px] font-bold tracking-wide text-slate-500 uppercase"
                  >
                    {day}
                  </span>
                ))}
              </div>

              {/* Grid Tanggal 1–31 dengan Titik Indikator Mutasi Masuk / Keluar */}
              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell) => {
                  const isSelected = selectedDate === cell.isoDate;
                  const isToday = todayIso === cell.isoDate;
                  const indicators = txIndicatorsByDate.get(cell.isoDate);

                  return (
                    <button
                      key={cell.isoDate}
                      type="button"
                      onClick={() => handlePickDay(cell)}
                      aria-label={`Pilih tanggal ${formatDateWithWeekday(cell.isoDate)}`}
                      aria-pressed={isSelected}
                      className={[
                        'relative flex h-11 flex-col items-center justify-center rounded-xl text-sm font-bold transition-all active:scale-95 cursor-pointer',
                        isSelected
                          ? 'bg-brand-600 text-white shadow-xs'
                          : isToday
                            ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-600/50'
                            : cell.inCurrentMonth
                              ? 'text-ink-primary hover:bg-slate-100'
                              : 'text-slate-300 hover:bg-slate-50',
                      ].join(' ')}
                    >
                      <span className="leading-none">{cell.dayNumber}</span>
                      {indicators && (
                        <span
                          className="mt-1 flex items-center justify-center gap-0.5"
                          aria-hidden="true"
                        >
                          {indicators.income && (
                            <span
                              className={[
                                'h-1.5 w-1.5 rounded-full',
                                isSelected ? 'bg-emerald-200' : 'bg-brand-600',
                              ].join(' ')}
                            />
                          )}
                          {indicators.expense && (
                            <span
                              className={[
                                'h-1.5 w-1.5 rounded-full',
                                isSelected ? 'bg-amber-300' : 'bg-rose-500',
                              ].join(' ')}
                            />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legenda Titik Aktivitas */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-3 py-2 text-[11px] font-semibold text-slate-600">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-brand-600" aria-hidden="true" />
                    <span>Ada Masuk</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
                    <span>Ada Keluar</span>
                  </span>
                </div>
                <span className="text-slate-500">Ketuk tanggal untuk filter</span>
              </div>

              {/* Input Form Tanggal Langsung (Kalender Native Perangkat) */}
              <div className="space-y-1.5 border-t border-slate-100 pt-3">
                <label
                  htmlFor="kas-native-date-jump"
                  className="block text-xs font-bold text-slate-600"
                >
                  Atau lompat langsung ke tanggal tertentu (kalender form):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={nativeDateInputRef}
                    id="kas-native-date-jump"
                    type="date"
                    value={selectedDate ?? `${activeViewPeriod}-01`}
                    onChange={(event) => handleNativeDateChange(event.target.value)}
                    className="h-12 flex-1 rounded-xl border border-slate-300 bg-surface px-3.5 text-base font-semibold text-ink-primary focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const el = nativeDateInputRef.current;
                      if (!el) return;
                      if (typeof el.showPicker === 'function') {
                        try {
                          el.showPicker();
                          return;
                        } catch {
                          // Fallback fokus biasa bila browser membatasi showPicker
                        }
                      }
                      el.focus();
                    }}
                    aria-label="Buka kalender bawaan perangkat"
                    className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-brand-50 text-brand-700 hover:bg-brand-100 active:scale-95 cursor-pointer"
                  >
                    <CalendarDays className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Mode 2: Grid 12 Bulan + Pemilih Tahun Bebas */
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-canvas px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => setViewYear((prev) => prev - 1)}
                  aria-label="Tahun sebelumnya"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface text-ink-primary shadow-xs hover:bg-slate-50 active:scale-95 cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <span className="text-lg font-extrabold tracking-tight text-ink-primary tabular-nums">
                  Tahun {viewYear}
                </span>
                <button
                  type="button"
                  onClick={() => setViewYear((prev) => prev + 1)}
                  aria-label="Tahun berikutnya"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface text-ink-primary shadow-xs hover:bg-slate-50 active:scale-95 cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {INDONESIAN_MONTHS_SHORT.map((monthShort, index) => {
                  const monthNumber = index + 1;
                  const cellPeriod = buildPeriodMonth(viewYear, monthNumber);
                  const isActiveMonth = periodMonth === cellPeriod && !selectedDate;
                  return (
                    <button
                      key={monthShort}
                      type="button"
                      onClick={() => handlePickWholeMonth(viewYear, monthNumber)}
                      className={[
                        'min-h-12 rounded-xl border px-3 py-2.5 text-sm font-bold transition-all active:scale-95 cursor-pointer',
                        isActiveMonth
                          ? 'border-brand-600 bg-brand-600 text-white shadow-xs'
                          : 'border-slate-200 bg-surface text-ink-primary hover:border-brand-600/50 hover:bg-brand-50/50',
                      ].join(' ')}
                    >
                      {monthShort}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </BottomSheet>
    </>
  );
}
