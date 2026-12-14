import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Business, Category } from '../types/database';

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

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef<number>(0);

  const fetchBusinesses = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);

    try {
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

      const sanitizedSearch = sanitizePostgrestSearch(search);
      if (sanitizedSearch) {
        query = query.or(
          `name.ilike.%${sanitizedSearch}%,description.ilike.%${sanitizedSearch}%,address_landmark.ilike.%${sanitizedSearch}%`
        );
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
    } catch {
      if (currentRequestId !== requestIdRef.current) {
        return;
      }
      setError(
        'Gagal memuat daftar usaha warga. Periksa koneksi internet Anda lalu coba lagi.'
      );
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [search, categoryId, rw, rt]);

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
