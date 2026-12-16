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
  ChevronRight,
  ChevronUp,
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
import { ExpenseBreakdownCard } from '../components/kas/ExpenseBreakdownCard';
import { KasCalendarPicker } from '../components/kas/KasCalendarPicker';
import { TransactionDetailSheet } from '../components/kas/TransactionDetailSheet';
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
type TxTypeFilter = 'all' | 'income' | 'expense' | 'receipt';

interface DailyTransactionGroup {
  dateKey: string;
  items: RtCashTransaction[];
  bundledDues: RtCashTransaction[];
  standaloneItems: RtCashTransaction[];
  dailyIncome: number;
  dailyExpense: number;
}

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

  // Sheet modal & kontrol tampilan
  const [isRegionSheetOpen, setIsRegionSheetOpen] = useState<boolean>(false);
  const [isCalendarSheetOpen, setIsCalendarSheetOpen] = useState<boolean>(false);
  const [isPaymentInfoOpen, setIsPaymentInfoOpen] = useState<boolean>(false);
  const [draftRw, setDraftRw] = useState<string>(initialRw);
  const [draftRt, setDraftRt] = useState<string>(initialRt);

  const initialTab: KasTab =
    searchParams.get('tab') === 'cek-pribadi' ? 'cek-pribadi' : 'mutasi';

  const [activeTab, setActiveTab] = useState<KasTab>(initialTab);
  const [txTypeFilter, setTxTypeFilter] = useState<TxTypeFilter>('all');
  const [selectedExpenseCategory, setSelectedExpenseCategory] =
    useState<CashTransactionCategory | null>(null);
  const [isTxSearchOpen, setIsTxSearchOpen] = useState<boolean>(false);
  const [txSearchQuery, setTxSearchQuery] = useState<string>('');
  const [expandedDuesDates, setExpandedDuesDates] = useState<Record<string, boolean>>({});
  const [selectedTransaction, setSelectedTransaction] = useState<RtCashTransaction | null>(null);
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
    (
      nextRw: string,
      nextRt: string,
      nextPeriod: string,
      nextDate: string | null,
      nextTab: KasTab
    ) => {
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
      setSelectedExpenseCategory(null);
      toast.success(`RT ${draftRt} / RW ${draftRw} diingat untuk kunjungan berikutnya`);
    }
    syncUrlParams(draftRw, draftRt, periodMonth, selectedDate, activeTab);
    setIsRegionSheetOpen(false);
  };

  const handleCalendarChange = useCallback(
    (nextPeriod: string, nextDate: string | null) => {
      setPeriodMonth(nextPeriod);
      setSelectedDate(nextDate);
      setSelectedExpenseCategory(null);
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

  // Daftar mutasi dalam rentang tanggal/bulan terpilih
  const dateScopedTransactions = useMemo(() => {
    if (!selectedDate) return periodTransactions;
    return periodTransactions.filter((tx) => tx.transaction_date.startsWith(selectedDate));
  }, [periodTransactions, selectedDate]);

  const txTypeCounts = useMemo(() => {
    let income = 0;
    let expense = 0;
    let receipt = 0;
    for (const tx of dateScopedTransactions) {
      if (tx.type === 'income') income += 1;
      else expense += 1;
      if (tx.receipt_url) receipt += 1;
    }
    return { all: dateScopedTransactions.length, income, expense, receipt };
  }, [dateScopedTransactions]);

  const filteredTransactions = useMemo(() => {
    const keyword = txSearchQuery.trim().toLowerCase();

    return dateScopedTransactions.filter((tx) => {
      if (txTypeFilter === 'income' && tx.type !== 'income') return false;
      if (txTypeFilter === 'expense' && tx.type !== 'expense') return false;
      if (txTypeFilter === 'receipt' && !tx.receipt_url) return false;
      if (selectedExpenseCategory && (tx.type !== 'expense' || tx.category !== selectedExpenseCategory)) {
        return false;
      }
      if (keyword) {
        const hay = `${formatTransactionTitle(tx.title)} ${CASH_CATEGORY_LABELS[tx.category]} ${tx.note ?? ''}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });
  }, [dateScopedTransactions, txTypeFilter, selectedExpenseCategory, txSearchQuery]);

  // Pengelompokan mutasi per tanggal + ringkasan harian + pengelompokan cerdas setoran iuran kembar
  const groupedTransactions = useMemo<DailyTransactionGroup[]>(() => {
    const byDate = new Map<string, RtCashTransaction[]>();
    const orderedKeys: string[] = [];

    for (const tx of filteredTransactions) {
      const dateKey = tx.transaction_date.slice(0, 10);
      const list = byDate.get(dateKey);
      if (list) {
        list.push(tx);
      } else {
        byDate.set(dateKey, [tx]);
        orderedKeys.push(dateKey);
      }
    }

    const shouldBundleDues =
      txSearchQuery.trim() === '' &&
      selectedExpenseCategory === null &&
      txTypeFilter !== 'expense' &&
      txTypeFilter !== 'receipt';

    return orderedKeys.map((dateKey) => {
      const items = byDate.get(dateKey) ?? [];
      let dailyIncome = 0;
      let dailyExpense = 0;
      const duesItems: RtCashTransaction[] = [];
      const otherItems: RtCashTransaction[] = [];

      for (const tx of items) {
        if (tx.type === 'income') dailyIncome += tx.amount;
        else dailyExpense += tx.amount;

        if (shouldBundleDues && tx.type === 'income' && tx.category === 'iuran_warga' && !tx.receipt_url) {
          duesItems.push(tx);
        } else {
          otherItems.push(tx);
        }
      }

      // Kelompokkan hanya bila ada >= 3 setoran iuran di hari yang sama agar daftar tidak bising
      if (duesItems.length >= 3) {
        return {
          dateKey,
          items,
          bundledDues: duesItems,
          standaloneItems: otherItems,
          dailyIncome,
          dailyExpense,
        };
      }

      return {
        dateKey,
        items,
        bundledDues: [],
        standaloneItems: items,
        dailyIncome,
        dailyExpense,
      };
    });
  }, [filteredTransactions, txSearchQuery, selectedExpenseCategory, txTypeFilter]);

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

  const activePeriodSummaryLabel = selectedDate
    ? formatShortDate(selectedDate)
    : formatPeriodMonth(periodMonth);

  return (
    <MobileShell>
      <div className="flex min-h-dvh flex-col bg-canvas">
        {/* 1. Header Fintech Ringkas & Hemat Ruang (Above-the-Fold Lega) */}
        <header className="relative overflow-hidden rounded-b-[28px] bg-gradient-to-br from-[#047857] to-[#059669] px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-12 text-white">
          <div
            className="pointer-events-none absolute -top-12 -right-8 h-36 w-36 rounded-full bg-white/10"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleOpenRegionSheet}
              aria-label="Ganti wilayah RT dan RW"
              className="group flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-2xl py-1 pr-2 text-left transition-opacity active:opacity-80 cursor-pointer"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-amber-300"
                aria-hidden="true"
              >
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-lg font-extrabold leading-tight tracking-tight text-white min-[375px]:text-xl">
                  <span className="truncate">
                    Kas RT {rt} / RW {rw}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-emerald-100" aria-hidden="true" />
                </span>
                <span className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium text-emerald-100">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-200" aria-hidden="true" />
                  <span className="truncate">
                    {KELURAHAN_PROFILE.name}
                    {activeRwHint ? ` · ${activeRwHint}` : ''}
                  </span>
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareKasLink()}
              aria-label="Bagikan tautan laporan kas RT"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white transition-colors hover:bg-white/25 active:scale-95 cursor-pointer"
            >
              <Share2 className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* 2. Kartu Rekening Utama Ala Bank Jago / blu (Saldo Fokus + Arus Kas Ringkas) */}
        <section
          aria-label="Ringkasan saldo kas RT"
          className="relative z-20 -mt-8 mx-4 rounded-3xl border border-slate-200 bg-surface p-4 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.11)] min-[375px]:p-5"
        >
          {isLoading ? (
            <div className="space-y-3.5" role="status" aria-label="Memuat ringkasan saldo kas">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-8 w-24 rounded-full" />
              </div>
              <Skeleton className="h-10 w-52" />
              <Skeleton className="h-16 w-full rounded-2xl" />
              <Skeleton className="h-6 w-full rounded-full" />
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Baris Atas: Label Saldo + Pil Kalender Cepat */}
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold tracking-wide text-slate-600 uppercase">
                  Total Saldo Kas RT
                </p>
                <button
                  type="button"
                  onClick={() => setIsCalendarSheetOpen(true)}
                  aria-label="Pilih periode bulan atau tanggal di kalender"
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700 transition-colors hover:bg-brand-100 active:scale-95 cursor-pointer"
                >
                  <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{formatPeriodMonthShort(periodMonth)}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>

              {/* Nominal Utama Besar & Tegas (Ramah Mata Senior) */}
              <p className="truncate text-[30px] font-extrabold leading-none tracking-tight text-ink-primary tabular-nums min-[375px]:text-[34px]">
                {formatRupiah(totalBalance)}
              </p>

              {/* Strip Arus Kas Masuk / Keluar Bulan Ini (Ringkas & Kontras Tinggi) */}
              <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-2xl border border-slate-200/80 bg-canvas">
                <div className="min-w-0 px-3 py-2.5">
                  <p className="flex items-center gap-1 text-xs font-bold text-slate-600">
                    <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden="true" />
                    <span className="truncate">Masuk</span>
                  </p>
                  <p className="mt-0.5 truncate text-sm font-extrabold text-brand-700 tabular-nums min-[375px]:text-base">
                    +{formatRupiah(periodIncome)}
                  </p>
                </div>

                <div className="min-w-0 px-3 py-2.5">
                  <p className="flex items-center gap-1 text-xs font-bold text-slate-600">
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                    <span className="truncate">Keluar</span>
                  </p>
                  <p className="mt-0.5 truncate text-sm font-extrabold text-rose-700 tabular-nums min-[375px]:text-base">
                    -{formatRupiah(periodExpense)}
                  </p>
                </div>
              </div>

              {/* Strip Partisipasi Iuran Warga (1 Baris Jelas + Progress Bar) */}
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-slate-700">
                    Iuran Lunas:{' '}
                    <strong className="text-ink-primary">
                      {paidCount} / {totalHouseholdsCount} rumah
                    </strong>
                  </span>
                  <span className="font-extrabold text-brand-700 tabular-nums">
                    {compliancePercent}%
                  </span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-brand-600 transition-all duration-300"
                    style={{ width: `${compliancePercent}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 3. Bar Aksi Cepat 3 Ikon Ala Livin' / Jago / Flip (Paling Mudah Dipahami Orang Tua) */}
        <nav
          aria-label="Menu cepat kas dan iuran RT"
          className="mx-4 mt-4 grid grid-cols-3 gap-2.5"
        >
          <button
            type="button"
            onClick={() => handleTabChange('mutasi')}
            aria-pressed={activeTab === 'mutasi'}
            className={[
              'flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all active:scale-[0.97] cursor-pointer',
              activeTab === 'mutasi'
                ? 'border-brand-600 bg-brand-50/80 text-brand-700 shadow-xs'
                : 'border-slate-200 bg-surface text-ink-primary hover:bg-slate-50',
            ].join(' ')}
          >
            <span
              className={[
                'flex h-10 w-10 items-center justify-center rounded-xl',
                activeTab === 'mutasi'
                  ? 'bg-brand-600 text-white'
                  : 'bg-emerald-50 text-brand-700',
              ].join(' ')}
            >
              <Receipt className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-extrabold leading-tight">Mutasi Kas</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('cek-pribadi')}
            aria-pressed={activeTab === 'cek-pribadi'}
            className={[
              'flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all active:scale-[0.97] cursor-pointer',
              activeTab === 'cek-pribadi'
                ? 'border-brand-600 bg-brand-50/80 text-brand-700 shadow-xs'
                : 'border-slate-200 bg-surface text-ink-primary hover:bg-slate-50',
            ].join(' ')}
          >
            <span
              className={[
                'flex h-10 w-10 items-center justify-center rounded-xl',
                activeTab === 'cek-pribadi'
                  ? 'bg-brand-600 text-white'
                  : 'bg-blue-50 text-blue-700',
              ].join(' ')}
            >
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-extrabold leading-tight">Cek Iuran Saya</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPaymentInfoOpen(true)}
            className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-surface p-2.5 text-center text-ink-primary transition-all hover:border-amber-300 hover:bg-amber-50/40 active:scale-[0.97] cursor-pointer"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <Landmark className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-extrabold leading-tight">Info Bayar</span>
          </button>
        </nav>

        {/* 4. Konten Utama */}
        <main className="flex-1 px-4 pt-4 pb-[calc(6.25rem+env(safe-area-inset-bottom))]">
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
              {/* Bar Kalender Form + Tombol Cari Mutasi */}
              <div className="space-y-2.5">
                <div className="flex items-stretch gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCalendarSheetOpen(true)}
                    aria-label="Buka kalender untuk memilih tanggal atau bulan laporan kas"
                    className="group flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-surface px-3.5 py-2 text-left shadow-[0_1px_4px_rgba(15,23,42,0.04)] transition-all hover:border-brand-600/50 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-brand-600 cursor-pointer"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-100"
                      aria-hidden="true"
                    >
                      <CalendarDays className="h-5 w-5" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-slate-600">
                        {selectedDate ? 'Tanggal Dipilih' : 'Kalender Periode Kas'}
                      </span>
                      <span className="mt-0.5 block truncate text-sm font-extrabold text-ink-primary min-[375px]:text-base">
                        {selectedDate
                          ? formatDateWithWeekday(selectedDate)
                          : `${formatPeriodMonth(periodMonth)} · Semua`}
                      </span>
                    </span>

                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-slate-500 transition-colors group-hover:text-brand-700"
                      aria-hidden="true"
                    />
                  </button>

                  {selectedDate && (
                    <button
                      type="button"
                      onClick={() => handleCalendarChange(periodMonth, null)}
                      aria-label="Tampilkan semua tanggal di bulan ini"
                      className="inline-flex min-h-14 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-surface text-slate-600 shadow-[0_1px_4px_rgba(15,23,42,0.04)] hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:scale-95 cursor-pointer"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsTxSearchOpen((prev) => {
                        if (prev) setTxSearchQuery('');
                        return !prev;
                      });
                    }}
                    aria-label={isTxSearchOpen ? 'Tutup pencarian mutasi' : 'Cari catatan mutasi'}
                    aria-pressed={isTxSearchOpen}
                    className={[
                      'inline-flex min-h-14 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-[0_1px_4px_rgba(15,23,42,0.04)] transition-colors active:scale-95 cursor-pointer',
                      isTxSearchOpen || txSearchQuery
                        ? 'border-brand-600 bg-brand-50 text-brand-700'
                        : 'border-slate-200 bg-surface text-slate-700 hover:bg-slate-50',
                    ].join(' ')}
                  >
                    {isTxSearchOpen ? (
                      <X className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Search className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {isTxSearchOpen && (
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-slate-500"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      inputMode="search"
                      value={txSearchQuery}
                      onChange={(e) => setTxSearchQuery(e.target.value)}
                      placeholder="Cari mutasi (misal: sampah, lampu, iuran)..."
                      aria-label="Cari catatan mutasi kas"
                      className="h-12 w-full rounded-2xl border border-slate-300 bg-surface pr-10 pl-11 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
                    />
                    {txSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setTxSearchQuery('')}
                        aria-label="Hapus kata pencarian"
                        className="absolute top-1/2 right-1.5 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Visualisasi Alokasi Pengeluaran Ala Bank Jago / Monzo */}
              <ExpenseBreakdownCard
                transactions={dateScopedTransactions}
                periodLabel={activePeriodSummaryLabel}
                activeCategory={selectedExpenseCategory}
                onSelectCategory={(cat) => {
                  setSelectedExpenseCategory(cat);
                  if (cat && (txTypeFilter === 'income' || txTypeFilter === 'receipt')) {
                    setTxTypeFilter('all');
                  }
                }}
              />

              {/* 4 Chip Filter Mutasi: Semua · Masuk · Keluar · Ber-Struk */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { key: 'all', label: 'Semua', count: txTypeCounts.all },
                    { key: 'income', label: 'Masuk', count: txTypeCounts.income },
                    { key: 'expense', label: 'Keluar', count: txTypeCounts.expense },
                    { key: 'receipt', label: 'Ada Struk', count: txTypeCounts.receipt },
                  ] as const
                ).map((chip) => {
                  const isActive = txTypeFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => {
                        setTxTypeFilter(chip.key);
                        if (chip.key === 'income') setSelectedExpenseCategory(null);
                      }}
                      className={[
                        'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-bold transition-colors cursor-pointer',
                        isActive
                          ? 'border-brand-600 bg-brand-600 text-white shadow-xs'
                          : 'border-slate-200 bg-surface text-slate-700 hover:bg-slate-50',
                      ].join(' ')}
                    >
                      {chip.key === 'receipt' && (
                        <Receipt className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>{chip.label}</span>
                      <span
                        className={[
                          'rounded-full px-1.5 py-0.5 text-xs font-extrabold tabular-nums',
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-slate-600',
                        ].join(' ')}
                      >
                        {chip.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Buku Mutasi Dikelompokkan per Tanggal (Tap-to-Detail + Smart Dues Bundling) */}
              {groupedTransactions.length === 0 ? (
                <section className="rounded-2xl border border-slate-200 bg-surface p-6 text-center shadow-xs">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                    <CalendarDays className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-base font-extrabold text-ink-primary">
                    {selectedDate
                      ? `Belum ada mutasi pada ${formatShortDate(selectedDate)}`
                      : txSearchQuery || selectedExpenseCategory
                        ? 'Tidak ada mutasi yang cocok'
                        : `Belum ada mutasi di ${formatPeriodMonth(periodMonth)}`}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {selectedDate
                      ? 'Pilih tanggal bertanda titik di kalender atau lihat seluruh bulan.'
                      : 'Coba ubah filter atau pilih bulan lain di tombol kalender atas.'}
                  </p>

                  {(selectedDate || txSearchQuery || selectedExpenseCategory || txTypeFilter !== 'all') && (
                    <div className="mt-4">
                      <Button
                        variant="secondary"
                        fullWidth
                        onClick={() => {
                          setTxTypeFilter('all');
                          setSelectedExpenseCategory(null);
                          setTxSearchQuery('');
                          if (selectedDate) {
                            handleCalendarChange(periodMonth, null);
                          }
                        }}
                      >
                        Tampilkan Semua Mutasi {formatPeriodMonth(periodMonth)}
                      </Button>
                    </div>
                  )}
                </section>
              ) : (
                <div className="space-y-4">
                  {groupedTransactions.map((group) => {
                    const isDuesExpanded = Boolean(expandedDuesDates[group.dateKey]);
                    const bundledDuesTotal = group.bundledDues.reduce((s, t) => s + t.amount, 0);

                    return (
                      <section
                        key={group.dateKey}
                        aria-label={formatDateWithWeekday(group.dateKey)}
                      >
                        {/* Header Tanggal + Ringkasan Arus Kas Harian */}
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
                          <h2 className="text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                            {formatDateWithWeekday(group.dateKey)}
                          </h2>
                          <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                            {group.dailyIncome > 0 && (
                              <span className="text-brand-700">
                                +{formatRupiah(group.dailyIncome)}
                              </span>
                            )}
                            {group.dailyExpense > 0 && (
                              <span className="text-rose-700">
                                -{formatRupiah(group.dailyExpense)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                          {/* Pengeluaran / Mutasi Utama Tampil Teratas agar Foto Struk Langsung Terlihat */}
                          {group.standaloneItems.map((tx) => {
                            const isIncome = tx.type === 'income';
                            return (
                              <button
                                key={tx.id}
                                type="button"
                                onClick={() => setSelectedTransaction(tx)}
                                className="flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-slate-50 active:bg-slate-100 cursor-pointer"
                              >
                                <span
                                  className={[
                                    'mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
                                    isIncome
                                      ? 'bg-emerald-50 text-brand-700'
                                      : 'bg-rose-50 text-rose-600',
                                  ].join(' ')}
                                >
                                  {renderTransactionCategoryIcon(tx.category, isIncome)}
                                </span>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="min-w-0 break-words text-sm font-bold leading-snug text-ink-primary min-[375px]:text-base">
                                      {formatTransactionTitle(tx.title)}
                                    </p>
                                    <span
                                      className={[
                                        'shrink-0 text-right text-sm font-extrabold tabular-nums min-[375px]:text-base',
                                        isIncome ? 'text-brand-700' : 'text-rose-700',
                                      ].join(' ')}
                                    >
                                      {isIncome ? '+' : '-'}
                                      {formatRupiah(tx.amount)}
                                    </span>
                                  </div>

                                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                                        {CASH_CATEGORY_LABELS[tx.category]}
                                      </span>
                                      {tx.receipt_url && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                                          <Receipt className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                          <span>Foto Struk</span>
                                        </span>
                                      )}
                                    </div>

                                    <ChevronRight
                                      className="h-4 w-4 shrink-0 text-slate-400"
                                      aria-hidden="true"
                                    />
                                  </div>
                                </div>
                              </button>
                            );
                          })}

                          {/* Ringkasan Cerdas Setoran Iuran Kembar (Anti-Bising, Bisa Dibuka) */}
                          {group.bundledDues.length > 0 && (
                            <div>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDuesDates((prev) => ({
                                    ...prev,
                                    [group.dateKey]: !prev[group.dateKey],
                                  }))
                                }
                                aria-expanded={isDuesExpanded}
                                className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-slate-50 active:bg-slate-100 cursor-pointer"
                              >
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-brand-700">
                                  <Wallet className="h-5 w-5" aria-hidden="true" />
                                </span>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="min-w-0 text-sm font-bold leading-snug text-ink-primary min-[375px]:text-base">
                                      Setoran Iuran Warga ({group.bundledDues.length} rumah)
                                    </p>
                                    <span className="shrink-0 text-sm font-extrabold text-brand-700 tabular-nums min-[375px]:text-base">
                                      +{formatRupiah(bundledDuesTotal)}
                                    </span>
                                  </div>

                                  <div className="mt-1 flex items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                                    <span>Dirangkum agar rapi · Nama dijaga privat</span>
                                    <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-brand-700">
                                      <span>{isDuesExpanded ? 'Tutup' : 'Rincian'}</span>
                                      {isDuesExpanded ? (
                                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                                      ) : (
                                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                                      )}
                                    </span>
                                  </div>
                                </div>
                              </button>

                              {isDuesExpanded && (
                                <div className="divide-y divide-slate-100 border-t border-slate-100 bg-canvas/70">
                                  {group.bundledDues.map((tx, idx) => (
                                    <button
                                      key={tx.id}
                                      type="button"
                                      onClick={() => setSelectedTransaction(tx)}
                                      className="flex min-h-12 w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm transition-colors hover:bg-slate-100/70 cursor-pointer"
                                    >
                                      <span className="min-w-0 truncate font-semibold text-slate-700">
                                        Setoran #{idx + 1} · {formatTransactionTitle(tx.title)}
                                      </span>
                                      <span className="shrink-0 font-extrabold text-brand-700 tabular-nums">
                                        +{formatRupiah(tx.amount)}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </section>
                    );
                  })}

                  <p className="text-center text-xs font-medium text-slate-600">
                    Ketuk baris transaksi mana saja untuk melihat catatan &amp; foto struk lengkap.
                  </p>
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
                  <div className="border-b border-slate-100 bg-emerald-50/50 px-5 py-4">
                    <p className="text-xs font-bold tracking-wide text-brand-700 uppercase">
                      Kartu Iuran Privat · RT {rt} / RW {rw}
                    </p>
                    <h2 className="mt-1 break-words text-lg font-extrabold text-ink-primary min-[375px]:text-xl">
                      {privateResult.house_number} — {privateResult.resident_label}
                    </h2>
                  </div>

                  <div className="space-y-4 p-5">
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
                              <p className="mt-0.5 text-sm font-semibold">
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
                              <p className="mt-0.5 text-sm font-semibold">
                                Iuran {formatRupiah(privateResult.monthly_dues_amount)} / bulan
                              </p>
                            </div>
                          </div>

                          {paymentSettings ? (
                            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-brand-50/60 p-4">
                              <div className="space-y-0.5">
                                <p className="flex items-center gap-2 text-sm font-extrabold text-ink-primary">
                                  <Landmark
                                    className="h-4 w-4 shrink-0 text-brand-600"
                                    aria-hidden="true"
                                  />
                                  <span>Cara Bayar Iuran RT {rt} / RW {rw}</span>
                                </p>
                                <p className="text-xs font-semibold text-slate-600">
                                  Bendahara: {paymentSettings.treasurer_name}
                                </p>
                              </div>

                              {paymentSettings.account_number && (
                                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-surface p-3">
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-600">
                                      {paymentSettings.bank_name || 'Rekening Kas RT'}
                                    </p>
                                    <p className="truncate text-lg font-extrabold tracking-wide text-ink-primary tabular-nums">
                                      {paymentSettings.account_number}
                                    </p>
                                    {paymentSettings.account_holder && (
                                      <p className="truncate text-xs font-medium text-slate-600">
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
                          ) : (
                            <Button
                              variant="secondary"
                              fullWidth
                              onClick={() => setIsPaymentInfoOpen(true)}
                              leftIcon={<Landmark className="h-5 w-5 text-brand-600" aria-hidden="true" />}
                            >
                              Lihat Info Pembayaran RT
                            </Button>
                          )}
                        </div>
                      );
                    })()}

                    {/* Grid Riwayat 6 Bulan Terakhir */}
                    <div className="space-y-2">
                      <p className="text-xs font-bold tracking-wide text-slate-600 uppercase">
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
                                  ? 'border-emerald-200 bg-emerald-50/60'
                                  : 'border-slate-200 bg-canvas',
                              ].join(' ')}
                            >
                              <span className="truncate text-xs font-bold text-ink-primary">
                                {formatPeriodMonthShort(opt.value)}
                              </span>
                              {paid ? (
                                <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-extrabold text-brand-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Lunas</span>
                                </span>
                              ) : (
                                <span className="shrink-0 text-xs font-semibold text-slate-600">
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
                  className="space-y-4 rounded-3xl border border-slate-200 bg-surface p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)]"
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
                        Cek Status Iuran Rumah Anda
                      </p>
                      <p className="text-xs font-medium text-emerald-900">
                        Privat — hanya pemilik rumah yang dapat membukanya.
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
                      placeholder="Contoh: No. 01 atau 01"
                      className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-4 text-base font-medium text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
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
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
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
                                <span className="text-base font-medium text-slate-400">–</span>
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
                    <p className="text-xs font-medium text-slate-600">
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
                    <p className="text-center text-xs font-medium text-slate-600">
                      Lupa kode 4 angka? Silakan hubungi Bendahara RT {rt} / RW {rw}.
                    </p>
                  )}
                </form>
              )}
            </div>
          )}

          {/* Link singkat Bendahara */}
          <p className="mt-8 text-center text-xs font-medium text-slate-600">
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

      {/* Kalender Interaktif Tunggal */}
      <KasCalendarPicker
        hideTrigger
        isOpen={isCalendarSheetOpen}
        onOpenChange={setIsCalendarSheetOpen}
        periodMonth={periodMonth}
        selectedDate={selectedDate}
        transactions={periodTransactions}
        onChange={handleCalendarChange}
      />

      {/* Detail Transaksi Tap-to-Detail Ala Struk Digital Bank */}
      <TransactionDetailSheet
        transaction={selectedTransaction}
        onClose={() => setSelectedTransaction(null)}
      />

      {/* Bottom Sheet Info Pembayaran Kas RT (Rekening / QRIS / WA Bendahara) */}
      <BottomSheet
        isOpen={isPaymentInfoOpen}
        onClose={() => setIsPaymentInfoOpen(false)}
        title={`Info Bayar Kas RT ${rt} / RW ${rw}`}
        footer={
          <Button variant="primary" fullWidth onClick={() => setIsPaymentInfoOpen(false)}>
            Tutup
          </Button>
        }
      >
        {paymentSettings ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-brand-50/70 p-4">
              <p className="text-xs font-bold text-emerald-800 uppercase">Bendahara Resmi</p>
              <p className="mt-0.5 text-base font-extrabold text-ink-primary">
                {paymentSettings.treasurer_name}
              </p>
              {paymentSettings.default_dues_note && (
                <p className="mt-1 text-xs leading-relaxed font-medium text-slate-700">
                  {paymentSettings.default_dues_note}
                </p>
              )}
            </div>

            {paymentSettings.account_number && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-surface p-4">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-600">
                    {paymentSettings.bank_name || 'Rekening Kas RT'}
                  </p>
                  <p className="mt-0.5 truncate text-xl font-extrabold tracking-wide text-ink-primary tabular-nums">
                    {paymentSettings.account_number}
                  </p>
                  {paymentSettings.account_holder && (
                    <p className="mt-0.5 truncate text-xs font-semibold text-slate-600">
                      a.n. {paymentSettings.account_holder}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyAccountNumber(paymentSettings.account_number ?? '')}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3.5 py-2 text-sm font-bold text-ink-primary hover:bg-slate-50 cursor-pointer"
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
                onClick={() => {
                  setIsPaymentInfoOpen(false);
                  setShowQrisModal(true);
                }}
                leftIcon={<QrCode className="h-5 w-5 text-brand-600" aria-hidden="true" />}
              >
                Tampilkan QRIS Kas RT
              </Button>
            )}

            {paymentSettings.treasurer_whatsapp && (
              <a
                href={buildPaymentConfirmationUrl({
                  treasurerPhone: paymentSettings.treasurer_whatsapp,
                  treasurerName: paymentSettings.treasurer_name,
                  houseNumber: houseInput.trim() || 'Rumah Warga',
                  residentLabel: 'Warga',
                  rt,
                  rw,
                  periodLabel: formatPeriodMonth(periodMonth),
                  amountFormatted: 'Iuran Bulanan',
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-wa-500 px-4 py-2.5 text-base font-bold text-white transition-colors hover:bg-wa-600"
              >
                <WhatsAppIcon className="h-5 w-5 shrink-0" />
                <span>Hubungi / Konfirmasi ke Bendahara</span>
              </a>
            )}
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-canvas p-4 text-sm leading-relaxed text-slate-700">
            <p className="font-bold text-ink-primary">
              Info Rekening &amp; QRIS RT {rt} / RW {rw} belum diatur oleh Bendahara.
            </p>
            <p>
              Warga dapat menyetorkan iuran secara tunai langsung kepada Bendahara RT setempat atau
              meminta Bendahara mengisi nomor rekening/QRIS melalui <strong>Panel Bendahara</strong>.
            </p>
          </div>
        )}
      </BottomSheet>

      {/* Bottom Sheet Pilih Wilayah RT / RW */}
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
