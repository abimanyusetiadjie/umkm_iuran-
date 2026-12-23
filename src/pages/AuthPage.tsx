import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { MobileShell } from '../components/layout/MobileShell';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { SolarIcon } from '../components/ui/SolarIcon';
import { getHomePathForRole, useAuth, USER_ROLE_LABELS } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import { getRtOptionsForRw, KELURAHAN_PROFILE, RW_OPTIONS } from '../lib/kelurahan';
import { isValidWhatsAppNumber, normalizeWhatsAppNumber } from '../lib/whatsapp';
import { supabase } from '../lib/supabase';

type AuthMode = 'login' | 'register';

export function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user, role, loading, signIn, signUp } = useAuth();

  const initialMode: AuthMode = searchParams.get('tab') === 'daftar' ? 'register' : 'login';
  const initialRegRole: 'buyer' | 'seller' =
    searchParams.get('role') === 'seller' ? 'seller' : 'buyer';

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Field tambahan untuk Daftar Akun Baru
  const [registerRole, setRegisterRole] = useState<'buyer' | 'seller'>(initialRegRole);
  const [fullName, setFullName] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [rw, setRw] = useState('');
  const [rt, setRt] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState<string | null>(null);

  usePageTitle(mode === 'login' ? 'Masuk Akun Warga' : 'Daftar Akun Warga');

  const fromPath =
    typeof location.state === 'object' &&
    location.state !== null &&
    'from' in location.state &&
    typeof (location.state as { from?: unknown }).from === 'string'
      ? (location.state as { from: string }).from
      : null;

  if (loading) {
    return (
      <MobileShell>
        <main className="flex flex-1 flex-col justify-center px-4 py-10">
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-surface p-6 shadow-xs">
            <Skeleton className="mx-auto h-12 w-12 rounded-2xl" />
            <Skeleton className="mx-auto h-7 w-48" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        </main>
      </MobileShell>
    );
  }

  if (user && role) {
    const dest = role === 'buyer' && fromPath ? fromPath : getHomePathForRole(role);
    return <Navigate to={dest} replace />;
  }

  const rtOptions = getRtOptionsForRw(rw);

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Masukkan alamat email Anda terlebih dahulu, lalu ketuk Lupa Kata Sandi.');
      return;
    }
    setErrorMessage(null);
    setResetSentEmail(null);
    setIsSendingReset(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/masuk`,
      });
      if (error) {
        setErrorMessage('Gagal mengirim tautan atur ulang sandi. Coba beberapa saat lagi.');
        return;
      }
      setResetSentEmail(cleanEmail);
      toast.success('Tautan atur ulang kata sandi dikirim ke email Anda!');
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMessage('Mohon masukkan email dan kata sandi Anda.');
      return;
    }

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setErrorMessage('Nama lengkap wajib diisi minimal 2 karakter.');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Kata sandi minimal 6 karakter.');
        return;
      }
      if (registerRole === 'seller' && !phoneInput.trim()) {
        setErrorMessage('Nomor WhatsApp aktif wajib diisi untuk akun Penjual UMKM.');
        return;
      }
      if (phoneInput.trim() && !isValidWhatsAppNumber(phoneInput)) {
        setErrorMessage('Format nomor WhatsApp tidak valid (contoh: 081234567890).');
        return;
      }
    }

    setErrorMessage(null);
    setPendingConfirmEmail(null);
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await signIn(cleanEmail, password);
        if (res.error) {
          setErrorMessage(res.error);
          toast.error(res.error);
          return;
        }
        const resolvedRole = res.role ?? 'buyer';
        toast.success(`Selamat datang kembali (${USER_ROLE_LABELS[resolvedRole]})!`);
        const dest =
          resolvedRole === 'buyer' && fromPath ? fromPath : getHomePathForRole(resolvedRole);
        navigate(dest, { replace: true });
      } else {
        const normalizedPhone = phoneInput.trim()
          ? normalizeWhatsAppNumber(phoneInput)
          : undefined;

        const res = await signUp({
          email: cleanEmail,
          password,
          fullName: fullName.trim(),
          role: registerRole,
          phone: normalizedPhone,
          rw: rw || undefined,
          rt: rt || undefined,
        });

        if (res.error) {
          setErrorMessage(res.error);
          toast.error(res.error);
          return;
        }

        if (res.needsEmailConfirmation) {
          setPendingConfirmEmail(cleanEmail);
          toast.success('Pendaftaran akun berhasil! Silakan cek email untuk verifikasi.');
          return;
        }

        toast.success(
          registerRole === 'seller'
            ? 'Akun Penjual UMKM berhasil dibuat!'
            : 'Akun Pembeli berhasil dibuat! Selamat berbelanja.'
        );
        navigate(getHomePathForRole(res.role ?? registerRole), { replace: true });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <MobileShell>
      <div className="animate-page-enter flex min-h-dvh flex-col bg-canvas">
        <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b border-slate-100 bg-surface px-3 pt-[env(safe-area-inset-top)]">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-bold text-ink-primary hover:bg-slate-100"
          >
            <SolarIcon name="arrow-left-linear" size={20} />
            <span>Beranda</span>
          </Link>
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-700">
            Akun Warga
          </span>
        </header>

        <main className="flex flex-1 flex-col justify-center px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <section className="rounded-3xl border border-slate-200 bg-surface p-5 shadow-xs sm:p-6">
            {/* Identitas Aplikasi */}
            <div className="flex flex-col items-center text-center">
              <BrandLogo size="md" variant="filled" />
              <h1 className="mt-3 text-xl font-extrabold tracking-tight text-ink-primary">
                {mode === 'login' ? 'Masuk ke UMKM Warga' : 'Buat Akun Baru'}
              </h1>
              <p className="mt-1 text-xs font-medium text-slate-600">
                {mode === 'login'
                  ? 'Gunakan email akun Pembeli, Penjual UMKM, atau Pengurus — sistem otomatis membuka halaman sesuai peran Anda.'
                  : `${KELURAHAN_PROFILE.name} · Gratis untuk warga dan pelaku usaha`}
              </p>
            </div>

            {/* Switcher Masuk / Daftar */}
            <div
              role="tablist"
              aria-label="Pilih mode masuk atau daftar akun"
              className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                  setPendingConfirmEmail(null);
                }}
                className={[
                  'min-h-11 rounded-xl text-sm font-extrabold transition-colors cursor-pointer',
                  mode === 'login'
                    ? 'bg-surface text-brand-700 shadow-xs'
                    : 'text-slate-600 hover:text-ink-primary',
                ].join(' ')}
              >
                Masuk
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setErrorMessage(null);
                  setPendingConfirmEmail(null);
                }}
                className={[
                  'min-h-11 rounded-xl text-sm font-extrabold transition-colors cursor-pointer',
                  mode === 'register'
                    ? 'bg-surface text-brand-700 shadow-xs'
                    : 'text-slate-600 hover:text-ink-primary',
                ].join(' ')}
              >
                Daftar Akun
              </button>
            </div>

            {resetSentEmail && (
              <div
                role="status"
                className="mt-4 rounded-2xl border border-emerald-200 bg-brand-50 p-3.5 text-xs text-emerald-950"
              >
                <p className="font-extrabold">Tautan Atur Ulang Sandi Terkirim!</p>
                <p className="mt-0.5 leading-relaxed">
                  Periksa kotak masuk email <strong>{resetSentEmail}</strong> untuk membuat kata
                  sandi baru.
                </p>
              </div>
            )}

            {pendingConfirmEmail && (
              <div
                role="status"
                className="mt-4 space-y-1.5 rounded-2xl border border-emerald-200 bg-brand-50 p-4 text-xs text-emerald-950"
              >
                <p className="font-extrabold">Akun Berhasil Dibuat!</p>
                <p className="leading-relaxed">
                  Kami telah mengirim tautan konfirmasi ke{' '}
                  <strong>{pendingConfirmEmail}</strong>. Setelah dikonfirmasi, silakan login
                  melalui tab <strong>Masuk</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setPendingConfirmEmail(null);
                  }}
                  className="mt-1 inline-flex font-extrabold text-brand-700 underline cursor-pointer"
                >
                  Ke halaman Masuk →
                </button>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-status-rejected-bg p-3 text-sm font-medium text-status-rejected-text"
              >
                <SolarIcon name="danger-circle-bold-duotone" size={19} className="mt-0.5 shrink-0" />
                <p className="leading-relaxed">{errorMessage}</p>
              </div>
            )}

            <form
              onSubmit={(event) => void handleSubmit(event)}
              noValidate
              className="mt-5 space-y-3.5"
            >
              {/* Pilihan Role saat Daftar */}
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <p className="text-sm font-extrabold text-ink-primary">Daftar Sebagai</p>
                  <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Pilih peran akun">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={registerRole === 'buyer'}
                      onClick={() => setRegisterRole('buyer')}
                      className={[
                        'flex min-h-16 flex-col items-start justify-center rounded-2xl border p-3 text-left transition-colors cursor-pointer',
                        registerRole === 'buyer'
                          ? 'border-brand-600 bg-brand-50 text-emerald-950 ring-1 ring-brand-600/30'
                          : 'border-slate-200 bg-canvas text-ink-primary hover:bg-slate-100',
                      ].join(' ')}
                    >
                      <span className="text-sm font-extrabold">Pembeli</span>
                      <span className="mt-0.5 text-[11px] font-medium text-slate-600">
                        Pesan, favorit &amp; ulas
                      </span>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={registerRole === 'seller'}
                      onClick={() => setRegisterRole('seller')}
                      className={[
                        'flex min-h-16 flex-col items-start justify-center rounded-2xl border p-3 text-left transition-colors cursor-pointer',
                        registerRole === 'seller'
                          ? 'border-amber-500 bg-amber-50 text-amber-950 ring-1 ring-amber-500/30'
                          : 'border-slate-200 bg-canvas text-ink-primary hover:bg-slate-100',
                      ].join(' ')}
                    >
                      <span className="text-sm font-extrabold">Penjual UMKM</span>
                      <span className="mt-0.5 text-[11px] font-medium text-slate-600">
                        Kelola toko &amp; pesanan
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {mode === 'register' && (
                <div className="space-y-1">
                  <label htmlFor="auth-fullname" className="block text-sm font-bold text-ink-primary">
                    {registerRole === 'seller' ? 'Nama Pemilik Usaha' : 'Nama Lengkap'}
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    maxLength={80}
                    disabled={isSubmitting}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={
                      registerRole === 'seller' ? 'Contoh: Ibu Siti Aminah' : 'Contoh: Ibu Rina'
                    }
                    className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="auth-email" className="block text-sm font-bold text-ink-primary">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  disabled={isSubmitting}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="nama@email.com"
                  className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
                />
              </div>

              {mode === 'register' && (
                <div className="space-y-1">
                  <label htmlFor="auth-phone" className="block text-sm font-bold text-ink-primary">
                    Nomor WhatsApp{' '}
                    {registerRole === 'seller' ? (
                      <span className="text-red-600">*</span>
                    ) : (
                      <span className="text-xs font-normal text-slate-500">(Opsional)</span>
                    )}
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    inputMode="tel"
                    required={registerRole === 'seller'}
                    disabled={isSubmitting}
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="081234567890"
                    className="h-12 w-full rounded-xl border border-slate-300 bg-canvas px-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
                  />
                  {registerRole === 'seller' && (
                    <p className="text-xs text-slate-500">
                      Setelah akun dibuat, Anda langsung bisa mendaftarkan warung baru atau
                      menautkan toko yang sudah terdaftar.
                    </p>
                  )}
                </div>
              )}

              {mode === 'register' && registerRole === 'buyer' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="auth-rw" className="block text-sm font-bold text-ink-primary">
                      RW
                    </label>
                    <div className="relative">
                      <select
                        id="auth-rw"
                        value={rw}
                        onChange={(e) => {
                          setRw(e.target.value);
                          setRt('');
                        }}
                        className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-canvas pr-9 pl-3.5 text-base text-ink-primary focus:border-brand-600 focus:bg-surface focus:outline-none"
                      >
                        <option value="">Pilih RW</option>
                        {RW_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            RW {opt}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="auth-rt" className="block text-sm font-bold text-ink-primary">
                      RT
                    </label>
                    <div className="relative">
                      <select
                        id="auth-rt"
                        value={rt}
                        onChange={(e) => setRt(e.target.value)}
                        className="h-12 w-full appearance-none rounded-xl border border-slate-300 bg-canvas pr-9 pl-3.5 text-base text-ink-primary focus:border-brand-600 focus:bg-surface focus:outline-none"
                      >
                        <option value="">Pilih RT</option>
                        {rtOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            RT {opt}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="block text-sm font-bold text-ink-primary">
                    Kata Sandi
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      disabled={isSendingReset || isSubmitting}
                      onClick={() => void handleForgotPassword()}
                      className="text-xs font-bold text-brand-700 hover:underline disabled:opacity-60 cursor-pointer"
                    >
                      {isSendingReset ? 'Mengirim...' : 'Lupa Kata Sandi?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    disabled={isSubmitting}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMessage(null);
                    }}
                    placeholder={mode === 'login' ? 'Masukkan kata sandi' : 'Minimal 6 karakter'}
                    className="h-12 w-full rounded-xl border border-slate-300 bg-canvas pr-12 pl-3.5 text-base text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:bg-surface focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute top-1/2 right-1.5 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    {showPassword ? (
                      <SolarIcon name="eye-closed-bold-duotone" size={20} />
                    ) : (
                      <SolarIcon name="eye-bold-duotone" size={20} />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  disabled={isSubmitting}
                  isLoading={isSubmitting}
                  leftIcon={<SolarIcon name="login-2-bold-duotone" size={20} />}
                >
                  {isSubmitting
                    ? 'Memproses...'
                    : mode === 'login'
                      ? 'Masuk Sekarang'
                      : registerRole === 'seller'
                        ? 'Buat Akun Penjual UMKM'
                        : 'Buat Akun Pembeli'}
                </Button>
              </div>
            </form>

            {/* Akses Sekunder untuk Warung Tanpa Email (PIN 6 Angka) */}
            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-center text-xs">
              <p className="text-slate-600">
                Pemilik warung belum punya email?{' '}
                <Link to="/toko?mode=pin" className="font-extrabold text-brand-700 hover:underline">
                  Masuk via No. WA + PIN 6 Angka →
                </Link>
              </p>
              <p className="text-[11px] text-slate-400">
                Akun Pengurus RT/RW &amp; Admin Kelurahan diterbitkan langsung oleh panitia.
              </p>
            </div>
          </section>
        </main>
      </div>
    </MobileShell>
  );
}
