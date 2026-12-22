import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { MobileShell } from './components/layout/MobileShell';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { Skeleton } from './components/ui/Skeleton';
import { useAuth } from './hooks/useAuth';
import { HomePage } from './pages/HomePage';

const BusinessDetailPage = lazy(() =>
  import('./pages/BusinessDetailPage').then((mod) => ({ default: mod.BusinessDetailPage }))
);
const OrderTrackingPage = lazy(() =>
  import('./pages/OrderTrackingPage').then((mod) => ({ default: mod.OrderTrackingPage }))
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

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <MobileShell maxWidth="3xl">
        <main
          className="space-y-4 px-4 py-8"
          role="status"
          aria-live="polite"
          aria-label="Memeriksa sesi login admin"
        >
          <Skeleton className="h-14 w-full rounded-2xl" />
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-44 w-full rounded-2xl" />
        </main>
      </MobileShell>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <OfflineBanner />
        <Toaster position="top-center" richColors offset={14} />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/umkm" element={<Navigate to="/" replace />} />
          <Route path="/pasar" element={<Navigate to="/" replace />} />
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
              <ProtectedRoute>
                <Suspense fallback={<RouteLoadingFallback maxWidth="3xl" />}>
                  <AdminDashboardPage />
                </Suspense>
              </ProtectedRoute>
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
    </ErrorBoundary>
  );
}

export default App;
