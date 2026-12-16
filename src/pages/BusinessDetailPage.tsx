import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bike,
  Clock,
  ExternalLink,
  Flame,
  MapPin,
  Minus,
  Navigation,
  Plus,
  QrCode,
  RefreshCw,
  SearchX,
  Share2,
  ShoppingBag,
  Store,
  Tag,
  User,
  ZoomIn,
} from 'lucide-react';
import { toast } from 'sonner';
import { getCategoryIcon } from '../components/catalog/CategoryPills';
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
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon';
import { useBusinessItems } from '../hooks/useBusinessItems';
import { useDeliveryTariffs } from '../hooks/useDeliveryTariffs';
import { usePageTitle } from '../hooks/usePageTitle';
import { formatRupiah } from '../lib/commerce';
import {
  buildGoogleMapsSearchUrl,
  getRwAreaHint,
  KELURAHAN_PROFILE,
} from '../lib/kelurahan';
import { supabase } from '../lib/supabase';
import type { Business, Category } from '../types/database';

type CategorySummary = Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;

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

  const [business, setBusiness] = useState<Business | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<boolean>(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);

  // State Keranjang Belanja & Checkout Sheet
  const [cartQuantities, setCartQuantities] = useState<Record<string, number>>({});
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);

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
    setCartQuantities({});
    void fetchBusinessDetail();
  }, [fetchBusinessDetail]);

  const CategoryIcon = getCategoryIcon(business?.categories?.icon);
  const categoryName = business?.categories?.name ?? 'UMKM Warga';
  const rwAreaHint = getRwAreaHint(business?.rw);
  const isStoreOpen = business?.is_open !== false;
  const prepMinutes = business?.estimated_prep_minutes ?? 15;

  usePageTitle(
    business ? `${business.name} — ${KELURAHAN_PROFILE.appName}` : KELURAHAN_PROFILE.appName
  );

  const handleChangeCartQty = useCallback((itemId: string, delta: number) => {
    setCartQuantities((prev) => {
      const nextQty = Math.max(0, Math.min(99, (prev[itemId] ?? 0) + delta));
      if (nextQty === 0) {
        const clone = { ...prev };
        delete clone[itemId];
        return clone;
      }
      return { ...prev, [itemId]: nextQty };
    });
  }, []);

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
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 pt-[env(safe-area-inset-top)]">
        {cameFromCatalog ? (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Kembali</span>
          </button>
        ) : (
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        )}

        {business && (
          <button
            type="button"
            onClick={() => void handleQuickShare()}
            aria-label={`Bagikan tautan ${business.name}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-surface px-3 py-2 text-xs font-bold text-ink-primary transition-colors hover:bg-slate-50 active:scale-95 cursor-pointer"
          >
            <Share2 className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <span className="hidden min-[360px]:inline">Bagikan</span>
          </button>
        )}
      </header>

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
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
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
                leftIcon={<RefreshCw className="h-5 w-5" aria-hidden="true" />}
              >
                Coba Lagi
              </Button>
              <Link
                to="/"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 py-2.5 text-base font-semibold text-ink-primary transition-colors hover:bg-slate-50"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>Kembali ke Beranda</span>
              </Link>
            </div>
          </section>
        </main>
      ) : !business ? (
        <main className="flex flex-1 flex-col justify-center px-4 py-8">
          <section className="rounded-2xl border border-border-subtle bg-surface p-6 text-center shadow-xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-ink-secondary">
              <SearchX className="h-7 w-7" aria-hidden="true" />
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
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>Kembali ke Beranda</span>
              </Link>
            </div>
          </section>
        </main>
      ) : (
        <>
          <main className="flex-1 bg-canvas pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
            {/* Foto Hero Toko dengan Status BUKA/TUTUP & Tap-to-Zoom */}
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
              {!imageError && business.image_url ? (
                <button
                  type="button"
                  onClick={() => setIsLightboxOpen(true)}
                  aria-label={`Perbesar foto ${business.name}`}
                  className="group relative block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                >
                  <img
                    src={business.image_url}
                    alt={business.name}
                    onError={() => setImageError(true)}
                    className={[
                      'h-full w-full object-cover transition-transform duration-200 group-active:scale-[0.99]',
                      !isStoreOpen ? 'grayscale-[60%]' : '',
                    ].join(' ')}
                  />
                  <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-white shadow-xs">
                    <ZoomIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Perbesar</span>
                  </span>
                </button>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 text-slate-400">
                  <Store className="h-12 w-12" aria-hidden="true" />
                  <span className="text-sm font-medium text-ink-secondary">
                    Foto usaha tidak tersedia
                  </span>
                </div>
              )}

              <span
                className={[
                  'pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold text-white shadow-sm',
                  isStoreOpen ? 'bg-brand-600' : 'bg-slate-900',
                ].join(' ')}
              >
                <span
                  className={`h-2 w-2 rounded-full ${isStoreOpen ? 'bg-emerald-200' : 'bg-rose-400'}`}
                  aria-hidden="true"
                />
                <span>{isStoreOpen ? 'TOKO SEDANG BUKA' : 'TOKO SEDANG TUTUP'}</span>
              </span>
            </div>

            <div className="space-y-4 px-4 py-5">
              {/* Banner Peringatan bila Toko Sedang Tutup */}
              {!isStoreOpen && (
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-status-pending-bg p-3.5 text-sm text-status-pending-text"
                >
                  <Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-extrabold">Toko Sedang Tutup Sementara</p>
                    <p className="mt-0.5 text-xs leading-relaxed">
                      Pemesanan sementara dinonaktifkan. Anda tetap dapat melihat daftar menu atau
                      bertanya via WhatsApp.
                      {business.open_hours ? ` Jam buka: ${business.open_hours}.` : ''}
                    </p>
                  </div>
                </div>
              )}

              {/* Ringkasan Identitas Toko */}
              <section className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="category"
                    icon={<CategoryIcon className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    {categoryName}
                  </Badge>
                  <Badge variant="location">
                    RT {business.rt} / RW {business.rw}
                  </Badge>
                  <Badge
                    variant={business.wa_clicks > 0 ? 'pending' : 'whatsapp'}
                    icon={
                      business.wa_clicks > 0 ? (
                        <Flame className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                      ) : (
                        <WhatsAppIcon className="h-3.5 w-3.5 text-wa-600" />
                      )
                    }
                  >
                    {business.wa_clicks > 0
                      ? `${business.wa_clicks.toLocaleString('id-ID')} peminat`
                      : 'WA Aktif'}
                  </Badge>
                </div>

                <div>
                  <h1 className="break-words text-2xl font-extrabold tracking-tight text-ink-primary">
                    {business.name}
                  </h1>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-ink-secondary">
                    <User className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      Pemilik:{' '}
                      <strong className="font-bold text-ink-primary">{business.owner_name}</strong>
                    </span>
                  </p>
                </div>

                {/* Chip Opsi Layanan Tersedia */}
                <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 text-xs font-bold">
                  {business.supports_pickup !== false && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">
                      <Store className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ambil Sendiri (Gratis)</span>
                    </span>
                  )}
                  {business.supports_local_delivery !== false && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">
                      <Bike className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ojek Warga (~{prepMinutes} mnt)</span>
                    </span>
                  )}
                  {business.supports_customer_courier !== false && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Kirim Ojek Sendiri</span>
                    </span>
                  )}
                  {business.qris_image_url && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-blue-800">
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>QRIS Asli</span>
                    </span>
                  )}
                </div>

                {(business.price_range || business.open_hours) && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl bg-canvas p-3 sm:grid-cols-2">
                    {business.price_range && (
                      <div className="flex items-start gap-2">
                        <Tag className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-600">Kisaran Harga</p>
                          <p className="break-words text-sm font-extrabold text-ink-primary">
                            {business.price_range}
                          </p>
                        </div>
                      </div>
                    )}
                    {business.open_hours && (
                      <div className="flex items-start gap-2">
                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-600">Jam Operasional</p>
                          <p className="break-words text-sm font-bold text-ink-primary">
                            {business.open_hours}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <p className="break-words whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {business.description}
                </p>
              </section>

              {/* Seksi Katalog Menu / Produk / Jasa (Bisa Tambah ke Keranjang & Pesan Langsung!) */}
              <section
                aria-labelledby="katalog-menu-heading"
                className="space-y-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2
                      id="katalog-menu-heading"
                      className="text-base font-extrabold text-ink-primary"
                    >
                      Daftar Menu &amp; Layanan
                    </h2>
                    <p className="text-xs font-medium text-slate-600">
                      {isStoreOpen
                        ? 'Pilih produk lalu lanjutkan ke pilihan Jemput / Antar'
                        : 'Daftar produk tersedia saat toko kembali buka'}
                    </p>
                  </div>
                  {menuItems.length > 0 && (
                    <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-extrabold text-brand-700">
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
                  <div className="rounded-xl border border-dashed border-slate-300 bg-canvas p-4 text-center text-sm text-slate-600">
                    Daftar menu digital belum ditambahkan. Anda tetap bisa langsung memesan atau
                    bertanya melalui tombol <strong>WhatsApp</strong> di bawah.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {menuItems.map((item) => {
                      const qty = cartQuantities[item.id] ?? 0;
                      const canOrderItem = isStoreOpen && item.is_available;

                      return (
                        <div
                          key={item.id}
                          className={[
                            'flex items-start justify-between gap-3 py-3.5 first:pt-1 last:pb-1',
                            !item.is_available ? 'opacity-60' : '',
                          ].join(' ')}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="break-words text-[15px] font-extrabold text-ink-primary">
                                {item.name}
                              </h3>
                              {!item.is_available && (
                                <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-700">
                                  Habis
                                </span>
                              )}
                            </div>

                            {item.description && (
                              <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-600">
                                {item.description}
                              </p>
                            )}

                            <p className="mt-1.5 text-sm font-extrabold text-brand-700 tabular-nums">
                              {formatRupiah(item.price)}{' '}
                              <span className="text-xs font-semibold text-slate-500">
                                / {item.unit_label}
                              </span>
                            </p>
                          </div>

                          <div className="shrink-0 pt-1">
                            {!canOrderItem ? (
                              <span className="inline-flex min-h-11 items-center rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-500">
                                {!item.is_available ? 'Habis' : 'Tutup'}
                              </span>
                            ) : qty === 0 ? (
                              <button
                                type="button"
                                onClick={() => handleChangeCartQty(item.id, 1)}
                                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-brand-600 bg-brand-50 px-3.5 py-2 text-xs font-extrabold text-brand-700 transition-colors hover:bg-brand-600 hover:text-white active:scale-95 cursor-pointer"
                              >
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                <span>Tambah</span>
                              </button>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 rounded-xl border border-brand-600/30 bg-brand-50 p-1">
                                <button
                                  type="button"
                                  onClick={() => handleChangeCartQty(item.id, -1)}
                                  aria-label={`Kurangi ${item.name}`}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface text-ink-primary shadow-xs hover:bg-slate-100 cursor-pointer"
                                >
                                  <Minus className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <span className="min-w-6 text-center text-sm font-extrabold text-brand-700 tabular-nums">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleChangeCartQty(item.id, 1)}
                                  aria-label={`Tambah ${item.name}`}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white hover:bg-brand-700 cursor-pointer"
                                >
                                  <Plus className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Lokasi & Patokan Alamat */}
              <section
                aria-labelledby="alamat-heading"
                className="space-y-2 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
              >
                <div className="flex items-center gap-2 text-sm font-extrabold text-ink-primary">
                  <MapPin className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <h2 id="alamat-heading">Lokasi Toko &amp; Patokan Alamat</h2>
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-emerald-800">
                    RT {business.rt} / RW {business.rw} · {KELURAHAN_PROFILE.name},{' '}
                    {KELURAHAN_PROFILE.district} {KELURAHAN_PROFILE.postalCode}
                  </p>
                  {rwAreaHint && (
                    <p className="text-xs font-medium text-slate-600">Kawasan: {rwAreaHint}</p>
                  )}
                </div>
                <p className="break-words text-sm leading-relaxed text-ink-primary">
                  {business.address_landmark}
                </p>
                <a
                  href={buildGoogleMapsSearchUrl(
                    business.address_landmark,
                    business.rt,
                    business.rw
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-canvas px-3.5 py-2 text-sm font-bold text-ink-primary transition-colors hover:bg-slate-100 sm:w-auto"
                >
                  <ExternalLink className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <span>Buka Lokasi di Google Maps</span>
                </a>
              </section>

              {/* QRIS Pembayaran Asli UMKM (Bukan QR URL Alamat!) */}
              <RealQrisCard business={business} />
            </div>
          </main>

          {/* Sticky Bottom Bar: Keranjang Pesanan (jika ada item) ATAU Tombol WhatsApp */}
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
                      Keranjang Pesanan
                    </span>
                    <span className="block text-sm font-extrabold tabular-nums">
                      {formatRupiah(cartSubtotal)}
                    </span>
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  <span>Lanjut Pesan →</span>
                </span>
              </button>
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
            onOrderSuccess={() => setCartQuantities({})}
          />

          {!imageError && business.image_url && (
            <ImageLightbox
              isOpen={isLightboxOpen}
              imageUrl={business.image_url}
              alt={business.name}
              caption={`RT ${business.rt} / RW ${business.rw} · ${business.address_landmark}`}
              onClose={() => setIsLightboxOpen(false)}
            />
          )}
        </>
      )}
    </MobileShell>
  );
}
