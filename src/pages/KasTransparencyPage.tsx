import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  HeartHandshake,
  Landmark,
  Lock,
  MapPin,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { KasCalendarPicker } from '../components/kas/KasCalendarPicker';
import { ReceiptPreviewModal } from '../components/kas/ReceiptPreviewModal';
import { MobileShell } from '../components/layout/MobileShell';
import { BottomSheet } from '../components/ui/BottomSheet';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon';
import { useKasData } from '../hooks/useKasData';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  CASH_CATEGORY_LABELS,
  formatDateWithWeekday,
  formatPeriodMonth,
  formatPeriodMonthShort,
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
  CashTransactionCategory,
  PrivateHouseholdDuesResult,
  RtCashTransaction,
} from '../types/database';

type KasTab = 'mutasi' | 'cek-pribadi';
type TxTypeFilter = 'all' | 'income' | 'expense';

function renderTransactionCategoryIcon(
  category: CashTransactionCategory,
  isIncome: boolean
) {
  const iconClass = 'h-5 w-5';
  switch (category) {
    case 'iuran_warga':
      return <Wallet className={iconClass} aria-hidden="true" />;
    case 'donasi_sumbangan':
    case 'sosial_kegiatan':
      return <HeartHandshake className={iconClass} aria-hidden="true" />;
    case 'kebersihan_sampah':
      return <Trash2 className={iconClass} aria-hidden="true" />;
    case 'keamanan_ronda':
      return <ShieldCheck className={iconClass} aria-hidden="true" />;
    case 'perbaikan_fasilitas':
      return <Wrench className={iconClass} aria-hidden="true" />;
    case 'operasional_rt':
      return <Receipt className={iconClass} aria-hidden="true" />;
    default:
      return isIncome ? (
        <ArrowDownLeft className={iconClass} aria-hidden="true" />
      ) : (
        <ArrowUpRight className={iconClass} aria-hidden="true" />
      );
  }
}

