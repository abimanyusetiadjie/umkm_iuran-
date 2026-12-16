import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  ExternalLink,
  Flame,
  MapPin,
  RefreshCw,
  SearchX,
  Share2,
  Store,
  Tag,
  User,
  ZoomIn,
} from 'lucide-react';
import { toast } from 'sonner';
import { getCategoryIcon } from '../components/catalog/CategoryPills';
import { QRCodeShareCard } from '../components/detail/QRCodeShareCard';
import { StickyWhatsAppBar } from '../components/detail/StickyWhatsAppBar';
import { MobileShell } from '../components/layout/MobileShell';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ImageLightbox } from '../components/ui/ImageLightbox';
import { Skeleton } from '../components/ui/Skeleton';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon';
import { usePageTitle } from '../hooks/usePageTitle';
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
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <Skeleton className="h-72 w-full rounded-2xl" />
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

  const cameFromCatalog =
    typeof location.state === 'object' &&
    location.state !== null &&
    'fromCatalog' in location.state &&
    (location.state as { fromCatalog?: unknown }).fromCatalog === true;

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

  const CategoryIcon = getCategoryIcon(business?.categories?.icon);
  const categoryName = business?.categories?.name ?? 'UMKM Warga';
  const rwAreaHint = getRwAreaHint(business?.rw);
  usePageTitle(
    business ? `${business.name} — ${KELURAHAN_PROFILE.appName}` : KELURAHAN_PROFILE.appName
  );

  const handleQuickShare = useCallback(async () => {
    if (!business) return;
    const shareUrl = window.location.href;
    const shareText = `Cek ${business.name} (RT ${business.rt}/RW ${business.rw}, ${KELURAHAN_PROFILE.name})`;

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
      toast.success('Tautan usaha berhasil disalin!');
    } catch {
      toast.error('Gagal menyalin tautan. Silakan salin langsung dari browser.');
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
            to="/umkm"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Kembali ke UMKM Warga</span>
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
              Gagal Memuat Detail Usaha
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
                to="/umkm"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 py-2.5 text-base font-semibold text-ink-primary transition-colors hover:bg-slate-50"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>Kembali ke UMKM Warga</span>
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
              Usaha Tidak Ditemukan
            </h1>
            <p className="mt-1.5 text-base leading-relaxed text-ink-secondary">
              Data usaha yang Anda buka tidak tersedia, tautannya salah, atau masih menunggu persetujuan panitia.
            </p>
            <div className="mt-5">
              <Link
                to="/umkm"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-base font-semibold text-white transition-colors hover:bg-brand-700"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>Kembali ke UMKM Warga</span>
              </Link>
            </div>
          </section>
        </main>
      ) : (
        <>
          <main className="flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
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
                    className="h-full w-full object-cover transition-transform duration-200 group-active:scale-[0.99]"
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
            </div>

            <div className="space-y-5 bg-surface px-4 py-5">
              <div className="space-y-3">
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
                      ? `${business.wa_clicks.toLocaleString('id-ID')} warga menghubungi`
                      : 'WA Aktif'}
                  </Badge>
                </div>

                <div>
                  <h1 className="break-words text-2xl font-bold tracking-tight text-ink-primary">
                    {business.name}
                  </h1>
                  <p className="mt-1.5 flex items-center gap-1.5 text-base text-ink-secondary">
                    <User className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      Pemilik:{' '}
                      <strong className="font-semibold text-ink-primary">
                        {business.owner_name}
                      </strong>
                    </span>
                  </p>
                </div>
              </div>

              {(business.price_range || business.open_hours) && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-canvas p-3.5 sm:grid-cols-2">
                  {business.price_range && (
                    <div className="flex items-start gap-2.5">
                      <Tag
                        className="mt-0.5 h-5 w-5 shrink-0 text-brand-600"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold tracking-wide text-ink-secondary uppercase">
                          Kisaran Harga
                        </p>
                        <p className="mt-0.5 break-words text-base font-bold text-ink-primary">
                          {business.price_range}
                        </p>
                      </div>
                    </div>
                  )}

                  {business.open_hours && (
                    <div className="flex items-start gap-2.5">
                      <Clock
                        className="mt-0.5 h-5 w-5 shrink-0 text-brand-600"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold tracking-wide text-ink-secondary uppercase">
                          Jam Buka
                        </p>
                        <p className="mt-0.5 break-words text-base font-medium text-ink-primary">
                          {business.open_hours}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <section
                aria-labelledby="alamat-heading"
                className="space-y-2 rounded-xl bg-slate-100 p-3.5"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-ink-primary">
                  <MapPin className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <h2 id="alamat-heading">Lokasi &amp; Patokan Alamat</h2>
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-emerald-800">
                    RT {business.rt} / RW {business.rw} · {KELURAHAN_PROFILE.name},{' '}
                    {KELURAHAN_PROFILE.district} {KELURAHAN_PROFILE.postalCode}
                  </p>
                  {rwAreaHint && (
                    <p className="text-xs font-medium text-ink-secondary">
                      Kawasan: {rwAreaHint}
                    </p>
                  )}
                </div>
                <p className="break-words text-base leading-relaxed text-ink-primary">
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
                  className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3.5 py-2 text-sm font-bold text-ink-primary transition-colors hover:bg-slate-50 sm:w-auto"
                >
                  <ExternalLink className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <span>Cari di Google Maps</span>
                </a>
              </section>

              <section aria-labelledby="deskripsi-heading" className="space-y-2">
                <h2
                  id="deskripsi-heading"
                  className="text-base font-bold text-ink-primary"
                >
                  Tentang Produk &amp; Jasa
                </h2>
                <p className="break-words whitespace-pre-line text-base leading-relaxed text-slate-700">
                  {business.description}
                </p>
              </section>

              <div className="pt-1">
                <QRCodeShareCard business={business} />
              </div>
            </div>
          </main>

          <StickyWhatsAppBar business={business} />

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
