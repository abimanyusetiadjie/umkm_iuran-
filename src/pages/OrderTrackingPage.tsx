import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { OrderEmptyArtwork } from '../components/ui/AppArtwork';
import { Button } from '../components/ui/Button';
import { ImageLightbox } from '../components/ui/ImageLightbox';
import { Skeleton } from '../components/ui/Skeleton';
import { SolarIcon, type SolarIconName } from '../components/ui/SolarIcon';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon';
import { useAuth } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  formatDateTimeShort,
  formatRupiah,
  FULFILLMENT_LABELS,
  getPaymentStatusLabel,
  getSavedOrderHistory,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  saveOrderToHistory,
  type SavedOrderSummary,
} from '../lib/commerce';
import { compressBusinessImage, generateUploadImagePath } from '../lib/imageCompressor';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';
import { playStatusUpdatePing } from '../lib/notificationSound';
import { downloadOrderReceiptPng } from '../lib/receiptGenerator';
import { supabase, UMKM_IMAGES_BUCKET } from '../lib/supabase';
import { buildOrderWhatsAppUrl } from '../lib/whatsapp';
import type { OrderRecord, OrderStatus } from '../types/database';

const TIMELINE_STEPS: Array<{ label: string; icon: SolarIconName }> = [
  { label: 'Masuk', icon: 'shop-2-bold-duotone' },
  { label: 'Proses', icon: 'fire-bold-duotone' },
  { label: 'Antar', icon: 'scooter-bold-duotone' },
  { label: 'Selesai', icon: 'check-circle-bold-duotone' },
];

