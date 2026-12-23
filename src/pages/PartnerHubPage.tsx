import { Navigate } from 'react-router-dom';
import { getHomePathForRole, useAuth } from '../hooks/useAuth';

/**
 * Rute kompatibilitas `/mitra` — dialihkan langsung ke gerbang masuk terpadu `/masuk`
 * atau dashboard sesuai peran pengguna agar tidak ada halaman portal ganda.
 */
export function PartnerHubPage() {
  const { user, role, loading } = useAuth();
  if (loading) return null;
  if (user && role) {
    return <Navigate to={getHomePathForRole(role)} replace />;
  }
  return <Navigate to="/masuk" replace />;
}
