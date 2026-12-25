import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  BookOpen,
  Scissors,
  ShoppingBasket,
  Store,
  Utensils,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  OrderCheckoutSheet,
  type CartEntry,
} from '../components/detail/OrderCheckoutSheet';
import { RealQrisCard } from '../components/detail/RealQrisCard';
import { StickyWhatsAppBar } from '../components/detail/StickyWhatsAppBar';
import { MobileShell } from '../components/layout/MobileShell';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ImageLightbox } from '../components/ui/ImageLightbox';
import { Skeleton } from '../components/ui/Skeleton';
import { SolarIcon } from '../components/ui/SolarIcon';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon';
import { useAuth } from '../hooks/useAuth';
import { useBusinessItems } from '../hooks/useBusinessItems';
import { useDeliveryTariffs } from '../hooks/useDeliveryTariffs';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  BUSINESS_TYPE_META,
  formatDateTimeShort,
  formatRupiah,
  inferBusinessType,
} from '../lib/commerce';
import { getOpenPoRemaining } from '../lib/communityAnalytics';
import {
  buildGoogleMapsSearchUrl,
  getRwAreaHint,
  KELURAHAN_PROFILE,
} from '../lib/kelurahan';
import {
  clearStoredCart,
  getFavoriteBusinessIds,
  getStoredCart,
  saveStoredCart,
  toggleFavoriteBusinessId,
} from '../lib/preferences';
import { supabase } from '../lib/supabase';
import type { Business, Category, ItemReview, OrderReview } from '../types/database';

type CategorySummary = Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  utensils: Utensils,
  wrench: Wrench,
  'shopping-basket': ShoppingBasket,
  scissors: Scissors,
  'book-open': BookOpen,
  store: Store,
};

function getCategoryIcon(iconName?: string): LucideIcon {
  if (!iconName) return Store;
  return CATEGORY_ICON_MAP[iconName.toLowerCase()] ?? Store;
}

interface RawBusinessDetail extends Omit<Business, 'categories'> {
  categories?: CategorySummary | CategorySummary[] | null;
}

function normalizeBusinessDetail(row: RawBusinessDetail): Business {
  const categoryRelation = Array.isArray(row.categories)
    ? row.categories[0]
    : (row.categories ?? undefined);

  return {
    ...row,
    categories: categoryRelation,
  };
}