export function KasTransparencyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const savedRtRw = useMemo(() => getSavedRtRw(), []);

  const initialRw = RW_OPTIONS.includes(searchParams.get('rw') ?? '')
    ? (searchParams.get('rw') as string)
    : (savedRtRw?.rw ?? '04');
  const initialRt = /^\d{2}$/.test(searchParams.get('rt') ?? '')
    ? (searchParams.get('rt') as string)
    : (savedRtRw?.rt ?? '10');
  const initialDateParam = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.get('tgl') ?? '')
    ? (searchParams.get('tgl') as string)
    : null;
  const initialPeriod = initialDateParam
    ? initialDateParam.slice(0, 7)
    : /^\d{4}-\d{2}$/.test(searchParams.get('bulan') ?? '')
      ? (searchParams.get('bulan') as string)
      : getCurrentPeriodMonth();

  const [rw, setRw] = useState<string>(initialRw);
  const [rt, setRt] = useState<string>(initialRt);
  const [periodMonth, setPeriodMonth] = useState<string>(initialPeriod);
  const [selectedDate, setSelectedDate] = useState<string | null>(initialDateParam);

  // Bottom Sheet pemilih Wilayah RT / RW & Kalender
  const [isRegionSheetOpen, setIsRegionSheetOpen] = useState<boolean>(false);
  const [isCalendarSheetOpen, setIsCalendarSheetOpen] = useState<boolean>(false);
  const [draftRw, setDraftRw] = useState<string>(initialRw);
  const [draftRt, setDraftRt] = useState<string>(initialRt);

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
  const activeRwHint = getRwAreaHint(rw);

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

  const syncUrlParams = useCallback(
    (nextRw: string, nextRt: string, nextPeriod: string, nextDate: string | null, nextTab: KasTab) => {
      const next = new URLSearchParams();
      next.set('rw', nextRw);
      next.set('rt', nextRt);
      next.set('bulan', nextPeriod);
      if (nextDate) next.set('tgl', nextDate);
      if (nextTab === 'cek-pribadi') next.set('tab', 'cek-pribadi');
      setSearchParams(next, { replace: true });
    },
    [setSearchParams]
  );

  const handleOpenRegionSheet = () => {
    setDraftRw(rw);
    setDraftRt(rt);
    setIsRegionSheetOpen(true);
  };

  const handleApplyRegionSheet = () => {
    const rtChanged = draftRw !== rw || draftRt !== rt;
    setRw(draftRw);
    setRt(draftRt);
    saveRtRw(draftRw, draftRt);
    if (rtChanged) {
      setPrivateResult(null);
      setPrivateError(null);
      setFailedAttempts(0);
      setCooldownSeconds(0);
      toast.success(`RT ${draftRt} / RW ${draftRw} diingat untuk kunjungan berikutnya`);
    }
    syncUrlParams(draftRw, draftRt, periodMonth, selectedDate, activeTab);
    setIsRegionSheetOpen(false);
  };

  const handleCalendarChange = useCallback(
    (nextPeriod: string, nextDate: string | null) => {
      setPeriodMonth(nextPeriod);
      setSelectedDate(nextDate);
      syncUrlParams(rw, rt, nextPeriod, nextDate, activeTab);
    },
    [rw, rt, activeTab, syncUrlParams]
  );

  const handleTabChange = (nextTab: KasTab) => {
    setActiveTab(nextTab);
    syncUrlParams(rw, rt, periodMonth, selectedDate, nextTab);
  };

  const handleShareKasLink = useCallback(async () => {
    const query = selectedDate
      ? `rw=${rw}&rt=${rt}&bulan=${periodMonth}&tgl=${selectedDate}`
      : `rw=${rw}&rt=${rt}&bulan=${periodMonth}`;
    const url = `${window.location.origin}/kas?${query}`;
    const shareTitle = `Laporan Kas RT ${rt} / RW ${rw} — ${formatPeriodMonth(periodMonth)}`;

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: `Pantau saldo & mutasi kas RT ${rt} / RW ${rw} ${KELURAHAN_PROFILE.name}:`,
          url,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      toast.success(`Link Kas RT ${rt} / RW ${rw} berhasil disalin!`);
    } catch {
      toast.error('Gagal menyalin link laporan kas.');
    }
  }, [rw, rt, periodMonth, selectedDate]);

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

  // Daftar transaksi tersaring oleh tanggal spesifik (bila warga memilih 1 hari di kalender)
  const dateScopedTransactions = useMemo(() => {
    if (!selectedDate) return periodTransactions;
    return periodTransactions.filter((tx) => tx.transaction_date.startsWith(selectedDate));
  }, [periodTransactions, selectedDate]);

  const txTypeCounts = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of dateScopedTransactions) {
      if (tx.type === 'income') income += 1;
      else expense += 1;
    }
    return { all: dateScopedTransactions.length, income, expense };
  }, [dateScopedTransactions]);

  const filteredTransactions = useMemo(() => {
    if (txTypeFilter === 'all') return dateScopedTransactions;
    return dateScopedTransactions.filter((tx) => tx.type === txTypeFilter);
  }, [dateScopedTransactions, txTypeFilter]);

  // Pengelompokan mutasi per tanggal bergaya buku rekening / mobile banking
  const groupedTransactions = useMemo(() => {
    const groups: Array<{ dateKey: string; items: RtCashTransaction[] }> = [];
    const byDate = new Map<string, RtCashTransaction[]>();

    for (const tx of filteredTransactions) {
      const dateKey = tx.transaction_date.slice(0, 10);
      const list = byDate.get(dateKey);
      if (list) {
        list.push(tx);
      } else {
        const nextList = [tx];
        byDate.set(dateKey, nextList);
        groups.push({ dateKey, items: nextList });
      }
    }
    return groups;
  }, [filteredTransactions]);

  const compliancePercent =
    totalHouseholdsCount > 0 ? Math.round((paidCount / totalHouseholdsCount) * 100) : 0;
  const periodNetFlow = periodIncome - periodExpense;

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
      <div className="flex min-h-dvh flex-col bg-canvas">
        {/* 1. Header Fintech Bersih & Berwibawa */}
        <header className="relative overflow-hidden rounded-b-[32px] bg-gradient-to-br from-[#047857] via-[#059669] to-[#0D9488] px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16 text-white">
          <div
            className="pointer-events-none absolute -top-12 -right-10 h-44 w-44 rounded-full bg-white/10"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-16 -left-12 h-40 w-40 rounded-full bg-emerald-300/15"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold tracking-wide text-emerald-50">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <span>Transparansi Bermartabat</span>
              </span>

              <h1 className="mt-2 truncate text-xl font-extrabold tracking-tight text-white min-[375px]:text-2xl">
                Kas RT {rt} / RW {rw}
              </h1>

              <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium text-emerald-100">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-200" aria-hidden="true" />
                <span className="truncate">
                  {KELURAHAN_PROFILE.name}
                  {activeRwHint ? ` · ${activeRwHint}` : ''}
                </span>
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={handleOpenRegionSheet}
                className="inline-flex min-h-10 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-brand-700 shadow-xs transition-transform hover:bg-emerald-50 active:scale-95 min-[375px]:px-3.5 cursor-pointer"
              >
                <span>Ganti RT</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => void handleShareKasLink()}
                aria-label="Bagikan atau salin tautan laporan kas RT"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 active:scale-95 cursor-pointer"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* 2. Kartu Rekening Saldo Utama Bergaya Mobile Banking */}
        <section
          aria-label="Ringkasan saldo kas RT"
          className="relative z-20 -mt-11 mx-4 rounded-3xl border border-slate-200/90 bg-surface p-5 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.12)]"
        >
          {isLoading ? (
            <div className="space-y-4" role="status" aria-label="Memuat ringkasan saldo kas">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-6 w-24 rounded-full" />
              </div>
              <Skeleton className="h-10 w-52" />
              <div className="grid grid-cols-2 gap-3">
                <Skeleton className="h-[72px] w-full rounded-2xl" />
                <Skeleton className="h-[72px] w-full rounded-2xl" />
              </div>
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ) : (
            <div className="space-y-4">
              {/* Baris Saldo Total */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                    Total Saldo Kas RT
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsCalendarSheetOpen(true)}
                    aria-label="Pilih bulan atau tanggal laporan kas lewat kalender"
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 transition-colors hover:bg-brand-100 active:scale-95 cursor-pointer"
                  >
                    <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{formatPeriodMonthShort(periodMonth)}</span>
                    <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </button>
                </div>

                <p className="mt-1.5 truncate text-[28px] font-extrabold leading-none tracking-tight text-ink-primary tabular-nums min-[360px]:text-[34px]">
                  {formatRupiah(totalBalance)}
                </p>

                <p className="mt-2 text-xs font-semibold text-slate-500 tabular-nums">
                  Arus kas {formatPeriodMonth(periodMonth)}:{' '}
                  <span
                    className={
                      periodNetFlow >= 0
                        ? 'font-bold text-brand-700'
                        : 'font-bold text-rose-700'
                    }
                  >
                    {periodNetFlow >= 0 ? '+' : ''}
                    {formatRupiah(periodNetFlow)}
                  </span>
                </p>
              </div>

              {/* 2 Metrik Pemasukan & Pengeluaran Bulan Ini */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3">
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                      <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="truncate text-[11px] font-bold tracking-wide text-emerald-900 uppercase">
                      Masuk
                    </span>
                  </div>
                  <p className="mt-2 truncate text-[15px] font-extrabold text-brand-700 tabular-nums min-[375px]:text-base">
                    +{formatRupiah(periodIncome)}
                  </p>
                </div>

                <div className="min-w-0 rounded-2xl border border-rose-100 bg-rose-50/60 p-3">
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white">
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="truncate text-[11px] font-bold tracking-wide text-rose-900 uppercase">
                      Keluar
                    </span>
                  </div>
                  <p className="mt-2 truncate text-[15px] font-extrabold text-rose-700 tabular-nums min-[375px]:text-base">
                    -{formatRupiah(periodExpense)}
                  </p>
                </div>
              </div>

              {/* Progres Partisipasi Iuran Warga (Tanpa Membuka Identitas Individu) */}
              <div className="space-y-2 border-t border-slate-100 pt-3.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-ink-primary">
                    Partisipasi Iuran ({formatPeriodMonthShort(periodMonth)})
                  </span>
                  <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-extrabold text-brand-700 tabular-nums">
                    {compliancePercent}%
                  </span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-600 to-emerald-400 transition-all duration-300"
                    style={{ width: `${compliancePercent}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                  <span>
                    <strong className="text-ink-primary">{paidCount}</strong> dari{' '}
                    <strong className="text-ink-primary">{totalHouseholdsCount}</strong> rumah lunas
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Nama privat</span>
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 3. Konten Utama */}
        <main className="flex-1 px-4 pt-5 pb-24">
          {/* Segmented Control 2 Tab Besar */}
          <div
            role="tablist"
            aria-label="Menu kas dan iuran RT"
            className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-surface p-1.5 shadow-[0_1px_4px_rgba(15,23,42,0.03)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'mutasi'}
              onClick={() => handleTabChange('mutasi')}
              className={[
                'inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-extrabold transition-all min-[375px]:gap-2 min-[375px]:text-sm cursor-pointer',
                activeTab === 'mutasi'
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-ink-primary',
              ].join(' ')}
            >
              <Receipt className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Mutasi Kas</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cek-pribadi'}
              onClick={() => handleTabChange('cek-pribadi')}
              className={[
                'inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-extrabold transition-all min-[375px]:gap-2 min-[375px]:text-sm cursor-pointer',
                activeTab === 'cek-pribadi'
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-ink-primary',
              ].join(' ')}
            >
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Cek Iuran Saya</span>
            </button>
          </div>

          <div className="mt-4">
            {isLoading ? (
              <div className="space-y-3" role="status" aria-label="Memuat catatan kas">
                <Skeleton className="h-14 w-full rounded-2xl" />
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-surface p-4">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex items-center gap-3 py-1">
                      <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-1/3" />
                      </div>
                      <Skeleton className="h-5 w-20" />
                    </div>
                  ))}
                </div>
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
              <div className="space-y-4">
                {/* Kontrol Kalender Form Profesional (Klik tombol → Kalender Tanggal & Bulan/Tahun) */}
                <div className="flex items-stretch gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCalendarSheetOpen(true)}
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
                      onClick={() => handleCalendarChange(periodMonth, null)}
                      aria-label="Tampilkan semua tanggal di bulan ini"
                      title="Kembali ke semua tanggal bulan ini"
                      className="inline-flex min-h-13 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-surface text-slate-600 shadow-[0_1px_4px_rgba(15,23,42,0.04)] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:scale-95 cursor-pointer"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Filter Jenis Mutasi dengan Jumlah Item */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: 'all', label: 'Semua', count: txTypeCounts.all },
                      { key: 'income', label: 'Masuk', count: txTypeCounts.income },
                      { key: 'expense', label: 'Keluar', count: txTypeCounts.expense },
                    ] as const
                  ).map((chip) => {
                    const isActive = txTypeFilter === chip.key;
                    return (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => setTxTypeFilter(chip.key)}
                        className={[
                          'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors min-[375px]:text-sm cursor-pointer',
                          isActive
                            ? 'border-brand-600 bg-brand-50 text-brand-700'
                            : 'border-slate-200 bg-surface text-slate-600 hover:bg-slate-50',
                        ].join(' ')}
                      >
                        <span>{chip.label}</span>
                        <span
                          className={[
                            'rounded-full px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums',
                            isActive
                              ? 'bg-brand-600 text-white'
                              : 'bg-slate-100 text-slate-500',
                          ].join(' ')}
                        >
                          {chip.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Daftar Mutasi Dikelompokkan per Tanggal (Gaya Buku Rekening Bank) */}
                {groupedTransactions.length === 0 ? (
                  <section className="rounded-2xl border border-slate-200 bg-surface p-6 text-center shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                      <CalendarDays className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <p className="mt-3 text-base font-extrabold text-ink-primary">
                      {selectedDate
                        ? `Belum ada mutasi pada ${formatShortDate(selectedDate)}`
                        : `Belum ada mutasi di ${formatPeriodMonth(periodMonth)}`}
                    </p>
                    <p className="mt-1 text-sm text-ink-secondary">
                      {selectedDate
                        ? 'Pilih tanggal bertanda titik di kalender atau lihat seluruh bulan.'
                        : 'Ketuk tombol kalender di atas untuk memilih bulan atau tanggal lain.'}
                    </p>

                    {selectedDate && (
                      <div className="mt-4">
                        <Button
                          variant="secondary"
                          fullWidth
                          onClick={() => handleCalendarChange(periodMonth, null)}
                        >
                          Tampilkan Semua {formatPeriodMonth(periodMonth)}
                        </Button>
                      </div>
                    )}
                  </section>
                ) : (
                  <div className="space-y-4">
                    {groupedTransactions.map((group) => (
                      <section key={group.dateKey} aria-label={formatDateWithWeekday(group.dateKey)}>
                        <div className="mb-2 flex items-center justify-between gap-2 px-1">
                          <h2 className="text-xs font-extrabold tracking-wide text-slate-600 uppercase">
                            {formatDateWithWeekday(group.dateKey)}
                          </h2>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {group.items.length} mutasi
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/90 bg-surface shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                          {group.items.map((tx) => {
                            const isIncome = tx.type === 'income';
                            return (
                              <article key={tx.id} className="p-3.5 min-[375px]:p-4">
                                <div className="flex items-start gap-3">
                                  <span
                                    className={[
                                      'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                                      isIncome
                                        ? 'bg-emerald-50 text-brand-700'
                                        : 'bg-rose-50 text-rose-600',
                                    ].join(' ')}
                                  >
                                    {renderTransactionCategoryIcon(tx.category, isIncome)}
                                  </span>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <h3 className="min-w-0 break-words text-sm font-bold leading-snug text-ink-primary min-[375px]:text-[15px]">
                                        {formatTransactionTitle(tx.title)}
                                      </h3>
                                      <p
                                        className={[
                                          'shrink-0 text-right text-sm font-extrabold tabular-nums min-[375px]:text-[15px]',
                                          isIncome ? 'text-brand-700' : 'text-rose-700',
                                        ].join(' ')}
                                      >
                                        {isIncome ? '+' : '-'}
                                        {formatRupiah(tx.amount)}
                                      </p>
                                    </div>

                                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                        {CASH_CATEGORY_LABELS[tx.category]}
                                      </span>

                                      {tx.receipt_url && (
                                        <button
                                          type="button"
                                          onClick={() => setPreviewReceipt(tx)}
                                          className="inline-flex min-h-8 items-center gap-1 rounded-full border border-emerald-200 bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700 transition-colors hover:bg-brand-100 active:scale-95 cursor-pointer"
                                        >
                                          <Receipt className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                          <span>Lihat Struk</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {privateResult ? (
                  <section
                    aria-live="polite"
                    className="overflow-hidden rounded-3xl border border-emerald-200 bg-surface shadow-[0_6px_24px_-8px_rgba(5,150,105,0.16)]"
                  >
                    {/* Header Identitas Rumah */}
                    <div className="border-b border-slate-100 bg-emerald-50/50 px-5 py-4">
                      <p className="text-xs font-bold tracking-wide text-brand-700 uppercase">
                        Kartu Iuran Privat · RT {rt} / RW {rw}
                      </p>
                      <h2 className="mt-1 break-words text-lg font-extrabold text-ink-primary min-[375px]:text-xl">
                        {privateResult.house_number} — {privateResult.resident_label}
                      </h2>
                    </div>

                    <div className="space-y-4 p-5">
                      {/* Status Bulan Aktif */}
                      {(() => {
                        const activePayment = privatePaymentByMonth.get(periodMonth);
                        return activePayment ? (
                          <div className="space-y-3">
                            <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-200 bg-status-approved-bg p-4 text-status-approved-text">
                              <CheckCircle2 className="h-9 w-9 shrink-0 text-brand-600" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-bold tracking-wide uppercase">
                                  {formatPeriodMonth(periodMonth)}
                                </p>
                                <p className="text-lg font-extrabold leading-tight">
                                  LUNAS TERCATAT
                                </p>
                                <p className="mt-0.5 text-xs font-semibold">
                                  {formatRupiah(
                                    activePayment.amount || privateResult.monthly_dues_amount
                                  )}{' '}
                                  · {formatShortDate(activePayment.paid_at)}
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
                            <div className="flex items-center gap-3.5 rounded-2xl border border-amber-200 bg-status-pending-bg p-4 text-status-pending-text">
                              <Clock className="h-9 w-9 shrink-0" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-bold tracking-wide uppercase">
                                  {formatPeriodMonth(periodMonth)}
                                </p>
                                <p className="text-lg font-extrabold leading-tight">
                                  BELUM TERCATAT
                                </p>
                                <p className="mt-0.5 text-xs font-semibold">
                                  Iuran {formatRupiah(privateResult.monthly_dues_amount)} / bulan
                                </p>
                              </div>
                            </div>

                            {/* Info Rekening / QRIS & Konfirmasi Bayar ke Bendahara via WA */}
                            {paymentSettings && (
                              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-brand-50/60 p-4">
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
                                      <p className="truncate text-lg font-extrabold tracking-wide text-ink-primary tabular-nums">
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
                                    leftIcon={
                                      <QrCode className="h-5 w-5 text-brand-600" aria-hidden="true" />
                                    }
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

                      {/* Grid Riwayat 6 Bulan Terakhir (2 Kolom Kompak & Langsung Terbaca) */}
                      <div className="space-y-2">
                        <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                          Riwayat 6 Bulan Terakhir
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {periodOptions.map((opt) => {
                            const paid = privatePaymentByMonth.get(opt.value);
                            return (
                              <div
                                key={opt.value}
                                className={[
                                  'flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2.5',
                                  paid
                                    ? 'border-emerald-200 bg-emerald-50/50'
                                    : 'border-slate-200 bg-canvas',
                                ].join(' ')}
                              >
                                <span className="truncate text-xs font-bold text-ink-primary">
                                  {formatPeriodMonthShort(opt.value)}
                                </span>
                                {paid ? (
                                  <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-extrabold text-brand-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Lunas</span>
                                  </span>
                                ) : (
                                  <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                                    Belum
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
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
                    </div>
                  </section>
                ) : (
                  <form
                    onSubmit={(e) => void handlePrivateCheck(e)}
                    noValidate
                    className="space-y-4 rounded-3xl border border-slate-200/90 bg-surface p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)]"
                  >
                    <div className="flex items-center gap-3 rounded-2xl bg-brand-50/70 p-3.5">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white"
                        aria-hidden="true"
                      >
                        <Lock className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-ink-primary">
                          Cek Iuran Rumah Anda (Privat)
                        </p>
                        <p className="text-xs font-medium text-emerald-800">
                          Hanya terbuka dengan Nomor Rumah &amp; Kode 4 angka milik Anda.
                        </p>
                      </div>
                    </div>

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
                        className="block text-sm font-bold text-ink-primary"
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
                        placeholder="Contoh: No. 01 atau 01"
                        className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-4 text-base font-medium text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="private-access-code"
                          className="block text-sm font-bold text-ink-primary"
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
                        <div className="grid grid-cols-4 gap-2.5" aria-hidden="true">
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
                      <p className="text-center text-xs font-medium text-slate-500">
                        Lupa kode 4 angka? Silakan hubungi Bendahara RT {rt} / RW {rw}.
                      </p>
                    )}
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Link singkat Bendahara */}
          <p className="mt-8 text-center text-xs font-medium text-slate-500">
            Pengurus atau Bendahara RT?{' '}
            <Link
              to="/admin"
              className="font-bold text-brand-700 underline-offset-2 hover:underline"
            >
              Buka Panel Bendahara
            </Link>
          </p>
        </main>
      </div>

      {/* Kalender Interaktif Tunggal (Dapat dibuka dari tombol form Mutasi maupun pil bulan di Kartu Saldo) */}
      <KasCalendarPicker
        hideTrigger
        isOpen={isCalendarSheetOpen}
        onOpenChange={setIsCalendarSheetOpen}
        periodMonth={periodMonth}
        selectedDate={selectedDate}
        transactions={periodTransactions}
        onChange={handleCalendarChange}
      />

      {/* Bottom Sheet Pilih Wilayah RT / RW (Terpisah Bersih dari Kalender) */}
      <BottomSheet
        isOpen={isRegionSheetOpen}
        onClose={() => setIsRegionSheetOpen(false)}
        title="Pilih Wilayah RT & RW"
        footer={
          <Button variant="primary" fullWidth onClick={handleApplyRegionSheet}>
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
                className="max-h-[60dvh] w-full rounded-xl bg-slate-100 object-contain"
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
