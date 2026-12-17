import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowSquareOut,
  ArrowsClockwise,
  BookOpen,
  CheckCircle,
  Eye,
  EyeSlash,
  Key,
  Moped,
  PencilSimple,
  Plus,
  Power,
  QrCode,
  Receipt,
  SignOut,
  Storefront,
  Trash,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { MobileShell } from '../components/layout/MobileShell';
import {
  MerchantBottomBar,
  type MerchantSectionTab,
} from '../components/merchant/MerchantBottomBar';
import { RoleArtwork, ServiceTileArtwork } from '../components/ui/AppArtwork';
import { BottomSheet } from '../components/ui/BottomSheet';
import { Button } from '../components/ui/Button';
import { ImageLightbox } from '../components/ui/ImageLightbox';
import { Skeleton } from '../components/ui/Skeleton';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  clearMerchantCredentials,
  formatDateTimeShort,
  formatRupiah,
  FULFILLMENT_LABELS,
  getStoredMerchantCredentials,
  isMerchantSessionPersistent,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  saveMerchantCredentials,
} from '../lib/commerce';
import { compressBusinessImage, generateUploadImagePath } from '../lib/imageCompressor';
import { supabase, UMKM_IMAGES_BUCKET } from '../lib/supabase';
import { isValidWhatsAppNumber, normalizeWhatsAppNumber } from '../lib/whatsapp';
import type {
  BusinessItem,
  MerchantSessionProfile,
  OrderRecord,
  OrderStatus,
} from '../types/database';

