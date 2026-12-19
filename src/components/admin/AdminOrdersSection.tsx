import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bike,
  CheckCircle2,
  ClipboardList,
  Database,
  FileSpreadsheet,
  QrCode,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  formatDateTimeShort,
  formatRupiah,
  FULFILLMENT_LABELS,
  getPaymentStatusLabel,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
} from '../../lib/commerce';
import { exportOrdersToCsv } from '../../lib/csvExport';
import { supabase } from '../../lib/supabase';
import type { Business, OrderItem, OrderRecord, OrderStatus } from '../../types/database';
import { Button } from '../ui/Button';
import { ImageLightbox } from '../ui/ImageLightbox';
import { Skeleton } from '../ui/Skeleton';

export interface AdminOrdersSectionProps {
  businesses: Business[];
}

interface RawOrderRow extends Omit<OrderRecord, 'items' | 'business'> {
  order_items?: OrderItem[] | null;
}

type OrderFilter = 'all' | 'active' | 'completed' | 'cancelled';

export function AdminOrdersSection({ businesses }: AdminOrdersSectionProps) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSchemaMissing, setIsSchemaMissing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<OrderFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [zoomProofUrl, setZoomProofUrl] = useState<string | null>(null);

  const businessMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of businesses) {
      map.set(b.id, b.name);
    }
    return map;
  }, [businesses]);

  const fetchOrders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setIsSchemaMissing(false);
    try {
      const { data, error: queryError } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .order('created_at', { ascending: false })
        .limit(200);

      if (queryError) {
        const msg = queryError.message.toLowerCase();
        if (
          queryError.code === '42P01' ||
          queryError.code === 'PGRST205' ||
          msg.includes('could not find the table') ||
          msg.includes('does not exist')
        ) {
          setIsSchemaMissing(true);
          setError(
            'Tabel pesanan belum diaktifkan. Silakan jalankan docs/schema_umkm_commerce.sql di Supabase SQL Editor.'
          );
          return;
        }
        throw new Error(queryError.message);
      }

      const normalized: OrderRecord[] = ((data ?? []) as RawOrderRow[]).map((row) => ({
        ...row,
        items: Array.isArray(row.order_items) ? row.order_items : [],
      }));
      setOrders(normalized);
    } catch {
      setError('Gagal memuat daftar pesanan. Periksa koneksi internet Anda lalu coba lagi.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  const metrics = useMemo(() => {
    let active = 0;
    let completed = 0;
    let gmv = 0;
    for (const o of orders) {
      if (o.status === 'completed') {
        completed += 1;
        gmv += o.total_amount;
      } else if (o.status !== 'cancelled') {
        active += 1;
        gmv += o.total_amount;
      }
    }
    return { total: orders.length, active, completed, gmv };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter === 'active') {
        return o.status !== 'completed' && o.status !== 'cancelled';
      }
      if (statusFilter === 'completed') return o.status === 'completed';
      if (statusFilter === 'cancelled') return o.status === 'cancelled';
      return true;
    });
  }, [orders, statusFilter]);

  const handleAdminUpdateStatus = async (
    order: OrderRecord,
    nextStatus: OrderStatus,
    nextPayStatus?: 'paid'
  ) => {
    if (busyId) return;
    setBusyId(order.id);
    try {
      const updatePayload: { status: OrderStatus; payment_status?: string; updated_at: string } = {
        status: nextStatus,
        updated_at: new Date().toISOString(),
      };
      if (nextPayStatus) updatePayload.payment_status = nextPayStatus;

      const { error: updErr } = await supabase
        .from('orders')
        .update(updatePayload)
        .eq('id', order.id);

      if (updErr) throw new Error(updErr.message);
      toast.success(`Pesanan ${order.order_code} diperbarui menjadi ${ORDER_STATUS_META[nextStatus].label}`);
      await fetchOrders();
    } catch {
      toast.error('Gagal memperbarui status pesanan.');
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3" role="status" aria-label="Memuat pesanan">
        <div className="grid grid-cols-3 gap-2.5">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <section role="alert" className="rounded-2xl border border-red-200 bg-surface p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-rejected-bg text-status-rejected-text">
          {isSchemaMissing ? <Database className="h-6 w-6" /> : <AlertCircle className="h-6 w-6" />}
        </div>
        <h3 className="mt-3 text-lg font-bold text-ink-primary">
          {isSchemaMissing ? 'Skema Commerce Belum Dijalankan' : 'Gagal Memuat Pesanan'}
        </h3>
        <p className="mt-1.5 text-sm text-slate-600">{error}</p>
        <div className="mx-auto mt-4 max-w-xs">
          <Button variant="primary" fullWidth onClick={() => void fetchOrders()}>
            Coba Lagi
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI Pesanan & Omzet */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-2xl border border-border-subtle bg-surface p-3.5 shadow-xs">
          <ClipboardList className="h-5 w-5 text-brand-600" aria-hidden="true" />
          <p className="mt-2 text-2xl font-extrabold text-ink-primary tabular-nums">
            {metrics.total}
          </p>
          <p className="text-xs font-semibold text-slate-600">Total Pesanan</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5 shadow-xs">
          <Bike className="h-5 w-5 text-amber-700" aria-hidden="true" />
          <p className="mt-2 text-2xl font-extrabold text-ink-primary tabular-nums">
            {metrics.active}
          </p>
          <p className="text-xs font-semibold text-slate-600">Sedang Proses</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-brand-50/40 p-3.5 shadow-xs">
          <Wallet className="h-5 w-5 text-brand-700" aria-hidden="true" />
          <p className="mt-2 truncate text-lg font-extrabold text-brand-700 tabular-nums sm:text-xl">
            {formatRupiah(metrics.gmv)}
          </p>
          <p className="text-xs font-semibold text-slate-600">Nilai Transaksi</p>
        </div>
      </div>

      {/* Filter & Ekspor CSV Pesanan */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-surface p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: 'Semua' },
              { key: 'active', label: 'Berjalan' },
              { key: 'completed', label: 'Selesai' },
              { key: 'cancelled', label: 'Batal' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setStatusFilter(chip.key)}
              className={`min-h-10 rounded-xl px-3 text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === chip.key
                  ? 'bg-brand-600 text-white'
                  : 'bg-canvas text-slate-700 hover:bg-slate-200'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void fetchOrders()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Segarkan
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={orders.length === 0}
            onClick={() => {
              exportOrdersToCsv(orders, businessMap);
              toast.success('Rekap pesanan (.csv) berhasil diunduh!');
            }}
            leftIcon={<FileSpreadsheet className="h-4 w-4 text-brand-600" />}
          >
            CSV Pesanan
          </Button>
        </div>
      </div>

      {/* Daftar Pesanan */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface p-6 text-center text-sm text-slate-600">
          Belum ada pesanan pada kategori ini.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const stMeta = ORDER_STATUS_META[order.status];
            const payMeta = PAYMENT_STATUS_META[order.payment_status];
            const storeName = businessMap.get(order.business_id) ?? 'UMKM Warga';

            return (
              <article
                key={order.id}
                className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-brand-700">
                      {order.order_code} · {storeName}
                    </p>
                    <h3 className="text-base font-extrabold text-ink-primary">
                      {order.customer_name} (+{order.customer_whatsapp})
                    </h3>
                    <p className="text-xs text-slate-600">{formatDateTimeShort(order.created_at)}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${stMeta.badgeClass}`}>
                      {stMeta.label}
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${payMeta.badgeClass}`}>
                      {getPaymentStatusLabel(order.payment_status, order.payment_method)}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-canvas p-3 text-sm space-y-1">
                  {order.items.map((it) => (
                    <div key={it.id} className="flex justify-between gap-2">
                      <span className="font-semibold text-ink-primary">
                        {it.item_name} ×{it.quantity}
                      </span>
                      <span className="font-bold tabular-nums">{formatRupiah(it.line_total)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 text-xs font-bold text-slate-700">
                    <span>
                      {FULFILLMENT_LABELS[order.fulfillment_type].shortLabel} (
                      {PAYMENT_METHOD_LABELS[order.payment_method]})
                    </span>
                    <span className="text-sm font-extrabold text-brand-700 tabular-nums">
                      Total: {formatRupiah(order.total_amount)}
                    </span>
                  </div>
                  {order.status === 'cancelled' && order.cancel_reason && (
                    <p className="pt-1 text-xs font-bold text-red-700">
                      Alasan Batal: {order.cancel_reason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {order.payment_proof_url && (
                    <button
                      type="button"
                      onClick={() => setZoomProofUrl(order.payment_proof_url)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-800 cursor-pointer"
                    >
                      <QrCode className="h-4 w-4" />
                      <span>Lihat Bukti QRIS</span>
                    </button>
                  )}

                  {order.status !== 'completed' && order.status !== 'cancelled' && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busyId === order.id}
                      onClick={() => void handleAdminUpdateStatus(order, 'completed', 'paid')}
                      leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    >
                      Tandai Selesai
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {zoomProofUrl && (
        <ImageLightbox
          isOpen
          imageUrl={zoomProofUrl}
          alt="Bukti Pembayaran QRIS"
          onClose={() => setZoomProofUrl(null)}
        />
      )}
    </div>
  );
}
