import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Header } from '../components/layout/Header';
import { MobileShell } from '../components/layout/MobileShell';
import { usePageTitle } from '../hooks/usePageTitle';

export function NotFoundPage() {
  usePageTitle('Halaman Tidak Ditemukan');
  return (
    <MobileShell>
      <Header hideRegisterButton />
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
        <section className="w-full rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <Compass className="h-7 w-7" aria-hidden="true" />
          </div>

          <p className="mt-4 text-xs font-bold tracking-wider text-brand-700 uppercase">
            Halaman 404
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary">
            Halaman Tidak Ditemukan
          </h1>
          <p className="mt-2 text-base leading-relaxed text-ink-secondary">
            Maaf, alamat yang Anda buka tidak tersedia atau tautannya sudah berubah. Silakan kembali ke Menu Utama Layanan Warga.
          </p>

          <div className="mt-6">
            <Link
              to="/"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-base font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              <span>Kembali ke Menu Utama</span>
            </Link>
          </div>
        </section>
      </main>
    </MobileShell>
  );
}
