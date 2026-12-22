import { useState } from 'react';
import { Link } from 'react-router-dom';
import { inferBusinessType } from '../../lib/commerce';
import { getOpenPoRemaining } from '../../lib/communityAnalytics';
import type { Business } from '../../types/database';
import { SolarIcon } from '../ui/SolarIcon';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';
import { getCategoryTheme } from './CategoryPills';

export interface BusinessCardProps {
  business: Business;
  onWhatsAppClick: (business: Business) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (business: Business) => void;
}

/**
 * Pure GrabFood Clean List Row:
 * - Foto 100% BERSIH tanpa tumpukan badge saat buka (hanya label halus 'TUTUP' bila tutup).
 * - Seluruh info penting (Rating, RW, Estimasi, QRIS, Harga) tersusun rapi di area teks kanan.
 */
export function BusinessCard({
  business,
  onWhatsAppClick,
  isFavorite = false,
  onToggleFavorite,
}: BusinessCardProps) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const categoryTheme = getCategoryTheme(business.categories?.icon);
  const shortCategory = categoryTheme.shortLabel ?? business.categories?.name ?? 'UMKM';
  const businessType = inferBusinessType(business);
  const detailPath = `/usaha/${business.slug}`;
  const detailState = { fromCatalog: true };
  const hasClicks = business.wa_clicks > 0;
  const hasRating = (business.rating_count ?? 0) > 0 && typeof business.rating_avg === 'number';
  const isOpen = business.is_open !== false;
  const hasQris = Boolean(business.qris_image_url);
  const isOpenPo = Boolean(business.is_open_po);
  const poRemaining = getOpenPoRemaining(business);
  const supportsDelivery = business.supports_local_delivery !== false;
  const prepMinutes = business.estimated_prep_minutes ?? 15;

  return (
    <article
      className={[
        'flex gap-3.5 bg-surface py-3.5 transition-colors',
        !isOpen ? 'opacity-75' : '',
      ].join(' ')}
    >
      {/* Foto 100% Bersih Tanpa Badge Menumpuk */}
      <Link
        to={detailPath}
        state={detailState}
        aria-label={`Lihat detail ${business.name}`}
        className="relative h-[100px] w-[100px] shrink-0 overflow-hidden rounded-2xl bg-slate-100 min-[375px]:h-[108px] min-[375px]:w-[108px]"
      >
        {!imageError && business.image_url ? (
          <img
            ref={(el) => {
              if (el?.complete && el.naturalWidth > 0 && !imageLoaded) {
                setImageLoaded(true);
              }
            }}
            src={business.image_url}
            alt={business.name}
            loading="lazy"
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
            className={[
              'h-full w-full object-cover transition-opacity duration-200',
              imageLoaded ? 'opacity-100' : 'opacity-0',
              !isOpen ? 'grayscale-[80%] brightness-90' : '',
            ].join(' ')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
            <SolarIcon name="shop-2-bold-duotone" size={32} />
          </div>
        )}

        {!isOpen && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/45">
            <span className="rounded-full bg-slate-900/90 px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-white uppercase">
              Tutup
            </span>
          </span>
        )}
      </Link>

      {/* Kolom Informasi Rapi di Kanan */}
      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <div>
          {/* Baris 1: Nama Toko + Ikon Favorit Ringkas */}
          <div className="flex items-start justify-between gap-2">
            <Link to={detailPath} state={detailState} className="min-w-0 flex-1">
              <h3 className="line-clamp-1 break-words text-[15px] font-extrabold leading-snug tracking-tight text-ink-primary hover:text-brand-700 min-[375px]:text-base">
                {business.name}
              </h3>
            </Link>

            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(business)}
                aria-label={
                  isFavorite
                    ? `Hapus ${business.name} dari favorit`
                    : `Simpan ${business.name} ke favorit`
                }
                aria-pressed={isFavorite}
                className={[
                  '-mt-1 -mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 cursor-pointer',
                  isFavorite
                    ? 'text-rose-500'
                    : 'text-slate-300 hover:bg-slate-100 hover:text-rose-400',
                ].join(' ')}
              >
                <SolarIcon
                  name={isFavorite ? 'heart-bold-duotone' : 'heart-linear'}
                  size={20}
                />
              </button>
            )}
          </div>

          {/* Baris 2: Rating / Popularitas · RW · Kategori · QRIS (rapi dalam teks) */}
          <Link to={detailPath} state={detailState} className="mt-0.5 block">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-slate-600">
              {hasRating ? (
                <span className="inline-flex shrink-0 items-center gap-0.5 font-extrabold text-amber-600">
                  <SolarIcon name="star-bold-duotone" size={14} className="text-amber-500" />
                  <span>{Number(business.rating_avg).toFixed(1)}</span>
                  <span className="font-semibold text-slate-400">({business.rating_count})</span>
                </span>
              ) : hasClicks ? (
                <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-slate-600">
                  <SolarIcon name="fire-bold-duotone" size={14} className="text-amber-500" />
                  <span>{business.wa_clicks}</span>
                </span>
              ) : (
                <span className="font-extrabold text-brand-700">Baru</span>
              )}

              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="shrink-0 font-bold text-ink-primary">RW {business.rw}</span>

              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="shrink-0">{shortCategory}</span>

              {supportsDelivery && businessType === 'product' && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="shrink-0 font-semibold text-slate-500">{prepMinutes}m</span>
                </>
              )}

              {hasQris && (
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] leading-none font-extrabold text-blue-700">
                  QRIS
                </span>
              )}

              {isOpenPo && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] leading-none font-extrabold text-amber-900">
                  {poRemaining !== null ? `OPEN PO · Sisa ${poRemaining}` : 'OPEN PO'}
                </span>
              )}
            </div>

            <p className="mt-1 truncate text-xs text-slate-500">
              {isOpenPo && business.po_schedule ? business.po_schedule : business.address_landmark}
            </p>
          </Link>
        </div>

        {/* Baris 3: Kisaran Harga di Kiri + Aksi WA & Pesan/Booking di Kanan */}
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-xs font-extrabold text-ink-primary">
            {business.price_range ?? (businessType === 'service' ? 'Jasa Warga' : 'Lihat Menu')}
          </span>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onWhatsAppClick(business)}
              aria-label={`Chat WhatsApp ${business.name}`}
              title="Chat WA"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-wa-600 transition-transform hover:bg-brand-100 active:scale-95 cursor-pointer"
            >
              <WhatsAppIcon className="h-4 w-4" />
            </button>

            <Link
              to={detailPath}
              state={detailState}
              className={[
                'inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-extrabold transition-transform active:scale-95',
                isOpen
                  ? businessType === 'service'
                    ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                    : 'bg-brand-600 text-white hover:bg-brand-700'
                  : 'bg-slate-100 text-slate-600',
              ].join(' ')}
            >
              <span>
                {!isOpen
                  ? 'Lihat'
                  : isOpenPo
                    ? 'Ikut PO'
                    : businessType === 'service'
                      ? 'Pesan Jasa'
                      : 'Pesan'}
              </span>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Kartu Horizontal Carousel Clean ("Populer & Buka") — foto 100% bersih tanpa badge menumpuk.
 */
