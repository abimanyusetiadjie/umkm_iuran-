import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, LogIn, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { MobileShell } from '../components/layout/MobileShell';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { useAuth } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { user, loading, signIn } = useAuth();
  usePageTitle('Login Pengurus RT / RW');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (loading) {
    return (
      <MobileShell>
        <main className="flex flex-1 flex-col justify-center px-4 py-10">
          <div
            className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs"
            role="status"
            aria-label="Memeriksa sesi admin"
          >
            <Skeleton className="mx-auto h-12 w-12 rounded-2xl" />
            <Skeleton className="mx-auto h-7 w-48" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        </main>
      </MobileShell>
    );
  }

  if (user) {
    return <Navigate to="/admin" replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Mohon masukkan email dan kata sandi admin.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const { error } = await signIn(trimmedEmail, password);

      if (error) {
        setErrorMessage(error);
        toast.error(error);
        return;
      }

      toast.success('Berhasil masuk ke Panel Pengurus RT/RW!');
      navigate('/admin', { replace: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <MobileShell>
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 pt-[env(safe-area-inset-top)]">
        <Link
          to="/mitra"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-ink-primary transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand-600"
        >
          <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Pusat Mitra</span>
        </Link>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-1 text-xs font-extrabold text-white">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          <span>Pengurus RT / RW</span>
        </span>
      </header>

      <main className="flex flex-1 flex-col justify-center px-4 py-8">
        <section className="rounded-2xl border border-slate-200 bg-surface p-6 shadow-xs">
          <div className="text-center">
            <div className="flex justify-center">
              <BrandLogo size="lg" variant="filled" />
            </div>
            <h1 className="mt-3.5 text-2xl font-bold tracking-tight text-ink-primary">
              Login Pengurus RT / RW
            </h1>
            <p className="mt-1 text-base text-ink-secondary">
              Panel tata kelola {KELURAHAN_PROFILE.appName} {KELURAHAN_PROFILE.name} ({KELURAHAN_PROFILE.totalRw} RW · {KELURAHAN_PROFILE.totalRt} RT)
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-status-rejected-bg p-3.5 text-sm font-medium text-status-rejected-text"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="leading-relaxed">{errorMessage}</p>
            </div>
          )}

          <form
            onSubmit={(event) => void handleSubmit(event)}
            noValidate
            className="mt-5 space-y-4"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-base font-semibold text-ink-primary"
              >
                Email Admin
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                disabled={isSubmitting}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrorMessage(null);
                }}
                placeholder="admin@kelurahan.id"
                className="h-12 w-full rounded-xl border border-slate-300 bg-surface px-3.5 text-base text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-base font-semibold text-ink-primary"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={isSubmitting}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Masukkan kata sandi"
                  className="h-12 w-full rounded-xl border border-slate-300 bg-surface pr-12 pl-3.5 text-base text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute top-1/2 right-1.5 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-slate-100 hover:text-ink-primary cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                fullWidth
                disabled={isSubmitting}
                isLoading={isSubmitting}
                leftIcon={<LogIn className="h-5 w-5" aria-hidden="true" />}
              >
                {isSubmitting ? 'Memeriksa akun...' : 'Masuk Panel Pengurus RT/RW'}
              </Button>
            </div>
          </form>

          <p className="mt-5 text-center text-xs leading-relaxed text-ink-secondary">
            Khusus pengurus RT/RW &amp; panitia. Pembeli tidak perlu login, sedangkan Pemilik Toko
            cukup pakai PIN 6 angka di{' '}
            <Link to="/toko" className="font-bold text-brand-700 hover:underline">
              Dashboard Pemilik Toko
            </Link>
            .
          </p>
        </section>
      </main>
    </MobileShell>
  );
}
