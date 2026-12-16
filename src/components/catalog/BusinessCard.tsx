import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  Clock,
  Flame,
  MapPin,
  QrCode,
  ShoppingBag,
  Sparkles,
  Store,
} from 'lucide-react';
import type { Business } from '../../types/database';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';
import { getCategoryIcon, getCategoryTheme } from './CategoryPills';

export interface BusinessCardProps {
  business: Business;
  onWhatsAppClick: (business: Business) => void;
}

/**
 * Pure Grab Clean List Row untuk UMKM Warga Commerce:
 * - Menampilkan status nyata BUKA / TUTUP toko, lencana QRIS asli, estimasi siap & layanan antar.
 * - Menyediakan aksi utama "Pesan" (menuju katalog menu & keranjang) + tombol cepat Chat WA.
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
  const isOpen = business.is_open !== false;
  const hasQris = Boolean(business.qris_image_url);
  const supportsDelivery = business.supports_local_delivery !== false;
  const prepMinutes = business.estimated_prep_minutes ?? 15;

  return (
    <article
      className={[
        'flex gap-3 bg-surface py-4 transition-colors min-[375px]:gap-3.5',
        !isOpen ? 'opacity-80' : '',
      ].join(' ')}
    >
      {/* Foto Kiri Responsif dengan Indikator Status BUKA / TUTUP & RT/RW */}
      <Link
        to={detailPath}
        state={detailState}
        aria-label={`Lihat menu dan pesan dari ${business.name}`}
        className="relative h-[100px] w-[100px] shrink-0 overflow-hidden rounded-2xl bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 min-[375px]:h-[112px] min-[375px]:w-[112px] sm:h-[116px] sm:w-[116px]"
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
              !isOpen ? 'grayscale-[65%]' : '',
            ].join(' ')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-500">
            <Store className="h-9 w-9" aria-hidden="true" />
          </div>
        )}

        {/* Badge Status BUKA / TUTUP di sudut kiri atas foto */}
        <span
          className={[
            'pointer-events-none absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold leading-none shadow-xs',
            isOpen ? 'bg-brand-600 text-white' : 'bg-slate-800 text-white',
          ].join(' ')}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${isOpen ? 'bg-emerald-200' : 'bg-rose-400'}`}
            aria-hidden="true"
          />
          <span>{isOpen ? 'BUKA' : 'TUTUP'}</span>
        </span>

        {/* Badge RT/RW di sudut kiri bawah foto */}
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-md bg-slate-900/85 px-1.5 py-0.5 text-[11px] font-bold leading-none tracking-tight text-white">
          RT {business.rt}/RW {business.rw}
        </span>
      </Link>

      {/* Kolom Info Tipografi Bersih & Aksi Pesan + WA */}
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

          {/* Baris Harga + Lencana Layanan Nyata (QRIS & Antar) */}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
            {business.price_range && (
              <span className="truncate font-extrabold text-brand-700">
                {business.price_range}
              </span>
            )}
            {supportsDelivery && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800">
                <Bike className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Antar · ~{prepMinutes}m</span>
              </span>
            )}
            {hasQris && (
              <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 font-bold text-blue-800">
                <QrCode className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>QRIS</span>
              </span>
            )}
          </div>
        </div>

        {/* Baris Bawah: Social Proof + Tombol Pesan / Tutup + Ikon WA */}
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
                : 'UMKM Baru'}
            </span>
          </span>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onWhatsAppClick(business)}
              aria-label={`Tanya lewat WhatsApp ke ${business.name}`}
              title="Tanya via WhatsApp"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-brand-50 text-wa-600 transition-transform hover:bg-brand-100 active:scale-95 cursor-pointer"
            >
              <WhatsAppIcon className="h-5 w-5" />
            </button>

            <Link
              to={detailPath}
              state={detailState}
              className={[
                'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition-transform active:scale-95 min-[375px]:px-4 min-[375px]:text-[13px]',
                isOpen
                  ? 'bg-brand-600 text-white hover:bg-brand-700'
                  : 'border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200',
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
                  <span>Lihat</span>
                </>
              )}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Kartu Horizontal Carousel Clean ("Populer di Meruya Utara") bergaya GrabFood.
 */
export function BusinessCarouselCard({ business, onWhatsAppClick }: BusinessCardProps) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const detailPath = `/usaha/${business.slug}`;
  const detailState = { fromCatalog: true };
  const hasClicks = business.wa_clicks > 0;
  const isOpen = business.is_open !== false;

  return (
    <article
      className={[
        'flex w-[166px] shrink-0 snap-start flex-col bg-surface min-[375px]:w-[180px]',
        !isOpen ? 'opacity-80' : '',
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
              !isOpen ? 'grayscale-[65%]' : '',
            ].join(' ')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-500">
            <Store className="h-8 w-8" aria-hidden="true" />
          </div>
        )}

        <span
          className={[
            'pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold text-white',
            isOpen ? 'bg-brand-600' : 'bg-slate-800',
          ].join(' ')}
        >
          {isOpen ? 'BUKA' : 'TUTUP'}
        </span>

        <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-0.5 rounded-md bg-slate-900/85 px-1.5 py-0.5 text-[11px] font-bold text-white">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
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
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-wa-500 text-white shadow-xs transition-transform hover:bg-wa-600 active:scale-95 cursor-pointer"
          >
            <WhatsAppIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
    </article>
  );
}
