import { useState } from 'react';
import { ExternalLink, QrCode, ShieldCheck, ZoomIn } from 'lucide-react';
import type { Business } from '../../types/database';
import { ImageLightbox } from '../ui/ImageLightbox';

export interface RealQrisCardProps {
  business: Business;
}

/**
 * Menampilkan QRIS Pembayaran Asli milik UMKM (gambar QRIS yang diunggah pemilik toko / admin),
 * BUKAN QR code alamat URL toko.
 */
export function RealQrisCard({ business }: RealQrisCardProps) {
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [imageError, setImageError] = useState(false);

  const hasValidQris = Boolean(business.qris_image_url) && !imageError;

  return (
    <section
      aria-labelledby="qris-payment-heading"
      className="rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"
            aria-hidden="true"
          >
            <QrCode className="h-5 w-5" />
          </span>
          <div>
            <h2
              id="qris-payment-heading"
              className="text-base font-extrabold text-ink-primary"
            >
              QRIS Pembayaran Toko
            </h2>
            <p className="text-xs font-medium text-slate-600">
              {hasValidQris
                ? 'Scan langsung di BCA, Livin’, BRI, DANA, GoPay, OVO, ShopeePay'
                : 'Pembayaran tunai (COD) atau konfirmasi transfer via WhatsApp'}
            </p>
          </div>
        </div>
      </div>

      {hasValidQris && business.qris_image_url ? (
        <div className="mt-3.5 space-y-3">
          <button
            type="button"
            onClick={() => setIsZoomOpen(true)}
            aria-label={`Perbesar QRIS pembayaran ${business.name}`}
            className="group relative mx-auto block w-full max-w-[260px] overflow-hidden rounded-2xl border-2 border-emerald-200 bg-white p-2.5 shadow-xs cursor-zoom-in"
          >
            <img
              src={business.qris_image_url}
              alt={`QRIS pembayaran resmi ${business.name}`}
              onError={() => setImageError(true)}
              className="mx-auto max-h-64 w-full rounded-xl object-contain bg-slate-50"
            />
            <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-slate-900/85 px-2.5 py-1 text-xs font-bold text-white">
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Perbesar</span>
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIsZoomOpen(true)}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-surface px-3 py-2 text-xs font-bold text-ink-primary hover:bg-slate-50 cursor-pointer"
            >
              <ZoomIn className="h-4 w-4 text-brand-600" aria-hidden="true" />
              <span>Perbesar QRIS</span>
            </button>

            <a
              href={business.qris_image_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Buka / Simpan</span>
            </a>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-center text-xs font-medium text-emerald-800">
            <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            <span>Pastikan nama merchant di layar HP Anda sesuai sebelum membayar.</span>
          </p>

          <ImageLightbox
            isOpen={isZoomOpen}
            imageUrl={business.qris_image_url}
            alt={`QRIS Resmi ${business.name}`}
            caption={`Scan QRIS pembayaran resmi milik ${business.name} (RT ${business.rt} / RW ${business.rw})`}
            onClose={() => setIsZoomOpen(false)}
          />
        </div>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-canvas p-3.5 text-xs leading-relaxed text-slate-600">
          Toko ini belum mengunggah gambar QRIS pembayaran. Anda tetap bisa memesan dengan{' '}
          <strong className="text-ink-primary">Bayar Tunai (COD)</strong> saat mengambil pesanan
          atau saat kurir mengantar.
        </div>
      )}
    </section>
  );
}
