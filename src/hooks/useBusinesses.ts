import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import type { Business, Category } from '../types/database';

const SWR_BUSINESSES_KEY = 'umkm_swr_businesses_v1';
const SWR_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 jam (segera disegarkan diam-diam di latar belakang)

let memoryBusinesses: Business[] | null = null;

function getInitialCachedBusinesses(hasFilter: boolean): Business[] {
  if (hasFilter) return [];
  if (memoryBusinesses) return memoryBusinesses;
  const disk = readSwrCache<Business[]>(SWR_BUSINESSES_KEY, SWR_MAX_AGE_MS);
  if (Array.isArray(disk) && disk.length > 0) {
    memoryBusinesses = disk;
    return disk;
  }
  return [];
}

export interface BusinessFilters {
  search?: string;
  categoryId?: string | null;
  rw?: string | null;
  rt?: string | null;
}

export interface UseBusinessesResult {
  businesses: Business[];
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

type CategorySummary = Pick<Category, 'id' | 'name' | 'slug' | 'icon'>;

interface RawBusinessRow extends Omit<Business, 'categories'> {
  categories?: CategorySummary | CategorySummary[] | null;
}

function sanitizePostgrestSearch(input: string): string {
  return input
    .replace(/[,()\\*%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeBusinessRow(row: RawBusinessRow): Business {
  const categoryRelation = Array.isArray(row.categories)
    ? row.categories[0]
    : (row.categories ?? undefined);

  return {
    ...row,
    categories: categoryRelation,
  };
}

export function useBusinesses(filters: BusinessFilters = {}): UseBusinessesResult {
  const search = filters.search ?? '';
  const categoryId = filters.categoryId ?? null;
  const rw = filters.rw ?? null;
  const rt = filters.rt ?? null;
  const isUnfiltered = !search.trim() && !categoryId && !rw && !rt;

  const [businesses, setBusinesses] = useState<Business[]>(() =>
    getInitialCachedBusinesses(!isUnfiltered)
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    () => getInitialCachedBusinesses(!isUnfiltered).length === 0
  );
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef<number>(0);
  const businessesCountRef = useRef<number>(businesses.length);
  businessesCountRef.current = businesses.length;

  const fetchBusinesses = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    // Jika data cache SWR sudah tampil untuk tampilan default, segarkan diam-diam tanpa flicker skeleton!
    const hasWarmCache = isUnfiltered && businessesCountRef.current > 0;
    if (!hasWarmCache) {
      setIsLoading(true);
    }
    setError(null);

    try {
      const sanitizedSearch = sanitizePostgrestSearch(search);

      // Zero-Waterfall Early Prefetch: gunakan hasil fetch awal dari index.html jika tersedia!
      if (isUnfiltered && typeof window !== 'undefined' && window.__UMKM_PREFETCH__?.businesses) {
        const prefetchedPromise = window.__UMKM_PREFETCH__.businesses;
        delete window.__UMKM_PREFETCH__.businesses;
        const prefetched = await prefetchedPromise;
        if (currentRequestId !== requestIdRef.current) return;
        if (Array.isArray(prefetched)) {
          const normalized = (prefetched as RawBusinessRow[]).map(normalizeBusinessRow);
          setBusinesses(normalized);
          memoryBusinesses = normalized;
          writeSwrCache(SWR_BUSINESSES_KEY, normalized);
          return;
        }
      }

      // Cari kecocokan hingga ke nama/deskripsi menu (`business_items`) secara paralel
      let matchedBusinessIdsFromItems: string[] = [];
      if (sanitizedSearch) {
        try {
          const { data: itemMatches } = await supabase
            .from('business_items')
            .select('business_id')
            .or(`name.ilike.%${sanitizedSearch}%,description.ilike.%${sanitizedSearch}%`)
            .limit(40);

          if (Array.isArray(itemMatches)) {
            matchedBusinessIdsFromItems = [
              ...new Set(
                itemMatches
                  .map((row) => (row as { business_id?: string }).business_id)
                  .filter((id): id is string => typeof id === 'string')
              ),
            ];
          }
        } catch {
          // Tetap lanjut mencari di tabel `businesses` jika tabel item belum ada
        }
      }

      let query = supabase
        .from('businesses')
        .select('*, categories(id, name, slug, icon)')
        .eq('status', 'approved')
        .order('created_at', { ascending: false });

      if (categoryId) {
        query = query.eq('category_id', categoryId);
      }

      if (rw) {
        query = query.eq('rw', rw);
      }

      if (rt) {
        query = query.eq('rt', rt);
      }

      if (sanitizedSearch) {
        const orClauses = [
          `name.ilike.%${sanitizedSearch}%`,
          `description.ilike.%${sanitizedSearch}%`,
          `address_landmark.ilike.%${sanitizedSearch}%`,
        ];
        if (matchedBusinessIdsFromItems.length > 0) {
          orClauses.push(`id.in.(${matchedBusinessIdsFromItems.join(',')})`);
        }
        query = query.or(orClauses.join(','));
      }

      const { data, error: queryError } = await query;

      if (currentRequestId !== requestIdRef.current) {
        return;
      }

      if (queryError) {
        throw new Error(queryError.message);
      }

      const normalized = ((data ?? []) as RawBusinessRow[]).map(normalizeBusinessRow);
      setBusinesses(normalized);
      if (isUnfiltered) {
        memoryBusinesses = normalized;
        writeSwrCache(SWR_BUSINESSES_KEY, normalized);
      }
    } catch {
      if (currentRequestId !== requestIdRef.current) {
        return;
      }
      // Jika sudah ada data cache yang tampil saat offline/sinyal lemot, jangan hapus layar dengan error!
      if (!isUnfiltered || businessesCountRef.current === 0) {
        setError(
          'Gagal memuat daftar usaha warga. Periksa koneksi internet Anda lalu coba lagi.'
        );
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [search, categoryId, rw, rt, isUnfiltered]);

  useEffect(() => {
    void fetchBusinesses();
  }, [fetchBusinesses]);

  return {
    businesses,
    isLoading,
    error,
    refetch: fetchBusinesses,
  };
}
