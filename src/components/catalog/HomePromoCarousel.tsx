import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ServiceTileArtwork } from '../ui/AppArtwork';
import { SolarIcon } from '../ui/SolarIcon';

export interface HomePromoCarouselProps {
  lowestTariffFee: number;
  onlyQris: boolean;
  onOpenTariffs: () => void;
  onToggleQris: () => void;
}

/**
 * Kartu Banner Visual Geser (Swipeable Promo Strip) khas layar beranda Grab:
 * Menampilkan 3 sorotan interaktif dengan gradien cerah + ikon 3D Studio + dot indikator.
 */
export function HomePromoCarousel({
  lowestTariffFee,
  onlyQris,
  onOpenTariffs,
  onToggleQris,
}: HomePromoCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const compactFeeLabel =
    lowestTariffFee >= 1000
      ? lowestTariffFee % 1000 === 0
        ? `${lowestTariffFee / 1000}rb+`
        : `Rp ${lowestTariffFee.toLocaleString('id-ID')}`
      : '3rb+';

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const cardWidth = el.clientWidth * 0.86;
    if (cardWidth <= 0) return;
    const next = Math.round(el.scrollLeft / cardWidth);
    setActiveIndex(Math.max(0, Math.min(2, next)));
  };

  return (
    <section aria-label="Sorotan layanan UMKM warga" className="pt-3">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-pl-4 px-4 pb-1 no-scrollbar"
      >
        {/* Banner 1: Ojek Warga & Ambil Sendiri (Grab Green) */}
        <button
          type="button"
          onClick={onOpenTariffs}
          className="relative flex w-[84%] shrink-0 snap-start items-center justify-between gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-[#00B14F] to-[#008F40] p-3.5 text-left text-white shadow-[0_4px_14px_rgba(0,177,79,0.18)] transition-transform active:scale-[0.98] cursor-pointer"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-white">
              <span>Ambil Rp 0</span>
              <span>·</span>
              <span>Ojek {compactFeeLabel}</span>
            </span>
            <p className="text-sm font-extrabold leading-tight tracking-tight min-[375px]:text-[15px]">
              Pesan &amp; Antar Cepat Antar RW
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-50">
              <span>Cek Tarif Ojek</span>
              <SolarIcon name="arrow-right-linear" size={14} />
            </span>
          </div>
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white/95 p-1 shadow-sm">
            <ServiceTileArtwork type="local_delivery" className="h-full w-full" />
          </div>
        </button>

        {/* Banner 2: Bayar QRIS Asli Toko (Royal Blue) */}
        <button
          type="button"
          onClick={onToggleQris}
          aria-pressed={onlyQris}
          className="relative flex w-[84%] shrink-0 snap-start items-center justify-between gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] p-3.5 text-left text-white shadow-[0_4px_14px_rgba(37,99,235,0.18)] transition-transform active:scale-[0.98] cursor-pointer"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-white">
              <span>{onlyQris ? 'Filter QRIS Aktif ✓' : 'Scan Instan'}</span>
            </span>
            <p className="text-sm font-extrabold leading-tight tracking-tight min-[375px]:text-[15px]">
              Bayar QRIS Resmi Langsung ke Toko
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-100">
              <span>{onlyQris ? 'Tampilkan Semua' : 'Lihat Toko QRIS'}</span>
              <SolarIcon name="arrow-right-linear" size={14} />
            </span>
          </div>
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white/95 p-1 shadow-sm">
            <ServiceTileArtwork type="qris" className="h-full w-full" />
          </div>
        </button>

        {/* Banner 3: Daftar UMKM Gratis (Warm Orange-Coral) */}
        <Link
          to="/masuk?tab=daftar&role=seller"
          className="relative flex w-[84%] shrink-0 snap-start items-center justify-between gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-[#F97316] to-[#EA580C] p-3.5 text-left text-white shadow-[0_4px_14px_rgba(234,88,12,0.18)] transition-transform active:scale-[0.98]"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-white">
              <span>Gratis · Mitra UMKM</span>
            </span>
            <p className="text-sm font-extrabold leading-tight tracking-tight min-[375px]:text-[15px]">
              Punya Usaha di Meruya Utara?
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-orange-100">
              <span>Buka Akun Penjual</span>
              <SolarIcon name="arrow-right-linear" size={14} />
            </span>
          </div>
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white/95 p-1 shadow-sm">
            <ServiceTileArtwork type="pickup" className="h-full w-full" />
          </div>
        </Link>
      </div>

      {/* Dot indikator geser khas Grab */}
      <div className="mt-2 flex items-center justify-center gap-1.5" aria-hidden="true">
        {[0, 1, 2].map((idx) => (
          <span
            key={idx}
            className={[
              'h-1.5 rounded-full transition-all duration-200',
              activeIndex === idx ? 'w-5 bg-brand-600' : 'w-1.5 bg-slate-300',
            ].join(' ')}
          />
        ))}
      </div>
    </section>
  );
}
