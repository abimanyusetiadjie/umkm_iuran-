import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Copy,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  ZoomIn,
} from 'lucide-react';
import { toast } from 'sonner';
import { ServiceTileArtwork } from '../ui/AppArtwork';
import {
  calculateDeliveryTariff,
  formatRupiah,
  inferBusinessType,
  saveOrderToHistory,
} from '../../lib/commerce';
import { getOpenPoRemaining } from '../../lib/communityAnalytics';
import { useAuth } from '../../hooks/useAuth';
import {
  compressBusinessImage,
  generateUploadImagePath,
  type CompressedImageResult,
} from '../../lib/imageCompressor';
import {
  getRtOptionsForRw,
  getRwAreaHint,
  KELURAHAN_PROFILE,
  RW_OPTIONS,
} from '../../lib/kelurahan';
import {
  clearSavedBuyerProfile,
  getSavedBuyerProfile,
  getSavedRtRw,
  saveBuyerProfile,
} from '../../lib/preferences';
import { supabase, UMKM_IMAGES_BUCKET } from '../../lib/supabase';
import { isValidWhatsAppNumber, normalizeWhatsAppNumber } from '../../lib/whatsapp';
import type {
  Business,
  BusinessItem,
  DeliveryTariff,
  FulfillmentType,
  OrderPaymentMethod,
  OrderRecord,
} from '../../types/database';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { ImageLightbox } from '../ui/ImageLightbox';

export interface CartEntry {
  item: BusinessItem;
  quantity: number;
}

export interface OrderCheckoutSheetProps {
  isOpen: boolean;
  onClose: () => void;
  business: Business;
  cartEntries: CartEntry[];
  tariffs: DeliveryTariff[];
  onChangeQty: (itemId: string, delta: number) => void;
  onOrderSuccess: (order: OrderRecord) => void;
}

