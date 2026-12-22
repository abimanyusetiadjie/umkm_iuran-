import { Navigate } from 'react-router-dom';

/**
 * Rute kompatibilitas `/admin/login` diarahkan mulus ke gerbang masuk terpadu 3 Role (`/masuk`).
 */
export function AdminLoginPage() {
  return <Navigate to="/masuk" replace />;
}
