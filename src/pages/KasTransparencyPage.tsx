import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  Landmark,
  Lock,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ReceiptPreviewModal } from '../components/kas/ReceiptPreviewModal';
import { MobileShell } from '../components/layout/MobileShell';
import { Badge } from '../components/ui/Badge';
import { BottomSheet } from '../components/ui/BottomSheet';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon';
import { useKasData } from '../hooks/useKasData';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  formatPeriodMonth,
  formatRupiah,
  formatShortDate,
  formatTransactionTitle,
  getCurrentPeriodMonth,
  getRecentPeriodOptions,
} from '../lib/kasHelpers';
import {
  getRtOptionsForRw,
  getRwAreaHint,
  KELURAHAN_PROFILE,
  RW_OPTIONS,
} from '../lib/kelurahan';
import {
  downloadDuesReceiptPng,
  getSavedRtRw,
  saveRtRw,
} from '../lib/preferences';
import { supabase } from '../lib/supabase';
import {
  buildForgotAccessCodeUrl,
  buildPaymentConfirmationUrl,
} from '../lib/whatsapp';
import type {
  PrivateHouseholdDuesResult,
  RtCashTransaction,
} from '../types/database';

type KasTab = 'mutasi' | 'cek-pribadi';
type TxTypeFilter = 'all' | 'income' | 'expense';

