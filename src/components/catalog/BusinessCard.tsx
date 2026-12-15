import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Flame, MapPin, Sparkles, Store } from 'lucide-react';
import type { Business } from '../../types/database';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';
import { getCategoryIcon, getCategoryTheme } from './CategoryPills';

export interface BusinessCardProps {
  business: Business;
  onWhatsAppClick: (business: Business) => void;
}

/**
 * Pure Grab Clean List Row:
 * - Tanpa kotak border kartu, foto kiri responsif (96px di 320–360px, 112–116px di >= 375px).
 * - Social proof memakai bahasa manusia hangat ("14 peminat" / "Baru") dengan ikon non-WA
 *   sehingga hanya ada 1 ikon WhatsApp tegas di tombol CTA (nol duplikasi ikon WA).
 */
export function BusinessCard({ business, onWhatsAppClick }: BusinessCardProps) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const CategoryIcon = getCategoryIcon(business.categories?.icon);
  const categoryTheme = getCategoryTheme(business.categories?.icon);
  const categoryName = business.categories?.name ?? 'UMKM Warga';
  const detailPath = `/usaha/${business.slug}`;
  const detailState = { fromCatalog: true };
  const hasClicks = business.wa_clicks > 0;

  return (
    <article className="flex gap-3 bg-surface py-4 transition-colors min-[375px]:gap-3.5">
      {/* Foto Kiri Responsif (96px di 320–360px, 112–116px di >= 375px) */}
      <Link
        to={detailPath}
        state={detailState}
        aria-label={`Lihat detail ${business.name}`}
        className="relative h-[96px] w-[96px] shrink-0 overflow-hidden rounded-2xl bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 min-[375px]:h-[112px] min-[375px]:w-[112px] sm:h-[116px] sm:w-[116px]"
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
            ].join(' ')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-500">
            <Store className="h-9 w-9" aria-hidden="true" />
          </div>
        )}

        <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold leading-none tracking-tight text-white">
          RT {business.rt}/RW {business.rw}
        </span>
      </Link>

      {/* Kolom Info Tipografi Bersih & 1 Aksi WA Tunggal */}
      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <div>
          <Link
            to={detailPath}
            state={detailState}
            className="block focus-visible:outline-2 focus-visible:outline-brand-600"
          >
            <h3 className="line-clamp-1 break-words text-base font-extrabold leading-[1.3] tracking-[-0.01em] text-ink-primary hover:text-brand-700">
              {business.name}
            </h3>

            <p className="mt-1 flex items-center gap-1.5 text-[13px] font-medium leading-snug text-slate-600">
              <CategoryIcon
                className={`h-3.5 w-3.5 shrink-0 ${categoryTheme.iconColor}`}
                aria-hidden="true"
              />
              <span className="shrink-0">{categoryName}</span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="min-w-0 truncate">{business.address_landmark}</span>
            </p>
          </Link>

          {(business.price_range || business.open_hours) && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-snug">
              {business.price_range && (
                <span className="truncate font-bold text-brand-700">
                  {business.price_range}
                </span>
              )}
              {business.price_range && business.open_hours && (
                <span className="text-slate-400" aria-hidden="true">
                  ·
                </span>
              )}
              {business.open_hours && (
                <span className="inline-flex min-w-0 items-center gap-1 text-slate-500">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{business.open_hours}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Baris Bawah: Social Proof Bahasa Warga (non-WA icon) + 1 Tombol Chat WA 44px */}
        <div className="mt-2 flex items-center justify-between gap-1.5 min-[375px]:gap-2">
          <span className="inline-flex min-w-0 items-center gap-1 text-xs font-semibold text-slate-600">
            {hasClicks ? (
              <Flame className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden="true" />
            )}
            <span className="truncate">
              {hasClicks
                ? `${business.wa_clicks.toLocaleString('id-ID')} peminat`
                : 'UMKM Baru'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => onWhatsAppClick(business)}
            aria-label={`Chat WhatsApp ${business.name}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-wa-500 px-3 py-2 text-[13px] font-bold text-white transition-transform hover:bg-wa-600 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wa-600 min-[375px]:px-4 cursor-pointer"
          >
            <WhatsAppIcon className="h-4 w-4 shrink-0" />
            <span>Chat WA</span>
          </button>
        </div>
      </div>
    </article>
  );
}

/**
 * Kartu Horizontal Carousel Clean ("Populer di Meruya Utara") bergaya GrabFood:
 * - Judul 2 baris rapi (tidak terpotong tanggung) dengan tinggi kartu seragam.
 * - Harga tegas berwarna Emerald & social proof "14 peminat" (bebas ikon WA kembar).
 */
export function BusinessCarouselCard({ business, onWhatsAppClick }: BusinessCardProps) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const detailPath = `/usaha/${business.slug}`;
  const detailState = { fromCatalog: true };
  const hasClicks = business.wa_clicks > 0;

  return (
    <article className="flex w-[164px] shrink-0 snap-start flex-col bg-surface min-[375px]:w-[176px]">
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
            ].join(' ')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-500">
            <Store className="h-8 w-8" aria-hidden="true" />
          </div>
        )}

        <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-0.5 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
          <MapPin className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          <span>
            RT {business.rt}/RW {business.rw}
          </span>
        </span>
      </Link>

      <div className="flex flex-1 flex-col justify-between pt-2.5">
        <Link to={detailPath} state={detailState} className="block">
          <h3 className="line-clamp-2 min-h-[2.6em] text-[15px] font-extrabold leading-[1.3] tracking-[-0.01em] text-ink-primary hover:text-brand-700">
            {business.name}
          </h3>
          <p className="mt-1 line-clamp-1 text-[13px] font-bold text-brand-700">
            {business.price_range || business.categories?.name || 'UMKM Warga'}
          </p>
        </Link>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1 text-xs font-semibold text-slate-600">
            {hasClicks ? (
              <Flame className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden="true" />
            )}
            <span className="truncate">
              {hasClicks
                ? `${business.wa_clicks.toLocaleString('id-ID')} peminat`
                : 'Baru'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => onWhatsAppClick(business)}
            aria-label={`Chat WhatsApp ${business.name}`}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wa-500 text-white shadow-xs transition-transform hover:bg-wa-600 active:scale-95 cursor-pointer"
          >
            <WhatsAppIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
    </article>
  );
}