function BusinessDetailSkeleton() {
  return (
    <div
      className="pb-24"
      role="status"
      aria-live="polite"
      aria-label="Sedang memuat detail usaha warga"
    >
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-5 px-4 py-5">
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-28 rounded-full" />
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-8 w-4/5" />
          <Skeleton className="h-5 w-1/2" />
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function BusinessDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [business, setBusiness] = useState<Business | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<boolean>(false);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    alt: string;
    caption?: string;
  } | null>(null);

  // State Keranjang Belanja Persisten, Favorit & Ulasan Warga
  const [cartQuantities, setCartQuantities] = useState<Record<string, number>>({});
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [isFavorite, setIsFavorite] = useState<boolean>(false);
  const [reviews, setReviews] = useState<OrderReview[]>([]);
  const [itemReviews, setItemReviews] = useState<ItemReview[]>([]);

  const cameFromCatalog =
    typeof location.state === 'object' &&
    location.state !== null &&
    'fromCatalog' in location.state &&
    (location.state as { fromCatalog?: unknown }).fromCatalog === true;

  const { items: menuItems, isLoading: isItemsLoading } = useBusinessItems(business?.id);
  const { tariffs } = useDeliveryTariffs();

  const fetchBusinessDetail = useCallback(async () => {
    if (!slug) {
      setBusiness(null);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    setImageError(false);

    try {
      const { data, error: queryError } = await supabase
        .from('businesses')
        .select('*, categories(id, name, slug, icon)')
        .eq('slug', slug)
        .eq('status', 'approved')
        .maybeSingle();

      if (queryError) {
        throw new Error(queryError.message);
      }

      if (!data) {
        setBusiness(null);
        return;
      }

      setBusiness(normalizeBusinessDetail(data as RawBusinessDetail));
    } catch {
      setError(
        'Gagal memuat informasi usaha. Periksa koneksi internet Anda lalu coba lagi.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    void fetchBusinessDetail();
  }, [fetchBusinessDetail]);

  // Pulihkan keranjang tersimpan, status favorit & muat ulasan warga (toko + per item) begitu profil toko hadir
  useEffect(() => {
    if (!business?.id) {
      setCartQuantities({});
      setReviews([]);
      setItemReviews([]);
      return;
    }

    setCartQuantities(getStoredCart(business.id));
    setIsFavorite(getFavoriteBusinessIds().includes(business.id));

    let cancelled = false;
    void supabase
      .from('business_reviews')
      .select('id, order_id, business_id, reviewer_name, rating, comment, created_at')
      .eq('business_id', business.id)
      .order('created_at', { ascending: false })
      .limit(6)
      .then(({ data, error: reviewErr }) => {
        if (!cancelled && !reviewErr && Array.isArray(data)) {
          setReviews(data as OrderReview[]);
        }
      });

    void supabase
      .from('business_item_reviews')
      .select(
        'id, order_id, business_id, business_item_id, item_name, reviewer_name, rating, comment, created_at'
      )
      .eq('business_id', business.id)
      .order('created_at', { ascending: false })
      .limit(12)
      .then(({ data, error: itemRevErr }) => {
        if (!cancelled && !itemRevErr && Array.isArray(data)) {
          setItemReviews(data as ItemReview[]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [business?.id]);

  const itemRatingFallback = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    for (const r of itemReviews) {
      if (!r.business_item_id) continue;
      const cur = map.get(r.business_item_id) ?? { sum: 0, count: 0 };
      cur.sum += r.rating;
      cur.count += 1;
      map.set(r.business_item_id, cur);
    }
    return map;
  }, [itemReviews]);

  const CategoryIcon = getCategoryIcon(business?.categories?.icon);
  const categoryName = business?.categories?.name ?? 'UMKM Warga';
  const businessType = business ? inferBusinessType(business) : 'product';
  const businessTypeMeta = BUSINESS_TYPE_META[businessType];
  const rwAreaHint = getRwAreaHint(business?.rw);
  const isStoreOpen = business?.is_open !== false;
  const isOpenPo = Boolean(business?.is_open_po);
  const poRemaining = business ? getOpenPoRemaining(business) : null;
  const prepMinutes = business?.estimated_prep_minutes ?? 15;
  const [isDescExpanded, setIsDescExpanded] = useState(false);

  usePageTitle(
    business ? `${business.name} — ${KELURAHAN_PROFILE.appName}` : KELURAHAN_PROFILE.appName
  );

  const handleChangeCartQty = useCallback(
    (itemId: string, delta: number) => {
      setCartQuantities((prev) => {
        const nextQty = Math.max(0, Math.min(99, (prev[itemId] ?? 0) + delta));
        let next: Record<string, number>;
        if (nextQty === 0) {
          next = { ...prev };
          delete next[itemId];
        } else {
          next = { ...prev, [itemId]: nextQty };
        }
        if (business?.id) {
          saveStoredCart(business.id, next);
        }
        return next;
      });
    },
    [business?.id]
  );

  const handleToggleFavorite = useCallback(() => {
    if (!business) return;
    const { isFavorite: nextFav } = toggleFavoriteBusinessId(business.id);
    setIsFavorite(nextFav);
    if (user) {
      if (nextFav) {
        void supabase
          .from('buyer_favorites')
          .upsert({ user_id: user.id, business_id: business.id })
          .then(
            () => undefined,
            () => undefined
          );
      } else {
        void supabase
          .from('buyer_favorites')
          .delete()
          .eq('user_id', user.id)
          .eq('business_id', business.id)
          .then(
            () => undefined,
            () => undefined
          );
      }
    }
    toast.success(
      nextFav ? `${business.name} disimpan ke Favorit!` : `${business.name} dihapus dari Favorit.`
    );
  }, [business, user]);

  const cartEntries = useMemo<CartEntry[]>(() => {
    const list: CartEntry[] = [];
    for (const item of menuItems) {
      const qty = cartQuantities[item.id] ?? 0;
      if (qty > 0 && item.is_available) {
        list.push({ item, quantity: qty });
      }
    }
    return list;
  }, [menuItems, cartQuantities]);

  const cartTotalCount = useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.quantity, 0),
    [cartEntries]
  );

  const cartSubtotal = useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0),
    [cartEntries]
  );

  const handleQuickShare = useCallback(async () => {
    if (!business) return;
    const shareUrl = window.location.href;
    const shareText = `Yuk pesan dari ${business.name} (RT ${business.rt}/RW ${business.rw}, ${KELURAHAN_PROFILE.name})`;

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: business.name,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Tautan toko berhasil disalin!');
    } catch {
      toast.error('Gagal menyalin tautan.');
    }
  }, [business]);

  return (
    <MobileShell>
      {/* Header Standar hanya tampil saat Loading / Error / Not Found; saat Toko tampil, tombol mengambang langsung di atas Hero Foto ala GrabFood */}
      {(isLoading || error || !business) && (
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 pt-[env(safe-area-inset-top)]">
          {cameFromCatalog ? (
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600 cursor-pointer"
            >
              <SolarIcon name="arrow-left-linear" size={20} />
              <span>Kembali</span>
            </button>
          ) : (
            <Link
              to="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100"
            >
              <SolarIcon name="arrow-left-linear" size={20} />
              <span>Beranda</span>
            </Link>
          )}
        </header>
      )}

      {isLoading ? (
        <main className="flex-1">
          <BusinessDetailSkeleton />
        </main>
      ) : error ? (
        <main className="flex flex-1 flex-col justify-center px-4 py-8">
          <section
            role="alert"
            className="rounded-2xl border border-red-200 bg-surface p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-rejected-bg text-status-rejected-text">
              <SolarIcon name="danger-circle-bold-duotone" size={24} />
            </div>
            <h1 className="mt-3 text-xl font-bold text-ink-primary">
              Gagal Memuat Detail Toko
            </h1>
            <p className="mt-1.5 text-base leading-relaxed text-ink-secondary">{error}</p>
            <div className="mt-5 space-y-3">
              <Button
                variant="primary"
                fullWidth
                onClick={() => void fetchBusinessDetail()}
                leftIcon={<SolarIcon name="refresh-bold-duotone" size={19} />}
              >
                Coba Lagi
              </Button>
              <Link
                to="/"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 py-2.5 text-base font-semibold text-ink-primary transition-colors hover:bg-slate-50"
              >
                <SolarIcon name="arrow-left-linear" size={19} />
                <span>Kembali ke Beranda</span>
              </Link>
            </div>
          </section>
        </main>
      ) : !business ? (
        <main className="flex flex-1 flex-col justify-center px-4 py-8">
          <section className="rounded-2xl border border-border-subtle bg-surface p-6 text-center shadow-xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-ink-secondary">
              <SolarIcon name="magnifer-bold-duotone" size={26} />
            </div>
            <h1 className="mt-3.5 text-xl font-bold text-ink-primary">
              Toko Tidak Ditemukan
            </h1>
            <p className="mt-1.5 text-base leading-relaxed text-ink-secondary">
              Data usaha tidak tersedia, tautannya salah, atau masih menunggu persetujuan admin.
            </p>
            <div className="mt-5">
              <Link
                to="/"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-base font-semibold text-white transition-colors hover:bg-brand-700"
              >
                <SolarIcon name="arrow-left-linear" size={19} />
                <span>Kembali ke Beranda</span>
              </Link>
            </div>
          </section>
        </main>
      ) : (
        <>
          <main className="animate-page-enter flex-1 bg-canvas pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
            {/* Full-Bleed Hero Foto + Floating Circular Buttons ala GrabFood */}
            <div className="relative aspect-[16/11] w-full overflow-hidden bg-slate-200">
              {!imageError && business.image_url ? (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxImage({
                      url: business.image_url,
                      alt: business.name,
                      caption: `RT ${business.rt} / RW ${business.rw} · ${business.address_landmark}`,
                    })
                  }
                  aria-label={`Perbesar foto ${business.name}`}
                  className="group relative block h-full w-full cursor-zoom-in"
                >
                  <img
                    src={business.image_url}
                    alt={business.name}
                    onError={() => setImageError(true)}
                    className={[
                      'h-full w-full object-cover transition-transform duration-200 group-active:scale-[0.99]',
                      !isStoreOpen ? 'grayscale-[65%]' : '',
                    ].join(' ')}
                  />
                  <span className="pointer-events-none absolute right-3 bottom-9 inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/75 text-white shadow-xs">
                    <SolarIcon name="magnifer-zoom-in-bold-duotone" size={19} />
                  </span>
                </button>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
                  <SolarIcon name="shop-2-bold-duotone" size={44} />
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-3.5 pt-[max(0.85rem,env(safe-area-inset-top))]">
                {cameFromCatalog ? (
                  <button
                    type="button"
                    onClick={() => navigate(-1)}
                    aria-label="Kembali"
                    className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink-primary shadow-md transition-transform active:scale-95 cursor-pointer"
                  >
                    <SolarIcon name="arrow-left-linear" size={21} />
                  </button>
                ) : (
                  <Link
                    to="/"
                    aria-label="Kembali ke Beranda"
                    className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink-primary shadow-md transition-transform active:scale-95"
                  >
                    <SolarIcon name="arrow-left-linear" size={21} />
                  </Link>
                )}

                <div className="pointer-events-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleFavorite}
                    aria-label={isFavorite ? `Hapus ${business.name} dari favorit` : `Simpan ${business.name} ke favorit`}
                    aria-pressed={isFavorite}
                    className={[
                      'inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface shadow-md transition-transform active:scale-95 cursor-pointer',
                      isFavorite ? 'text-rose-500' : 'text-slate-600',
                    ].join(' ')}
                  >
                    <SolarIcon
                      name={isFavorite ? 'heart-bold-duotone' : 'heart-linear'}
                      size={21}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleQuickShare()}
                    aria-label={`Bagikan ${business.name}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface text-brand-600 shadow-md transition-transform active:scale-95 cursor-pointer"
                  >
                    <SolarIcon name="share-bold-duotone" size={21} />
                  </button>
                </div>
              </div>

              {/* Pill Status BUKA/TUTUP di kiri bawah foto */}
              <span
                className={[
                  'pointer-events-none absolute bottom-9 left-3.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold text-white shadow-sm',
                  isStoreOpen ? 'bg-brand-600' : 'bg-slate-900',
                ].join(' ')}
              >
                <span
                  className={`h-2 w-2 rounded-full ${isStoreOpen ? 'bg-emerald-200' : 'bg-rose-400'}`}
                  aria-hidden="true"
                />
                <span>{isStoreOpen ? 'BUKA' : 'TUTUP'}</span>
              </span>
            </div>

            {/* Overlapping Rounded-Top Store Sheet ala GrabFood */}
            <div className="relative z-10 -mt-6 space-y-3.5 rounded-t-3xl bg-canvas px-4 pt-4">
              {/* Kartu Identitas Toko Ringkas */}
              <section className="space-y-3 rounded-3xl border border-slate-200 bg-surface p-4 shadow-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant="category"
                    icon={<CategoryIcon className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    {categoryName}
                  </Badge>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                      businessType === 'service'
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-brand-50 text-brand-700'
                    }`}
                  >
                    {businessTypeMeta.label}
                  </span>
                  <Badge variant="location">
                    RT {business.rt}/RW {business.rw}
                  </Badge>
                  <Badge
                    variant={business.wa_clicks > 0 ? 'pending' : 'whatsapp'}
                    icon={
                      business.wa_clicks > 0 ? (
                        <SolarIcon name="fire-bold-duotone" size={15} className="text-amber-600" />
                      ) : (
                        <WhatsAppIcon className="h-3.5 w-3.5 text-wa-600" />
                      )
                    }
                  >
                    {business.wa_clicks > 0 ? `${business.wa_clicks}` : 'WA'}
                  </Badge>
                  {business.qris_image_url && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-extrabold text-blue-700">
                      <SolarIcon name="qr-code-bold-duotone" size={15} />
                      <span>QRIS</span>
                    </span>
                  )}
                </div>

                <div>
                  <h1 className="break-words text-xl font-extrabold tracking-tight text-ink-primary min-[375px]:text-2xl">
                    {business.name}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <SolarIcon
                        name="user-rounded-bold-duotone"
                        size={15}
                        className="text-brand-600"
                      />
                      <span>{business.owner_name}</span>
                    </span>
                    {business.open_hours && (
                      <span className="inline-flex items-center gap-1">
                        <SolarIcon
                          name="clock-circle-bold-duotone"
                          size={15}
                          className="text-brand-600"
                        />
                        <span>{business.open_hours}</span>
                      </span>
                    )}
                    {business.price_range && (
                      <span className="font-extrabold text-brand-700">{business.price_range}</span>
                    )}
                  </div>
                </div>

                {!isStoreOpen && (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900"
                  >
                    <SolarIcon name="clock-circle-bold-duotone" size={17} />
                    <span>Toko sedang tutup — pesan via WA atau cek kembali nanti.</span>
                  </div>
                )}

                {/* Kartu Khusus Fitur Hyperlocal: Open PO Tetangga */}
                {isOpenPo && (
                  <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/75 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-950 uppercase">
                        <SolarIcon name="clock-circle-bold-duotone" size={16} className="text-amber-600" />
                        <span>Open PO Tetangga</span>
                      </span>
                      {poRemaining !== null && typeof business.po_quota === 'number' && (
                        <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-extrabold text-white tabular-nums">
                          {poRemaining > 0 ? `Sisa ${poRemaining}/${business.po_quota}` : 'Kuota Penuh'}
                        </span>
                      )}
                    </div>
                    {business.po_schedule && (
                      <p className="text-xs font-bold text-amber-900">{business.po_schedule}</p>
                    )}
                    {typeof business.po_quota === 'number' && business.po_quota > 0 && (
                      <div className="space-y-1">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-amber-200/70">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(((business.po_booked_count ?? 0) / business.po_quota) * 100)
                              )}%`,
                            }}
                          />
                        </div>
                        <p className="text-[11px] font-semibold text-amber-800">
                          {business.po_booked_count ?? 0} dari {business.po_quota} slot sudah dipesan
                          warga
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Lencana Transparansi 0% Komisi Warga */}
                <div className="flex items-center gap-2 rounded-xl bg-brand-50/70 px-3 py-2 text-xs font-bold text-brand-700">
                  <SolarIcon name="verified-check-bold-duotone" size={17} className="shrink-0" />
                  <span>Harga Asli Warung · 0% Komisi Platform (100% untuk UMKM Warga)</span>
                </div>

                {/* Info Layanan Pengambilan & Pengantaran (Teks Ringkas Non-Tombol agar Tidak Menipu) */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                  {business.supports_pickup !== false && (
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <SolarIcon name="shop-2-bold-duotone" size={15} className="text-brand-600" />
                      <span>Ambil Sendiri (Rp 0)</span>
                    </span>
                  )}
                  {business.supports_local_delivery !== false && (
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <SolarIcon name="scooter-bold-duotone" size={15} className="text-orange-600" />
                      <span>Ojek Warga (~{prepMinutes}m)</span>
                    </span>
                  )}
                  {business.supports_customer_courier !== false && (
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <SolarIcon name="routing-2-bold-duotone" size={15} className="text-indigo-600" />
                      <span>Kirim Kurir</span>
                    </span>
                  )}
                </div>

                {/* Deskripsi Ringkas 2 Baris + Toggle */}
                {business.description && (
                  <div className="border-t border-slate-100 pt-2.5">
                    <p
                      className={[
                        'break-words text-sm leading-relaxed text-slate-600',
                        !isDescExpanded ? 'line-clamp-2' : 'whitespace-pre-line',
                      ].join(' ')}
                    >
                      {business.description}
                    </p>
                    {business.description.length > 90 && (
                      <button
                        type="button"
                        onClick={() => setIsDescExpanded((prev) => !prev)}
                        className="mt-1 inline-flex items-center gap-0.5 text-xs font-extrabold text-brand-700 cursor-pointer"
                      >
                        <span>{isDescExpanded ? 'Ringkas' : 'Selengkapnya'}</span>
                        {isDescExpanded ? (
                          <SolarIcon name="alt-arrow-up-linear" size={15} />
                        ) : (
                          <SolarIcon name="alt-arrow-down-linear" size={15} />
                        )}
                      </button>
                    )}
                  </div>
                )}
              </section>

              {/* Seksi Menu & Layanan — Langsung Scannable Tanpa Teks Penjelas */}
              <section
                aria-labelledby="katalog-menu-heading"
                className="space-y-3 rounded-3xl border border-slate-200 bg-surface p-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 id="katalog-menu-heading" className="text-base font-extrabold text-ink-primary">
                    {businessType === 'service' ? 'Layanan & Paket Jasa' : 'Menu & Produk'}
                  </h2>
                  {menuItems.length > 0 && (
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-extrabold text-brand-700">
                      {menuItems.length} item
                    </span>
                  )}
                </div>

                {isItemsLoading ? (
                  <div className="space-y-2.5">
                    <Skeleton className="h-20 w-full rounded-xl" />
                    <Skeleton className="h-20 w-full rounded-xl" />
                  </div>
                ) : menuItems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-canvas p-4 text-center text-xs font-semibold text-slate-600">
                    Menu belum diunggah — pesan langsung lewat tombol WhatsApp di bawah.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {menuItems.map((item) => {
                      const qty = cartQuantities[item.id] ?? 0;
                      const canOrderItem = isStoreOpen && item.is_available;
                      const fallbackStat = itemRatingFallback.get(item.id);
                      const itemRatingCount = item.rating_count ?? fallbackStat?.count ?? 0;
                      const itemRatingAvg =
                        typeof item.rating_avg === 'number' && item.rating_avg > 0
                          ? item.rating_avg
                          : fallbackStat && fallbackStat.count > 0
                            ? fallbackStat.sum / fallbackStat.count
                            : 0;

                      return (
                        <div
                          key={item.id}
                          className={[
                            'flex items-start gap-3 py-3 first:pt-1 last:pb-1',
                            !item.is_available ? 'opacity-60' : '',
                          ].join(' ')}
                        >
                          {item.image_url && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImage({
                                  url: item.image_url ?? '',
                                  alt: item.name,
                                  caption: `${formatRupiah(item.price)} / ${item.unit_label} · ${business.name}`,
                                })
                              }
                              aria-label={`Perbesar foto ${item.name}`}
                              className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100 cursor-zoom-in"
                            >
                              <img
                                src={item.image_url}
                                alt={item.name}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            </button>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="break-words text-[15px] leading-snug font-extrabold text-ink-primary">
                                {item.name}
                              </h3>
                              {itemRatingCount > 0 && itemRatingAvg > 0 && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-700">
                                  <SolarIcon
                                    name="star-bold-duotone"
                                    size={12}
                                    className="text-amber-500"
                                  />
                                  <span>
                                    {itemRatingAvg.toFixed(1)} ({itemRatingCount})
                                  </span>
                                </span>
                              )}
                              {!item.is_available && (
                                <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-700">
                                  Habis
                                </span>
                              )}
                            </div>

                            {item.description && (
                              <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-500">
                                {item.description}
                              </p>
                            )}

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <p className="text-sm font-extrabold text-brand-700 tabular-nums">
                                {formatRupiah(item.price)}{' '}
                                <span className="text-xs font-semibold text-slate-500">
                                  / {item.unit_label}
                                </span>
                              </p>

                              <div className="shrink-0">
                                {!canOrderItem ? (
                                  <span className="inline-flex min-h-9 items-center rounded-full bg-slate-100 px-3 text-xs font-bold text-slate-500">
                                    {!item.is_available ? 'Habis' : 'Tutup'}
                                  </span>
                                ) : qty === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => handleChangeCartQty(item.id, 1)}
                                    aria-label={`Tambah ${item.name}`}
                                    className="inline-flex h-9 items-center gap-1 rounded-full bg-brand-600 px-3.5 text-xs font-extrabold text-white shadow-xs transition-transform hover:bg-brand-700 active:scale-95 cursor-pointer"
                                  >
                                    <SolarIcon name="add-circle-bold-duotone" size={16} />
                                    <span>Tambah</span>
                                  </button>
                                ) : (
                                  <div className="inline-flex items-center gap-1 rounded-full border border-brand-600/30 bg-brand-50 p-0.5">
                                    <button
                                      type="button"
                                      onClick={() => handleChangeCartQty(item.id, -1)}
                                      aria-label={`Kurangi ${item.name}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink-primary shadow-xs hover:bg-slate-100 cursor-pointer"
                                    >
                                      <SolarIcon name="minus-circle-bold-duotone" size={19} />
                                    </button>
                                    <span className="min-w-6 text-center text-sm font-extrabold text-brand-700 tabular-nums">
                                      {qty}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleChangeCartQty(item.id, 1)}
                                      aria-label={`Tambah ${item.name}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-white hover:bg-brand-700 cursor-pointer"
                                    >
                                      <SolarIcon name="add-circle-bold-duotone" size={19} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Lokasi 1 Baris + Pill Maps */}
              <section
                aria-labelledby="alamat-heading"
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-surface p-3.5 shadow-xs"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                    <SolarIcon name="map-point-bold-duotone" size={21} />
                  </span>
                  <div className="min-w-0">
                    <h2 id="alamat-heading" className="text-xs font-extrabold text-brand-700">
                      RT {business.rt} / RW {business.rw}
                      {rwAreaHint ? ` · ${rwAreaHint}` : ''}
                    </h2>
                    <p className="mt-0.5 line-clamp-2 text-sm font-bold text-ink-primary">
                      {business.address_landmark}
                    </p>
                  </div>
                </div>

                <a
                  href={buildGoogleMapsSearchUrl(
                    business.address_landmark,
                    business.rt,
                    business.rw
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-brand-50 px-3.5 text-xs font-extrabold text-brand-700 hover:bg-brand-100"
                >
                  <span>Maps</span>
                  <SolarIcon name="square-top-down-bold-duotone" size={16} />
                </a>
              </section>

              {/* QRIS Pembayaran Asli UMKM */}
              <RealQrisCard business={business} />

              {/* Ulasan & Rating Warga — Transaksi & Per Produk/Jasa */}
              {(reviews.length > 0 || itemReviews.length > 0) && (
                <section
                  aria-labelledby="ulasan-warga-heading"
                  className="space-y-3 rounded-3xl border border-slate-200 bg-surface p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 id="ulasan-warga-heading" className="text-base font-extrabold text-ink-primary">
                      Ulasan Warga
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-700">
                      <SolarIcon name="star-bold-duotone" size={15} className="text-amber-500" />
                      <span>
                        {(
                          business.rating_avg ??
                          (reviews.length > 0
                            ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
                            : itemReviews.reduce((s, r) => s + r.rating, 0) / itemReviews.length)
                        ).toFixed(1)}{' '}
                        ({business.rating_count ?? (reviews.length || itemReviews.length)})
                      </span>
                    </span>
                  </div>

                  {reviews.length > 0 && (
                    <div className="divide-y divide-slate-100">
                      {reviews.map((rev) => (
                        <article key={rev.id} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-extrabold text-ink-primary">
                              {rev.reviewer_name}
                            </p>
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-500">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <SolarIcon
                                  key={star}
                                  name={star <= rev.rating ? 'star-bold-duotone' : 'star-linear'}
                                  size={14}
                                />
                              ))}
                            </span>
                          </div>
                          {rev.comment && (
                            <p className="mt-1 text-xs leading-relaxed text-slate-600">
                              “{rev.comment}”
                            </p>
                          )}
                          <p className="mt-1 text-[11px] font-medium text-slate-400">
                            {formatDateTimeShort(rev.created_at)}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}

                  {itemReviews.length > 0 && (
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      <p className="text-xs font-extrabold text-slate-600">
                        Ulasan Produk &amp; Jasa ({itemReviews.length})
                      </p>
                      <div className="space-y-2">
                        {itemReviews.slice(0, 6).map((ir) => (
                          <article
                            key={ir.id}
                            className="rounded-xl border border-slate-100 bg-canvas p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex max-w-[65%] items-center truncate rounded-full px-2 py-0.5 text-xs font-extrabold ${
                                  businessType === 'service'
                                    ? 'bg-indigo-50 text-indigo-700'
                                    : 'bg-brand-50 text-brand-700'
                                }`}
                              >
                                {ir.item_name}
                              </span>
                              <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-500">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <SolarIcon
                                    key={star}
                                    name={star <= ir.rating ? 'star-bold-duotone' : 'star-linear'}
                                    size={13}
                                  />
                                ))}
                              </span>
                            </div>
                            {ir.comment && (
                              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                                “{ir.comment}”
                              </p>
                            )}
                            <p className="mt-1 text-[11px] font-medium text-slate-500">
                              {ir.reviewer_name} · {formatDateTimeShort(ir.created_at)}
                            </p>
                          </article>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          </main>

          {/* Sticky Bottom Bar: Keranjang Pesanan (ada item) | Pilih Menu + Chat WA (ada menu, belum pilih) | Chat WA penuh */}
          {cartTotalCount > 0 && isStoreOpen ? (
            <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,23,42,0.08)]">
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(true)}
                className="flex min-h-13 w-full items-center justify-between gap-3 rounded-2xl bg-brand-600 px-4 py-3 text-white shadow-sm transition-transform hover:bg-brand-700 active:scale-[0.99] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl bg-white/20 px-2 text-sm font-extrabold tabular-nums">
                    {cartTotalCount}
                  </span>
                  <span className="text-left">
                    <span className="block text-xs font-semibold text-emerald-100">
                      {businessType === 'service' ? 'Pesanan Jasa' : 'Keranjang Pesanan'}
                    </span>
                    <span className="block text-sm font-extrabold tabular-nums">
                      {formatRupiah(cartSubtotal)}
                    </span>
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold">
                  <SolarIcon name="bag-4-bold-duotone" size={19} />
                  <span>{businessType === 'service' ? 'Pesan Jasa →' : 'Lanjut Pesan →'}</span>
                </span>
              </button>
            </div>
          ) : menuItems.length > 0 && isStoreOpen ? (
            <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    document
                      .getElementById('katalog-menu-heading')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 px-3.5 text-sm font-extrabold text-white transition-colors hover:bg-brand-700 active:scale-[0.99] cursor-pointer"
                >
                  <SolarIcon name="bag-4-bold-duotone" size={19} />
                  <span>
                    {businessType === 'service' ? 'Pilih Layanan di Atas' : 'Pilih Menu & Pesan'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const waUrl = `https://wa.me/${business.whatsapp_number}?text=${encodeURIComponent(
                      `Halo ${business.name}, saya melihat toko Anda di UMKM Warga ${KELURAHAN_PROFILE.name}. Mau tanya dulu ya.`
                    )}`;
                    void supabase.rpc('increment_wa_clicks', { target_id: business.id }).then(
                      () => undefined,
                      () => undefined
                    );
                    window.open(waUrl, '_blank', 'noopener,noreferrer');
                  }}
                  aria-label={`Tanya ${business.name} lewat WhatsApp`}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-wa-500 px-4 text-sm font-extrabold text-white transition-colors hover:bg-wa-600 cursor-pointer"
                >
                  <WhatsAppIcon className="h-4 w-4" />
                  <span>Tanya WA</span>
                </button>
              </div>
            </div>
          ) : (
            <StickyWhatsAppBar business={business} />
          )}

          {/* Checkout Sheet Lengkap (Ambil Sendiri / Ojek Warga / Kirim Ojek + QRIS Asli) */}
          <OrderCheckoutSheet
            isOpen={isCheckoutOpen}
            onClose={() => setIsCheckoutOpen(false)}
            business={business}
            cartEntries={cartEntries}
            tariffs={tariffs}
            onChangeQty={handleChangeCartQty}
            onOrderSuccess={() => {
              setCartQuantities({});
              if (business?.id) clearStoredCart(business.id);
            }}
          />

          {lightboxImage && (
            <ImageLightbox
              isOpen
              imageUrl={lightboxImage.url}
              alt={lightboxImage.alt}
              caption={lightboxImage.caption}
              onClose={() => setLightboxImage(null)}
            />
          )}
        </>
      )}
    </MobileShell>
  );
}
