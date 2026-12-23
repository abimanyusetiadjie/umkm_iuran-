import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { toast } from 'sonner';
import { MobileShell } from '../components/layout/MobileShell';
import {
  MerchantBottomBar,
  type MerchantSectionTab,
} from '../components/merchant/MerchantBottomBar';
import { RoleArtwork } from '../components/ui/AppArtwork';
import { BottomSheet } from '../components/ui/BottomSheet';
import { Button } from '../components/ui/Button';
import { ImageLightbox } from '../components/ui/ImageLightbox';
import { Skeleton } from '../components/ui/Skeleton';
import { SolarIcon } from '../components/ui/SolarIcon';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon';
import { useAuth } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  BUSINESS_TYPE_META,
  clearMerchantCredentials,
  formatDateTimeShort,
  formatRupiah,
  FULFILLMENT_LABELS,
  getPaymentStatusLabel,
  getStoredMerchantCredentials,
  isMerchantSessionPersistent,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  saveMerchantCredentials,
} from '../lib/commerce';
import {
  compressBusinessImage,
  generateUploadImagePath,
  type CompressedImageResult,
} from '../lib/imageCompressor';
import {
  isOrderSoundEnabled,
  playNewOrderChime,
  setOrderSoundEnabled,
} from '../lib/notificationSound';
import { downloadStorePosterPng } from '../lib/receiptGenerator';
import { supabase, UMKM_IMAGES_BUCKET } from '../lib/supabase';
import { getOpenPoRemaining } from '../lib/communityAnalytics';
import {
  buildMerchantGroupPromoMessage,
  buildWhatsAppShareUrl,
  isValidWhatsAppNumber,
  normalizeWhatsAppNumber,
} from '../lib/whatsapp';
import type {
  BusinessItem,
  BusinessType,
  ItemReview,
  MerchantSessionProfile,
  OrderRecord,
  OrderReview,
  OrderStatus,
} from '../types/database';

type MerchantOrderFilter = 'all' | 'process' | 'delivering' | 'completed' | 'cancelled';

const QUICK_CANCEL_REASONS = [
  'Stok menu sedang habis',
  'Toko tutup mendadak',
  'Lokasi antar di luar jangkauan',
  'Permintaan pembeli',
] as const;

