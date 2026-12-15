import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { MobileShell } from './components/layout/MobileShell';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { Skeleton } from './components/ui/Skeleton';
import { useAuth } from './hooks/useAuth';
import { PortalHomePage } from './pages/PortalHomePage';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((mod) => ({ default: mod.HomePage }))
);

const BusinessDetailPage = lazy(() =>
  import('./pages/BusinessDetailPage').then((mod) => ({ default: mod.BusinessDetailPage }))
);
const KasTransparencyPage = lazy(() =>
  import('./pages/KasTransparencyPage').then((mod) => ({ default: mod.KasTransparencyPage }))
);
const RegisterBusinessPage = lazy(() =>
  import('./pages/RegisterBusinessPage').then((mod) => ({ default: mod.RegisterBusinessPage }))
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
        <Toaster position="top-center" richColors />
        <Routes>
        <Route path="/" element={<PortalHomePage />} />
        <Route
          path="/umkm"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <HomePage />
            </Suspense>
          }
        />
        <Route path="/pasar" element={<Navigate to="/umkm" replace />} />
        <Route
          path="/kas"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <KasTransparencyPage />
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
          path="/daftar"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <RegisterBusinessPage />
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