export function KasTransparencyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const savedRtRw = useMemo(() => getSavedRtRw(), []);

  const initialRw = RW_OPTIONS.includes(searchParams.get('rw') ?? '')
    ? (searchParams.get('rw') as string)
    : (savedRtRw?.rw ?? '04');
  const initialRt = /^\d{2}$/.test(searchParams.get('rt') ?? '')
    ? (searchParams.get('rt') as string)
    : (savedRtRw?.rt ?? '10');
  const initialPeriod = /^\d{4}-\d{2}$/.test(searchParams.get('bulan') ?? '')
    ? (searchParams.get('bulan') as string)
    : getCurrentPeriodMonth();

  const [rw, setRw] = useState<string>(initialRw);
  const [rt, setRt] = useState<string>(initialRt);
  const [periodMonth, setPeriodMonth] = useState<string>(initialPeriod);

  // Bottom Sheet pemilih RT/RW & Bulan yang lapang (mudah disentuh orang tua)
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState<boolean>(false);
  const [draftRw, setDraftRw] = useState<string>(initialRw);
  const [draftRt, setDraftRt] = useState<string>(initialRt);
  const [draftPeriod, setDraftPeriod] = useState<string>(initialPeriod);

  const initialTab: KasTab =
    searchParams.get('tab') === 'cek-pribadi' ? 'cek-pribadi' : 'mutasi';

  const [activeTab, setActiveTab] = useState<KasTab>(initialTab);
  const [txTypeFilter, setTxTypeFilter] = useState<TxTypeFilter>('all');
  const [previewReceipt, setPreviewReceipt] = useState<RtCashTransaction | null>(null);
  const [showQrisModal, setShowQrisModal] = useState<boolean>(false);

  // State Cek Iuran Pribadi (Privat via RPC) + Cooldown anti tebak-kode beruntun
  const [houseInput, setHouseInput] = useState<string>('');
  const [codeInput, setCodeInput] = useState<string>('');
  const [showCode, setShowCode] = useState<boolean>(false);
  const [isCodeFocused, setIsCodeFocused] = useState<boolean>(false);
  const [isCheckingPrivate, setIsCheckingPrivate] = useState<boolean>(false);
  const [privateError, setPrivateError] = useState<string | null>(null);
  const [privateResult, setPrivateResult] = useState<PrivateHouseholdDuesResult | null>(null);
  const [failedAttempts, setFailedAttempts] = useState<number>(0);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);

  usePageTitle(`Kas RT ${rt} / RW ${rw}`);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const periodOptions = useMemo(() => getRecentPeriodOptions(6), []);
  const draftRtOptions = useMemo(() => getRtOptionsForRw(draftRw), [draftRw]);
  const draftRwHint = getRwAreaHint(draftRw);

  const {
    paymentSettings,
    periodTransactions,
    totalBalance,
    periodIncome,
    periodExpense,
    totalHouseholdsCount,
    paidCount,
    isLoading,
    error,
    isSchemaMissing,
    refetch,
  } = useKasData(rw, rt, periodMonth, 'public');

  const handleOpenFilterSheet = () => {
    setDraftRw(rw);
    setDraftRt(rt);
    setDraftPeriod(periodMonth);
    setIsFilterSheetOpen(true);
  };

  const handleApplyFilterSheet = () => {
    const rtChanged = draftRw !== rw || draftRt !== rt;
    setRw(draftRw);
    setRt(draftRt);
    setPeriodMonth(draftPeriod);
    saveRtRw(draftRw, draftRt);
    if (rtChanged) {
      setPrivateResult(null);
      setPrivateError(null);
      setFailedAttempts(0);
      setCooldownSeconds(0);
      toast.success(`RT ${draftRt} / RW ${draftRw} diingat untuk kunjungan berikutnya`);
    }
    setSearchParams(
      { rw: draftRw, rt: draftRt, bulan: draftPeriod },
      { replace: true }
    );
    setIsFilterSheetOpen(false);
  };

  const currentPeriodIndex = useMemo(
    () => periodOptions.findIndex((opt) => opt.value === periodMonth),
    [periodOptions, periodMonth]
  );

  const canGoPrevMonth =
    currentPeriodIndex >= 0 && currentPeriodIndex < periodOptions.length - 1;
  const canGoNextMonth = currentPeriodIndex > 0;

  const handleStepMonth = (direction: 'prev' | 'next') => {
    const targetIndex =
      direction === 'prev' ? currentPeriodIndex + 1 : currentPeriodIndex - 1;
    const targetOption = periodOptions[targetIndex];
    if (!targetOption) return;
    setPeriodMonth(targetOption.value);
    setSearchParams(
      { rw, rt, bulan: targetOption.value },
      { replace: true }
    );
  };

  const handleCopyShareLink = useCallback(async () => {
    const url = `${window.location.origin}/kas?rw=${rw}&rt=${rt}&bulan=${periodMonth}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`Link Kas RT ${rt} / RW ${rw} disalin!`);
    } catch {
      toast.error('Gagal menyalin link.');
    }
  }, [rw, rt, periodMonth]);

  const handleCopyAccountNumber = useCallback(async (accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      toast.success('Nomor rekening Kas RT berhasil disalin!');
    } catch {
      toast.error('Gagal menyalin nomor rekening.');
    }
  }, []);

  const handlePrivateCheck = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isCheckingPrivate || cooldownSeconds > 0) return;

    const cleanHouse = houseInput.trim();
    const cleanCode = codeInput.replace(/\D/g, '').trim();

    if (!cleanHouse) {
      setPrivateError('Isi Nomor Rumah terlebih dahulu (contoh: No. 01 atau 01).');
      return;
    }

    if (!/^\d{4}$/.test(cleanCode)) {
      setPrivateError('Isi 4 angka Kode Rumah dari Bendahara.');
      return;
    }

    setPrivateError(null);
    setIsCheckingPrivate(true);

    try {
      const { data, error: rpcError } = await supabase.rpc('check_my_household_dues', {
        p_rw: rw,
        p_rt: rt,
        p_house_number: cleanHouse,
        p_access_code: cleanCode,
      });

      if (rpcError) {
        throw new Error(rpcError.message);
      }

      if (!data) {
        setPrivateResult(null);
        const nextFails = failedAttempts + 1;
        setFailedAttempts(nextFails);
        if (nextFails >= 5) {
          setCooldownSeconds(30);
          setFailedAttempts(0);
          setPrivateError(
            'Terlalu banyak percobaan yang tidak cocok. Mohon tunggu 30 detik atau tanyakan kode ke Bendahara.'
          );
        } else {
          setPrivateError('Nomor Rumah atau Kode 4 angka tidak cocok.');
        }
        return;
      }

      setFailedAttempts(0);
      setCooldownSeconds(0);
      setPrivateResult(data as PrivateHouseholdDuesResult);
    } catch {
      setPrivateResult(null);
      setPrivateError('Gagal mengecek data. Coba beberapa saat lagi.');
    } finally {
      setIsCheckingPrivate(false);
    }
  };

  const filteredTransactions = useMemo(() => {
    if (txTypeFilter === 'all') return periodTransactions;
    return periodTransactions.filter((tx) => tx.type === txTypeFilter);
  }, [periodTransactions, txTypeFilter]);

  const compliancePercent =
    totalHouseholdsCount > 0 ? Math.round((paidCount / totalHouseholdsCount) * 100) : 0;

  const privatePaymentByMonth = useMemo(() => {
    const map = new Map<string, PrivateHouseholdDuesResult['payments'][number]>();
    if (!privateResult) return map;
    for (const p of privateResult.payments) {
      map.set(p.period_month, p);
    }
    return map;
  }, [privateResult]);

  return (
    <MobileShell>
      {/* Header Lapang & Ringkas (Responsif 320px–430px+ & safe-area iOS/Android) */}
      <header className="rounded-b-[28px] bg-gradient-to-b from-brand-600 to-brand-700 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-12 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-white min-[375px]:text-xl">
              Kas RT {rt} / RW {rw}
            </h1>
            <p className="mt-0.5 truncate text-xs font-medium text-emerald-100 min-[375px]:text-sm">
              {formatPeriodMonth(periodMonth)} · {KELURAHAN_PROFILE.name}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 min-[375px]:gap-2">
            <button
              type="button"
              onClick={handleOpenFilterSheet}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-white px-2.5 py-2 text-xs font-bold text-brand-700 shadow-xs transition-transform active:scale-95 min-[375px]:gap-1.5 min-[375px]:px-3.5 min-[375px]:text-sm cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ganti RT</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              aria-label="Salin link laporan kas RT"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-white transition-colors hover:bg-white/25 active:scale-95 cursor-pointer"
            >
              <Copy className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Kartu Saldo Utama Besar, Jelas, Minim Teks */}
      <section
        aria-label="Saldo kas RT saat ini"
        className="relative z-20 -mt-8 mx-4 rounded-2xl border border-slate-200 bg-surface p-5 shadow-md shadow-slate-900/5"
      >
        {isLoading ? (
          <div className="space-y-4" role="status" aria-label="Memuat saldo kas">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-10 w-56" />
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
            <Skeleton className="h-6 w-full rounded-full" />
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-ink-secondary">Saldo Kas Saat Ini</p>
              <p className="mt-1 truncate text-2xl font-extrabold tracking-tight text-ink-primary min-[360px]:text-3xl sm:text-4xl">
                {formatRupiah(totalBalance)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 min-[375px]:gap-3">
              <div className="min-w-0 rounded-xl bg-brand-50 p-2.5 min-[375px]:p-3">
                <p className="flex items-center gap-1 text-xs font-bold text-emerald-800 uppercase">
                  <ArrowDownLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Masuk</span>
                </p>
                <p className="mt-1 truncate text-sm font-extrabold text-brand-700 min-[360px]:text-base sm:text-lg">
                  +{formatRupiah(periodIncome)}
                </p>
              </div>

              <div className="min-w-0 rounded-xl bg-red-50 p-2.5 min-[375px]:p-3">
                <p className="flex items-center gap-1 text-xs font-bold text-red-800 uppercase">
                  <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Keluar</span>
                </p>
                <p className="mt-1 truncate text-sm font-extrabold text-red-700 min-[360px]:text-base sm:text-lg">
                  -{formatRupiah(periodExpense)}
                </p>
              </div>
            </div>

            {/* 1 Baris Progres Iuran Bulanan (Simpel & Positif) */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-sm font-bold">
                <span className="text-ink-primary">
                  {paidCount} dari {totalHouseholdsCount} rumah lunas
                </span>
                <span className="text-brand-700">{compliancePercent}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all duration-300"
                  style={{ width: `${compliancePercent}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Konten Utama */}
      <main className="flex-1 px-4 pt-5 pb-24">
        {/* 2 Tab Besar (Mudah Dibaca & Disentuh) */}
        <div
          role="tablist"
          aria-label="Menu kas RT"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-surface p-1.5 shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mutasi'}
            onClick={() => setActiveTab('mutasi')}
            className={[
              'inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition-colors min-[375px]:gap-2 min-[375px]:px-3 min-[375px]:text-sm sm:text-base cursor-pointer',
              activeTab === 'mutasi'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'text-ink-secondary hover:bg-slate-100',
            ].join(' ')}
          >
            <Receipt className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Catatan Kas</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cek-pribadi'}
            onClick={() => setActiveTab('cek-pribadi')}
            className={[
              'inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition-colors min-[375px]:gap-2 min-[375px]:px-3 min-[375px]:text-sm sm:text-base cursor-pointer',
              activeTab === 'cek-pribadi'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'text-ink-secondary hover:bg-slate-100',
            ].join(' ')}
          >
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Cek Iuran Saya</span>
          </button>
        </div>

        <div className="mt-4">
          {isLoading ? (
            <div className="space-y-3" role="status" aria-label="Memuat catatan kas">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="space-y-2.5 rounded-2xl border border-slate-200 bg-surface p-4"
                >
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-6 w-32" />
                </div>
              ))}
            </div>
          ) : error ? (
            <section
              role="alert"
              className="rounded-2xl border border-red-200 bg-surface p-6 text-center shadow-xs"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-rejected-bg text-status-rejected-text">
                {isSchemaMissing ? (
                  <Database className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-6 w-6" aria-hidden="true" />
                )}
              </div>
              <h2 className="mt-3 text-lg font-bold text-ink-primary">
                {isSchemaMissing ? 'Data Kas Belum Diaktifkan' : 'Gagal Memuat Data'}
              </h2>
              <p className="mt-1.5 text-base leading-relaxed text-ink-secondary">{error}</p>
              <div className="mt-5">
                <Button
                  variant="primary"
                  fullWidth
                  onClick={() => void refetch()}
                  leftIcon={<RefreshCw className="h-5 w-5" aria-hidden="true" />}
                >
                  Coba Lagi
                </Button>
              </div>
            </section>
          ) : activeTab === 'mutasi' ? (
            <div className="space-y-3.5">
              {/* Stepper Ganti Bulan 1-Ketuk Ramah Lansia (tanpa buka drawer) */}
              <div
                aria-label="Navigasi bulan laporan kas"
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-surface p-1.5 shadow-xs"
              >
                <button
                  type="button"
                  disabled={!canGoPrevMonth}
                  onClick={() => handleStepMonth('prev')}
                  aria-label="Lihat laporan bulan sebelumnya"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-primary transition-colors hover:bg-slate-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>

                <div className="min-w-0 text-center">
                  <p className="text-[11px] font-semibold text-ink-secondary">Periode Laporan</p>
                  <p className="truncate text-sm font-extrabold text-ink-primary min-[375px]:text-base">
                    {formatPeriodMonth(periodMonth)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!canGoNextMonth}
                  onClick={() => handleStepMonth('next')}
                  aria-label="Lihat laporan bulan berikutnya"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-primary transition-colors hover:bg-slate-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              {/* Filter besar Semua / Masuk / Keluar */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: 'all', label: 'Semua' },
                    { key: 'income', label: 'Masuk' },
                    { key: 'expense', label: 'Keluar' },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setTxTypeFilter(chip.key)}
                    className={[
                      'min-h-11 rounded-xl border px-3 py-2 text-sm font-bold transition-colors cursor-pointer',
                      txTypeFilter === chip.key
                        ? 'border-brand-600 bg-brand-50 text-brand-700'
                        : 'border-slate-200 bg-surface text-ink-secondary hover:bg-slate-50',
                    ].join(' ')}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {filteredTransactions.length === 0 ? (
                <section className="rounded-2xl border border-slate-200 bg-surface p-6 text-center">
                  <p className="text-base font-bold text-ink-primary">
                    Belum ada catatan bulan {formatPeriodMonth(periodMonth)}
                  </p>
                  <p className="mt-1 text-sm text-ink-secondary">
                    Ketuk tombol <strong>Ganti RT</strong> di atas untuk melihat bulan atau RT lain.
                  </p>
                </section>
              ) : (
                <div className="space-y-3">
                  {filteredTransactions.map((tx) => {
                    const isIncome = tx.type === 'income';
                    return (
                      <article
                        key={tx.id}
                        className="rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={[
                              'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
                              isIncome
                                ? 'bg-status-approved-bg text-brand-700'
                                : 'bg-status-rejected-bg text-status-rejected-text',
                            ].join(' ')}
                          >
                            {isIncome ? (
                              <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />
                            ) : (
                              <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                            )}
                          </span>

                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="break-words text-base font-bold leading-snug text-ink-primary">
                              {formatTransactionTitle(tx.title)}
                            </h3>
                            <p className="text-sm text-ink-secondary">
                              {formatShortDate(tx.transaction_date)}
                            </p>
                            <p
                              className={[
                                'pt-0.5 text-lg font-extrabold',
                                isIncome ? 'text-brand-700' : 'text-red-700',
                              ].join(' ')}
                            >
                              {isIncome ? '+' : '-'}
                              {formatRupiah(tx.amount)}
                            </p>
                          </div>
                        </div>

                        {tx.receipt_url && (
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt(tx)}
                            className="mt-3.5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-brand-50 px-4 py-2.5 text-sm font-bold text-brand-700 transition-transform hover:bg-brand-100 active:scale-[0.98] cursor-pointer"
                          >
                            <Receipt className="h-5 w-5 shrink-0" aria-hidden="true" />
                            <span>Lihat Foto Struk Belanja</span>
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {privateResult ? (
                <section
                  aria-live="polite"
                  className="space-y-4 rounded-2xl border border-emerald-200 bg-surface p-5 shadow-xs"
                >
                  <div>
                    <p className="text-sm font-semibold text-brand-700">
                      RT {rt} / RW {rw}
                    </p>
                    <h2 className="mt-0.5 break-words text-xl font-extrabold text-ink-primary">
                      {privateResult.house_number} — {privateResult.resident_label}
                    </h2>
                  </div>

                  {/* Status Besar & Langsung Jelas */}
                  {(() => {
                    const activePayment = privatePaymentByMonth.get(periodMonth);
                    return activePayment ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-3.5 rounded-2xl bg-status-approved-bg p-4 text-status-approved-text">
                          <CheckCircle2 className="h-8 w-8 shrink-0" aria-hidden="true" />
                          <div>
                            <p className="text-lg font-extrabold">
                              {formatPeriodMonth(periodMonth)}: LUNAS
                            </p>
                            <p className="text-sm">
                              Dibayar {formatShortDate(activePayment.paid_at)}
                            </p>
                          </div>
                        </div>

                        <Button
                          variant="secondary"
                          fullWidth
                          onClick={() => {
                            const ok = downloadDuesReceiptPng({
                              houseNumber: privateResult.house_number,
                              residentLabel: privateResult.resident_label,
                              rt,
                              rw,
                              periodLabel: formatPeriodMonth(periodMonth),
                              periodCode: periodMonth,
                              amountFormatted: formatRupiah(
                                activePayment.amount || privateResult.monthly_dues_amount
                              ),
                              paidDateFormatted: formatShortDate(activePayment.paid_at),
                            });
                            if (ok) {
                              toast.success('Bukti pembayaran lunas disimpan sebagai gambar PNG!');
                            } else {
                              toast.error('Gagal membuat gambar kuitansi di browser ini.');
                            }
                          }}
                          leftIcon={<Download className="h-5 w-5 text-brand-600" aria-hidden="true" />}
                        >
                          Simpan Bukti Lunas (PNG)
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center gap-3.5 rounded-2xl bg-status-pending-bg p-4 text-status-pending-text">
                          <Clock className="h-8 w-8 shrink-0" aria-hidden="true" />
                          <div>
                            <p className="text-lg font-extrabold">
                              {formatPeriodMonth(periodMonth)}: BELUM TERCATAT
                            </p>
                            <p className="text-sm">
                              Iuran {formatRupiah(privateResult.monthly_dues_amount)} / bulan
                            </p>
                          </div>
                        </div>

                        {/* Info Rekening / QRIS & Konfirmasi Bayar ke Bendahara via WA */}
                        {paymentSettings && (
                          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-brand-50/70 p-4">
                            <div className="space-y-0.5">
                              <p className="flex items-center gap-2 text-sm font-extrabold text-ink-primary">
                                <Landmark
                                  className="h-4 w-4 shrink-0 text-brand-600"
                                  aria-hidden="true"
                                />
                                <span>Cara Bayar Iuran RT {rt} / RW {rw}</span>
                              </p>
                              <p className="text-xs font-medium text-ink-secondary">
                                Bendahara: {paymentSettings.treasurer_name}
                              </p>
                            </div>

                            {paymentSettings.account_number && (
                              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-surface p-3">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-ink-secondary">
                                    {paymentSettings.bank_name || 'Rekening Kas RT'}
                                  </p>
                                  <p className="truncate text-lg font-extrabold tracking-wide text-ink-primary">
                                    {paymentSettings.account_number}
                                  </p>
                                  {paymentSettings.account_holder && (
                                    <p className="truncate text-xs text-ink-secondary">
                                      a.n. {paymentSettings.account_holder}
                                    </p>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopyAccountNumber(
                                      paymentSettings.account_number ?? ''
                                    )
                                  }
                                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3 py-2 text-xs font-bold text-ink-primary hover:bg-slate-50 cursor-pointer"
                                >
                                  <Copy className="h-4 w-4 text-brand-600" aria-hidden="true" />
                                  <span>Salin</span>
                                </button>
                              </div>
                            )}

                            {paymentSettings.qris_image_url && (
                              <Button
                                variant="secondary"
                                fullWidth
                                onClick={() => setShowQrisModal(true)}
                                leftIcon={<QrCode className="h-5 w-5 text-brand-600" aria-hidden="true" />}
                              >
                                Lihat QRIS Kas RT
                              </Button>
                            )}

                            <a
                              href={buildPaymentConfirmationUrl({
                                treasurerPhone: paymentSettings.treasurer_whatsapp,
                                treasurerName: paymentSettings.treasurer_name,
                                houseNumber: privateResult.house_number,
                                residentLabel: privateResult.resident_label,
                                rt,
                                rw,
                                periodLabel: formatPeriodMonth(periodMonth),
                                amountFormatted: formatRupiah(
                                  privateResult.monthly_dues_amount
                                ),
                              })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-wa-500 px-4 py-2.5 text-center text-base font-bold text-white transition-transform hover:bg-wa-600 active:scale-[0.98]"
                            >
                              <WhatsAppIcon className="h-5 w-5 shrink-0" />
                              <span>Konfirmasi Bayar via WA</span>
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Riwayat 6 Bulan Terakhir (Font Besar & Lega) */}
                  <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
                    {periodOptions.map((opt) => {
                      const paid = privatePaymentByMonth.get(opt.value);
                      return (
                        <div
                          key={opt.value}
                          className="flex items-center justify-between gap-2 px-4 py-3 text-base"
                        >
                          <span className="font-semibold text-ink-primary">{opt.label}</span>
                          {paid ? (
                            <Badge variant="approved">Lunas</Badge>
                          ) : (
                            <Badge variant="neutral">Belum</Badge>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={() => {
                      setPrivateResult(null);
                      setCodeInput('');
                    }}
                  >
                    Tutup / Cek Rumah Lain
                  </Button>
                </section>
              ) : (
                <form
                  onSubmit={(e) => void handlePrivateCheck(e)}
                  noValidate
                  className="space-y-4 rounded-2xl border border-slate-200 bg-surface p-5 shadow-xs"
                >
                  <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                    <Lock className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                    <span>Hanya pemilik rumah yang dapat melihat status iurannya.</span>
                  </p>

                  {privateError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-status-rejected-bg p-3.5 text-sm font-semibold text-status-rejected-text"
                    >
                      {privateError}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="private-house-number"
                      className="block text-base font-bold text-ink-primary"
                    >
                      Nomor Rumah
                    </label>
                    <input
                      id="private-house-number"
                      type="text"
                      disabled={isCheckingPrivate}
                      value={houseInput}
                      onChange={(e) => {
                        setHouseInput(e.target.value);
                        setPrivateError(null);
                      }}
                      placeholder="Contoh: No. 01"
                      className="h-13 w-full rounded-xl border border-slate-300 bg-surface px-4 text-base font-medium text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="private-access-code"
                        className="block text-base font-bold text-ink-primary"
                      >
                        Kode Rumah (4 Angka)
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowCode((prev) => !prev)}
                        aria-label={showCode ? 'Sembunyikan angka kode' : 'Tampilkan angka kode'}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
                      >
                        {showCode ? (
                          <>
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                            <span>Sembunyikan</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-4 w-4" aria-hidden="true" />
                            <span>Lihat Angka</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Input PIN 4 Kotak Visual: jelas berapa digit sudah terisi & anti auto-zoom iOS */}
                    <div className="relative">
                      <div
                        className="grid grid-cols-4 gap-2.5"
                        aria-hidden="true"
                      >
                        {[0, 1, 2, 3].map((slot) => {
                          const char = codeInput[slot] ?? '';
                          const isCurrent =
                            isCodeFocused &&
                            (slot === codeInput.length ||
                              (codeInput.length === 4 && slot === 3));
                          return (
                            <div
                              key={slot}
                              className={[
                                'flex h-14 items-center justify-center rounded-xl border-2 text-2xl font-extrabold transition-all',
                                isCurrent
                                  ? 'border-brand-600 bg-brand-50/40 text-ink-primary ring-2 ring-brand-600/20'
                                  : char
                                    ? 'border-emerald-300 bg-surface text-ink-primary'
                                    : 'border-slate-300 bg-canvas text-slate-400',
                              ].join(' ')}
                            >
                              {char ? (
                                showCode ? (
                                  char
                                ) : (
                                  <span className="h-3 w-3 rounded-full bg-ink-primary" />
                                )
                              ) : (
                                <span className="text-base font-medium text-slate-300">–</span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <input
                        id="private-access-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={4}
                        disabled={isCheckingPrivate}
                        value={codeInput}
                        onFocus={() => setIsCodeFocused(true)}
                        onBlur={() => setIsCodeFocused(false)}
                        onChange={(e) => {
                          setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                          setPrivateError(null);
                        }}
                        aria-label="Masukkan 4 angka Kode Rumah dari Bendahara"
                        className="absolute inset-0 h-full w-full cursor-text text-base opacity-0"
                      />
                    </div>
                    <p className="text-xs font-medium text-slate-500">
                      Biasanya 4 digit terakhir nomor WhatsApp Anda yang tercatat di Bendahara.
                    </p>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    isLoading={isCheckingPrivate}
                    disabled={isCheckingPrivate || cooldownSeconds > 0}
                    leftIcon={<Search className="h-5 w-5" aria-hidden="true" />}
                  >
                    {isCheckingPrivate
                      ? 'Memeriksa...'
                      : cooldownSeconds > 0
                        ? `Tunggu ${cooldownSeconds} detik...`
                        : 'Cek Iuran Saya'}
                  </Button>

                  {/* Tombol Penyelamat Ramah Lansia bila lupa 4 digit Kode Rumah */}
                  {paymentSettings?.treasurer_whatsapp ? (
                    <a
                      href={buildForgotAccessCodeUrl({
                        treasurerPhone: paymentSettings.treasurer_whatsapp,
                        treasurerName: paymentSettings.treasurer_name,
                        rt,
                        rw,
                        houseNumberHint: houseInput,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-brand-50 px-4 py-2.5 text-center text-sm font-bold text-brand-700 transition-colors hover:bg-brand-100 active:scale-[0.98]"
                    >
                      <WhatsAppIcon className="h-4 w-4 shrink-0 text-wa-600" />
                      <span>Lupa Kode? Tanya Bendahara via WA</span>
                    </a>
                  ) : (
                    <p className="text-center text-sm font-medium text-slate-600">
                      Lupa kode 4 angka? Silakan hubungi Bendahara RT {rt} / RW {rw}.
                    </p>
                  )}
                </form>
              )}
            </div>
          )}
        </div>

        {/* Link singkat Bendahara */}
        <p className="mt-8 text-center text-sm text-ink-secondary">
          Bendahara RT?{' '}
          <Link to="/admin" className="font-bold text-brand-700 underline-offset-2 hover:underline">
            Buka Panel Bendahara
          </Link>
        </p>
      </main>

      {/* Bottom Sheet Ganti RT, RW & Bulan (Lega untuk Orang Tua) */}
      <BottomSheet
        isOpen={isFilterSheetOpen}
        onClose={() => setIsFilterSheetOpen(false)}
        title="Pilih RT, RW & Bulan"
        footer={
          <Button variant="primary" fullWidth onClick={handleApplyFilterSheet}>
            Tampilkan Kas RT {draftRt} / RW {draftRw}
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="kas-rw" className="block text-base font-bold text-ink-primary">
                Pilih RW
              </label>
              <div className="relative">
                <select
                  id="kas-rw"
                  value={draftRw}
                  onChange={(e) => {
                    const nextRw = e.target.value;
                    setDraftRw(nextRw);
                    const allowedRts = getRtOptionsForRw(nextRw);
                    if (!allowedRts.includes(draftRt)) {
                      setDraftRt(allowedRts[0] ?? '01');
                    }
                  }}
                  className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-surface pr-10 pl-3.5 text-base font-semibold text-ink-primary focus:border-brand-600 focus:outline-none"
                >
                  {RW_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      RW {item}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-ink-secondary" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="kas-rt" className="block text-base font-bold text-ink-primary">
                Pilih RT
              </label>
              <div className="relative">
                <select
                  id="kas-rt"
                  value={draftRt}
                  onChange={(e) => setDraftRt(e.target.value)}
                  className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-surface pr-10 pl-3.5 text-base font-semibold text-ink-primary focus:border-brand-600 focus:outline-none"
                >
                  {draftRtOptions.map((item) => (
                    <option key={item} value={item}>
                      RT {item}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-ink-secondary" />
              </div>
            </div>
          </div>

          {draftRwHint && (
            <p className="rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
              Kawasan RW {draftRw}: <strong>{draftRwHint}</strong>
            </p>
          )}

          <div className="space-y-1.5">
            <label htmlFor="kas-bulan" className="block text-base font-bold text-ink-primary">
              Pilih Bulan
            </label>
            <div className="relative">
              <select
                id="kas-bulan"
                value={draftPeriod}
                onChange={(e) => setDraftPeriod(e.target.value)}
                className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-surface pr-10 pl-3.5 text-base font-semibold text-ink-primary focus:border-brand-600 focus:outline-none"
              >
                {periodOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-ink-secondary" />
            </div>
          </div>
        </div>
      </BottomSheet>

      <ReceiptPreviewModal
        transaction={previewReceipt}
        onClose={() => setPreviewReceipt(null)}
      />

      {showQrisModal && paymentSettings?.qris_image_url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="QRIS Resmi Kas RT"
          onClick={() => setShowQrisModal(false)}
        >
          <div
            className="animate-sheet-up w-full max-w-sm overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
              <h2 className="text-base font-bold text-ink-primary">
                QRIS Kas RT {rt} / RW {rw}
              </h2>
              <button
                type="button"
                onClick={() => setShowQrisModal(false)}
                aria-label="Tutup QRIS"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="p-4">
              <img
                src={paymentSettings.qris_image_url}
                alt={`QRIS Kas RT ${rt} / RW ${rw}`}
                className="max-h-[60dvh] w-full rounded-xl object-contain bg-slate-100"
              />
              {paymentSettings.account_holder && (
                <p className="mt-3 text-center text-sm font-bold text-ink-primary">
                  {paymentSettings.account_holder}
                </p>
              )}
              <div className="mt-4">
                <Button variant="primary" fullWidth onClick={() => setShowQrisModal(false)}>
                  Tutup
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer Datar Tunggal Khusus Ruang Kas RT (100% Fokus Orang Tua — Bebas Menu UMKM) */}
      <nav
        aria-label="Navigasi kembali ke menu utama"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-surface px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-2px_12px_rgba(15,23,42,0.06)]"
      >
        <Link
          to="/"
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 py-2.5 text-base font-bold text-ink-primary transition-colors hover:bg-slate-50 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <ArrowLeft className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
          <span>Kembali ke Menu Utama</span>
        </Link>
      </nav>
    </MobileShell>
  );
}