export function MerchantDashboardPage() {
  usePageTitle('Seller Center — Dashboard Penjual');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile, role, loading: authLoading, signOut } = useAuth();

  const [waInput, setWaInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [isAuthSellerMode, setIsAuthSellerMode] = useState<boolean>(false);
  const [needsLinkStore, setNeedsLinkStore] = useState<boolean>(false);
  const [isLinkingStore, setIsLinkingStore] = useState<boolean>(false);
  const [showPinLoginForm, setShowPinLoginForm] = useState<boolean>(
    () => searchParams.get('mode') === 'pin'
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [merchant, setMerchant] = useState<MerchantSessionProfile | null>(null);
  const [activePin, setActivePin] = useState<string>('');
  const [activeTab, setActiveTab] = useState<MerchantSectionTab>('orders');

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [orderFilter, setOrderFilter] = useState<MerchantOrderFilter>('all');
  const [cancelTargetOrder, setCancelTargetOrder] = useState<OrderRecord | null>(null);
  const [cancelReasonText, setCancelReasonText] = useState('');
  const [items, setItems] = useState<BusinessItem[]>([]);
  const [storeReviews, setStoreReviews] = useState<OrderReview[]>([]);
  const [storeItemReviews, setStoreItemReviews] = useState<ItemReview[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isTogglingOpen, setIsTogglingOpen] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // State Live Auto-Sync & Notifikasi Suara Pesanan Baru
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isOrderSoundEnabled());
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [freshOrderIds, setFreshOrderIds] = useState<string[]>([]);
  const knownOrderIdsRef = useRef<Set<string> | null>(null);
  const isFetchingRef = useRef<boolean>(false);

  // State modal tambah/edit menu (+ foto per item menu)
  const [isItemSheetOpen, setIsItemSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BusinessItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemUnit, setItemUnit] = useState('porsi');
  const [itemAvailable, setItemAvailable] = useState(true);
  const [itemPhotoCompressed, setItemPhotoCompressed] = useState<CompressedImageResult | null>(null);
  const [itemPhotoPreview, setItemPhotoPreview] = useState<string | null>(null);
  const [itemClearPhoto, setItemClearPhoto] = useState(false);
  const [isCompressingItemPhoto, setIsCompressingItemPhoto] = useState(false);
  const [isSavingItem, setIsSavingItem] = useState(false);

  // State pengaturan QRIS, layanan & profil toko
  const [supportsPickup, setSupportsPickup] = useState(true);
  const [supportsLocalDelivery, setSupportsLocalDelivery] = useState(true);
  const [supportsCustomerCourier, setSupportsCustomerCourier] = useState(true);
  const [prepMinutes, setPrepMinutes] = useState('15');
  const [openHours, setOpenHours] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isUploadingQris, setIsUploadingQris] = useState(false);

  // State Fitur Khas Hyperlocal: Open PO Tetangga
  const [poEnabled, setPoEnabled] = useState(false);
  const [poSchedule, setPoSchedule] = useState('');
  const [poQuota, setPoQuota] = useState('');
  const [poBookedCount, setPoBookedCount] = useState('0');
  const [isSavingPo, setIsSavingPo] = useState(false);

  // State edit profil & foto sampul toko oleh penjual
  const [profileName, setProfileName] = useState('');
  const [profileOwner, setProfileOwner] = useState('');
  const [profileBusinessType, setProfileBusinessType] = useState<BusinessType>('product');
  const [profileLandmark, setProfileLandmark] = useState('');
  const [profilePriceRange, setProfilePriceRange] = useState('');
  const [profileDescription, setProfileDescription] = useState('');
  const [coverPhotoCompressed, setCoverPhotoCompressed] = useState<CompressedImageResult | null>(null);
  const [coverPhotoPreview, setCoverPhotoPreview] = useState<string | null>(null);
  const [isCompressingCover, setIsCompressingCover] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // State ganti PIN 6 angka
  const [newPinValue, setNewPinValue] = useState('');
  const [confirmPinValue, setConfirmPinValue] = useState('');
  const [isChangingPin, setIsChangingPin] = useState(false);

  const [zoomProofUrl, setZoomProofUrl] = useState<string | null>(null);
  const qrisInputRef = useRef<HTMLInputElement>(null);
  const itemPhotoInputRef = useRef<HTMLInputElement>(null);
  const coverPhotoInputRef = useRef<HTMLInputElement>(null);
  const storeQrContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (itemPhotoPreview && itemPhotoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(itemPhotoPreview);
      }
      if (coverPhotoPreview && coverPhotoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(coverPhotoPreview);
      }
    };
  }, [itemPhotoPreview, coverPhotoPreview]);

  const loadMerchantWorkspace = useCallback(
    async (profile: MerchantSessionProfile, pin: string, silent = false) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      if (!silent) {
        setIsLoadingData(true);
      }
      try {
        const [ordersRes, itemsRes, reviewsRes, itemReviewsRes] = await Promise.all([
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
          supabase
            .from('business_reviews')
            .select('id, order_id, business_id, reviewer_name, rating, comment, created_at')
            .eq('business_id', profile.id)
            .order('created_at', { ascending: false })
            .limit(12),
          supabase
            .from('business_item_reviews')
            .select(
              'id, order_id, business_id, business_item_id, item_name, reviewer_name, rating, comment, created_at'
            )
            .eq('business_id', profile.id)
            .order('created_at', { ascending: false })
            .limit(15),
        ]);

        if (!ordersRes.error && Array.isArray(ordersRes.data)) {
          const nextOrders = ordersRes.data as OrderRecord[];

          if (knownOrderIdsRef.current === null) {
            knownOrderIdsRef.current = new Set(nextOrders.map((o) => o.id));
          } else {
            const newlyArrived = nextOrders.filter(
              (o) => !knownOrderIdsRef.current?.has(o.id)
            );
            if (newlyArrived.length > 0) {
              for (const arrived of newlyArrived) {
                knownOrderIdsRef.current.add(arrived.id);
              }
              const arrivedIds = newlyArrived.map((o) => o.id);
              setFreshOrderIds((prev) => [...new Set([...arrivedIds, ...prev])]);
              window.setTimeout(() => {
                setFreshOrderIds((prev) => prev.filter((id) => !arrivedIds.includes(id)));
              }, 25000);

              playNewOrderChime();
              const latest = newlyArrived[0];
              toast.success(
                newlyArrived.length === 1
                  ? `Pesanan baru ${latest.order_code} dari ${latest.customer_name} (${formatRupiah(latest.total_amount)})`
                  : `${newlyArrived.length} pesanan baru masuk!`,
                {
                  duration: 6000,
                  action: {
                    label: 'Lihat',
                    onClick: () => setActiveTab('orders'),
                  },
                }
              );
            }
          }

          setOrders(nextOrders);
          setLastSyncedAt(
            new Intl.DateTimeFormat('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }).format(new Date())
          );
        }
        if (!itemsRes.error && Array.isArray(itemsRes.data)) {
          setItems(itemsRes.data as BusinessItem[]);
        }
        if (!reviewsRes.error && Array.isArray(reviewsRes.data)) {
          setStoreReviews(reviewsRes.data as OrderReview[]);
        }
        if (!itemReviewsRes.error && Array.isArray(itemReviewsRes.data)) {
          setStoreItemReviews(itemReviewsRes.data as ItemReview[]);
        }
      } finally {
        isFetchingRef.current = false;
        if (!silent) {
          setIsLoadingData(false);
        }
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
    setPoEnabled(Boolean(profile.is_open_po));
    setPoSchedule(profile.po_schedule ?? '');
    setPoQuota(
      typeof profile.po_quota === 'number' && profile.po_quota > 0
        ? String(profile.po_quota)
        : ''
    );
    setPoBookedCount(String(Math.max(0, profile.po_booked_count ?? 0)));
    setProfileName(profile.name);
    setProfileOwner(profile.owner_name);
    setProfileBusinessType(profile.business_type === 'service' ? 'service' : 'product');
    setProfileLandmark(profile.address_landmark);
    setProfilePriceRange(profile.price_range ?? '');
    setProfileDescription(profile.description ?? '');
    setCoverPhotoCompressed(null);
    setCoverPhotoPreview(profile.image_url || null);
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
          const msgLower = error.message.toLowerCase();
          if (
            error.code === 'PGRST202' ||
            error.code === '42883' ||
            msgLower.includes('could not find the function')
          ) {
            throw new Error(
              'Fitur Kelola Toko belum aktif di database. Jalankan docs/schema_umkm_commerce.sql di Supabase terlebih dahulu.'
            );
          }
          throw new Error(error.message || 'Gagal masuk ke dashboard toko.');
        }

        if (!data) {
          clearMerchantCredentials();
          if (!silent) {
            setAuthError('Nomor WhatsApp atau PIN 6 angka tidak cocok.');
          }
          return;
        }

        const profile = data as MerchantSessionProfile;
        knownOrderIdsRef.current = null;
        setFreshOrderIds([]);
        saveMerchantCredentials({ whatsapp: normalizedWa, pin: cleanPin }, shouldRemember);
        hydrateMerchantState(profile, cleanPin);
        await loadMerchantWorkspace(profile, cleanPin, false);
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

  // Pulihkan sesi pemilik toko: prioritas akun Auth `seller`, fallback sesi PIN tersimpan di HP
  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;

    const initSellerSession = async () => {
      // 1. Jalur RBAC v2.0: user sudah login sebagai role 'seller'
      if (user && role === 'seller') {
        setIsRestoringSession(true);
        try {
          const { data, error } = await supabase.rpc('get_my_seller_store');
          if (cancelled) return;
          if (!error && data) {
            const store = data as MerchantSessionProfile;
            knownOrderIdsRef.current = null;
            setFreshOrderIds([]);
            setIsAuthSellerMode(true);
            setNeedsLinkStore(false);
            hydrateMerchantState(store, '');
            await loadMerchantWorkspace(store, '', false);
            return;
          }
          // Akun seller login namun belum terhubung ke toko mana pun
          setIsAuthSellerMode(true);
          setNeedsLinkStore(true);
          setMerchant(null);
          return;
        } finally {
          if (!cancelled) setIsRestoringSession(false);
        }
      }

      // 2. Jalur legacy PIN 6 angka (bila belum login Auth atau login role lain)
      setIsAuthSellerMode(false);
      setNeedsLinkStore(false);
      if (user && role === 'buyer') {
        setIsRestoringSession(false);
        return;
      }

      const stored = getStoredMerchantCredentials();
      if (stored) {
        setWaInput(stored.whatsapp);
        const isPersistent = isMerchantSessionPersistent();
        setRememberDevice(isPersistent);
        await authenticate(stored.whatsapp, stored.pin, true, isPersistent);
      } else {
        setIsRestoringSession(false);
      }
    };

    void initSellerSession();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, role, authenticate, hydrateMerchantState, loadMerchantWorkspace]);

  // Live Auto-Sync pesanan masuk tiap 8 detik & saat kembali ke tab
  useEffect(() => {
    if (!merchant || (!activePin && !isAuthSellerMode)) return;

    const tick = () => {
      if (document.visibilityState === 'visible') {
        void loadMerchantWorkspace(merchant, activePin, true);
      }
    };

    const intervalId = window.setInterval(tick, 8000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadMerchantWorkspace(merchant, activePin, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, [merchant, activePin, isAuthSellerMode, loadMerchantWorkspace]);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setOrderSoundEnabled(next);
    if (next) {
      playNewOrderChime(true);
      toast.success('Suara notifikasi pesanan masuk diaktifkan!');
    } else {
      toast.info('Suara notifikasi disenyapkan.');
    }
  };

  const handleLoginSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void authenticate(waInput, pinInput, false, rememberDevice);
  };

  const handleLinkStoreSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLinkingStore) return;
    const normalizedWa = normalizeWhatsAppNumber(waInput);
    const cleanPin = pinInput.replace(/\D/g, '').trim();
    if (!isValidWhatsAppNumber(normalizedWa) || !/^\d{6}$/.test(cleanPin)) {
      setAuthError('Masukkan Nomor WhatsApp toko dan 6 angka PIN yang valid.');
      return;
    }

    setAuthError(null);
    setIsLinkingStore(true);
    try {
      const { data, error } = await supabase.rpc('link_seller_store_by_pin', {
        p_whatsapp: normalizedWa,
        p_pin: cleanPin,
      });
      if (error || !data) {
        throw new Error(error?.message || 'Gagal menautkan toko. Periksa No. WA dan PIN Anda.');
      }
      const linked = data as MerchantSessionProfile;
      setNeedsLinkStore(false);
      setIsAuthSellerMode(true);
      hydrateMerchantState(linked, '');
      await loadMerchantWorkspace(linked, '', false);
      toast.success(`Toko "${linked.name}" berhasil ditautkan ke akun Penjual Anda!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menautkan toko.';
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setIsLinkingStore(false);
    }
  };

  const handleLogout = async () => {
    clearMerchantCredentials();
    knownOrderIdsRef.current = null;
    setFreshOrderIds([]);
    setLastSyncedAt(null);
    setMerchant(null);
    setActivePin('');
    setPinInput('');
    setOrders([]);
    setItems([]);
    setStoreReviews([]);
    setStoreItemReviews([]);
    setIsAuthSellerMode(false);
    setNeedsLinkStore(false);
    if (user && role === 'seller') {
      await signOut();
      toast.success('Anda telah keluar dari akun Penjual UMKM.');
      navigate('/masuk', { replace: true });
      return;
    }
    toast.success('Anda keluar dari Seller Center.');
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
    nextPayStatus?: 'paid' | 'unpaid',
    cancelReason?: string
  ) => {
    if (!merchant || busyOrderId) return;
    setBusyOrderId(orderId);
    try {
      const baseParams = {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_order_id: orderId,
        p_status: nextStatus,
        p_payment_status: nextPayStatus ?? null,
      };
      const cleanReason = cancelReason?.trim() || null;

      let { error } = await supabase.rpc(
        'merchant_update_order_status',
        cleanReason ? { ...baseParams, p_cancel_reason: cleanReason } : baseParams
      );

      // Fallback otomatis untuk skema v1 jika kolom `cancel_reason` belum diaktifkan
      if (
        error &&
        cleanReason &&
        (error.code === 'PGRST202' || error.message.toLowerCase().includes('could not find'))
      ) {
        const retry = await supabase.rpc('merchant_update_order_status', baseParams);
        error = retry.error;
      }

      if (error) throw new Error(error.message);

      toast.success(`Status pesanan diperbarui: ${ORDER_STATUS_META[nextStatus].label}`);
      setCancelTargetOrder(null);
      setCancelReasonText('');
      await loadMerchantWorkspace(merchant, activePin, false);
    } catch {
      toast.error('Gagal memperbarui status pesanan.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const openItemModal = (item?: BusinessItem) => {
    setItemPhotoCompressed(null);
    setItemClearPhoto(false);
    if (item) {
      setEditingItem(item);
      setItemName(item.name);
      setItemDesc(item.description ?? '');
      setItemPrice(String(item.price));
      setItemUnit(item.unit_label);
      setItemAvailable(item.is_available);
      setItemPhotoPreview(item.image_url ?? null);
    } else {
      setEditingItem(null);
      setItemName('');
      setItemDesc('');
      setItemPrice('');
      setItemUnit('porsi');
      setItemAvailable(true);
      setItemPhotoPreview(null);
    }
    setIsItemSheetOpen(true);
  };

  const handleItemPhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsCompressingItemPhoto(true);
    try {
      const compressed = await compressBusinessImage(file);
      const nextPreview = URL.createObjectURL(compressed.file);
      setItemPhotoPreview((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return nextPreview;
      });
      setItemPhotoCompressed(compressed);
      setItemClearPhoto(false);
      toast.success(`Foto menu siap (${compressed.compressedSizeKB} KB)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses foto menu.');
    } finally {
      setIsCompressingItemPhoto(false);
    }
  };

  const handleSaveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!merchant || isSavingItem || isCompressingItemPhoto) return;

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
    let uploadedItemPath: string | null = null;
    try {
      let nextImageUrl: string | null = null;
      let nextImagePath: string | null = null;

      if (itemPhotoCompressed) {
        const path = generateUploadImagePath(itemPhotoCompressed.file.type, 'item');
        const { error: uploadError } = await supabase.storage
          .from(UMKM_IMAGES_BUCKET)
          .upload(path, itemPhotoCompressed.file, {
            cacheControl: '3600',
            contentType: itemPhotoCompressed.file.type,
          });
        if (uploadError) throw new Error('Gagal mengunggah foto menu.');
        uploadedItemPath = path;
        const { data: urlData } = supabase.storage.from(UMKM_IMAGES_BUCKET).getPublicUrl(path);
        nextImageUrl = urlData.publicUrl;
        nextImagePath = path;
      }

      const baseParams = {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_item_id: editingItem?.id ?? null,
        p_name: cleanName,
        p_description: itemDesc.trim() || null,
        p_price: numericPrice,
        p_unit_label: itemUnit.trim() || 'porsi',
        p_is_available: itemAvailable,
      };

      const wantPhotoParam = Boolean(nextImageUrl || itemClearPhoto);
      let { error } = await supabase.rpc(
        'merchant_upsert_item',
        wantPhotoParam
          ? {
              ...baseParams,
              p_image_url: nextImageUrl,
              p_image_path: nextImagePath,
              p_clear_image: itemClearPhoto,
            }
          : baseParams
      );

      let usedLegacyFallback = false;
      if (
        error &&
        wantPhotoParam &&
        (error.code === 'PGRST202' || error.message.toLowerCase().includes('could not find'))
      ) {
        const fallback = await supabase.rpc('merchant_upsert_item', baseParams);
        error = fallback.error;
        usedLegacyFallback = !fallback.error;
      }

      if (error) throw new Error(error.message);

      if (usedLegacyFallback) {
        toast.success(
          'Menu tersimpan! Jalankan docs/schema_umkm_upgrade_v2.sql di Supabase agar foto menu ikut tersimpan.'
        );
      } else {
        toast.success(editingItem ? 'Menu berhasil diperbarui!' : 'Menu baru berhasil ditambahkan!');
      }
      setIsItemSheetOpen(false);
      await loadMerchantWorkspace(merchant, activePin, false);
    } catch (err) {
      if (uploadedItemPath) {
        await supabase.storage.from(UMKM_IMAGES_BUCKET).remove([uploadedItemPath]);
      }
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan menu.');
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

  const handleSaveOpenPo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!merchant || isSavingPo) return;

    const parsedQuota = poQuota.trim()
      ? Number.parseInt(poQuota.replace(/\D/g, ''), 10)
      : null;
    const safeQuota =
      parsedQuota !== null && Number.isFinite(parsedQuota) && parsedQuota > 0
        ? Math.min(500, parsedQuota)
        : null;
    const parsedBooked = Number.parseInt(poBookedCount.replace(/\D/g, ''), 10);
    const safeBooked = Number.isFinite(parsedBooked) && parsedBooked >= 0 ? parsedBooked : 0;

    if (poEnabled && !poSchedule.trim()) {
      toast.error('Isi jadwal pengantaran / tutup PO agar tetangga tahu waktunya.');
      return;
    }

    setIsSavingPo(true);
    try {
      const { error } = await supabase.rpc('merchant_update_open_po', {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_is_open_po: poEnabled,
        p_po_schedule: poSchedule.trim() || null,
        p_po_quota: safeQuota,
        p_po_booked_count: safeBooked,
      });

      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.message.toLowerCase().includes('could not find')
        ) {
          throw new Error(
            'Jalankan docs/schema_umkm_rbac_v2.sql di Supabase untuk mengaktifkan fitur Open PO Tetangga.'
          );
        }
        throw new Error(error.message);
      }

      setMerchant((prev) =>
        prev
          ? {
              ...prev,
              is_open_po: poEnabled,
              po_schedule: poSchedule.trim() || null,
              po_quota: safeQuota,
              po_booked_count: safeBooked,
            }
          : prev
      );
      toast.success(
        poEnabled
          ? 'Mode Open PO Tetangga aktif & langsung tampil di katalog warga!'
          : 'Mode Open PO Tetangga dinonaktifkan.'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan Open PO.');
    } finally {
      setIsSavingPo(false);
    }
  };

  const handleCoverPhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsCompressingCover(true);
    try {
      const compressed = await compressBusinessImage(file);
      const nextPreview = URL.createObjectURL(compressed.file);
      setCoverPhotoPreview((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return nextPreview;
      });
      setCoverPhotoCompressed(compressed);
      toast.success(`Foto sampul siap (${compressed.compressedSizeKB} KB)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses foto sampul.');
    } finally {
      setIsCompressingCover(false);
    }
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!merchant || isSavingProfile || isCompressingCover) return;

    const cleanName = profileName.trim();
    const cleanOwner = profileOwner.trim();
    const cleanLandmark = profileLandmark.trim();

    if (cleanName.length < 2 || cleanOwner.length < 2 || cleanLandmark.length < 3) {
      toast.error('Nama usaha, nama pemilik, dan patokan alamat wajib diisi lengkap.');
      return;
    }

    setIsSavingProfile(true);
    let uploadedCoverPath: string | null = null;
    try {
      let nextImageUrl: string | null = null;
      let nextImagePath: string | null = null;

      if (coverPhotoCompressed) {
        const path = generateUploadImagePath(coverPhotoCompressed.file.type, 'biz');
        const { error: uploadErr } = await supabase.storage
          .from(UMKM_IMAGES_BUCKET)
          .upload(path, coverPhotoCompressed.file, {
            cacheControl: '3600',
            contentType: coverPhotoCompressed.file.type,
          });
        if (uploadErr) throw new Error('Gagal mengunggah foto sampul toko.');
        uploadedCoverPath = path;
        const { data: urlData } = supabase.storage.from(UMKM_IMAGES_BUCKET).getPublicUrl(path);
        nextImageUrl = urlData.publicUrl;
        nextImagePath = path;
      }

      const baseProfileParams = {
        p_business_id: merchant.id,
        p_pin: activePin,
        p_name: cleanName,
        p_owner_name: cleanOwner,
        p_address_landmark: cleanLandmark,
        p_price_range: profilePriceRange.trim() || null,
        p_description: profileDescription.trim() || null,
        p_image_url: nextImageUrl,
        p_image_path: nextImagePath,
      };

      let { error: rpcError } = await supabase.rpc('merchant_update_store_profile', {
        ...baseProfileParams,
        p_business_type: profileBusinessType,
      });

      // Fallback ke signature 9 argumen jika SQL v1.1 belum dimigrasi di Supabase
      if (
        rpcError &&
        (rpcError.code === 'PGRST202' ||
          rpcError.message.toLowerCase().includes('could not find'))
      ) {
        const legacy = await supabase.rpc('merchant_update_store_profile', baseProfileParams);
        rpcError = legacy.error;
      }

      if (rpcError) {
        if (
          rpcError.code === 'PGRST202' ||
          rpcError.message.toLowerCase().includes('could not find')
        ) {
          throw new Error(
            'Jalankan docs/schema_umkm_community_v1_1.sql di Supabase untuk mengaktifkan edit profil & foto sampul mandiri.'
          );
        }
        throw new Error(rpcError.message);
      }

      setMerchant((prev) =>
        prev
          ? {
              ...prev,
              name: cleanName,
              owner_name: cleanOwner,
              business_type: profileBusinessType,
              address_landmark: cleanLandmark,
              price_range: profilePriceRange.trim() || null,
              description: profileDescription.trim() || prev.description,
              image_url: nextImageUrl ?? prev.image_url,
              image_path: nextImagePath ?? prev.image_path,
            }
          : prev
      );
      setCoverPhotoCompressed(null);
      toast.success('Profil & foto sampul toko berhasil diperbarui!');
    } catch (err) {
      if (uploadedCoverPath) {
        await supabase.storage.from(UMKM_IMAGES_BUCKET).remove([uploadedCoverPath]);
      }
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui profil toko.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!merchant || isChangingPin) return;

    if (!/^\d{6}$/.test(newPinValue)) {
      toast.error('PIN baru wajib tepat 6 angka.');
      return;
    }
    if (newPinValue !== confirmPinValue) {
      toast.error('Konfirmasi PIN baru tidak cocok.');
      return;
    }
    if (newPinValue === activePin) {
      toast.error('PIN baru harus berbeda dari PIN saat ini.');
      return;
    }

    setIsChangingPin(true);
    try {
      const { error: rpcError } = await supabase.rpc('merchant_change_pin', {
        p_business_id: merchant.id,
        p_current_pin: activePin,
        p_new_pin: newPinValue,
      });

      if (rpcError) {
        if (
          rpcError.code === 'PGRST202' ||
          rpcError.message.toLowerCase().includes('could not find')
        ) {
          throw new Error(
            'Jalankan docs/schema_umkm_upgrade_v2.sql di Supabase untuk mengaktifkan fitur ganti PIN terenkripsi.'
          );
        }
        throw new Error(rpcError.message);
      }

      setActivePin(newPinValue);
      saveMerchantCredentials(
        { whatsapp: merchant.whatsapp_number, pin: newPinValue },
        rememberDevice
      );
      setNewPinValue('');
      setConfirmPinValue('');
      toast.success('PIN Kelola Toko berhasil diganti & diperbarui di HP ini!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengganti PIN toko.');
    } finally {
      setIsChangingPin(false);
    }
  };

  const orderStats = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    let processCount = 0;
    let deliveringCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;
    let todayRevenue = 0;
    let todayOrders = 0;
    let totalRevenue = 0;

    for (const o of orders) {
      const isToday = o.created_at.slice(0, 10) === todayKey;
      if (o.status === 'pending' || o.status === 'confirmed' || o.status === 'preparing') {
        processCount += 1;
      } else if (o.status === 'ready_or_delivering') {
        deliveringCount += 1;
      } else if (o.status === 'completed') {
        completedCount += 1;
        totalRevenue += o.total_amount;
      } else if (o.status === 'cancelled') {
        cancelledCount += 1;
      }

      if (isToday && o.status !== 'cancelled') {
        todayOrders += 1;
        todayRevenue += o.total_amount;
      }
    }

    return {
      processCount,
      deliveringCount,
      completedCount,
      cancelledCount,
      todayRevenue,
      todayOrders,
      totalRevenue,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderFilter === 'process') {
        return o.status === 'pending' || o.status === 'confirmed' || o.status === 'preparing';
      }
      if (orderFilter === 'delivering') return o.status === 'ready_or_delivering';
      if (orderFilter === 'completed') return o.status === 'completed';
      if (orderFilter === 'cancelled') return o.status === 'cancelled';
      return true;
    });
  }, [orders, orderFilter]);

  const storePublicUrl = merchant
    ? `${window.location.origin}/usaha/${merchant.slug}`
    : '';

  const groupPromoText = useMemo(() => {
    if (!merchant) return '';
    return buildMerchantGroupPromoMessage({
      businessName: merchant.name,
      rt: merchant.rt,
      rw: merchant.rw,
      addressLandmark: merchant.address_landmark,
      isOpen: merchant.is_open,
      isOpenPo: Boolean(merchant.is_open_po),
      poSchedule: merchant.po_schedule,
      poQuota: merchant.po_quota,
      poBookedCount: merchant.po_booked_count ?? 0,
      hasQris: Boolean(merchant.qris_image_url),
      supportsLocalDelivery: merchant.supports_local_delivery,
      storeUrl: storePublicUrl,
      items: items.map((it) => ({
        name: it.name,
        price: it.price,
        unit_label: it.unit_label,
        is_available: it.is_available,
      })),
    });
  }, [merchant, items, storePublicUrl]);

  const handleCopyGroupPromo = async () => {
    if (!groupPromoText) return;
    try {
      await navigator.clipboard.writeText(groupPromoText);
      toast.success('Teks promo Grup WA RT siap tempel berhasil disalin!');
    } catch {
      toast.error('Gagal menyalin pesan promo.');
    }
  };

  const handleShareGroupPromoWhatsApp = () => {
    if (!groupPromoText) return;
    window.open(buildWhatsAppShareUrl(groupPromoText), '_blank', 'noopener,noreferrer');
    toast.success('WhatsApp dibuka — pilih Grup WA RT / RW / PKK tujuan Anda!');
  };

  const handleDownloadStorePoster = () => {
    if (!merchant) return;
    const qrCanvas = storeQrContainerRef.current?.querySelector('canvas');
    if (!qrCanvas) {
      toast.error('QR toko belum siap, coba beberapa detik lagi.');
      return;
    }
    try {
      downloadStorePosterPng(
        {
          name: merchant.name,
          ownerName: merchant.owner_name,
          rt: merchant.rt,
          rw: merchant.rw,
          addressLandmark: merchant.address_landmark,
          openHours: merchant.open_hours,
          slug: merchant.slug,
          storeUrl: storePublicUrl,
        },
        qrCanvas
      );
      toast.success('Poster QR Warung siap cetak (.png) berhasil diunduh!');
    } catch {
      toast.error('Gagal membuat gambar poster warung.');
    }
  };

  const myBestSellers = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      for (const it of o.items) {
        const key = it.business_item_id ?? it.item_name.trim().toLowerCase();
        const cur = map.get(key) ?? { name: it.item_name, qty: 0, revenue: 0 };
        cur.qty += it.quantity;
        cur.revenue += it.line_total;
        map.set(key, cur);
      }
    }
    return [...map.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 5);
  }, [orders]);

  const avgStoreRating = useMemo(() => {
    if (storeReviews.length === 0) return null;
    return storeReviews.reduce((s, r) => s + r.rating, 0) / storeReviews.length;
  }, [storeReviews]);

  const pendingOrdersCount = orderStats.processCount;

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-canvas">
        {merchant ? (
          /* Header Mode Penjual / Seller Center yang kontras & lega di layar 360px–375px */
          <header className="sticky top-0 z-20 border-b border-emerald-700/30 bg-brand-700 px-3.5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-3 text-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                  <SolarIcon name="shop-2-bold-duotone" size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded bg-white/20 px-1.5 py-0.5 text-[10px] leading-none font-extrabold tracking-wide whitespace-nowrap uppercase">
                    Seller Center
                  </span>
                  <h1 className="mt-0.5 truncate text-sm font-extrabold text-white min-[375px]:text-[15px]">
                    {merchant.name}
                  </h1>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleToggleSound}
                  aria-label={soundEnabled ? 'Senyapkan suara notifikasi' : 'Aktifkan suara notifikasi'}
                  title={soundEnabled ? 'Suara Notifikasi Aktif' : 'Suara Disenyapkan'}
                  className={[
                    'inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer',
                    soundEnabled
                      ? 'bg-emerald-300 text-emerald-950 hover:bg-emerald-200'
                      : 'bg-white/15 text-white/75 hover:bg-white/25',
                  ].join(' ')}
                >
                  <SolarIcon
                    name={soundEnabled ? 'volume-loud-bold-duotone' : 'volume-cross-bold-duotone'}
                    size={17}
                  />
                </button>
                <button
                  type="button"
                  disabled={isLoadingData}
                  onClick={() => void loadMerchantWorkspace(merchant, activePin, false)}
                  aria-label="Muat ulang pesanan dan menu"
                  title="Muat ulang"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 cursor-pointer"
                >
                  <SolarIcon
                    name="refresh-bold-duotone"
                    size={17}
                    className={isLoadingData ? 'animate-spin' : ''}
                  />
                </button>
                <Link
                  to="/"
                  aria-label="Lihat Katalog Publik"
                  title="Lihat Katalog"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                >
                  <SolarIcon name="square-top-down-bold-duotone" size={17} />
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  aria-label="Keluar dari Seller Center"
                  title="Keluar Toko"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/90 text-white transition-colors hover:bg-rose-600 cursor-pointer"
                >
                  <SolarIcon name="logout-2-bold-duotone" size={17} />
                </button>
              </div>
            </div>
          </header>
        ) : (
          /* Header Pintu Masuk Dashboard Penjual */
          <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 pt-[env(safe-area-inset-top)]">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100"
            >
              <SolarIcon name="arrow-left-linear" size={20} />
              <span>Beranda</span>
            </Link>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-800">
              Dashboard Penjual
            </span>
          </header>
        )}

        <main
          className={[
            'flex-1 space-y-4 px-4 pt-4',
            merchant
              ? 'pb-[calc(7.5rem+env(safe-area-inset-bottom))]'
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
          ) : user && role === 'buyer' ? (
            /* Proteksi RBAC: Akun Pembeli tidak dapat mengakses Seller Center */
            <section className="space-y-4 rounded-3xl border border-slate-200 bg-surface p-6 text-center shadow-xs">
              <RoleArtwork role="merchant" className="mx-auto h-16 w-16" />
              <div>
                <h2 className="text-lg font-extrabold text-ink-primary">
                  Area Khusus Penjual UMKM
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Anda sedang masuk sebagai <strong>Pembeli ({profile?.full_name})</strong>. Untuk
                  mengelola toko, silakan keluar lalu masuk atau daftar menggunakan akun{' '}
                  <strong>Penjual UMKM</strong>.
                </p>
              </div>
              <div className="space-y-2.5">
                <Link
                  to="/pembeli"
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand-600 px-4 text-sm font-extrabold text-white hover:bg-brand-700"
                >
                  Kembali ke Dashboard Pembeli
                </Link>
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  onClick={() => {
                    void signOut().then(() => navigate('/masuk?tab=daftar&role=seller'));
                  }}
                >
                  Ganti ke Akun Penjual UMKM
                </Button>
              </div>
            </section>
          ) : user && role === 'seller' && needsLinkStore ? (
            /* Onboarding Akun Seller Baru: Daftarkan Toko Baru atau Tautkan Toko Lama */
            <div className="space-y-4">
              <section className="space-y-3 rounded-3xl border border-emerald-200 bg-surface p-5 shadow-xs">
                <div className="flex items-center gap-3">
                  <RoleArtwork role="merchant" className="h-14 w-14 shrink-0" />
                  <div className="min-w-0">
                    <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                      PENJUAL UMKM
                    </span>
                    <h2 className="mt-1 truncate text-lg font-extrabold text-ink-primary">
                      Halo, {profile?.full_name || 'Mitra Usaha'}!
                    </h2>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Akun Penjual Anda aktif, namun belum terhubung ke toko UMKM. Daftarkan usaha baru
                  atau tautkan toko yang sudah ada di bawah ini.
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <Link
                    to="/daftar"
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 text-sm font-extrabold text-white hover:bg-brand-700"
                  >
                    <SolarIcon name="add-circle-bold-duotone" size={20} />
                    <span>Daftarkan Toko UMKM Baru</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="inline-flex min-h-10 w-full items-center justify-center rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    Keluar dari akun {user.email}
                  </button>
                </div>
              </section>

              <form
                onSubmit={(e) => void handleLinkStoreSubmit(e)}
                className="space-y-3 rounded-3xl border border-slate-200 bg-surface p-5 shadow-xs"
              >
                <h3 className="text-sm font-extrabold text-ink-primary">
                  Sudah Punya Toko Sebelumnya? Tautkan ke Akun Ini
                </h3>
                {authError && (
                  <p className="rounded-xl bg-status-rejected-bg p-2.5 text-xs font-semibold text-status-rejected-text">
                    {authError}
                  </p>
                )}
                <input
                  type="tel"
                  inputMode="tel"
                  value={waInput}
                  onChange={(e) => setWaInput(e.target.value)}
                  placeholder="Nomor WhatsApp Toko (0812...)"
                  className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary focus:border-brand-600 focus:bg-surface focus:outline-none"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="PIN 6 Angka Toko"
                  className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary focus:border-brand-600 focus:bg-surface focus:outline-none"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  fullWidth
                  isLoading={isLinkingStore}
                  disabled={isLinkingStore}
                >
                  Tautkan Toko ke Akun Saya
                </Button>
              </form>
            </div>
          ) : !merchant ? (
            <div className="space-y-4">
              {/* Switcher Jelas: Masuk dengan Email vs Masuk Warung dengan No. WA + PIN */}
              <section className="space-y-3.5 rounded-3xl border border-slate-200 bg-surface p-5 shadow-xs">
                <div className="flex flex-col items-center text-center">
                  <RoleArtwork role="merchant" className="h-14 w-14" />
                  <h2 className="mt-2 text-lg font-extrabold tracking-tight text-ink-primary">
                    Masuk ke Dashboard Penjual
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Kelola pesanan masuk, buka/tutup toko, menu, Open PO, dan QRIS warung Anda.
                  </p>
                </div>

                {/* Pilihan Jalur Login yang Transparan */}
                <div
                  role="tablist"
                  aria-label="Pilih cara masuk pemilik toko"
                  className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!showPinLoginForm}
                    onClick={() => setShowPinLoginForm(false)}
                    className={[
                      'min-h-11 rounded-xl px-2 text-xs font-extrabold transition-colors cursor-pointer',
                      !showPinLoginForm
                        ? 'bg-surface text-brand-700 shadow-xs'
                        : 'text-slate-600 hover:text-ink-primary',
                    ].join(' ')}
                  >
                    Pakai Akun Email
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={showPinLoginForm}
                    onClick={() => setShowPinLoginForm(true)}
                    className={[
                      'min-h-11 rounded-xl px-2 text-xs font-extrabold transition-colors cursor-pointer',
                      showPinLoginForm
                        ? 'bg-surface text-brand-700 shadow-xs'
                        : 'text-slate-600 hover:text-ink-primary',
                    ].join(' ')}
                  >
                    Pakai No. WA + PIN
                  </button>
                </div>

                {!showPinLoginForm ? (
                  <div className="space-y-2.5 pt-1">
                    <Link
                      to="/masuk"
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 text-sm font-extrabold text-white hover:bg-brand-700"
                    >
                      <SolarIcon name="login-2-bold-duotone" size={19} />
                      <span>Masuk dengan Email Penjual</span>
                    </Link>
                    <Link
                      to="/masuk?tab=daftar&role=seller"
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-slate-300 bg-surface px-4 text-sm font-extrabold text-ink-primary hover:bg-slate-50"
                    >
                      Buat Akun Penjual Baru
                    </Link>
                    <p className="pt-1 text-center text-xs text-slate-500">
                      Baru mendaftar toko lewat formulir tanpa email? Pilih tab{' '}
                      <button
                        type="button"
                        onClick={() => setShowPinLoginForm(true)}
                        className="font-extrabold text-brand-700 hover:underline cursor-pointer"
                      >
                        Pakai No. WA + PIN
                      </button>
                      .
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleLoginSubmit} noValidate className="space-y-3.5 pt-1">
                    {authError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-red-200 bg-status-rejected-bg p-3 text-sm font-semibold text-status-rejected-text"
                      >
                        <SolarIcon name="danger-circle-bold-duotone" size={19} className="mt-0.5" />
                        <span>{authError}</span>
                      </div>
                    )}

                    <div className="space-y-1">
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

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label htmlFor="merchant-login-pin" className="block text-sm font-extrabold text-ink-primary">
                          PIN 6 Angka Toko
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowPin((prev) => !prev)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-bold text-brand-700 hover:bg-brand-50 cursor-pointer"
                        >
                          {showPin ? (
                            <SolarIcon name="eye-closed-bold-duotone" size={18} />
                          ) : (
                            <SolarIcon name="eye-bold-duotone" size={18} />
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

                    <button
                      type="button"
                      role="switch"
                      aria-checked={rememberDevice}
                      onClick={() => setRememberDevice((prev) => !prev)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl bg-canvas px-3.5 py-2 text-left transition-colors hover:bg-slate-100 cursor-pointer"
                    >
                      <span className="text-xs font-bold text-ink-primary">
                        Tetap masuk di HP ini
                      </span>
                      <span
                        aria-hidden="true"
                        className={[
                          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
                          rememberDevice ? 'bg-brand-600' : 'bg-slate-300',
                        ].join(' ')}
                      >
                        <span
                          className={[
                            'inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform',
                            rememberDevice ? 'translate-x-5.5' : 'translate-x-1',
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
                      leftIcon={<SolarIcon name="key-bold-duotone" size={20} />}
                    >
                      {isLoggingIn ? 'Memeriksa...' : 'Buka Dashboard Toko'}
                    </Button>

                    <p className="text-center text-xs leading-relaxed text-slate-500">
                      Lupa PIN 6 angka? Hubungi <strong>Pengurus RT/RW</strong> untuk atur ulang
                      PIN toko Anda.
                    </p>
                  </form>
                )}

                <div className="border-t border-slate-100 pt-3 text-center text-xs text-slate-600">
                  Belum pernah mendaftarkan warung/jasa?{' '}
                  <Link to="/daftar" className="font-extrabold text-brand-700 hover:underline">
                    Daftarkan Usaha Gratis →
                  </Link>
                </div>
              </section>
            </div>
          ) : (
            <>
              {/* Sakelar Ringkas 1-Baris BUKA / TUTUP TOKO (selalu mudah dijangkau, tidak memakan tempat) */}
              <section
                className={[
                  'rounded-2xl border px-4 py-3 shadow-xs transition-colors',
                  merchant.is_open
                    ? 'border-emerald-200 bg-emerald-50/75'
                    : 'border-slate-300 bg-slate-100',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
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
                      {merchant.is_open_po && (
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                          OPEN PO
                          {(() => {
                            const rem = getOpenPoRemaining(merchant);
                            return rem !== null ? ` · Sisa ${rem}` : '';
                          })()}
                        </span>
                      )}
                      {merchant.status === 'approved' && (
                        <Link
                          to={`/usaha/${merchant.slug}`}
                          className="truncate text-xs font-extrabold text-brand-700 hover:underline"
                        >
                          Pratinjau →
                        </Link>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-slate-600">
                      {merchant.is_open ? 'Siap menerima pesanan warga' : 'Pesanan dijeda sementara'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={merchant.is_open}
                    aria-label={merchant.is_open ? 'Tutup toko sekarang' : 'Buka toko sekarang'}
                    disabled={isTogglingOpen}
                    onClick={() => void handleToggleStoreOpen()}
                    className={[
                      'relative inline-flex h-11 w-20 shrink-0 items-center rounded-full p-1 transition-colors active:scale-95 disabled:opacity-60 cursor-pointer',
                      merchant.is_open ? 'bg-brand-600' : 'bg-slate-400',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'inline-flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-md transition-transform',
                        merchant.is_open
                          ? 'translate-x-9 text-brand-600'
                          : 'translate-x-0 text-slate-600',
                      ].join(' ')}
                    >
                      {isTogglingOpen ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <SolarIcon name="power-bold-duotone" size={20} />
                      )}
                    </span>
                  </button>
                </div>

                {/* Aksi 1-Ketuk Mesin Distribusi Grup WA RT */}
                <div className="mt-3 flex items-center gap-2 border-t border-emerald-200/70 pt-2.5">
                  <button
                    type="button"
                    onClick={handleShareGroupPromoWhatsApp}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-wa-500 px-3 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-wa-600 cursor-pointer"
                  >
                    <WhatsAppIcon className="h-4 w-4 shrink-0" />
                    <span className="truncate">Sebar Menu ke Grup WA RT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyGroupPromo()}
                    aria-label="Salin teks promo Grup WA RT"
                    className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-surface px-3 text-xs font-extrabold text-ink-primary hover:bg-slate-50 cursor-pointer"
                  >
                    <SolarIcon name="copy-bold-duotone" size={16} />
                    <span>Salin</span>
                  </button>
                </div>

                {merchant.status !== 'approved' && (
                  <p className="mt-2.5 rounded-xl bg-amber-100 px-3 py-2 text-xs font-extrabold text-amber-900">
                    Menunggu ACC Admin — menu &amp; QRIS sudah dapat disiapkan sekarang.
                  </p>
                )}
              </section>

              {/* TAB 1: PESANAN MASUK (Bersih, Langsung Fokus Pesanan!) */}
              {activeTab === 'orders' && (
                <div className="space-y-3">
                  {/* Indikator Pantauan Pesanan Live + Status Suara */}
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-brand-50/70 px-3.5 py-2.5 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-2 font-extrabold text-brand-700">
                      <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-brand-600" />
                      <span className="truncate">
                        Pantau Live{lastSyncedAt ? ` · ${lastSyncedAt}` : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleSound}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-extrabold text-ink-primary shadow-xs cursor-pointer"
                    >
                      <SolarIcon
                        name={soundEnabled ? 'bell-bing-bold-duotone' : 'volume-cross-bold-duotone'}
                        size={14}
                        className={soundEnabled ? 'text-brand-600' : 'text-slate-400'}
                      />
                      <span>{soundEnabled ? 'Suara On' : 'Senyap'}</span>
                    </button>
                  </div>

                  {/* Filter Status Pesanan (Horizontal Pills) */}
                  {orders.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                      {(
                        [
                          { key: 'all', label: 'Semua', count: orders.length },
                          { key: 'process', label: 'Perlu Proses', count: orderStats.processCount },
                          { key: 'delivering', label: 'Diantar/Siap', count: orderStats.deliveringCount },
                          { key: 'completed', label: 'Selesai', count: orderStats.completedCount },
                          { key: 'cancelled', label: 'Batal', count: orderStats.cancelledCount },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setOrderFilter(tab.key)}
                          className={[
                            'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-extrabold transition-colors cursor-pointer',
                            orderFilter === tab.key
                              ? 'bg-brand-600 text-white'
                              : 'border border-slate-200 bg-surface text-ink-primary hover:bg-slate-50',
                          ].join(' ')}
                        >
                          <span>{tab.label}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none ${
                              orderFilter === tab.key
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {tab.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {filteredOrders.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-surface p-6 text-center text-sm text-slate-600">
                      {orders.length === 0
                        ? 'Belum ada pesanan masuk. Halaman ini otomatis berbunyi saat pesanan baru datang.'
                        : 'Tidak ada pesanan pada filter status ini.'}
                    </div>
                  ) : (
                    filteredOrders.map((order) => {
                      const stMeta = ORDER_STATUS_META[order.status];
                      const payMeta = PAYMENT_STATUS_META[order.payment_status];
                      const isBusy = busyOrderId === order.id;
                      const isFresh = freshOrderIds.includes(order.id);

                      return (
                        <article
                          key={order.id}
                          className={[
                            'space-y-3 rounded-2xl border bg-surface p-4 shadow-xs transition-colors',
                            isFresh ? 'border-brand-600 ring-2 ring-brand-600/20' : 'border-slate-200',
                          ].join(' ')}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {isFresh && (
                                  <span className="rounded-md bg-brand-600 px-1.5 py-0.5 text-[11px] leading-none font-extrabold text-white">
                                    BARU
                                  </span>
                                )}
                                <span className="text-xs font-extrabold text-brand-700">
                                  {order.order_code} · {formatDateTimeShort(order.created_at)}
                                </span>
                              </div>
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
                              <div key={it.id} className="flex items-start justify-between gap-2.5 py-1.5">
                                <span className="min-w-0 flex-1 font-semibold text-ink-primary">
                                  {it.item_name} <span className="font-bold text-brand-700">×{it.quantity}</span>
                                </span>
                                <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">
                                  {formatRupiah(it.line_total)}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="space-y-1 text-xs text-slate-700">
                            <p className="flex items-center gap-1.5 font-bold text-ink-primary">
                              <SolarIcon name="scooter-bold-duotone" size={18} className="text-brand-600" />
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
                            {order.status === 'cancelled' && order.cancel_reason && (
                              <p className="font-bold text-red-700">
                                Alasan Batal: {order.cancel_reason}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <span className="text-sm font-extrabold text-brand-700 tabular-nums">
                                Total: {formatRupiah(order.total_amount)} (
                                {PAYMENT_METHOD_LABELS[order.payment_method]})
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-bold ${payMeta.badgeClass}`}
                              >
                                {getPaymentStatusLabel(order.payment_status, order.payment_method)}
                              </span>
                            </div>
                          </div>

                          {order.payment_proof_url && (
                            <button
                              type="button"
                              onClick={() => setZoomProofUrl(order.payment_proof_url)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-800 cursor-pointer"
                            >
                              <SolarIcon name="qr-code-bold-duotone" size={17} />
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
                                leftIcon={<SolarIcon name="check-circle-bold-duotone" size={18} />}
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
                                leftIcon={<SolarIcon name="scooter-bold-duotone" size={18} />}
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
                                leftIcon={<SolarIcon name="check-circle-bold-duotone" size={18} />}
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
                                  setCancelTargetOrder(order);
                                  setCancelReasonText('');
                                }}
                                aria-label={`Batalkan pesanan ${order.order_code}`}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                              >
                                <SolarIcon name="close-circle-bold-duotone" size={20} />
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
                    leftIcon={<SolarIcon name="add-circle-bold-duotone" size={20} />}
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
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              {item.image_url ? (
                                <img
                                  src={item.image_url}
                                  alt={item.name}
                                  loading="lazy"
                                  className="h-14 w-14 shrink-0 rounded-xl bg-slate-100 object-cover"
                                />
                              ) : (
                                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                                  <SolarIcon name="gallery-bold-duotone" size={22} />
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-base font-extrabold text-ink-primary">
                                    {item.name}
                                  </p>
                                  {(item.rating_count ?? 0) > 0 &&
                                    typeof item.rating_avg === 'number' && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-700">
                                        <SolarIcon
                                          name="star-bold-duotone"
                                          size={12}
                                          className="text-amber-500"
                                        />
                                        {item.rating_avg.toFixed(1)} ({item.rating_count})
                                      </span>
                                    )}
                                </div>
                                {item.description && (
                                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                                    {item.description}
                                  </p>
                                )}
                                <p className="mt-1 text-sm font-extrabold text-brand-700 tabular-nums">
                                  {formatRupiah(item.price)} / {item.unit_label}
                                </p>
                              </div>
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
                              <SolarIcon name="pen-new-square-bold-duotone" size={17} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteItem(item)}
                              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <SolarIcon name="trash-bin-trash-bold-duotone" size={17} />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: PERFORMA, OMZET, BEST SELLER & ULASAN PELANGGAN */}
              {activeTab === 'performance' && (
                <div className="space-y-4">
                  <section className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl border border-emerald-200/80 bg-surface p-3.5 shadow-xs">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                        <SolarIcon
                          name="wallet-money-bold-duotone"
                          size={16}
                          className="text-brand-600"
                        />
                        <span>Omzet Hari Ini</span>
                      </div>
                      <p className="mt-1.5 truncate text-lg font-extrabold text-brand-700 tabular-nums">
                        {formatRupiah(orderStats.todayRevenue)}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                        {orderStats.todayOrders} pesanan hari ini
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-surface p-3.5 shadow-xs">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                        <SolarIcon
                          name="chart-2-bold-duotone"
                          size={16}
                          className="text-blue-600"
                        />
                        <span>Total Selesai</span>
                      </div>
                      <p className="mt-1.5 truncate text-lg font-extrabold text-ink-primary tabular-nums">
                        {formatRupiah(orderStats.totalRevenue)}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                        {orderStats.completedCount} pesanan tuntas
                      </p>
                    </div>

                    <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 shadow-xs">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                        <SolarIcon name="star-bold-duotone" size={16} className="text-amber-500" />
                        <span>Rating Toko</span>
                      </div>
                      <p className="mt-1.5 text-xl font-extrabold text-amber-700 tabular-nums">
                        {avgStoreRating !== null ? avgStoreRating.toFixed(1) : '—'}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-amber-800">
                        {storeReviews.length} transaksi · {storeItemReviews.length} item
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-surface p-3.5 shadow-xs">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                        <SolarIcon name="book-2-bold-duotone" size={16} className="text-orange-600" />
                        <span>Produk / Menu</span>
                      </div>
                      <p className="mt-1.5 text-xl font-extrabold text-ink-primary tabular-nums">
                        {items.filter((i) => i.is_available).length}/{items.length}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                        Menu siap dipesan
                      </p>
                    </div>
                  </section>

                  {/* Top 5 Menu Terlaris Toko */}
                  <section className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-ink-primary">
                        <SolarIcon name="cup-star-bold-duotone" size={18} className="text-amber-500" />
                        <span>Produk / Jasa Terlaris Toko Anda</span>
                      </h2>
                      <span className="text-xs font-bold text-slate-500">Top 5</span>
                    </div>
                    {myBestSellers.length === 0 ? (
                      <p className="rounded-xl bg-canvas p-4 text-center text-xs text-slate-500">
                        Belum ada data penjualan. Pesanan yang masuk otomatis direkap di sini.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {myBestSellers.map((bs, idx) => (
                          <div
                            key={`${bs.name}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-canvas px-3 py-2.5 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-extrabold text-white">
                                {idx + 1}
                              </span>
                              <span className="truncate font-extrabold text-ink-primary">
                                {bs.name}
                              </span>
                            </div>
                            <span className="shrink-0 font-extrabold text-brand-700 tabular-nums">
                              {bs.qty}× · {formatRupiah(bs.revenue)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Seluruh Ulasan Pelanggan */}
                  <section className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-ink-primary">
                        <SolarIcon name="star-bold-duotone" size={18} className="text-amber-500" />
                        <span>Ulasan Pelanggan</span>
                      </h2>
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-700">
                        {storeReviews.length + storeItemReviews.length} ulasan
                      </span>
                    </div>

                    {storeReviews.length === 0 && storeItemReviews.length === 0 ? (
                      <p className="rounded-xl bg-canvas p-4 text-center text-xs text-slate-500">
                        Belum ada ulasan warga. Ulasan muncul setelah pembeli menilai pesanan yang
                        selesai.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {storeReviews.map((rev) => (
                          <article
                            key={rev.id}
                            className="rounded-xl border border-slate-100 bg-canvas p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-extrabold text-ink-primary">
                                {rev.reviewer_name}
                              </span>
                              <span className="shrink-0 font-extrabold text-amber-600">
                                ★ {rev.rating}/5
                              </span>
                            </div>
                            {rev.comment && (
                              <p className="mt-1 text-slate-700">“{rev.comment}”</p>
                            )}
                            <p className="mt-1 text-[11px] text-slate-400">
                              Transaksi · {formatDateTimeShort(rev.created_at)}
                            </p>
                          </article>
                        ))}

                        {storeItemReviews.map((ir) => (
                          <article
                            key={ir.id}
                            className="rounded-xl border border-emerald-100 bg-brand-50/40 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-extrabold text-brand-700">
                                {ir.item_name}
                              </span>
                              <span className="shrink-0 font-extrabold text-amber-600">
                                ★ {ir.rating}/5
                              </span>
                            </div>
                            {ir.comment && (
                              <p className="mt-1 text-slate-700">“{ir.comment}”</p>
                            )}
                            <p className="mt-1 text-[11px] text-slate-500">
                              {ir.reviewer_name} · {formatDateTimeShort(ir.created_at)}
                            </p>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 4: QRIS PEMBAYARAN ASLI & PENGATURAN TOKO */}
              {activeTab === 'settings' && (
                <div className="space-y-4">
                  {/* Unggah QRIS Pembayaran Asli */}
                  <section className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs">
                    <div className="flex items-center gap-2">
                      <SolarIcon name="qr-code-bold-duotone" size={23} className="text-blue-700" />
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
                          <SolarIcon name="qr-code-bold-duotone" size={18} className="text-blue-700" />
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

                  {/* Fitur Khas Hyperlocal: Mode Open PO Tetangga */}
                  <form
                    onSubmit={(e) => void handleSaveOpenPo(e)}
                    className="space-y-3.5 rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                          FITUR KHAS KOMUNITAS RT/RW
                        </span>
                        <h2 className="mt-1 text-base font-extrabold text-ink-primary">
                          Mode Open PO Tetangga (Pre-Order)
                        </h2>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={poEnabled}
                        aria-label="Aktifkan mode Open PO Tetangga"
                        onClick={() => setPoEnabled((prev) => !prev)}
                        className={[
                          'relative inline-flex h-9 w-16 shrink-0 items-center rounded-full p-1 transition-colors cursor-pointer',
                          poEnabled ? 'bg-amber-600' : 'bg-slate-300',
                        ].join(' ')}
                      >
                        <span
                          className={[
                            'inline-block h-7 w-7 rounded-full bg-white shadow-sm transition-transform',
                            poEnabled ? 'translate-x-7' : 'translate-x-0',
                          ].join(' ')}
                        />
                      </button>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-700">
                      Cocok untuk masakan rumahan, kue basah, katering, atau jadwal servis akhir
                      pekan — pesanan PO tidak lagi tenggelam di chat Grup WA RT.
                    </p>

                    <div className="space-y-1">
                      <label htmlFor="po-schedule" className="block text-xs font-bold text-ink-primary">
                        Jadwal Pengantaran &amp; Batas Tutup PO {poEnabled && <span className="text-red-600">*</span>}
                      </label>
                      <input
                        id="po-schedule"
                        type="text"
                        maxLength={120}
                        value={poSchedule}
                        onChange={(e) => setPoSchedule(e.target.value)}
                        placeholder="Pengantaran Minggu Pagi · Tutup PO Sabtu 18.00"
                        className="h-12 w-full rounded-xl border border-amber-300 bg-surface px-3 text-base text-ink-primary focus:border-amber-600 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label htmlFor="po-quota" className="block text-xs font-bold text-ink-primary">
                          Kuota Maksimal (Opsional)
                        </label>
                        <input
                          id="po-quota"
                          type="text"
                          inputMode="numeric"
                          maxLength={3}
                          value={poQuota}
                          onChange={(e) => setPoQuota(e.target.value.replace(/\D/g, ''))}
                          placeholder="Misal: 20"
                          className="h-12 w-full rounded-xl border border-amber-300 bg-surface px-3 text-base text-ink-primary focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="po-booked" className="block text-xs font-bold text-ink-primary">
                          Slot Sudah Terisi
                        </label>
                        <input
                          id="po-booked"
                          type="text"
                          inputMode="numeric"
                          maxLength={3}
                          value={poBookedCount}
                          onChange={(e) => setPoBookedCount(e.target.value.replace(/\D/g, ''))}
                          placeholder="0"
                          className="h-12 w-full rounded-xl border border-amber-300 bg-surface px-3 text-base text-ink-primary focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      isLoading={isSavingPo}
                      disabled={isSavingPo}
                    >
                      {poEnabled ? 'Simpan & Aktifkan Open PO' : 'Simpan Pengaturan Open PO'}
                    </Button>
                  </form>

                  {/* Edit Profil & Foto Sampul Toko Mandiri */}
                  <form
                    onSubmit={(e) => void handleSaveProfile(e)}
                    className="space-y-3.5 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
                  >
                    <div className="flex items-center gap-2">
                      <SolarIcon name="camera-bold-duotone" size={22} className="text-brand-600" />
                      <h2 className="text-base font-extrabold text-ink-primary">
                        Profil &amp; Foto Sampul Toko
                      </h2>
                    </div>

                    <input
                      ref={coverPhotoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleCoverPhotoChange(e)}
                      className="sr-only"
                    />

                    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-canvas p-2.5">
                      {coverPhotoPreview ? (
                        <img
                          src={coverPhotoPreview}
                          alt={merchant.name}
                          className="h-16 w-20 shrink-0 rounded-xl bg-slate-100 object-cover"
                        />
                      ) : (
                        <span className="flex h-16 w-20 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-500">
                          <SolarIcon name="shop-2-bold-duotone" size={24} />
                        </span>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-xs font-bold text-ink-primary">
                          {coverPhotoCompressed
                            ? `Foto baru siap (${coverPhotoCompressed.compressedSizeKB} KB)`
                            : 'Foto sampul warung/produk utama'}
                        </p>
                        <button
                          type="button"
                          disabled={isCompressingCover || isSavingProfile}
                          onClick={() => coverPhotoInputRef.current?.click()}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3 text-xs font-extrabold text-ink-primary hover:bg-slate-50 cursor-pointer"
                        >
                          {isCompressingCover ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <SolarIcon name="camera-bold-duotone" size={16} className="text-brand-600" />
                          )}
                          <span>{isCompressingCover ? 'Mengompres...' : 'Ganti Foto'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="prof-name" className="block text-xs font-bold text-ink-primary">
                        Nama Usaha
                      </label>
                      <input
                        id="prof-name"
                        type="text"
                        maxLength={80}
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <p className="block text-xs font-bold text-ink-primary">
                        Jenis Usaha (Produk / Jasa)
                      </p>
                      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Jenis usaha">
                        {(['product', 'service'] as const).map((typeKey) => {
                          const isSelected = profileBusinessType === typeKey;
                          const meta = BUSINESS_TYPE_META[typeKey];
                          return (
                            <button
                              key={typeKey}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              onClick={() => setProfileBusinessType(typeKey)}
                              className={[
                                'min-h-11 rounded-xl border px-3 py-2 text-left text-xs font-extrabold transition-colors cursor-pointer',
                                isSelected
                                  ? typeKey === 'service'
                                    ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                                    : 'border-brand-600 bg-brand-50 text-emerald-950'
                                  : 'border-slate-300 bg-canvas text-ink-primary hover:bg-slate-100',
                              ].join(' ')}
                            >
                              {meta.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label htmlFor="prof-owner" className="block text-xs font-bold text-ink-primary">
                          Nama Pemilik
                        </label>
                        <input
                          id="prof-owner"
                          type="text"
                          maxLength={60}
                          value={profileOwner}
                          onChange={(e) => setProfileOwner(e.target.value)}
                          className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="prof-price" className="block text-xs font-bold text-ink-primary">
                          Kisaran Harga
                        </label>
                        <input
                          id="prof-price"
                          type="text"
                          maxLength={60}
                          value={profilePriceRange}
                          onChange={(e) => setProfilePriceRange(e.target.value)}
                          placeholder="Mulai Rp 10.000"
                          className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="prof-landmark" className="block text-xs font-bold text-ink-primary">
                        Patokan Alamat (RT {merchant.rt} / RW {merchant.rw})
                      </label>
                      <input
                        id="prof-landmark"
                        type="text"
                        maxLength={160}
                        value={profileLandmark}
                        onChange={(e) => setProfileLandmark(e.target.value)}
                        className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="prof-desc" className="block text-xs font-bold text-ink-primary">
                        Deskripsi Singkat
                      </label>
                      <textarea
                        id="prof-desc"
                        rows={2}
                        maxLength={350}
                        value={profileDescription}
                        onChange={(e) => setProfileDescription(e.target.value)}
                        placeholder="Menu andalan atau info tambahan..."
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="secondary"
                      fullWidth
                      isLoading={isSavingProfile}
                      disabled={isSavingProfile || isCompressingCover}
                    >
                      Simpan Profil &amp; Foto Toko
                    </Button>
                  </form>

                  {/* Keamanan: Ganti PIN 6 Angka Pemilik Toko */}
                  <form
                    onSubmit={(e) => void handleChangePin(e)}
                    className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
                  >
                    <div className="flex items-center gap-2">
                      <SolarIcon
                        name="lock-password-bold-duotone"
                        size={22}
                        className="text-amber-600"
                      />
                      <h2 className="text-base font-extrabold text-ink-primary">
                        Ganti PIN Kelola Toko
                      </h2>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label htmlFor="new-pin" className="block text-xs font-bold text-ink-primary">
                          PIN Baru (6 Angka)
                        </label>
                        <input
                          id="new-pin"
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={newPinValue}
                          onChange={(e) =>
                            setNewPinValue(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="••••••"
                          className="h-12 w-full rounded-xl border border-slate-300 px-3 text-center text-base font-bold tracking-[0.25em] text-ink-primary placeholder:tracking-normal focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="confirm-pin" className="block text-xs font-bold text-ink-primary">
                          Ulangi PIN Baru
                        </label>
                        <input
                          id="confirm-pin"
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={confirmPinValue}
                          onChange={(e) =>
                            setConfirmPinValue(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="••••••"
                          className="h-12 w-full rounded-xl border border-slate-300 px-3 text-center text-base font-bold tracking-[0.25em] text-ink-primary placeholder:tracking-normal focus:border-brand-600 focus:outline-none"
                        />
                      </div>
                    </div>
                    <Button
                      type="submit"
                      variant="secondary"
                      fullWidth
                      isLoading={isChangingPin}
                      disabled={isChangingPin || newPinValue.length !== 6}
                    >
                      Perbarui PIN Toko
                    </Button>
                  </form>

                  {/* Mesin Distribusi Grup WhatsApp RT/RW */}
                  <section className="space-y-3 rounded-2xl border border-emerald-200 bg-brand-50/40 p-4 shadow-xs">
                    <div className="flex items-center gap-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-wa-500 text-white">
                        <WhatsAppIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-base font-extrabold text-ink-primary">
                          Mesin Sebar Grup WA RT / PKK
                        </h2>
                        <p className="text-xs text-slate-600">
                          Otomatis susun daftar menu harga warung (0% komisi) + link pesan langsung
                        </p>
                      </div>
                    </div>

                    <div className="max-h-48 overflow-y-auto rounded-xl border border-emerald-200/80 bg-surface p-3 text-xs leading-relaxed whitespace-pre-line text-slate-700">
                      {groupPromoText}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="whatsapp"
                        size="sm"
                        onClick={handleShareGroupPromoWhatsApp}
                        className="px-2.5 text-xs whitespace-nowrap"
                        leftIcon={<WhatsAppIcon className="h-4 w-4" />}
                      >
                        Kirim ke Grup WA
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleCopyGroupPromo()}
                        className="px-2.5 text-xs whitespace-nowrap"
                        leftIcon={<SolarIcon name="copy-bold-duotone" size={17} />}
                      >
                        Salin Pesan
                      </Button>
                    </div>
                  </section>

                  {/* Cetak Poster QR Warung Siap Pajang (PNG A5) */}
                  <section className="space-y-3 rounded-2xl border border-emerald-200 bg-surface p-4 shadow-xs">
                    <div className="flex items-center gap-2">
                      <SolarIcon name="printer-bold-duotone" size={22} className="text-brand-600" />
                      <h2 className="text-base font-extrabold text-ink-primary">
                        Poster QR Warung Siap Cetak
                      </h2>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Cetak &amp; pajang di gerobak/meja kasir agar tetangga tinggal scan untuk melihat
                      menu dan langsung pesan online.
                    </p>

                    <div
                      ref={storeQrContainerRef}
                      className="flex flex-col items-center rounded-2xl border border-slate-200 bg-canvas p-4"
                    >
                      <div className="rounded-xl bg-white p-2 shadow-xs">
                        <QRCodeCanvas
                          value={storePublicUrl}
                          size={156}
                          marginSize={4}
                          level="M"
                        />
                      </div>
                      <p className="mt-2.5 text-center text-xs font-extrabold text-ink-primary">
                        {merchant.name}
                      </p>
                      <p className="text-[11px] font-semibold text-brand-700">
                        RT {merchant.rt} / RW {merchant.rw} · Meruya Utara
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={handleDownloadStorePoster}
                        className="px-2.5 text-xs whitespace-nowrap"
                        leftIcon={<SolarIcon name="download-minimalistic-bold-duotone" size={17} />}
                      >
                        Poster PNG
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="px-2.5 text-xs whitespace-nowrap"
                        onClick={() => {
                          void navigator.clipboard
                            .writeText(storePublicUrl)
                            .then(() => toast.success('Tautan toko berhasil disalin!'))
                            .catch(() => toast.error('Gagal menyalin tautan toko.'));
                        }}
                        leftIcon={<SolarIcon name="copy-bold-duotone" size={17} />}
                      >
                        Salin Link
                      </Button>
                    </div>
                  </section>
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
            disabled={isSavingItem || isCompressingItemPhoto}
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
          {/* Foto per Item Menu (Opsional, Otomatis Kompresi WebP) */}
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-ink-primary">
              Foto Menu <span className="text-xs font-normal text-slate-500">(Opsional)</span>
            </label>
            <input
              ref={itemPhotoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleItemPhotoChange(e)}
              className="sr-only"
            />
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-canvas p-2.5">
              {itemPhotoPreview && !itemClearPhoto ? (
                <img
                  src={itemPhotoPreview}
                  alt="Pratinjau foto menu"
                  className="h-16 w-16 shrink-0 rounded-xl bg-slate-100 object-cover"
                />
              ) : (
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-200/80 text-slate-400">
                  <SolarIcon name="gallery-bold-duotone" size={24} />
                </span>
              )}
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isCompressingItemPhoto || isSavingItem}
                  onClick={() => itemPhotoInputRef.current?.click()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3 text-xs font-extrabold text-ink-primary hover:bg-slate-50 cursor-pointer"
                >
                  {isCompressingItemPhoto ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <SolarIcon name="camera-bold-duotone" size={16} className="text-brand-600" />
                  )}
                  <span>
                    {isCompressingItemPhoto
                      ? 'Mengompres...'
                      : itemPhotoPreview && !itemClearPhoto
                        ? 'Ganti Foto'
                        : 'Pilih Foto'}
                  </span>
                </button>
                {itemPhotoPreview && !itemClearPhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      setItemPhotoCompressed(null);
                      setItemPhotoPreview(null);
                      setItemClearPhoto(true);
                    }}
                    className="inline-flex min-h-10 items-center rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>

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

      {/* Bottom Sheet Alasan Pembatalan Pesanan */}
      <BottomSheet
        isOpen={Boolean(cancelTargetOrder)}
        onClose={() => {
          if (!busyOrderId) {
            setCancelTargetOrder(null);
            setCancelReasonText('');
          }
        }}
        title={`Batalkan ${cancelTargetOrder?.order_code ?? 'Pesanan'}?`}
        description="Pilih alasan pembatalan agar pembeli mendapat kejelasan di halaman lacak pesanan."
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              disabled={Boolean(busyOrderId)}
              onClick={() => {
                setCancelTargetOrder(null);
                setCancelReasonText('');
              }}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="danger"
              fullWidth
              isLoading={Boolean(cancelTargetOrder && busyOrderId === cancelTargetOrder.id)}
              disabled={Boolean(busyOrderId)}
              onClick={() => {
                if (cancelTargetOrder) {
                  void handleUpdateOrderStatus(
                    cancelTargetOrder.id,
                    'cancelled',
                    undefined,
                    cancelReasonText || 'Dibatalkan oleh pemilik toko'
                  );
                }
              }}
            >
              Ya, Batalkan
            </Button>
          </div>
        }
      >
        <div className="space-y-3.5">
          <div className="flex flex-wrap gap-2">
            {QUICK_CANCEL_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => setCancelReasonText(reason)}
                className={[
                  'inline-flex min-h-10 items-center rounded-full px-3.5 text-xs font-bold transition-colors cursor-pointer',
                  cancelReasonText === reason
                    ? 'bg-red-600 text-white'
                    : 'border border-slate-200 bg-canvas text-ink-primary hover:bg-slate-100',
                ].join(' ')}
              >
                {reason}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <label htmlFor="cancel-reason-input" className="block text-xs font-bold text-ink-primary">
              Keterangan Tambahan (Opsional)
            </label>
            <input
              id="cancel-reason-input"
              type="text"
              maxLength={140}
              value={cancelReasonText}
              onChange={(e) => setCancelReasonText(e.target.value)}
              placeholder="Misal: Nasi uduk baru matang jam 09.00"
              className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-3.5 text-base text-ink-primary focus:border-brand-600 focus:outline-none"
            />
          </div>
        </div>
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
