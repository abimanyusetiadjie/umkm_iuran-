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
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isSchemaMissing, setIsSchemaMissing] = useState<boolean>(false);

  const requestIdRef = useRef(0);

  const fetchKasData = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);
    setIsSchemaMissing(false);

    try {
      if (mode === 'public') {
        // PRINSIP TRANSPARANSI BERMARTABAT:
        // Publik hanya membaca mutasi kas/struk, info rekening RT, & angka partisipasi agregat.
        const [transactionsRes, participationRes, paymentSettingsRes] = await Promise.all([
          supabase
            .from('rt_cash_transactions')
            .select('*')
            .eq('rw', rw)
            .eq('rt', rt)
            .order('transaction_date', { ascending: false })
            .order('created_at', { ascending: false }),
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
        setAllTransactions((transactionsRes.data ?? []) as RtCashTransaction[]);
        setPaymentSettings(
          paymentSettingsRes.error ? null : ((paymentSettingsRes.data ?? null) as RtPaymentSettings | null)
        );
      } else {
        // Mode Admin / Bendahara (terautentikasi): akses penuh daftar rumah, pembayaran & rekening RT
        const [householdsRes, paymentsRes, transactionsRes, paymentSettingsRes] = await Promise.all([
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
            .from('rt_cash_transactions')
            .select('*')
            .eq('rw', rw)
            .eq('rt', rt)
            .order('transaction_date', { ascending: false })
            .order('created_at', { ascending: false }),
          supabase
            .from('rt_payment_settings')
            .select('*')
            .eq('rw', rw)
            .eq('rt', rt)
            .maybeSingle(),
        ]);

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
        setAllTransactions((transactionsRes.data ?? []) as RtCashTransaction[]);
        setPaymentSettings(
          paymentSettingsRes.error ? null : ((paymentSettingsRes.data ?? null) as RtPaymentSettings | null)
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
    let totalBalance = 0;
    let periodIncome = 0;
    let periodExpense = 0;
    const periodTransactions: RtCashTransaction[] = [];

    for (const tx of allTransactions) {
      if (tx.type === 'income') {
        totalBalance += tx.amount;
      } else {
        totalBalance -= tx.amount;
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
      totalBalance,
      periodIncome,
      periodExpense,
      periodTransactions,
    };
  }, [allTransactions, periodMonth]);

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
