import { useState } from 'react';
import { ArrowSquareOut, MagnifyingGlassPlus } from '@phosphor-icons/react';
import type { Business } from '../../types/database';
import { ServiceTileArtwork } from '../ui/AppArtwork';
import { ImageLightbox } from '../ui/ImageLightbox';

export interface RealQrisCardProps {
  business: Business;
}

/**
 * Kartu QRIS Pembayaran Asli UMKM bergaya Grab minimalis (Phosphor icons).
 */
export function RealQrisCard({ business }: RealQrisCardProps) {
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [imageError, setImageError] = useState(false);

  const hasValidQris = Boolean(business.qris_image_url) && !imageError;

  if (!hasValidQris || !business.qris_image_url) {
    return (
      <section
        aria-label="Metode pembayaran"
        className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <ServiceTileArtwork type="cash" className="h-11 w-11 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-ink-primary">Bayar Tunai / COD</h2>
            <p className="text-xs font-semibold text-slate-500">QRIS belum aktif di toko ini</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-extrabold text-brand-700">
          Tunai ✓
        </span>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="qris-payment-heading"
      className="rounded-3xl bg-surface p-4 shadow-[0_2px_12px_rgba(15,23,42,0.05)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <ServiceTileArtwork type="qris" className="h-10 w-10 shrink-0" />
          <div className="min-w-0">
            <h2
              id="qris-payment-heading"
              className="truncate text-sm font-extrabold text-ink-primary"
            >
              QRIS Resmi Toko
            </h2>
            <p className="truncate text-xs font-semibold text-slate-500">
              Bank · GoPay · OVO · DANA · ShopeePay
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-extrabold text-blue-700">
          Scan
        </span>
      </div>

      <div className="mt-3 space-y-3">
        <button
          type="button"
          onClick={() => setIsZoomOpen(true)}
          aria-label={`Perbesar QRIS ${business.name}`}
          className="group relative mx-auto block w-full max-w-[230px] overflow-hidden rounded-2xl border-2 border-blue-200 bg-white p-2 shadow-xs cursor-zoom-in"
        >
          <img
            src={business.qris_image_url}
            alt={`QRIS resmi ${business.name}`}
            onError={() => setImageError(true)}
            className="mx-auto max-h-56 w-full rounded-xl bg-slate-50 object-contain"
          />
          <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/85 px-2.5 py-1 text-xs font-bold text-white">
            <MagnifyingGlassPlus size={14} weight="bold" aria-hidden="true" />
            <span>Zoom</span>
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setIsZoomOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-slate-100 px-3 py-2 text-xs font-extrabold text-ink-primary hover:bg-slate-200/70 cursor-pointer"
          >
            <MagnifyingGlassPlus size={16} weight="bold" className="text-brand-600" aria-hidden="true" />
            <span>Perbesar</span>
          </button>

          <a
            href={business.qris_image_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-blue-700"
          >
            <ArrowSquareOut size={16} weight="bold" aria-hidden="true" />
            <span>Simpan QRIS</span>
          </a>
        </div>

        <ImageLightbox
          isOpen={isZoomOpen}
          imageUrl={business.qris_image_url}
          alt={`QRIS Resmi ${business.name}`}
          caption={`QRIS ${business.name} · RT ${business.rt}/RW ${business.rw}`}
          onClose={() => setIsZoomOpen(false)}
        />
      </div>
    </section>
  );
}
