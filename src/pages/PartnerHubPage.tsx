import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Power,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  SquarePlus,
  Store,
  UserCheck,
  Users,
} from 'lucide-react';
import { BottomNavBar } from '../components/layout/BottomNavBar';
import { MobileShell } from '../components/layout/MobileShell';
import { BrandLogo } from '../components/ui/BrandLogo';
import { usePageTitle } from '../hooks/usePageTitle';
import { hasSavedMerchantSession } from '../lib/commerce';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';

export function PartnerHubPage() {
  usePageTitle('Pusat Mitra & Pengurus');
  const hasSavedMerchant = hasSavedMerchantSession();

  return (
    <MobileShell>
      <div className="flex min-h-dvh flex-col bg-canvas">
        {/* Sticky Header Pusat Mitra & Pengurus */}
        <header className="sticky top-0 z-20 border-b border-border-subtle bg-surface px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandLogo size="sm" variant="filled" />
              <div className="min-w-0">
                <h1 className="truncate text-base font-extrabold tracking-tight text-ink-primary">
                  Pusat Mitra &amp; Pengurus
                </h1>
                <p className="truncate text-xs font-medium text-ink-secondary">
                  {KELURAHAN_PROFILE.name} · {KELURAHAN_PROFILE.district}
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>0-Login Belanja</span>
            </span>
          </div>
        </header>

        <main className="flex-1 space-y-4 px-4 pt-4 pb-[calc(6.25rem+env(safe-area-inset-bottom))]">
          {/* Banner Ringkas Penjelasan 3 Peran Ekosistem */}
          <section
            aria-label="Informasi mode pengguna"
            className="rounded-2xl border border-emerald-200/80 bg-brand-50/70 p-4"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-ink-primary">
                  Warga &amp; Pembeli Tidak Perlu Login
                </p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-950">
                  Anda dapat langsung memesan makanan, jasa, dan memantau pesanan dari menu{' '}
                  <strong>Beranda</strong> &amp; <strong>Pesanan</strong>. Pilih akses khusus di
                  bawah ini hanya jika Anda Pemilik Toko UMKM atau Pengurus RT/RW.
                </p>
              </div>
            </div>
          </section>

          {/* KARTU 1: ROLE PENGUSAHA / PEMILIK TOKO (/toko) */}
          <section
            aria-label="Akses Pemilik Toko UMKM"
            className="overflow-hidden rounded-3xl border border-emerald-200 bg-surface shadow-xs"
          >
            <div className="border-b border-emerald-100 bg-gradient-to-r from-brand-600 to-emerald-700 px-4 py-3 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide uppercase">
                  <Store className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Peran 2 · Pengusaha UMKM</span>
                </span>
                {hasSavedMerchant ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tersimpan di HP</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold text-white">
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Kunci PIN 6 Angka</span>
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3.5 p-4">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink-primary">
                  Dashboard Pemilik Toko
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                  Mode khusus penjual untuk mengatur operasional warung/jasa Anda secara real-time
                  tanpa perlu membuat akun email.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-bold text-ink-primary">
                <div className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2">
                  <Power className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <span className="truncate">Buka / Tutup Toko</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2">
                  <ShoppingBag className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <span className="truncate">Atur Menu &amp; Stok</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2">
                  <QrCode className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <span className="truncate">QRIS Pembayaran Asli</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2">
                  <UserCheck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <span className="truncate">Terima Pesanan Masuk</span>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <Link
                  to="/toko"
                  className="inline-flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl bg-brand-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-brand-700 active:scale-[0.99]"
                >
                  <span className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>
                      {hasSavedMerchant ? 'Lanjut ke Dashboard Toko' : 'Masuk Pemilik Toko'}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                </Link>

                <Link
                  to="/daftar"
                  state={{ fromInternal: true }}
                  className="inline-flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl border border-slate-300 bg-surface px-4 py-3 text-sm font-bold text-ink-primary transition-colors hover:bg-slate-50 active:scale-[0.99]"
                >
                  <span className="flex items-center gap-2">
                    <SquarePlus className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                    <span>Belum Terdaftar? Daftarkan Usaha Gratis</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>

          {/* KARTU 2: ROLE PENGURUS RT / RW (/admin) */}
          <section
            aria-label="Akses Pengurus RT dan RW"
            className="overflow-hidden rounded-3xl border border-slate-200 bg-surface shadow-xs"
          >
            <div className="border-b border-slate-200 bg-slate-800 px-4 py-3 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide uppercase">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>Peran 3 · Pengurus RT / RW</span>
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold text-slate-100">
                  Khusus Panitia
                </span>
              </div>
            </div>

            <div className="space-y-3.5 p-4">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink-primary">
                  Panel Pengurus RT / RW
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                  Verifikasi (ACC) pendaftaran UMKM baru, pantau transaksi pesanan warga, reset PIN
                  toko, dan atur tarif ojek antar RW Meruya Utara.
                </p>
              </div>

              <Link
                to="/admin"
                className="inline-flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-800 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-slate-900 active:scale-[0.99]"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>Masuk Panel Pengurus RT/RW</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </section>

          {/* RINGKASAN ARSITEKTUR 3 PERAN (Transparan & Jelas untuk Warga) */}
          <section
            aria-label="Ringkasan pembagian peran"
            className="rounded-2xl border border-slate-200 bg-surface p-4"
          >
            <h2 className="text-xs font-extrabold tracking-wide text-slate-600 uppercase">
              Pembagian Peran Ekosistem {KELURAHAN_PROFILE.appName}
            </h2>
            <ul className="mt-3 divide-y divide-slate-100 text-xs">
              <li className="flex items-start justify-between gap-3 py-2 first:pt-0">
                <div>
                  <p className="font-extrabold text-ink-primary">1. Pembeli / Warga</p>
                  <p className="text-slate-600">Belanja, pilih jemput/antar, bayar QRIS, lacak pesanan</p>
                </div>
                <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 font-bold text-brand-700">
                  Tanpa Login
                </span>
              </li>
              <li className="flex items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-extrabold text-ink-primary">2. Pengusaha / Pemilik Toko</p>
                  <p className="text-slate-600">Buka/tutup toko, ubah menu, QRIS, proses pesanan</p>
                </div>
                <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 font-bold text-amber-800">
                  WA + PIN 6 Angka
                </span>
              </li>
              <li className="flex items-start justify-between gap-3 py-2 last:pb-0">
                <div>
                  <p className="font-extrabold text-ink-primary">3. Pengurus RT / RW</p>
                  <p className="text-slate-600">ACC UMKM, rekap CSV, reset PIN, atur tarif ojek</p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 font-bold text-slate-700">
                  Login Pengurus
                </span>
              </li>
            </ul>
          </section>
        </main>
      </div>

      <BottomNavBar activeTab="mitra" />
    </MobileShell>
  );
}