export function OrderCheckoutSheet({
  isOpen,
  onClose,
  business,
  cartEntries,
  tariffs,
  onChangeQty,
  onOrderSuccess,
}: OrderCheckoutSheetProps) {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const savedRtRw = useMemo(() => getSavedRtRw(), []);
  const savedProfile = useMemo(() => getSavedBuyerProfile(), []);
  const isServiceBusiness = inferBusinessType(business) === 'service';

  const supportsPickup = business.supports_pickup !== false;
  const supportsLocalDelivery = business.supports_local_delivery !== false;
  const supportsCustomerCourier = business.supports_customer_courier !== false;
  const hasQris = Boolean(business.qris_image_url);

  const defaultFulfillment: FulfillmentType = supportsPickup
    ? 'pickup'
    : supportsLocalDelivery
      ? 'local_delivery'
      : 'customer_courier';

  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>(defaultFulfillment);
  const [customerName, setCustomerName] = useState(
    profile?.full_name || savedProfile?.name || ''
  );
  const [customerWa, setCustomerWa] = useState(profile?.phone || savedProfile?.whatsapp || '');
  const [deliveryRw, setDeliveryRw] = useState(
    profile?.rw || savedProfile?.rw || savedRtRw?.rw || business.rw
  );
  const [deliveryRt, setDeliveryRt] = useState(
    profile?.rt || savedProfile?.rt || savedRtRw?.rt || business.rt
  );
  const [deliveryAddress, setDeliveryAddress] = useState(
    profile?.address || savedProfile?.address || ''
  );
  const [isProfileRemembered, setIsProfileRemembered] = useState(
    Boolean(profile?.full_name || savedProfile)
  );
  const [courierNote, setCourierNote] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod>('cash');

  const [proofFile, setProofFile] = useState<CompressedImageResult | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [isCompressingProof, setIsCompressingProof] = useState(false);
  const [isQrisZoomOpen, setIsQrisZoomOpen] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const proofInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    };
  }, [proofPreviewUrl]);

  const rtOptions = useMemo(() => getRtOptionsForRw(deliveryRw), [deliveryRw]);
  const deliveryRwHint = getRwAreaHint(deliveryRw);

  const subtotal = useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0),
    [cartEntries]
  );

  const activeTariff = useMemo(
    () => calculateDeliveryTariff(business.rw, deliveryRw, tariffs),
    [business.rw, deliveryRw, tariffs]
  );

  const deliveryFee = fulfillmentType === 'local_delivery' ? activeTariff.fee : 0;
  const totalAmount = subtotal + deliveryFee;

  const storeFullAddress = `${business.name} — RT ${business.rt} / RW ${business.rw}, ${business.address_landmark}, ${KELURAHAN_PROFILE.name}, ${KELURAHAN_PROFILE.district}, ${KELURAHAN_PROFILE.city} ${KELURAHAN_PROFILE.postalCode}`;

  const handleCopyStoreAddress = async () => {
    try {
      await navigator.clipboard.writeText(storeFullAddress);
      toast.success('Alamat toko berhasil disalin untuk driver ojek!');
    } catch {
      toast.error('Gagal menyalin alamat toko.');
    }
  };

  const handleProofChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;

    setIsCompressingProof(true);
    setFormError(null);
    try {
      const compressed = await compressBusinessImage(selected);
      const nextUrl = URL.createObjectURL(compressed.file);
      setProofPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setProofFile(compressed);
      toast.success(`Bukti bayar QRIS siap (${compressed.compressedSizeKB} KB)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses gambar bukti bayar.');
    } finally {
      setIsCompressingProof(false);
    }
  };

  const handleSubmitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || isCompressingProof) return;

    if (cartEntries.length === 0) {
      setFormError('Keranjang pesanan masih kosong.');
      return;
    }

    if (customerName.trim().length < 2) {
      setFormError('Mohon isi Nama Pemesan (minimal 2 karakter).');
      return;
    }

    if (!isValidWhatsAppNumber(customerWa)) {
      setFormError('Mohon isi Nomor WhatsApp aktif Anda (contoh: 0812-3456-7890).');
      return;
    }

    if (fulfillmentType === 'local_delivery' && deliveryAddress.trim().length < 3) {
      setFormError('Mohon isi alamat lengkap atau patokan rumah tujuan pengantaran.');
      return;
    }

    setFormError(null);
    setIsSubmitting(true);

    let uploadedProofUrl: string | null = null;
    let uploadedProofPath: string | null = null;

    try {
      if (paymentMethod === 'qris' && proofFile) {
        const path = generateUploadImagePath(proofFile.file.type, 'proof');
        const { error: uploadError } = await supabase.storage
          .from(UMKM_IMAGES_BUCKET)
          .upload(path, proofFile.file, {
            cacheControl: '3600',
            contentType: proofFile.file.type,
          });

        if (uploadError) {
          throw new Error('Gagal mengunggah bukti bayar QRIS. Silakan coba lagi.');
        }

        const { data: urlData } = supabase.storage.from(UMKM_IMAGES_BUCKET).getPublicUrl(path);
        uploadedProofUrl = urlData.publicUrl;
        uploadedProofPath = path;
      }

      // Simpan profil pembeli 0-login di HP agar pesanan berikutnya cukup 2 ketukan
      saveBuyerProfile({
        name: customerName.trim(),
        whatsapp: customerWa.trim(),
        rw: fulfillmentType === 'local_delivery' ? deliveryRw : undefined,
        rt: fulfillmentType === 'local_delivery' ? deliveryRt : undefined,
        address: fulfillmentType === 'local_delivery' ? deliveryAddress.trim() : undefined,
      });

      const itemsPayload = cartEntries.map((entry) => ({
        item_id: entry.item.id,
        quantity: entry.quantity,
      }));

      const { data, error: rpcError } = await supabase.rpc('create_public_order', {
        p_business_id: business.id,
        p_customer_name: customerName.trim(),
        p_customer_whatsapp: normalizeWhatsAppNumber(customerWa),
        p_fulfillment_type: fulfillmentType,
        p_delivery_rw: fulfillmentType === 'local_delivery' ? deliveryRw : null,
        p_delivery_rt: fulfillmentType === 'local_delivery' ? deliveryRt : null,
        p_delivery_address:
          fulfillmentType === 'local_delivery' ? deliveryAddress.trim() : null,
        p_courier_note: courierNote.trim() || null,
        p_payment_method: paymentMethod,
        p_payment_proof_url: uploadedProofUrl,
        p_payment_proof_path: uploadedProofPath,
        p_customer_note: customerNote.trim() || null,
        p_items: itemsPayload,
      });

      if (rpcError || !data) {
        throw new Error(
          rpcError?.message ||
            'Gagal membuat pesanan. Pastikan skema SQL terbaru sudah dijalankan di Supabase.'
        );
      }

      const createdOrder = data as OrderRecord;
      saveOrderToHistory({
        order_code: createdOrder.order_code,
        business_name: business.name,
        total_amount: createdOrder.total_amount,
        fulfillment_type: createdOrder.fulfillment_type,
        created_at: createdOrder.created_at,
      });

      toast.success(`Pesanan ${createdOrder.order_code} berhasil dibuat!`);
      onClose();
      navigate(`/pesanan/${createdOrder.order_code}`);
      window.setTimeout(() => onOrderSuccess(createdOrder), 250);
    } catch (err) {
      if (uploadedProofPath) {
        await supabase.storage.from(UMKM_IMAGES_BUCKET).remove([uploadedProofPath]);
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat memproses pesanan. Coba lagi.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <BottomSheet
        isOpen={isOpen}
        onClose={onClose}
        title={isServiceBusiness ? 'Checkout Pesanan Jasa' : 'Checkout Pesanan'}
        description={`${business.name} · RT ${business.rt} / RW ${business.rw}`}
        footer={
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-600">Total Pembayaran</span>
              <span className="text-lg font-extrabold text-brand-700 tabular-nums">
                {formatRupiah(totalAmount)}
              </span>
            </div>
            <Button
              type="submit"
              form="umkm-checkout-form"
              variant="primary"
              fullWidth
              isLoading={isSubmitting}
              disabled={isSubmitting || isCompressingProof || cartEntries.length === 0}
              leftIcon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
            >
              {isSubmitting
                ? 'Memproses Pesanan...'
                : isServiceBusiness
                  ? `Pesan Jasa · ${formatRupiah(totalAmount)}`
                  : `Buat Pesanan · ${formatRupiah(totalAmount)}`}
            </Button>
          </div>
        }
      >
        <form
          id="umkm-checkout-form"
          onSubmit={(e) => void handleSubmitOrder(e)}
          noValidate
          className="space-y-5"
        >
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-status-rejected-bg p-3.5 text-sm font-semibold text-status-rejected-text"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {business.is_open_po && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <CalendarClock
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-extrabold text-amber-900">
                  Pesanan Open PO Tetangga
                  {(() => {
                    const remaining = getOpenPoRemaining(business);
                    if (remaining === null) return '';
                    return remaining > 0 ? ` · Sisa ${remaining} slot` : ' · Kuota Penuh';
                  })()}
                </p>
                {business.po_schedule && (
                  <p className="font-semibold text-amber-800">{business.po_schedule}</p>
                )}
              </div>
            </div>
          )}

          {/* 1. Ringkasan Keranjang */}
          <section className="space-y-2">
            <h3 className="text-sm font-extrabold text-ink-primary">
              {isServiceBusiness ? '1. Layanan Dipilih' : '1. Daftar Pesanan'}
            </h3>
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-canvas">
              {cartEntries.map(({ item, quantity }) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2.5 px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink-primary">{item.name}</p>
                    <p className="text-xs font-semibold text-brand-700 tabular-nums">
                      {formatRupiah(item.price)} / {item.unit_label}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangeQty(item.id, -1)}
                      aria-label={`Kurangi ${item.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-surface text-ink-primary hover:bg-slate-100 cursor-pointer"
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <span className="w-6 text-center text-sm font-extrabold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeQty(item.id, 1)}
                      aria-label={`Tambah ${item.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white hover:bg-brand-700 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Pilih Metode Jemput / Antar — 3 Kartu Visual Ikonik */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-ink-primary">2. Pengambilan / Antar</h3>

            <div className="grid grid-cols-3 gap-2">
              {supportsPickup && (
                <button
                  type="button"
                  onClick={() => setFulfillmentType('pickup')}
                  className={[
                    'flex min-w-0 flex-col items-center gap-1 rounded-2xl border p-2 text-center transition-all active:scale-95 cursor-pointer',
                    fulfillmentType === 'pickup'
                      ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600/20'
                      : 'border-slate-200 bg-surface hover:bg-slate-50',
                  ].join(' ')}
                >
                  <ServiceTileArtwork type="pickup" className="h-10 w-10" />
                  <span className="truncate text-xs font-extrabold text-ink-primary">Ambil</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs leading-none font-extrabold whitespace-nowrap text-brand-700">
                    Rp 0
                  </span>
                </button>
              )}

              {supportsLocalDelivery && (
                <button
                  type="button"
                  onClick={() => setFulfillmentType('local_delivery')}
                  className={[
                    'flex min-w-0 flex-col items-center gap-1 rounded-2xl border p-2 text-center transition-all active:scale-95 cursor-pointer',
                    fulfillmentType === 'local_delivery'
                      ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600/20'
                      : 'border-slate-200 bg-surface hover:bg-slate-50',
                  ].join(' ')}
                >
                  <ServiceTileArtwork type="local_delivery" className="h-10 w-10" />
                  <span className="truncate text-xs font-extrabold text-ink-primary">Ojek</span>
                  <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-xs leading-none font-extrabold whitespace-nowrap text-orange-800 tabular-nums">
                    {formatRupiah(activeTariff.fee)}
                  </span>
                </button>
              )}

              {supportsCustomerCourier && (
                <button
                  type="button"
                  onClick={() => setFulfillmentType('customer_courier')}
                  className={[
                    'flex min-w-0 flex-col items-center gap-1 rounded-2xl border p-2 text-center transition-all active:scale-95 cursor-pointer',
                    fulfillmentType === 'customer_courier'
                      ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600/20'
                      : 'border-slate-200 bg-surface hover:bg-slate-50',
                  ].join(' ')}
                >
                  <ServiceTileArtwork type="customer_courier" className="h-10 w-10" />
                  <span className="truncate text-xs font-extrabold text-ink-primary">Kurir</span>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs leading-none font-bold whitespace-nowrap text-indigo-700">
                    Driver
                  </span>
                </button>
              )}
            </div>

            {/* Detail Lokasi Tambahan Sesuai Opsi Jemput / Antar */}
            {fulfillmentType === 'local_delivery' && (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="checkout-rw" className="block text-xs font-bold text-ink-primary">
                      RW Tujuan <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <select
                        id="checkout-rw"
                        value={deliveryRw}
                        onChange={(e) => {
                          const nextRw = e.target.value;
                          setDeliveryRw(nextRw);
                          const allowed = getRtOptionsForRw(nextRw);
                          if (!allowed.includes(deliveryRt)) {
                            setDeliveryRt(allowed[0] ?? '01');
                          }
                        }}
                        className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-surface pr-9 pl-3 text-base font-semibold text-ink-primary focus:border-brand-600 focus:outline-none"
                      >
                        {RW_OPTIONS.map((item) => (
                          <option key={item} value={item}>
                            RW {item}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="checkout-rt" className="block text-xs font-bold text-ink-primary">
                      RT Tujuan
                    </label>
                    <div className="relative">
                      <select
                        id="checkout-rt"
                        value={deliveryRt}
                        onChange={(e) => setDeliveryRt(e.target.value)}
                        className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-surface pr-9 pl-3 text-base font-semibold text-ink-primary focus:border-brand-600 focus:outline-none"
                      >
                        {rtOptions.map((item) => (
                          <option key={item} value={item}>
                            RT {item}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    </div>
                  </div>
                </div>

                {deliveryRwHint && (
                  <p className="text-xs font-semibold text-emerald-800">
                    Tarif otomatis ke RW {deliveryRw} ({deliveryRwHint}):{' '}
                    <strong>{formatRupiah(activeTariff.fee)}</strong> ({activeTariff.zone_name})
                  </p>
                )}

                <div className="space-y-1">
                  <label
                    htmlFor="checkout-address"
                    className="block text-xs font-bold text-ink-primary"
                  >
                    Alamat &amp; Patokan Rumah <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="checkout-address"
                    type="text"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Jl. Mawar Putih No. 12, pagar hijau"
                    className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {fulfillmentType === 'customer_courier' && (
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-canvas p-3.5">
                <p className="text-xs font-bold text-ink-primary">
                  Alamat Penjemputan untuk Driver Ojek Anda:
                </p>
                <p className="text-xs leading-relaxed text-slate-700">{storeFullAddress}</p>
                <button
                  type="button"
                  onClick={() => void handleCopyStoreAddress()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3 py-1.5 text-xs font-bold text-ink-primary hover:bg-slate-50 cursor-pointer"
                >
                  <Copy className="h-4 w-4 text-brand-600" aria-hidden="true" />
                  <span>Salin Alamat Toko untuk Ojek</span>
                </button>
                <div className="space-y-1 pt-1">
                  <label
                    htmlFor="checkout-courier-note"
                    className="block text-xs font-bold text-ink-primary"
                  >
                    Info Ojek / Nama Driver (Opsional)
                  </label>
                  <input
                    id="checkout-courier-note"
                    type="text"
                    value={courierNote}
                    onChange={(e) => setCourierNote(e.target.value)}
                    placeholder="GoSend / Ojek pangkalan"
                    className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </section>

          {/* 3. Data Pemesan */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-ink-primary">3. Data Pemesan</h3>
              {isProfileRemembered && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="rounded-full bg-brand-50 px-2 py-0.5 font-bold text-brand-700">
                    Diisi otomatis ✓
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearSavedBuyerProfile();
                      setCustomerName('');
                      setCustomerWa('');
                      setDeliveryAddress('');
                      setIsProfileRemembered(false);
                    }}
                    className="font-bold text-slate-500 underline hover:text-ink-primary cursor-pointer"
                  >
                    Ganti
                  </button>
                </div>
              )}
            </div>
            <div className="space-y-1">
              <label htmlFor="checkout-name" className="block text-xs font-bold text-ink-primary">
                Nama Lengkap / Panggilan <span className="text-red-600">*</span>
              </label>
              <input
                id="checkout-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Contoh: Ibu Rina / Pak Budi"
                className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="checkout-wa" className="block text-xs font-bold text-ink-primary">
                Nomor WhatsApp Aktif <span className="text-red-600">*</span>
              </label>
              <input
                id="checkout-wa"
                type="tel"
                inputMode="tel"
                value={customerWa}
                onChange={(e) => setCustomerWa(e.target.value)}
                placeholder="Contoh: 0812-3456-7890"
                className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="checkout-note" className="block text-xs font-bold text-ink-primary">
                Catatan Pesanan (Opsional)
              </label>
              <input
                id="checkout-note"
                type="text"
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                placeholder="Contoh: Sambal dipisah, tidak pedas"
                className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-500 focus:border-brand-600 focus:outline-none"
              />
            </div>
          </section>

          {/* 4. Metode Pembayaran — 2 Kartu Visual */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-ink-primary">4. Pembayaran</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={[
                  'flex items-center gap-2.5 rounded-2xl border p-3 text-left transition-all active:scale-95 cursor-pointer',
                  paymentMethod === 'cash'
                    ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600/20'
                    : 'border-slate-200 bg-surface hover:bg-slate-50',
                ].join(' ')}
              >
                <ServiceTileArtwork type="cash" className="h-10 w-10 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-ink-primary">Tunai</p>
                  <p className="truncate text-xs font-semibold text-slate-500">COD</p>
                </div>
              </button>

              <button
                type="button"
                disabled={!hasQris}
                onClick={() => setPaymentMethod('qris')}
                className={[
                  'flex items-center gap-2.5 rounded-2xl border p-3 text-left transition-all',
                  !hasQris
                    ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-60'
                    : paymentMethod === 'qris'
                      ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-600/20 active:scale-95 cursor-pointer'
                      : 'border-slate-200 bg-surface hover:bg-slate-50 active:scale-95 cursor-pointer',
                ].join(' ')}
              >
                <ServiceTileArtwork type="qris" className="h-10 w-10 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-ink-primary">QRIS</p>
                  <p className="truncate text-xs font-semibold text-slate-500">
                    {hasQris ? 'Scan Instan' : 'Belum Ada'}
                  </p>
                </div>
              </button>
            </div>

            {paymentMethod === 'qris' && business.qris_image_url && (
              <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/40 p-3.5">
                <p className="text-xs font-bold text-ink-primary">
                  Scan QRIS Asli {business.name} senilai{' '}
                  <span className="text-brand-700">{formatRupiah(totalAmount)}</span>:
                </p>

                <button
                  type="button"
                  onClick={() => setIsQrisZoomOpen(true)}
                  className="relative mx-auto block w-full max-w-[220px] overflow-hidden rounded-xl border border-blue-200 bg-white p-2 cursor-zoom-in"
                >
                  <img
                    src={business.qris_image_url}
                    alt={`QRIS pembayaran ${business.name}`}
                    className="mx-auto max-h-52 w-full object-contain"
                  />
                  <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[11px] font-bold text-white">
                    <ZoomIn className="h-3 w-3" aria-hidden="true" />
                    <span>Perbesar</span>
                  </span>
                </button>

                <input
                  ref={proofInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleProofChange(e)}
                  className="sr-only"
                />

                {proofPreviewUrl && proofFile ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-surface p-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <img
                        src={proofPreviewUrl}
                        alt="Pratinjau bukti QRIS"
                        className="h-12 w-12 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 text-xs font-bold text-brand-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Bukti QRIS terlampir</span>
                        </p>
                        <p className="text-xs text-slate-600">{proofFile.compressedSizeKB} KB</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => proofInputRef.current?.click()}
                      className="min-h-10 shrink-0 rounded-lg border border-slate-300 px-2.5 text-xs font-bold text-ink-primary cursor-pointer"
                    >
                      Ganti
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isCompressingProof}
                    onClick={() => proofInputRef.current?.click()}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-surface px-3 py-2.5 text-xs font-bold text-blue-800 hover:bg-blue-50 cursor-pointer"
                  >
                    {isCompressingProof ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Mengompres bukti bayar...</span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="h-4 w-4" aria-hidden="true" />
                        <span>Unggah Screenshot Bukti Bayar QRIS (Opsional)</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* 5. Ringkasan Biaya */}
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-canvas p-3.5 text-sm">
            <div className="flex items-center justify-between text-slate-600">
              <span>{isServiceBusiness ? 'Subtotal Jasa' : 'Subtotal Produk'}</span>
              <span className="font-bold text-ink-primary tabular-nums">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>
                {fulfillmentType === 'local_delivery'
                  ? 'Tarif Ojek / Antar Warga'
                  : fulfillmentType === 'pickup'
                    ? 'Ambil Sendiri'
                    : 'Kirim Ojek Sendiri'}
              </span>
              <span className="font-bold text-brand-700 tabular-nums">
                {deliveryFee > 0 ? formatRupiah(deliveryFee) : 'Gratis (Rp 0)'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-dashed border-emerald-200 pt-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                <span>Biaya Aplikasi / Komisi</span>
              </span>
              <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 font-extrabold text-brand-700 tabular-nums">
                Rp 0 (100% ke UMKM)
              </span>
            </div>
          </div>
        </form>
      </BottomSheet>

      {business.qris_image_url && (
        <ImageLightbox
          isOpen={isQrisZoomOpen}
          imageUrl={business.qris_image_url}
          alt={`QRIS Pembayaran ${business.name}`}
          caption={`Total bayar: ${formatRupiah(totalAmount)}`}
          onClose={() => setIsQrisZoomOpen(false)}
        />
      )}
    </>
  );
}