export function OrderTrackingPage() {
  const { code } = useParams<{ code?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [searchCode, setSearchCode] = useState(code ?? '');
  const [history, setHistory] = useState<SavedOrderSummary[]>(() => getSavedOrderHistory());
  const [accountOrders, setAccountOrders] = useState<Record<string, OrderRecord>>({});
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(code));
  const [error, setError] = useState<string | null>(null);
  const [isUploadingProof, setIsUploadingProof] = useState<boolean>(false);
  const [isCancellingOrder, setIsCancellingOrder] = useState<boolean>(false);
  const [zoomImage, setZoomImage] = useState<{ url: string; alt: string } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [historyLiveStatuses, setHistoryLiveStatuses] = useState<Record<string, OrderStatus>>({});

  // State Form Rating & Ulasan Warga (Transaksi + Per Item Produk/Jasa saat pesanan Selesai)
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [itemReviewDrafts, setItemReviewDrafts] = useState<
    Record<string, { rating: number; comment: string }>
  >({});
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [reviewSubmittedLocal, setReviewSubmittedLocal] = useState<boolean>(false);

  const ratableItems = useMemo(() => {
    if (!order?.items) return [];
    const seen = new Set<string>();
    const list: Array<{ business_item_id: string; item_name: string; quantity: number }> = [];
    for (const item of order.items) {
      if (item.business_item_id && !seen.has(item.business_item_id)) {
        seen.add(item.business_item_id);
        list.push({
          business_item_id: item.business_item_id,
          item_name: item.item_name,
          quantity: item.quantity,
        });
      }
    }
    return list;
  }, [order?.items]);

  const proofInputRef = useRef<HTMLInputElement>(null);
  const prevStatusRef = useRef<{ status: string; paymentStatus: string } | null>(null);

  usePageTitle(code ? `Pesanan ${code.toUpperCase()}` : 'Pesanan Saya');

  const fetchOrder = useCallback(async (orderCode: string, silent = false) => {
    const clean = orderCode.trim().toUpperCase();
    if (!clean) return;

    if (!silent) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const { data, error: rpcError } = await supabase.rpc('get_order_by_code', {
        p_order_code: clean,
      });

      if (rpcError) {
        throw new Error(rpcError.message);
      }

      if (!data) {
        if (!silent) {
          setOrder(null);
          setError(`Kode pesanan "${clean}" tidak ditemukan. Periksa kembali kode pesanan Anda.`);
        }
        return;
      }

      const loaded = data as OrderRecord;

      // Deteksi perubahan status secara live agar pembeli mendapat notifikasi instan
      if (silent && prevStatusRef.current) {
        if (prevStatusRef.current.status !== loaded.status) {
          playStatusUpdatePing();
          toast.success(`Status pesanan diperbarui: ${ORDER_STATUS_META[loaded.status].label}`);
        } else if (
          prevStatusRef.current.paymentStatus !== loaded.payment_status &&
          loaded.payment_status === 'paid'
        ) {
          playStatusUpdatePing();
          toast.success('Pembayaran QRIS Anda sudah dikonfirmasi Lunas!');
        }
      }
      prevStatusRef.current = {
        status: loaded.status,
        paymentStatus: loaded.payment_status,
      };

      setOrder(loaded);
      setLastSyncedAt(
        new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(new Date())
      );
      saveOrderToHistory({
        order_code: loaded.order_code,
        business_name: loaded.business?.name ?? 'UMKM Warga',
        total_amount: loaded.total_amount,
        fulfillment_type: loaded.fulfillment_type,
        created_at: loaded.created_at,
      });
      setHistory(getSavedOrderHistory());
    } catch {
      if (!silent) {
        setOrder(null);
        setError('Gagal memuat status pesanan. Periksa koneksi internet Anda lalu coba lagi.');
      }
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    prevStatusRef.current = null;
    setLastSyncedAt(null);
    setReviewRating(5);
    setReviewComment('');
    setItemReviewDrafts({});
    setReviewSubmittedLocal(false);
    if (code) {
      setSearchCode(code.toUpperCase());
      void fetchOrder(code, false);
    } else {
      setOrder(null);
      setError(null);
      setIsLoading(false);
      const saved = getSavedOrderHistory();
      setHistory(saved);

      let cancelled = false;
      void (async () => {
        const remoteMap: Record<string, OrderRecord> = {};
        const mergedList: SavedOrderSummary[] = [...saved];
        const seenCodes = new Set(saved.map((s) => s.order_code));

        // 1. Jika pembeli login, muat seluruh pesanan akun dari database (sinkron lintas HP)
        if (user) {
          try {
            const { data, error: acctErr } = await supabase.rpc('get_my_buyer_orders');
            if (!acctErr && Array.isArray(data)) {
              for (const row of data as OrderRecord[]) {
                remoteMap[row.order_code] = row;
                if (!seenCodes.has(row.order_code)) {
                  seenCodes.add(row.order_code);
                  mergedList.push({
                    order_code: row.order_code,
                    business_name: row.business?.name ?? 'UMKM Warga',
                    total_amount: row.total_amount,
                    fulfillment_type: row.fulfillment_type,
                    created_at: row.created_at,
                  });
                }
              }
            }
          } catch {
            // Abaikan bila SQL v2.0 belum dimigrasi
          }
        }

        // 2. Muat status live untuk riwayat lokal yang belum tercakup oleh akun
        const missingLocal = saved.slice(0, 8).filter((item) => !remoteMap[item.order_code]);
        if (missingLocal.length > 0) {
          const entries = await Promise.all(
            missingLocal.map(async (item) => {
              try {
                const { data } = await supabase.rpc('get_order_by_code', {
                  p_order_code: item.order_code,
                });
                if (data && typeof data === 'object' && 'order_code' in data) {
                  return data as OrderRecord;
                }
              } catch {
                // Abaikan error per item
              }
              return null;
            })
          );
          for (const rec of entries) {
            if (rec) remoteMap[rec.order_code] = rec;
          }
        }

        if (cancelled) return;
        mergedList.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
        const nextStatuses: Record<string, OrderStatus> = {};
        for (const [k, v] of Object.entries(remoteMap)) {
          nextStatuses[k] = v.status;
        }
        setHistory(mergedList);
        setAccountOrders(remoteMap);
        setHistoryLiveStatuses(nextStatuses);
      })();

      return () => {
        cancelled = true;
      };
    }
  }, [code, fetchOrder, user]);

  // Live Auto-Sync setiap 6 detik & saat kembali ke tab selama pesanan masih aktif
  const isOrderActive = Boolean(
    order && order.status !== 'completed' && order.status !== 'cancelled'
  );

  useEffect(() => {
    if (!code || !isOrderActive) return;

    const tick = () => {
      if (document.visibilityState === 'visible') {
        void fetchOrder(code, true);
      }
    };

    const intervalId = window.setInterval(tick, 6000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchOrder(code, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, [code, isOrderActive, fetchOrder]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = searchCode.trim().toUpperCase();
    if (!clean) {
      toast.error('Masukkan kode pesanan terlebih dahulu (contoh: MU-4821).');
      return;
    }
    navigate(`/pesanan/${encodeURIComponent(clean)}`);
  };

  const handleCopyCode = async (orderCode: string) => {
    try {
      await navigator.clipboard.writeText(orderCode);
      toast.success(`Kode pesanan ${orderCode} disalin!`);
    } catch {
      toast.error('Gagal menyalin kode pesanan.');
    }
  };

  const handleUploadProof = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !order) return;

    setIsUploadingProof(true);
    let uploadedPath: string | null = null;
    try {
      const compressed = await compressBusinessImage(file);
      const path = generateUploadImagePath(compressed.file.type, 'proof');
      const { error: uploadError } = await supabase.storage
        .from(UMKM_IMAGES_BUCKET)
        .upload(path, compressed.file, {
          cacheControl: '3600',
          contentType: compressed.file.type,
        });

      if (uploadError) throw new Error('Gagal mengunggah foto bukti bayar.');
      uploadedPath = path;

      const { data: urlData } = supabase.storage.from(UMKM_IMAGES_BUCKET).getPublicUrl(path);
      const { error: rpcError } = await supabase.rpc('submit_order_payment_proof', {
        p_order_code: order.order_code,
        p_proof_url: urlData.publicUrl,
        p_proof_path: path,
      });

      if (rpcError) throw new Error('Gagal menyimpan bukti bayar ke pesanan.');

      toast.success('Bukti bayar QRIS berhasil dikirim ke pemilik toko!');
      await fetchOrder(order.order_code);
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from(UMKM_IMAGES_BUCKET).remove([uploadedPath]);
      }
      toast.error(err instanceof Error ? err.message : 'Gagal mengirim bukti pembayaran.');
    } finally {
      setIsUploadingProof(false);
    }
  };

  const handleCancelOrderByCustomer = async () => {
    if (!order || order.status !== 'pending' || isCancellingOrder) return;
    if (
      !window.confirm(
        `Batalkan pesanan ${order.order_code}? Pesanan hanya dapat dibatalkan selama belum diproses toko.`
      )
    ) {
      return;
    }

    setIsCancellingOrder(true);
    try {
      const { error: rpcErr } = await supabase.rpc('cancel_order_by_customer', {
        p_order_code: order.order_code,
        p_reason: 'Dibatalkan oleh pembeli',
      });
      if (rpcErr) {
        if (
          rpcErr.code === 'PGRST202' ||
          rpcErr.message.toLowerCase().includes('could not find')
        ) {
          throw new Error(
            'Fitur batal mandiri memerlukan migrasi docs/schema_umkm_rbac_v2.sql di Supabase.'
          );
        }
        throw new Error(rpcErr.message);
      }
      toast.success(`Pesanan ${order.order_code} berhasil dibatalkan.`);
      await fetchOrder(order.order_code, false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membatalkan pesanan.');
    } finally {
      setIsCancellingOrder(false);
    }
  };

  const handleDownloadReceipt = () => {
    if (!order) return;
    try {
      downloadOrderReceiptPng(order);
      toast.success(`Struk ${order.order_code} berhasil disimpan ke perangkat!`);
    } catch {
      toast.error('Gagal membuat gambar struk.');
    }
  };

  const handleSetItemRating = (businessItemId: string, star: number) => {
    setItemReviewDrafts((prev) => ({
      ...prev,
      [businessItemId]: {
        rating: star,
        comment: prev[businessItemId]?.comment ?? '',
      },
    }));
  };

  const handleSetItemComment = (businessItemId: string, comment: string) => {
    setItemReviewDrafts((prev) => ({
      ...prev,
      [businessItemId]: {
        rating: prev[businessItemId]?.rating ?? 5,
        comment,
      },
    }));
  };

  const handleQuickRateAllItems = () => {
    const next: Record<string, { rating: number; comment: string }> = {};
    for (const item of ratableItems) {
      next[item.business_item_id] = {
        rating: reviewRating,
        comment: itemReviewDrafts[item.business_item_id]?.comment ?? '',
      };
    }
    setItemReviewDrafts(next);
  };

  const handleSubmitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order || isSubmittingReview) return;

    setIsSubmittingReview(true);
    try {
      const itemReviewsPayload = ratableItems
        .map((item) => {
          const draft = itemReviewDrafts[item.business_item_id];
          if (!draft || draft.rating < 1 || draft.rating > 5) return null;
          return {
            business_item_id: item.business_item_id,
            rating: draft.rating,
            comment: draft.comment.trim() || null,
          };
        })
        .filter(
          (entry): entry is { business_item_id: string; rating: number; comment: string | null } =>
            entry !== null
        );

      let { error: rpcError } = await supabase.rpc('submit_order_review', {
        p_order_code: order.order_code,
        p_rating: reviewRating,
        p_comment: reviewComment.trim() || null,
        p_item_reviews: itemReviewsPayload,
      });

      // Graceful fallback ke signature 3 argumen jika migrasi SQL v1.1 belum dijalankan di Supabase
      if (
        rpcError &&
        (rpcError.code === 'PGRST202' ||
          rpcError.message.toLowerCase().includes('could not find'))
      ) {
        const legacyRes = await supabase.rpc('submit_order_review', {
          p_order_code: order.order_code,
          p_rating: reviewRating,
          p_comment: reviewComment.trim() || null,
        });
        rpcError = legacyRes.error;
      }

      if (rpcError) {
        if (
          rpcError.code === 'PGRST202' ||
          rpcError.message.toLowerCase().includes('could not find')
        ) {
          throw new Error(
            'Fitur ulasan belum diaktifkan di database. Jalankan docs/schema_umkm_community_v1_1.sql di Supabase.'
          );
        }
        throw new Error(rpcError.message);
      }

      setReviewSubmittedLocal(true);
      toast.success(
        itemReviewsPayload.length > 0
          ? `Terima kasih! Rating transaksi & ${itemReviewsPayload.length} item berhasil dikirim.`
          : 'Terima kasih! Rating & ulasan Anda berhasil dikirim.'
      );
      await fetchOrder(order.order_code, true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-canvas">
        <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-4 pt-[env(safe-area-inset-top)]">
          {code ? (
            <button
              type="button"
              onClick={() => navigate('/pesanan')}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 py-2 text-sm font-bold text-ink-primary hover:bg-slate-100 cursor-pointer"
            >
              <SolarIcon name="arrow-left-linear" size={20} />
              <span>Pesanan</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <SolarIcon name="bill-list-bold-duotone" size={23} className="text-brand-600" />
              <h1 className="text-base font-extrabold text-ink-primary">Pesanan Saya</h1>
            </div>
          )}

          {order && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void fetchOrder(order.order_code)}
              aria-label="Perbarui status pesanan"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-surface px-3 py-1.5 text-xs font-bold text-ink-primary hover:bg-slate-50 cursor-pointer"
            >
              <SolarIcon
                name="refresh-bold-duotone"
                size={17}
                className={`text-brand-600 ${isLoading ? 'animate-spin' : ''}`}
              />
              <span>Segarkan</span>
            </button>
          )}
        </header>

        <main className="flex-1 space-y-4 px-4 pt-4 pb-[calc(6.25rem+env(safe-area-inset-bottom))]">
          {!code ? (
            <>
              {/* Cari Pesanan dengan Kode */}
              <div className="space-y-1.5">
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-surface p-2 shadow-xs"
                >
                  <div className="relative min-w-0 flex-1">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400">
                      <SolarIcon name="magnifer-bold-duotone" size={19} />
                    </span>
                    <input
                      type="text"
                      value={searchCode}
                      onChange={(e) => setSearchCode(e.target.value.toUpperCase())}
                      placeholder="Ketik kode pesanan (contoh: MU-8010)"
                      aria-label="Masukkan kode pesanan"
                      className="h-11 w-full rounded-xl bg-canvas pr-3 pl-9 text-base font-bold tracking-wider text-ink-primary uppercase placeholder:font-medium placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-500 focus:bg-surface focus:ring-2 focus:ring-brand-600/20 focus:outline-none"
                    />
                  </div>
                  <Button type="submit" variant="primary" size="sm" className="min-h-11 px-4">
                    Lacak
                  </Button>
                </form>
                <p className="px-1 text-[11px] font-medium text-slate-500">
                  Kode pesanan <strong>MU-XXXX</strong> otomatis muncul setelah Anda menekan{' '}
                  <strong>Buat Pesanan</strong> dari keranjang toko.
                </p>
              </div>

              {/* Riwayat Pesanan Tersimpan di HP Warga */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-extrabold text-ink-primary">Riwayat Pesanan</h2>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-extrabold text-brand-700">
                    {history.length}
                  </span>
                </div>

                {history.length === 0 ? (
                  <div className="rounded-3xl border border-slate-200 bg-surface p-6 text-center shadow-xs">
                    <OrderEmptyArtwork className="mx-auto h-24 w-24" />
                    <p className="mt-3 text-base font-extrabold text-ink-primary">
                      Belum Ada Pesanan
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed font-medium text-slate-500">
                      Pesanan yang dibuat lewat keranjang toko otomatis tercatat di sini (chat WA
                      biasa tidak masuk daftar ini).
                    </p>
                    <div className="mt-4">
                      <Link
                        to="/"
                        className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand-600 px-4 py-2.5 text-base font-extrabold text-white transition-transform hover:bg-brand-700 active:scale-[0.98]"
                      >
                        Mulai Belanja →
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {history.map((item) => {
                      const liveRec = accountOrders[item.order_code];
                      const liveStatus = historyLiveStatuses[item.order_code];
                      const liveMeta = liveStatus ? ORDER_STATUS_META[liveStatus] : null;
                      const needsReview = Boolean(
                        liveRec && liveRec.status === 'completed' && !liveRec.review
                      );
                      return (
                        <Link
                          key={item.order_code}
                          to={`/pesanan/${item.order_code}`}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs transition-colors hover:border-brand-600/50 active:scale-[0.99]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-extrabold text-brand-700">
                                {item.order_code}
                              </span>
                              {liveMeta ? (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${liveMeta.badgeClass}`}
                                >
                                  {liveMeta.label}
                                </span>
                              ) : (
                                <span className="truncate text-xs font-semibold text-slate-600">
                                  {FULFILLMENT_LABELS[item.fulfillment_type]?.shortLabel ?? 'Pesanan'}
                                </span>
                              )}
                              {needsReview && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                                  Beri ★
                                </span>
                              )}
                            </div>
                            <p className="mt-1 truncate text-base font-extrabold text-ink-primary">
                              {item.business_name}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">
                              {formatDateTimeShort(item.created_at)}
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="text-sm font-extrabold text-brand-700 tabular-nums">
                              {formatRupiah(item.total_amount)}
                            </p>
                            <span className="mt-1 inline-block text-xs font-bold text-slate-600">
                              {needsReview ? 'Nilai →' : 'Lihat →'}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : isLoading ? (
            <div className="space-y-3" role="status" aria-label="Memuat detail pesanan">
              <Skeleton className="h-36 w-full rounded-2xl" />
              <Skeleton className="h-44 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          ) : error || !order ? (
            <section
              role="alert"
              className="rounded-2xl border border-red-200 bg-surface p-6 text-center shadow-xs"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-rejected-bg text-status-rejected-text">
                <SolarIcon name="danger-circle-bold-duotone" size={24} />
              </div>
              <h2 className="mt-3 text-lg font-bold text-ink-primary">Pesanan Tidak Ditemukan</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {error ?? 'Data pesanan tidak tersedia.'}
              </p>
              <div className="mt-5">
                <Button variant="primary" fullWidth onClick={() => navigate('/pesanan')}>
                  Kembali ke Daftar Pesanan
                </Button>
              </div>
            </section>
          ) : (
            (() => {
              const statusMeta = ORDER_STATUS_META[order.status];
              const payStatusMeta = PAYMENT_STATUS_META[order.payment_status];
              const isCancelled = order.status === 'cancelled';
              const biz = order.business;

              const waUrl = biz
                ? buildOrderWhatsAppUrl({
                    phone: biz.whatsapp_number,
                    businessName: biz.name,
                    orderCode: order.order_code,
                    customerName: order.customer_name,
                    items: order.items,
                    fulfillmentType: order.fulfillment_type,
                    deliveryRw: order.delivery_rw,
                    deliveryRt: order.delivery_rt,
                    deliveryAddress: order.delivery_address,
                    courierNote: order.courier_note,
                    deliveryFeeFormatted:
                      order.delivery_fee > 0 ? formatRupiah(order.delivery_fee) : 'Gratis',
                    totalFormatted: formatRupiah(order.total_amount),
                    paymentMethod: order.payment_method,
                    hasPaymentProof: Boolean(order.payment_proof_url),
                    customerNote: order.customer_note,
                    trackingUrl: window.location.href,
                  })
                : null;

              return (
                <>
                  {/* 1. Kartu Status & Timeline Progres Pesanan */}
                  <section className="space-y-4 rounded-3xl border border-slate-200 bg-surface p-5 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-600 uppercase">Kode Pesanan</p>
                        <div className="mt-0.5 flex items-center gap-2">
                          <h1 className="text-2xl font-extrabold tracking-tight text-ink-primary">
                            {order.order_code}
                          </h1>
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(order.order_code)}
                            aria-label="Salin kode pesanan"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            <SolarIcon name="copy-bold-duotone" size={18} />
                          </button>
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-extrabold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm leading-relaxed font-medium text-slate-700">
                        {statusMeta.customerDesc}
                      </p>
                      {isOrderActive && (
                        <span
                          role="status"
                          className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-extrabold text-brand-700"
                        >
                          <span className="h-2 w-2 animate-pulse rounded-full bg-brand-600" />
                          <span>Live{lastSyncedAt ? ` · ${lastSyncedAt}` : ''}</span>
                        </span>
                      )}
                    </div>

                    {/* Visual 4-Icon Connected Stepper ala GrabFood + Solar Bold-Duotone */}
                    {isCancelled ? (
                      <div className="space-y-1 rounded-2xl bg-red-50 p-3.5 text-sm text-red-800">
                        <div className="flex items-center gap-2 font-bold">
                          <SolarIcon name="close-circle-bold-duotone" size={21} />
                          <span>Pesanan dibatalkan</span>
                        </div>
                        {order.cancel_reason && (
                          <p className="pl-7 text-xs font-medium text-red-700">
                            Alasan: {order.cancel_reason}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-1 pt-2">
                        {TIMELINE_STEPS.map((step, idx) => {
                          const reached = statusMeta.stepIndex >= idx;
                          const isCurrent = statusMeta.stepIndex === idx;
                          return (
                            <div
                              key={step.label}
                              className="relative flex flex-col items-center gap-1.5 text-center"
                            >
                              {idx > 0 && (
                                <span
                                  aria-hidden="true"
                                  className={`absolute top-5 right-1/2 h-1 w-full -translate-y-1/2 transition-colors ${
                                    reached ? 'bg-brand-600' : 'bg-slate-200'
                                  }`}
                                />
                              )}
                              <span
                                className={[
                                  'relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all',
                                  isCurrent
                                    ? 'border-brand-600 bg-brand-600 text-white ring-4 ring-brand-600/20'
                                    : reached
                                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                                      : 'border-slate-200 bg-surface text-slate-400',
                                ].join(' ')}
                              >
                                <SolarIcon name={step.icon} size={20} />
                              </span>
                              <span
                                className={[
                                  'text-xs leading-none font-extrabold',
                                  reached ? 'text-brand-700' : 'text-slate-400',
                                ].join(' ')}
                              >
                                {step.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Tombol Utama Kirim Rincian Pesanan ke WA Toko */}
                    {waUrl && !isCancelled && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-wa-500 px-4 py-3 text-base font-extrabold text-white shadow-xs transition-transform hover:bg-wa-600 active:scale-[0.98]"
                      >
                        <WhatsAppIcon className="h-5 w-5 shrink-0" />
                        <span>Kirim Rincian Pesanan ke WA Toko</span>
                      </a>
                    )}

                    {/* Tombol Sekunder: Simpan Struk Digital PNG & Pesan Lagi */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadReceipt}
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-canvas px-3 text-xs font-extrabold text-ink-primary transition-colors hover:bg-slate-100 active:scale-95 cursor-pointer"
                      >
                        <SolarIcon
                          name="download-minimalistic-bold-duotone"
                          size={18}
                          className="text-brand-600"
                        />
                        <span>Simpan Struk</span>
                      </button>

                      {biz && (
                        <Link
                          to={`/usaha/${biz.slug}`}
                          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-50 px-3 text-xs font-extrabold text-brand-700 transition-colors hover:bg-brand-100 active:scale-95"
                        >
                          <SolarIcon name="bag-4-bold-duotone" size={18} />
                          <span>Pesan Lagi</span>
                        </Link>
                      )}
                    </div>

                    {/* Tombol Batalkan Pesanan Mandiri (hanya saat masih Menunggu Konfirmasi Toko) */}
                    {order.status === 'pending' && (
                      <button
                        type="button"
                        disabled={isCancellingOrder}
                        onClick={() => void handleCancelOrderByCustomer()}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3 text-xs font-extrabold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-60 cursor-pointer"
                      >
                        <SolarIcon name="close-circle-bold-duotone" size={17} />
                        <span>
                          {isCancellingOrder ? 'Membatalkan...' : 'Batalkan Pesanan'}
                        </span>
                      </button>
                    )}
                  </section>

                  {/* 1B. Rating & Ulasan Warga — Transaksi + Per Item Produk/Jasa (tampil begitu Selesai) */}
                  {order.status === 'completed' && (
                    <section className="space-y-3 rounded-2xl border border-amber-200 bg-surface p-4 shadow-xs">
                      {order.review || reviewSubmittedLocal ? (
                        <div className="space-y-3">
                          <div className="flex items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-500">
                              <SolarIcon name="star-bold-duotone" size={22} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-extrabold text-ink-primary">
                                Ulasan Anda Terkirim — Terima Kasih!
                              </p>
                              <div className="mt-1 flex items-center gap-0.5 text-amber-500">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <SolarIcon
                                    key={star}
                                    name={
                                      star <= (order.review?.rating ?? reviewRating)
                                        ? 'star-bold-duotone'
                                        : 'star-linear'
                                    }
                                    size={16}
                                  />
                                ))}
                              </div>
                              {(order.review?.comment || reviewComment.trim()) && (
                                <p className="mt-1 text-xs text-slate-600">
                                  “{order.review?.comment ?? reviewComment.trim()}”
                                </p>
                              )}
                            </div>
                          </div>

                          {order.item_reviews && order.item_reviews.length > 0 && (
                            <div className="space-y-2 border-t border-amber-100 pt-2.5">
                              <p className="text-xs font-extrabold text-slate-600">
                                Penilaian Produk / Jasa ({order.item_reviews.length})
                              </p>
                              <div className="space-y-2">
                                {order.item_reviews.map((ir) => (
                                  <div
                                    key={ir.id}
                                    className="rounded-xl border border-slate-100 bg-canvas px-3 py-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="truncate text-xs font-extrabold text-ink-primary">
                                        {ir.item_name}
                                      </span>
                                      <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-500">
                                        {[1, 2, 3, 4, 5].map((s) => (
                                          <SolarIcon
                                            key={s}
                                            name={s <= ir.rating ? 'star-bold-duotone' : 'star-linear'}
                                            size={13}
                                          />
                                        ))}
                                      </span>
                                    </div>
                                    {ir.comment && (
                                      <p className="mt-0.5 text-xs text-slate-600">“{ir.comment}”</p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <form onSubmit={(e) => void handleSubmitReview(e)} className="space-y-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm font-extrabold text-ink-primary">
                              Nilai Transaksi &amp; Toko
                            </h2>
                            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-700">
                              ★ {reviewRating}/5
                            </span>
                          </div>
                          <div className="flex items-center justify-center gap-2 py-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setReviewRating(star)}
                                aria-label={`Beri ${star} bintang untuk transaksi`}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-xl transition-transform hover:scale-110 active:scale-95 cursor-pointer"
                              >
                                <SolarIcon
                                  name={star <= reviewRating ? 'star-bold-duotone' : 'star-linear'}
                                  size={30}
                                  className={
                                    star <= reviewRating ? 'text-amber-500' : 'text-slate-300'
                                  }
                                />
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            maxLength={200}
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder="Tulis ulasan transaksi (opsional, misal: Cepat & ramah)"
                            className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:bg-surface focus:outline-none"
                          />

                          {/* Penilaian Spesifik per Item Produk Makanan / Jasa */}
                          {ratableItems.length > 0 && (
                            <div className="space-y-2.5 border-t border-slate-100 pt-3">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-extrabold text-ink-primary">
                                  Nilai Produk / Jasa (Opsional)
                                </p>
                                <button
                                  type="button"
                                  onClick={handleQuickRateAllItems}
                                  className="inline-flex min-h-8 items-center rounded-full bg-amber-50 px-2.5 text-xs font-extrabold text-amber-700 hover:bg-amber-100 cursor-pointer"
                                >
                                  Samakan ★{reviewRating}
                                </button>
                              </div>

                              <div className="space-y-2">
                                {ratableItems.map((item) => {
                                  const draft = itemReviewDrafts[item.business_item_id];
                                  const itemStars = draft?.rating ?? 0;
                                  return (
                                    <div
                                      key={item.business_item_id}
                                      className="space-y-2 rounded-xl border border-slate-200 bg-canvas p-3"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="min-w-0 truncate text-xs font-extrabold text-ink-primary">
                                          {item.quantity}× {item.item_name}
                                        </span>
                                        <div className="flex shrink-0 items-center gap-0.5">
                                          {[1, 2, 3, 4, 5].map((star) => (
                                            <button
                                              key={star}
                                              type="button"
                                              onClick={() =>
                                                handleSetItemRating(item.business_item_id, star)
                                              }
                                              aria-label={`Beri ${star} bintang untuk ${item.item_name}`}
                                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg transition-transform active:scale-90 cursor-pointer"
                                            >
                                              <SolarIcon
                                                name={
                                                  star <= itemStars
                                                    ? 'star-bold-duotone'
                                                    : 'star-linear'
                                                }
                                                size={20}
                                                className={
                                                  star <= itemStars
                                                    ? 'text-amber-500'
                                                    : 'text-slate-300'
                                                }
                                              />
                                            </button>
                                          ))}
                                        </div>
                                      </div>

                                      {itemStars > 0 && (
                                        <input
                                          type="text"
                                          maxLength={140}
                                          value={draft?.comment ?? ''}
                                          onChange={(e) =>
                                            handleSetItemComment(
                                              item.business_item_id,
                                              e.target.value
                                            )
                                          }
                                          placeholder={`Komentar untuk ${item.item_name} (opsional)`}
                                          className="h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
                                        />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <Button
                            type="submit"
                            variant="primary"
                            fullWidth
                            isLoading={isSubmittingReview}
                            disabled={isSubmittingReview}
                          >
                            Kirim Rating &amp; Ulasan
                          </Button>
                        </form>
                      )}
                    </section>
                  )}

                  {/* 2. Info Toko & Metode Jemput / Antar */}
                  <section className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs">
                    {biz && (
                      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-600">Toko UMKM</p>
                          <Link
                            to={`/usaha/${biz.slug}`}
                            className="text-base font-extrabold text-brand-700 hover:underline"
                          >
                            {biz.name}
                          </Link>
                          <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-600">
                            <SolarIcon name="map-point-bold-duotone" size={15} className="text-brand-600" />
                            <span>
                              RT {biz.rt} / RW {biz.rw} · {biz.address_landmark}
                            </span>
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex items-start gap-2.5 text-sm">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                        {order.fulfillment_type === 'pickup' ? (
                          <SolarIcon name="shop-2-bold-duotone" size={21} />
                        ) : order.fulfillment_type === 'local_delivery' ? (
                          <SolarIcon name="scooter-bold-duotone" size={21} />
                        ) : (
                          <SolarIcon name="routing-2-bold-duotone" size={21} />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-extrabold text-ink-primary">
                          {FULFILLMENT_LABELS[order.fulfillment_type].title}
                        </p>
                        {order.delivery_zone_name && (
                          <p className="text-xs font-semibold text-emerald-800">
                            {order.delivery_zone_name}
                          </p>
                        )}
                        {order.delivery_address && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-700">
                            Tujuan: {order.delivery_rt ? `RT ${order.delivery_rt}/` : ''}
                            {order.delivery_rw ? `RW ${order.delivery_rw}, ` : ''}
                            {order.delivery_address}
                          </p>
                        )}
                        {order.courier_note && (
                          <p className="mt-1 text-xs text-slate-600">
                            Info Ojek: {order.courier_note}
                          </p>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* 3. Rincian Item & Pembayaran */}
                  <section className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-extrabold text-ink-primary">Rincian Pembayaran</h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${payStatusMeta.badgeClass}`}
                      >
                        {getPaymentStatusLabel(order.payment_status, order.payment_method)}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-canvas">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm"
                        >
                          <span className="min-w-0 font-semibold text-ink-primary">
                            {item.item_name}{' '}
                            <span className="font-bold text-brand-700">×{item.quantity}</span>
                          </span>
                          <span className="shrink-0 font-bold text-ink-primary tabular-nums">
                            {formatRupiah(item.line_total)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1.5 text-sm">
                      <div className="flex justify-between text-slate-600">
                        <span>Subtotal</span>
                        <span className="font-bold text-ink-primary tabular-nums">
                          {formatRupiah(order.subtotal)}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Tarif Antar / Ojek</span>
                        <span className="font-bold text-brand-700 tabular-nums">
                          {order.delivery_fee > 0 ? formatRupiah(order.delivery_fee) : 'Gratis'}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-extrabold text-ink-primary">
                        <span>Total ({PAYMENT_METHOD_LABELS[order.payment_method]})</span>
                        <span className="text-brand-700 tabular-nums">
                          {formatRupiah(order.total_amount)}
                        </span>
                      </div>
                    </div>

                    {order.customer_note && (
                      <p className="rounded-xl bg-canvas px-3 py-2 text-xs text-slate-700">
                        <strong>Catatan:</strong> {order.customer_note}
                      </p>
                    )}

                    {/* QRIS Pembayaran Asli & Bukti Bayar bila metode bayar QRIS */}
                    {order.payment_method === 'qris' && (
                      <div className="space-y-3 border-t border-slate-100 pt-3">
                        {biz?.qris_image_url && order.payment_status !== 'paid' && (
                          <div className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50/40 p-3 text-center">
                            <p className="flex items-center justify-center gap-1.5 text-xs font-extrabold text-blue-900">
                              <SolarIcon name="qr-code-bold-duotone" size={17} />
                              <span>Scan QRIS Asli {biz.name}</span>
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setZoomImage({
                                  url: biz.qris_image_url ?? '',
                                  alt: `QRIS ${biz.name}`,
                                })
                              }
                              className="relative mx-auto block max-w-[200px] overflow-hidden rounded-xl border border-blue-200 bg-white p-2 cursor-zoom-in"
                            >
                              <img
                                src={biz.qris_image_url}
                                alt={`QRIS ${biz.name}`}
                                className="mx-auto max-h-48 w-full object-contain"
                              />
                              <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[11px] font-bold text-white">
                                <SolarIcon name="magnifer-zoom-in-bold-duotone" size={14} />
                                <span>Perbesar</span>
                              </span>
                            </button>
                          </div>
                        )}

                        {order.payment_proof_url ? (
                          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                            <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                              <SolarIcon name="check-circle-bold-duotone" size={18} />
                              <span>Bukti pembayaran QRIS sudah terlampir</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setZoomImage({
                                  url: order.payment_proof_url ?? '',
                                  alt: `Bukti Bayar ${order.order_code}`,
                                })
                              }
                              className="min-h-10 shrink-0 rounded-lg border border-emerald-300 bg-surface px-3 text-xs font-bold text-brand-700 cursor-pointer"
                            >
                              Lihat
                            </button>
                          </div>
                        ) : (
                          !isCancelled && (
                            <>
                              <input
                                ref={proofInputRef}
                                type="file"
                                accept="image/*"
                                onChange={(e) => void handleUploadProof(e)}
                                className="sr-only"
                              />
                              <button
                                type="button"
                                disabled={isUploadingProof}
                                onClick={() => proofInputRef.current?.click()}
                                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 px-3 py-2.5 text-sm font-bold text-blue-800 hover:bg-blue-50 cursor-pointer"
                              >
                                {isUploadingProof ? (
                                  <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    <span>Mengunggah bukti bayar...</span>
                                  </>
                                ) : (
                                  <>
                                    <ImagePlus className="h-4 w-4" />
                                    <span>Unggah Bukti Bayar QRIS</span>
                                  </>
                                )}
                              </button>
                            </>
                          )
                        )}
                      </div>
                    )}

                    <p className="flex items-center gap-1.5 text-xs text-slate-600">
                      <SolarIcon name="clock-circle-bold-duotone" size={16} />
                      <span>Dipesan pada {formatDateTimeShort(order.created_at)}</span>
                    </p>
                  </section>
                </>
              );
            })()
          )}
        </main>
      </div>

      {zoomImage && (
        <ImageLightbox
          isOpen
          imageUrl={zoomImage.url}
          alt={zoomImage.alt}
          caption={KELURAHAN_PROFILE.name}
          onClose={() => setZoomImage(null)}
        />
      )}

      <BottomNavBar activeTab="pesanan" />
    </MobileShell>
  );
}
