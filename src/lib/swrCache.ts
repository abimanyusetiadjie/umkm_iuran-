/**
 * Cache Stale-While-Revalidate (SWR) Ringan berbasis localStorage (memori-aman untuk HP jadul).
 * Membuat tampilan katalog & kategori muncul dalam 0 ms saat warga membuka ulang aplikasi/PWA,
 * sambil diam-diam menyegarkan data terbaru dari Supabase di latar belakang.
 */

interface CacheEnvelope<T> {
  v: number;
  ts: number;
  data: T;
}

const CACHE_VERSION = 1;

export function readSwrCache<T>(key: string, maxAgeMs: number): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheEnvelope<T>> | null;
    if (!parsed || parsed.v !== CACHE_VERSION || typeof parsed.ts !== 'number') {
      return null;
    }
    if (Date.now() - parsed.ts > maxAgeMs) {
      return null;
    }
    return (parsed.data as T) ?? null;
  } catch {
    return null;
  }
}

export function writeSwrCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: CacheEnvelope<T> = {
      v: CACHE_VERSION,
      ts: Date.now(),
      data,
    };
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Abaikan jika penyimpanan penuh atau mode privat membatasi localStorage
  }
}
