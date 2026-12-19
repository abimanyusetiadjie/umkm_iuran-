import { useState } from 'react';
import { Link } from 'react-router-dom';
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
 * Pure GrabFood Clean List Row dengan Solar Bold-Duotone Icons:
 * - Foto rounded-2xl di kiri dengan badge BUKA/TUTUP, QRIS & RW.
 * - Kanan: 3 baris lega, rating bintang, tombol Favorit, WA, dan Pesan.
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
  const detailPath = `/usaha/${business.slug}`;
  const detailState = { fromCatalog: true };
  const hasClicks = business.wa_clicks > 0;
  const hasRating = (business.rating_count ?? 0) > 0 && typeof business.rating_avg === 'number';
  const isOpen = business.is_open !== false;
  const hasQris = Boolean(business.qris_image_url);
  const supportsDelivery = business.supports_local_delivery !== false;
  const prepMinutes = business.estimated_prep_minutes ?? 15;

  return (
    <article
      className={[
        'flex gap-3.5 bg-surface py-4 transition-colors',
        !isOpen ? 'opacity-75' : '',
      ].join(' ')}
    >
      <Link
        to={detailPath}
        state={detailState}
        aria-label={`Lihat menu ${business.name}`}
        className="relative h-[98px] w-[98px] shrink-0 overflow-hidden rounded-2xl bg-slate-100 min-[375px]:h-[108px] min-[375px]:w-[108px]"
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
              !isOpen ? 'grayscale-[70%]' : '',
            ].join(' ')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
            <SolarIcon name="shop-2-bold-duotone" size={32} />
          </div>
        )}

        <span
          className={[
            'pointer-events-none absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs leading-none font-extrabold text-white shadow-xs',
            isOpen ? 'bg-brand-600' : 'bg-slate-800',
          ].join(' ')}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${isOpen ? 'bg-lime-200' : 'bg-rose-400'}`}
            aria-hidden="true"
          />
          <span>{isOpen ? 'BUKA' : 'TUTUP'}</span>
        </span>

        {hasQris && (
          <span
            title="Terima QRIS"
            className="pointer-events-none absolute top-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-blue-600 text-white shadow-xs"
          >
            <SolarIcon name="qr-code-bold-duotone" size={14} />
          </span>
        )}

        <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-xs leading-none font-bold text-white">
          RW {business.rw}
        </span>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <Link to={detailPath} state={detailState} className="block">
          <h3 className="line-clamp-1 break-words text-[15px] font-extrabold leading-snug tracking-tight text-ink-primary hover:text-brand-700 min-[375px]:text-base">
            {business.name}
          </h3>

          <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <span className="shrink-0">{shortCategory}</span>
            {supportsDelivery && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-brand-700">
                  <SolarIcon name="scooter-bold-duotone" size={15} />
                  <span>{prepMinutes}m</span>
                </span>
              </>
            )}
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="min-w-0 truncate">{business.address_landmark}</span>
          </div>

          <div className="mt-1.5 flex items-center gap-2 text-xs">
            {business.price_range && (
              <span className="truncate font-extrabold text-ink-primary">
                {business.price_range}
              </span>
            )}
            {hasRating ? (
              <span className="inline-flex shrink-0 items-center gap-0.5 font-extrabold text-amber-600">
                <SolarIcon name="star-bold-duotone" size={15} className="text-amber-500" />
                <span>{Number(business.rating_avg).toFixed(1)}</span>
                <span className="font-semibold text-slate-500">({business.rating_count})</span>
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-slate-500">
                {hasClicks ? (
                  <SolarIcon name="fire-bold-duotone" size={15} className="text-amber-500" />
                ) : (
                  <SolarIcon
                    name="stars-minimalistic-bold-duotone"
                    size={15}
                    className="text-brand-600"
                  />
                )}
                <span>{hasClicks ? business.wa_clicks : 'Baru'}</span>
              </span>
            )}
          </div>
        </Link>

        <div className="mt-2 flex items-center justify-end gap-1.5">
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
              title={isFavorite ? 'Tersimpan di Favorit' : 'Simpan Favorit'}
              className={[
                'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 cursor-pointer',
                isFavorite
                  ? 'bg-rose-50 text-rose-500 hover:bg-rose-100'
                  : 'bg-slate-100 text-slate-400 hover:bg-slate-200/70 hover:text-rose-500',
              ].join(' ')}
            >
              <SolarIcon
                name={isFavorite ? 'heart-bold-duotone' : 'heart-linear'}
                size={19}
              />
            </button>
          )}

          <button
            type="button"
            onClick={() => onWhatsAppClick(business)}
            aria-label={`Chat WhatsApp ${business.name}`}
            title="Chat WA"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-wa-600 transition-transform hover:bg-brand-100 active:scale-95 cursor-pointer"
          >
            <WhatsAppIcon className="h-5 w-5" />
          </button>

          <Link
            to={detailPath}
            state={detailState}
            className={[
              'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition-transform active:scale-95',
              isOpen
                ? 'bg-brand-600 text-white hover:bg-brand-700'
                : 'bg-slate-100 text-slate-600',
            ].join(' ')}
          >
            {isOpen ? (
              <>
                <SolarIcon name="bag-4-bold-duotone" size={16} />
                <span>Pesan</span>
              </>
            ) : (
              <>
                <SolarIcon name="clock-circle-bold-duotone" size={16} />
                <span>Menu</span>
              </>
            )}
          </Link>
        </div>
      </div>
    </article>
  );
}

/**
 * Kartu Horizontal Carousel Clean ("Populer & Buka") bergaya GrabFood + Solar Bold-Duotone.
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
        'flex w-[156px] shrink-0 snap-start flex-col bg-surface min-[375px]:w-[168px]',
        !isOpen ? 'opacity-75' : '',
      ].join(' ')}
    >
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
              !isOpen ? 'grayscale-[70%]' : '',
            ].join(' ')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
            <SolarIcon name="shop-2-bold-duotone" size={30} />
          </div>
        )}

        <span
          className={[
            'pointer-events-none absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-xs leading-none font-extrabold text-white',
            isOpen ? 'bg-brand-600' : 'bg-slate-800',
          ].join(' ')}
        >
          {isOpen ? 'BUKA' : 'TUTUP'}
        </span>

        {hasQris && (
          <span className="pointer-events-none absolute top-2 right-2 inline-flex h-5 w-5 items-center justify-center rounded-md bg-blue-600 text-white">
            <SolarIcon name="qr-code-bold-duotone" size={14} />
          </span>
        )}

        <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-xs leading-none font-bold text-white">
          RW {business.rw}
        </span>
      </Link>

      <div className="flex flex-1 flex-col justify-between pt-2">
        <Link to={detailPath} state={detailState} className="block">
          <h3 className="line-clamp-1 text-sm font-extrabold text-ink-primary hover:text-brand-700">
            {business.name}
          </h3>
          <p className="mt-0.5 line-clamp-1 text-xs font-bold text-brand-700">
            {business.price_range || business.categories?.name || 'UMKM'}
          </p>
        </Link>

        <div className="mt-2 flex items-center justify-between gap-1.5">
          <span className="inline-flex min-w-0 items-center gap-0.5 text-xs font-bold text-slate-500">
            {hasRating ? (
              <>
                <SolarIcon name="star-bold-duotone" size={15} className="text-amber-500" />
                <span className="font-extrabold text-amber-600">
                  {Number(business.rating_avg).toFixed(1)}
                </span>
              </>
            ) : hasClicks ? (
              <>
                <SolarIcon name="fire-bold-duotone" size={15} className="text-amber-500" />
                <span>{business.wa_clicks}</span>
              </>
            ) : (
              <>
                <SolarIcon
                  name="stars-minimalistic-bold-duotone"
                  size={15}
                  className="text-brand-600"
                />
                <span>Baru</span>
              </>
            )}
          </span>

          <div className="flex shrink-0 items-center gap-1">
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(business)}
                aria-label={isFavorite ? `Hapus favorit ${business.name}` : `Favoritkan ${business.name}`}
                className={[
                  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 cursor-pointer',
                  isFavorite ? 'bg-rose-50 text-rose-500' : 'bg-slate-100 text-slate-400',
                ].join(' ')}
              >
                <SolarIcon
                  name={isFavorite ? 'heart-bold-duotone' : 'heart-linear'}
                  size={17}
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => onWhatsAppClick(business)}
              aria-label={`Chat WhatsApp ${business.name}`}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-wa-500 text-white shadow-xs transition-transform hover:bg-wa-600 active:scale-95 cursor-pointer"
            >
              <WhatsAppIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
