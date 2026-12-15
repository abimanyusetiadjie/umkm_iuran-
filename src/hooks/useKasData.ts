import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type {
  RtCashTransaction,
  RtDuesParticipation,
  RtDuesPayment,
  RtHousehold,
  RtPaymentSettings,
} from '../types/database';

export type KasAccessMode = 'public' | 'admin';

export interface UseKasDataResult {
  households: RtHousehold[];
  payments: RtDuesPayment[];
  paymentSettings: RtPaymentSettings | null;
  allTransactions: RtCashTransaction[];
  periodTransactions: RtCashTransaction[];
  totalBalance: number;
  periodIncome: number;
  periodExpense: number;
  totalHouseholdsCount: number;
  paidCount: number;
  isLoading: boolean;
  error: string | null;
  isSchemaMissing: boolean;
  refetch: () => Promise<void>;
}

function detectMissingSchemaError(message?: string, code?: string): boolean {
  if (code === '42P01' || code === 'PGRST205' || code === '42883' || code === 'PGRST202') {
    return true;
  }
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('does not exist') ||
    lower.includes('could not find the table') ||
    lower.includes('could not find the function') ||
    lower.includes('schema cache')
  );
}

function getMonthDateRange(periodMonth: string): { startDate: string; endDateExclusive: string } {
  const match = periodMonth.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    return { startDate: '2000-01-01', endDateExclusive: '2100-01-01' };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return {
    startDate: `${year}-${String(month).padStart(2, '0')}-01`,
    endDateExclusive: `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`,
  };
}