export function BusinessCarouselCard({
  business,
  onWhatsAppClick,
  isFavorite = false,
  onToggleFavorite,
}: BusinessCardProps) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const detailPath = `/usaha/${business.slug}`;
  const detailState = { fromCatalog: true };
  const hasClicks = business.wa_clicks > 0;
  const hasRating = (business.rating_count ?? 0) > 0 && typeof business.rating_avg === 'number';
  const isOpen = business.is_open !== false;
  const hasQris = Boolean(business.qris_image_url);

  return (
    <article
      className={[
        'flex w-[156px] shrink-0 snap-start flex-col bg-surface min-[375px]:w-[164px]',
        !isOpen ? 'opacity-75' : '',
      ].join(' ')}
    >
      {/* Foto 100% bersih tanpa overlay badge */}
      <Link
        to={detailPath}
        state={detailState}
        className="relative block aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-100"
      >
        {!imageError && business.image_url ? (
          <img
            ref={(el) => {
              if (el?.complete && el.naturalWidth > 0 && !imageLoaded) {
                setImageLoaded(true);
              }
            }}
            src={business.image_url}
            alt={business.name}
            loading="lazy"
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
            className={[
              'h-full w-full object-cover transition-opacity duration-200',
              imageLoaded ? 'opacity-100' : 'opacity-0',
              !isOpen ? 'grayscale-[80%] brightness-90' : '',
            ].join(' ')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
            <SolarIcon name="shop-2-bold-duotone" size={30} />
          </div>
        )}

        {!isOpen && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/45">
            <span className="rounded-full bg-slate-900/90 px-2.5 py-1 text-[11px] font-extrabold text-white uppercase">
              Tutup
            </span>
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col justify-between pt-2">
        <Link to={detailPath} state={detailState} className="block">
          <h3 className="line-clamp-1 text-sm font-extrabold text-ink-primary hover:text-brand-700">
            {business.name}
          </h3>
          <div className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-slate-500">
            <span className="font-bold text-ink-primary">RW {business.rw}</span>
            <span className="text-slate-300">·</span>
            <span className="truncate font-bold text-brand-700">
              {business.price_range || business.categories?.name || 'UMKM'}
            </span>
          </div>
        </Link>

        <div className="mt-1.5 flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1 text-xs font-bold text-slate-500">
            {hasRating ? (
              <span className="inline-flex items-center gap-0.5 text-amber-600">
                <SolarIcon name="star-bold-duotone" size={14} className="text-amber-500" />
                <span className="font-extrabold">{Number(business.rating_avg).toFixed(1)}</span>
              </span>
            ) : hasClicks ? (
              <span className="inline-flex items-center gap-0.5">
                <SolarIcon name="fire-bold-duotone" size={14} className="text-amber-500" />
                <span>{business.wa_clicks}</span>
              </span>
            ) : (
              <span className="text-brand-700">Baru</span>
            )}
            {hasQris && (
              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] leading-none font-extrabold text-blue-700">
                QRIS
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(business)}
                aria-label={
                  isFavorite ? `Hapus favorit ${business.name}` : `Favoritkan ${business.name}`
                }
                className={[
                  'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 cursor-pointer',
                  isFavorite ? 'bg-rose-50 text-rose-500' : 'bg-slate-100 text-slate-400',
                ].join(' ')}
              >
                <SolarIcon
                  name={isFavorite ? 'heart-bold-duotone' : 'heart-linear'}
                  size={16}
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => onWhatsAppClick(business)}
              aria-label={`Chat WhatsApp ${business.name}`}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-wa-500 text-white shadow-xs transition-transform hover:bg-wa-600 active:scale-95 cursor-pointer"
            >
              <WhatsAppIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
