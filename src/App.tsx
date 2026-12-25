import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { MobileShell } from './components/layout/MobileShell';

const LazyToaster = lazy(() =>
  import('sonner').then((mod) => ({ default: mod.Toaster }))
);

function DeferredToaster() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 600);
    return () => window.clearTimeout(id);
  }, []);

  if (!ready) return null;
  return (
    <Suspense fallback={null}>
      <LazyToaster position="top-center" richColors offset={14} />
    </Suspense>
  );
}
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { Skeleton } from './components/ui/Skeleton';
import { SolarIcon } from './components/ui/SolarIcon';
import { AuthProvider } from './contexts/AuthContext';
import { getHomePathForRole, useAuth, USER_ROLE_LABELS } from './hooks/useAuth';
import { HomePage } from './pages/HomePage';

const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((mod) => ({ default: mod.AuthPage }))
);
const BusinessDetailPage = lazy(() =>
  import('./pages/BusinessDetailPage').then((mod) => ({ default: mod.BusinessDetailPage }))
);
const OrderTrackingPage = lazy(() =>
  import('./pages/OrderTrackingPage').then((mod) => ({ default: mod.OrderTrackingPage }))
);
const BuyerFavoritesPage = lazy(() =>
  import('./pages/BuyerFavoritesPage').then((mod) => ({ default: mod.BuyerFavoritesPage }))
);
const BuyerDashboardPage = lazy(() =>
  import('./pages/BuyerDashboardPage').then((mod) => ({ default: mod.BuyerDashboardPage }))
);
const PartnerHubPage = lazy(() =>
  import('./pages/PartnerHubPage').then((mod) => ({ default: mod.PartnerHubPage }))
);
const RegisterBusinessPage = lazy(() =>
  import('./pages/RegisterBusinessPage').then((mod) => ({ default: mod.RegisterBusinessPage }))
);
const MerchantDashboardPage = lazy(() =>
  import('./pages/MerchantDashboardPage').then((mod) => ({ default: mod.MerchantDashboardPage }))
);
const AdminLoginPage = lazy(() =>
  import('./pages/AdminLoginPage').then((mod) => ({ default: mod.AdminLoginPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((mod) => ({ default: mod.AdminDashboardPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((mod) => ({ default: mod.NotFoundPage }))
);

function RouteLoadingFallback({ maxWidth = 'md' }: { maxWidth?: 'md' | '3xl' }) {
  return (
    <MobileShell maxWidth={maxWidth}>
      <main
        className="space-y-4 px-4 py-6"
        role="status"
        aria-live="polite"
        aria-label="Memuat halaman"
      >
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
      </main>
    </MobileShell>
  );
}

/**
 * Guard RBAC ketat untuk rute `/admin`:
 * - Belum login -> arahkan ke `/masuk`
 * - Login sebagai `buyer` atau `seller` -> tolak akses dengan pesan sopan + tombol ke dashboard role-nya
 * - Login sebagai `admin` -> izinkan masuk ke Community Dashboard Admin
 */
function AdminProtectedRoute({ children }: { children: ReactNode }) {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-dvh bg-canvas px-4 py-8">
        <div
          className="mx-auto max-w-6xl space-y-4"
          role="status"
          aria-live="polite"
          aria-label="Memeriksa hak akses Admin Pengelola"
        >
          <Skeleton className="h-14 w-full rounded-2xl" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/masuk" replace />;
  }

  if (role !== 'admin') {
    const targetHome = getHomePathForRole(role);
    return (
      <MobileShell>
        <main className="flex flex-1 flex-col justify-center px-4 py-10">
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-surface p-6 text-center shadow-xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <SolarIcon name="shield-check-bold-duotone" size={30} />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-ink-primary">
                Khusus Admin Pengelola
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Anda saat ini masuk sebagai{' '}
                <strong>{role ? USER_ROLE_LABELS[role] : 'Pengguna'}</strong>. Halaman Community
                Dashboard &amp; Moderasi hanya dapat dibuka oleh akun Admin Pengelola Kelurahan.
              </p>
            </div>
            <div className="space-y-2.5 pt-1">
              <Link
                to={targetHome}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand-600 px-4 text-sm font-extrabold text-white hover:bg-brand-700"
              >
                Kembali ke Dashboard Anda →
              </Link>
              <Link
                to="/"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-slate-300 bg-surface px-4 text-sm font-bold text-ink-primary hover:bg-slate-50"
              >
                Ke Katalog Publik
              </Link>
            </div>
          </section>
        </main>
      </MobileShell>
    );
  }

  return <>{children}</>;
}

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <OfflineBanner />
          <DeferredToaster />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/umkm" element={<Navigate to="/" replace />} />
            <Route path="/pasar" element={<Navigate to="/" replace />} />
            <Route
              path="/masuk"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <AuthPage />
                </Suspense>
              }
            />
            <Route
              path="/usaha/:slug"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <BusinessDetailPage />
                </Suspense>
              }
            />
            <Route
              path="/pesanan"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <OrderTrackingPage />
                </Suspense>
              }
            />
            <Route
              path="/pesanan/:code"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <OrderTrackingPage />
                </Suspense>
              }
            />
            <Route
              path="/favorit"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <BuyerFavoritesPage />
                </Suspense>
              }
            />
            <Route
              path="/pembeli"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <BuyerDashboardPage />
                </Suspense>
              }
            />
            <Route
              path="/mitra"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <PartnerHubPage />
                </Suspense>
              }
            />
            <Route
              path="/daftar"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <RegisterBusinessPage />
                </Suspense>
              }
            />
            <Route
              path="/toko"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <MerchantDashboardPage />
                </Suspense>
              }
            />
            <Route
              path="/admin/login"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <AdminLoginPage />
                </Suspense>
              }
            />
            <Route
              path="/admin"
              element={
                <AdminProtectedRoute>
                  <Suspense fallback={<RouteLoadingFallback maxWidth="3xl" />}>
                    <AdminDashboardPage />
                  </Suspense>
                </AdminProtectedRoute>
              }
            />
            <Route
              path="*"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <NotFoundPage />
                </Suspense>
              }
            />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
