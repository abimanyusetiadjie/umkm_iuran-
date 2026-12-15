import { useEffect } from 'react';
import { KELURAHAN_PROFILE } from '../lib/kelurahan';

/**
 * Memperbarui judul tab browser (`document.title`) secara dinamis per halaman.
 */
export function usePageTitle(pageTitle?: string): void {
  useEffect(() => {
    const baseTitle = `${KELURAHAN_PROFILE.portalName} — ${KELURAHAN_PROFILE.name}`;
    document.title = pageTitle ? `${pageTitle} · ${KELURAHAN_PROFILE.name}` : baseTitle;
  }, [pageTitle]);
}