export function MerchantDashboardPage() {
  usePageTitle('Dashboard Pemilik Toko');

  const [waInput, setWaInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(() =>
    Boolean(getStoredMerchantCredentials())
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [merchant, setMerchant] = useState<MerchantSessionProfile | null>(null);
  const [activePin, setActivePin] = useState<string>('');
  const [activeTab, setActiveTab] = useState<MerchantSectionTab>('orders');

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [items, setItems] = useState<BusinessItem[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isTogglingOpen, setIsTogglingOpen] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // State modal tambah/edit menu
  const [isItemSheetOpen, setIsItemSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BusinessItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemUnit, setItemUnit] = useState('porsi');
  const [itemAvailable, setItemAvailable] = useState(true);
  const [isSavingItem, setIsSavingItem] = useState(false);

  // State pengaturan QRIS & layanan
  const [supportsPickup, setSupportsPickup] = useState(true);
  const [supportsLocalDelivery, setSupportsLocalDelivery] = useState(true);
  const [supportsCustomerCourier, setSupportsCustomerCourier] = useState(true);
  const [prepMinutes, setPrepMinutes] = useState('15');
  const [openHours, setOpenHours] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isUploadingQris, setIsUploadingQris] = useState(false);

  const [zoomProofUrl, setZoomProofUrl] = useState<string | null>(null);
  const qrisInputRef = useRef<HTMLInputElement>(null);

  const loadMerchantWorkspace = useCallback(
    async (profile: MerchantSessionProfile, pin: string) => {
      setIsLoadingData(true);
      try {
        const [ordersRes, itemsRes] = await Promise.all([
          supabase.rpc('merchant_get_orders', {
            p_business_id: profile.id,
            p_pin: pin,
          }),
          supabase
            .from('business_items')
            .select('*')
            .eq('business_id', profile.id)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true }),
        ]);

        if (!ordersRes.error && Array.isArray(ordersRes.data)) {
          setOrders(ordersRes.data as OrderRecord[]);
        }
        if (!itemsRes.error && Array.isArray(itemsRes.data)) {
          setItems(itemsRes.data as BusinessItem[]);
        }
      } finally {
        setIsLoadingData(false);
      }
    },
    []
  );

  const hydrateMerchantState = useCallback((profile: MerchantSessionProfile, pin: string) => {
    setMerchant(profile);
    setActivePin(pin);
    setSupportsPickup(profile.supports_pickup);
    setSupportsLocalDelivery(profile.supports_local_delivery);
    setSupportsCustomerCourier(profile.supports_customer_courier);
    setPrepMinutes(String(profile.estimated_prep_minutes || 15));
    setOpenHours(profile.open_hours ?? '');
  }, []);

  const authenticate = useCallback(
    async (rawWa: string, rawPin: string, silent = false, shouldRemember = true) => {
      const normalizedWa = normalizeWhatsAppNumber(rawWa);
      const cleanPin = rawPin.replace(/\D/g, '').trim();

      if (!isValidWhatsAppNumber(normalizedWa)) {
        if (!silent) setAuthError('Masukkan nomor WhatsApp toko yang terdaftar.');
        setIsRestoringSession(false);
        return;
      }
      if (!/^\d{6}$/.test(cleanPin)) {
        if (!silent) setAuthError('Masukkan 6 angka PIN Kelola Toko.');
        setIsRestoringSession(false);
        return;
      }

      setAuthError(null);
      setIsLoggingIn(true);
      try {
        const { data, error } = await supabase.rpc('merchant_authenticate', {
          p_whatsapp: normalizedWa,
          p_pin: cleanPin,
        });

        if (error) {
          throw new Error(
            'Fitur Kelola Toko belum aktif di database. Jalankan docs/schema_umkm_commerce.sql di Supabase terlebih dahulu.'
          );
        }

        if (!data) {
          clearMerchantCredentials();
          if (!silent) {
            setAuthError('Nomor WhatsApp atau PIN 6 angka tidak cocok.');
          }
          return;
        }

        const profile = data as MerchantSessionProfile;
        saveMerchantCredentials({ whatsapp: normalizedWa, pin: cleanPin }, shouldRemember);
        hydrateMerchantState(profile, cleanPin);
        await loadMerchantWorkspace(profile, cleanPin);
        if (!silent) {
          toast.success(`Selamat datang di Mode Penjual, ${profile.name}!`);
        }
      } catch (err) {
        if (!silent) {
          setAuthError(err instanceof Error ? err.message : 'Gagal masuk ke dashboard toko.');
        }
      } finally {
        setIsLoggingIn(false);
        setIsRestoringSession(false);
      }
    },
    [hydrateMerchantState, loadMerchantWorkspace]
  );

  // Pulihkan sesi pemilik toko secara otomatis bila tersimpan di HP ini
  useEffect(() => {
    const stored = getStoredMerchantCredentials();
    if (stored) {
      setWaInput(stored.whatsapp);
      const isPersistent = isMerchantSessionPersistent();
      setRememberDevice(isPersistent);
      void authenticate(stored.whatsapp, stored.pin, true, isPersistent);
    } else {
      setIsRestoringSession(false);
    }
  }, [authenticate]);

  const handleLoginSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void authenticate(waInput, pinInput, false, rememberDevice);
  };

  const handleLogout = () => {
    clearMerchantCredentials();
    setMerchant(null);
    setActivePin('');
    setPinInput('');
    setOrders([]);
    setItems([]);
    toast.success('Anda keluar dari Dashboard Kelola Toko.');
  };

  const handleToggleStoreOpen = async () => {
    if (!merchant || isTogglingOpen) return;
    const nextOpen = !merchant.is_open;
    setIsTogglingOpen(true);

    try {
      const { error } = await supabase.rpc('merchant_update_store_settings', {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_is_open: nextOpen,
        p_supports_pickup: merchant.supports_pickup,
        p_supports_local_delivery: merchant.supports_local_delivery,
        p_supports_customer_courier: merchant.supports_customer_courier,
        p_estimated_prep_minutes: merchant.estimated_prep_minutes,
        p_open_hours: merchant.open_hours,
        p_qris_image_url: null,
        p_qris_image_path: null,
      });

      if (error) throw new Error(error.message);

      setMerchant((prev) => (prev ? { ...prev, is_open: nextOpen } : prev));
      toast.success(
        nextOpen
          ? 'Toko sekarang BUKA — warga dapat langsung memesan!'
          : 'Toko sekarang TUTUP sementara.'
      );
    } catch {
      toast.error('Gagal mengubah status Buka/Tutup toko.');
    } finally {
      setIsTogglingOpen(false);
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatus,
    nextPayStatus?: 'paid' | 'unpaid'
  ) => {
    if (!merchant || busyOrderId) return;
    setBusyOrderId(orderId);
    try {
      const { error } = await supabase.rpc('merchant_update_order_status', {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_order_id: orderId,
        p_status: nextStatus,
        p_payment_status: nextPayStatus ?? null,
      });
      if (error) throw new Error(error.message);

      toast.success(`Status pesanan diperbarui: ${ORDER_STATUS_META[nextStatus].label}`);
      await loadMerchantWorkspace(merchant, activePin);
    } catch {
      toast.error('Gagal memperbarui status pesanan.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const openItemModal = (item?: BusinessItem) => {
    if (item) {
      setEditingItem(item);
      setItemName(item.name);
      setItemDesc(item.description ?? '');
      setItemPrice(String(item.price));
      setItemUnit(item.unit_label);
      setItemAvailable(item.is_available);
    } else {
      setEditingItem(null);
      setItemName('');
      setItemDesc('');
      setItemPrice('');
      setItemUnit('porsi');
      setItemAvailable(true);
    }
    setIsItemSheetOpen(true);
  };

  const handleSaveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!merchant || isSavingItem) return;

    const cleanName = itemName.trim();
    const numericPrice = Number.parseInt(itemPrice.replace(/\D/g, ''), 10);
    if (cleanName.length < 2) {
      toast.error('Nama produk/menu minimal 2 karakter.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      toast.error('Isi harga produk yang valid.');
      return;
    }

    setIsSavingItem(true);
    try {
      const { error } = await supabase.rpc('merchant_upsert_item', {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_item_id: editingItem?.id ?? null,
        p_name: cleanName,
        p_description: itemDesc.trim() || null,
        p_price: numericPrice,
        p_unit_label: itemUnit.trim() || 'porsi',
        p_is_available: itemAvailable,
      });

      if (error) throw new Error(error.message);
      toast.success(editingItem ? 'Menu berhasil diperbarui!' : 'Menu baru berhasil ditambahkan!');
      setIsItemSheetOpen(false);
      await loadMerchantWorkspace(merchant, activePin);
    } catch {
      toast.error('Gagal menyimpan menu.');
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleToggleItemAvailability = async (item: BusinessItem) => {
    if (!merchant) return;
    try {
      const { error } = await supabase.rpc('merchant_upsert_item', {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_item_id: item.id,
        p_name: item.name,
        p_description: item.description,
        p_price: item.price,
        p_unit_label: item.unit_label,
        p_is_available: !item.is_available,
      });
      if (error) throw new Error(error.message);
      toast.success(
        !item.is_available ? `"${item.name}" kembali tersedia` : `"${item.name}" ditandai Habis`
      );
      await loadMerchantWorkspace(merchant, activePin);
    } catch {
      toast.error('Gagal memperbarui ketersediaan menu.');
    }
  };

  const handleDeleteItem = async (item: BusinessItem) => {
    if (!merchant) return;
    if (!window.confirm(`Hapus menu "${item.name}"?`)) return;
    try {
      const { error } = await supabase.rpc('merchant_delete_item', {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_item_id: item.id,
      });
      if (error) throw new Error(error.message);
      toast.success(`Menu "${item.name}" dihapus.`);
      await loadMerchantWorkspace(merchant, activePin);
    } catch {
      toast.error('Gagal menghapus menu.');
    }
  };

  const handleUploadQris = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !merchant) return;

    setIsUploadingQris(true);
    let uploadedPath: string | null = null;
    try {
      const compressed = await compressBusinessImage(file);
      const path = generateUploadImagePath(compressed.file.type, 'qris');
      const { error: uploadError } = await supabase.storage
        .from(UMKM_IMAGES_BUCKET)
        .upload(path, compressed.file, {
          cacheControl: '3600',
          contentType: compressed.file.type,
        });

      if (uploadError) throw new Error('Gagal mengunggah gambar QRIS.');
      uploadedPath = path;

      const { data: urlData } = supabase.storage.from(UMKM_IMAGES_BUCKET).getPublicUrl(path);
      const { error: rpcError } = await supabase.rpc('merchant_update_store_settings', {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_is_open: merchant.is_open,
        p_supports_pickup: supportsPickup,
        p_supports_local_delivery: supportsLocalDelivery,
        p_supports_customer_courier: supportsCustomerCourier,
        p_estimated_prep_minutes: Number.parseInt(prepMinutes, 10) || 15,
        p_open_hours: openHours.trim() || null,
        p_qris_image_url: urlData.publicUrl,
        p_qris_image_path: path,
      });

      if (rpcError) throw new Error('Gagal menyimpan QRIS ke profil toko.');

      setMerchant((prev) =>
        prev ? { ...prev, qris_image_url: urlData.publicUrl, qris_image_path: path } : prev
      );
      toast.success('Gambar QRIS Pembayaran Asli berhasil diperbarui!');
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from(UMKM_IMAGES_BUCKET).remove([uploadedPath]);
      }
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui QRIS.');
    } finally {
      setIsUploadingQris(false);
    }
  };

  const handleSaveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!merchant || isSavingSettings) return;
    setIsSavingSettings(true);

    const safePickup = supportsPickup || (!supportsLocalDelivery && !supportsCustomerCourier);
    const safePrep = Math.max(5, Math.min(180, Number.parseInt(prepMinutes, 10) || 15));

    try {
      const { error } = await supabase.rpc('merchant_update_store_settings', {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_is_open: merchant.is_open,
        p_supports_pickup: safePickup,
        p_supports_local_delivery: supportsLocalDelivery,
        p_supports_customer_courier: supportsCustomerCourier,
        p_estimated_prep_minutes: safePrep,
        p_open_hours: openHours.trim() || null,
        p_qris_image_url: null,
        p_qris_image_path: null,
      });
      if (error) throw new Error(error.message);

      setMerchant((prev) =>
        prev
          ? {
              ...prev,
              supports_pickup: safePickup,
              supports_local_delivery: supportsLocalDelivery,
              supports_customer_courier: supportsCustomerCourier,
              estimated_prep_minutes: safePrep,
              open_hours: openHours.trim() || prev.open_hours,
            }
          : prev
      );
      toast.success('Pengaturan layanan & jam buka toko disimpan!');
    } catch {
      toast.error('Gagal menyimpan pengaturan toko.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const pendingOrdersCount = orders.filter(
    (o) => o.status === 'pending' || o.status === 'confirmed' || o.status === 'preparing'
  ).length;
  const availableItemsCount = items.filter((it) => it.is_available).length;

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-canvas">
        {merchant ? (
          /* Header Mode Penjual / Seller Center yang kontras & terpisah dari Mode Pembeli */
          <header className="sticky top-0 z-20 border-b border-emerald-700/30 bg-brand-700 px-4 pt-[max(0.65rem,env(safe-area-inset-top))] pb-3 text-white">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                  <Storefront size={22} weight="fill" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-white/20 px-1.5 py-0.5 text-xs leading-none font-extrabold tracking-wide uppercase">
                      Mode Penjual
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs leading-none font-extrabold ${
                        merchant.is_open
                          ? 'bg-emerald-300 text-emerald-950'
                          : 'bg-rose-200 text-rose-950'
                      }`}
                    >
                      {merchant.is_open ? 'BUKA' : 'TUTUP'}
                    </span>
                  </div>
                  <h1 className="mt-1 truncate text-base font-extrabold text-white">
                    {merchant.name}
                  </h1>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={isLoadingData}
                  onClick={() => void loadMerchantWorkspace(merchant, activePin)}
                  aria-label="Muat ulang pesanan dan menu"
                  title="Muat ulang"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 cursor-pointer"
                >
                  <ArrowsClockwise
                    size={19}
                    weight="bold"
                    className={isLoadingData ? 'animate-spin' : ''}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Keluar dari Mode Penjual"
                  title="Keluar Toko"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-rose-500/90 text-white transition-colors hover:bg-rose-600 cursor-pointer"
                >
                  <SignOut size={19} weight="bold" aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>
        ) : (
          /* Header Pintu Masuk Pemilik Toko (Kembali ke Pusat Mitra) */
          <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 pt-[env(safe-area-inset-top)]">
            <Link
              to="/mitra"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100"
            >
              <ArrowLeft size={20} weight="bold" aria-hidden="true" />
              <span>Pusat Mitra</span>
            </Link>
            <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-700">
              Peran Pemilik Toko
            </span>
          </header>
        )}

        <main
          className={[
            'flex-1 space-y-4 px-4 pt-4',
            merchant
              ? 'pb-[calc(6.25rem+env(safe-area-inset-bottom))]'
              : 'pb-[max(2rem,env(safe-area-inset-bottom))]',
          ].join(' ')}
        >
          {isRestoringSession && !merchant ? (
            <section
              role="status"
              aria-live="polite"
              aria-label="Membuka kunci toko yang tersimpan"
              className="space-y-4 rounded-3xl border border-slate-200 bg-surface p-5 shadow-xs"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 rounded-2xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-44" />
                  <Skeleton className="h-4 w-56" />
                </div>
              </div>
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </section>
          ) : !merchant ? (
            <form
              onSubmit={handleLoginSubmit}
              noValidate
              className="space-y-4 rounded-3xl border border-slate-200 bg-surface p-5 shadow-xs"
            >
              <div className="flex flex-col items-center text-center">
                <RoleArtwork role="merchant" className="h-16 w-16" />
                <h2 className="mt-3 text-xl font-extrabold tracking-tight text-ink-primary">
                  Masuk Pemilik Toko
                </h2>
                <span className="mt-1.5 inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-700">
                  No. WA + PIN 6 Angka · Tanpa Email
                </span>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-status-rejected-bg p-3 text-sm font-semibold text-status-rejected-text"
                >
                  <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="merchant-wa" className="block text-sm font-extrabold text-ink-primary">
                  Nomor WhatsApp Toko
                </label>
                <input
                  id="merchant-wa"
                  type="tel"
                  inputMode="tel"
                  value={waInput}
                  onChange={(e) => {
                    setWaInput(e.target.value);
                    setAuthError(null);
                  }}
                  placeholder="0812-3456-7890"
                  className="h-12 w-full rounded-2xl border border-slate-300 bg-canvas px-4 text-base font-semibold text-ink-primary placeholder:font-normal placeholder:text-slate-500 focus:border-brand-600 focus:bg-surface focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="merchant-login-pin" className="block text-sm font-extrabold text-ink-primary">
                    PIN 6 Angka
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPin((prev) => !prev)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
                  >
                    {showPin ? (
                      <EyeSlash size={17} weight="bold" aria-hidden="true" />
                    ) : (
                      <Eye size={17} weight="bold" aria-hidden="true" />
                    )}
                    <span>{showPin ? 'Tutup' : 'Lihat'}</span>
                  </button>
                </div>
                <input
                  id="merchant-login-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setAuthError(null);
                  }}
                  placeholder="••••••"
                  className="h-12 w-full rounded-2xl border border-slate-300 bg-canvas px-4 text-center text-base font-extrabold tracking-[0.35em] text-ink-primary placeholder:tracking-[0.25em] placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
                />
              </div>

              {/* Sakelar Geser Android "Ingat di HP ini" */}
              <button
                type="button"
                role="switch"
                aria-checked={rememberDevice}
                onClick={() => setRememberDevice((prev) => !prev)}
                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl bg-canvas px-3.5 py-2 text-left transition-colors hover:bg-slate-100 cursor-pointer"
              >
                <span className="text-sm font-bold text-ink-primary">Ingat di HP ini</span>
                <span
                  aria-hidden="true"
                  className={[
                    'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
                    rememberDevice ? 'bg-brand-600' : 'bg-slate-300',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                      rememberDevice ? 'translate-x-6' : 'translate-x-1',
                    ].join(' ')}
                  />
                </span>
              </button>

              <Button
                type="submit"
                variant="primary"
                fullWidth
                isLoading={isLoggingIn}
                disabled={isLoggingIn}
                leftIcon={<Key size={19} weight="bold" aria-hidden="true" />}
              >
                {isLoggingIn ? 'Memeriksa...' : 'Buka Mode Penjual'}
              </Button>

              <div className="flex items-center justify-between pt-1 text-xs font-bold text-slate-500">
                <Link
                  to="/daftar"
                  state={{ fromInternal: true }}
                  className="text-brand-700 hover:underline"
                >
                  Daftar UMKM Baru →
                </Link>
                <span>Lupa PIN? Hubungi RT/RW</span>
              </div>
            </form>
          ) : (
            <>
              {/* 1. Sakelar Geser Android Material 1-Ketuk BUKA / TUTUP TOKO */}
              <section
                className={[
                  'rounded-3xl border p-4 shadow-xs transition-colors',
                  merchant.is_open
                    ? 'border-emerald-200 bg-emerald-50/80'
                    : 'border-slate-300 bg-slate-100',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                        merchant.is_open
                          ? 'bg-brand-600 text-white'
                          : 'bg-slate-700 text-white'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          merchant.is_open ? 'bg-emerald-200' : 'bg-rose-400'
                        }`}
                      />
                      <span>{merchant.is_open ? 'TOKO BUKA' : 'TOKO TUTUP'}</span>
                    </span>
                    <p className="mt-1.5 text-xs font-semibold text-slate-600">
                      {merchant.is_open ? 'Siap terima pesanan warga' : 'Pesanan dijeda sementara'}
                    </p>
                  </div>

                  {/* Tactile Android Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={merchant.is_open}
                    aria-label={merchant.is_open ? 'Tutup toko sekarang' : 'Buka toko sekarang'}
                    disabled={isTogglingOpen}
                    onClick={() => void handleToggleStoreOpen()}
                    className={[
                      'relative inline-flex h-12 w-22 shrink-0 items-center rounded-full p-1 transition-colors active:scale-95 disabled:opacity-60 cursor-pointer',
                      merchant.is_open ? 'bg-brand-600' : 'bg-slate-400',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'inline-flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-md transition-transform',
                        merchant.is_open
                          ? 'translate-x-10 text-brand-600'
                          : 'translate-x-0 text-slate-600',
                      ].join(' ')}
                    >
                      {isTogglingOpen ? (
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Power size={21} weight="bold" aria-hidden="true" />
                      )}
                    </span>
                  </button>
                </div>

                {merchant.status !== 'approved' && (
                  <p className="mt-3 rounded-xl bg-amber-100 px-3 py-2 text-xs font-extrabold text-amber-900">
                    Menunggu ACC RT/RW — menu &amp; QRIS sudah bisa disiapkan.
                  </p>
                )}

                {merchant.status === 'approved' && (
                  <Link
                    to={`/usaha/${merchant.slug}`}
                    className="mt-2.5 inline-flex items-center gap-1 text-xs font-extrabold text-brand-700 hover:underline"
                  >
                    <ArrowSquareOut size={14} weight="bold" aria-hidden="true" />
                    <span>Lihat Toko di Katalog</span>
                  </Link>
                )}
              </section>

              {/* 2. 3 Kartu KPI Visual Seller (Sinkron dengan MerchantBottomBar) */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className={[
                    'flex flex-col items-center rounded-2xl border p-3 text-center transition-all active:scale-95 cursor-pointer',
                    activeTab === 'orders'
                      ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600/20'
                      : 'border-slate-200 bg-surface hover:bg-slate-50',
                  ].join(' ')}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                    <Receipt size={20} weight="duotone" aria-hidden="true" />
                  </span>
                  <p className="mt-1.5 text-lg leading-none font-extrabold text-ink-primary tabular-nums">
                    {pendingOrdersCount}
                  </p>
                  <span className="mt-1 text-xs font-bold text-slate-600">Aktif</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('menu')}
                  className={[
                    'flex flex-col items-center rounded-2xl border p-3 text-center transition-all active:scale-95 cursor-pointer',
                    activeTab === 'menu'
                      ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600/20'
                      : 'border-slate-200 bg-surface hover:bg-slate-50',
                  ].join(' ')}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-50 text-orange-600">
                    <BookOpen size={20} weight="duotone" aria-hidden="true" />
                  </span>
                  <p className="mt-1.5 text-lg leading-none font-extrabold text-ink-primary tabular-nums">
                    {availableItemsCount}/{items.length}
                  </p>
                  <span className="mt-1 text-xs font-bold text-slate-600">Menu</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className={[
                    'flex flex-col items-center rounded-2xl border p-3 text-center transition-all active:scale-95 cursor-pointer',
                    activeTab === 'settings'
                      ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-600/20'
                      : 'border-slate-200 bg-surface hover:bg-slate-50',
                  ].join(' ')}
                >
                  <ServiceTileArtwork type="qris" className="h-9 w-9" />
                  <p className="mt-1.5 text-xs leading-none font-extrabold text-ink-primary">
                    {merchant.qris_image_url ? (
                      <span className="text-brand-700">Aktif ✓</span>
                    ) : (
                      <span className="text-amber-700">Kosong</span>
                    )}
                  </p>
                  <span className="mt-1 text-xs font-bold text-slate-600">QRIS</span>
                </button>
              </div>

              {/* TAB 1: PESANAN MASUK */}
              {activeTab === 'orders' && (
                <div className="space-y-3">
                  {orders.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-surface p-6 text-center text-sm text-slate-600">
                      Belum ada pesanan masuk. Bagikan tautan toko Anda ke grup WA warga!
                    </div>
                  ) : (
                    orders.map((order) => {
                      const stMeta = ORDER_STATUS_META[order.status];
                      const payMeta = PAYMENT_STATUS_META[order.payment_status];
                      const isBusy = busyOrderId === order.id;

                      return (
                        <article
                          key={order.id}
                          className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-xs font-extrabold text-brand-700">
                                {order.order_code} · {formatDateTimeShort(order.created_at)}
                              </span>
                              <h3 className="mt-0.5 text-base font-extrabold text-ink-primary">
                                {order.customer_name}
                              </h3>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold ${stMeta.badgeClass}`}
                            >
                              {stMeta.label}
                            </span>
                          </div>

                          <div className="divide-y divide-slate-100 rounded-xl bg-canvas px-3 py-1 text-sm">
                            {order.items.map((it) => (
                              <div key={it.id} className="flex justify-between py-1.5">
                                <span className="font-semibold text-ink-primary">
                                  {it.item_name} ×{it.quantity}
                                </span>
                                <span className="font-bold tabular-nums">
                                  {formatRupiah(it.line_total)}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="space-y-1 text-xs text-slate-700">
                            <p className="flex items-center gap-1.5 font-bold text-ink-primary">
                              <Moped size={17} weight="fill" className="text-brand-600" aria-hidden="true" />
                              <span>{FULFILLMENT_LABELS[order.fulfillment_type].title}</span>
                              {order.delivery_fee > 0 && (
                                <span className="text-brand-700">
                                  ({formatRupiah(order.delivery_fee)})
                                </span>
                              )}
                            </p>
                            {order.delivery_address && (
                              <p>
                                Alamat: {order.delivery_rt ? `RT ${order.delivery_rt}/` : ''}
                                {order.delivery_rw ? `RW ${order.delivery_rw}, ` : ''}
                                {order.delivery_address}
                              </p>
                            )}
                            {order.courier_note && <p>Info Ojek: {order.courier_note}</p>}
                            {order.customer_note && <p>Catatan: {order.customer_note}</p>}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <span className="text-sm font-extrabold text-brand-700 tabular-nums">
                                Total: {formatRupiah(order.total_amount)} (
                                {PAYMENT_METHOD_LABELS[order.payment_method]})
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-bold ${payMeta.badgeClass}`}
                              >
                                {payMeta.label}
                              </span>
                            </div>
                          </div>

                          {order.payment_proof_url && (
                            <button
                              type="button"
                              onClick={() => setZoomProofUrl(order.payment_proof_url)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-800 cursor-pointer"
                            >
                              <QrCode size={16} weight="bold" aria-hidden="true" />
                              <span>Lihat Bukti Bayar QRIS</span>
                            </button>
                          )}

                          {/* Tombol Aksi Alur Status Pesanan */}
                          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                            {order.status === 'pending' && (
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleUpdateOrderStatus(
                                    order.id,
                                    'preparing',
                                    order.payment_proof_url ? 'paid' : undefined
                                  )
                                }
                                leftIcon={<CheckCircle size={17} weight="fill" aria-hidden="true" />}
                                className="flex-1"
                              >
                                Terima &amp; Proses
                              </Button>
                            )}

                            {(order.status === 'confirmed' || order.status === 'preparing') && (
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleUpdateOrderStatus(order.id, 'ready_or_delivering')
                                }
                                leftIcon={<Moped size={17} weight="fill" aria-hidden="true" />}
                                className="flex-1"
                              >
                                {order.fulfillment_type === 'local_delivery'
                                  ? 'Kirim / Antar Sekarang'
                                  : 'Siap Diambil'}
                              </Button>
                            )}

                            {order.status === 'ready_or_delivering' && (
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleUpdateOrderStatus(order.id, 'completed', 'paid')
                                }
                                leftIcon={<CheckCircle size={17} weight="fill" aria-hidden="true" />}
                                className="flex-1"
                              >
                                Tandai Selesai &amp; Lunas
                              </Button>
                            )}

                            <a
                              href={`https://wa.me/${order.customer_whatsapp}?text=${encodeURIComponent(
                                `Halo ${order.customer_name}, info pesanan *${order.order_code}* dari *${merchant.name}*: status saat ini *${stMeta.label}*. Terima kasih!`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-wa-500 px-3 text-xs font-bold text-white hover:bg-wa-600"
                            >
                              <WhatsAppIcon className="h-4 w-4" />
                              <span>Chat Pembeli</span>
                            </a>

                            {order.status !== 'completed' && order.status !== 'cancelled' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  if (window.confirm(`Batalkan pesanan ${order.order_code}?`)) {
                                    void handleUpdateOrderStatus(order.id, 'cancelled');
                                  }
                                }}
                                aria-label={`Batalkan pesanan ${order.order_code}`}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                              >
                                <XCircle size={19} weight="bold" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 2: KELOLA MENU & HARGA */}
              {activeTab === 'menu' && (
                <div className="space-y-3">
                  <Button
                    variant="primary"
                    fullWidth
                    onClick={() => openItemModal()}
                    leftIcon={<Plus size={19} weight="bold" aria-hidden="true" />}
                  >
                    Tambah Produk / Jasa Baru
                  </Button>

                  {items.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-surface p-6 text-center text-sm text-slate-600">
                      Belum ada menu. Tambahkan produk &amp; harga agar warga bisa memesan langsung
                      dari aplikasi!
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-base font-extrabold text-ink-primary">
                                {item.name}
                              </p>
                              {item.description && (
                                <p className="mt-0.5 text-xs text-slate-600">{item.description}</p>
                              )}
                              <p className="mt-1 text-sm font-extrabold text-brand-700 tabular-nums">
                                {formatRupiah(item.price)} / {item.unit_label}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleToggleItemAvailability(item)}
                              className={`min-h-10 shrink-0 rounded-xl px-3 text-xs font-extrabold cursor-pointer ${
                                item.is_available
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {item.is_available ? 'Tersedia' : 'Stok Habis'}
                            </button>
                          </div>

                          <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5">
                            <button
                              type="button"
                              onClick={() => openItemModal(item)}
                              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-xs font-bold text-ink-primary hover:bg-slate-50 cursor-pointer"
                            >
                              <PencilSimple size={15} weight="bold" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteItem(item)}
                              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <Trash size={15} weight="bold" aria-hidden="true" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: QRIS PEMBAYARAN ASLI & LAYANAN ANTAR */}
              {activeTab === 'settings' && (
                <div className="space-y-4">
                  {/* Unggah QRIS Pembayaran Asli */}
                  <section className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs">
                    <div className="flex items-center gap-2">
                      <QrCode size={22} weight="duotone" className="text-blue-700" aria-hidden="true" />
                      <h2 className="text-base font-extrabold text-ink-primary">
                        QRIS Pembayaran Asli Toko
                      </h2>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Unggah foto / gambar QRIS resmi milik usaha Anda (bukan link halaman) agar
                      pelanggan bisa langsung scan &amp; bayar non-tunai saat checkout.
                    </p>

                    <input
                      ref={qrisInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadQris(e)}
                      className="sr-only"
                    />

                    {merchant.qris_image_url && (
                      <img
                        src={merchant.qris_image_url}
                        alt={`QRIS ${merchant.name}`}
                        className="mx-auto max-h-56 rounded-xl border border-blue-200 bg-white p-2 object-contain"
                      />
                    )}

                    <Button
                      variant="secondary"
                      fullWidth
                      disabled={isUploadingQris}
                      isLoading={isUploadingQris}
                      onClick={() => qrisInputRef.current?.click()}
                      leftIcon={
                        isUploadingQris ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <QrCode size={17} weight="bold" className="text-blue-700" aria-hidden="true" />
                        )
                      }
                    >
                      {merchant.qris_image_url ? 'Ganti Gambar QRIS Asli' : 'Unggah Gambar QRIS Asli'}
                    </Button>
                  </section>

                  {/* Opsi Jemput / Antar & Jam Operasional */}
                  <form
                    onSubmit={(e) => void handleSaveSettings(e)}
                    className="space-y-3.5 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
                  >
                    <h2 className="text-base font-extrabold text-ink-primary">
                      Layanan Jemput / Antar &amp; Jam Buka
                    </h2>

                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={supportsPickup}
                        onChange={(e) => setSupportsPickup(e.target.checked)}
                        className="h-5 w-5 accent-brand-600"
                      />
                      <span>Ambil Sendiri ke Toko (Gratis)</span>
                    </label>

                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={supportsLocalDelivery}
                        onChange={(e) => setSupportsLocalDelivery(e.target.checked)}
                        className="h-5 w-5 accent-brand-600"
                      />
                      <span>Antar Ojek / Kurir Warga (Tarif Zona RW)</span>
                    </label>

                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={supportsCustomerCourier}
                        onChange={(e) => setSupportsCustomerCourier(e.target.checked)}
                        className="h-5 w-5 accent-brand-600"
                      />
                      <span>Kirim Ojek Sendiri (GoSend / Grab / Ojek)</span>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-ink-primary">
                          Estimasi Siap (Menit)
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={180}
                          value={prepMinutes}
                          onChange={(e) => setPrepMinutes(e.target.value)}
                          className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-ink-primary">
                          Jam Buka
                        </label>
                        <input
                          type="text"
                          value={openHours}
                          onChange={(e) => setOpenHours(e.target.value)}
                          placeholder="07.00 - 20.00"
                          className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      isLoading={isSavingSettings}
                      disabled={isSavingSettings}
                    >
                      Simpan Pengaturan Toko
                    </Button>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modal Tambah / Edit Menu */}
      <BottomSheet
        isOpen={isItemSheetOpen}
        onClose={() => setIsItemSheetOpen(false)}
        title={editingItem ? 'Edit Produk / Menu' : 'Tambah Produk / Menu'}
        footer={
          <Button
            type="submit"
            form="merchant-item-form"
            variant="primary"
            fullWidth
            isLoading={isSavingItem}
            disabled={isSavingItem}
          >
            Simpan Menu
          </Button>
        }
      >
        <form
          id="merchant-item-form"
          onSubmit={(e) => void handleSaveItem(e)}
          className="space-y-3.5"
        >
          <div className="space-y-1">
            <label className="block text-sm font-bold text-ink-primary">Nama Menu / Jasa *</label>
            <input
              type="text"
              required
              maxLength={80}
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Contoh: Nasi Uduk Komplit"
              className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-sm font-bold text-ink-primary">Harga (Rp) *</label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value.replace(/\D/g, ''))}
                placeholder="15000"
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-bold text-ink-primary">Satuan</label>
              <input
                type="text"
                maxLength={24}
                value={itemUnit}
                onChange={(e) => setItemUnit(e.target.value)}
                placeholder="porsi / pcs / unit"
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-bold text-ink-primary">
              Deskripsi Singkat (Opsional)
            </label>
            <textarea
              rows={2}
              maxLength={180}
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder="Isi lauk, ukuran, atau keterangan layanan..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
            />
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-bold">
            <input
              type="checkbox"
              checked={itemAvailable}
              onChange={(e) => setItemAvailable(e.target.checked)}
              className="h-5 w-5 accent-brand-600"
            />
            <span>Produk sedang tersedia (bisa dipesan)</span>
          </label>
        </form>
      </BottomSheet>

      {zoomProofUrl && (
        <ImageLightbox
          isOpen
          imageUrl={zoomProofUrl}
          alt="Bukti Pembayaran QRIS Pembeli"
          onClose={() => setZoomProofUrl(null)}
        />
      )}

      {merchant && (
        <MerchantBottomBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          pendingOrdersCount={pendingOrdersCount}
          menuCount={items.length}
        />
      )}
    </MobileShell>
  );
}