export function useKasData(
  rw: string,
  rt: string,
  periodMonth: string,
  mode: KasAccessMode = 'public'
): UseKasDataResult {
  const [households, setHouseholds] = useState<RtHousehold[]>([]);
  const [payments, setPayments] = useState<RtDuesPayment[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<RtPaymentSettings | null>(null);
  const [participation, setParticipation] = useState<RtDuesParticipation>({
    total_households: 0,
    paid_households: 0,
    total_dues_collected: 0,
  });
  const [allTransactions, setAllTransactions] = useState<RtCashTransaction[]>([]);
  const [serverTotalBalance, setServerTotalBalance] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isSchemaMissing, setIsSchemaMissing] = useState<boolean>(false);

  const requestIdRef = useRef(0);

  const fetchKasData = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);
    setIsSchemaMissing(false);

    const { startDate, endDateExclusive } = getMonthDateRange(periodMonth);

    try {
      // Coba hitung saldo total di sisi server PostgreSQL (akurat walau > 1.000 baris transaksi).
      // Jika RPC belum diaktifkan di Supabase live, otomatis fallback ke perhitungan klien tanpa error.
      const balanceRpcPromise = supabase.rpc('get_rt_cash_balance', {
        p_rw: rw,
        p_rt: rt,
      });

      if (mode === 'public') {
        const [balanceRes, participationRes, paymentSettingsRes] = await Promise.all([
          balanceRpcPromise,
          supabase.rpc('get_rt_dues_participation', {
            p_rw: rw,
            p_rt: rt,
            p_period_month: periodMonth,
          }),
          supabase
            .from('rt_payment_settings')
            .select('*')
            .eq('rw', rw)
            .eq('rt', rt)
            .maybeSingle(),
        ]);

        const hasServerBalance = !balanceRes.error && typeof balanceRes.data === 'number';

        // Jika RPC saldo aktif, cukup tarik transaksi bulan terpilih saja (hemat kuota & cepat!).
        let txQuery = supabase
          .from('rt_cash_transactions')
          .select('*')
          .eq('rw', rw)
          .eq('rt', rt)
          .order('transaction_date', { ascending: false })
          .order('created_at', { ascending: false });

        if (hasServerBalance) {
          txQuery = txQuery
            .gte('transaction_date', startDate)
            .lt('transaction_date', endDateExclusive);
        }

        const transactionsRes = await txQuery;

        if (reqId !== requestIdRef.current) return;

        const firstError = transactionsRes.error || participationRes.error;
        if (firstError) {
          if (detectMissingSchemaError(firstError.message, firstError.code)) {
            setIsSchemaMissing(true);
            setError(
              'Skema Transparansi Bermartabat Kas RT belum dijalankan di Supabase. Silakan jalankan file docs/schema_kas_rt.sql pada Supabase SQL Editor.'
            );
            return;
          }
          throw new Error(firstError.message);
        }

        const rows = (participationRes.data ?? []) as RtDuesParticipation[];
        const summary = rows[0] ?? {
          total_households: 0,
          paid_households: 0,
          total_dues_collected: 0,
        };

        setHouseholds([]);
        setPayments([]);
        setParticipation(summary);
        setServerTotalBalance(hasServerBalance ? Number(balanceRes.data) : null);
        setAllTransactions((transactionsRes.data ?? []) as RtCashTransaction[]);
        setPaymentSettings(
          paymentSettingsRes.error
            ? null
            : ((paymentSettingsRes.data ?? null) as RtPaymentSettings | null)
        );
      } else {
        const [balanceRes, householdsRes, paymentsRes, paymentSettingsRes] = await Promise.all([
          balanceRpcPromise,
          supabase
            .from('rt_households')
            .select('*')
            .eq('rw', rw)
            .eq('rt', rt)
            .eq('is_active', true)
            .order('house_number', { ascending: true }),
          supabase
            .from('rt_dues_payments')
            .select('*')
            .eq('rw', rw)
            .eq('rt', rt)
            .eq('period_month', periodMonth),
          supabase
            .from('rt_payment_settings')
            .select('*')
            .eq('rw', rw)
            .eq('rt', rt)
            .maybeSingle(),
        ]);

        const hasServerBalance = !balanceRes.error && typeof balanceRes.data === 'number';

        let txQuery = supabase
          .from('rt_cash_transactions')
          .select('*')
          .eq('rw', rw)
          .eq('rt', rt)
          .order('transaction_date', { ascending: false })
          .order('created_at', { ascending: false });

        if (hasServerBalance) {
          txQuery = txQuery
            .gte('transaction_date', startDate)
            .lt('transaction_date', endDateExclusive);
        }

        const transactionsRes = await txQuery;

        if (reqId !== requestIdRef.current) return;

        const firstError = householdsRes.error || paymentsRes.error || transactionsRes.error;
        if (firstError) {
          if (detectMissingSchemaError(firstError.message, firstError.code)) {
            setIsSchemaMissing(true);
            setError(
              'Tabel Kas RT belum diaktifkan di Supabase. Silakan jalankan file docs/schema_kas_rt.sql pada Supabase SQL Editor.'
            );
            return;
          }
          throw new Error(firstError.message);
        }

        const loadedHouseholds = (householdsRes.data ?? []) as RtHousehold[];
        const loadedPayments = (paymentsRes.data ?? []) as RtDuesPayment[];
        const activeIds = new Set(loadedHouseholds.map((h) => h.id));
        const paidInActive = loadedPayments.filter((p) => activeIds.has(p.household_id));

        setHouseholds(loadedHouseholds);
        setPayments(loadedPayments);
        setParticipation({
          total_households: loadedHouseholds.length,
          paid_households: paidInActive.length,
          total_dues_collected: paidInActive.reduce((sum, p) => sum + p.amount, 0),
        });
        setServerTotalBalance(hasServerBalance ? Number(balanceRes.data) : null);
        setAllTransactions((transactionsRes.data ?? []) as RtCashTransaction[]);
        setPaymentSettings(
          paymentSettingsRes.error
            ? null
            : ((paymentSettingsRes.data ?? null) as RtPaymentSettings | null)
        );
      }
    } catch {
      if (reqId !== requestIdRef.current) return;
      setError(
        'Gagal memuat data kas & iuran RT. Periksa koneksi internet Anda lalu coba lagi.'
      );
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [rw, rt, periodMonth, mode]);

  useEffect(() => {
    void fetchKasData();
  }, [fetchKasData]);

  const derived = useMemo(() => {
    let clientTotalBalance = 0;
    let periodIncome = 0;
    let periodExpense = 0;
    const periodTransactions: RtCashTransaction[] = [];

    for (const tx of allTransactions) {
      if (tx.type === 'income') {
        clientTotalBalance += tx.amount;
      } else {
        clientTotalBalance -= tx.amount;
      }

      if (tx.transaction_date.startsWith(periodMonth)) {
        periodTransactions.push(tx);
        if (tx.type === 'income') {
          periodIncome += tx.amount;
        } else {
          periodExpense += tx.amount;
        }
      }
    }

    return {
      totalBalance: serverTotalBalance !== null ? serverTotalBalance : clientTotalBalance,
      periodIncome,
      periodExpense,
      periodTransactions,
    };
  }, [allTransactions, periodMonth, serverTotalBalance]);

  return {
    households,
    payments,
    paymentSettings,
    allTransactions,
    periodTransactions: derived.periodTransactions,
    totalBalance: derived.totalBalance,
    periodIncome: derived.periodIncome,
    periodExpense: derived.periodExpense,
    totalHouseholdsCount: participation.total_households,
    paidCount: participation.paid_households,
    isLoading,
    error,
    isSchemaMissing,
    refetch: fetchKasData,
  };
}
