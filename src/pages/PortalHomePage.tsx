import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Store, Wallet } from 'lucide-react';
import { FloatingAssistantButton } from '../components/assistant/FloatingAssistantButton';
import { WargaAssistantDrawer } from '../components/assistant/WargaAssistantDrawer';
import { MobileShell } from '../components/layout/MobileShell';
import { BrandLogo } from '../components/ui/BrandLogo';
import { useCategories } from '../hooks/useCategories';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';

/**
 * Halaman Utama ("Layanan Warga — Kelurahan Meruya Utara") bergaya clean super-app:
 * - Visual banner melengkung di bagian atas yang lapang & bersih.
 * - Pembagian kanan–kiri horizontal (2 squircle besar) TANPA deskripsi panjang.
 * - Tanpa tombol Login (warga langsung masuk tanpa akun).
 * - Asisten Chat mengambang bulat (Floating Action Button) di kanan bawah.
 */
export function PortalHomePage() {
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const { categories } = useCategories();

  return (
    <MobileShell>
      <div className="flex min-h-dvh flex-col bg-[#EEFBF5]">
        {/* 1. Bagian Atas: Banner Sambutan Clean & Terang */}
        <section className="relative overflow-hidden bg-[#FFF6EB] px-5 pt-6 pb-8">
          <div
            className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-emerald-200/55"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-block truncate rounded-full bg-amber-300 px-3.5 py-1 text-xs font-extrabold tracking-tight text-amber-950">
                {KELURAHAN_PROFILE.name}
              </span>
              <h1 className="mt-3 text-[25px] font-extrabold leading-[1.2] tracking-tight text-ink-primary">
                Pilih layanan warga dengan mudah!
              </h1>
              <p className="mt-1.5 text-xs font-semibold text-slate-600">
                {KELURAHAN_PROFILE.district} · {KELURAHAN_PROFILE.city}{' '}
                {KELURAHAN_PROFILE.postalCode}
              </p>
            </div>

            <div
              className="flex h-22 w-22 shrink-0 items-center justify-center rounded-full bg-white shadow-sm ring-6 ring-emerald-100/90"
              aria-hidden="true"
            >
              <BrandLogo size="lg" variant="filled" />
            </div>
          </div>
        </section>

        {/* 2. Pita Visual Melengkung di Tengah (Gaya Clean Showcase) */}
        <section
          aria-label="Identitas Layanan Warga"
          className="relative overflow-hidden rounded-b-[44px] bg-gradient-to-br from-brand-600 via-emerald-600 to-teal-700 px-6 pt-8 pb-20 text-center text-white shadow-sm"
        >
          {/* Kurva dekoratif ringan */}
          <div
            className="pointer-events-none absolute -top-14 -left-14 h-40 w-40 rounded-full bg-white/10"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -right-10 bottom-4 h-36 w-36 rounded-full bg-amber-300/20"
            aria-hidden="true"
          />

          <div className="relative z-10">
            <p className="text-xs font-bold tracking-widest text-emerald-100 uppercase">
              {KELURAHAN_PROFILE.totalRw} RW · {KELURAHAN_PROFILE.totalRt} RT
            </p>
            <p className="mt-1.5 text-3xl font-extrabold tracking-tight text-white">
              {KELURAHAN_PROFILE.portalName}
            </p>
            <div className="mx-auto mt-2 h-1.5 w-14 rounded-full bg-amber-300" aria-hidden="true" />
          </div>
        </section>

        {/* 3. Pembagian Kanan–Kiri Horizontal (2 Squircle Besar — Tanpa Deskripsi!) */}
        <main className="relative z-20 -mt-12 flex flex-1 flex-col justify-between px-6 pb-8">
          <nav
            aria-label="Menu utama layanan warga"
            className="grid grid-cols-2 gap-5"
          >
            {/* KIRI: UMKM Warga */}
            <Link
              to="/umkm"
              className="group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
            >
              <span className="flex h-28 w-28 items-center justify-center rounded-[28px] border-[3px] border-white bg-[#7CE6C3] shadow-[0_12px_28px_-6px_rgba(5,150,105,0.28)] transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-95 sm:h-32 sm:w-32">
                <Store className="h-12 w-12 text-[#064E3B]" strokeWidth={2.1} aria-hidden="true" />
              </span>
              <span className="mt-3 text-center text-base font-extrabold tracking-tight text-ink-primary">
                UMKM Warga
              </span>
            </Link>

            {/* KANAN: Kas & Iuran RT */}
            <Link
              to="/kas"
              className="group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
            >
              <span className="flex h-28 w-28 items-center justify-center rounded-[28px] border-[3px] border-white bg-[#FFD34E] shadow-[0_12px_28px_-6px_rgba(217,119,6,0.28)] transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-95 sm:h-32 sm:w-32">
                <Wallet className="h-12 w-12 text-[#451A03]" strokeWidth={2.1} aria-hidden="true" />
              </span>
              <span className="mt-3 text-center text-base font-extrabold tracking-tight text-ink-primary">
                Kas &amp; Iuran RT
              </span>
            </Link>
          </nav>

          {/* Footer Halus Tanpa Tombol Login */}
          <footer className="mt-12 pt-6 text-center">
            <p className="text-xs font-medium text-slate-600">
              v1.0 · {KELURAHAN_PROFILE.name} ·{' '}
              <Link
                to="/admin"
                className="font-bold text-brand-700 underline-offset-2 hover:underline"
              >
                Pengurus RT
              </Link>
            </p>
          </footer>
        </main>
      </div>

      {/* Tombol Asisten Chat Mengambang Bulat */}
      <FloatingAssistantButton
        position="bottom"
        onClick={() => setIsAssistantOpen(true)}
      />

      <WargaAssistantDrawer
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        categories={categories}
      />
    </MobileShell>
  );
}
