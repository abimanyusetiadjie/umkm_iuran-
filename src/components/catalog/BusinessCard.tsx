import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bike, Clock, Flame, QrCode, ShoppingBag, Sparkles, Store } from 'lucide-react';
import type { Business } from '../../types/database';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';
import { getCategoryTheme } from './CategoryPills';

export interface BusinessCardProps {
  business: Business;
  onWhatsAppClick: (business: Business) => void;
}

/**
 * Pure GrabFood Clean List Row:
 * - Info visual langsung di foto (BUKA/TUTUP, QRIS, RW) agar kolom teks tetap sangat ringkas & lega.
 * - Maksimal 3 baris singkat + tombol pill "Pesan" & ikon bulat WA.
 */
export function BusinessCard({ business, onWhatsAppClick }: BusinessCardProps) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const categoryTheme = getCategoryTheme(business.categories?.icon);
  const shortCategory = categoryTheme.shortLabel ?? business.categories?.name ?? 'UMKM';
  const detailPath = `/usaha/${business.slug}`;
  const detailState = { fromCatalog: true };
  const hasClicks = business.wa_clicks > 0;
  const isOpen = business.is_open !== false;
  const hasQris = Boolean(business.qris_image_url);
  const supportsDelivery = business.supports_local_delivery !== false;
  const prepMinutes = business.estimated_prep_minutes ?? 15;

  return (
    <article
      className={[
        'flex gap-3 bg-surface py-3.5 transition-colors min-[375px]:gap-3.5',
        !isOpen ? 'opacity-75' : '',
      ].join(' ')}
    >
      {/* Foto Kiri dengan Badge Visual BUKA/TUTUP, QRIS & RW */}
      <Link
        to={detailPath}
        state={detailState}
        aria-label={`Lihat menu ${business.name}`}
        className="relative h-[96px] w-[96px] shrink-0 overflow-hidden rounded-2xl bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 min-[375px]:h-[108px] min-[375px]:w-[108px]"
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
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-500">
            <Store className="h-8 w-8" aria-hidden="true" />
          </div>
        )}

        {/* Status BUKA / TUTUP */}
        <span
          className={[
            'pointer-events-none absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs leading-none font-extrabold text-white shadow-xs',
            isOpen ? 'bg-brand-600' : 'bg-slate-800',
          ].join(' ')}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${isOpen ? 'bg-emerald-200' : 'bg-rose-400'}`}
            aria-hidden="true"
          />
          <span>{isOpen ? 'BUKA' : 'TUTUP'}</span>
        </span>

        {/* Badge QRIS langsung di sudut kanan atas foto */}
        {hasQris && (
          <span
            title="Terima QRIS"
            className="pointer-events-none absolute top-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-blue-600 text-white shadow-xs"
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}

        {/* Badge RW ringkas */}
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-md bg-slate-900/85 px-1.5 py-0.5 text-xs leading-none font-bold text-white">
          RW {business.rw}
        </span>
      </Link>

      {/* Kolom Kanan: Ultra-Ringkas 3 Baris (Judul · Meta · Harga & Aksi) */}
      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <Link
          to={detailPath}
          state={detailState}
          className="block focus-visible:outline-2 focus-visible:outline-brand-600"
        >
          <h3 className="line-clamp-1 break-words text-[15px] font-extrabold leading-snug tracking-tight text-ink-primary hover:text-brand-700 min-[375px]:text-base">
            {business.name}
          </h3>

          <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <span className="shrink-0">{shortCategory}</span>
            {supportsDelivery && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-emerald-700">
                  <Bike className="h-3.5 w-3.5" aria-hidden="true" />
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
              <span className="truncate font-extrabold text-brand-700">{business.price_range}</span>
            )}
            <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-slate-600">
              {hasClicks ? (
                <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
              )}
              <span>{hasClicks ? business.wa_clicks : 'Baru'}</span>
            </span>
          </div>
        </Link>

        {/* Baris Tombol Aksi Tactile */}
        <div className="mt-2 flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => onWhatsAppClick(business)}
            aria-label={`Chat WhatsApp ${business.name}`}
            title="Chat WA"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-brand-50 text-wa-600 transition-transform hover:bg-brand-100 active:scale-95 cursor-pointer"
          >
            <WhatsAppIcon className="h-5 w-5" />
          </button>

          <Link
            to={detailPath}
            state={detailState}
            className={[
              'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition-transform active:scale-95',
              isOpen
                ? 'bg-brand-600 text-white hover:bg-brand-700'
                : 'border border-slate-300 bg-slate-100 text-slate-700',
            ].join(' ')}
          >
            {isOpen ? (
              <>
                <ShoppingBag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Pesan</span>
              </>
            ) : (
              <>
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
 * Kartu Horizontal Carousel Clean ("Populer & Buka") bergaya GrabFood — minim teks, fokus foto & aksi.
 */
export function BusinessCarouselCard({ business, onWhatsAppClick }: BusinessCardProps) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const detailPath = `/usaha/${business.slug}`;
  const detailState = { fromCatalog: true };
  const hasClicks = business.wa_clicks > 0;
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
        className="relative block aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600"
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
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-500">
            <Store className="h-8 w-8" aria-hidden="true" />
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
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}

        <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-slate-900/85 px-1.5 py-0.5 text-xs leading-none font-bold text-white">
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

        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1 text-xs font-bold text-slate-600">
            {hasClicks ? (
              <Flame className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden="true" />
            )}
            <span>{hasClicks ? business.wa_clicks : 'Baru'}</span>
          </span>

          <button
            type="button"
            onClick={() => onWhatsAppClick(business)}
            aria-label={`Chat WhatsApp ${business.name}`}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wa-500 text-white shadow-xs transition-transform hover:bg-wa-600 active:scale-95 cursor-pointer"
          >
            <WhatsAppIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
